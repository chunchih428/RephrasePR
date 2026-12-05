import {githubApiProtocolVersion} from '@/server/github/dto'
import {jsonResponse, problemResponse} from '@/server/github/http'
import {getPublicPullRequestStates} from '@/server/github/public-pull-request-discovery'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  context: {params: Promise<{owner: string; repository: string}>},
) {
  try {
    const {owner, repository} = await context.params
    const numbers = new URL(request.url).searchParams
      .get('numbers')
      ?.split(',')
      .map((value) => Number(value)) ?? []
    const pullRequests = await getPublicPullRequestStates(owner, repository, numbers)
    return jsonResponse({protocolVersion: githubApiProtocolVersion, pullRequests})
  } catch (error) {
    return problemResponse(error)
  }
}
