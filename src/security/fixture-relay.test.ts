import {createServer, request} from 'node:http'
import type {Server} from 'node:net'
import {afterEach, describe, expect, it} from 'vitest'
import {createFixtureRelay} from '../../scripts/fixture-preview-relay.mjs'

const servers: Server[] = []
async function listen(server: Server) {
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return (server.address() as {port: number}).port
}
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))))
})

describe('fixed-destination fixture relay', () => {
  it('streams request bodies and Origin intact to its configured backend, regardless of request Host or absolute URL', async () => {
    const body = Buffer.alloc(100_000, 42)
    const received: {origin?: string; host?: string; url?: string} = {}
    const backendPort = await listen(createServer((req, res) => {
      Object.assign(received, {origin: req.headers.origin, host: req.headers.host, url: req.url})
      res.writeHead(200, {'Content-Type': 'application/octet-stream'})
      req.pipe(res)
    }))
    const relayPort = await listen(createFixtureRelay({host: '127.0.0.1', port: backendPort}))
    const result = await new Promise<Buffer>((resolve, reject) => {
      const call = request({host: '127.0.0.1', port: relayPort, method: 'POST', path: 'http://attacker.invalid/upload',
        headers: {Host: 'attacker.invalid', Origin: 'http://localhost:3000', Connection: 'close'}}, (res) => {
        const chunks: Buffer[] = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () => resolve(Buffer.concat(chunks)))
        res.on('error', reject)
      })
      call.on('error', reject)
      call.end(body)
    })
    expect(result).toEqual(body)
    expect(received).toEqual({origin: 'http://localhost:3000', host: 'attacker.invalid', url: 'http://attacker.invalid/upload'})
  })

  it('closes a failed upstream connection instead of hanging or proxying to another host', async () => {
    const backend = createServer()
    const unavailablePort = await listen(backend)
    await new Promise<void>((resolve) => backend.close(() => resolve()))
    const relayPort = await listen(createFixtureRelay({host: '127.0.0.1', port: unavailablePort, idleTimeout: 1_000}))
    await expect(new Promise((resolve, reject) => {
      const call = request({host: '127.0.0.1', port: relayPort, path: '/'}, resolve)
      call.on('error', reject)
      call.end()
    })).rejects.toMatchObject({code: 'ECONNRESET'})
  })
})
