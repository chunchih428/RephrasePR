import {PrismaClient} from '@/generated/prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// The transaction-pool URL is the safe production default, but its per-query network
// overhead is visible in a long-lived local Next.js process. DIRECT_URL keeps a
// dedicated development connection warm; production continues to use DATABASE_URL.
const developmentDatasourceUrl =
  process.env.NODE_ENV === 'development' && process.env.DIRECT_URL?.trim()
    ? process.env.DIRECT_URL
    : undefined

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(developmentDatasourceUrl ? {datasourceUrl: developmentDatasourceUrl} : {}),
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
