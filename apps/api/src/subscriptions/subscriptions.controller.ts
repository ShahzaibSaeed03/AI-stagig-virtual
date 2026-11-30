import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import { CurrentUser, Public } from '../common/decorators';
import { SubscriptionsService } from './subscriptions.service';

class ChangePlanDto {
  @ApiProperty({ example: 'STARTER' })
  @IsString()
  @MinLength(2)
  planCode!: string;
}

@ApiTags('subscriptions')
@Controller()
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Public()
  @Get('plans')
  plans() {
    return this.subscriptions.listPlans();
  }

  @ApiBearerAuth()
  @Get('subscriptions/me')
  me(@CurrentUser('id') userId: string) {
    return this.subscriptions.current(userId);
  }

  @ApiBearerAuth()
  @Post('subscriptions/change')
  change(@CurrentUser('id') userId: string, @Body() body: ChangePlanDto) {
    return this.subscriptions.changePlan(userId, body.planCode.toUpperCase());
  }
}
