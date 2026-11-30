import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const mapped = mapException(exception);
    if (mapped.status >= 500) {
      const stack = exception instanceof Error ? exception.stack : String(exception);
      this.logger.error(stack);
    }
    response.status(mapped.status).json({
      success: false,
      data: null,
      error: {
        code: mapped.code,
        message: mapped.message,
        details: mapped.details,
      },
    });
  }
}

function mapException(exception: unknown): { status: number; code: string; message: string; details: unknown } {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const body = exception.getResponse();
    if (typeof body === 'string') {
      return { status, code: defaultCode(status), message: body, details: null };
    }
    const record = body as { message?: string | string[]; code?: string; error?: string; details?: unknown };
    const rawMessage = record.message;
    const message = Array.isArray(rawMessage) ? rawMessage.join(', ') : rawMessage || defaultMessage(status);
    const code =
      record.code ||
      (Array.isArray(rawMessage) ? 'VALIDATION_ERROR' : undefined) ||
      defaultCode(status);
    return {
      status,
      code,
      message,
      details: record.details ?? (Array.isArray(rawMessage) ? rawMessage : null),
    };
  }
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    if (exception.code === 'P2002') {
      return { status: 409, code: 'CONFLICT', message: 'That value is already in use.', details: null };
    }
    if (exception.code === 'P2025') {
      return { status: 404, code: 'NOT_FOUND', message: 'Record not found.', details: null };
    }
    return { status: 400, code: 'DATABASE_ERROR', message: 'The request could not be saved.', details: null };
  }
  const details =
    process.env.NODE_ENV !== 'production' && exception instanceof Error ? exception.message : null;
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'INTERNAL_ERROR',
    message: 'Something went wrong.',
    details,
  };
}

function defaultCode(status: number): string {
  if (status === 400) return 'BAD_REQUEST';
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 429) return 'RATE_LIMITED';
  return 'HTTP_ERROR';
}

function defaultMessage(status: number): string {
  if (status === 401) return 'Authentication is required.';
  if (status === 403) return 'You do not have access to this resource.';
  if (status === 404) return 'Not found.';
  return 'Request failed.';
}
