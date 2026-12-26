import type { ChildProcess } from 'node:child_process'

export interface RegisteredProcess {
  id: string
  name: string
  child: ChildProcess
  startedAt: number
}

/**
 * Tracks all spawned Sidecar processes (aria2c, yt-dlp, N_m3u8DL-RE, ffmpeg, BBDown)
 * so none remain as zombies when the app exits or encounters an uncaught exception.
 */
export class ProcessRegistry {
  private readonly processes = new Map<string, RegisteredProcess>()
  private shuttingDown = false

  register(id: string, name: string, child: ChildProcess): void {
    const entry: RegisteredProcess = {
      id,
      name,
      child,
      startedAt: Date.now()
    }
    this.processes.set(id, entry)

    const cleanup = (): void => {
      this.processes.delete(id)
    }
    child.once('exit', cleanup)
    child.once('error', cleanup)
  }

  get(id: string): RegisteredProcess | undefined {
    return this.processes.get(id)
  }

  list(): RegisteredProcess[] {
    return Array.from(this.processes.values())
  }

  async killOne(id: string, timeoutMs = 3000): Promise<void> {
    const entry = this.processes.get(id)
    if (!entry) return
    await this.terminateProcess(entry.child, timeoutMs)
    this.processes.delete(id)
  }

  async shutdownAll(timeoutMs = 3000): Promise<void> {
    if (this.shuttingDown) return
    this.shuttingDown = true

    const entries = Array.from(this.processes.values())
    await Promise.allSettled(entries.map((entry) => this.terminateProcess(entry.child, timeoutMs)))
    this.processes.clear()
  }

  private terminateProcess(child: ChildProcess, timeoutMs: number): Promise<void> {
    if (child.exitCode !== null || child.signalCode !== null || child.killed) {
      return Promise.resolve()
    }

    return new Promise((resolve) => {
      let settled = false
      const finish = (): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve()
      }

      child.once('exit', finish)
      child.once('error', finish)

      try {
        child.kill('SIGTERM')
      } catch {
        finish()
        return
      }

      const timer = setTimeout(() => {
        if (!settled && child.exitCode === null && child.signalCode === null) {
          try {
            child.kill('SIGKILL')
          } catch {
            // Process already gone
          }
        }
        finish()
      }, timeoutMs)
      timer.unref()
    })
  }
}

export const processRegistry = new ProcessRegistry()
