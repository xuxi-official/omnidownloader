import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { binaryManager } from '../binaries/binary-manager'
import { processRegistry } from '../core/process-registry'
import type {
  DownloadEngineAdapter,
  EngineProgressCallback,
  EngineStartRequest
} from './types'

interface Aria2RpcResponse<T> {
  id: string
  jsonrpc: '2.0'
  result?: T
  error?: { code: number; message: string }
}

interface Aria2StatusResult {
  gid: string
  status: 'active' | 'waiting' | 'paused' | 'error' | 'complete' | 'removed'
  totalLength: string
  completedLength: string
  downloadSpeed: string
  connections: string
  errorCode?: string
  errorMessage?: string
}

/**
 * aria2c JSON-RPC adapter enforcing macOS APFS optimizations:
 *   --file-allocation=trunc
 *   --disk-cache=64M
 */
export class Aria2Engine implements DownloadEngineAdapter {
  readonly id = 'aria2c' as const
  private readonly rpcPort: number
  private readonly rpcSecret: string
  private readonly taskToGid = new Map<string, string>()
  private readonly callbacks = new Map<string, EngineProgressCallback>()
  private pollTimer: NodeJS.Timeout | null = null
  private started = false

  constructor(rpcPort = 16800) {
    this.rpcPort = rpcPort
    this.rpcSecret = randomBytes(16).toString('hex')
  }

  async ensureDaemon(): Promise<void> {
    if (this.started) return
    const bin = binaryManager.resolve('aria2c')
    if (!bin.resolvedPath) {
      throw new Error('aria2c binary not found. Please install it via BinaryManager or Homebrew.')
    }

    const args = [
      '--enable-rpc=true',
      `--rpc-listen-port=${this.rpcPort}`,
      '--rpc-listen-all=false',
      `--rpc-secret=${this.rpcSecret}`,
      '--file-allocation=trunc',
      '--disk-cache=64M',
      '--continue=true',
      '--max-concurrent-downloads=8',
      '--max-connection-per-server=16',
      '--split=16',
      '--min-split-size=1M',
      '--check-certificate=true',
      '--daemon=false',
      '--quiet=true'
    ]

    const child = spawn(bin.resolvedPath, args, { stdio: 'ignore' })
    processRegistry.register('engine:aria2c', 'aria2c', child)
    this.started = true

    child.once('exit', () => {
      this.started = false
      this.stopPolling()
    })

    // Brief wait for RPC socket to bind
    await new Promise((r) => setTimeout(r, 350))
    this.startPolling()
  }

  private async rpc<T>(method: string, params: unknown[] = []): Promise<T> {
    const response = await fetch(`http://127.0.0.1:${this.rpcPort}/jsonrpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: randomBytes(4).toString('hex'),
        method,
        params: [`token:${this.rpcSecret}`, ...params]
      })
    })
    const payload = (await response.json()) as Aria2RpcResponse<T>
    if (payload.error) {
      throw new Error(`aria2 RPC ${method} error (${payload.error.code}): ${payload.error.message}`)
    }
    return payload.result as T
  }

  async start(req: EngineStartRequest, onProgress: EngineProgressCallback): Promise<string> {
    await this.ensureDaemon()
    mkdirSync(req.saveDir, { recursive: true })

    const headers = req.headers
      ? Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`)
      : []

    const splitCount = Math.max(1, Math.min(64, Math.round(req.split ?? 16)))
    const options: Record<string, string | string[]> = {
      dir: req.saveDir,
      'file-allocation': 'trunc',
      'disk-cache': '64M',
      split: String(splitCount),
      'max-connection-per-server': String(Math.min(16, splitCount))
    }
    if (req.filename) options.out = req.filename
    if (headers.length > 0) options.header = headers
    if (req.userAgent) options['user-agent'] = req.userAgent
    if (req.forceDirect) {
      options['all-proxy'] = ''
    } else if (req.proxyUrl) {
      options['all-proxy'] = req.proxyUrl
    }
    if (req.maxSpeedBps && req.maxSpeedBps > 0) {
      options['max-download-limit'] = String(req.maxSpeedBps)
    }

    const gid = await this.rpc<string>('aria2.addUri', [[req.url], options])
    this.taskToGid.set(req.taskId, gid)
    this.callbacks.set(req.taskId, onProgress)
    this.startPolling()
    return gid
  }

  async pause(taskId: string): Promise<void> {
    const gid = this.taskToGid.get(taskId)
    if (!gid) return
    await this.rpc('aria2.pause', [gid])
  }

  async resume(taskId: string): Promise<void> {
    const gid = this.taskToGid.get(taskId)
    if (!gid) return
    await this.rpc('aria2.unpause', [gid])
  }

  async remove(taskId: string): Promise<void> {
    const gid = this.taskToGid.get(taskId)
    if (!gid) return
    try {
      await this.rpc('aria2.remove', [gid])
    } finally {
      this.taskToGid.delete(taskId)
      this.callbacks.delete(taskId)
    }
  }

  async changeUri(taskId: string, newUrl: string, headers?: Record<string, string>): Promise<void> {
    const gid = this.taskToGid.get(taskId)
    if (!gid) return
    if (headers && Object.keys(headers).length > 0) {
      await this.rpc('aria2.changeOption', [
        gid,
        { header: Object.entries(headers).map(([k, v]) => `${k}: ${v}`) }
      ])
    }
    await this.rpc('aria2.changeUri', [gid, 1, [], [newUrl]])
    await this.rpc('aria2.unpause', [gid])
  }

  private startPolling(): void {
    if (this.pollTimer) return
    this.pollTimer = setInterval(() => {
      void this.pollAll()
    }, 300)
    this.pollTimer.unref()
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }

  private async pollAll(): Promise<void> {
    if (this.taskToGid.size === 0) return

    for (const [taskId, gid] of this.taskToGid.entries()) {
      const cb = this.callbacks.get(taskId)
      if (!cb) continue
      try {
        const res = await this.rpc<Aria2StatusResult>('aria2.tellStatus', [
          gid,
          ['gid', 'status', 'totalLength', 'completedLength', 'downloadSpeed', 'connections', 'errorCode', 'errorMessage']
        ])
        const total = Number(res.totalLength) || 0
        const done = Number(res.completedLength) || 0
        const speed = Number(res.downloadSpeed) || 0
        const progress = total > 0 ? Math.min(1, done / total) : 0
        const eta = speed > 0 && total > done ? Math.ceil((total - done) / speed) : null

        const mappedStatus =
          res.status === 'complete'
            ? 'completed'
            : res.status === 'paused'
              ? 'paused'
              : res.status === 'error'
                ? 'error'
                : 'downloading'

        const httpStatusCode = res.errorMessage?.match(/\b(401|403|410)\b/)
          ? Number(RegExp.$1)
          : undefined

        cb({
          taskId,
          progress,
          totalBytes: total,
          downloadedBytes: done,
          speedBytesPerSec: speed,
          etaSeconds: eta,
          connections: Number(res.connections) || 0,
          status: mappedStatus,
          httpStatusCode,
          errorMessage: res.errorMessage
        })

        if (mappedStatus === 'completed' || res.status === 'removed') {
          this.taskToGid.delete(taskId)
          this.callbacks.delete(taskId)
        }
      } catch {
        // Ignore transient RPC polling errors during shutdown
      }
    }
  }
}
