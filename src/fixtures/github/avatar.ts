const DEFAULT_BACKGROUND = '#0969da'
const DEFAULT_TEXT = '#ffffff'

function safeColor(value: string, fallback: string) {
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback
}

/**
 * Creates a deterministic, local-only fixture avatar without contacting an
 * external CDN or embedding a real person's likeness.
 */
export function createFixtureAvatar(
  initials: string,
  backgroundColor = DEFAULT_BACKGROUND,
  textColor = DEFAULT_TEXT,
) {
  const safeInitials = (initials.toUpperCase().match(/[A-Z0-9]/g) ?? []).slice(0, 2).join('') || 'RS'
  const background = safeColor(backgroundColor, DEFAULT_BACKGROUND)
  const foreground = safeColor(textColor, DEFAULT_TEXT)
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">',
    `<rect width="32" height="32" rx="16" fill="${background}"/>`,
    `<text x="16" y="21" font-size="13" font-family="system-ui,sans-serif" font-weight="600" fill="${foreground}" text-anchor="middle">${safeInitials}</text>`,
    '</svg>',
  ].join('')
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const createSvgAvatar = createFixtureAvatar
