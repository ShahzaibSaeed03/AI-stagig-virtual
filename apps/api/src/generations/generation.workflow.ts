import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JobStatus, Prisma } from '@prisma/client';
import sharp from 'sharp';
import { AI_IMAGE_PROVIDER, AiImageProvider, AiProviderError } from '../ai/ai-image-provider';
import { assertImageModel } from '../ai/image-models';
import { buildStagingPrompt } from '../ai/staging-prompt';
import { AppEnv } from '../config/env';
import { CreditsService } from '../credits/credits.service';
import { MAILER, Mailer } from '../mail/mailer';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE, StorageService } from '../storage/storage.service';

const ACTIVE: JobStatus[] = ['UPLOADED', 'QUEUED', 'ANALYZING', 'GENERATING', 'VALIDATING'];

@Injectable()
export class GenerationWorkflow {
  private readonly logger = new Logger(GenerationWorkflow.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
    private readonly config: ConfigService<AppEnv, true>,
    @Inject(STORAGE) private readonly storage: StorageService,
    @Inject(AI_IMAGE_PROVIDER) private readonly ai: AiImageProvider,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  async run(jobId: string, attempt = { attemptsMade: 0, attemptsMax: 1 }) {
    const job = await this.prisma.generationJob.findUnique({
      where: { id: jobId },
      include: { uploadedImage: true, user: true },
    });
    if (!job || job.deletedAt) return;
    if (job.status === 'COMPLETED' || job.status === 'FAILED' || job.status === 'CANCELLED') return;
    if (job.creditsCaptured) {
      await this.finishCompleted(job.id);
      return;
    }

    const existing = await this.prisma.generatedImage.count({ where: { jobId, deletedAt: null } });
    if (existing >= job.variationsCount) {
      await this.captureAndComplete(job);
      return;
    }

    const claimed = await this.prisma.generationJob.updateMany({
      where: { id: jobId, status: { in: ['UPLOADED', 'QUEUED', 'ANALYZING'] }, deletedAt: null },
      data: { status: 'ANALYZING', attempts: { increment: 1 }, startedAt: job.startedAt ?? new Date() },
    });
    if (!claimed.count && job.status !== 'GENERATING' && job.status !== 'VALIDATING') return;

    try {
      if (await this.cancelled(jobId)) {
        await this.release(job, 'CANCELLED', 'Cancelled');
        return;
      }
      const model = await this.resolveModel(job.model);
      const original = await this.storage.read(job.uploadedImage.storageKey);
      await this.transition(jobId, ['ANALYZING', 'GENERATING', 'QUEUED'], 'GENERATING');
      const prompt = buildStagingPrompt({
        roomType: job.roomType,
        style: job.style,
        quality: job.quality,
        customInstructions: job.customInstructions,
      });
      const produced: Array<{ buffer: Buffer; mimeType: string; width: number; height: number }> = [];
      for (let index = existing; index < job.variationsCount; index += 1) {
        if (await this.cancelled(jobId)) {
          await this.release(job, 'CANCELLED', 'Cancelled');
          return;
        }
        const started = Date.now();
        try {
          const result = await this.ai.editImage({
            image: original,
            mimeType: job.uploadedImage.mimeType,
            prompt,
            quality: job.quality,
          });
          const image = result.images[0];
          if (!image) throw new AiProviderError('Provider returned no image.', false, 'GEMINI_NO_IMAGE');
          const meta = await sharp(image.buffer).metadata();
          if (!meta.width || !meta.height || !meta.format) {
            throw new AiProviderError('Generated file is not a readable image.', false, 'INVALID_OUTPUT');
          }
          produced.push({
            buffer: image.buffer,
            mimeType: image.mimeType || `image/${meta.format}`,
            width: meta.width,
            height: meta.height,
          });
          await this.prisma.aIUsageLog.create({
            data: {
              jobId,
              userId: job.userId,
              provider: this.ai.name,
              model,
              inputTokens: result.inputTokens,
              outputTokens: result.outputTokens,
              imageCount: 1,
              latencyMs: Date.now() - started,
              success: true,
              requestId: result.requestId,
            },
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Generation failed';
          await this.prisma.aIUsageLog.create({
            data: {
              jobId,
              userId: job.userId,
              provider: this.ai.name,
              model,
              imageCount: 0,
              latencyMs: Date.now() - started,
              success: false,
              errorMessage: message.slice(0, 1000),
            },
          });
          throw error;
        }
      }

      if (await this.cancelled(jobId)) {
        await this.release(job, 'CANCELLED', 'Cancelled');
        return;
      }
      await this.transition(jobId, ['GENERATING', 'VALIDATING'], 'VALIDATING');
      for (let index = 0; index < produced.length; index += 1) {
        const image = produced[index];
        const extension = image.mimeType.includes('png') ? 'png' : image.mimeType.includes('webp') ? 'webp' : 'jpg';
        const stored = await this.storage.save({
          folder: `generated/${job.userId}`,
          extension,
          body: image.buffer,
          contentType: image.mimeType,
        });
        await this.prisma.generatedImage.create({
          data: {
            jobId,
            storageKey: stored.key,
            mimeType: image.mimeType,
            width: image.width,
            height: image.height,
            sizeBytes: image.buffer.length,
            variationIndex: existing + index,
          },
        });
      }
      await this.captureAndComplete(job);
      await this.notify(job.user.email, job.id, 'COMPLETED');
    } catch (error) {
      const current = await this.prisma.generationJob.findUnique({ where: { id: jobId } });
      if (current?.status === 'CANCELLED') return;
      const message = error instanceof Error ? error.message : 'Generation failed';
      const retryable = error instanceof AiProviderError ? error.retryable : true;
      const lastAttempt = attempt.attemptsMade >= attempt.attemptsMax - 1;
      if (!retryable || lastAttempt) {
        await this.release(job, 'FAILED', message);
        await this.notify(job.user.email, job.id, 'FAILED');
        return;
      }
      await this.prisma.generationJob.updateMany({
        where: { id: jobId, status: { in: ACTIVE }, creditsCaptured: false },
        data: { status: 'QUEUED', errorMessage: message.slice(0, 1000) },
      });
      throw error;
    }
  }

  private async resolveModel(jobModel: string) {
    const setting = await this.prisma.adminSetting.findUnique({ where: { key: 'geminiImageModel' } });
    const override = typeof setting?.value === 'string' ? setting.value.trim() : '';
    const configured = override || this.config.get('GEMINI_IMAGE_MODEL', { infer: true });
    return assertImageModel(configured || jobModel);
  }

  private async captureAndComplete(job: { id: string; userId: string; creditCost: number; creditsCaptured: boolean; creditsReleased: boolean }) {
    if (!job.creditsCaptured && !job.creditsReleased) {
      await this.credits.capture({
        userId: job.userId,
        amount: job.creditCost,
        idempotencyKey: `capture:job:${job.id}`,
        jobId: job.id,
        reason: 'Staging generation',
      });
    }
    await this.finishCompleted(job.id);
  }

  private async finishCompleted(jobId: string) {
    await this.prisma.generationJob.updateMany({
      where: { id: jobId, status: { notIn: ['CANCELLED', 'FAILED'] } },
      data: { status: 'COMPLETED', creditsCaptured: true, completedAt: new Date(), errorMessage: null },
    });
  }

  private async release(
    job: { id: string; userId: string; creditCost: number; creditsCaptured: boolean; creditsReleased: boolean },
    status: 'FAILED' | 'CANCELLED',
    message: string,
  ) {
    if (!job.creditsCaptured && !job.creditsReleased) {
      await this.credits.release({
        userId: job.userId,
        amount: job.creditCost,
        idempotencyKey: `release:job:${job.id}`,
        jobId: job.id,
        reason: status === 'CANCELLED' ? 'Generation cancelled' : 'Generation failed',
      });
    }
    await this.prisma.generationJob.update({
      where: { id: job.id },
      data: {
        status,
        creditsReleased: true,
        completedAt: new Date(),
        errorMessage: message.slice(0, 1000),
      },
    });
  }

  private async transition(id: string, from: JobStatus[], to: JobStatus) {
    await this.prisma.generationJob.updateMany({
      where: { id, status: { in: from } },
      data: { status: to },
    });
  }

  private async cancelled(id: string) {
    const job = await this.prisma.generationJob.findUnique({ where: { id }, select: { status: true } });
    return job?.status === 'CANCELLED';
  }

  private async notify(email: string, jobId: string, status: string) {
    try {
      await this.mailer.send({
        to: email,
        subject: `Virtual staging ${status.toLowerCase()}`,
        text: `Generation ${jobId} is ${status}.`,
      });
    } catch (error) {
      this.logger.warn(`Notification failed for ${jobId}: ${error instanceof Error ? error.message : error}`);
    }
  }
}

export type GenerationWorkflowTx = Prisma.TransactionClient;
