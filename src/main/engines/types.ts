import type { DownloadEngineId, OutputFormat } from '@shared/types'

export interface EngineStartRequest {
  taskId: string
  url: string
  saveDir: string
  filename?: string
  headers?: Record<string, string>
  split?: number
  maxSpeedBps?: number
  outputFormat?: OutputFormat
  proxyUrl?: string
  forceDirect?: boolean
  userAgent?: string
  cookieLines?: NetscapeCookieEntry[]
  poToken?: string
}

export interface NetscapeCookieEntry {
  domain: string
  hostOnly: boolean
  path: string
  secure: boolean
  expires: number
  name: string
  value: string
}

export interface EngineProgressEvent {
  taskId: string
  progress: number
  totalBytes: number
  downloadedBytes: number
  speedBytesPerSec: number
  etaSeconds: number | null
  connections?: number
  status?: 'downloading' | 'paused' | 'merging' | 'completed' | 'error'
  finalFilename?: string
  httpStatusCode?: number
  errorMessage?: string
}

export type EngineProgressCallback = (event: EngineProgressEvent) => void

export interface DownloadEngineAdapter {
  readonly id: DownloadEngineId
  start(req: EngineStartRequest, onProgress: EngineProgressCallback): Promise<string>
  pause(taskId: string): Promise<void>
  resume(taskId: string): Promise<void>
  remove(taskId: string): Promise<void>
  changeUri?(taskId: string, newUrl: string, headers?: Record<string, string>): Promise<void>
}
