import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators';
import { CreditsService } from './credits.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

@ApiTags('credits')
@ApiBearerAuth()
@Controller('credits')
export class CreditsController {
  constructor(
    private readonly credits: CreditsService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  @Get('wallet')
  async wallet(@CurrentUser('id') userId: string) {
    await this.subscriptions.ensureCurrentPeriod(userId);
    const wallet = await this.credits.getWallet(userId);
    return {
      balance: wallet?.balance ?? 0,
      reserved: wallet?.reserved ?? 0,
      available: wallet?.balance ?? 0,
    };
  }

  @Get('transactions')
  async transactions(
    @CurrentUser('id') userId: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const [items, total] = await this.credits.listTransactions(userId, Number(page || 1), Number(pageSize || 20));
    return { items, total, page: Number(page || 1), pageSize: Number(pageSize || 20) };
  }
}
