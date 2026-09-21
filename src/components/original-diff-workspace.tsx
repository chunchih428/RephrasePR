'use client'

import {
  ChevronDownIcon,
  DiffIcon,
  FileCodeIcon,
  FileDiffIcon,
  GitCommitIcon,
  GitPullRequestIcon,
  KebabHorizontalIcon,
  LinkExternalIcon,
} from '@primer/octicons-react'
import {
  Button,
  CounterLabel,
  Heading,
  IconButton,
  Label,
} from '@primer/react'
import Link from 'next/link'
import {useState} from 'react'

import type {ChangedFile, PullRequestWorkspace} from '@/domain/review-stack'
import {summarizeDiffStats} from '@/domain/diff-parser'
import {Octicon} from '@/components/octicon'

interface OriginalDiffWorkspaceProps {
  workspace: PullRequestWorkspace
  files: ChangedFile[]
}

function DiffViewer({file}: {file: ChangedFile}) {
  const [layout, setLayout] = useState<'unified' | 'split'>('unified')

  return (
    <section className="diff-card" aria-label={`Original Diff for ${file.path}`}>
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
      <div className="hunk-header">@@ Base to Head @@</div>
      <div className="code-table" role="table" aria-label="Code changes">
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
    </section>
  )
}

export function OriginalDiffWorkspace({workspace, files}: OriginalDiffWorkspaceProps) {
  const [activeFilePath, setActiveFilePath] = useState(files[0]?.path ?? '')
  const stats = summarizeDiffStats(files)

  const activeFile = files.find((f) => f.path === activeFilePath) ?? files[0]
  const prBase = `/${workspace.repository.owner}/${workspace.repository.name}/pulls/${workspace.pullRequest.number}`
  const roundBase = `${prBase}/rounds/${workspace.rounds[0].headSha}`

  return (
    <div className="workspace-page">
      <section className="pr-context-bar">
        <div className="pr-title-block">
          <div className="pr-state-icon">
            <Octicon icon={GitPullRequestIcon} size={18} />
          </div>
          <div>
            <div className="pr-heading-line">
              <Heading as="h1" className="pr-title-heading">
                {workspace.pullRequest.title}
              </Heading>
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
          <span className="sha-copy">
            <Octicon icon={GitCommitIcon} /> {workspace.rounds[0].headSha}
          </span>
          <Button trailingVisual={ChevronDownIcon}>Round</Button>
          <Button leadingVisual={LinkExternalIcon}>Open in GitHub</Button>
        </div>
      </section>

      <nav className="workspace-nav" aria-label="Pull request workspace">
        <Link href={`${prBase}/overview`}>Overview</Link>
        <Link href={`${roundBase}/stack/${workspace.activeStack.id}`}>
          <Octicon icon={DiffIcon} /> Review Stack{' '}
          <CounterLabel>{workspace.activeStack.commits.length}</CounterLabel>
        </Link>
        <Link href={`${roundBase}/original?stack=${workspace.activeStack.id}`} className="active">
          Original Diff
        </Link>
        <Link href={`${roundBase}/compare`}>
          Changes <CounterLabel>3</CounterLabel>
        </Link>
        <Link href={`${roundBase}/directions`}>
          Directions <CounterLabel>2</CounterLabel>
        </Link>
        <Link href={`${roundBase}/prototype`}>Staged PRs</Link>
      </nav>

      <section className="stack-summary-bar">
        <div className="stack-summary-leading">
          <div>
            <div className="stack-title-line">
              <strong>Original Git Diff</strong>
              <Label variant="accent">Source of Truth</Label>
            </div>
            <span className="stack-meta">
              {stats.totalFiles} files changed · +{stats.totalAdditions} additions · −{stats.totalDeletions} deletions
            </span>
          </div>
        </div>
        <div className="summary-actions">
          <Link href={`${roundBase}/stack/${workspace.activeStack.id}`}>
            <Button variant="primary">Back to Review Stack</Button>
          </Link>
        </div>
      </section>

      <div className="review-layout stack-collapsed">
        <main className="diff-workspace">
          <div className="diff-body">
            <div className="file-tree" aria-label="Changed files">
              <div className="file-tree-heading">
                <span>Files changed</span>
                <CounterLabel>{files.length}</CounterLabel>
              </div>
              {files.map((file) => (
                <button
                  type="button"
                  className={`file-row${file.path === activeFile?.path ? ' active' : ''}`}
                  key={file.path}
                  onClick={() => setActiveFilePath(file.path)}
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
            <div className="diff-scroll-area">
              {activeFile ? (
                <DiffViewer file={activeFile} />
              ) : (
                <div className="empty-diff-notice">No changes in this file.</div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
