import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { CreditsService } from '../credits/credits.service';
import { MailModule } from '../mail/mail.module';
import { StorageModule } from '../storage/storage.module';
import { GENERATION_QUEUE } from './generation.constants';
import { GenerationProcessor } from './generation.processor';
import { GenerationWorkflow } from './generation.workflow';
import { GenerationsController } from './generations.controller';
import { GenerationsService } from './generations.service';

const enableWorker = process.env.WORKER_ENABLED !== 'false' && process.env.WORKER_ENABLED !== '0';

@Module({
  imports: [AiModule, MailModule, StorageModule, BullModule.registerQueue({ name: GENERATION_QUEUE })],
  controllers: [GenerationsController],
  providers: [
    GenerationsService,
    GenerationWorkflow,
    CreditsService,
    ...(enableWorker ? [GenerationProcessor] : []),
  ],
  exports: [GenerationsService, GenerationWorkflow],
})
export class GenerationsModule {}
