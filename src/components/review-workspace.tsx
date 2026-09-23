'use client'

import {
  AlertFillIcon,
  ArrowLeftIcon,
  CheckCircleFillIcon,
  ChevronDownIcon,
  CodeIcon,
  CommentDiscussionIcon,
  DiffIcon,
  FileCodeIcon,
  FileDiffIcon,
  GitCommitIcon,
  GitPullRequestIcon,
  KebabHorizontalIcon,
  LinkExternalIcon,
  PersonIcon,
  ShieldCheckIcon,
  SidebarCollapseIcon,
  SkipIcon,
} from '@primer/octicons-react'
import {
  Button,
  CounterLabel,
  Heading,
  IconButton,
  Label,
  ProgressBar,
} from '@primer/react'
import Link from 'next/link'
import {useEffect, useMemo, useState} from 'react'

import type {
  ChangedFile,
  PullRequestWorkspace,
  ReframedCommit,
  ReviewLevel,
  ReviewStatus,
} from '@/domain/review-stack'
import {getChangedLineCount, getReviewProgress} from '@/domain/review-stack'
import {Octicon} from '@/components/octicon'

interface ReviewWorkspaceProps {
  workspace: PullRequestWorkspace
}

type QueueMode = 'all' | 'senior' | 'mine'

const statusCopy: Record<ReviewStatus, string> = {
  'senior-approved': 'Senior approved',
  'needs-senior-review': 'Needs senior review',
  'needs-agent-check': 'Needs agent check',
  'agent-checked': 'Agent checked',
  'agent-warning': 'Agent warning',
}

const levelCopy: Record<ReviewLevel, string> = {
  high: 'High',
  low: 'Low',
  uncertain: 'Uncertain',
}

function levelVariant(level: ReviewLevel): 'danger' | 'accent' | 'attention' {
  if (level === 'high') return 'danger'
  if (level === 'uncertain') return 'attention'
  return 'accent'
}

function StatusIcon({status}: {status: ReviewStatus}) {
  if (status === 'senior-approved' || status === 'agent-checked') {
    return <Octicon icon={CheckCircleFillIcon} className="success-icon" />
  }
  if (status === 'agent-warning') {
    return <Octicon icon={AlertFillIcon} className="warning-icon" />
  }
  return <span className="pending-dot" aria-hidden="true" />
}

function ReviewLevelBadge({level}: {level: ReviewLevel}) {
  return <Label variant={levelVariant(level)}>{levelCopy[level]}</Label>
}

function ReframedCommitRow({
  commit,
  selected,
  onSelect,
}: {
  commit: ReframedCommit
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      className={`commit-row${selected ? ' selected' : ''}`}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <span className="commit-sequence">{commit.sequence}</span>
      <span className="commit-content">
        <span className="commit-title">{commit.title}</span>
        <span className="commit-labels">
          <ReviewLevelBadge level={commit.level} />
          <span className={`risk-dot risk-${commit.risk}`} aria-hidden="true" />
          <span>{commit.risk} risk</span>
          <span>·</span>
          <span>{commit.files.length} files</span>
        </span>
        <span className="commit-status">
          <StatusIcon status={commit.status} />
          {statusCopy[commit.status]}
          {commit.hasDirection ? (
            <span className="direction-mark" title="Has an open Review Direction">
              <Octicon icon={CommentDiscussionIcon} /> 1
            </span>
          ) : null}
        </span>
      </span>
    </button>
  )
}

function FileTree({
  files,
  activePath,
  onSelect,
}: {
  files: ChangedFile[]
  activePath: string
  onSelect: (path: string) => void
}) {
  return (
    <div className="file-tree" aria-label="Changed files">
      <div className="file-tree-heading">
        <span>Files changed</span>
        <CounterLabel>{files.length}</CounterLabel>
      </div>
      {files.map((file) => (
        <button
          type="button"
          className={`file-row${file.path === activePath ? ' active' : ''}`}
          key={file.path}
          onClick={() => onSelect(file.path)}
        >
          <Octicon icon={FileCodeIcon} />
          <span title={file.path}>{file.path}</span>
          <span className="file-stats">
            <span className="additions">+{file.additions}</span>{' '}
            <span className="deletions">−{file.deletions}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

function DiffViewer({file}: {file: ChangedFile}) {
  const [layout, setLayout] = useState<'unified' | 'split'>('unified')
  const fallbackLines = [
    {oldLine: 1, newLine: 1, kind: 'context' as const, content: '// Diff preview is available in Slice 1.'},
    {oldLine: 2, newLine: 2, kind: 'context' as const, content: '// The fixture preserves file-level change totals for layout testing.'},
  ]
  const lines = file.lines.length > 0 ? file.lines : fallbackLines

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
              onClick={() => setLayout('unified')}
            >
              Unified
            </button>
            <button
              type="button"
              className={layout === 'split' ? 'active' : ''}
              onClick={() => setLayout('split')}
            >
              Split
            </button>
          </div>
          <IconButton aria-label="Diff options" icon={KebabHorizontalIcon} size="small" variant="invisible" />
        </div>
      </div>
      <div className="hunk-header">@@ representative change @@</div>
      {layout === 'unified' ? (
        <div className="code-table" role="table" aria-label="Code changes">
          {lines.map((line, index) => (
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
        <div className="code-split-table" role="table" aria-label="Code changes split view">
          {lines.map((line, index) => (
            <div className="code-split-row" role="row" key={`split-${index}-${line.content}`}>
              <div
                className={`code-split-cell left ${line.kind === 'deletion' ? 'deletion' : line.kind === 'addition' ? 'empty' : ''}`}
              >
                <span className="line-number">{line.oldLine ?? ''}</span>
                <span className="line-sign">{line.kind === 'deletion' ? '−' : ' '}</span>
                <code>{line.kind === 'deletion' || line.kind === 'context' ? line.content || ' ' : ' '}</code>
              </div>
              <div
                className={`code-split-cell right ${line.kind === 'addition' ? 'addition' : line.kind === 'deletion' ? 'empty' : ''}`}
              >
                <span className="line-number">{line.newLine ?? ''}</span>
                <span className="line-sign">{line.kind === 'addition' ? '+' : ' '}</span>
                <code>{line.kind === 'addition' || line.kind === 'context' ? line.content || ' ' : ' '}</code>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function ContextPanel({commit}: {commit: ReframedCommit}) {
  const isAgentEscalation = commit.status === 'agent-warning'
  const isHuman = commit.level !== 'low' || isAgentEscalation

  return (
    <aside className="context-panel" aria-label="Commit review context">
      <section className="context-section context-heading">
        <div className="context-kicker">Reframed Commit {commit.sequence}</div>
        <Heading as="h2" className="context-title">{commit.title}</Heading>
        <div className="context-badges">
          <ReviewLevelBadge level={commit.level} />
          <Label variant={commit.risk === 'high' ? 'danger' : commit.risk === 'medium' ? 'attention' : 'success'}>
            {commit.risk} risk
          </Label>
        </div>
      </section>

      <section className="context-section">
        <h3>Purpose</h3>
        <p>{commit.purpose}</p>
      </section>

      <section className="context-section">
        <h3>Why it is ordered here</h3>
        <p>{commit.orderingReason}</p>
      </section>

      <section className="context-section">
        <h3>Classification</h3>
        <p>{commit.classificationReason}</p>
        <div className="confidence-row">
          <span>Agent confidence</span>
          <strong>{Math.round(commit.confidence * 100)}%</strong>
        </div>
      </section>

      {commit.dependencies.length > 0 ? (
        <section className="context-section">
          <h3>Dependencies</h3>
          <div className="dependency-list">
            {commit.dependencies.map((dependency) => (
              <code key={dependency}>{dependency.replace('commit-', '')}</code>
            ))}
          </div>
        </section>
      ) : null}

      <section className="context-section">
        <h3>Review questions</h3>
        <ol className="review-questions">
          {commit.reviewQuestions.map((question) => <li key={question}>{question}</li>)}
        </ol>
      </section>

      <section className="context-section review-state-card">
        <div className="review-state-title">
          <StatusIcon status={commit.status} />
          <strong>{statusCopy[commit.status]}</strong>
        </div>
        <p>
          {commit.status === 'agent-warning'
            ? 'A call site differs from the representative flow and needs human attention.'
            : isHuman
              ? 'This decision remains separate from GitHub PR approval.'
              : 'Structured evidence is available from the selected agent.'}
        </p>
      </section>

      <div className="context-actions">
        {commit.status === 'senior-approved' ? (
          <Button block disabled leadingVisual={CheckCircleFillIcon}>View approval evidence</Button>
        ) : commit.status === 'agent-checked' ? (
          <Button block disabled leadingVisual={ShieldCheckIcon}>View agent evidence</Button>
        ) : commit.status === 'needs-agent-check' ? (
          <Button block disabled variant="primary" leadingVisual={ShieldCheckIcon}>Run agent check</Button>
        ) : (
          <Button block disabled variant="primary" leadingVisual={isHuman ? PersonIcon : ShieldCheckIcon}>
            {isAgentEscalation ? 'Review escalation' : 'Senior approve'}
          </Button>
        )}
        <Button block disabled leadingVisual={CommentDiscussionIcon}>Request direction change</Button>
        <p className="context-action-note">
          Local fixture preview: authenticated browser actions are not wired yet.
        </p>
      </div>
    </aside>
  )
}

export function ReviewWorkspace({workspace}: ReviewWorkspaceProps) {
  const [queueMode, setQueueMode] = useState<QueueMode>('senior')
  const [selectedId, setSelectedId] = useState(workspace.activeStack.commits[0].id)
  const [activeFilePath, setActiveFilePath] = useState(workspace.activeStack.commits[0].files[0].path)
  const [stackVisible, setStackVisible] = useState(true)
  const [stackLifecycle, setStackLifecycle] = useState(workspace.activeStack.lifecycle ?? 'active')
  const [activating, setActivating] = useState(false)

  const visibleCommits = useMemo(() => {
    if (queueMode === 'all') return workspace.activeStack.commits
    if (queueMode === 'senior') {
      return workspace.activeStack.commits.filter(
        (commit) =>
          commit.level !== 'low' ||
          commit.risk === 'high' ||
          commit.status === 'agent-warning' ||
          commit.crossRoundState === 'dependency-affected',
      )
    }
    return workspace.activeStack.commits.filter(
      (commit) => commit.status === 'needs-senior-review' || commit.status === 'agent-warning',
    )
  }, [queueMode, workspace.activeStack.commits])

  const selectedCommit =
    visibleCommits.find((commit) => commit.id === selectedId) ??
    visibleCommits[0] ??
    workspace.activeStack.commits[0]
  const activeFile =
    selectedCommit.files.find((file) => file.path === activeFilePath) ?? selectedCommit.files[0]
  const progress = getReviewProgress(workspace.activeStack.commits)

  function selectCommit(commit: ReframedCommit) {
    setSelectedId(commit.id)
    setActiveFilePath(commit.files[0].path)
  }

  async function activateStack() {
    if (!/^[a-f0-9]{32}$/.test(workspace.activeStack.id)) return
    setActivating(true)
    try {
      const response = await fetch(
        `/api/fixture/review-stacks/${workspace.activeStack.id}/activate`,
        {method: 'POST'},
      )
      if (response.ok) setStackLifecycle('active')
    } finally {
      setActivating(false)
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key === 'f') setStackVisible((value) => !value)
      if (event.key !== 'j' && event.key !== 'k') return

      const currentIndex = visibleCommits.findIndex((commit) => commit.id === selectedCommit.id)
      const delta = event.key === 'j' ? 1 : -1
      const nextCommit = visibleCommits[Math.min(Math.max(currentIndex + delta, 0), visibleCommits.length - 1)]
      if (nextCommit) selectCommit(nextCommit)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedCommit.id, visibleCommits])

  const prBase = `/${workspace.repository.owner}/${workspace.repository.name}/pulls/${workspace.pullRequest.number}`
  const roundBase = `${prBase}/rounds/${workspace.rounds[0].headSha}`

  return (
    <div className="workspace-page">
      <section className="pr-context-bar">
        <div className="pr-title-block">
          <div className="pr-state-icon"><Octicon icon={GitPullRequestIcon} size={18} /></div>
          <div>
            <div className="pr-heading-line">
              <Heading as="h1" className="pr-title-heading">{workspace.pullRequest.title}</Heading>
              <span className="pr-number">#{workspace.pullRequest.number}</span>
              <Label variant="success">Open</Label>
            </div>
            <div className="branch-line">
              <span><strong>{workspace.pullRequest.author}</strong> wants to merge into</span>
              <code>{workspace.pullRequest.baseBranch}</code>
              <span>from</span>
              <code>{workspace.pullRequest.headBranch}</code>
            </div>
          </div>
        </div>
        <div className="pr-context-actions">
          <Label variant="success">Current</Label>
          <span className="sha-copy"><Octicon icon={GitCommitIcon} /> {workspace.rounds[0].headSha}</span>
          <Button trailingVisual={ChevronDownIcon}>Round</Button>
          <Button leadingVisual={LinkExternalIcon}>Open in GitHub</Button>
        </div>
      </section>

      <nav className="workspace-nav" aria-label="Pull request workspace">
        <Link href={`${prBase}/overview`}>Overview</Link>
        <Link href={`${roundBase}/stack/${workspace.activeStack.id}`} className="active">
          <Octicon icon={DiffIcon} /> Review Stack <CounterLabel>{workspace.activeStack.commits.length}</CounterLabel>
        </Link>
        <Link href={`${roundBase}/original?stack=${workspace.activeStack.id}`}>Original Diff</Link>
        <Link href={`${roundBase}/compare`}>Changes <CounterLabel>3</CounterLabel></Link>
        <Link href={`${roundBase}/directions`}>Directions <CounterLabel>2</CounterLabel></Link>
        <Link href={`${roundBase}/prototype`}>Staged PRs</Link>
      </nav>

      <section className="round-strip" aria-label="Review rounds">
        <span className="round-label">Round</span>
        {workspace.rounds.map((round) => (
          <button type="button" className={`round-tab${round.id === workspace.activeRoundId ? ' active' : ''}`} key={round.id}>
            <code>{round.headSha}</code>
            <span>{round.label}</span>
            {round.changedUnits > 0 ? <CounterLabel>{round.changedUnits} changed</CounterLabel> : null}
          </button>
        ))}
      </section>

      <section className="stack-summary-bar">
        <div className="stack-summary-leading">
          <IconButton
            aria-label={stackVisible ? 'Collapse stack panel' : 'Show stack panel'}
            icon={SidebarCollapseIcon}
            onClick={() => setStackVisible((value) => !value)}
          />
          <div>
            <div className="stack-title-line">
              <strong>{workspace.activeStack.title}</strong>
              <Label variant={stackLifecycle === 'active' ? 'accent' : 'secondary'}>
                {stackLifecycle === 'active' ? 'Active' : 'Verified draft'}
              </Label>
              {workspace.activeStack.verifiedTree ? (
                <Label variant="success"><Octicon icon={ShieldCheckIcon} /> Tree verified</Label>
              ) : null}
            </div>
            <span className="stack-meta">{workspace.activeStack.generator} · generated 18 minutes ago</span>
          </div>
        </div>
        <div className="summary-progress">
          <div>
            <span>Senior <strong>{progress.seniorApproved}/{progress.seniorTotal}</strong></span>
            <ProgressBar progress={progress.seniorTotal === 0 ? 100 : (progress.seniorApproved / progress.seniorTotal) * 100} />
          </div>
          <div>
            <span>Agent <strong>{progress.agentChecked}/{progress.agentTotal}</strong></span>
            <ProgressBar progress={progress.agentTotal === 0 ? 100 : (progress.agentChecked / progress.agentTotal) * 100} />
          </div>
          {progress.seniorComplete ? (
            <div role="status">
              <strong>Senior scope complete</strong>
              <span>
                {progress.overallReady
                  ? 'All required review evidence is complete.'
                  : `${progress.agentTotal - progress.agentChecked} agent checks and ${progress.humanEscalations} human escalations remain.`}
              </span>
            </div>
          ) : null}
        </div>
        <div className="summary-actions">
          <Button leadingVisual={CodeIcon}>Original diff</Button>
          {stackLifecycle === 'draft' ? (
            <Button variant="primary" disabled={activating} onClick={activateStack}>
              {activating ? 'Activating…' : 'Make Active'}
            </Button>
          ) : null}
          <Button trailingVisual={ChevronDownIcon}>Revision 4</Button>
        </div>
      </section>

      <div className={`review-layout${stackVisible ? '' : ' stack-collapsed'}`}>
        {stackVisible ? (
          <aside className="stack-panel" aria-label="Review Stack commits">
            <div className="stack-panel-controls">
              <div className="segmented" aria-label="Review queue mode">
                {(['mine', 'senior', 'all'] as const).map((mode) => (
                  <button
                    type="button"
                    className={queueMode === mode ? 'active' : ''}
                    key={mode}
                    onClick={() => setQueueMode(mode)}
                  >
                    {mode === 'mine' ? 'My queue' : mode === 'senior' ? 'Senior' : 'All'}
                  </button>
                ))}
              </div>
              <div className="stack-filter-row">
                <span>{visibleCommits.length} review units</span>
                <button type="button">Filters <Octicon icon={ChevronDownIcon} /></button>
              </div>
            </div>
            <div className="commit-list">
              {visibleCommits.map((commit) => (
                <ReframedCommitRow
                  commit={commit}
                  key={commit.id}
                  selected={commit.id === selectedCommit.id}
                  onSelect={() => selectCommit(commit)}
                />
              ))}
            </div>
            <div className="keyboard-hint"><kbd>j</kbd><kbd>k</kbd> navigate · <kbd>f</kbd> panel</div>
          </aside>
        ) : null}

        <main className="diff-workspace">
          <div className="commit-toolbar">
            <div>
              <div className="commit-toolbar-title">
                <Octicon icon={GitCommitIcon} />
                <strong>{selectedCommit.sequence}. {selectedCommit.title}</strong>
              </div>
              <span>{selectedCommit.files.length} files · {getChangedLineCount(selectedCommit)} changed lines</span>
            </div>
            <div className="button-row">
              <IconButton aria-label="Previous review unit" icon={ArrowLeftIcon} />
              <IconButton aria-label="Next review unit" icon={SkipIcon} />
            </div>
          </div>
          <div className="diff-body">
            <FileTree files={selectedCommit.files} activePath={activeFile.path} onSelect={setActiveFilePath} />
            <div className="diff-scroll-area">
              <DiffViewer file={activeFile} />
            </div>
          </div>
        </main>

        <ContextPanel commit={selectedCommit} />
      </div>
    </div>
  )
}
