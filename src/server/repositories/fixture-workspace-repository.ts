import {fixtureWorkspace} from '@/fixtures/workspace'
import type {WorkspaceLocator, WorkspaceRepository} from './workspace-repository'

export class FixtureWorkspaceRepository implements WorkspaceRepository {
  async getWorkspace(locator: WorkspaceLocator) {
    const matches =
      locator.owner === fixtureWorkspace.repository.owner &&
      locator.repository === fixtureWorkspace.repository.name &&
      locator.pullRequestNumber === fixtureWorkspace.pullRequest.number

    return matches ? fixtureWorkspace : null
  }
}
