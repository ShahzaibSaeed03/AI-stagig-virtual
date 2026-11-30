import { Module } from '@nestjs/common';
import { CreditsService } from '../credits/credits.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, CreditsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
