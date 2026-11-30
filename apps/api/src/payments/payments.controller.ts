import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  async mine(@CurrentUser('id') userId: string, @Query('page') page?: string) {
    const take = 20;
    const skip = (Math.max(Number(page || 1), 1) - 1) * take;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.payment.count({ where: { userId } }),
    ]);
    return { items, total, page: Number(page || 1), pageSize: take };
  }
}
