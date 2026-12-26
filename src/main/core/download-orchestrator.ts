import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import type {
  DownloadEngineId,
  DownloadProtocol,
  DownloadTask,
  OutputFormat,
  ResolverMeta
} from '@shared/types'
import { AppDatabase } from './db'
import { Aria2Engine } from '../engines/aria2-engine'
import { M3u8DlEngine } from '../engines/m3u8dl-engine'
import { YtDlpEngine } from '../engines/ytdlp-engine'
import type {
  DownloadEngineAdapter,
  EngineProgressEvent,
  NetscapeCookieEntry
} from '../engines/types'
import { ProgressThrottler } from '../ipc/progress-throttler'

export interface CreateTaskInput {
  url: string
  saveDir: string
  title?: string
  filename?: string
  headers?: Record<string, string>
  protocol?: DownloadProtocol
  split?: number
  maxSpeedBps?: number
  outputFormat?: OutputFormat
  proxyUrl?: string
  forceDirect?: boolean
  userAgent?: string
  poToken?: string
  cookieLines?: NetscapeCookieEntry[]
  resolverMeta?: ResolverMeta
}

export type DirectLinkRefreshHandler = (
  task: DownloadTask
) => Promise<{ url: string; headers?: Record<string, string> } | null>

export interface PowerBlockerBridge {
  acquire(): void
  release(): void
}

const VIDEO_SITE_HOST_RE =
  /(?:^|\.)(youtube\.com|youtu\.be|bilibili\.com|b23\.tv|twitter\.com|x\.com|tiktok\.com|vimeo\.com)$/i

/**
 * Protocol router enforcing decoupled design:
 * NEVER hardcode specific cloud drive domains here (handled by CloudDriveResolver plugins in M4).
 */
export function detectProtocolAndEngine(
  rawUrl: string,
  explicitProtocol?: DownloadProtocol
): { protocol: DownloadProtocol; engine: DownloadEngineId } {
  if (explicitProtocol === 'cloud') {
    return { protocol: 'cloud', engine: 'aria2c' }
  }

  const trimmed = rawUrl.trim()
  if (/^magnet:\?/i.test(trimmed)) {
    return { protocol: 'magnet', engine: 'aria2c' }
  }
  if (/\.torrent(\?.*)?$/i.test(trimmed)) {
    return { protocol: 'torrent', engine: 'aria2c' }
  }
  if (/\.m3u8(\?.*)?$/i.test(trimmed)) {
    return { protocol: 'hls', engine: 'n-m3u8dl-re' }
  }
  if (/\.mpd(\?.*)?$/i.test(trimmed)) {
    return { protocol: 'dash', engine: 'n-m3u8dl-re' }
  }

  try {
    const parsed = new URL(trimmed)
    if (VIDEO_SITE_HOST_RE.test(parsed.hostname)) {
      return { protocol: 'video', engine: 'yt-dlp' }
    }
  } catch {
    // Fallback to HTTP/aria2c
  }

  return { protocol: explicitProtocol ?? 'http', engine: 'aria2c' }
}

export class DownloadOrchestrator {
  private readonly db: AppDatabase
  private readonly throttler: ProgressThrottler
  private readonly engines: Map<DownloadEngineId, DownloadEngineAdapter>
  private readonly tasks = new Map<string, DownloadTask>()
  private readonly powerBlocker: PowerBlockerBridge
  private refreshHandler: DirectLinkRefreshHandler | null = null

  constructor(
    db: AppDatabase,
    onProgressBatch: (tasks: DownloadTask[]) => void,
    powerBlocker: PowerBlockerBridge = { acquire: () => undefined, release: () => undefined }
  ) {
    this.db = db
    this.throttler = new ProgressThrottler(onProgressBatch, 250)
    this.powerBlocker = powerBlocker

    const aria2 = new Aria2Engine()
    const ytdlp = new YtDlpEngine()
    const m3u8 = new M3u8DlEngine()

    this.engines = new Map<DownloadEngineId, DownloadEngineAdapter>([
      ['aria2c', aria2],
      ['yt-dlp', ytdlp],
      ['n-m3u8dl-re', m3u8]
    ])

    // Hydrate persisted tasks from SQLite
    for (const task of this.db.listTasks()) {
      this.tasks.set(task.id, task)
    }
  }

  setDirectLinkRefreshHandler(handler: DirectLinkRefreshHandler): void {
    this.refreshHandler = handler
  }

  listTasks(): DownloadTask[] {
    return Array.from(this.tasks.values()).sort((a, b) => b.createdAt - a.createdAt)
  }

  async createTask(input: CreateTaskInput): Promise<DownloadTask> {
    const { protocol, engine } = detectProtocolAndEngine(input.url, input.protocol)
    const now = Date.now()
    const inferredName = this.inferFilename(input.url, input.filename)
    const resolvedSaveDir = input.saveDir.startsWith('~/')
      ? join(homedir(), input.saveDir.slice(2))
      : input.saveDir

    const task: DownloadTask = {
      id: randomUUID(),
      title: input.title ?? inferredName,
      url: input.url,
      saveDir: resolvedSaveDir,
      filename: inferredName,
      protocol,
      engine,
      status: 'queued',
      progress: 0,
      totalBytes: 0,
      downloadedBytes: 0,
      speedBytesPerSec: 0,
      etaSeconds: null,
      connections: 0,
      resolverMeta: input.resolverMeta,
      createdAt: now,
      updatedAt: now
    }

    this.tasks.set(task.id, task)
    this.db.upsertTask(task)
    this.throttler.push(task)
    this.syncPowerBlocker()

    const adapter = this.engines.get(engine)
    if (!adapter) {
      task.status = 'error'
      task.errorMessage = `Unsupported engine: ${engine}`
      this.persistAndEmit(task)
      return task
    }

    try {
      task.status = 'downloading'
      task.updatedAt = Date.now()
      this.persistAndEmit(task)
      await adapter.start(
        {
          taskId: task.id,
          url: task.url,
          saveDir: task.saveDir,
          filename: engine === 'yt-dlp' ? input.filename : task.filename,
          headers: input.headers,
          split: input.split,
          maxSpeedBps: input.maxSpeedBps,
          outputFormat: input.outputFormat,
          proxyUrl: input.proxyUrl,
          forceDirect: input.forceDirect,
          userAgent: input.userAgent,
          poToken: input.poToken,
          cookieLines: input.cookieLines
        },
        (evt) => {
          void this.handleEngineProgress(evt)
        }
      )
    } catch (error) {
      task.status = 'error'
      task.errorMessage = error instanceof Error ? error.message : String(error)
      this.persistAndEmit(task)
    }

    this.syncPowerBlocker()
    return task
  }

  async pauseTask(taskId: string): Promise<DownloadTask | null> {
    const task = this.tasks.get(taskId)
    if (!task) return null
    const adapter = this.engines.get(task.engine)
    await adapter?.pause(taskId)
    task.status = 'paused'
    task.speedBytesPerSec = 0
    task.etaSeconds = null
    this.persistAndEmit(task)
    this.syncPowerBlocker()
    return task
  }

  async resumeTask(taskId: string): Promise<DownloadTask | null> {
    const task = this.tasks.get(taskId)
    if (!task) return null
    const adapter = this.engines.get(task.engine)
    await adapter?.resume(taskId)
    task.status = 'downloading'
    this.persistAndEmit(task)
    this.syncPowerBlocker()
    return task
  }

  async removeTask(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId)
    if (!task) return
    const adapter = this.engines.get(task.engine)
    await adapter?.remove(taskId)
    this.tasks.delete(taskId)
    this.db.deleteTask(taskId)
    this.syncPowerBlocker()
  }

  dispose(): void {
    this.throttler.dispose()
    this.powerBlocker.release()
  }

  private async handleEngineProgress(evt: EngineProgressEvent): Promise<void> {
    const task = this.tasks.get(evt.taskId)
    if (!task) return

    // 401/403/410 auto-refresh circuit breaker for cloud drive links
    if (
      evt.status === 'error' &&
      evt.httpStatusCode &&
      [401, 403, 410].includes(evt.httpStatusCode) &&
      task.resolverMeta &&
      this.refreshHandler
    ) {
      if (task.resolverMeta.refreshRetries < task.resolverMeta.maxRefreshRetries) {
        task.resolverMeta.refreshRetries += 1
        task.status = 'refreshing'
        task.statusMessage = `正在自动续期直链… (${task.resolverMeta.refreshRetries}/${task.resolverMeta.maxRefreshRetries})`
        this.persistAndEmit(task)

        const refreshed = await this.refreshHandler(task)
        if (refreshed) {
          task.url = refreshed.url
          task.status = 'downloading'
          task.statusMessage = undefined
          const adapter = this.engines.get(task.engine)
          await adapter?.changeUri?.(task.id, refreshed.url, refreshed.headers)
          this.persistAndEmit(task)
          return
        }
      }
    }

    task.progress = evt.progress
    if (evt.totalBytes > 0) task.totalBytes = evt.totalBytes
    if (evt.downloadedBytes > 0) task.downloadedBytes = evt.downloadedBytes
    if (evt.status === 'completed' && task.totalBytes > 0) {
      task.downloadedBytes = task.totalBytes
    }
    task.speedBytesPerSec = evt.speedBytesPerSec
    task.etaSeconds = evt.etaSeconds
    if (evt.connections !== undefined) task.connections = evt.connections
    if (evt.finalFilename) task.filename = evt.finalFilename
    if (evt.status) task.status = evt.status
    if (evt.errorMessage) task.errorMessage = evt.errorMessage
    task.updatedAt = Date.now()

    this.throttler.push({ ...task })

    if (evt.status === 'completed' || evt.status === 'error' || evt.status === 'paused') {
      this.db.upsertTask(task)
      this.throttler.flushNow()
      this.syncPowerBlocker()
    }
  }

  private persistAndEmit(task: DownloadTask): void {
    task.updatedAt = Date.now()
    this.db.upsertTask(task)
    this.throttler.push({ ...task })
  }

  private syncPowerBlocker(): void {
    const hasActive = Array.from(this.tasks.values()).some((t) =>
      ['downloading', 'resolving', 'refreshing', 'merging'].includes(t.status)
    )
    if (hasActive) {
      this.powerBlocker.acquire()
    } else {
      this.powerBlocker.release()
    }
  }

  private inferFilename(rawUrl: string, explicit?: string): string {
    if (explicit?.trim()) return explicit.trim()
    try {
      const u = new URL(rawUrl)
      const base = basename(u.pathname)
      if (base && base !== '/') return decodeURIComponent(base)
    } catch {
      // Ignore invalid URL
    }
    return `download-${Date.now()}`
  }
}
