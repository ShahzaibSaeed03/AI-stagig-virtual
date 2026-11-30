import { Body, Controller, Delete, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators';
import { ChangePasswordDto, UpdateProfileDto } from '../auth/dto';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  @Get('me')
  async me(@CurrentUser('id') userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { role: true, subscription: { include: { plan: true } }, wallet: true },
    });
    return {
      ...this.auth.publicUser(user),
      subscription: user.subscription
        ? {
            status: user.subscription.status,
            plan: user.subscription.plan,
            currentPeriodEnd: user.subscription.currentPeriodEnd,
          }
        : null,
      credits: { balance: user.wallet?.balance ?? 0, reserved: user.wallet?.reserved ?? 0 },
    };
  }

  @Patch('me')
  async update(@CurrentUser('id') userId: string, @Body() body: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { firstName: body.firstName?.trim(), lastName: body.lastName?.trim() },
      include: { role: true },
    });
    return this.auth.publicUser(user);
  }

  @Patch('me/password')
  changePassword(@CurrentUser('id') userId: string, @Body() body: ChangePasswordDto) {
    return this.auth.changePassword(userId, body.currentPassword, body.newPassword);
  }

  @Delete('me')
  async remove(@CurrentUser('id') userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { deletedAt: new Date() } });
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { deleted: true };
  }
}
