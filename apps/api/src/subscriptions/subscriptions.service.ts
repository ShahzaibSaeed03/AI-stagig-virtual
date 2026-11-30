import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SubscriptionStatus } from '@prisma/client';
import { addMonths } from '../common/dates';
import { CreditsService } from '../credits/credits.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
  ) {}

  listPlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async current(userId: string) {
    await this.ensureCurrentPeriod(userId);
    return this.prisma.userSubscription.findUnique({
      where: { userId },
      include: { plan: true },
    });
  }

  async ensureCurrentPeriod(userId: string) {
    const subscription = await this.prisma.userSubscription.findUnique({
      where: { userId },
      include: { plan: true },
    });
    if (!subscription || subscription.status !== SubscriptionStatus.ACTIVE) return subscription;
    if (subscription.currentPeriodEnd.getTime() > Date.now()) return subscription;
    const start = new Date();
    const end = addMonths(start, 1);
    const periodKey = start.toISOString().slice(0, 10);
    await this.credits.grant({
      userId,
      amount: subscription.plan.monthlyCredits,
      idempotencyKey: `grant:period:${userId}:${subscription.plan.code}:${periodKey}`,
      reason: `${subscription.plan.name} monthly credits`,
    });
    return this.prisma.userSubscription.update({
      where: { id: subscription.id },
      data: { currentPeriodStart: start, currentPeriodEnd: end, status: SubscriptionStatus.ACTIVE },
      include: { plan: true },
    });
  }

  async changePlan(userId: string, planCode: string) {
    const plan = await this.prisma.subscriptionPlan.findFirst({ where: { code: planCode, active: true } });
    if (!plan) {
      throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'That plan is not available.' });
    }
    const subscription = await this.prisma.userSubscription.findUnique({ where: { userId }, include: { plan: true } });
    if (!subscription) {
      throw new BadRequestException({ code: 'NO_SUBSCRIPTION', message: 'This account has no subscription.' });
    }
    if (subscription.plan.code === plan.code && subscription.currentPeriodEnd.getTime() > Date.now()) {
      return this.prisma.userSubscription.findUnique({ where: { userId }, include: { plan: true, payments: { take: 1, orderBy: { createdAt: 'desc' } } } });
    }
    const now = new Date();
    const monthKey = now.toISOString().slice(0, 7);
    const updated = await this.prisma.userSubscription.update({
      where: { id: subscription.id },
      data: {
        planId: plan.id,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: now,
        currentPeriodEnd: addMonths(now, 1),
      },
      include: { plan: true },
    });
    await this.credits.grant({
      userId,
      amount: plan.monthlyCredits,
      idempotencyKey: `grant:plan-change:${userId}:${plan.code}:${monthKey}`,
      reason: `${plan.name} plan credits`,
    });
    let payment = null;
    if (plan.priceCents > 0) {
      payment = await this.prisma.payment.create({
        data: {
          userId,
          subscriptionId: updated.id,
          amountCents: plan.priceCents,
          currency: plan.currency,
          status: 'PENDING',
          provider: 'manual',
          metadata: {
            note: 'Stripe is not connected. This payment row records the amount due and does not capture funds.',
            planCode: plan.code,
          },
        },
      });
    }
    return { subscription: updated, payment, billing: plan.priceCents > 0 ? 'not_collected' : 'included' };
  }
}
