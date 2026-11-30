import { Module } from '@nestjs/common';
import { LoggingMailer, MAILER } from './mailer';

@Module({
  providers: [LoggingMailer, { provide: MAILER, useExisting: LoggingMailer }],
  exports: [MAILER, LoggingMailer],
})
export class MailModule {}
