import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RoleName } from '@prisma/client';
import bcrypt from 'bcrypt';
import { Request } from 'express';
import { AppEnv } from '../config/env';
import { randomToken, sha256 } from '../common/crypto';
import { addMonths } from '../common/dates';
import { CreditsService } from '../credits/credits.service';
import { MAILER, Mailer } from '../mail/mailer';
import { PrismaService } from '../prisma/prisma.service';
import { ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto } from './dto';

const GENERIC_AUTH = 'Email or password is incorrect.';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppEnv, true>,
    private readonly credits: CreditsService,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  async register(dto: RegisterDto, request: Request) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException({ code: 'EMAIL_IN_USE', message: 'An account with that email already exists.' });
    }
    const role = await this.prisma.role.findUniqueOrThrow({ where: { name: RoleName.USER } });
    const plan = await this.prisma.subscriptionPlan.findUniqueOrThrow({ where: { code: 'FREE' } });
    const passwordHash = await bcrypt.hash(dto.password, this.config.get('BCRYPT_ROUNDS', { infer: true }));
    const verifyToken = randomToken();
    const now = new Date();
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        roleId: role.id,
        emailVerificationHash: sha256(verifyToken),
        emailVerificationExpires: new Date(Date.now() + 1000 * 60 * 60 * 24),
      },
      include: { role: true },
    });
    await this.prisma.creditWallet.create({ data: { userId: user.id, balance: 0, reserved: 0 } });
    await this.credits.grant({
      userId: user.id,
      amount: plan.monthlyCredits,
      idempotencyKey: `grant:signup:${user.id}`,
      reason: 'Free plan credits',
    });
    await this.prisma.userSubscription.create({
      data: {
        userId: user.id,
        planId: plan.id,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: addMonths(now, 1),
      },
    });
    await this.sendVerify(user.email, verifyToken);
    const tokens = await this.issueTokens(user.id, user.email, user.role.name, request);
    return { user: this.publicUser(user), tokens: this.presentTokens(tokens) };
  }

  async login(dto: LoginDto, request: Request) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email }, include: { role: true } });
    if (!user || user.deletedAt) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: GENERIC_AUTH });
    }
    const matches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: GENERIC_AUTH });
    }
    const tokens = await this.issueTokens(user.id, user.email, user.role.name, request);
    return { user: this.publicUser(user), tokens: this.presentTokens(tokens) };
  }

  async refresh(refreshToken: string, request: Request) {
    const tokenHash = sha256(refreshToken);
    const current = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { include: { role: true } } },
    });
    if (!current) {
      throw new UnauthorizedException({ code: 'INVALID_REFRESH', message: 'Refresh token is invalid.' });
    }
    if (current.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: current.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException({
        code: 'REFRESH_REUSED',
        message: 'Refresh token was already used. Sign in again.',
      });
    }
    if (current.expiresAt.getTime() < Date.now() || current.user.deletedAt) {
      throw new UnauthorizedException({ code: 'INVALID_REFRESH', message: 'Refresh token is expired.' });
    }
    const tokens = await this.issueTokens(current.user.id, current.user.email, current.user.role.name, request, current.familyId);
    await this.prisma.refreshToken.update({
      where: { id: current.id },
      data: { revokedAt: new Date(), replacedById: tokens.refreshTokenId },
    });
    return { user: this.publicUser(current.user), tokens: this.presentTokens(tokens) };
  }

  async logout(userId: string | undefined, refreshToken?: string) {
    if (refreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash: sha256(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else if (userId) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { loggedOut: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null } });
    if (user) {
      const token = randomToken();
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetHash: sha256(token),
          passwordResetExpires: new Date(Date.now() + 1000 * 60 * 30),
        },
      });
      const url = `${this.config.get('PUBLIC_APP_URL', { infer: true })}/api/v1/auth/reset-password`;
      await this.mailer.send({
        to: user.email,
        subject: 'Reset your Virtual Staging password',
        text: `Use this token to reset your password within 30 minutes.\nToken: ${token}\nPOST ${url}\nBody: { "token": "${token}", "password": "new-password" }`,
      });
    }
    return { sent: true, message: 'If that email is registered, a reset link has been issued.' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetHash: sha256(dto.token),
        passwordResetExpires: { gt: new Date() },
        deletedAt: null,
      },
    });
    if (!user) {
      throw new BadRequestException({ code: 'INVALID_RESET_TOKEN', message: 'Reset token is invalid or expired.' });
    }
    const passwordHash = await bcrypt.hash(dto.password, this.config.get('BCRYPT_ROUNDS', { infer: true }));
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordResetHash: null, passwordResetExpires: null },
    });
    await this.prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { reset: true };
  }

  async verifyEmail(token: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        emailVerificationHash: sha256(token),
        emailVerificationExpires: { gt: new Date() },
        deletedAt: null,
      },
    });
    if (!user) {
      throw new BadRequestException({ code: 'INVALID_VERIFICATION_TOKEN', message: 'Verification token is invalid or expired.' });
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date(), emailVerificationHash: null, emailVerificationExpires: null },
    });
    return { verified: true };
  }

  async resendVerification(userId: string) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!user) throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Account is not active.' });
    if (user.emailVerifiedAt) return { sent: false, alreadyVerified: true };
    const token = randomToken();
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationHash: sha256(token),
        emailVerificationExpires: new Date(Date.now() + 1000 * 60 * 60 * 24),
      },
    });
    await this.sendVerify(user.email, token);
    return { sent: true, alreadyVerified: false };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, this.config.get('BCRYPT_ROUNDS', { infer: true }));
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { changed: true };
  }

  private async sendVerify(email: string, token: string) {
    const base = this.config.get('PUBLIC_APP_URL', { infer: true });
    await this.mailer.send({
      to: email,
      subject: 'Verify your Virtual Staging email',
      text: `Verify your email within 24 hours.\nToken: ${token}\nOpen ${base}/api/v1/auth/verify-email?token=${token}\nOr POST ${base}/api/v1/auth/verify-email with { "token": "${token}" }`,
    });
  }

  private async issueTokens(
    userId: string,
    email: string,
    role: RoleName,
    request: Request,
    familyId = randomToken(),
  ) {
    const accessToken = await this.jwt.signAsync(
      { sub: userId, email, role, type: 'access' },
      {
        secret: this.config.get('JWT_SECRET', { infer: true }),
        expiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
      },
    );
    const refreshToken = randomToken();
    const record = await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: sha256(refreshToken),
        familyId,
        expiresAt: new Date(Date.now() + this.config.get('JWT_REFRESH_TTL_SECONDS', { infer: true }) * 1000),
        userAgent: request.headers['user-agent']?.toString().slice(0, 255),
        ip: request.ip,
      },
    });
    return {
      accessToken,
      refreshToken,
      expiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
      refreshTokenId: record.id,
    };
  }

  private presentTokens(tokens: { accessToken: string; refreshToken: string; expiresIn: number }) {
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }

  publicUser(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    emailVerifiedAt: Date | null;
    createdAt: Date;
    role: { name: RoleName };
  }) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role.name,
      emailVerified: Boolean(user.emailVerifiedAt),
      createdAt: user.createdAt,
    };
  }
}
