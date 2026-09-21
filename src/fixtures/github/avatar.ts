/**
 * Deterministic SVG avatar generator.
 * Avoids any external network requests, third-party CDN dependencies,
 * or using real human likenesses/avatars from GitHub users.
 */
export function createSvgAvatar(
  initials: string,
  backgroundColor = '#0969da',
  textColor = '#ffffff',
): string {
  const cleanInitials = initials.trim().slice(0, 2).toUpperCase()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32"><rect width="32" height="32" rx="16" fill="${backgroundColor}"/><text x="16" y="21" font-size="13" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif" font-weight="600" fill="${textColor}" text-anchor="middle">${cleanInitials}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
