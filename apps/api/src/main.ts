import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { configureApp, waitForDependencies } from './bootstrap';
import { AppEnv } from './config/env';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  configureApp(app);
  await waitForDependencies(app);
  const config = app.get(ConfigService) as ConfigService<AppEnv, true>;
  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  Logger.log(`API listening on http://localhost:${port}`, 'Bootstrap');
  Logger.log(`Swagger at http://localhost:${port}/api/docs`, 'Bootstrap');
  Logger.log(`Health at http://localhost:${port}/api/v1/health`, 'Bootstrap');
}

bootstrap().catch((error) => {
  Logger.error(error instanceof Error ? error.stack : error, 'Bootstrap');
  process.exit(1);
});
