import type {Server} from 'node:net'

export function createFixtureRelay(options?: {
  host?: string
  port?: number
  idleTimeout?: number
}): Server
