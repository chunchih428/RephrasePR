import {githubApiProtocolVersion, repositoryDto} from '@/server/github/dto'
import {getFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {jsonResponse, problemResponse, requireFixtureRuntime} from '@/server/github/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const services = requireFixtureRuntime(getFixtureGitHubRuntime())
    const repositories = await services.imports.listRepositories(
      request.headers.get('authorization'),
    )
    return jsonResponse({
      protocolVersion: githubApiProtocolVersion,
      repositories: repositories.map(repositoryDto),
    })
  } catch (error) {
    return problemResponse(error)
  }
}

