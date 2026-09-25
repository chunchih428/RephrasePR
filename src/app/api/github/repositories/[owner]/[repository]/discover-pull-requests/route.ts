import {githubApiProtocolVersion} from '@/server/github/dto'
import {jsonResponse, problemResponse} from '@/server/github/http'
import {discoverPublicPullRequests} from '@/server/github/public-pull-request-discovery'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  context: {params: Promise<{owner: string; repository: string}>},
) {
  try {
    const {owner, repository} = await context.params
    const pullRequests = await discoverPublicPullRequests(owner, repository)
    return jsonResponse({protocolVersion: githubApiProtocolVersion, pullRequests})
  } catch (error) {
    return problemResponse(error)
  }
}
