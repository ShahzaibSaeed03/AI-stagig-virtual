import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppEnv } from './config/env';
import { PrismaService } from './prisma/prisma.service';
import { REDIS } from './redis/redis.module';
import Redis from 'ioredis';

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api/v1');
  app.use(helmet({ contentSecurityPolicy: false }));
  const config = app.get(ConfigService) as ConfigService<AppEnv, true>;
  const origin = config.get('CORS_ORIGIN', { infer: true });
  app.enableCors({
    origin: origin ? origin.split(',').map((value) => value.trim()) : true,
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  if (config.get('NODE_ENV', { infer: true }) !== 'test') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Virtual Staging API')
        .setDescription('Upload empty rooms, stage them with Gemini, and manage credits.')
        .setVersion('1.0.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
  return app;
}

export async function waitForDependencies(app: INestApplication) {
  const prisma = app.get(PrismaService);
  const redis = app.get<Redis>(REDIS);
  const deadline = Date.now() + 60_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const pong = await redis.ping();
      if (pong !== 'PONG') throw new Error('Redis did not respond to PING');
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  const message = lastError instanceof Error ? lastError.message : 'unknown error';
  throw new Error(`Timed out waiting for Postgres and Redis. Last error: ${message}`);
}
