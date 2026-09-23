import type {Metadata} from 'next'
import {connection} from 'next/server'
import type {ReactNode} from 'react'

import {AppShell} from '@/components/app-shell'
import {PrimerProvider} from '@/components/primer-provider'

import './globals.css'

export const metadata: Metadata = {
  title: 'Review Stack',
  description: 'Review large pull requests as a verified sequence of decisions.',
}

export default async function RootLayout({children}: Readonly<{children: ReactNode}>) {
  // Per-request rendering lets Next apply the nonce created by src/proxy.ts to framework scripts.
  await connection()

  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <PrimerProvider>
          <AppShell>{children}</AppShell>
        </PrimerProvider>
      </body>
    </html>
  )
}
