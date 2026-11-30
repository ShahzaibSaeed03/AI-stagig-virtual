import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { JobStatus, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { AppEnv } from '../config/env';
import { CreditsService } from '../credits/credits.service';
import { PrismaService } from '../prisma/prisma.service';
import { creditCostForQuality, sanitizeInstructions } from '../ai/staging-prompt';
import { STORAGE, StorageService } from '../storage/storage.service';
import { CreateGenerationDto } from './generations.dto';
import { GENERATION_QUEUE } from './generation.constants';

const ACTIVE: JobStatus[] = ['UPLOADED', 'QUEUED', 'ANALYZING', 'GENERATING', 'VALIDATING'];

@Injectable()
export class GenerationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
    private readonly config: ConfigService<AppEnv, true>,
    @InjectQueue(GENERATION_QUEUE) private readonly queue: Queue,
    @Inject(STORAGE) private readonly storage: StorageService,
  ) {}

  async create(userId: string, dto: CreateGenerationDto) {
    const idempotencyKey = dto.idempotencyKey.trim();
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.generationJob.findUnique({
          where: { userId_idempotencyKey: { userId, idempotencyKey } },
          include: this.include(),
        });
        if (existing) return { job: existing, created: false };

        const user = await tx.user.findFirst({ where: { id: userId, deletedAt: null } });
        if (!user?.emailVerifiedAt) {
          throw new ForbiddenException({
            code: 'EMAIL_NOT_VERIFIED',
            message: 'Verify your email before staging a room. The verification link is logged by the dev mailer.',
          });
        }
        const maintenance = await tx.adminSetting.findUnique({ where: { key: 'maintenanceMode' } });
        if (maintenance?.value === true) {
          throw new ServiceUnavailableException({
            code: 'MAINTENANCE',
            message: 'Staging is temporarily paused.',
          });
        }
        const subscription = await tx.userSubscription.findUnique({ where: { userId }, include: { plan: true } });
        if (!subscription || subscription.status !== 'ACTIVE') {
          throw new ForbiddenException({ code: 'NO_SUBSCRIPTION', message: 'An active plan is required.' });
        }
        const plan = subscription.plan;
        if (!plan.allowedQualities.includes(dto.quality)) {
          throw new ForbiddenException({
            code: 'QUALITY_NOT_ALLOWED',
            message: `${plan.name} does not include ${dto.quality} quality.`,
          });
        }
        if (dto.variationsCount > plan.maxVariations) {
          throw new ForbiddenException({
            code: 'VARIATION_LIMIT',
            message: `${plan.name} allows up to ${plan.maxVariations} variation(s) per job.`,
          });
        }
        const active = await tx.generationJob.count({
          where: { userId, deletedAt: null, status: { in: ACTIVE } },
        });
        if (active >= plan.maxConcurrentGenerations) {
          throw new ConflictException({
            code: 'CONCURRENCY_LIMIT',
            message: `${plan.name} allows ${plan.maxConcurrentGenerations} generation(s) at a time.`,
          });
        }
        const image = await tx.uploadedImage.findFirst({
          where: { id: dto.uploadedImageId, projectId: dto.projectId, userId, deletedAt: null },
        });
        if (!image) {
          throw new NotFoundException({ code: 'IMAGE_NOT_FOUND', message: 'Upload the room photo to this project first.' });
        }
        const limitBytes = Math.min(plan.maxImageSizeMb, this.config.get('MAX_UPLOAD_SIZE_MB', { infer: true })) * 1024 * 1024;
        if (image.sizeBytes > limitBytes) {
          throw new ForbiddenException({
            code: 'FILE_TOO_LARGE',
            message: 'This photo exceeds the size allowed by your plan.',
          });
        }
        const creditCost = creditCostForQuality(dto.quality) * dto.variationsCount;
        const job = await tx.generationJob.create({
          data: {
            userId,
            projectId: dto.projectId,
            uploadedImageId: image.id,
            status: 'UPLOADED',
            roomType: dto.roomType,
            style: dto.style,
            quality: dto.quality,
            customInstructions: sanitizeInstructions(dto.customInstructions) || null,
            variationsCount: dto.variationsCount,
            idempotencyKey,
            creditCost,
            provider: process.env.NODE_ENV === 'test' ? 'mock' : 'gemini',
            model: this.config.get('GEMINI_IMAGE_MODEL', { infer: true }),
          },
        });
        await this.credits.reserve(
          {
            userId,
            amount: creditCost,
            idempotencyKey: `reserve:job:${job.id}`,
            jobId: job.id,
            reason: 'Reserve staging credits',
          },
          tx,
        );
        const queued = await tx.generationJob.update({
          where: { id: job.id },
          data: { status: 'QUEUED' },
          include: this.include(),
        });
        return { job: queued, created: true };
      });
      if (created.created) {
        try {
          await this.enqueue(created.job.id);
        } catch (error) {
          await this.failEnqueue(created.job.id, created.job.userId, created.job.creditCost, error);
          throw new ServiceUnavailableException({
            code: 'QUEUE_UNAVAILABLE',
            message: 'The generation queue is unavailable. Credits were released. Retry shortly.',
          });
        }
      }
      return created.job;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.prisma.generationJob.findUnique({
          where: { userId_idempotencyKey: { userId, idempotencyKey } },
          include: this.include(),
        });
        if (existing) return existing;
      }
      throw error;
    }
  }

  async list(userId: string, page = 1, pageSize = 20, status?: JobStatus) {
    const take = Math.min(Math.max(pageSize, 1), 50);
    const skip = (Math.max(page, 1) - 1) * take;
    const where = { userId, deletedAt: null, ...(status ? { status } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.generationJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: this.include(),
      }),
      this.prisma.generationJob.count({ where }),
    ]);
    return { items, total, page: Math.max(page, 1), pageSize: take };
  }

  async get(userId: string, id: string) {
    const job = await this.prisma.generationJob.findFirst({
      where: { id, userId, deletedAt: null },
      include: this.include(),
    });
    if (!job) throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: 'Generation not found.' });
    return job;
  }

  async cancel(userId: string, id: string) {
    const job = await this.get(userId, id);
    if (job.status === 'COMPLETED') {
      throw new BadRequestException({ code: 'ALREADY_COMPLETED', message: 'A completed generation cannot be cancelled.' });
    }
    if (job.status === 'FAILED' || job.status === 'CANCELLED') return job;
    const updated = await this.prisma.generationJob.updateMany({
      where: { id, userId, creditsCaptured: false, status: { in: ACTIVE } },
      data: { status: 'CANCELLED', completedAt: new Date(), errorMessage: 'Cancelled' },
    });
    if (!updated.count) return this.get(userId, id);
    if (!job.creditsReleased) {
      await this.credits.release({
        userId,
        amount: job.creditCost,
        idempotencyKey: `release:job:${job.id}`,
        jobId: job.id,
        reason: 'Generation cancelled',
      });
      await this.prisma.generationJob.update({ where: { id }, data: { creditsReleased: true } });
    }
    const bullJob = await this.queue.getJob(id);
    if (bullJob) await bullJob.remove().catch(() => undefined);
    return this.get(userId, id);
  }

  async regenerate(userId: string, id: string, idempotencyKey: string) {
    const job = await this.get(userId, id);
    return this.create(userId, {
      projectId: job.projectId,
      uploadedImageId: job.uploadedImageId,
      roomType: job.roomType,
      style: job.style,
      quality: job.quality,
      customInstructions: job.customInstructions ?? undefined,
      variationsCount: job.variationsCount,
      idempotencyKey,
    });
  }

  async remove(userId: string, id: string) {
    const job = await this.get(userId, id);
    if (ACTIVE.includes(job.status)) await this.cancel(userId, id);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.generationJob.update({ where: { id }, data: { deletedAt: now } }),
      this.prisma.generatedImage.updateMany({ where: { jobId: id, deletedAt: null }, data: { deletedAt: now } }),
    ]);
    return { deleted: true };
  }

  async generatedImage(userId: string, jobId: string, imageId: string) {
    const image = await this.prisma.generatedImage.findFirst({
      where: { id: imageId, jobId, deletedAt: null, job: { userId, deletedAt: null } },
    });
    if (!image) throw new NotFoundException({ code: 'IMAGE_NOT_FOUND', message: 'Generated image not found.' });
    return image;
  }

  async openGenerated(userId: string, jobId: string, imageId: string) {
    const image = await this.generatedImage(userId, jobId, imageId);
    const stream = await this.storage.openReadStream(image.storageKey);
    return { image, stream };
  }

  private include() {
    return {
      generatedImages: { where: { deletedAt: null }, orderBy: { variationIndex: 'asc' as const } },
      uploadedImage: true,
      project: { select: { id: true, name: true } },
    };
  }

  enqueue(id: string) {
    return this.queue.add(
      'run',
      { generationJobId: id },
      {
        jobId: id,
        attempts: 3,
        backoff: { type: 'exponential', delay: 4000 },
        removeOnComplete: 1000,
        removeOnFail: 1000,
      },
    );
  }

  private async failEnqueue(id: string, userId: string, creditCost: number, error: unknown) {
    await this.credits.release({
      userId,
      amount: creditCost,
      idempotencyKey: `release:job:${id}`,
      jobId: id,
      reason: 'Queue unavailable',
    });
    await this.prisma.generationJob.update({
      where: { id },
      data: {
        status: 'FAILED',
        creditsReleased: true,
        completedAt: new Date(),
        errorMessage: error instanceof Error ? error.message.slice(0, 500) : 'Queue unavailable',
      },
    });
  }
}
