import {createConnection, createServer} from 'node:net'
import {pathToFileURL} from 'node:url'

// A fixed-destination TCP relay, not a configurable HTTP/CONNECT forward proxy.
// Only this small ingress process gets a routable network; web/workers stay internal.
export function createFixtureRelay({host = 'web', port = 3000, idleTimeout = 60_000} = {}) {
  const server = createServer({pauseOnConnect: true}, (client) => {
    const upstream = createConnection({host, port})
    const close = () => {client.destroy(); upstream.destroy()}
    client.on('error', close)
    upstream.on('error', close)
    client.once('close', () => upstream.destroy())
    upstream.once('close', () => {
      if (!upstream.readableEnded) client.destroy()
      else if (!client.writableEnded) client.end()
    })
    client.setTimeout(idleTimeout, close)
    upstream.setTimeout(idleTimeout, close)
    upstream.once('connect', () => {
      client.pipe(upstream)
      upstream.pipe(client)
      client.resume()
    })
  })
  server.maxConnections = 32
  return server
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = createFixtureRelay()
  server.on('error', () => {console.error('Fixture relay failed to listen.'); process.exitCode = 1})
  server.listen(3000, '0.0.0.0')
  process.on('SIGTERM', () => server.close())
}
