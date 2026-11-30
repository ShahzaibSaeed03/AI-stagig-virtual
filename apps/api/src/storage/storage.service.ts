import { Readable } from 'stream';

export const STORAGE = Symbol('STORAGE');

export interface SaveObjectInput {
  folder: string;
  extension: string;
  body: Buffer;
  contentType: string;
}

export interface SignedDownload {
  url: string;
  expiresInSeconds: number;
}

export interface StorageService {
  readonly driver: 'local' | 's3';
  save(input: SaveObjectInput): Promise<{ key: string }>;
  read(key: string): Promise<Buffer>;
  openReadStream(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  getSignedDownloadUrl(key: string, options: { expiresInSeconds: number; filename?: string }): Promise<SignedDownload>;
}
