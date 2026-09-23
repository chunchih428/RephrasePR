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
  ShieldCheckIcon,
  SidebarCollapseIcon,
  SkipIcon,
} from '@/components/github/ui/icons'
import {
  Button,
  CounterLabel,
  Heading,
  IconButton,
  Label,
  ProgressBar,
} from '@/components/github/ui'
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
    return <CheckCircleFillIcon size={16} className="success-icon" />
  }
  if (status === 'agent-warning') {
    return <AlertFillIcon size={16} className="warning-icon" />
  }
  return <span className="pending-dot" aria-hidden="true" />
}

function ReviewLevelBadge({level}: {level: ReviewLevel}) {
  return <Label variant={levelVariant(level)}>{levelCopy[level]}</Label>
}

function ReframedCommitRow({
  commit,
  selected,
  viewed,
  onToggleViewed,
  onSelect,
}: {
  commit: ReframedCommit
  selected: boolean
  viewed: boolean
  onToggleViewed: (e: React.MouseEvent | React.ChangeEvent) => void
  onSelect: () => void
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      className={`commit-row${selected ? ' selected' : ''}${viewed ? ' viewed' : ''}`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      aria-pressed={selected}
    >
      <span className="commit-sequence">{commit.sequence}</span>
      <span className="commit-content">
        <div className="commit-header-row">
          <span className="commit-title">{commit.title}</span>
          <label
            className="commit-viewed-toggle"
            onClick={(e) => e.stopPropagation()}
            title="Mark as viewed (Shortcut: v)"
          >
            <input
              type="checkbox"
              checked={viewed}
              onChange={onToggleViewed}
              aria-label={`Mark commit ${commit.sequence} as viewed`}
            />
            <span>Viewed</span>
          </label>
        </div>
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
              <CommentDiscussionIcon size={14} /> 1
            </span>
          ) : null}
        </span>
      </span>
    </div>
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
          <FileCodeIcon size={16} />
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
          <FileDiffIcon size={16} />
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

interface ContextPanelProps {
  commit: ReframedCommit
  viewed: boolean
  onToggleViewed: (id: string) => void
  onApprove: (id: string) => void
  onEscalate: (id: string) => void
  onAgentCheck: (id: string) => void
  onOverrideClassification: (id: string, newLevel: ReviewLevel, reason: string) => void
}

function ContextPanel({
  commit,
  viewed,
  onToggleViewed,
  onApprove,
  onEscalate,
  onAgentCheck,
  onOverrideClassification,
}: ContextPanelProps) {
  const isHuman = commit.level !== 'low' || commit.status === 'agent-warning'
  const [showOverride, setShowOverride] = useState(false)
  const [overrideLevel, setOverrideLevel] = useState<ReviewLevel>(commit.level)
  const [overrideReason, setOverrideReason] = useState('')
  const [overrideError, setOverrideError] = useState('')

  function handleSaveOverride() {
    if (!overrideReason.trim()) {
      setOverrideError('Mandatory justification is required for classification override.')
      return
    }
    onOverrideClassification(commit.id, overrideLevel, overrideReason.trim())
    setShowOverride(false)
    setOverrideReason('')
    setOverrideError('')
  }

  return (
    <aside className="context-panel" aria-label="Commit review context">
      <section className="context-section context-heading">
        <div className="context-kicker-row">
          <div className="context-kicker">{`Reframed Commit ${commit.sequence}`}</div>
          <label
            className="commit-viewed-toggle"
            title="Mark commit as viewed (Shortcut: v)"
          >
            <input
              type="checkbox"
              checked={viewed}
              onChange={() => onToggleViewed(commit.id)}
              aria-label={`Mark commit ${commit.sequence} as viewed`}
            />
            <span>{viewed ? 'Viewed' : 'Mark as viewed'}</span>
          </label>
        </div>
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
          <>
            <Button block variant="secondary" leadingVisual={CheckCircleFillIcon} disabled>
              Senior Approved
            </Button>
            <Button block variant="danger" leadingVisual={AlertFillIcon} onClick={() => onEscalate(commit.id)}>
              Escalate Warning
            </Button>
          </>
        ) : commit.status === 'agent-checked' ? (
          <>
            <Button block leadingVisual={ShieldCheckIcon} onClick={() => onAgentCheck(commit.id)}>
              Re-run Agent Check
            </Button>
            <Button block variant="danger" leadingVisual={AlertFillIcon} onClick={() => onEscalate(commit.id)}>
              Escalate to Senior
            </Button>
          </>
        ) : isHuman ? (
          <>
            <Button block variant="primary" leadingVisual={CheckCircleFillIcon} onClick={() => onApprove(commit.id)}>
              Senior Approve
            </Button>
            <Button block variant="danger" leadingVisual={AlertFillIcon} onClick={() => onEscalate(commit.id)}>
              Escalate Warning
            </Button>
          </>
        ) : (
          <>
            <Button block variant="primary" leadingVisual={ShieldCheckIcon} onClick={() => onAgentCheck(commit.id)}>
              Request Agent Check
            </Button>
            <Button block variant="danger" leadingVisual={AlertFillIcon} onClick={() => onEscalate(commit.id)}>
              Escalate to Senior
            </Button>
          </>
        )}

        <Button
          block
          variant="secondary"
          onClick={() => {
            setShowOverride(!showOverride)
            setOverrideLevel(commit.level)
            setOverrideReason('')
            setOverrideError('')
          }}
        >
          {showOverride ? 'Cancel Classification Override' : 'Override Classification…'}
        </Button>

        {showOverride ? (
          <div className="override-card" role="group" aria-label="Classification override form">
            <span className="override-title">Override Classification Level</span>
            <div className="override-level-picker" role="radiogroup" aria-label="Select classification level">
              {(['high', 'uncertain', 'low'] as const).map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  className={`override-level-btn${overrideLevel === lvl ? ' active' : ''}`}
                  onClick={() => setOverrideLevel(lvl)}
                  aria-pressed={overrideLevel === lvl}
                >
                  {levelCopy[lvl]}
                </button>
              ))}
            </div>
            <textarea
              className="override-reason-input"
              placeholder="Mandatory justification for overriding classification..."
              value={overrideReason}
              onChange={(e) => {
                setOverrideReason(e.target.value)
                if (overrideError) setOverrideError('')
              }}
              rows={2}
              aria-label="Override justification"
            />
            {overrideError ? (
              <span style={{color: '#cf222e', fontSize: '11px'}} role="alert">
                {overrideError}
              </span>
            ) : null}
            <div className="override-actions">
              <Button size="small" variant="ghost" onClick={() => setShowOverride(false)}>
                Cancel
              </Button>
              <Button size="small" variant="primary" onClick={handleSaveOverride}>
                Apply Override
              </Button>
            </div>
          </div>
        ) : null}

        <Button block leadingVisual={CommentDiscussionIcon}>Request direction change</Button>
      </div>
    </aside>
  )
}

export function ReviewWorkspace({workspace}: ReviewWorkspaceProps) {
  const [commits, setCommits] = useState<ReframedCommit[]>(workspace.activeStack.commits)
  const [prevStackId, setPrevStackId] = useState(workspace.activeStack.id)
  const [viewedMap, setViewedMap] = useState<Record<string, boolean>>({})
  const [queueMode, setQueueMode] = useState<QueueMode>('all')
  const [selectedId, setSelectedId] = useState(workspace.activeStack.commits[0].id)
  const [activeFilePath, setActiveFilePath] = useState(workspace.activeStack.commits[0].files[0].path)
  const [stackVisible, setStackVisible] = useState(true)
  const [stackLifecycle, setStackLifecycle] = useState(workspace.activeStack.lifecycle ?? 'active')
  const [activating, setActivating] = useState(false)

  if (prevStackId !== workspace.activeStack.id) {
    setPrevStackId(workspace.activeStack.id)
    setCommits(workspace.activeStack.commits)
    setViewedMap({})
  }

  const viewedCount = useMemo(() => {
    return commits.filter((c) => viewedMap[c.id]).length
  }, [commits, viewedMap])

  function toggleCommitViewed(commitId: string) {
    setViewedMap((prev) => ({
      ...prev,
      [commitId]: !prev[commitId],
    }))
  }

  const visibleCommits = useMemo(() => {
    if (queueMode === 'all') return commits
    if (queueMode === 'senior') {
      return commits.filter(
        (commit) => commit.level !== 'low' || commit.status === 'agent-warning' || commit.risk === 'high',
      )
    }
    return commits.filter(
      (commit) => commit.status === 'needs-senior-review' || commit.status === 'agent-warning',
    )
  }, [queueMode, commits])

  const selectedCommit =
    visibleCommits.find((commit) => commit.id === selectedId) ??
    visibleCommits[0] ??
    commits[0]
  const activeFile =
    selectedCommit.files.find((file) => file.path === activeFilePath) ?? selectedCommit.files[0]
  const progress = getReviewProgress(commits)

  function selectCommit(commit: ReframedCommit) {
    setSelectedId(commit.id)
    setActiveFilePath(commit.files[0].path)
  }

  function handleApprove(commitId: string) {
    setCommits((prev) =>
      prev.map((c) => (c.id === commitId ? {...c, status: 'senior-approved'} : c)),
    )
  }

  function handleEscalate(commitId: string) {
    setCommits((prev) =>
      prev.map((c) =>
        c.id === commitId
          ? {
              ...c,
              status: 'agent-warning',
              risk: 'high',
            }
          : c,
      ),
    )
  }

  function handleAgentCheck(commitId: string) {
    setCommits((prev) =>
      prev.map((c) => (c.id === commitId ? {...c, status: 'agent-checked'} : c)),
    )
  }

  function handleOverrideClassification(
    commitId: string,
    newLevel: ReviewLevel,
    reason: string,
  ) {
    setCommits((prev) =>
      prev.map((c) => {
        if (c.id !== commitId) return c
        const newStatus: ReviewStatus =
          newLevel === 'low'
            ? c.status === 'senior-approved'
              ? 'agent-checked'
              : 'needs-agent-check'
            : c.status === 'agent-checked'
              ? 'needs-senior-review'
              : c.status
        return {
          ...c,
          level: newLevel,
          classificationReason: `[Manual Override] ${reason} (formerly ${c.level})`,
          status: newStatus,
        }
      }),
    )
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
      if (event.key === 'v') {
        event.preventDefault()
        toggleCommitViewed(selectedCommit.id)
        return
      }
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
          <div className="pr-state-icon"><GitPullRequestIcon size={18} /></div>
          <div>
            <div className="pr-heading-line">
              <Heading as="h1" className="pr-title-heading">{workspace.pullRequest.title}</Heading>
              <span className="pr-number">{`#${workspace.pullRequest.number}`}</span>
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
          <span className="sha-copy"><GitCommitIcon size={16} /> {workspace.rounds[0].headSha}</span>
          <Button trailingVisual={ChevronDownIcon}>Round</Button>
          <Button leadingVisual={LinkExternalIcon}>Open in GitHub</Button>
        </div>
      </section>

      <nav className="workspace-nav" aria-label="Pull request workspace">
        <Link href={`${prBase}/overview`}>Overview</Link>
        <Link href={`${roundBase}/stack/${workspace.activeStack.id}`} className="active">
          <DiffIcon size={16} /> Review Stack <CounterLabel>{commits.length}</CounterLabel>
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
                <Label variant="success"><ShieldCheckIcon size={14} /> Tree verified</Label>
              ) : null}
            </div>
            <span className="stack-meta">{workspace.activeStack.generator} · generated 18 minutes ago</span>
          </div>
        </div>
        <div className="summary-progress">
          <div>
            <span>Senior <strong>{`${progress.seniorApproved}/${progress.seniorTotal}`}</strong></span>
            <ProgressBar
              progress={
                progress.seniorTotal > 0
                  ? (progress.seniorApproved / progress.seniorTotal) * 100
                  : 100
              }
              variant={progress.seniorApproved === progress.seniorTotal && progress.seniorTotal > 0 ? 'success' : 'accent'}
            />
          </div>
          <div>
            <span>Agent <strong>{`${progress.agentChecked}/${progress.agentTotal}`}</strong></span>
            <ProgressBar
              progress={
                progress.agentTotal > 0
                  ? (progress.agentChecked / progress.agentTotal) * 100
                  : 100
              }
              variant={progress.agentChecked === progress.agentTotal && progress.agentTotal > 0 ? 'success' : 'accent'}
            />
          </div>
          <div>
            <span>Viewed <strong>{`${viewedCount}/${commits.length}`}</strong></span>
            <ProgressBar
              progress={commits.length > 0 ? (viewedCount / commits.length) * 100 : 100}
              variant={viewedCount === commits.length && commits.length > 0 ? 'success' : 'default'}
            />
          </div>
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

      {progress.seniorApproved === progress.seniorTotal && progress.seniorTotal > 0 ? (
        <div className="senior-scope-banner" role="status" aria-live="polite">
          <CheckCircleFillIcon size={18} className="senior-scope-icon" />
          <div className="senior-scope-content">
            <strong>Senior scope complete</strong>
            <span>All senior-review commits in this stack have been approved. Note: Full PR approval remains separate from senior scope completion.</span>
          </div>
        </div>
      ) : null}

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
                <button type="button">Filters <ChevronDownIcon size={14} /></button>
              </div>
            </div>
            <div className="commit-list">
              {visibleCommits.map((commit) => (
                <ReframedCommitRow
                  commit={commit}
                  key={commit.id}
                  selected={commit.id === selectedCommit.id}
                  viewed={Boolean(viewedMap[commit.id])}
                  onToggleViewed={() => toggleCommitViewed(commit.id)}
                  onSelect={() => selectCommit(commit)}
                />
              ))}
            </div>
            <div className="keyboard-hint"><kbd>j</kbd><kbd>k</kbd> navigate · <kbd>v</kbd> viewed · <kbd>f</kbd> panel</div>
          </aside>
        ) : null}

        <main className="diff-workspace">
          <div className="commit-toolbar">
            <div>
              <div className="commit-toolbar-title">
                <GitCommitIcon size={16} />
                <strong>{selectedCommit.sequence}. {selectedCommit.title}</strong>
              </div>
              <span>{selectedCommit.files.length} files · {getChangedLineCount(selectedCommit)} changed lines</span>
            </div>
            <div className="button-row">
              <IconButton
                aria-label="Previous review unit"
                icon={ArrowLeftIcon}
                disabled={visibleCommits.findIndex((c) => c.id === selectedCommit.id) <= 0}
                onClick={() => {
                  const idx = visibleCommits.findIndex((c) => c.id === selectedCommit.id)
                  if (idx > 0) selectCommit(visibleCommits[idx - 1])
                }}
              />
              <IconButton
                aria-label="Next review unit"
                icon={SkipIcon}
                disabled={visibleCommits.findIndex((c) => c.id === selectedCommit.id) >= visibleCommits.length - 1}
                onClick={() => {
                  const idx = visibleCommits.findIndex((c) => c.id === selectedCommit.id)
                  if (idx < visibleCommits.length - 1) selectCommit(visibleCommits[idx + 1])
                }}
              />
            </div>
          </div>
          <div className="diff-body">
            <FileTree files={selectedCommit.files} activePath={activeFile.path} onSelect={setActiveFilePath} />
            <div className="diff-scroll-area">
              <DiffViewer file={activeFile} />
            </div>
          </div>
        </main>

        <ContextPanel
          key={selectedCommit.id}
          commit={selectedCommit}
          viewed={Boolean(viewedMap[selectedCommit.id])}
          onToggleViewed={toggleCommitViewed}
          onApprove={handleApprove}
          onEscalate={handleEscalate}
          onAgentCheck={handleAgentCheck}
          onOverrideClassification={handleOverrideClassification}
        />
      </div>
    </div>
  )
}
