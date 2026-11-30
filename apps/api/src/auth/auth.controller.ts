import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { CurrentUser, Public } from '../common/decorators';
import { AuthService } from './auth.service';
import { ForgotPasswordDto, LoginDto, LogoutDto, RefreshDto, RegisterDto, ResetPasswordDto, VerifyEmailDto } from './dto';

@ApiTags('auth')
@Throttle({ default: { limit: 20, ttl: 60_000 } })
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() body: RegisterDto, @Req() request: Request) {
    return this.auth.register(body, request);
  }

  @Public()
  @Post('login')
  login(@Body() body: LoginDto, @Req() request: Request) {
    return this.auth.login(body, request);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() body: RefreshDto, @Req() request: Request) {
    return this.auth.refresh(body.refreshToken, request);
  }

  @Public()
  @Post('logout')
  logout(@Body() body: LogoutDto, @CurrentUser('id') userId?: string) {
    return this.auth.logout(userId, body.refreshToken);
  }

  @Public()
  @Post('forgot-password')
  forgot(@Body() body: ForgotPasswordDto) {
    return this.auth.forgotPassword(body);
  }

  @Public()
  @Post('reset-password')
  reset(@Body() body: ResetPasswordDto) {
    return this.auth.resetPassword(body);
  }

  @Public()
  @Post('verify-email')
  verify(@Body() body: VerifyEmailDto) {
    return this.auth.verifyEmail(body.token);
  }

  @Public()
  @Get('verify-email')
  verifyFromLink(@Query('token') token: string) {
    return this.auth.verifyEmail(token || '');
  }

  @ApiBearerAuth()
  @Post('resend-verification')
  resend(@CurrentUser('id') userId: string) {
    return this.auth.resendVerification(userId);
  }
}
