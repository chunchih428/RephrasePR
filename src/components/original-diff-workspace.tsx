'use client'

import {
  FileCodeIcon,
  FileDiffIcon,
  KebabHorizontalIcon,
} from '@/components/github/ui/icons'
import {
  Button,
  CounterLabel,
  IconButton,
  Label,
} from '@/components/github/ui'
import Link from 'next/link'
import {useState} from 'react'

import type {ChangedFile} from '@/domain/review-stack'
import {summarizeDiffStats} from '@/domain/diff-parser'

interface OriginalDiffWorkspaceProps {
  files: ChangedFile[]
  reviewStackHref?: string
}

function DiffViewer({file}: {file: ChangedFile}) {
  const [layout, setLayout] = useState<'unified' | 'split'>('unified')

  return (
    <section className="diff-card" aria-label={`Original Diff for ${file.path}`}>
      <div className="diff-header">
        <div className="diff-file-name">
          <FileDiffIcon size={16} />
          <strong>{file.path}</strong>
        </div>
        <div className="diff-toolbar">
          {file.additions > 0 || file.deletions > 0 ? (
            <span className="diff-summary">
              {file.additions > 0 ? <span className="additions">+{file.additions}</span> : null}
              {file.additions > 0 && file.deletions > 0 ? ' ' : null}
              {file.deletions > 0 ? <span className="deletions">−{file.deletions}</span> : null}
            </span>
          ) : null}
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

export function OriginalDiffWorkspace({files, reviewStackHref}: OriginalDiffWorkspaceProps) {
  const [activeFilePath, setActiveFilePath] = useState(files[0]?.path ?? '')
  const stats = summarizeDiffStats(files)

  const activeFile = files.find((f) => f.path === activeFilePath) ?? files[0]
  return (
    <div className="workspace-page review-workspace-width">
      <section className="stack-summary-bar">
        <div className="stack-summary-leading">
          <div>
            <div className="stack-title-line">
              <strong>PR Diff</strong>
              <Label variant="accent">Source of Truth</Label>
            </div>
            <span className="stack-meta">
              {stats.totalFiles} files changed
              {stats.totalAdditions > 0 ? ` · +${stats.totalAdditions} additions` : null}
              {stats.totalDeletions > 0 ? ` · −${stats.totalDeletions} deletions` : null}
            </span>
          </div>
        </div>
        {reviewStackHref ? (
          <div className="summary-actions">
            <Link href={reviewStackHref}>
              <Button variant="primary">Back to Review Stack</Button>
            </Link>
          </div>
        ) : null}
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
                  <FileCodeIcon size={16} />
                  <span title={file.path}>{file.path}</span>
                  {file.additions > 0 || file.deletions > 0 ? (
                    <span className="file-stats">
                      {file.additions > 0 ? <span className="additions">+{file.additions}</span> : null}
                      {file.additions > 0 && file.deletions > 0 ? ' ' : null}
                      {file.deletions > 0 ? <span className="deletions">−{file.deletions}</span> : null}
                    </span>
                  ) : null}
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
