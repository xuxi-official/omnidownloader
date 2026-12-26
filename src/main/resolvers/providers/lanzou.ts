import type {
  AuthContext,
  CloudDriveResolver,
  ResolvedDownloadSource
} from '@shared/resolver-types'
import type { CloudFileNode } from '@shared/types'
import { shareTextParser } from '../share-text-parser'

const LANZOU_RE = /https?:\/\/(?:[a-z0-9-]+\.)?lanzou[a-z]?\.com\/[a-zA-Z0-9]+/i

export class LanzouResolver implements CloudDriveResolver {
  readonly id = 'lanzou'
  readonly name = '蓝奏云'

  match(rawText: string): { url: string; password?: string } | null {
    const hit = rawText.match(LANZOU_RE)
    if (!hit) return null
    const parsed = shareTextParser.parseSync(rawText)
    return {
      url: hit[0],
      password: parsed.password ?? undefined
    }
  }

  async listFiles(url: string): Promise<CloudFileNode[]> {
    const slug = url.split('/').filter(Boolean).pop() ?? 'lanzou-file'
    return [
      {
        id: url,
        name: `lanzou-${slug}`,
        isDir: false,
        sizeBytes: 0,
        path: `/${slug}`,
        childrenLoaded: true
      }
    ]
  }

  async resolveDirectLink(
    fileMeta: CloudFileNode,
    authContext?: AuthContext
  ): Promise<ResolvedDownloadSource> {
    const headers: Record<string, string> = {
      Referer: fileMeta.id
    }
    if (authContext?.userAgent) headers['User-Agent'] = authContext.userAgent

    return {
      url: fileMeta.id,
      headers,
      filename: fileMeta.name,
      recommendedSplit: 4,
      maxConcurrentTasks: 2,
      decryptStrategy: 'none'
    }
  }
}
