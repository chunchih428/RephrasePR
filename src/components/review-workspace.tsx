'use client'

import {
  AlertFillIcon,
  CheckCircleFillIcon,
  CommentDiscussionIcon,
  FileDiffIcon,
  KebabHorizontalIcon,
  PersonIcon,
  ShieldCheckIcon,
} from '@primer/octicons-react'
import {Button, IconButton, Label, ProgressBar} from '@primer/react'
import {useMemo, useState} from 'react'

import {Octicon} from '@/components/octicon'
import type {
  ChangedFile,
  PullRequestWorkspace,
  ReframedCommit,
  ReviewLevel,
  ReviewStatus,
} from '@/domain/review-stack'
import {getChangedLineCount, getReviewProgress} from '@/domain/review-stack'

import styles from './review-workspace.module.css'

interface ReviewWorkspaceProps {
  workspace: PullRequestWorkspace
}

type QueueMode = 'senior' | 'agent' | 'all'

const statusCopy: Record<ReviewStatus, string> = {
  'senior-approved': 'Senior approved',
  'needs-senior-review': 'Needs senior review',
  'needs-agent-check': 'Needs agent check',
  'agent-checked': 'Agent checked',
  'agent-warning': 'Agent warning',
}

const levelCopy: Record<ReviewLevel, string> = {
  high: 'High-level',
  low: 'Low-level',
  uncertain: 'Uncertain',
}

function levelVariant(level: ReviewLevel): 'danger' | 'accent' | 'attention' {
  if (level === 'high') return 'danger'
  if (level === 'uncertain') return 'attention'
  return 'accent'
}

function StatusIcon({status}: {status: ReviewStatus}) {
  if (status === 'senior-approved' || status === 'agent-checked') {
    return <Octicon icon={CheckCircleFillIcon} className={styles.successIcon} />
  }
  if (status === 'agent-warning') {
    return <Octicon icon={AlertFillIcon} className={styles.warningIcon} />
  }
  return <span className={styles.pendingDot} aria-hidden="true" />
}

function DiffViewer({file}: {file: ChangedFile}) {
  const [layout, setLayout] = useState<'unified' | 'split'>('unified')

  return (
    <section className="diff-card" aria-label={`Diff for ${file.path}`}>
      <div className="diff-header">
        <div className="diff-file-name">
          <Octicon icon={FileDiffIcon} />
          <strong>{file.path}</strong>
        </div>
        <div className="diff-toolbar">
          <span className="diff-summary">
            <span className="additions">+{file.additions}</span>{' '}
            <span className="deletions">−{file.deletions}</span>
          </span>
          <div className="segmented compact" aria-label="Diff layout">
            <button
              type="button"
              className={layout === 'unified' ? 'active' : ''}
              aria-pressed={layout === 'unified'}
              onClick={() => setLayout('unified')}
            >
              Unified
            </button>
            <button
              type="button"
              className={layout === 'split' ? 'active' : ''}
              aria-pressed={layout === 'split'}
              onClick={() => setLayout('split')}
            >
              Split
            </button>
          </div>
          <IconButton
            aria-label={`Options for ${file.path}`}
            icon={KebabHorizontalIcon}
            size="small"
            variant="invisible"
          />
        </div>
      </div>

      {file.lines.length === 0 ? (
        <div className={styles.unavailableHunk}>
          Diff hunk is not included in this local fixture. File totals come from the imported snapshot.
        </div>
      ) : (
        <>
          <div className="hunk-header">@@ review unit change @@</div>
          {layout === 'unified' ? (
            <div className="code-table" role="table" aria-label={`Code changes in ${file.path}`}>
              {file.lines.map((line, index) => (
                <div className={`code-line ${line.kind}`} role="row" key={`${index}-${line.content}`}>
                  <span className="line-number" role="cell">{line.oldLine ?? ''}</span>
                  <span className="line-number" role="cell">{line.newLine ?? ''}</span>
                  <span className="line-sign" aria-hidden="true">
                    {line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '−' : ' '}
                  </span>
                  <code role="cell">{line.content || ' '}</code>
                </div>
              ))}
            </div>
          ) : (
            <div className="code-split-table" role="table" aria-label={`Code changes in ${file.path}`}>
              {file.lines.map((line, index) => (
                <div className="code-split-row" role="row" key={`split-${index}-${line.content}`}>
                  <div
                    className={`code-split-cell left ${line.kind === 'deletion' ? 'deletion' : line.kind === 'addition' ? 'empty' : ''}`}
                  >
                    <span className="line-number">{line.oldLine ?? ''}</span>
                    <span className="line-sign">{line.kind === 'deletion' ? '−' : ' '}</span>
                    <code>{line.kind !== 'addition' ? line.content || ' ' : ' '}</code>
                  </div>
                  <div
                    className={`code-split-cell right ${line.kind === 'addition' ? 'addition' : line.kind === 'deletion' ? 'empty' : ''}`}
                  >
                    <span className="line-number">{line.newLine ?? ''}</span>
                    <span className="line-sign">{line.kind === 'addition' ? '+' : ' '}</span>
                    <code>{line.kind !== 'deletion' ? line.content || ' ' : ' '}</code>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function ReviewAction({commit}: {commit: ReframedCommit}) {
  if (commit.status === 'senior-approved') {
    return <Button disabled leadingVisual={CheckCircleFillIcon}>View approval evidence</Button>
  }
  if (commit.status === 'agent-checked') {
    return <Button disabled leadingVisual={ShieldCheckIcon}>View agent evidence</Button>
  }
  if (commit.status === 'needs-agent-check') {
    return <Button disabled variant="primary" leadingVisual={ShieldCheckIcon}>Run agent check</Button>
  }
  return (
    <Button
      disabled
      variant="primary"
      leadingVisual={commit.status === 'agent-warning' ? AlertFillIcon : PersonIcon}
    >
      {commit.status === 'agent-warning' ? 'Review escalation' : 'Senior approve'}
    </Button>
  )
}

function CommitSection({commit}: {commit: ReframedCommit}) {
  const changedLines = getChangedLineCount(commit)

  return (
    <article className={styles.commitSection} aria-labelledby={`review-unit-${commit.id}`}>
      <header className={styles.commitHeader}>
        <div className={styles.commitHeading}>
          <span className={styles.sequence}>{commit.sequence}</span>
          <div>
            <h2 id={`review-unit-${commit.id}`}>{commit.title}</h2>
            <div className={styles.commitMeta}>
              <Label variant={levelVariant(commit.level)}>{levelCopy[commit.level]}</Label>
              <Label variant={commit.risk === 'high' ? 'danger' : commit.risk === 'medium' ? 'attention' : 'success'}>
                {commit.risk} risk
              </Label>
              <span>{commit.files.length} {commit.files.length === 1 ? 'file' : 'files'}</span>
              <span>{changedLines} changed lines</span>
              {commit.hasDirection ? (
                <span className={styles.directionMeta}>
                  <Octicon icon={CommentDiscussionIcon} /> Open direction
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className={styles.reviewState}>
          <span><StatusIcon status={commit.status} /> {statusCopy[commit.status]}</span>
          <ReviewAction commit={commit} />
        </div>
      </header>

      <p className={styles.purpose}>{commit.purpose}</p>

      <details className={styles.reviewContext}>
        <summary>Review context</summary>
        <div className={styles.contextGrid}>
          <section>
            <h3>Why it is ordered here</h3>
            <p>{commit.orderingReason}</p>
          </section>
          <section>
            <h3>Classification</h3>
            <p>{commit.classificationReason}</p>
            <span className={styles.confidence}>Agent confidence {Math.round(commit.confidence * 100)}%</span>
          </section>
          {commit.dependencies.length > 0 ? (
            <section>
              <h3>Dependencies</h3>
              <p>{commit.dependencies.map((dependency) => dependency.replace('commit-', '')).join(', ')}</p>
            </section>
          ) : null}
          <section>
            <h3>Review questions</h3>
            <ol>
              {commit.reviewQuestions.map((question) => <li key={question}>{question}</li>)}
            </ol>
          </section>
        </div>
      </details>

      <div className={styles.fileDiffs}>
        {commit.files.map((file) => <DiffViewer file={file} key={`${commit.id}-${file.path}`} />)}
      </div>
    </article>
  )
}

export function ReviewWorkspace({workspace}: ReviewWorkspaceProps) {
  const [queueMode, setQueueMode] = useState<QueueMode>('senior')
  const commits = workspace.activeStack.commits
  const progress = getReviewProgress(commits)

  const seniorCommits = useMemo(
    () => commits.filter(
      (commit) =>
        commit.level !== 'low' ||
        commit.risk === 'high' ||
        commit.status === 'agent-warning' ||
        commit.crossRoundState === 'dependency-affected',
    ),
    [commits],
  )
  const agentCommits = useMemo(
    () => commits.filter((commit) => commit.level === 'low' && commit.status !== 'agent-warning'),
    [commits],
  )
  const visibleCommits = queueMode === 'senior'
    ? seniorCommits
    : queueMode === 'agent'
      ? agentCommits
      : commits

  const allFiles = commits.flatMap((commit) => commit.files)
  const uniqueFileCount = new Set(allFiles.map((file) => file.path)).size
  const additions = allFiles.reduce((total, file) => total + file.additions, 0)
  const deletions = allFiles.reduce((total, file) => total + file.deletions, 0)
  const generatedDate = workspace.activeStack.createdAt.slice(0, 10)

  return (
    <main className={styles.page}>
      <section className={styles.stackSummary} aria-labelledby="review-stack-heading">
        <div className={styles.stackIdentity}>
          <div className={styles.stackTitleLine}>
            <h1 id="review-stack-heading">{workspace.activeStack.title}</h1>
            <Label variant={workspace.activeStack.lifecycle === 'draft' ? 'secondary' : 'accent'}>
              {workspace.activeStack.lifecycle === 'draft' ? 'Draft' : 'Active'}
            </Label>
            {workspace.activeStack.verifiedTree ? (
              <Label variant="success"><Octicon icon={ShieldCheckIcon} /> Tree verified</Label>
            ) : null}
          </div>
          <p className={styles.stackMeta}>
            Generated by {workspace.activeStack.generator} on <time dateTime={workspace.activeStack.createdAt}>{generatedDate}</time>
          </p>
          <div className={styles.changeStats} aria-label="Review Stack change totals">
            <strong>{commits.length} review units</strong>
            <span>{uniqueFileCount} changed files</span>
            <span className={styles.additions}>+{additions}</span>
            <span className={styles.deletions}>−{deletions}</span>
          </div>
        </div>

        <div className={styles.progressGroup}>
          <div>
            <span>Senior review <strong>{progress.seniorApproved}/{progress.seniorTotal}</strong></span>
            <ProgressBar
              progress={progress.seniorTotal === 0 ? 100 : (progress.seniorApproved / progress.seniorTotal) * 100}
            />
          </div>
          <div>
            <span>Agent checks <strong>{progress.agentChecked}/{progress.agentTotal}</strong></span>
            <ProgressBar
              progress={progress.agentTotal === 0 ? 100 : (progress.agentChecked / progress.agentTotal) * 100}
            />
          </div>
        </div>
      </section>

      {progress.seniorComplete ? (
        <div className={styles.progressNotice} role="status">
          <CheckCircleFillIcon size={16} />
          <strong>Senior scope complete</strong>
          <span>
            {progress.overallReady
              ? 'All required review evidence is complete.'
              : `${progress.agentTotal - progress.agentChecked} agent checks and ${progress.humanEscalations} human escalations remain.`}
          </span>
        </div>
      ) : null}

      <nav className={styles.filterBar} aria-label="Review queue filter">
        {([
          ['senior', 'Senior', seniorCommits.length],
          ['agent', 'Agent', agentCommits.length],
          ['all', 'All', commits.length],
        ] as const).map(([mode, label, count]) => (
          <button
            type="button"
            className={queueMode === mode ? styles.activeFilter : undefined}
            key={mode}
            aria-pressed={queueMode === mode}
            onClick={() => setQueueMode(mode)}
          >
            {label} <span>{count}</span>
          </button>
        ))}
        <span className={styles.visibleCount}>{visibleCommits.length} visible review units</span>
      </nav>

      <div className={styles.commitStream}>
        {visibleCommits.map((commit) => <CommitSection commit={commit} key={commit.id} />)}
      </div>

      <p className={styles.fixtureNote}>
        Local fixture preview: authenticated browser actions are not wired yet.
      </p>
    </main>
  )
}
