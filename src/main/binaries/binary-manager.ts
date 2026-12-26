import { createHash } from 'node:crypto'
import {
  chmodSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  unlinkSync
} from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import type { BinaryInfo, ManagedBinaryName } from '@shared/types'

export type { ManagedBinaryName }

export interface BinaryDownloadSpec {
  name: ManagedBinaryName
  url: string
  sha256: string
  version: string
}

const HOMEBREW_PATHS = ['/opt/homebrew/bin', '/usr/local/bin']
const ALL_BUNDLED: ReadonlySet<ManagedBinaryName> = new Set([
  'aria2c',
  'ffmpeg',
  'yt-dlp',
  'deno',
  'N_m3u8DL-RE',
  'BBDown'
])

const BINARY_METADATA: Record<ManagedBinaryName, { description: string }> = {
  aria2c: { description: 'HTTP / FTP / BT / 磁力多线程核心引擎' },
  ffmpeg: { description: '音视频无损混流、封装与提取' },
  'yt-dlp': { description: 'YouTube / B 站等 1000+ 站点解析引擎' },
  deno: { description: 'YouTube JS 签名挑战解算运行时' },
  'N_m3u8DL-RE': { description: 'HLS / DASH / AES-128 切片与直播录制' },
  BBDown: { description: 'B 站高码率与弹幕特化引擎' }
}

/**
 * Manages fully bundled Sidecar binaries for zero-download end-user experience.
 *
 * Resolution order:
 * 1. Packaged app bundle: Contents/Resources/bin/<name>
 * 2. Local build staging dir: resources/bin/<arch>/<name>
 * 3. Managed hot-update dir: ~/Library/Application Support/OmniDownloader/bin/<name>
 * 4. Homebrew / PATH (development fallback only)
 */
export class BinaryManager {
  readonly binDir: string

  constructor(customBinDir?: string) {
    this.binDir =
      customBinDir ?? join(homedir(), 'Library', 'Application Support', 'OmniDownloader', 'bin')
  }

  ensureBinDir(): void {
    mkdirSync(this.binDir, { recursive: true })
  }

  resolve(name: ManagedBinaryName): BinaryInfo {
    const meta = BINARY_METADATA[name]
    const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath

    if (resourcesPath) {
      const bundledPath = join(resourcesPath, 'bin', name)
      if (existsSync(bundledPath)) {
        return {
          name,
          resolvedPath: bundledPath,
          source: 'bundled',
          bundledCore: ALL_BUNDLED.has(name),
          description: meta.description
        }
      }
    }

    const stagedPath = join(process.cwd(), 'resources', 'bin', process.arch, name)
    if (existsSync(stagedPath)) {
      return {
        name,
        resolvedPath: stagedPath,
        source: 'bundled',
        bundledCore: ALL_BUNDLED.has(name),
        description: meta.description
      }
    }

    const managedPath = join(this.binDir, name)
    if (existsSync(managedPath)) {
      return {
        name,
        resolvedPath: managedPath,
        source: 'managed',
        bundledCore: ALL_BUNDLED.has(name),
        description: meta.description
      }
    }

    for (const dir of HOMEBREW_PATHS) {
      const candidate = join(dir, name)
      if (existsSync(candidate)) {
        return {
          name,
          resolvedPath: candidate,
          source: 'homebrew',
          bundledCore: ALL_BUNDLED.has(name),
          description: meta.description
        }
      }
    }

    const pathEnv = process.env['PATH'] ?? ''
    for (const dir of pathEnv.split(':')) {
      if (!dir) continue
      const candidate = join(dir, name)
      if (existsSync(candidate)) {
        return {
          name,
          resolvedPath: candidate,
          source: 'system',
          bundledCore: ALL_BUNDLED.has(name),
          description: meta.description
        }
      }
    }

    return {
      name,
      resolvedPath: null,
      source: 'missing',
      bundledCore: ALL_BUNDLED.has(name),
      description: meta.description
    }
  }

  probeAll(): BinaryInfo[] {
    const names: ManagedBinaryName[] = [
      'aria2c',
      'ffmpeg',
      'yt-dlp',
      'deno',
      'N_m3u8DL-RE',
      'BBDown'
    ]
    return names.map((name) => this.resolve(name))
  }

  async computeSha256(filePath: string): Promise<string> {
    const hash = createHash('sha256')
    const stream = createReadStream(filePath)
    for await (const chunk of stream) {
      hash.update(chunk as Buffer)
    }
    return hash.digest('hex').toLowerCase()
  }

  /**
   * Optional silent hot-update helper (e.g. for yt-dlp) with mandatory SHA256 verification.
   */
  async installHotUpdate(spec: BinaryDownloadSpec): Promise<string> {
    this.ensureBinDir()
    const targetPath = join(this.binDir, spec.name)
    const tmpPath = `${targetPath}.download.tmp`

    try {
      const response = await fetch(spec.url)
      if (!response.ok || !response.body) {
        throw new Error(`Failed to download ${spec.name}: HTTP ${response.status}`)
      }

      const webReadable = response.body as unknown as Parameters<typeof Readable.fromWeb>[0]
      await pipeline(Readable.fromWeb(webReadable), createWriteStream(tmpPath))

      const actualHash = await this.computeSha256(tmpPath)
      const expectedHash = spec.sha256.trim().toLowerCase()
      if (!expectedHash || actualHash !== expectedHash) {
        throw new Error(
          `SHA256 verification failed for ${spec.name}: expected ${expectedHash}, got ${actualHash}`
        )
      }

      chmodSync(tmpPath, 0o755)
      renameSync(tmpPath, targetPath)
      return targetPath
    } catch (error) {
      if (existsSync(tmpPath)) {
        try {
          unlinkSync(tmpPath)
        } catch {
          // Ignore cleanup errors
        }
      }
      throw error
    }
  }
}

export const binaryManager = new BinaryManager()
