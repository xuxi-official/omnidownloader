import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'

export interface CompanionEnqueuePayload {
  url: string
  filename?: string
  headers?: Record<string, string>
}

const ALLOWED_ORIGIN_RE = /^(chrome-extension|moz-extension|safari-web-extension):\/\//i

/**
 * Local loopback companion bridge for external browser MV3 extensions (Decision 6A).
 * - Binds strictly to 127.0.0.1
 * - Requires random per-session Pairing Token (constant-time compare)
 * - Strictly validates extension Origin header to block drive-by webpage injection
 */
export class CompanionBridgeServer {
  private server: Server | null = null
  private readonly port: number
  readonly pairingToken: string
  private readonly onEnqueue: (payload: CompanionEnqueuePayload) => Promise<void>

  constructor(
    onEnqueue: (payload: CompanionEnqueuePayload) => Promise<void>,
    port = 16808
  ) {
    this.port = port
    this.pairingToken = randomBytes(24).toString('base64url')
    this.onEnqueue = onEnqueue
  }

  start(): void {
    if (this.server) return

    this.server = createServer((req, res) => {
      void this.handleRequest(req, res)
    })

    this.server.on('error', (err) => {
      console.warn('[CompanionBridge] Server error:', err.message)
    })

    this.server.listen(this.port, '127.0.0.1')
  }

  stop(): void {
    this.server?.close()
    this.server = null
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('Content-Type', 'application/json')

    const origin = req.headers.origin
    if (origin && !ALLOWED_ORIGIN_RE.test(origin)) {
      res.writeHead(403)
      res.end(JSON.stringify({ ok: false, error: 'Forbidden origin' }))
      return
    }

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200)
      res.end(JSON.stringify({ ok: true, name: 'OmniDownloader', authRequired: true }))
      return
    }

    if (req.method !== 'POST' || req.url !== '/enqueue') {
      res.writeHead(404)
      res.end(JSON.stringify({ ok: false, error: 'Not found' }))
      return
    }

    const tokenHeader = this.extractToken(req)
    if (!this.isValidToken(tokenHeader)) {
      res.writeHead(401)
      res.end(JSON.stringify({ ok: false, error: 'Invalid pairing token' }))
      return
    }

    try {
      const body = await this.readJsonBody(req)
      if (!body.url || typeof body.url !== 'string') {
        res.writeHead(400)
        res.end(JSON.stringify({ ok: false, error: 'Missing url field' }))
        return
      }
      await this.onEnqueue(body)
      res.writeHead(200)
      res.end(JSON.stringify({ ok: true }))
    } catch (error) {
      res.writeHead(500)
      res.end(
        JSON.stringify({
          ok: false,
          error: error instanceof Error ? error.message : 'Internal error'
        })
      )
    }
  }

  private extractToken(req: IncomingMessage): string {
    const auth = req.headers.authorization
    if (auth?.startsWith('Bearer ')) return auth.slice(7).trim()
    const custom = req.headers['x-omni-token']
    return typeof custom === 'string' ? custom.trim() : ''
  }

  private isValidToken(candidate: string): boolean {
    if (!candidate) return false
    const a = Buffer.from(candidate)
    const b = Buffer.from(this.pairingToken)
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  }

  private readJsonBody(req: IncomingMessage): Promise<CompanionEnqueuePayload> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = []
      let size = 0
      req.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > 256 * 1024) {
          reject(new Error('Payload too large'))
          req.destroy()
          return
        }
        chunks.push(chunk)
      })
      req.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as CompanionEnqueuePayload)
        } catch (err) {
          reject(err)
        }
      })
      req.on('error', reject)
    })
  }
}
