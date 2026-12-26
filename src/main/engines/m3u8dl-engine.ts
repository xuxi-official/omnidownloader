import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { binaryManager } from '../binaries/binary-manager'
import { processRegistry } from '../core/process-registry'
import type {
  DownloadEngineAdapter,
  EngineProgressCallback,
  EngineStartRequest
} from './types'

/**
 * N_m3u8DL-RE adapter for HLS (.m3u8), DASH (.mpd), AES-128 segments, and live recording.
 */
export class M3u8DlEngine implements DownloadEngineAdapter {
  readonly id = 'n-m3u8dl-re' as const

  async start(req: EngineStartRequest, onProgress: EngineProgressCallback): Promise<string> {
    const bin = binaryManager.resolve('N_m3u8DL-RE')
    if (!bin.resolvedPath) {
      throw new Error('N_m3u8DL-RE binary not found. Please install it via BinaryManager.')
    }

    mkdirSync(req.saveDir, { recursive: true })
    const args: string[] = [
      req.url,
      '--save-dir',
      req.saveDir,
      '--thread-count',
      String(req.split ?? 8),
      '--auto-select'
    ]
    if (req.filename) {
      args.push('--save-name', req.filename)
    }
    if (req.headers) {
      for (const [k, v] of Object.entries(req.headers)) {
        args.push('-H', `${k}: ${v}`)
      }
    }

    const child = spawn(bin.resolvedPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const procId = `n-m3u8dl-re:${req.taskId}`
    processRegistry.register(procId, 'N_m3u8DL-RE', child)

    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8')
      const pctMatch = text.match(/(\d+(?:\.\d+)?)%/)
      if (pctMatch) {
        onProgress({
          taskId: req.taskId,
          progress: Math.min(1, Number(pctMatch[1]) / 100),
          totalBytes: 0,
          downloadedBytes: 0,
          speedBytesPerSec: 0,
          etaSeconds: null,
          status: 'downloading'
        })
      }
    })

    child.once('exit', (code) => {
      onProgress({
        taskId: req.taskId,
        progress: code === 0 ? 1 : 0,
        totalBytes: 0,
        downloadedBytes: 0,
        speedBytesPerSec: 0,
        etaSeconds: code === 0 ? 0 : null,
        status: code === 0 ? 'completed' : 'error',
        errorMessage: code === 0 ? undefined : `N_m3u8DL-RE exited with code ${code}`
      })
    })

    return procId
  }

  async pause(taskId: string): Promise<void> {
    await processRegistry.killOne(`n-m3u8dl-re:${taskId}`)
  }

  async resume(_taskId: string): Promise<void> {
    // Restart handled by orchestrator
  }

  async remove(taskId: string): Promise<void> {
    await processRegistry.killOne(`n-m3u8dl-re:${taskId}`)
  }
}
