import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { AppSettings, DownloadTask } from '@shared/types'

interface PersistedSchema {
  version: number
  tasks: DownloadTask[]
  settings: AppSettings | null
}

/**
 * Zero-native-addon atomic JSON persistence store.
 * Avoids Electron/Node C++ ABI mismatch crashes (.node prebuilds) on macOS
 * while preserving the exact synchronous AppDatabase API used by DownloadOrchestrator.
 */
export class AppDatabase {
  private readonly filePath: string
  private data: PersistedSchema

  constructor(dbPath: string) {
    this.filePath = dbPath.endsWith('.db') ? `${dbPath}.json` : dbPath
    mkdirSync(dirname(this.filePath), { recursive: true })
    this.data = this.readFromDisk()
  }

  listTasks(): DownloadTask[] {
    return [...this.data.tasks].sort((a, b) => b.createdAt - a.createdAt)
  }

  getTask(id: string): DownloadTask | null {
    return this.data.tasks.find((t) => t.id === id) ?? null
  }

  upsertTask(task: DownloadTask): void {
    const idx = this.data.tasks.findIndex((t) => t.id === task.id)
    if (idx >= 0) {
      this.data.tasks[idx] = { ...task }
    } else {
      this.data.tasks.unshift({ ...task })
    }
    this.flushToDisk()
  }

  deleteTask(id: string): void {
    this.data.tasks = this.data.tasks.filter((t) => t.id !== id)
    this.flushToDisk()
  }

  loadSettings(fallback: AppSettings): AppSettings {
    if (!this.data.settings) return { ...fallback }
    return { ...fallback, ...this.data.settings }
  }

  saveSettings(settings: AppSettings): void {
    this.data.settings = { ...settings }
    this.flushToDisk()
  }

  close(): void {
    this.flushToDisk()
  }

  private readFromDisk(): PersistedSchema {
    if (!existsSync(this.filePath)) {
      return { version: 1, tasks: [], settings: null }
    }
    try {
      const raw = readFileSync(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<PersistedSchema>
      return {
        version: 1,
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        settings: parsed.settings ?? null
      }
    } catch {
      return { version: 1, tasks: [], settings: null }
    }
  }

  private flushToDisk(): void {
    const tmpPath = `${this.filePath}.tmp`
    writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8')
    renameSync(tmpPath, this.filePath)
  }
}
