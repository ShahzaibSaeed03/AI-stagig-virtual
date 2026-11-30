import { ImageQuality, Prisma, PrismaClient, RoleName } from '@prisma/client';
import bcrypt from 'bcrypt';
import { addMonths } from '../common/dates';

export const PLAN_SEEDS: Array<{
  code: string;
  name: string;
  description: string;
  monthlyCredits: number;
  maxImageSizeMb: number;
  allowedQualities: ImageQuality[];
  maxConcurrentGenerations: number;
  maxVariations: number;
  priceCents: number;
  sortOrder: number;
}> = [
  {
    code: 'FREE',
    name: 'Free',
    description: 'Stage a few rooms while you evaluate the product.',
    monthlyCredits: 10,
    maxImageSizeMb: 5,
    allowedQualities: [ImageQuality.STANDARD],
    maxConcurrentGenerations: 1,
    maxVariations: 1,
    priceCents: 0,
    sortOrder: 0,
  },
  {
    code: 'STARTER',
    name: 'Starter',
    description: 'For an individual agent staging listings through the month.',
    monthlyCredits: 100,
    maxImageSizeMb: 10,
    allowedQualities: [ImageQuality.STANDARD, ImageQuality.HIGH],
    maxConcurrentGenerations: 2,
    maxVariations: 2,
    priceCents: 2900,
    sortOrder: 1,
  },
  {
    code: 'PROFESSIONAL',
    name: 'Professional',
    description: 'Higher volume, ultra quality, and more concurrent jobs.',
    monthlyCredits: 500,
    maxImageSizeMb: 15,
    allowedQualities: [ImageQuality.STANDARD, ImageQuality.HIGH, ImageQuality.ULTRA],
    maxConcurrentGenerations: 5,
    maxVariations: 4,
    priceCents: 9900,
    sortOrder: 2,
  },
  {
    code: 'AGENCY',
    name: 'Agency',
    description: 'Brokerage volume with the highest concurrency and file size.',
    monthlyCredits: 2000,
    maxImageSizeMb: 20,
    allowedQualities: [ImageQuality.STANDARD, ImageQuality.HIGH, ImageQuality.ULTRA],
    maxConcurrentGenerations: 10,
    maxVariations: 4,
    priceCents: 29900,
    sortOrder: 3,
  },
];

export const DEV_ADMIN_EMAIL = 'admin@virtualstaging.local';
export const DEV_ADMIN_PASSWORD = 'Admin123!';

type Db = PrismaClient | Prisma.TransactionClient;

export async function seedReferenceData(prisma: Db) {
  await prisma.role.upsert({
    where: { name: RoleName.USER },
    update: { description: 'Standard account' },
    create: { name: RoleName.USER, description: 'Standard account' },
  });
  await prisma.role.upsert({
    where: { name: RoleName.ADMIN },
    update: { description: 'Operator account' },
    create: { name: RoleName.ADMIN, description: 'Operator account' },
  });
  for (const plan of PLAN_SEEDS) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: plan,
      create: plan,
    });
  }
  await prisma.adminSetting.upsert({
    where: { key: 'maintenanceMode' },
    update: {},
    create: { key: 'maintenanceMode', value: false },
  });
  await prisma.adminSetting.upsert({
    where: { key: 'geminiImageModel' },
    update: {},
    create: { key: 'geminiImageModel', value: '' },
  });
}

export async function seedDevAdmin(prisma: PrismaClient) {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_SEED !== 'true') {
    return { created: false, reason: 'skipped in production' };
  }
  await seedReferenceData(prisma);
  const existing = await prisma.user.findUnique({ where: { email: DEV_ADMIN_EMAIL } });
  if (existing) return { created: false, reason: 'already exists' };
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: RoleName.ADMIN } });
  const free = await prisma.subscriptionPlan.findUniqueOrThrow({ where: { code: 'AGENCY' } });
  const rounds = Number(process.env.BCRYPT_ROUNDS || 12);
  const now = new Date();
  const user = await prisma.user.create({
    data: {
      email: DEV_ADMIN_EMAIL,
      passwordHash: await bcrypt.hash(DEV_ADMIN_PASSWORD, rounds),
      firstName: 'Dev',
      lastName: 'Admin',
      roleId: adminRole.id,
      emailVerifiedAt: now,
    },
  });
  await prisma.creditWallet.create({ data: { userId: user.id, balance: free.monthlyCredits } });
  await prisma.creditTransaction.create({
    data: {
      walletId: (await prisma.creditWallet.findUniqueOrThrow({ where: { userId: user.id } })).id,
      userId: user.id,
      type: 'GRANT',
      amount: free.monthlyCredits,
      balanceAfter: free.monthlyCredits,
      reservedAfter: 0,
      idempotencyKey: `grant:seed-admin:${user.id}`,
      reason: 'Dev admin seed credits',
    },
  });
  await prisma.userSubscription.create({
    data: {
      userId: user.id,
      planId: free.id,
      status: 'ACTIVE',
      currentPeriodStart: now,
      currentPeriodEnd: addMonths(now, 1),
    },
  });
  return { created: true, email: DEV_ADMIN_EMAIL };
}
