-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RepositoryVisibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "StackRevisionState" AS ENUM ('DRAFT', 'VALIDATING', 'VERIFIED', 'INVALID');

-- CreateEnum
CREATE TYPE "ReviewLevel" AS ENUM ('HIGH', 'LOW', 'UNCERTAIN');

-- CreateEnum
CREATE TYPE "ArtifactState" AS ENUM ('QUARANTINED', 'READY', 'REJECTED', 'DELETED');

-- CreateEnum
CREATE TYPE "BackgroundJobState" AS ENUM ('QUEUED', 'LEASED', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ValidationAttemptState" AS ENUM ('QUARANTINED', 'VALIDATING', 'VERIFIED', 'INVALID');

-- CreateEnum
CREATE TYPE "GitHubAccountType" AS ENUM ('USER', 'ORGANIZATION');

-- CreateEnum
CREATE TYPE "GitHubRepositorySelection" AS ENUM ('ALL', 'SELECTED');

-- CreateEnum
CREATE TYPE "PullRequestState" AS ENUM ('OPEN', 'CLOSED', 'MERGED');

-- CreateEnum
CREATE TYPE "GitHubWebhookDeliveryState" AS ENUM ('RECEIVED', 'PROCESSING', 'COMPLETED', 'FAILED', 'IGNORED');

-- CreateEnum
CREATE TYPE "AgentCapability" AS ENUM ('GENERATE_STACK', 'CHECK_LOW_LEVEL_COMMIT');

-- CreateEnum
CREATE TYPE "AgentTaskState" AS ENUM ('OPEN', 'PROCESSING', 'SUCCEEDED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "AgentResultAttemptState" AS ENUM ('QUARANTINED', 'VALIDATING', 'VERIFIED', 'INVALID');

-- CreateEnum
CREATE TYPE "HumanReviewStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'APPROVED', 'CHANGES_REQUESTED');

-- CreateEnum
CREATE TYPE "HumanReviewAction" AS ENUM ('BEGIN_REVIEW', 'APPROVE', 'REQUEST_CHANGES', 'REOPEN');

-- CreateEnum
CREATE TYPE "AgentCheckVerdict" AS ENUM ('PASSED', 'WARNING', 'FAILED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "AgentProfileType" AS ENUM ('MANAGED', 'USER_OWNED');

-- CreateEnum
CREATE TYPE "AuditActorType" AS ENUM ('USER', 'AGENT', 'SYSTEM');

-- CreateEnum
CREATE TYPE "OutboxEventState" AS ENUM ('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED');

-- CreateTable
CREATE TABLE "GitHubInstallation" (
    "id" TEXT NOT NULL,
    "githubInstallationId" BIGINT NOT NULL,
    "githubAccountId" BIGINT NOT NULL,
    "accountLogin" TEXT NOT NULL,
    "accountType" "GitHubAccountType" NOT NULL,
    "repositorySelection" "GitHubRepositorySelection" NOT NULL,
    "suspendedAt" TIMESTAMP(3),
    "disconnectedAt" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GitHubInstallation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Repository" (
    "id" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "githubId" BIGINT NOT NULL,
    "githubNodeId" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "visibility" "RepositoryVisibility" NOT NULL,
    "defaultBranch" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "defaultAgentProfileId" TEXT,

    CONSTRAINT "Repository_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PullRequest" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "githubId" BIGINT NOT NULL,
    "githubNodeId" TEXT NOT NULL,
    "githubNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "authorLogin" TEXT NOT NULL,
    "state" "PullRequestState" NOT NULL,
    "isDraft" BOOLEAN NOT NULL DEFAULT false,
    "baseRefName" TEXT NOT NULL,
    "latestBaseSha" TEXT NOT NULL,
    "headRefName" TEXT NOT NULL,
    "latestHeadSha" TEXT NOT NULL,
    "headRepositoryGithubId" BIGINT,
    "headRepositoryOwner" TEXT,
    "headRepositoryName" TEXT,
    "githubCreatedAt" TIMESTAMP(3) NOT NULL,
    "githubUpdatedAt" TIMESTAMP(3) NOT NULL,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "mergedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PullRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewRound" (
    "id" TEXT NOT NULL,
    "pullRequestId" TEXT NOT NULL,
    "baseSha" TEXT NOT NULL,
    "originalHeadSha" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StackRevision" (
    "id" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "revisionNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "generator" TEXT NOT NULL,
    "generatorVersion" TEXT NOT NULL,
    "protocolVersion" TEXT NOT NULL,
    "taskId" TEXT,
    "state" "StackRevisionState" NOT NULL DEFAULT 'DRAFT',
    "finalTreeSha" TEXT,
    "validationAttemptId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StackRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActiveStack" (
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "selectedBy" TEXT NOT NULL,
    "selectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ActiveStack_pkey" PRIMARY KEY ("reviewRoundId")
);

-- CreateTable
CREATE TABLE "ReframedCommit" (
    "id" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "stableKey" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "orderingReason" TEXT NOT NULL,
    "level" "ReviewLevel" NOT NULL,
    "classificationReason" TEXT NOT NULL,
    "risk" TEXT NOT NULL,
    "dependencies" TEXT[],
    "reviewQuestions" TEXT[],
    "readerGuide" JSONB,
    "fileGuides" JSONB,
    "assumptions" TEXT[],
    "confidence" DOUBLE PRECISION NOT NULL,
    "patchArtifactId" TEXT,
    "treeSha" TEXT,

    CONSTRAINT "ReframedCommit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Artifact" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "byteLength" BIGINT NOT NULL,
    "state" "ArtifactState" NOT NULL DEFAULT 'QUARANTINED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Artifact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewStackValidationAttempt" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "bundleArtifactId" TEXT NOT NULL,
    "bundleChecksum" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "protocolVersion" TEXT,
    "state" "ValidationAttemptState" NOT NULL DEFAULT 'QUARANTINED',
    "diagnosticCode" TEXT,
    "diagnosticMessage" TEXT,
    "diagnosticDetails" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ReviewStackValidationAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentTask" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "pullRequestId" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT,
    "reframedCommitId" TEXT,
    "routingVersion" INTEGER,
    "agentProfileId" TEXT,
    "capability" "AgentCapability" NOT NULL DEFAULT 'GENERATE_STACK',
    "protocolVersion" TEXT NOT NULL,
    "baseSha" TEXT NOT NULL,
    "originalHeadSha" TEXT NOT NULL,
    "classificationPolicyRef" TEXT NOT NULL,
    "taskSchemaRef" TEXT NOT NULL,
    "resultSchemaRef" TEXT NOT NULL,
    "manifestSchemaRef" TEXT NOT NULL,
    "tokenDigest" TEXT NOT NULL,
    "creationIdempotencyKey" TEXT NOT NULL,
    "creationRequestSha256" TEXT NOT NULL,
    "state" "AgentTaskState" NOT NULL DEFAULT 'OPEN',
    "createdBy" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AgentTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentResultAttempt" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "resultArtifactId" TEXT NOT NULL,
    "validationAttemptId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "bundleSha256" TEXT NOT NULL,
    "protocolVersion" TEXT,
    "state" "AgentResultAttemptState" NOT NULL DEFAULT 'QUARANTINED',
    "diagnosticCode" TEXT,
    "diagnosticMessage" TEXT,
    "diagnosticDetails" JSONB,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AgentResultAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentProfile" (
    "id" TEXT NOT NULL,
    "profileKey" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "type" "AgentProfileType" NOT NULL,
    "capabilities" "AgentCapability"[],
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retiredAt" TIMESTAMP(3),

    CONSTRAINT "AgentProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepositoryAgentProfile" (
    "repositoryId" TEXT NOT NULL,
    "agentProfileId" TEXT NOT NULL,
    "configuredBy" TEXT NOT NULL,
    "configuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabledAt" TIMESTAMP(3),

    CONSTRAINT "RepositoryAgentProfile_pkey" PRIMARY KEY ("repositoryId","agentProfileId")
);

-- CreateTable
CREATE TABLE "HumanReviewState" (
    "id" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "reframedCommitId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "status" "HumanReviewStatus" NOT NULL DEFAULT 'PENDING',
    "routingVersion" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "lastEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HumanReviewState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HumanReviewEvent" (
    "id" TEXT NOT NULL,
    "humanReviewStateId" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "reframedCommitId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "routingVersion" INTEGER NOT NULL,
    "action" "HumanReviewAction" NOT NULL,
    "fromStatus" "HumanReviewStatus" NOT NULL,
    "toStatus" "HumanReviewStatus" NOT NULL,
    "reason" TEXT,
    "overallComment" TEXT,
    "comments" JSONB,
    "expectedVersion" INTEGER NOT NULL,
    "resultingVersion" INTEGER NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestSha256" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HumanReviewEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewerFileReadingState" (
    "actorId" TEXT NOT NULL,
    "reframedCommitId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewerFileReadingState_pkey" PRIMARY KEY ("actorId","reframedCommitId","filePath")
);

-- CreateTable
CREATE TABLE "ClassificationOverrideState" (
    "id" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "reframedCommitId" TEXT NOT NULL,
    "effectiveLevel" "ReviewLevel" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "latestOverrideId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassificationOverrideState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassificationOverride" (
    "id" TEXT NOT NULL,
    "classificationOverrideStateId" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "reframedCommitId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "fromLevel" "ReviewLevel" NOT NULL,
    "toLevel" "ReviewLevel" NOT NULL,
    "reason" TEXT NOT NULL,
    "expectedVersion" INTEGER NOT NULL,
    "resultingVersion" INTEGER NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestSha256" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassificationOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentCheckState" (
    "id" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "reframedCommitId" TEXT NOT NULL,
    "currentAgentCheckId" TEXT,
    "routingVersion" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentCheckState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentCheck" (
    "id" TEXT NOT NULL,
    "agentCheckStateId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "agentResultAttemptId" TEXT NOT NULL,
    "evidenceArtifactId" TEXT,
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "reframedCommitId" TEXT NOT NULL,
    "routingVersion" INTEGER NOT NULL,
    "supersedesId" TEXT,
    "agentIdentity" TEXT NOT NULL,
    "agentVersion" TEXT NOT NULL,
    "protocolVersion" TEXT NOT NULL,
    "verdict" "AgentCheckVerdict" NOT NULL,
    "evidenceSummary" TEXT NOT NULL,
    "checkSummaries" JSONB NOT NULL,
    "deviations" TEXT[],
    "toolResults" JSONB NOT NULL,
    "confidence" DOUBLE PRECISION,
    "assumptions" TEXT[],
    "expectedVersion" INTEGER NOT NULL,
    "resultingVersion" INTEGER NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestSha256" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT,
    "actorType" "AuditActorType" NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "correlationId" TEXT NOT NULL,
    "deduplicationKey" TEXT NOT NULL,
    "requestSha256" TEXT,
    "safeMetadata" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutboxEvent" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT,
    "aggregateType" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "deduplicationKey" TEXT NOT NULL,
    "state" "OutboxEventState" NOT NULL DEFAULT 'PENDING',
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseOwner" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StackActivationEvent" (
    "id" TEXT NOT NULL,
    "reviewRoundId" TEXT NOT NULL,
    "stackRevisionId" TEXT NOT NULL,
    "previousStackRevisionId" TEXT,
    "selectedBy" TEXT NOT NULL,
    "expectedVersion" INTEGER NOT NULL,
    "activatedVersion" INTEGER NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StackActivationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackgroundJob" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT,
    "kind" TEXT NOT NULL,
    "state" "BackgroundJobState" NOT NULL DEFAULT 'QUEUED',
    "payload" JSONB NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "correlationId" TEXT NOT NULL,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseOwner" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BackgroundJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GitHubWebhookDelivery" (
    "id" TEXT NOT NULL,
    "githubDeliveryId" TEXT NOT NULL,
    "installationId" TEXT,
    "repositoryId" TEXT,
    "reviewRoundId" TEXT,
    "pullRequestNumber" INTEGER,
    "eventName" TEXT NOT NULL,
    "action" TEXT,
    "payloadSha256" TEXT NOT NULL,
    "payloadReference" TEXT,
    "state" "GitHubWebhookDeliveryState" NOT NULL DEFAULT 'RECEIVED',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processingAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GitHubWebhookDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GitHubInstallation_githubInstallationId_key" ON "GitHubInstallation"("githubInstallationId");

-- CreateIndex
CREATE INDEX "GitHubInstallation_githubAccountId_idx" ON "GitHubInstallation"("githubAccountId");

-- CreateIndex
CREATE INDEX "GitHubInstallation_accountLogin_idx" ON "GitHubInstallation"("accountLogin");

-- CreateIndex
CREATE UNIQUE INDEX "Repository_githubId_key" ON "Repository"("githubId");

-- CreateIndex
CREATE UNIQUE INDEX "Repository_githubNodeId_key" ON "Repository"("githubNodeId");

-- CreateIndex
CREATE INDEX "Repository_installationId_idx" ON "Repository"("installationId");

-- CreateIndex
CREATE INDEX "Repository_defaultAgentProfileId_idx" ON "Repository"("defaultAgentProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "Repository_owner_name_key" ON "Repository"("owner", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PullRequest_githubId_key" ON "PullRequest"("githubId");

-- CreateIndex
CREATE UNIQUE INDEX "PullRequest_githubNodeId_key" ON "PullRequest"("githubNodeId");

-- CreateIndex
CREATE INDEX "PullRequest_repositoryId_state_githubUpdatedAt_idx" ON "PullRequest"("repositoryId", "state", "githubUpdatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PullRequest_repositoryId_githubNumber_key" ON "PullRequest"("repositoryId", "githubNumber");

-- CreateIndex
CREATE INDEX "ReviewRound_pullRequestId_createdAt_idx" ON "ReviewRound"("pullRequestId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewRound_pullRequestId_baseSha_originalHeadSha_key" ON "ReviewRound"("pullRequestId", "baseSha", "originalHeadSha");

-- CreateIndex
CREATE UNIQUE INDEX "StackRevision_taskId_key" ON "StackRevision"("taskId");

-- CreateIndex
CREATE UNIQUE INDEX "StackRevision_validationAttemptId_key" ON "StackRevision"("validationAttemptId");

-- CreateIndex
CREATE INDEX "StackRevision_reviewRoundId_state_idx" ON "StackRevision"("reviewRoundId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "StackRevision_reviewRoundId_revisionNumber_key" ON "StackRevision"("reviewRoundId", "revisionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ActiveStack_stackRevisionId_key" ON "ActiveStack"("stackRevisionId");

-- CreateIndex
CREATE UNIQUE INDEX "ReframedCommit_stackRevisionId_sequence_key" ON "ReframedCommit"("stackRevisionId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "ReframedCommit_stackRevisionId_stableKey_key" ON "ReframedCommit"("stackRevisionId", "stableKey");

-- CreateIndex
CREATE INDEX "Artifact_repositoryId_state_idx" ON "Artifact"("repositoryId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "Artifact_repositoryId_checksum_objectKey_key" ON "Artifact"("repositoryId", "checksum", "objectKey");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewStackValidationAttempt_idempotencyKey_key" ON "ReviewStackValidationAttempt"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ReviewStackValidationAttempt_reviewRoundId_state_idx" ON "ReviewStackValidationAttempt"("reviewRoundId", "state");

-- CreateIndex
CREATE INDEX "ReviewStackValidationAttempt_repositoryId_state_idx" ON "ReviewStackValidationAttempt"("repositoryId", "state");

-- CreateIndex
CREATE INDEX "ReviewStackValidationAttempt_bundleArtifactId_idx" ON "ReviewStackValidationAttempt"("bundleArtifactId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentTask_tokenDigest_key" ON "AgentTask"("tokenDigest");

-- CreateIndex
CREATE INDEX "AgentTask_repositoryId_state_expiresAt_idx" ON "AgentTask"("repositoryId", "state", "expiresAt");

-- CreateIndex
CREATE INDEX "AgentTask_reviewRoundId_createdAt_idx" ON "AgentTask"("reviewRoundId", "createdAt");

-- CreateIndex
CREATE INDEX "AgentTask_pullRequestId_createdAt_idx" ON "AgentTask"("pullRequestId", "createdAt");

-- CreateIndex
CREATE INDEX "AgentTask_stackRevisionId_reframedCommitId_createdAt_idx" ON "AgentTask"("stackRevisionId", "reframedCommitId", "createdAt");

-- CreateIndex
CREATE INDEX "AgentTask_agentProfileId_createdAt_idx" ON "AgentTask"("agentProfileId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgentTask_createdBy_reviewRoundId_creationIdempotencyKey_key" ON "AgentTask"("createdBy", "reviewRoundId", "creationIdempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AgentResultAttempt_validationAttemptId_key" ON "AgentResultAttempt"("validationAttemptId");

-- CreateIndex
CREATE INDEX "AgentResultAttempt_taskId_state_submittedAt_idx" ON "AgentResultAttempt"("taskId", "state", "submittedAt");

-- CreateIndex
CREATE INDEX "AgentResultAttempt_repositoryId_state_idx" ON "AgentResultAttempt"("repositoryId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "AgentResultAttempt_taskId_idempotencyKey_key" ON "AgentResultAttempt"("taskId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AgentResultAttempt_taskId_bundleSha256_key" ON "AgentResultAttempt"("taskId", "bundleSha256");

-- CreateIndex
CREATE INDEX "AgentProfile_type_retiredAt_idx" ON "AgentProfile"("type", "retiredAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgentProfile_profileKey_version_key" ON "AgentProfile"("profileKey", "version");

-- CreateIndex
CREATE INDEX "RepositoryAgentProfile_agentProfileId_disabledAt_idx" ON "RepositoryAgentProfile"("agentProfileId", "disabledAt");

-- CreateIndex
CREATE UNIQUE INDEX "HumanReviewState_lastEventId_key" ON "HumanReviewState"("lastEventId");

-- CreateIndex
CREATE INDEX "HumanReviewState_reviewRoundId_actorId_status_idx" ON "HumanReviewState"("reviewRoundId", "actorId", "status");

-- CreateIndex
CREATE INDEX "HumanReviewState_stackRevisionId_status_idx" ON "HumanReviewState"("stackRevisionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "HumanReviewState_actorId_reframedCommitId_key" ON "HumanReviewState"("actorId", "reframedCommitId");

-- CreateIndex
CREATE INDEX "HumanReviewEvent_reviewRoundId_occurredAt_idx" ON "HumanReviewEvent"("reviewRoundId", "occurredAt");

-- CreateIndex
CREATE INDEX "HumanReviewEvent_reframedCommitId_actorId_occurredAt_idx" ON "HumanReviewEvent"("reframedCommitId", "actorId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "HumanReviewEvent_humanReviewStateId_resultingVersion_key" ON "HumanReviewEvent"("humanReviewStateId", "resultingVersion");

-- CreateIndex
CREATE UNIQUE INDEX "HumanReviewEvent_humanReviewStateId_idempotencyKey_key" ON "HumanReviewEvent"("humanReviewStateId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "ReviewerFileReadingState_reframedCommitId_actorId_idx" ON "ReviewerFileReadingState"("reframedCommitId", "actorId");

-- CreateIndex
CREATE UNIQUE INDEX "ClassificationOverrideState_reframedCommitId_key" ON "ClassificationOverrideState"("reframedCommitId");

-- CreateIndex
CREATE UNIQUE INDEX "ClassificationOverrideState_latestOverrideId_key" ON "ClassificationOverrideState"("latestOverrideId");

-- CreateIndex
CREATE INDEX "ClassificationOverrideState_reviewRoundId_effectiveLevel_idx" ON "ClassificationOverrideState"("reviewRoundId", "effectiveLevel");

-- CreateIndex
CREATE INDEX "ClassificationOverrideState_stackRevisionId_effectiveLevel_idx" ON "ClassificationOverrideState"("stackRevisionId", "effectiveLevel");

-- CreateIndex
CREATE INDEX "ClassificationOverride_reviewRoundId_occurredAt_idx" ON "ClassificationOverride"("reviewRoundId", "occurredAt");

-- CreateIndex
CREATE INDEX "ClassificationOverride_reframedCommitId_occurredAt_idx" ON "ClassificationOverride"("reframedCommitId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClassificationOverride_classificationOverrideStateId_result_key" ON "ClassificationOverride"("classificationOverrideStateId", "resultingVersion");

-- CreateIndex
CREATE UNIQUE INDEX "ClassificationOverride_classificationOverrideStateId_idempo_key" ON "ClassificationOverride"("classificationOverrideStateId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AgentCheckState_reframedCommitId_key" ON "AgentCheckState"("reframedCommitId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentCheckState_currentAgentCheckId_key" ON "AgentCheckState"("currentAgentCheckId");

-- CreateIndex
CREATE INDEX "AgentCheckState_reviewRoundId_idx" ON "AgentCheckState"("reviewRoundId");

-- CreateIndex
CREATE INDEX "AgentCheckState_stackRevisionId_idx" ON "AgentCheckState"("stackRevisionId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentCheck_taskId_key" ON "AgentCheck"("taskId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentCheck_agentResultAttemptId_key" ON "AgentCheck"("agentResultAttemptId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentCheck_supersedesId_key" ON "AgentCheck"("supersedesId");

-- CreateIndex
CREATE INDEX "AgentCheck_reviewRoundId_checkedAt_idx" ON "AgentCheck"("reviewRoundId", "checkedAt");

-- CreateIndex
CREATE INDEX "AgentCheck_reframedCommitId_verdict_checkedAt_idx" ON "AgentCheck"("reframedCommitId", "verdict", "checkedAt");

-- CreateIndex
CREATE INDEX "AgentCheck_evidenceArtifactId_idx" ON "AgentCheck"("evidenceArtifactId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentCheck_agentCheckStateId_idempotencyKey_key" ON "AgentCheck"("agentCheckStateId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AgentCheck_agentCheckStateId_resultingVersion_key" ON "AgentCheck"("agentCheckStateId", "resultingVersion");

-- CreateIndex
CREATE UNIQUE INDEX "AuditEvent_deduplicationKey_key" ON "AuditEvent"("deduplicationKey");

-- CreateIndex
CREATE INDEX "AuditEvent_repositoryId_occurredAt_idx" ON "AuditEvent"("repositoryId", "occurredAt");

-- CreateIndex
CREATE INDEX "AuditEvent_actorId_occurredAt_idx" ON "AuditEvent"("actorId", "occurredAt");

-- CreateIndex
CREATE INDEX "AuditEvent_resourceType_resourceId_occurredAt_idx" ON "AuditEvent"("resourceType", "resourceId", "occurredAt");

-- CreateIndex
CREATE INDEX "AuditEvent_correlationId_idx" ON "AuditEvent"("correlationId");

-- CreateIndex
CREATE UNIQUE INDEX "OutboxEvent_deduplicationKey_key" ON "OutboxEvent"("deduplicationKey");

-- CreateIndex
CREATE INDEX "OutboxEvent_state_availableAt_idx" ON "OutboxEvent"("state", "availableAt");

-- CreateIndex
CREATE INDEX "OutboxEvent_repositoryId_occurredAt_idx" ON "OutboxEvent"("repositoryId", "occurredAt");

-- CreateIndex
CREATE INDEX "OutboxEvent_aggregateType_aggregateId_occurredAt_idx" ON "OutboxEvent"("aggregateType", "aggregateId", "occurredAt");

-- CreateIndex
CREATE INDEX "StackActivationEvent_stackRevisionId_idx" ON "StackActivationEvent"("stackRevisionId");

-- CreateIndex
CREATE INDEX "StackActivationEvent_reviewRoundId_activatedAt_idx" ON "StackActivationEvent"("reviewRoundId", "activatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "StackActivationEvent_reviewRoundId_activatedVersion_key" ON "StackActivationEvent"("reviewRoundId", "activatedVersion");

-- CreateIndex
CREATE UNIQUE INDEX "StackActivationEvent_reviewRoundId_idempotencyKey_key" ON "StackActivationEvent"("reviewRoundId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "BackgroundJob_state_availableAt_idx" ON "BackgroundJob"("state", "availableAt");

-- CreateIndex
CREATE INDEX "BackgroundJob_repositoryId_state_idx" ON "BackgroundJob"("repositoryId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "BackgroundJob_kind_idempotencyKey_key" ON "BackgroundJob"("kind", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "GitHubWebhookDelivery_githubDeliveryId_key" ON "GitHubWebhookDelivery"("githubDeliveryId");

-- CreateIndex
CREATE INDEX "GitHubWebhookDelivery_state_receivedAt_idx" ON "GitHubWebhookDelivery"("state", "receivedAt");

-- CreateIndex
CREATE INDEX "GitHubWebhookDelivery_installationId_receivedAt_idx" ON "GitHubWebhookDelivery"("installationId", "receivedAt");

-- CreateIndex
CREATE INDEX "GitHubWebhookDelivery_repositoryId_receivedAt_idx" ON "GitHubWebhookDelivery"("repositoryId", "receivedAt");

-- CreateIndex
CREATE INDEX "GitHubWebhookDelivery_repositoryId_pullRequestNumber_idx" ON "GitHubWebhookDelivery"("repositoryId", "pullRequestNumber");

-- CreateIndex
CREATE INDEX "GitHubWebhookDelivery_reviewRoundId_idx" ON "GitHubWebhookDelivery"("reviewRoundId");

-- AddForeignKey
ALTER TABLE "Repository" ADD CONSTRAINT "Repository_installationId_fkey" FOREIGN KEY ("installationId") REFERENCES "GitHubInstallation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Repository" ADD CONSTRAINT "Repository_defaultAgentProfileId_fkey" FOREIGN KEY ("defaultAgentProfileId") REFERENCES "AgentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PullRequest" ADD CONSTRAINT "PullRequest_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewRound" ADD CONSTRAINT "ReviewRound_pullRequestId_fkey" FOREIGN KEY ("pullRequestId") REFERENCES "PullRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StackRevision" ADD CONSTRAINT "StackRevision_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StackRevision" ADD CONSTRAINT "StackRevision_validationAttemptId_fkey" FOREIGN KEY ("validationAttemptId") REFERENCES "ReviewStackValidationAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StackRevision" ADD CONSTRAINT "StackRevision_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AgentTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActiveStack" ADD CONSTRAINT "ActiveStack_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActiveStack" ADD CONSTRAINT "ActiveStack_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReframedCommit" ADD CONSTRAINT "ReframedCommit_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReframedCommit" ADD CONSTRAINT "ReframedCommit_patchArtifactId_fkey" FOREIGN KEY ("patchArtifactId") REFERENCES "Artifact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Artifact" ADD CONSTRAINT "Artifact_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewStackValidationAttempt" ADD CONSTRAINT "ReviewStackValidationAttempt_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewStackValidationAttempt" ADD CONSTRAINT "ReviewStackValidationAttempt_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewStackValidationAttempt" ADD CONSTRAINT "ReviewStackValidationAttempt_bundleArtifactId_fkey" FOREIGN KEY ("bundleArtifactId") REFERENCES "Artifact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentTask" ADD CONSTRAINT "AgentTask_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentTask" ADD CONSTRAINT "AgentTask_pullRequestId_fkey" FOREIGN KEY ("pullRequestId") REFERENCES "PullRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentTask" ADD CONSTRAINT "AgentTask_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentTask" ADD CONSTRAINT "AgentTask_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentTask" ADD CONSTRAINT "AgentTask_reframedCommitId_fkey" FOREIGN KEY ("reframedCommitId") REFERENCES "ReframedCommit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentTask" ADD CONSTRAINT "AgentTask_agentProfileId_fkey" FOREIGN KEY ("agentProfileId") REFERENCES "AgentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentResultAttempt" ADD CONSTRAINT "AgentResultAttempt_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AgentTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentResultAttempt" ADD CONSTRAINT "AgentResultAttempt_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentResultAttempt" ADD CONSTRAINT "AgentResultAttempt_resultArtifactId_fkey" FOREIGN KEY ("resultArtifactId") REFERENCES "Artifact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentResultAttempt" ADD CONSTRAINT "AgentResultAttempt_validationAttemptId_fkey" FOREIGN KEY ("validationAttemptId") REFERENCES "ReviewStackValidationAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepositoryAgentProfile" ADD CONSTRAINT "RepositoryAgentProfile_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepositoryAgentProfile" ADD CONSTRAINT "RepositoryAgentProfile_agentProfileId_fkey" FOREIGN KEY ("agentProfileId") REFERENCES "AgentProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HumanReviewState" ADD CONSTRAINT "HumanReviewState_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HumanReviewState" ADD CONSTRAINT "HumanReviewState_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HumanReviewState" ADD CONSTRAINT "HumanReviewState_reframedCommitId_fkey" FOREIGN KEY ("reframedCommitId") REFERENCES "ReframedCommit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HumanReviewState" ADD CONSTRAINT "HumanReviewState_lastEventId_fkey" FOREIGN KEY ("lastEventId") REFERENCES "HumanReviewEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HumanReviewEvent" ADD CONSTRAINT "HumanReviewEvent_humanReviewStateId_fkey" FOREIGN KEY ("humanReviewStateId") REFERENCES "HumanReviewState"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HumanReviewEvent" ADD CONSTRAINT "HumanReviewEvent_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HumanReviewEvent" ADD CONSTRAINT "HumanReviewEvent_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HumanReviewEvent" ADD CONSTRAINT "HumanReviewEvent_reframedCommitId_fkey" FOREIGN KEY ("reframedCommitId") REFERENCES "ReframedCommit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewerFileReadingState" ADD CONSTRAINT "ReviewerFileReadingState_reframedCommitId_fkey" FOREIGN KEY ("reframedCommitId") REFERENCES "ReframedCommit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassificationOverrideState" ADD CONSTRAINT "ClassificationOverrideState_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassificationOverrideState" ADD CONSTRAINT "ClassificationOverrideState_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassificationOverrideState" ADD CONSTRAINT "ClassificationOverrideState_reframedCommitId_fkey" FOREIGN KEY ("reframedCommitId") REFERENCES "ReframedCommit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassificationOverrideState" ADD CONSTRAINT "ClassificationOverrideState_latestOverrideId_fkey" FOREIGN KEY ("latestOverrideId") REFERENCES "ClassificationOverride"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassificationOverride" ADD CONSTRAINT "ClassificationOverride_classificationOverrideStateId_fkey" FOREIGN KEY ("classificationOverrideStateId") REFERENCES "ClassificationOverrideState"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassificationOverride" ADD CONSTRAINT "ClassificationOverride_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassificationOverride" ADD CONSTRAINT "ClassificationOverride_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassificationOverride" ADD CONSTRAINT "ClassificationOverride_reframedCommitId_fkey" FOREIGN KEY ("reframedCommitId") REFERENCES "ReframedCommit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheckState" ADD CONSTRAINT "AgentCheckState_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheckState" ADD CONSTRAINT "AgentCheckState_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheckState" ADD CONSTRAINT "AgentCheckState_reframedCommitId_fkey" FOREIGN KEY ("reframedCommitId") REFERENCES "ReframedCommit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheckState" ADD CONSTRAINT "AgentCheckState_currentAgentCheckId_fkey" FOREIGN KEY ("currentAgentCheckId") REFERENCES "AgentCheck"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheck" ADD CONSTRAINT "AgentCheck_agentCheckStateId_fkey" FOREIGN KEY ("agentCheckStateId") REFERENCES "AgentCheckState"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheck" ADD CONSTRAINT "AgentCheck_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AgentTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheck" ADD CONSTRAINT "AgentCheck_agentResultAttemptId_fkey" FOREIGN KEY ("agentResultAttemptId") REFERENCES "AgentResultAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheck" ADD CONSTRAINT "AgentCheck_evidenceArtifactId_fkey" FOREIGN KEY ("evidenceArtifactId") REFERENCES "Artifact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheck" ADD CONSTRAINT "AgentCheck_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheck" ADD CONSTRAINT "AgentCheck_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheck" ADD CONSTRAINT "AgentCheck_reframedCommitId_fkey" FOREIGN KEY ("reframedCommitId") REFERENCES "ReframedCommit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentCheck" ADD CONSTRAINT "AgentCheck_supersedesId_fkey" FOREIGN KEY ("supersedesId") REFERENCES "AgentCheck"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StackActivationEvent" ADD CONSTRAINT "StackActivationEvent_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StackActivationEvent" ADD CONSTRAINT "StackActivationEvent_stackRevisionId_fkey" FOREIGN KEY ("stackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StackActivationEvent" ADD CONSTRAINT "StackActivationEvent_previousStackRevisionId_fkey" FOREIGN KEY ("previousStackRevisionId") REFERENCES "StackRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundJob" ADD CONSTRAINT "BackgroundJob_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GitHubWebhookDelivery" ADD CONSTRAINT "GitHubWebhookDelivery_installationId_fkey" FOREIGN KEY ("installationId") REFERENCES "GitHubInstallation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GitHubWebhookDelivery" ADD CONSTRAINT "GitHubWebhookDelivery_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "Repository"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GitHubWebhookDelivery" ADD CONSTRAINT "GitHubWebhookDelivery_reviewRoundId_fkey" FOREIGN KEY ("reviewRoundId") REFERENCES "ReviewRound"("id") ON DELETE SET NULL ON UPDATE CASCADE;
