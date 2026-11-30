import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ImageQuality, RoleName } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { Request } from 'express';
import { CurrentUser, Roles } from '../common/decorators';
import { AnalyticsService } from '../analytics/analytics.service';
import { AdminService } from './admin.service';

class UpdateUserDto {
  @ApiPropertyOptional({ enum: RoleName })
  @IsOptional()
  @IsEnum(RoleName)
  role?: RoleName;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  disabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;
}

class AdjustCreditsDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  amount!: number;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  idempotencyKey!: string;
}

class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  monthlyCredits?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxImageSizeMb?: number;

  @ApiPropertyOptional({ enum: ImageQuality, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(ImageQuality, { each: true })
  allowedQualities?: ImageQuality[];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxConcurrentGenerations?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxVariations?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  priceCents?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

class AssignPlanDto {
  @ApiProperty()
  @IsString()
  planCode!: string;
}

class SettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  maintenanceMode?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  geminiImageModel?: string;
}

@ApiTags('admin')
@ApiBearerAuth()
@Roles(RoleName.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly analytics: AnalyticsService,
  ) {}

  @Get('analytics')
  analyticsOverview() {
    return this.analytics.adminOverview();
  }

  @Get('users')
  users(@Query('query') query?: string, @Query('page') page?: string) {
    return this.admin.listUsers(query || '', Number(page || 1));
  }

  @Get('users/:id')
  user(@Param('id') id: string) {
    return this.admin.getUser(id);
  }

  @Patch('users/:id')
  updateUser(@CurrentUser('id') actorId: string, @Param('id') id: string, @Body() body: UpdateUserDto, @Req() request: Request) {
    return this.admin.updateUser(actorId, id, body, request.ip);
  }

  @Post('users/:id/credits')
  credits(
    @CurrentUser('id') actorId: string,
    @Param('id') id: string,
    @Body() body: AdjustCreditsDto,
    @Req() request: Request,
  ) {
    return this.admin.adjustCredits(actorId, id, body.amount, body.reason, body.idempotencyKey, request.ip);
  }

  @Post('users/:id/plan')
  assignPlan(
    @CurrentUser('id') actorId: string,
    @Param('id') id: string,
    @Body() body: AssignPlanDto,
    @Req() request: Request,
  ) {
    return this.admin.assignPlan(actorId, id, body.planCode.toUpperCase(), request.ip);
  }

  @Get('plans')
  plans() {
    return this.admin.listPlans();
  }

  @Patch('plans/:id')
  updatePlan(@CurrentUser('id') actorId: string, @Param('id') id: string, @Body() body: UpdatePlanDto, @Req() request: Request) {
    return this.admin.updatePlan(actorId, id, body, request.ip);
  }

  @Get('generations')
  generations(@Query('page') page?: string) {
    return this.admin.listGenerations(Number(page || 1)).then(([items, total]) => ({ items, total }));
  }

  @Get('payments')
  payments(@Query('page') page?: string) {
    return this.admin.listPayments(Number(page || 1));
  }

  @Get('settings')
  settings() {
    return this.admin.settings();
  }

  @Patch('settings')
  updateSettings(@CurrentUser('id') actorId: string, @Body() body: SettingsDto, @Req() request: Request) {
    const values = Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined));
    return this.admin.updateSettings(actorId, values, request.ip);
  }

  @Get('audit-logs')
  audit(@Query('page') page?: string) {
    return this.admin.listAudit(Number(page || 1));
  }
}
