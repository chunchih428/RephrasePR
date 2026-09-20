'use client'

import '@primer/primitives/dist/css/functional/themes/light.css'
import '@primer/primitives/dist/css/functional/themes/dark.css'

import {BaseStyles, ThemeProvider} from '@primer/react'
import type {ReactNode} from 'react'

export function PrimerProvider({children}: {children: ReactNode}) {
  return (
    <ThemeProvider colorMode="auto">
      <BaseStyles>{children}</BaseStyles>
    </ThemeProvider>
  )
}
