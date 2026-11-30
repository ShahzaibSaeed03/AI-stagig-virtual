import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import path from 'path';
import { Readable } from 'stream';
import { AppEnv } from '../config/env';
import { SaveObjectInput, SignedDownload, StorageService } from './storage.service';

@Injectable()
export class S3StorageService implements StorageService {
  readonly driver = 's3' as const;
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: ConfigService<AppEnv, true>) {
    this.bucket = config.get('S3_BUCKET', { infer: true });
    const endpoint = config.get('S3_ENDPOINT', { infer: true });
    this.client = new S3Client({
      region: config.get('S3_REGION', { infer: true }) || 'auto',
      endpoint: endpoint || undefined,
      forcePathStyle: config.get('S3_FORCE_PATH_STYLE', { infer: true }),
      credentials: {
        accessKeyId: config.get('S3_ACCESS_KEY_ID', { infer: true }),
        secretAccessKey: config.get('S3_SECRET_ACCESS_KEY', { infer: true }),
      },
    });
  }

  async save(input: SaveObjectInput): Promise<{ key: string }> {
    const safeExt = input.extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
    const key = path.posix.join(input.folder.replace(/\\/g, '/'), `${randomUUID()}.${safeExt}`);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: input.body,
        ContentType: input.contentType,
      }),
    );
    return { key };
  }

  async read(key: string): Promise<Buffer> {
    this.assertKey(key);
    const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const body = result.Body;
    if (!body) {
      throw new BadRequestException({ code: 'OBJECT_MISSING', message: 'Stored object is empty.' });
    }
    return Buffer.from(await body.transformToByteArray());
  }

  async openReadStream(key: string): Promise<Readable> {
    const bytes = await this.read(key);
    return Readable.from(bytes);
  }

  async delete(key: string): Promise<void> {
    this.assertKey(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async getSignedDownloadUrl(
    key: string,
    options: { expiresInSeconds: number; filename?: string },
  ): Promise<SignedDownload> {
    this.assertKey(key);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: options.filename
        ? `attachment; filename="${options.filename.replace(/"/g, '')}"`
        : undefined,
    });
    const url = await getSignedUrl(this.client, command, { expiresIn: options.expiresInSeconds });
    return { url, expiresInSeconds: options.expiresInSeconds };
  }

  private assertKey(key: string) {
    if (!key || key.includes('..') || key.startsWith('/')) {
      throw new BadRequestException({ code: 'INVALID_STORAGE_KEY', message: 'Invalid storage key.' });
    }
  }
}
