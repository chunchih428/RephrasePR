import {githubApiProtocolVersion, pullRequestDto, repositoryDto} from '@/server/github/dto'
import {GitHubBoundaryError} from '@/server/github/errors'
import {getFixtureGitHubRuntime} from '@/server/github/fixture/fixture-runtime'
import {jsonResponse, problemResponse, requireFixtureRuntime} from '@/server/github/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  context: {params: Promise<{owner: string; repository: string}>},
) {
  try {
    const {owner, repository} = await context.params
    const services = requireFixtureRuntime(getFixtureGitHubRuntime())
    let pullRequests
    try {
      pullRequests = await services.imports.listPullRequests(
        request.headers.get('authorization'),
        {owner, name: repository},
      )
    } catch (error) {
      if (error instanceof Error && error.message.includes('Repository owner or name')) {
        throw new GitHubBoundaryError('INVALID_REQUEST', 'Repository owner or name is invalid.')
      }
      throw error
    }
    const authorizedRepositories = await services.imports.listRepositories(
      request.headers.get('authorization'),
    )
    const authorizedRepository = authorizedRepositories.find(
      (entry) =>
        entry.owner.toLowerCase() === owner.toLowerCase() &&
        entry.name.toLowerCase() === repository.toLowerCase(),
    )
    if (!authorizedRepository) {
      throw new GitHubBoundaryError(
        'REPOSITORY_ACCESS_DENIED',
        'Current access to this repository could not be established.',
      )
    }
    return jsonResponse({
      protocolVersion: githubApiProtocolVersion,
      repository: repositoryDto(authorizedRepository),
      pullRequests: pullRequests.map(pullRequestDto),
    })
  } catch (error) {
    return problemResponse(error)
  }
}

