import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { CreditsService } from '../credits/credits.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [AnalyticsModule, SubscriptionsModule],
  controllers: [AdminController],
  providers: [AdminService, CreditsService],
})
export class AdminModule {}
