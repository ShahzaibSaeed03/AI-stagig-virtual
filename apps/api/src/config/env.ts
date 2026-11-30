import { z } from 'zod';
import { assertImageModel } from '../ai/image-models';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_IMAGE_MODEL: z.string().min(1).default('gemini-2.5-flash-image'),
  REDIS_HOST: z.string().min(1).default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().positive().default(20),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 30),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  WORKER_ENABLED: z
    .string()
    .optional()
    .transform((value) => value !== 'false' && value !== '0'),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  CORS_ORIGIN: z.string().optional().default('http://localhost:5173,http://127.0.0.1:5173'),
  PUBLIC_APP_URL: z.string().optional().default('http://localhost:5000'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
  GEMINI_API_REVISION: z.string().min(1).default('2026-05-20'),
  S3_BUCKET: z.string().optional().default(''),
  S3_REGION: z.string().optional().default('auto'),
  S3_ENDPOINT: z.string().optional().default(''),
  S3_ACCESS_KEY_ID: z.string().optional().default(''),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((value) => value === 'true' || value === '1'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }
  try {
    assertImageModel(parsed.data.GEMINI_IMAGE_MODEL);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid GEMINI_IMAGE_MODEL';
    throw new Error(message);
  }
  if (parsed.data.STORAGE_DRIVER === 's3') {
    const missing = ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'].filter(
      (key) => !parsed.data[key as 'S3_BUCKET'],
    );
    if (missing.length) {
      throw new Error(
        `STORAGE_DRIVER=s3 requires ${missing.join(', ')}. Set them or switch STORAGE_DRIVER=local.`,
      );
    }
  }
  if (parsed.data.NODE_ENV === 'test' && !config.BCRYPT_ROUNDS) {
    return { ...parsed.data, BCRYPT_ROUNDS: 4 };
  }
  return parsed.data;
}
