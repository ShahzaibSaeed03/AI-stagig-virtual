import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  await prisma.$queryRaw`SELECT 1`;
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error('Test database is not reachable. Start Postgres and create virtual_staging_test.');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
