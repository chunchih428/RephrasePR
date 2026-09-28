export function parseRepositoryPath(pathname: string) {
  const match = /^\/([^/]+)\/([^/]+)\/pulls(?:\/(\d+))?(?:\/|$)/.exec(pathname)
  if (!match) return null
  return {owner: match[1], repository: match[2], number: match[3]}
}
