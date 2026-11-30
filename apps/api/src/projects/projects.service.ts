import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto, UpdateProjectDto } from './projects.dto';

const projectInclude = {
  images: { where: { deletedAt: null }, orderBy: { createdAt: 'desc' as const } },
  generations: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
    include: { generatedImages: { where: { deletedAt: null }, orderBy: { variationIndex: 'asc' as const } } },
    take: 20,
  },
} satisfies Prisma.ProjectInclude;

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateProjectDto) {
    return this.prisma.project.create({
      data: {
        userId,
        name: dto.name.trim(),
        description: dto.description?.trim(),
        roomType: dto.roomType,
      },
    });
  }

  async list(userId: string, page = 1, pageSize = 20) {
    const take = Math.min(Math.max(pageSize, 1), 50);
    const skip = (Math.max(page, 1) - 1) * take;
    const where = { userId, deletedAt: null };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.project.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
        include: {
          images: { where: { deletedAt: null }, take: 1, orderBy: { createdAt: 'desc' } },
          _count: { select: { generations: { where: { deletedAt: null } }, images: { where: { deletedAt: null } } } },
        },
      }),
      this.prisma.project.count({ where }),
    ]);
    return { items, total, page: Math.max(page, 1), pageSize: take };
  }

  async get(userId: string, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, userId, deletedAt: null },
      include: projectInclude,
    });
    if (!project) throw new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    return project;
  }

  async update(userId: string, id: string, dto: UpdateProjectDto) {
    await this.get(userId, id);
    return this.prisma.project.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
        roomType: dto.roomType,
      },
    });
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.project.update({ where: { id }, data: { deletedAt: now } }),
      this.prisma.uploadedImage.updateMany({ where: { projectId: id, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.generationJob.updateMany({ where: { projectId: id, deletedAt: null }, data: { deletedAt: now } }),
    ]);
    return { deleted: true };
  }
}
