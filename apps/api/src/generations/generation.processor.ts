import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { GENERATION_QUEUE } from './generation.constants';
import { GenerationsService } from './generations.service';
import { GenerationWorkflow } from './generation.workflow';

@Processor(GENERATION_QUEUE)
export class GenerationProcessor extends WorkerHost implements OnApplicationBootstrap {
  private readonly logger = new Logger(GenerationProcessor.name);

  constructor(
    private readonly workflow: GenerationWorkflow,
    private readonly generations: GenerationsService,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<{ generationJobId: string }>) {
    await this.workflow.run(job.data.generationJobId, {
      attemptsMade: job.attemptsMade,
      attemptsMax: job.opts.attempts ?? 3,
    });
  }

  async onApplicationBootstrap() {
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
    await this.prisma.generationJob.updateMany({
      where: {
        deletedAt: null,
        creditsCaptured: false,
        status: { in: ['ANALYZING', 'GENERATING', 'VALIDATING'] },
        updatedAt: { lt: staleBefore },
      },
      data: { status: 'QUEUED' },
    });
    const pending = await this.prisma.generationJob.findMany({
      where: { deletedAt: null, status: { in: ['UPLOADED', 'QUEUED'] } },
      select: { id: true },
      take: 100,
    });
    for (const job of pending) {
      try {
        await this.generations.enqueue(job.id);
      } catch (error) {
        this.logger.warn(`Could not requeue ${job.id}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }
}
