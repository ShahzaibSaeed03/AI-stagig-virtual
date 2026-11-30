import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { AnalyticsService } from './analytics.service';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  @Get()
  async dashboard(@CurrentUser('id') userId: string) {
    await this.subscriptions.ensureCurrentPeriod(userId);
    return this.analytics.dashboard(userId);
  }
}
