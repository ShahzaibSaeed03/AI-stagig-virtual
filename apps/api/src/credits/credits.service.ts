import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CreditTransaction, CreditTransactionType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface WalletRow {
  id: string;
  balance: number;
  reserved: number;
  version: number;
}

export interface CreditMutation {
  userId: string;
  amount: number;
  idempotencyKey: string;
  jobId?: string;
  reason?: string;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class CreditsService {
  constructor(private readonly prisma: PrismaService) {}

  getWallet(userId: string) {
    return this.prisma.creditWallet.findUnique({ where: { userId } });
  }

  listTransactions(userId: string, page = 1, pageSize = 20) {
    const take = Math.min(Math.max(pageSize, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    return this.prisma.$transaction([
      this.prisma.creditTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.creditTransaction.count({ where: { userId } }),
    ]);
  }

  reserve(input: CreditMutation, tx?: Prisma.TransactionClient) {
    return this.mutate(input, 'RESERVE', tx);
  }

  capture(input: CreditMutation, tx?: Prisma.TransactionClient) {
    return this.mutate(input, 'CAPTURE', tx);
  }

  release(input: CreditMutation, tx?: Prisma.TransactionClient) {
    return this.mutate(input, 'RELEASE', tx);
  }

  grant(input: CreditMutation, tx?: Prisma.TransactionClient) {
    return this.mutate(input, 'GRANT', tx);
  }

  adjust(input: CreditMutation, tx?: Prisma.TransactionClient) {
    return this.mutate(input, 'ADJUSTMENT', tx);
  }

  private async mutate(
    input: CreditMutation,
    type: CreditTransactionType,
    existingTx?: Prisma.TransactionClient,
  ): Promise<CreditTransaction> {
    if (!Number.isInteger(input.amount) || input.amount === 0 || (type !== 'ADJUSTMENT' && input.amount < 0)) {
      throw new BadRequestException({
        code: 'INVALID_CREDIT_AMOUNT',
        message: 'Credit amount must be a positive whole number.',
      });
    }
    const run = (tx: Prisma.TransactionClient) => this.apply(tx, input, type);
    try {
      if (existingTx) return await run(existingTx);
      return await this.prisma.$transaction(run);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.prisma.creditTransaction.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existing) return existing;
      }
      throw error;
    }
  }

  private async apply(
    tx: Prisma.TransactionClient,
    input: CreditMutation,
    type: CreditTransactionType,
  ): Promise<CreditTransaction> {
    const existing = await tx.creditTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) return existing;

    const rows = await tx.$queryRaw<WalletRow[]>`
      SELECT id, balance, reserved, version
      FROM "CreditWallet"
      WHERE "userId" = ${input.userId}
      FOR UPDATE
    `;
    const wallet = rows[0];
    if (!wallet) {
      throw new NotFoundException({ code: 'WALLET_NOT_FOUND', message: 'Credit wallet not found.' });
    }

    let balance = wallet.balance;
    let reserved = wallet.reserved;
    if (type === 'RESERVE') {
      if (balance < input.amount) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_CREDITS',
          message: `This staging needs ${input.amount} credits and the wallet has ${balance} available.`,
        });
      }
      balance -= input.amount;
      reserved += input.amount;
    } else if (type === 'CAPTURE') {
      if (reserved < input.amount) {
        throw new BadRequestException({
          code: 'RESERVATION_MISSING',
          message: 'Cannot capture credits that were not reserved.',
        });
      }
      reserved -= input.amount;
    } else if (type === 'RELEASE') {
      if (reserved < input.amount) {
        throw new BadRequestException({
          code: 'RESERVATION_MISSING',
          message: 'Cannot release credits that were not reserved.',
        });
      }
      reserved -= input.amount;
      balance += input.amount;
    } else if (type === 'GRANT') {
      balance += input.amount;
    } else if (type === 'ADJUSTMENT') {
      balance += input.amount;
      if (balance < 0) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_CREDITS',
          message: 'That adjustment would make the available balance negative.',
        });
      }
    }

    await tx.creditWallet.update({
      where: { id: wallet.id },
      data: { balance, reserved, version: { increment: 1 } },
    });
    return tx.creditTransaction.create({
      data: {
        walletId: wallet.id,
        userId: input.userId,
        type,
        amount: input.amount,
        balanceAfter: balance,
        reservedAfter: reserved,
        idempotencyKey: input.idempotencyKey,
        jobId: input.jobId,
        reason: input.reason,
        metadata: input.metadata,
      },
    });
  }
}
