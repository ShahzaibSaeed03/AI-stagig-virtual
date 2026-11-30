import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppEnv } from '../config/env';
import { LocalStorageService } from './local-storage.service';
import { S3StorageService } from './s3-storage.service';
import { STORAGE, StorageService } from './storage.service';

@Module({
  providers: [
    {
      provide: STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>): StorageService => {
        if (config.get('STORAGE_DRIVER', { infer: true }) === 's3') {
          return new S3StorageService(config);
        }
        return new LocalStorageService(config);
      },
    },
  ],
  exports: [STORAGE],
})
export class StorageModule {}
