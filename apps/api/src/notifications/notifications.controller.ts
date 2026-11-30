import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser('id') userId: string) {
    const jobs = await this.prisma.generationJob.findMany({
      where: { userId, deletedAt: null, status: { in: ['COMPLETED', 'FAILED', 'CANCELLED'] } },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      include: { project: { select: { name: true } } },
    });
    return jobs.map((job) => ({
      id: job.id,
      type: `generation.${job.status.toLowerCase()}`,
      title:
        job.status === 'COMPLETED'
          ? `${job.project.name} is staged`
          : job.status === 'FAILED'
            ? `${job.project.name} staging failed`
            : `${job.project.name} staging was cancelled`,
      body: job.errorMessage,
      createdAt: job.updatedAt,
    }));
  }
}
