import {PrismaClient} from '../src/generated/prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding Supabase PostgreSQL database...')

  // 1. Installation
  const installation = await prisma.gitHubInstallation.upsert({
    where: {githubInstallationId: BigInt(8839201)},
    update: {
      accountLogin: 'onnxruntime',
      accountType: 'ORGANIZATION',
      repositorySelection: 'ALL',
    },
    create: {
      githubInstallationId: BigInt(8839201),
      githubAccountId: BigInt(8839201),
      accountLogin: 'onnxruntime',
      accountType: 'ORGANIZATION',
      repositorySelection: 'ALL',
    },
  })

  // 2. Repository
  const repository = await prisma.repository.upsert({
    where: {
      owner_name: {
        owner: 'onnxruntime',
        name: 'onnxruntime-qnn',
      },
    },
    update: {
      installationId: installation.id,
      visibility: 'PUBLIC',
      defaultBranch: 'main',
    },
    create: {
      installationId: installation.id,
      githubId: BigInt(8839201),
      githubNodeId: 'R_kgDO_onnxruntime_qnn',
      owner: 'onnxruntime',
      name: 'onnxruntime-qnn',
      visibility: 'PUBLIC',
      defaultBranch: 'main',
    },
  })

  // 3. Pull Requests
  const prs = [
    {
      githubNumber: 42,
      githubId: BigInt(994201),
      githubNodeId: 'PR_kwDO_onnxruntime_qnn_42',
      title: 'Add QNN HTP FP16 precision quantization and context binary caching',
      authorLogin: 'qnn-npu-lead',
      state: 'OPEN' as const,
      baseRefName: 'main',
      latestBaseSha: '8a11b02',
      headRefName: 'feature/htp-fp16-caching',
      latestHeadSha: 'd79f2c1',
      githubCreatedAt: new Date('2026-09-19T08:00:00.000Z'),
      githubUpdatedAt: new Date('2026-09-21T09:30:00.000Z'),
      lastSyncedAt: new Date(),
    },
    {
      githubNumber: 38,
      githubId: BigInt(993801),
      githubNodeId: 'PR_kwDO_onnxruntime_qnn_38',
      title: 'Fix shared memory leak in QNN EP session initialization',
      authorLogin: 'tensor-dev',
      state: 'OPEN' as const,
      baseRefName: 'main',
      latestBaseSha: '8a11b02',
      headRefName: 'fix/ep-shm-leak',
      latestHeadSha: 'b529e14',
      githubCreatedAt: new Date('2026-09-20T16:00:00.000Z'),
      githubUpdatedAt: new Date('2026-09-21T07:15:00.000Z'),
      lastSyncedAt: new Date(),
    },
    {
      githubNumber: 29,
      githubId: BigInt(992901),
      githubNodeId: 'PR_kwDO_onnxruntime_qnn_29',
      title: 'Upgrade Qualcomm AI Engine Direct SDK to v2.24',
      authorLogin: 'sdk-builder',
      state: 'OPEN' as const,
      baseRefName: 'main',
      latestBaseSha: '8a11b02',
      headRefName: 'chore/qnn-sdk-2.24',
      latestHeadSha: 'e931a04',
      githubCreatedAt: new Date('2026-09-18T10:00:00.000Z'),
      githubUpdatedAt: new Date('2026-09-21T06:00:00.000Z'),
      lastSyncedAt: new Date(),
    },
    {
      githubNumber: 15,
      githubId: BigInt(991501),
      githubNodeId: 'PR_kwDO_onnxruntime_qnn_15',
      title: 'Enable graph partitioning fallback for unsupported QNN operators',
      authorLogin: 'qnn-npu-lead',
      state: 'MERGED' as const,
      baseRefName: 'main',
      latestBaseSha: '5f190bc',
      headRefName: 'feature/partitioning-fallback',
      latestHeadSha: '8a11b02',
      githubCreatedAt: new Date('2026-09-12T09:00:00.000Z'),
      githubUpdatedAt: new Date('2026-09-15T12:00:00.000Z'),
      lastSyncedAt: new Date(),
    },
    {
      githubNumber: 850,
      githubId: BigInt(998501),
      githubNodeId: 'PR_kwDO_onnxruntime_qnn_850',
      title: '[CI] Fix CI failure.',
      authorLogin: 'minfhong-qti',
      state: 'MERGED' as const,
      baseRefName: 'main',
      latestBaseSha: '5eaa321e9922b98eaf5430f47cd74b70a6112411',
      headRefName: 'dev/minfhong/fix-ci-onnx',
      latestHeadSha: '02477063ed2eaf0fd281c6425f5d14ea26478163',
      githubCreatedAt: new Date('2026-09-21T01:16:36.000Z'),
      githubUpdatedAt: new Date('2026-09-21T03:03:15.000Z'),
      lastSyncedAt: new Date(),
    },
    {
      githubNumber: 700,
      githubId: BigInt(997001),
      githubNodeId: 'PR_kwDO_onnxruntime_qnn_700',
      title: 'Return ORT_DEVICE_RESET on SSR failures in QNN EP',
      authorLogin: 'kuanyul-qti',
      state: 'MERGED' as const,
      baseRefName: 'main',
      latestBaseSha: '615391aea32fba7444179b96524a47601fffe7cc',
      headRefName: 'dev/kuanyul/ssr-phase2-ort-device-reset',
      latestHeadSha: '0098523a46e048f96e96a2885849e7c4077d4e7a',
      githubCreatedAt: new Date('2026-08-05T06:12:59.000Z'),
      githubUpdatedAt: new Date('2026-08-05T06:15:00.000Z'),
      lastSyncedAt: new Date(),
    },
  ]

  for (const pr of prs) {
    await prisma.pullRequest.upsert({
      where: {
        repositoryId_githubNumber: {
          repositoryId: repository.id,
          githubNumber: pr.githubNumber,
        },
      },
      update: {
        title: pr.title,
        authorLogin: pr.authorLogin,
        state: pr.state,
        baseRefName: pr.baseRefName,
        latestBaseSha: pr.latestBaseSha,
        headRefName: pr.headRefName,
        latestHeadSha: pr.latestHeadSha,
        githubUpdatedAt: pr.githubUpdatedAt,
      },
      create: {
        repositoryId: repository.id,
        githubId: pr.githubId,
        githubNodeId: pr.githubNodeId,
        githubNumber: pr.githubNumber,
        title: pr.title,
        authorLogin: pr.authorLogin,
        state: pr.state,
        baseRefName: pr.baseRefName,
        latestBaseSha: pr.latestBaseSha,
        headRefName: pr.headRefName,
        latestHeadSha: pr.latestHeadSha,
        githubCreatedAt: pr.githubCreatedAt,
        githubUpdatedAt: pr.githubUpdatedAt,
        lastSyncedAt: pr.lastSyncedAt,
      },
    })
  }

  console.log(`Seeded 1 installation, 1 repository (${repository.owner}/${repository.name}), and ${prs.length} pull requests successfully!`)
}

main()
  .catch((e) => {
    console.error('Error seeding database:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
