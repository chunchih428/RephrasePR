import {importResultDto} from '@/server/github/dto'
import {GitHubBoundaryError} from '@/server/github/errors'
import {getFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {
  jsonResponse,
  problemResponse,
  readJsonObject,
  requireFixtureRuntime,
  requireJsonContentType,
  requireSafeOrigin,
} from '@/server/github/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const services = requireFixtureRuntime(getFixtureGitHubRuntime())
    requireSafeOrigin(request)
    requireJsonContentType(request)
    const input = parseImportRequest(await readJsonObject(request))
    const result = await services.imports.importPullRequest(
      request.headers.get('authorization'),
      input,
    )
    return jsonResponse(importResultDto(result), {status: result.roundCreated ? 201 : 200})
  } catch (error) {
    return problemResponse(error)
  }
}

function parseImportRequest(value: Record<string, unknown>) {
  const keys = Object.keys(value).sort()
  if (
    keys.join(',') !== 'owner,pullRequestNumber,repository' ||
    typeof value.owner !== 'string' ||
    typeof value.repository !== 'string' ||
    typeof value.pullRequestNumber !== 'number'
  ) {
    throw new GitHubBoundaryError('INVALID_REQUEST', 'The import request is invalid.')
  }
  return {
    owner: value.owner,
    name: value.repository,
    pullRequestNumber: value.pullRequestNumber,
  }
}

