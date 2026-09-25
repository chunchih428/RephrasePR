'use client'

import {
  BellIcon,
  InboxIcon,
  SearchIcon,
} from '@primer/octicons-react'
import {Avatar, Button, IconButton, TextInput} from '@primer/react'
import Link from 'next/link'
import {usePathname, useRouter} from 'next/navigation'
import {useState, type ReactNode} from 'react'

import {StackIcon} from '@/components/github/ui'
import {createSvgAvatar} from '@/fixtures/github/avatar'

function parsePullRequestPath(pathname: string) {
  const match = /^\/([^/]+)\/([^/]+)\/pulls\/(\d+)(?:\/|$)/.exec(pathname)
  if (!match) return null
  return {owner: match[1], repository: match[2], number: match[3]}
}

export function AppShell({children}: {children: ReactNode}) {
  const pathname = usePathname()
  const router = useRouter()
  const [jumpText, setJumpText] = useState('')
  const pullRequest = parsePullRequestPath(pathname)

  const handleJump = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const query = jumpText.trim().toLowerCase()
      if (!query || query === 'repo' || query === 'repositories') {
        router.push('/repositories')
      } else if (query.includes('qnn') || query.includes('onnx') || query.includes('42')) {
        router.push('/onnxruntime/onnxruntime-qnn/pulls/42/rounds/d79f2c1/stack/stack-qnn-r4')
      } else if (query.includes('184') || query.includes('checkout') || query.includes('octo')) {
        router.push('/octo-labs/checkout-platform/pulls/184/rounds/c31d4a7/stack/stack-r4')
      } else {
        router.push('/repositories')
      }
    }
  }

  return (
    <div className="app-frame">
      <header className="global-header">
        <div className="header-leading">
          <Link href="/" className="brand-link" aria-label="Review Stack home">
            <span className="brand-mark" aria-hidden="true">
              <StackIcon size={20} />
            </span>
            <span className="brand-name">Review Stack</span>
          </Link>
          <Link
            href="/repositories"
            style={{
              fontSize: '13px',
              fontWeight: 500,
              color: 'var(--fgColor-muted, #59636e)',
              textDecoration: 'none',
              marginLeft: '16px',
            }}
          >
            Repositories
          </Link>
          {pullRequest ? (
            <nav className="header-breadcrumb" aria-label="Repository breadcrumb">
              <span>/</span>
              <Link href="/repositories">{pullRequest.owner}</Link>
              <span>/</span>
              <Link href={`/${pullRequest.owner}/${pullRequest.repository}/pulls`}>
                {pullRequest.repository}
              </Link>
              <span>/</span>
              <Link href={`/${pullRequest.owner}/${pullRequest.repository}/pulls/${pullRequest.number}/overview`}>
                #{pullRequest.number}
              </Link>
            </nav>
          ) : null}
        </div>

        <div className="header-actions">
          <TextInput
            aria-label="Jump to pull request"
            className="jump-input"
            leadingVisual={SearchIcon}
            placeholder="Jump to a pull request…"
            size="small"
            value={jumpText}
            onChange={(e) => setJumpText(e.target.value)}
            onKeyDown={handleJump}
          />
          <Link href="/tasks/task_fixture_waiting" style={{textDecoration: 'none'}}>
            <Button leadingVisual={InboxIcon} size="small" variant="invisible">
              Tasks
            </Button>
          </Link>
          <IconButton aria-label="Notifications" icon={BellIcon} size="small" variant="invisible" />
          <Avatar
            alt="Signed in as Jerry"
            size={28}
            src={createSvgAvatar('JR')}
          />
        </div>
      </header>
      <main className="app-main">{children}</main>
    </div>
  )
}
