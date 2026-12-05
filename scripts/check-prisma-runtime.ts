import {PrismaClient} from '../src/generated/prisma/client'

async function checkNativeRuntime() {
  if (!process.env.DATABASE_URL || !process.env.DIRECT_URL) {
    throw new Error('Explicit disposable database URLs are required.')
  }
  const client = new PrismaClient()
  try {
    const count = await client.gitHubInstallation.count()
    if (count !== 0) throw new Error('The runtime probe requires a fresh empty test database.')
    console.log('Native Prisma engine and migrated PostgreSQL query passed.')
  } finally {
    await client.$disconnect()
  }
}

void checkNativeRuntime().catch(() => {
  console.error('Native Prisma runtime check failed.')
  process.exitCode = 1
})
