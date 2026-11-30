import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ImageQuality, Prisma, RoleName } from '@prisma/client';
import { assertImageModel } from '../ai/image-models';
import { CreditsService } from '../credits/credits.service';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  async listUsers(query = '', page = 1, pageSize = 20) {
    const take = Math.min(Math.max(pageSize, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const where: Prisma.UserWhereInput = {
      ...(query
        ? {
            OR: [
              { email: { contains: query, mode: 'insensitive' } },
              { firstName: { contains: query, mode: 'insensitive' } },
              { lastName: { contains: query, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { role: true, wallet: true, subscription: { include: { plan: true } } },
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      items: items.map((user) => ({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role.name,
        emailVerified: Boolean(user.emailVerifiedAt),
        disabled: Boolean(user.deletedAt),
        createdAt: user.createdAt,
        credits: { balance: user.wallet?.balance ?? 0, reserved: user.wallet?.reserved ?? 0 },
        plan: user.subscription?.plan.code ?? null,
      })),
      total,
      page: Math.max(page, 1),
      pageSize: take,
    };
  }

  async getUser(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        role: true,
        wallet: true,
        subscription: { include: { plan: true } },
        creditTransactions: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found.' });
    return user;
  }

  async updateUser(actorId: string, id: string, input: { role?: RoleName; disabled?: boolean; firstName?: string; lastName?: string }, ip?: string) {
    const user = await this.getUser(id);
    const role = input.role ? await this.prisma.role.findUnique({ where: { name: input.role } }) : null;
    if (input.role && !role) throw new BadRequestException({ code: 'ROLE_NOT_FOUND', message: 'Unknown role.' });
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        firstName: input.firstName?.trim(),
        lastName: input.lastName?.trim(),
        roleId: role?.id,
        deletedAt: input.disabled === true ? user.deletedAt ?? new Date() : input.disabled === false ? null : undefined,
      },
      include: { role: true },
    });
    if (input.disabled === true) {
      await this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await this.audit(actorId, 'user.update', 'User', id, input, ip);
    return updated;
  }

  async adjustCredits(actorId: string, userId: string, amount: number, reason: string, idempotencyKey: string, ip?: string) {
    await this.getUser(userId);
    const transaction = await this.credits.adjust({
      userId,
      amount,
      reason,
      idempotencyKey,
      metadata: { actorId },
    });
    await this.audit(actorId, 'credits.adjust', 'User', userId, { amount, reason }, ip);
    return transaction;
  }

  async updatePlan(
    actorId: string,
    id: string,
    input: {
      name?: string;
      description?: string;
      monthlyCredits?: number;
      maxImageSizeMb?: number;
      allowedQualities?: ImageQuality[];
      maxConcurrentGenerations?: number;
      maxVariations?: number;
      priceCents?: number;
      active?: boolean;
    },
    ip?: string,
  ) {
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'Plan not found.' });
    const updated = await this.prisma.subscriptionPlan.update({ where: { id }, data: input });
    await this.audit(actorId, 'plan.update', 'SubscriptionPlan', id, input, ip);
    return updated;
  }

  listPlans() {
    return this.prisma.subscriptionPlan.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  listGenerations(page = 1, pageSize = 30) {
    const take = Math.min(pageSize, 100);
    const skip = (Math.max(page, 1) - 1) * take;
    return this.prisma.$transaction([
      this.prisma.generationJob.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { user: { select: { id: true, email: true } }, project: { select: { name: true } } },
      }),
      this.prisma.generationJob.count({ where: { deletedAt: null } }),
    ]);
  }

  async settings() {
    const rows = await this.prisma.adminSetting.findMany({ orderBy: { key: 'asc' } });
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  }

  async updateSettings(actorId: string, values: Record<string, unknown>, ip?: string) {
    if ('geminiImageModel' in values) {
      const model = String(values.geminiImageModel ?? '').trim();
      if (model) assertImageModel(model);
      values.geminiImageModel = model;
    }
    if ('maintenanceMode' in values) {
      values.maintenanceMode = Boolean(values.maintenanceMode);
    }
    for (const [key, value] of Object.entries(values)) {
      await this.prisma.adminSetting.upsert({
        where: { key },
        update: { value: value as Prisma.InputJsonValue, updatedById: actorId },
        create: { key, value: value as Prisma.InputJsonValue, updatedById: actorId },
      });
    }
    await this.audit(actorId, 'settings.update', 'AdminSetting', null, values, ip);
    return this.settings();
  }

  listPayments(page = 1) {
    const take = 30;
    const skip = (Math.max(page, 1) - 1) * take;
    return this.prisma.payment.findMany({
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { user: { select: { email: true } } },
    });
  }

  listAudit(page = 1) {
    const take = 50;
    const skip = (Math.max(page, 1) - 1) * take;
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { actor: { select: { email: true } } },
    });
  }

  assignPlan(actorId: string, userId: string, planCode: string, ip?: string) {
    return this.subscriptions.changePlan(userId, planCode).then(async (result) => {
      await this.audit(actorId, 'subscription.assign', 'User', userId, { planCode }, ip);
      return result;
    });
  }

  private audit(actorId: string, action: string, entityType: string, entityId: string | null, metadata: unknown, ip?: string) {
    return this.prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        metadata: metadata as Prisma.InputJsonValue,
        ip,
      },
    });
  }
}
