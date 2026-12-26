import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { binaryManager } from '../binaries/binary-manager'
import { processRegistry } from '../core/process-registry'
import type {
  DownloadEngineAdapter,
  EngineProgressCallback,
  EngineStartRequest,
  NetscapeCookieEntry
} from './types'

const BILIBILI_HOST_RE = /(?:^|\.)(bilibili\.com|b23\.tv)$/i
const DOMESTIC_DIRECT_HOST_RE =
  /(?:^|\.)(bilibili\.com|b23\.tv|douyin\.com|iqiyi\.com|youku\.com|v\.qq\.com|weibo\.com|ixigua\.com)$/i

function serializeNetscapeCookies(entries: NetscapeCookieEntry[]): string {
  const lines = ['# Netscape HTTP Cookie File']
  for (const c of entries) {
    const includeSubdomains = c.hostOnly ? 'FALSE' : 'TRUE'
    const secure = c.secure ? 'TRUE' : 'FALSE'
    lines.push(
      [c.domain, includeSubdomains, c.path || '/', secure, Math.floor(c.expires || 0), c.name, c.value].join(
        '\t'
      )
    )
  }
  return `${lines.join('\n')}\n`
}

/**
 * yt-dlp adapter with:
 * - Deno JS runtime injection for YouTube challenges
 * - Temporary Netscape cookies.txt (0600 permissions, deleted after process exit)
 * - Optional PO Token extractor arg placeholder
 * - Bilibili Referer enforcement for DASH streams
 */
export class YtDlpEngine implements DownloadEngineAdapter {
  readonly id = 'yt-dlp' as const
  private readonly tempCookies = new Map<string, string>()

  buildArgs(req: EngineStartRequest, outputTemplate: string): string[] {
    const args: string[] = [
      '--newline',
      '--no-colors',
      '--no-simulate',
      '--progress',
      '--print',
      'after_move:OMNI_FILE|%(filepath)s',
      '--progress-template',
      'download:OMNI|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s',
      '-o',
      outputTemplate
    ]

    // Inject Deno runtime when available for YouTube JS challenge solving
    const deno = binaryManager.resolve('deno')
    if (deno.resolvedPath) {
      args.push('--js-runtimes', `deno:${deno.resolvedPath}`)
    }

    // Inject ffmpeg path for lossless muxing & format conversion
    const ffmpeg = binaryManager.resolve('ffmpeg')
    if (ffmpeg.resolvedPath) {
      args.push('--ffmpeg-location', ffmpeg.resolvedPath)
    }

    // Multi-threaded fragment download for DASH / HLS streams
    const fragments = Math.max(1, Math.min(32, Math.round(req.split ?? 8)))
    args.push('-N', String(fragments))

    // Automatic DASH audio+video merging and output format conversion
    const fmt = req.outputFormat ?? 'mp4'
    if (fmt === 'mp4' || fmt === 'mkv') {
      args.push('-f', 'bv*+ba/b', '--merge-output-format', fmt)
    } else if (fmt === 'm4a' || fmt === 'mp3') {
      args.push('-x', '--audio-format', fmt)
    }

    // Proxy routing: respect explicit forceDirect / custom proxyUrl, fallback to domestic direct
    try {
      const host = new URL(req.url).hostname
      if (BILIBILI_HOST_RE.test(host)) {
        args.push('--add-header', 'Referer: https://www.bilibili.com')
      }
      if (req.forceDirect || (!req.proxyUrl && DOMESTIC_DIRECT_HOST_RE.test(host))) {
        args.push('--proxy', '')
      } else if (req.proxyUrl) {
        args.push('--proxy', req.proxyUrl)
      }
    } catch {
      if (req.forceDirect) args.push('--proxy', '')
      else if (req.proxyUrl) args.push('--proxy', req.proxyUrl)
    }

    if (req.userAgent) {
      args.push('--user-agent', req.userAgent)
    }

    if (req.maxSpeedBps && req.maxSpeedBps > 0) {
      args.push('--limit-rate', String(req.maxSpeedBps))
    }

    if (req.headers) {
      for (const [k, v] of Object.entries(req.headers)) {
        args.push('--add-header', `${k}: ${v}`)
      }
    }

    if (req.poToken) {
      args.push('--extractor-args', `youtube:po_token=web+${req.poToken}`)
    }

    if (req.cookieLines && req.cookieLines.length > 0) {
      const cookiePath = join(tmpdir(), `omni-cookies-${req.taskId}.txt`)
      writeFileSync(cookiePath, serializeNetscapeCookies(req.cookieLines), { mode: 0o600 })
      chmodSync(cookiePath, 0o600)
      this.tempCookies.set(req.taskId, cookiePath)
      args.push('--cookies', cookiePath)
    }

    args.push(req.url)
    return args
  }

  async start(req: EngineStartRequest, onProgress: EngineProgressCallback): Promise<string> {
    const bin = binaryManager.resolve('yt-dlp')
    if (!bin.resolvedPath) {
      throw new Error('yt-dlp binary not found. Please install it via BinaryManager or Homebrew.')
    }

    mkdirSync(req.saveDir, { recursive: true })
    const outputTemplate = join(req.saveDir, req.filename ?? '%(title)s.%(ext)s')
    const args = this.buildArgs(req, outputTemplate)

    const child = spawn(bin.resolvedPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const procId = `yt-dlp:${req.taskId}`
    processRegistry.register(procId, 'yt-dlp', child)

    const cleanupCookie = (): void => {
      const cookiePath = this.tempCookies.get(req.taskId)
      if (cookiePath && existsSync(cookiePath)) {
        try {
          unlinkSync(cookiePath)
        } catch {
          // Ignore cleanup errors
        }
      }
      this.tempCookies.delete(req.taskId)
    }

    let stderrBuf = ''
    let finalFilePath: string | undefined
    let finalFilename: string | undefined
    child.stdout.on('data', (chunk: Buffer) => {
      const lines = chunk.toString('utf8').split(/\r?\n/)
      for (const line of lines) {
        if (line.startsWith('OMNI_FILE|')) {
          const fullPath = line.slice('OMNI_FILE|'.length).trim()
          if (fullPath) {
            finalFilePath = fullPath
            finalFilename = basename(fullPath)
          }
          continue
        }
        if (line.includes('[Merger]') || line.includes('[ExtractAudio]')) {
          onProgress({
            taskId: req.taskId,
            progress: 0.99,
            totalBytes: 0,
            downloadedBytes: 0,
            speedBytesPerSec: 0,
            etaSeconds: 0,
            status: 'merging'
          })
          continue
        }
        if (!line.startsWith('OMNI|')) continue
        const [, dlRaw, totalRaw, estRaw, speedRaw, etaRaw] = line.split('|')
        const downloaded = Number(dlRaw) || 0
        const total = Number(totalRaw) || Number(estRaw) || 0
        const speed = Number(speedRaw) || 0
        const eta = Number.isFinite(Number(etaRaw)) ? Number(etaRaw) : null
        onProgress({
          taskId: req.taskId,
          progress: total > 0 ? Math.min(1, downloaded / total) : 0,
          totalBytes: total,
          downloadedBytes: downloaded,
          speedBytesPerSec: speed,
          etaSeconds: eta,
          status: 'downloading'
        })
      }
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf8')
    })

    child.once('error', (err) => {
      cleanupCookie()
      onProgress({
        taskId: req.taskId,
        progress: 0,
        totalBytes: 0,
        downloadedBytes: 0,
        speedBytesPerSec: 0,
        etaSeconds: null,
        status: 'error',
        errorMessage: err.message
      })
    })

    child.once('exit', (code) => {
      cleanupCookie()
      if (code === 0) {
        let finalSize = 0
        if (finalFilePath && existsSync(finalFilePath)) {
          try {
            finalSize = statSync(finalFilePath).size
          } catch {
            finalSize = 0
          }
        }
        onProgress({
          taskId: req.taskId,
          progress: 1,
          totalBytes: finalSize,
          downloadedBytes: finalSize,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          status: 'completed',
          finalFilename
        })
      } else if (code !== null) {
        onProgress({
          taskId: req.taskId,
          progress: 0,
          totalBytes: 0,
          downloadedBytes: 0,
          speedBytesPerSec: 0,
          etaSeconds: null,
          status: 'error',
          errorMessage: stderrBuf.trim().slice(-400) || `yt-dlp exited with code ${code}`
        })
      }
    })

    return procId
  }

  async pause(taskId: string): Promise<void> {
    await processRegistry.killOne(`yt-dlp:${taskId}`)
  }

  async resume(_taskId: string): Promise<void> {
    // Resuming yt-dlp restarts with continuation flags managed by orchestrator
  }

  async remove(taskId: string): Promise<void> {
    await processRegistry.killOne(`yt-dlp:${taskId}`)
  }
}
