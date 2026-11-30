import 'reflect-metadata';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { PrismaClient } from '@prisma/client';
import { DEV_ADMIN_EMAIL, DEV_ADMIN_PASSWORD, seedDevAdmin } from '../src/reference/plans';

function loadEnvFile() {
  try {
    const text = readFileSync(resolve(process.cwd(), '.env'), 'utf8');
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const index = trimmed.indexOf('=');
      if (index < 0) continue;
      const key = trimmed.slice(0, index);
      if (!process.env[key]) process.env[key] = trimmed.slice(index + 1);
    }
  } catch {
    // Prisma or the shell already provided DATABASE_URL.
  }
}

loadEnvFile();

async function main() {
  const prisma = new PrismaClient();
  const result = await seedDevAdmin(prisma);
  if (result.created) {
    console.log(`Dev admin created: ${DEV_ADMIN_EMAIL} / ${DEV_ADMIN_PASSWORD}`);
    console.log('Change this password before any shared or production use.');
  } else {
    console.log(`Dev admin seed: ${result.reason}`);
  }
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
