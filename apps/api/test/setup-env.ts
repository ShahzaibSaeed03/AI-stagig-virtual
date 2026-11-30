import 'reflect-metadata';

process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/virtual_staging_test';
process.env.JWT_SECRET = 'test-jwt-secret-please-change';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-secret-change';
process.env.GEMINI_IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image';
process.env.REDIS_HOST = 'localhost';
process.env.REDIS_PORT = '6379';
process.env.UPLOAD_DIR = './tmp-test-uploads';
process.env.MAX_UPLOAD_SIZE_MB = '20';
process.env.BCRYPT_ROUNDS = '4';
process.env.WORKER_ENABLED = 'false';
process.env.STORAGE_DRIVER = 'local';
process.env.PUBLIC_APP_URL = 'http://localhost:5000';
if (!process.env.GEMINI_API_KEY) process.env.GEMINI_API_KEY = '';
