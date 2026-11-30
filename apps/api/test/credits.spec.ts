import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { CreditsService } from '../src/credits/credits.service';
import { devMailbox } from '../src/mail/mailer';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, resetDatabase } from './app';

describe('credits', () => {
  let app: INestApplication;
  let credits: CreditsService;
  let userId: string;

  beforeAll(async () => {
    app = await createTestApp();
    credits = app.get(CreditsService);
  });

  beforeEach(async () => {
    devMailbox.length = 0;
    await resetDatabase(app);
    const registered = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
      email: 'credits@example.com',
      password: 'StageRoom1',
      firstName: 'Credit',
      lastName: 'User',
    });
    userId = registered.body.data.user.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('reserves, captures, and releases once even when the same idempotency key is retried', async () => {
    const before = await credits.getWallet(userId);
    expect(before?.balance).toBe(10);

    const first = await credits.reserve({ userId, amount: 4, idempotencyKey: 'reserve-once', reason: 'test' });
    const retry = await credits.reserve({ userId, amount: 4, idempotencyKey: 'reserve-once', reason: 'test' });
    expect(retry.id).toBe(first.id);
    const reserved = await credits.getWallet(userId);
    expect(reserved?.balance).toBe(6);
    expect(reserved?.reserved).toBe(4);

    const captured = await credits.capture({ userId, amount: 4, idempotencyKey: 'capture-once' });
    const capturedAgain = await credits.capture({ userId, amount: 4, idempotencyKey: 'capture-once' });
    expect(capturedAgain.id).toBe(captured.id);
    const afterCapture = await credits.getWallet(userId);
    expect(afterCapture?.balance).toBe(6);
    expect(afterCapture?.reserved).toBe(0);

    await credits.reserve({ userId, amount: 3, idempotencyKey: 'reserve-release' });
    await credits.release({ userId, amount: 3, idempotencyKey: 'release-once' });
    await credits.release({ userId, amount: 3, idempotencyKey: 'release-once' });
    const restored = await credits.getWallet(userId);
    expect(restored?.balance).toBe(6);
    expect(restored?.reserved).toBe(0);

    await expect(credits.reserve({ userId, amount: 100, idempotencyKey: 'too-many' })).rejects.toThrow(/credits/i);
    const unchanged = await credits.getWallet(userId);
    expect(unchanged?.balance).toBe(6);
  });

  it('does not let two concurrent reserves overdraw the wallet', async () => {
    const prisma = app.get(PrismaService);
    await prisma.creditWallet.update({ where: { userId }, data: { balance: 5, reserved: 0 } });
    const results = await Promise.allSettled([
      credits.reserve({ userId, amount: 5, idempotencyKey: 'race-a' }),
      credits.reserve({ userId, amount: 5, idempotencyKey: 'race-b' }),
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    expect(fulfilled).toHaveLength(1);
    const wallet = await credits.getWallet(userId);
    expect(wallet?.balance).toBe(0);
    expect(wallet?.reserved).toBe(5);
  });
});
