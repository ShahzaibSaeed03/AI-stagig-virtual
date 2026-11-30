import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream } from 'fs';
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import { AppEnv } from '../config/env';
import { SaveObjectInput, SignedDownload, StorageService } from './storage.service';

@Injectable()
export class LocalStorageService implements StorageService {
  readonly driver = 'local' as const;
  private readonly root: string;

  constructor(config: ConfigService<AppEnv, true>) {
    this.root = path.resolve(config.get('UPLOAD_DIR', { infer: true }));
  }

  async save(input: SaveObjectInput): Promise<{ key: string }> {
    const safeExt = input.extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
    const key = path.posix.join(input.folder.replace(/\\/g, '/'), `${randomUUID()}.${safeExt}`);
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, input.body);
    return { key };
  }

  async read(key: string): Promise<Buffer> {
    return readFile(this.resolve(key));
  }

  async openReadStream(key: string): Promise<Readable> {
    return createReadStream(this.resolve(key));
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolve(key), { force: true });
  }

  getSignedDownloadUrl(): Promise<SignedDownload> {
    throw new BadRequestException({
      code: 'SIGNED_URLS_UNAVAILABLE',
      message:
        'Signed URLs are implemented for the S3/R2 storage driver. The local driver serves files through the authenticated API.',
    });
  }

  private resolve(key: string): string {
    if (!key || key.includes('..') || path.isAbsolute(key)) {
      throw new BadRequestException({ code: 'INVALID_STORAGE_KEY', message: 'Invalid storage key.' });
    }
    const full = path.resolve(this.root, key);
    if (full !== this.root && !full.startsWith(this.root + path.sep)) {
      throw new BadRequestException({ code: 'INVALID_STORAGE_KEY', message: 'Invalid storage key.' });
    }
    return full;
  }
}
