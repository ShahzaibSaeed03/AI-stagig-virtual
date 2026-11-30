import { Injectable, Logger } from '@nestjs/common';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
}

export const MAILER = Symbol('MAILER');

export interface Mailer {
  send(message: OutboundEmail): Promise<void>;
}

export const devMailbox: OutboundEmail[] = [];

@Injectable()
export class LoggingMailer implements Mailer {
  private readonly logger = new Logger(LoggingMailer.name);

  async send(message: OutboundEmail): Promise<void> {
    devMailbox.push(message);
    if (devMailbox.length > 200) devMailbox.shift();
    this.logger.log(`Dev mail to ${message.to}\nSubject: ${message.subject}\n${message.text}`);
  }
}
