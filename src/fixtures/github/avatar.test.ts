import {describe, expect, it} from 'vitest'

import {createFixtureAvatar} from './avatar'

describe('createFixtureAvatar', () => {
  it('returns the same local data URL for the same fixture identity', () => {
    const first = createFixtureAvatar('MC', '#8250df')
    const second = createFixtureAvatar('MC', '#8250df')

    expect(first).toBe(second)
    expect(first).toMatch(/^data:image\/svg\+xml/)
    expect(first).not.toContain('avatars.githubusercontent')
    expect(first).not.toContain('https%3A%2F%2F')
  })

  it('normalizes untrusted initials and colors before building SVG markup', () => {
    const avatar = createFixtureAvatar('<script>', 'url(javascript:alert(1))', 'not-a-color')
    const decoded = decodeURIComponent(avatar)

    expect(decoded).toContain('>SC</text>')
    expect(decoded).toContain('fill="#0969da"')
    expect(decoded).toContain('fill="#ffffff"')
    expect(decoded).not.toContain('<script>')
    expect(decoded).not.toContain('javascript:')
  })
})
