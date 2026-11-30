import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AppEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

interface AccessPayload {
  sub: string;
  email: string;
  role: 'USER' | 'ADMIN';
  type: 'access';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService<AppEnv, true>,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_SECRET', { infer: true }),
    });
  }

  async validate(payload: AccessPayload) {
    if (!payload?.sub || payload.type !== 'access') {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Invalid access token.' });
    }
    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      include: { role: true },
    });
    if (!user) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Account is not active.' });
    }
    return { id: user.id, email: user.email, role: user.role.name };
  }
}
