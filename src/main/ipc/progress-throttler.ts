import type { DownloadTask } from '@shared/types'

export type ProgressFlushHandler = (tasks: DownloadTask[]) => void

/**
 * Memory-coalescing throttler enforcing a minimum flush interval (>= 250ms, max 4Hz)
 * between main process engine updates and renderer IPC broadcasts.
 */
export class ProgressThrottler {
  private readonly pending = new Map<string, DownloadTask>()
  private timer: NodeJS.Timeout | null = null
  private lastFlushAt = 0
  private readonly intervalMs: number
  private readonly onFlush: ProgressFlushHandler

  constructor(onFlush: ProgressFlushHandler, intervalMs = 250) {
    this.intervalMs = Math.max(250, intervalMs)
    this.onFlush = onFlush
  }

  push(task: DownloadTask): void {
    this.pending.set(task.id, task)
    this.scheduleFlush()
  }

  flushNow(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.pending.size === 0) return

    const batch = Array.from(this.pending.values())
    this.pending.clear()
    this.lastFlushAt = Date.now()
    this.onFlush(batch)
  }

  dispose(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.pending.clear()
  }

  private scheduleFlush(): void {
    if (this.timer) return
    const elapsed = Date.now() - this.lastFlushAt
    const delay = elapsed >= this.intervalMs ? 0 : this.intervalMs - elapsed
    this.timer = setTimeout(() => {
      this.timer = null
      this.flushNow()
    }, delay)
    this.timer.unref()
  }
}
