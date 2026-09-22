'use client'

import {
  BellIcon,
  InboxIcon,
  SearchIcon,
} from '@primer/octicons-react'
import {Avatar, Button, IconButton, TextInput} from '@primer/react'
import Link from 'next/link'
import {usePathname} from 'next/navigation'
import type {ReactNode} from 'react'

import {StackIcon} from '@/components/github/ui'
import {createSvgAvatar} from '@/fixtures/github/avatar'

function parsePullRequestPath(pathname: string) {
  const match = /^\/([^/]+)\/([^/]+)\/pulls\/(\d+)(?:\/|$)/.exec(pathname)
  if (!match) return null
  return {owner: match[1], repository: match[2], number: match[3]}
}

export function AppShell({children}: {children: ReactNode}) {
  const pathname = usePathname()
  const pullRequest = parsePullRequestPath(pathname)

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
