import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { CloudDriveResolver } from '@shared/resolver-types'

export interface ResolverPluginManifestEntry {
  id: string
  filename: string
  version: string
  sha256: string
}

export interface ResolverPluginManifest {
  plugins: ResolverPluginManifestEntry[]
}

/**
 * Isolated resolver registry & verified ESM plugin loader (Decision 2A).
 * User-data plugins under ~/Library/Application Support/OmniDownloader/resolvers
 * must be listed in manifest.json and pass SHA256 verification before loading.
 */
export class ResolverPluginHost {
  readonly resolversDir: string
  private readonly resolvers = new Map<string, CloudDriveResolver>()

  constructor(customDir?: string) {
    this.resolversDir =
      customDir ??
      join(homedir(), 'Library', 'Application Support', 'OmniDownloader', 'resolvers')
  }

  register(resolver: CloudDriveResolver): void {
    this.resolvers.set(resolver.id, resolver)
  }

  list(): Array<{ id: string; name: string }> {
    return Array.from(this.resolvers.values()).map((r) => ({ id: r.id, name: r.name }))
  }

  match(rawText: string): { resolver: CloudDriveResolver; url: string; password?: string } | null {
    for (const resolver of this.resolvers.values()) {
      const hit = resolver.match(rawText)
      if (hit) {
        return { resolver, url: hit.url, password: hit.password }
      }
    }
    return null
  }

  getById(id: string): CloudDriveResolver | undefined {
    return this.resolvers.get(id)
  }

  verifyPluginFile(filePath: string, expectedSha256: string): boolean {
    if (!existsSync(filePath)) return false
    const content = readFileSync(filePath)
    const actual = createHash('sha256').update(content).digest('hex').toLowerCase()
    return actual === expectedSha256.trim().toLowerCase()
  }

  /**
   * Reads manifest.json in the user resolvers directory and returns verified plugin metadata.
   * Actual dynamic execution should be performed inside an isolated utilityProcess/worker.
   */
  inspectVerifiedExternalPlugins(): ResolverPluginManifestEntry[] {
    mkdirSync(this.resolversDir, { recursive: true })
    const manifestPath = join(this.resolversDir, 'manifest.json')
    if (!existsSync(manifestPath)) return []

    try {
      const raw = readFileSync(manifestPath, 'utf8')
      const manifest = JSON.parse(raw) as ResolverPluginManifest
      if (!Array.isArray(manifest.plugins)) return []

      return manifest.plugins.filter((entry) => {
        if (!entry.filename.endsWith('.js') && !entry.filename.endsWith('.mjs')) return false
        const fullPath = join(this.resolversDir, entry.filename)
        return this.verifyPluginFile(fullPath, entry.sha256)
      })
    } catch {
      return []
    }
  }
}
