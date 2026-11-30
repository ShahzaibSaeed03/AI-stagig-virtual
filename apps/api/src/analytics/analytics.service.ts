import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { startOfMonth } from '../common/dates';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard(userId: string) {
    const monthStart = startOfMonth();
    const [projects, generations, completed, failed, wallet, subscription, recentProjects, recentGenerations, monthJobs] =
      await Promise.all([
        this.prisma.project.count({ where: { userId, deletedAt: null } }),
        this.prisma.generationJob.count({ where: { userId, deletedAt: null } }),
        this.prisma.generationJob.count({ where: { userId, deletedAt: null, status: 'COMPLETED' } }),
        this.prisma.generationJob.count({ where: { userId, deletedAt: null, status: 'FAILED' } }),
        this.prisma.creditWallet.findUnique({ where: { userId } }),
        this.prisma.userSubscription.findUnique({ where: { userId }, include: { plan: true } }),
        this.prisma.project.findMany({
          where: { userId, deletedAt: null },
          orderBy: { updatedAt: 'desc' },
          take: 5,
          include: { images: { where: { deletedAt: null }, take: 1, orderBy: { createdAt: 'desc' } } },
        }),
        this.prisma.generationJob.findMany({
          where: { userId, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 6,
          include: {
            project: { select: { id: true, name: true } },
            generatedImages: { where: { deletedAt: null }, take: 1 },
          },
        }),
        this.prisma.generationJob.findMany({
          where: { userId, deletedAt: null, createdAt: { gte: monthStart } },
          select: { createdAt: true, status: true, creditCost: true, creditsCaptured: true },
        }),
      ]);
    const usageByDay = new Map<string, number>();
    let creditsUsedThisMonth = 0;
    for (const job of monthJobs) {
      const day = job.createdAt.toISOString().slice(0, 10);
      usageByDay.set(day, (usageByDay.get(day) ?? 0) + 1);
      if (job.creditsCaptured) creditsUsedThisMonth += job.creditCost;
    }
    return {
      totals: { projects, generations, completed, failed },
      credits: {
        balance: wallet?.balance ?? 0,
        reserved: wallet?.reserved ?? 0,
        monthlyAllowance: subscription?.plan.monthlyCredits ?? 0,
        usedThisMonth: creditsUsedThisMonth,
      },
      plan: subscription?.plan ?? null,
      monthlyUsage: [...usageByDay.entries()].map(([date, count]) => ({ date, count })),
      recentProjects,
      recentGenerations,
      stats: {
        successRate: generations === 0 ? 0 : Math.round((completed / generations) * 1000) / 10,
      },
    };
  }

  async adminOverview() {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [users, newUsers, subscriptions, generations, completed, failed, usage, recentFailures] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { deletedAt: null, createdAt: { gte: since } } }),
      this.prisma.userSubscription.groupBy({ by: ['planId'], _count: { _all: true }, where: { status: 'ACTIVE' } }),
      this.prisma.generationJob.count({ where: { deletedAt: null } }),
      this.prisma.generationJob.count({ where: { deletedAt: null, status: 'COMPLETED' } }),
      this.prisma.generationJob.count({ where: { deletedAt: null, status: 'FAILED' } }),
      this.prisma.aIUsageLog.aggregate({
        _count: { _all: true },
        _avg: { latencyMs: true },
        _sum: { inputTokens: true, outputTokens: true, imageCount: true },
        where: { createdAt: { gte: since } },
      }),
      this.prisma.generationJob.findMany({
        where: { status: 'FAILED', deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { id: true, errorMessage: true, model: true, createdAt: true, userId: true },
      }),
    ]);
    const plans = await this.prisma.subscriptionPlan.findMany();
    const planName = new Map(plans.map((plan) => [plan.id, plan.name]));
    const failedCalls = await this.prisma.aIUsageLog.count({ where: { success: false, createdAt: { gte: since } } });
    return {
      users: { total: users, new30d: newUsers },
      subscriptions: subscriptions.map((row) => ({
        plan: planName.get(row.planId) ?? row.planId,
        count: row._count._all,
      })),
      generations: { total: generations, completed, failed },
      ai: {
        calls30d: usage._count._all,
        failures30d: failedCalls,
        inputTokens: usage._sum.inputTokens ?? 0,
        outputTokens: usage._sum.outputTokens ?? 0,
        images: usage._sum.imageCount ?? 0,
        avgLatencyMs: Math.round(usage._avg.latencyMs ?? 0),
      },
      recentFailures,
    };
  }
}

export type AdminOverview = Prisma.JsonObject;
