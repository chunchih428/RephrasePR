import {execSync} from 'node:child_process'

let cachedToken: string | null | undefined = undefined
let tokenFetchedAt = 0

/**
 * Retrieves a GitHub token if available, prioritizing environment variables
 * (GITHUB_TOKEN, GH_TOKEN) and falling back to local `gh auth token`.
 * Caches the token in memory for 10 minutes to avoid repeatedly spawning processes.
 * Never logs the token.
 */
export function getGitHubAuthToken(): string | null {
  if (process.env.GITHUB_TOKEN?.trim()) {
    return process.env.GITHUB_TOKEN.trim()
  }
  if (process.env.GH_TOKEN?.trim()) {
    return process.env.GH_TOKEN.trim()
  }

  const now = Date.now()
  if (cachedToken !== undefined && now - tokenFetchedAt < 10 * 60 * 1000) {
    return cachedToken
  }

  try {
    const output = execSync('gh auth token', {
      encoding: 'utf8',
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()

    cachedToken = output || null
    tokenFetchedAt = now
    return cachedToken
  } catch {
    cachedToken = null
    tokenFetchedAt = now
    return null
  }
}
