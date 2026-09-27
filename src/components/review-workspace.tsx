'use client'

import {
  AlertIcon,
  BoldIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CommentDiscussionIcon,
  CodeReviewIcon,
  CodeIcon,
  EyeIcon,
  FileDiffIcon,
  GearIcon,
  HeadingIcon,
  ItalicIcon,
  KebabHorizontalIcon,
  LinkIcon,
  ListOrderedIcon,
  ListUnorderedIcon,
  MentionIcon,
  PaperclipIcon,
  PlusIcon,
  QuoteIcon,
  SmileyIcon,
  TasklistIcon,
  XIcon,
} from '@primer/octicons-react'
import {Button, IconButton, Label, ProgressBar, Textarea} from '@primer/react'
import Link from 'next/link'
import {Fragment, useEffect, useRef, useState, type FormEvent} from 'react'

import type {
  ChangedFile,
  PullRequestWorkspace,
  ReframedCommit,
  ReviewLevel,
} from '@/domain/review-stack'
import {getChangedLineStats} from '@/domain/review-stack'

import styles from './review-workspace.module.css'

interface ReviewWorkspaceProps {
  workspace: PullRequestWorkspace
  initialCommitId?: string
  initialReviewStates?: Record<string, HumanReviewViewState>
  submitReview?: SubmitReview
  activateStack?: (input: {idempotencyKey: string}) => Promise<{isActive: boolean; version: number}>
}

type ReviewLaneState = {
  label: string
  tone: 'complete' | 'pending' | 'attention' | 'muted'
}

type PendingLineComment = {
  id: string
  scope: 'line'
  body: string
  filePath: string
  lineKey: string
  lineLabel: string
}

type PendingFileComment = {
  id: string
  scope: 'file'
  body: string
  filePath: string
}

type PendingComment = PendingLineComment | PendingFileComment
type PendingCommentInput = Omit<PendingLineComment, 'id'> | Omit<PendingFileComment, 'id'>

type ReviewDecision = 'comment' | 'approve'
type DiffLayout = 'unified' | 'split'

type HumanReviewViewState = {
  status: 'pending' | 'in_review' | 'approved' | 'changes_requested'
  version: number
  updatedAt?: string
}

type SubmitReview = (input: {
  reframedCommitId: string
  expectedVersion: number
  idempotencyKey: string
  decision: 'approve'
}) => Promise<HumanReviewViewState>

function applyHumanReviewState(
  commit: ReframedCommit,
  reviewState: HumanReviewViewState | undefined,
): ReframedCommit {
  if (!reviewState) return commit
  return {
    ...commit,
    status: reviewState.status === 'approved' ? 'senior-approved' : 'needs-senior-review',
  }
}

const levelCopy: Record<ReviewLevel, string> = {
  high: 'High-level',
  low: 'Low-level',
  uncertain: 'Medium-level',
}

function levelDescription(level: ReviewLevel) {
  return level === 'uncertain'
    ? 'Medium-level presentation; classification is uncertain and requires Senior review.'
    : levelCopy[level]
}

function levelVariant(level: ReviewLevel): 'danger' | 'accent' | 'attention' {
  if (level === 'high') return 'danger'
  if (level === 'uncertain') return 'attention'
  return 'accent'
}

function ReviewLevelLabel({level}: {level: ReviewLevel}) {
  return (
    <Label variant={levelVariant(level)} title={levelDescription(level)}>
      {levelCopy[level]}
      {level === 'uncertain' ? (
        <span className={styles.srOnly}> — classification is uncertain and requires Senior review.</span>
      ) : null}
    </Label>
  )
}

function RiskLabel({risk}: {risk: ReframedCommit['risk']}) {
  const label = `${risk[0].toUpperCase()}${risk.slice(1)} risk`
  const variant = risk === 'high' ? 'danger' : risk === 'medium' ? 'attention' : 'success'

  return <Label variant={variant}>{label}</Label>
}

function getAgentReviewState(commit: ReframedCommit): ReviewLaneState {
  if (commit.level !== 'low') return {label: 'Not required', tone: 'muted'}
  if (commit.status === 'agent-checked') return {label: 'Checked', tone: 'complete'}
  if (commit.status === 'agent-warning') return {label: 'Needs attention', tone: 'attention'}
  return {label: 'Pending', tone: 'pending'}
}

function getSeniorReviewState(commit: ReframedCommit): ReviewLaneState {
  if (commit.status === 'senior-approved') return {label: 'Approved', tone: 'complete'}
  if (commit.status === 'agent-warning') return {label: 'Escalated', tone: 'attention'}
  if (commit.level === 'low') return {label: 'Not required', tone: 'muted'}
  return {label: 'Needs review', tone: 'pending'}
}

function ReviewLane({kind, state}: {kind: 'agent' | 'senior'; state: ReviewLaneState}) {
  const label = kind === 'agent' ? 'Agent review' : 'Senior review'
  return (
    <span
      className={`${styles.reviewLane} ${styles[`lane_${state.tone}`]}`}
      aria-label={`${label}: ${state.label}`}
      title={`${label}: ${state.label}`}
    >
      <span className={styles.reviewLaneMark} aria-hidden="true">
        {state.tone === 'complete' ? <CheckIcon size={12} /> : null}
        {state.tone === 'attention' ? <AlertIcon size={12} /> : null}
        {state.tone === 'muted' ? '–' : null}
      </span>
      {label}
    </span>
  )
}

function RecordedReviewCard({kind, state}: {kind: 'agent' | 'senior'; state: ReviewLaneState}) {
  const label = kind === 'agent' ? 'Agent review' : 'Senior review'
  const checked = state.tone === 'complete'
  const supportingCopy = state.tone === 'muted'
    ? 'Not required for this review level'
    : state.tone === 'attention'
      ? 'Recorded evidence needs attention'
      : checked
        ? 'Completion is recorded'
        : 'No completion is recorded'

  return (
    <article className={`${styles.commitFactCard} ${styles[`fact_${state.tone}`]}`}>
      <input
        aria-label={`${label}: ${state.label}`}
        checked={checked}
        className={styles.recordedCheckbox}
        disabled
        readOnly
        type="checkbox"
      />
      <div>
        <span className={styles.commitFactLabel}>{label}</span>
        <strong>{state.label}</strong>
        <small>{supportingCopy}</small>
      </div>
    </article>
  )
}

function CommitFacts({commit}: {commit: ReframedCommit}) {
  const isApproved = commit.status === 'senior-approved'

  return (
    <section className={styles.commitFactsGrid} aria-label="Recorded Rephrased Commit status">
      <RecordedReviewCard kind="agent" state={getAgentReviewState(commit)} />
      <RecordedReviewCard kind="senior" state={getSeniorReviewState(commit)} />
      <article className={`${styles.commitFactCard} ${isApproved ? styles.fact_complete : styles.fact_pending}`}>
        <span className={styles.factIcon} aria-hidden="true">
          {isApproved ? <CheckIcon size={16} /> : <CodeReviewIcon size={16} />}
        </span>
        <div>
          <span className={styles.commitFactLabel}>Approval</span>
          <strong>{isApproved ? 'Approved' : 'Not approved'}</strong>
          <small>
            {isApproved
              ? 'Senior approval is recorded'
              : commit.level === 'low'
                ? 'Agent checks do not grant approval'
                : 'No Senior approval is recorded'}
          </small>
        </div>
      </article>
    </section>
  )
}

function StackSummary({
  workspace,
  activateStack,
}: {
  workspace: PullRequestWorkspace
  activateStack?: ReviewWorkspaceProps['activateStack']
}) {
  const commits = workspace.activeStack.commits
  const reviewedCount = commits.filter(
    (commit) => commit.status === 'senior-approved' || commit.status === 'agent-checked',
  ).length
  const reviewProgress = commits.length === 0 ? 100 : (reviewedCount / commits.length) * 100
  const [activationState, setActivationState] = useState<'idle' | 'activating'>('idle')
  const [activationError, setActivationError] = useState('')

  async function activate() {
    if (!activateStack) return
    setActivationError('')
    setActivationState('activating')
    try {
      await activateStack({idempotencyKey: crypto.randomUUID()})
    } catch (error) {
      setActivationError(error instanceof Error ? error.message : 'The Review Stack could not be activated.')
      setActivationState('idle')
    }
  }

  return (
    <section className={styles.stackSummary} aria-labelledby="review-stack-heading">
      <div className={styles.stackIdentity}>
        <div className={styles.stackTitleLine}>
          <h1 id="review-stack-heading">{workspace.activeStack.title}</h1>
        </div>
      </div>
      <div
        className={styles.stackReviewStatus}
        aria-label={`${reviewedCount} of ${commits.length} Rephrased Commits reviewed`}
      >
        <span>
          <strong>{commits.length} Rephrased Commits</strong>
          <span>{reviewedCount}/{commits.length} reviewed</span>
        </span>
        <ProgressBar progress={reviewProgress} />
        {workspace.activeStack.lifecycle !== 'active' && activateStack ? (
          <Button disabled={activationState === 'activating'} onClick={activate} variant="primary">
            {activationState === 'activating' ? 'Activating…' : 'Activate Review Stack'}
          </Button>
        ) : null}
        {activationError ? <span role="alert">{activationError}</span> : null}
      </div>
    </section>
  )
}

function CommitSelector({commits, selectedCommit}: {commits: ReframedCommit[]; selectedCommit: ReframedCommit}) {
  const menuRef = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && !menuRef.current?.contains(target)) {
        menuRef.current?.removeAttribute('open')
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menuRef.current?.open) {
        menuRef.current.removeAttribute('open')
        menuRef.current.querySelector('summary')?.focus()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  return (
    <section className={styles.commitSelectorBar} aria-label="Rephrased Commit selector">
      <span className={styles.selectorLabel}>Rephrased Commit</span>
      <details className={styles.commitSelector} ref={menuRef}>
        <summary aria-label={`Select Rephrased Commit. Selected ${selectedCommit.title}`}>
          <span className={styles.selectorSequence}>{selectedCommit.sequence}</span>
          <strong>{selectedCommit.title}</strong>
          <ReviewLevelLabel level={selectedCommit.level} />
          <ChevronDownIcon size={14} />
        </summary>
        <div className={styles.commitMenu}>
          {commits.map((commit) => {
            const isSelected = commit.id === selectedCommit.id
            return (
              <Link
                className={`${styles.commitMenuItem} ${isSelected ? styles.selectedCommit : ''}`}
                href={`?commit=${encodeURIComponent(commit.id)}#rephrased-commit`}
                aria-current={isSelected ? 'page' : undefined}
                key={commit.id}
                onClick={() => menuRef.current?.removeAttribute('open')}
              >
                <span className={styles.menuSequence} aria-hidden="true">{commit.sequence}</span>
                <span className={styles.menuCommitContent}>
                  <span className={styles.menuCommitTitle}>
                    <strong>{commit.title}</strong>
                    <ReviewLevelLabel level={commit.level} />
                  </span>
                  <span className={styles.menuReviewStates}>
                    <ReviewLane kind="agent" state={getAgentReviewState(commit)} />
                    <ReviewLane kind="senior" state={getSeniorReviewState(commit)} />
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      </details>
    </section>
  )
}

type MarkdownInsertion = {
  label: string
  prefix: string
  suffix?: string
  placeholder?: string
  icon: typeof BoldIcon
}

const markdownInsertions: MarkdownInsertion[] = [
  {label: 'Heading', prefix: '### ', icon: HeadingIcon},
  {label: 'Bold', prefix: '**', suffix: '**', placeholder: 'bold text', icon: BoldIcon},
  {label: 'Italic', prefix: '_', suffix: '_', placeholder: 'italic text', icon: ItalicIcon},
  {label: 'Quote', prefix: '> ', icon: QuoteIcon},
  {label: 'Code', prefix: '`', suffix: '`', placeholder: 'code', icon: CodeIcon},
  {label: 'Link', prefix: '[', suffix: '](url)', placeholder: 'link text', icon: LinkIcon},
  {label: 'Bulleted list', prefix: '- ', icon: ListUnorderedIcon},
  {label: 'Numbered list', prefix: '1. ', icon: ListOrderedIcon},
  {label: 'Task list', prefix: '- [ ] ', icon: TasklistIcon},
  {label: 'Mention', prefix: '@', placeholder: 'username', icon: MentionIcon},
]

function ReviewCommentComposer({
  ariaLabel,
  heading,
  onAdd,
  onCancel,
}: {
  ariaLabel: string
  heading: string
  onAdd: (body: string) => void
  onCancel: () => void
}) {
  const [body, setBody] = useState('')
  const [mode, setMode] = useState<'write' | 'preview'>('write')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function insertMarkdown({prefix, suffix = '', placeholder = ''}: MarkdownInsertion) {
    const textarea = textareaRef.current
    if (!textarea) return

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selection = body.slice(start, end) || placeholder
    const next = `${body.slice(0, start)}${prefix}${selection}${suffix}${body.slice(end)}`
    const selectionStart = start + prefix.length
    const selectionEnd = selectionStart + selection.length
    setBody(next)
    requestAnimationFrame(() => {
      textarea.focus()
      textarea.setSelectionRange(selectionStart, selectionEnd)
    })
  }

  function submit() {
    const value = body.trim()
    if (!value) return
    onAdd(value)
    setBody('')
    setMode('write')
  }

  return (
    <div className={styles.inlineCommentCard}>
      <div className={styles.inlineCommentHeading}>
        <span className={styles.commentAvatar} aria-hidden="true">J</span>
        <strong>{heading}</strong>
      </div>
      <div className={styles.commentComposer}>
        <div className={styles.composerToolbar}>
          <div className={styles.composerTabs} role="tablist" aria-label={`${ariaLabel} editor mode`}>
            <button type="button" role="tab" aria-selected={mode === 'write'} onClick={() => setMode('write')}>Write</button>
            <button type="button" role="tab" aria-selected={mode === 'preview'} onClick={() => setMode('preview')}>Preview</button>
          </div>
          <div className={styles.markdownToolbar} aria-label="Markdown formatting">
            {markdownInsertions.map((insertion) => {
              const Icon = insertion.icon
              return (
                <button
                  aria-label={insertion.label}
                  disabled={mode !== 'write'}
                  key={insertion.label}
                  onClick={() => insertMarkdown(insertion)}
                  title={insertion.label}
                  type="button"
                >
                  <Icon size={16} />
                </button>
              )
            })}
          </div>
        </div>
        {mode === 'write' ? (
          <Textarea
            aria-label={ariaLabel}
            autoFocus
            block
            className={styles.commentTextarea}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Leave a comment"
            ref={textareaRef}
            resize="vertical"
            rows={6}
            value={body}
          />
        ) : (
          <div className={styles.commentPreview}>{body.trim() || 'Nothing to preview.'}</div>
        )}
      </div>
      <div className={styles.inlineComposerFooter}>
        <span><PaperclipIcon size={16} /> Paste, drop, or click to add files</span>
        <div className={styles.inlineComposerActions}>
          <Button size="small" onClick={onCancel}>Cancel</Button>
          <Button size="small" disabled={!body.trim()} onClick={submit}>Comment</Button>
          <Button size="small" variant="primary" disabled={!body.trim()} onClick={submit}>Start a review</Button>
        </div>
      </div>
    </div>
  )
}

function PendingCommentCard({
  comment,
  onRemove,
}: {
  comment: PendingComment
  onRemove: () => void
}) {
  const [isOpen, setIsOpen] = useState(true)
  const [reply, setReply] = useState('')
  const [replies, setReplies] = useState<string[]>([])
  const anchorLabel = comment.scope === 'line' ? `line ${comment.lineLabel}` : `file ${comment.filePath}`

  function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = reply.trim()
    if (!value) return
    setReplies((current) => [...current, value])
    setReply('')
  }

  return (
    <article className={styles.pendingComment}>
      <button
        aria-expanded={isOpen}
        className={styles.pendingThreadToggle}
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        {isOpen ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
        <span>Comment on <strong>{anchorLabel}</strong></span>
      </button>
      {isOpen ? (
        <div className={styles.pendingThreadBody}>
          <div className={styles.pendingCommentHeader}>
            <div className={styles.pendingCommentIdentity}>
              <span className={styles.commentAvatar} aria-hidden="true">J</span>
              <strong>You</strong>
              <span>just now</span>
            </div>
            <div className={styles.pendingCommentActions}>
              <Label variant="attention">Pending</Label>
              <details>
                <summary aria-label={`Actions for pending comment on ${anchorLabel}`}>
                  <KebabHorizontalIcon size={16} />
                </summary>
                <div className={styles.pendingCommentMenu}>
                  <button type="button" onClick={onRemove}>Withdraw pending comment</button>
                </div>
              </details>
            </div>
          </div>
          <p>{comment.body}</p>
          {replies.map((item, index) => <p className={styles.pendingReply} key={`${index}-${item}`}>{item}</p>)}
          <button className={styles.reactionButton} aria-label="Add reaction" type="button"><SmileyIcon size={16} /></button>
          <form className={styles.replyComposer} onSubmit={submitReply}>
            <input
              aria-label={`Reply to comment on ${anchorLabel}`}
              onChange={(event) => setReply(event.target.value)}
              placeholder="Write a reply"
              value={reply}
            />
            {reply.trim() ? <Button size="small" type="submit">Reply</Button> : null}
          </form>
        </div>
      ) : null}
    </article>
  )
}

const syntaxKeywords = new Set([
  'add_executable', 'add_library', 'async', 'await', 'break', 'case', 'catch', 'class',
  'const', 'constexpr', 'continue', 'default', 'do', 'else', 'enum', 'export', 'extends',
  'false', 'finally', 'for', 'foreach', 'from', 'function', 'if', 'implements', 'import',
  'in', 'include', 'instanceof', 'interface', 'let', 'namespace', 'new', 'null', 'private',
  'protected', 'public', 'readonly', 'return', 'set', 'static', 'string', 'struct', 'switch',
  'template', 'this', 'throw', 'true', 'try', 'type', 'typename', 'using', 'var', 'virtual',
  'void', 'while', 'yield',
])

const syntaxKeywordExpression = [...syntaxKeywords].join('|')

function usesHashComments(path: string) {
  return /(?:^|\/)(?:CMakeLists\.txt|Dockerfile)$/i.test(path) || /\.(?:cmake|py|sh|ya?ml|toml|ini)$/i.test(path)
}

function syntaxTokens(content: string, path: string) {
  const hashToken = usesHashComments(path) ? '#.*$' : '#[A-Za-z_]\\w*'
  const expression = new RegExp(
    `("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\\\`(?:\\\\.|[^\\\`\\\\])*\\\`|//.*$|/\\*.*?\\*/|\\$\\{[^}]+\\}|\\$[A-Za-z_]\\w*|${hashToken}|\\b(?:${syntaxKeywordExpression})\\b|\\b(?:0x[0-9A-Fa-f]+|\\d+(?:\\.\\d+)?)\\b|\\b[A-Za-z_]\\w*(?=\\s*\\())`,
    'g',
  )
  const tokens: Array<{text: string; kind?: 'comment' | 'function' | 'keyword' | 'number' | 'string' | 'variable'}> = []
  let cursor = 0
  for (const match of content.matchAll(expression)) {
    const index = match.index ?? 0
    if (index > cursor) tokens.push({text: content.slice(cursor, index)})
    const text = match[0]
    const kind = text.startsWith('//') || text.startsWith('/*') || (usesHashComments(path) && text.startsWith('#'))
      ? 'comment'
      : text.startsWith('"') || text.startsWith("'") || text.startsWith('`')
        ? 'string'
        : text.startsWith('$')
          ? 'variable'
          : text.startsWith('#') || syntaxKeywords.has(text)
            ? 'keyword'
            : /^(?:0x[0-9A-Fa-f]+|\d)/.test(text)
              ? 'number'
              : 'function'
    tokens.push({text, kind})
    cursor = index + text.length
  }
  if (cursor < content.length) tokens.push({text: content.slice(cursor)})
  return tokens
}

function HighlightedCode({content, path}: {content: string; path: string}) {
  const visibleContent = content || ' '
  return (
    <code role="cell">
      {syntaxTokens(visibleContent, path).map((token, index) => token.kind ? (
        <span className={styles[`syntax_${token.kind}`]} key={`${index}-${token.text}`}>{token.text}</span>
      ) : token.text)}
    </code>
  )
}

function DiffLayoutSettings({
  layout,
  onChange,
}: {
  layout: DiffLayout
  onChange: (layout: DiffLayout) => void
}) {
  const menuRef = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        menuRef.current?.removeAttribute('open')
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menuRef.current?.open) {
        menuRef.current.removeAttribute('open')
        menuRef.current.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  return (
    <details className={styles.diffSettings} ref={menuRef}>
      <summary aria-label="Diff settings" title="Diff settings"><GearIcon size={16} /></summary>
      <div className={styles.diffSettingsMenu} role="group" aria-label="Diff layout">
        <strong>Diff view</strong>
        {(['unified', 'split'] as const).map((choice) => (
          <button
            aria-pressed={layout === choice}
            key={choice}
            onClick={() => {
              onChange(choice)
              menuRef.current?.removeAttribute('open')
            }}
            type="button"
          >
            <span className={styles.diffSettingsCheck} aria-hidden="true">
              {layout === choice ? <CheckIcon size={14} /> : null}
            </span>
            <span>
              <b>{choice === 'unified' ? 'Unified' : 'Split'}</b>
              <small>{choice === 'unified' ? 'Changes in one column' : 'Base and change side by side'}</small>
            </span>
          </button>
        ))}
      </div>
    </details>
  )
}

function FileDiffReview({
  comments,
  file,
  isViewed,
  layout,
  onAddComment,
  onRemoveComment,
  onViewedChange,
}: {
  comments: PendingComment[]
  file: ChangedFile
  isViewed: boolean
  layout: DiffLayout
  onAddComment: (comment: PendingCommentInput) => void
  onRemoveComment: (commentId: string) => void
  onViewedChange: (viewed: boolean) => void
}) {
  const [activeLine, setActiveLine] = useState<number | null>(null)
  const [fileComposerOpen, setFileComposerOpen] = useState(false)
  const activeComposerRef = useRef<HTMLDivElement>(null)
  const fileComments = comments.filter((comment) => comment.scope === 'file')

  useEffect(() => {
    if (activeLine === null && !fileComposerOpen) return

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node) || activeComposerRef.current?.contains(target)) return
      if (target instanceof Element) {
        const trigger = target.closest<HTMLButtonElement>('button[data-line-comment-index]')
        if (
          trigger?.dataset.lineCommentFile === file.path &&
          Number(trigger.dataset.lineCommentIndex) === activeLine
        ) {
          return
        }
        if (target.closest<HTMLButtonElement>('button[data-file-comment-trigger]')) return
      }
      setActiveLine(null)
      setFileComposerOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveLine(null)
        setFileComposerOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [activeLine, file.path, fileComposerOpen])

  function lineIdentity(line: ChangedFile['lines'][number], index: number) {
    return {
      label: `${line.newLine !== null ? 'R' : 'L'}${line.newLine ?? line.oldLine ?? index + 1}`,
      key: `${index}:${line.oldLine ?? ''}:${line.newLine ?? ''}:${line.kind}`,
      side: line.newLine !== null ? 'right' as const : 'left' as const,
    }
  }

  function lineCommentTrigger(lineLabel: string, index: number) {
    return (
      <button
        type="button"
        className={styles.addLineComment}
        aria-label={`Add comment on line ${lineLabel}`}
        aria-expanded={activeLine === index}
        data-line-comment-file={file.path}
        data-line-comment-index={index}
        onClick={() => {
          setFileComposerOpen(false)
          setActiveLine((current) => current === index ? null : index)
        }}
      >
        <PlusIcon size={14} />
      </button>
    )
  }

  function lineFeedback(line: ChangedFile['lines'][number], index: number, split = false) {
    const identity = lineIdentity(line, index)
    const lineComments = comments.filter(
      (comment): comment is PendingLineComment => comment.scope === 'line' && comment.lineKey === identity.key,
    )
    if (lineComments.length === 0 && activeLine !== index) return null

    const content = (
      <>
        {lineComments.length > 0 ? (
          <div className={`${split ? styles.splitCommentThreads : styles.inlineCommentThreads} ${styles[`thread_${line.kind}`]}`}>
            {lineComments.map((comment) => (
              <PendingCommentCard
                comment={comment}
                key={comment.id}
                onRemove={() => onRemoveComment(comment.id)}
              />
            ))}
          </div>
        ) : null}
        {activeLine === index ? (
          <div
            className={`${split ? styles.splitInlineComposer : styles.inlineComposer} ${styles[`thread_${line.kind}`]}`}
            ref={activeComposerRef}
          >
            <ReviewCommentComposer
              ariaLabel={`Comment on ${file.path} line ${identity.label}`}
              heading={`Add a comment on line ${identity.label}`}
              onAdd={(body) => {
                onAddComment({scope: 'line', body, filePath: file.path, lineKey: identity.key, lineLabel: identity.label})
                setActiveLine(null)
              }}
              onCancel={() => setActiveLine(null)}
            />
          </div>
        ) : null}
      </>
    )

    if (!split) return content
    return (
      <div className={styles.splitFeedbackRow}>
        <div className={`${styles.splitFeedbackPane} ${styles[`splitFeedback_${identity.side}`]}`}>
          {content}
        </div>
      </div>
    )
  }

  return (
    <div className={styles.fileReviewColumn}>
      <section className={styles.diffCard} aria-label={`Diff for ${file.path}`}>
        <header className={styles.diffHeader}>
          <div className={styles.diffFileName}>
            <FileDiffIcon size={16} />
            <strong>{file.path}</strong>
          </div>
          <div className={styles.diffToolbar}>
            <span><b className={styles.additions}>+{file.additions}</b> <b className={styles.deletions}>−{file.deletions}</b></span>
            <label className={styles.viewedControl}>
              <input type="checkbox" checked={isViewed} onChange={(event) => onViewedChange(event.target.checked)} />
              Viewed
            </label>
            <IconButton
              aria-label={`Comment on file ${file.path}`}
              aria-expanded={fileComposerOpen}
              data-file-comment-trigger="true"
              icon={CommentDiscussionIcon}
              size="small"
              variant="invisible"
              onClick={() => {
                setActiveLine(null)
                setFileComposerOpen((current) => !current)
              }}
            />
            <IconButton aria-label={`Options for ${file.path}`} icon={KebabHorizontalIcon} size="small" variant="invisible" />
          </div>
        </header>

        {fileComments.length > 0 ? (
          <div className={styles.fileCommentThreads}>
            {fileComments.map((comment) => (
              <PendingCommentCard
                comment={comment}
                key={comment.id}
                onRemove={() => onRemoveComment(comment.id)}
              />
            ))}
          </div>
        ) : null}
        {fileComposerOpen ? (
          <div className={styles.fileCommentComposer} ref={activeComposerRef}>
            <ReviewCommentComposer
              ariaLabel={`Comment on file ${file.path}`}
              heading="Add a comment on this file"
              onAdd={(body) => {
                onAddComment({scope: 'file', body, filePath: file.path})
                setFileComposerOpen(false)
              }}
              onCancel={() => setFileComposerOpen(false)}
            />
          </div>
        ) : null}

        {file.lines.length === 0 ? (
          <div className={styles.unavailableHunk}>
            Diff hunk is not included in this local fixture. File totals come from the imported snapshot.
          </div>
        ) : layout === 'unified' ? (
          <div className={styles.codeTable} role="table" aria-label={`Code changes in ${file.path}`}>
            <div className={styles.hunkHeader}>@@ review unit change @@</div>
            {file.lines.map((line, index) => {
              const identity = lineIdentity(line, index)
              return (
                <Fragment key={`${index}-${line.content}`}>
                  <div className={`${styles.codeLine} ${styles[`line_${line.kind}`]}`} role="row">
                    <span className={styles.lineNumber} role="cell">{line.oldLine ?? ''}</span>
                    <span className={styles.lineNumber} role="cell">{line.newLine ?? ''}</span>
                    {lineCommentTrigger(identity.label, index)}
                    <span className={styles.lineSign} aria-hidden="true">
                      {line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '−' : ' '}
                    </span>
                    <HighlightedCode content={line.content} path={file.path} />
                  </div>
                  {lineFeedback(line, index)}
                </Fragment>
              )
            })}
          </div>
        ) : (
          <div className={styles.splitCodeTable} role="table" aria-label={`Split code changes in ${file.path}`}>
            <div className={styles.splitHunkHeader}>
              <span>Base</span>
              <span>Rephrased Commit</span>
            </div>
            {file.lines.map((line, index) => {
              const identity = lineIdentity(line, index)
              const oldVisible = line.kind !== 'addition'
              const newVisible = line.kind !== 'deletion'
              return (
                <Fragment key={`split-${index}-${line.content}`}>
                  <div className={styles.splitCodeLine} role="row">
                    <div className={`${styles.splitPane} ${line.kind === 'deletion' ? styles.splitPaneDeletion : ''} ${!oldVisible ? styles.splitPaneEmpty : ''}`}>
                      <span className={styles.splitLineNumber} role="cell">{line.oldLine ?? ''}</span>
                      {identity.side === 'left' ? lineCommentTrigger(identity.label, index) : <span className={styles.splitCommentSpacer} />}
                      <span className={styles.lineSign}>{line.kind === 'deletion' ? '−' : ' '}</span>
                      <HighlightedCode content={oldVisible ? line.content : ' '} path={file.path} />
                    </div>
                    <div className={`${styles.splitPane} ${line.kind === 'addition' ? styles.splitPaneAddition : ''} ${!newVisible ? styles.splitPaneEmpty : ''}`}>
                      <span className={styles.splitLineNumber} role="cell">{line.newLine ?? ''}</span>
                      {identity.side === 'right' ? lineCommentTrigger(identity.label, index) : <span className={styles.splitCommentSpacer} />}
                      <span className={styles.lineSign}>{line.kind === 'addition' ? '+' : ' '}</span>
                      <HighlightedCode content={newVisible ? line.content : ' '} path={file.path} />
                    </div>
                  </div>
                  {lineFeedback(line, index, true)}
                </Fragment>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

function CommitReviewDialog({
  activateStack,
  commit,
  comment,
  decision,
  pendingCommentCount,
  reviewState,
  stackIsActive,
  submitReview,
  onClose,
  onCommentChange,
  onDecisionChange,
  onReviewStateChange,
}: {
  activateStack?: ReviewWorkspaceProps['activateStack']
  commit: ReframedCommit
  comment: string
  decision: ReviewDecision
  pendingCommentCount: number
  reviewState: HumanReviewViewState
  stackIsActive: boolean
  submitReview?: SubmitReview
  onClose: () => void
  onCommentChange: (value: string) => void
  onDecisionChange: (value: ReviewDecision) => void
  onReviewStateChange: (state: HumanReviewViewState) => void
}) {
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isActivating, setIsActivating] = useState(false)
  const canSeniorApprove = Boolean(submitReview) && stackIsActive && commit.level !== 'low' && reviewState.status !== 'approved'

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting && !isActivating) onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isActivating, isSubmitting, onClose])

  async function activateCurrentStack() {
    if (!activateStack) return
    setError('')
    setIsActivating(true)
    try {
      await activateStack({idempotencyKey: crypto.randomUUID()})
    } catch (activationError) {
      setError(activationError instanceof Error ? activationError.message : 'The Review Stack could not be activated.')
    } finally {
      setIsActivating(false)
    }
  }

  async function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (decision === 'comment') {
      setError('Comment persistence is not connected yet. Your inline, file, and overall comments remain pending in this browser session.')
      return
    }
    if (!submitReview) {
      setError('Authenticated approval submission is unavailable for this Review Stack.')
      return
    }
    setIsSubmitting(true)
    try {
      const state = await submitReview({
        reframedCommitId: commit.id,
        expectedVersion: reviewState.version,
        idempotencyKey: crypto.randomUUID(),
        decision: 'approve',
      })
      onReviewStateChange(state)
      onClose()
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : 'The approval could not be recorded.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className={styles.reviewDialogBackdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting && !isActivating) onClose()
      }}
    >
      <section
        aria-labelledby="commit-review-heading"
        aria-modal="true"
        className={styles.commitReviewDialog}
        id="commit-review"
        role="dialog"
      >
        <header className={styles.reviewDialogHeader}>
          <div className={styles.commentSectionHeading}>
            <CodeReviewIcon size={20} />
            <div>
              <h2 id="commit-review-heading">Submit review for this Rephrased Commit</h2>
              <span>{pendingCommentCount} pending {pendingCommentCount === 1 ? 'comment' : 'comments'}</span>
            </div>
          </div>
          <IconButton aria-label="Close review dialog" disabled={isSubmitting || isActivating} icon={XIcon} onClick={onClose} variant="invisible" />
        </header>
        <form onSubmit={submitDecision}>
        <div className={styles.commitCommentBox}>
          <div className={styles.composerTabs}><strong>Write</strong><span>Markdown text is supported</span></div>
          <Textarea
            aria-label="Overall comment for this Rephrased Commit"
            autoFocus
            block
            className={styles.commitTextarea}
            onChange={(event) => onCommentChange(event.target.value)}
            placeholder="Leave an overall comment about this Rephrased Commit"
            resize="vertical"
            rows={7}
            value={comment}
          />
        </div>
        <fieldset className={styles.reviewChoices}>
          <legend>Review decision</legend>
          <label>
            <input type="radio" name="review-decision" checked={decision === 'comment'} onChange={() => onDecisionChange('comment')} />
            <span><strong>Comment</strong><small>Submit feedback without approving this Rephrased Commit.</small></span>
          </label>
          <label className={!canSeniorApprove ? styles.disabledChoice : undefined}>
            <input
              type="radio"
              name="review-decision"
              checked={decision === 'approve'}
              disabled={!canSeniorApprove}
              onChange={() => onDecisionChange('approve')}
            />
            <span>
              <strong>Approve commit</strong>
              <small>{canSeniorApprove
                ? 'Record an authorized Senior approval for this exact Review Round and Stack.'
                : !submitReview
                  ? 'Authenticated approval submission is unavailable for this Review Stack.'
                : !stackIsActive
                  ? 'Activate this verified Review Stack before recording approval.'
                : reviewState.status === 'approved'
                  ? 'This Rephrased Commit is already approved.'
                  : 'Low-level commits are completed by Agent review, not Senior approval.'}</small>
            </span>
          </label>
        </fieldset>
        <div className={styles.submitReviewRow}>
          <span>Approval is recorded in Review Stack only; it does not mutate the GitHub pull request.</span>
          {!stackIsActive && activateStack ? (
            <Button disabled={isActivating} onClick={activateCurrentStack} type="button" variant="primary">
              {isActivating ? 'Activating…' : 'Activate Review Stack'}
            </Button>
          ) : (
            <Button disabled={isSubmitting || (decision === 'approve' && !canSeniorApprove)} type="submit" variant="primary">
              {isSubmitting ? 'Submitting…' : decision === 'approve' ? 'Approve commit' : 'Submit comment'}
            </Button>
          )}
        </div>
        {error ? <p className={styles.submissionNotice} role="alert">{error}</p> : null}
      </form>
      </section>
    </div>
  )
}

function CommitReview({
  activateStack,
  commit,
  reviewState,
  stackIsActive,
  submitReview,
  onReviewStateChange,
}: {
  activateStack?: ReviewWorkspaceProps['activateStack']
  commit: ReframedCommit
  reviewState: HumanReviewViewState
  stackIsActive: boolean
  submitReview?: SubmitReview
  onReviewStateChange: (state: HumanReviewViewState) => void
}) {
  const [viewedFiles, setViewedFiles] = useState<Set<string>>(() => new Set())
  const [pendingComments, setPendingComments] = useState<PendingComment[]>([])
  const [commitComment, setCommitComment] = useState('')
  const [decision, setDecision] = useState<ReviewDecision>('comment')
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false)
  const [layout, setLayout] = useState<DiffLayout>('unified')
  const changedLines = getChangedLineStats(commit)
  const pendingCommentSequence = useRef(0)

  function addPendingComment(comment: PendingCommentInput) {
    pendingCommentSequence.current += 1
    setPendingComments((current) => [
      ...current,
      {...comment, id: `pending-${pendingCommentSequence.current}`},
    ])
  }

  function removePendingComment(commentId: string) {
    setPendingComments((current) => current.filter((comment) => comment.id !== commentId))
  }

  return (
    <>
      <header className={styles.commitReviewHeader} id="rephrased-commit" tabIndex={-1}>
        <div className={styles.commitReviewTitleRow}>
          <div>
            <span className={styles.commitEyebrow}>Rephrased Commit {commit.sequence}</span>
            <h1>{commit.title}</h1>
            <p>{commit.purpose}</p>
          </div>
        </div>
        <div className={styles.filesToolbar}>
          <div className={styles.filesToolbarSummary}>
            <FileDiffIcon size={16} />
            <strong>{commit.files.length} changed {commit.files.length === 1 ? 'file' : 'files'}</strong>
            <span
              className={styles.changedLineTotals}
              aria-label={`${changedLines.total} changed lines`}
              title={`${changedLines.total} changed lines across ${commit.files.length} ${commit.files.length === 1 ? 'file' : 'files'}`}
            >
              <span className={styles.additions}>+{changedLines.additions}</span>
              <span className={styles.deletions}>−{changedLines.deletions}</span>
            </span>
            <span className={styles.toolbarDivider} aria-hidden="true" />
            <div className={styles.commitTitleMeta}>
              <RiskLabel risk={commit.risk} />
              <ReviewLevelLabel level={commit.level} />
            </div>
          </div>
          <div className={styles.filesToolbarActions}>
            <span><EyeIcon size={16} /> {viewedFiles.size}/{commit.files.length} viewed</span>
            <Button
              variant="primary"
              onClick={() => setReviewDialogOpen(true)}
            >
              Submit review{pendingComments.length > 0 ? ` (${pendingComments.length})` : ''}
            </Button>
            <DiffLayoutSettings layout={layout} onChange={setLayout} />
          </div>
        </div>
        <CommitFacts commit={commit} />
      </header>

      <details className={styles.reviewContext}>
        <summary>Review context and focused questions</summary>
        <div className={styles.contextGrid}>
          <section><h2>Why it is ordered here</h2><p>{commit.orderingReason}</p></section>
          <section><h2>Classification</h2><p>{commit.classificationReason}</p><span>Agent confidence {Math.round(commit.confidence * 100)}%</span></section>
          <section><h2>Dependencies</h2><p>{commit.dependencies.length > 0 ? commit.dependencies.map((dependency) => dependency.replace('commit-', '')).join(', ') : 'None'}</p></section>
          <section><h2>Review questions</h2><ol>{commit.reviewQuestions.map((question) => <li key={question}>{question}</li>)}</ol></section>
        </div>
      </details>

      <div className={styles.fileDiffStream}>
        {commit.files.map((file) => (
          <FileDiffReview
            comments={pendingComments.filter((comment) => comment.filePath === file.path)}
            file={file}
            isViewed={viewedFiles.has(file.path)}
            key={file.path}
            layout={layout}
            onAddComment={addPendingComment}
            onRemoveComment={removePendingComment}
            onViewedChange={(viewed) => setViewedFiles((current) => {
              const next = new Set(current)
              if (viewed) next.add(file.path)
              else next.delete(file.path)
              return next
            })}
          />
        ))}
      </div>

      {reviewDialogOpen ? (
        <CommitReviewDialog
          activateStack={activateStack}
          commit={commit}
          comment={commitComment}
          decision={decision}
          pendingCommentCount={pendingComments.length}
          reviewState={reviewState}
          stackIsActive={stackIsActive}
          submitReview={submitReview}
          onClose={() => setReviewDialogOpen(false)}
          onCommentChange={setCommitComment}
          onDecisionChange={setDecision}
          onReviewStateChange={onReviewStateChange}
        />
      ) : null}
    </>
  )
}

export function ReviewWorkspace({
  workspace,
  initialCommitId,
  initialReviewStates = {},
  submitReview,
  activateStack,
}: ReviewWorkspaceProps) {
  const [reviewStates, setReviewStates] = useState<Record<string, HumanReviewViewState>>(initialReviewStates)
  const [stackIsActive, setStackIsActive] = useState(workspace.activeStack.lifecycle === 'active')
  const commits = workspace.activeStack.commits.map((commit) => applyHumanReviewState(commit, reviewStates[commit.id]))
  const selectedCommit = commits.find((commit) => commit.id === initialCommitId) ?? commits[0]
  const selectedCommitId = selectedCommit?.id
  const effectiveWorkspace = {
    ...workspace,
    activeStack: {...workspace.activeStack, commits, lifecycle: stackIsActive ? 'active' as const : 'draft' as const},
  }
  const activateCurrentStack = activateStack ? async (input: {idempotencyKey: string}) => {
    const result = await activateStack(input)
    if (result.isActive) setStackIsActive(true)
    return result
  } : undefined

  useEffect(() => {
    if (!selectedCommitId || window.location.hash !== '#rephrased-commit') return
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('rephrased-commit')?.scrollIntoView({block: 'start'})
    })
    return () => window.cancelAnimationFrame(frame)
  }, [selectedCommitId])

  return (
    <main className={`review-workspace-width ${styles.page}`}>
      <StackSummary
        workspace={effectiveWorkspace}
        activateStack={activateCurrentStack}
      />
      {selectedCommit ? (
        <section className={styles.commitReviewPane} aria-label={`Review ${selectedCommit.title}`}>
          <CommitSelector commits={commits} selectedCommit={selectedCommit} />
          <CommitReview
            activateStack={activateCurrentStack}
            commit={selectedCommit}
            key={selectedCommit.id}
            reviewState={reviewStates[selectedCommit.id] ?? {
              status: selectedCommit.status === 'senior-approved' ? 'approved' : 'pending',
              version: 0,
            }}
            stackIsActive={stackIsActive}
            submitReview={submitReview}
            onReviewStateChange={(state) => setReviewStates((current) => ({
              ...current,
              [selectedCommit.id]: state,
            }))}
          />
        </section>
      ) : null}
    </main>
  )
}
