import type {
  AuthContext,
  CloudDriveResolver,
  ResolvedDownloadSource
} from '@shared/resolver-types'
import type { CloudFileNode } from '@shared/types'

const GDRIVE_FILE_RE = /https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i
const GDRIVE_OPEN_RE = /https?:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/i

export class GoogleDriveResolver implements CloudDriveResolver {
  readonly id = 'gdrive'
  readonly name = 'Google Drive'

  match(rawText: string): { url: string } | null {
    const fileHit = rawText.match(GDRIVE_FILE_RE)
    if (fileHit) return { url: fileHit[0] }
    const openHit = rawText.match(GDRIVE_OPEN_RE)
    if (openHit) return { url: openHit[0] }
    return null
  }

  private extractFileId(url: string): string | null {
    const m = url.match(GDRIVE_FILE_RE) ?? url.match(GDRIVE_OPEN_RE)
    return m ? m[1] : null
  }

  async listFiles(url: string): Promise<CloudFileNode[]> {
    const id = this.extractFileId(url)
    if (!id) return []
    return [
      {
        id,
        name: `gdrive-${id}`,
        isDir: false,
        sizeBytes: 0,
        path: `/gdrive-${id}`,
        childrenLoaded: true
      }
    ]
  }

  async resolveDirectLink(
    fileMeta: CloudFileNode,
    authContext?: AuthContext
  ): Promise<ResolvedDownloadSource> {
    // Standard Google Drive direct download endpoint with virus-scan confirmation bypass
    const directUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
      fileMeta.id
    )}&export=download&confirm=t`

    const headers: Record<string, string> = {}
    if (authContext?.userAgent) headers['User-Agent'] = authContext.userAgent

    return {
      url: directUrl,
      headers,
      filename: fileMeta.name,
      recommendedSplit: 8,
      maxConcurrentTasks: 2,
      decryptStrategy: 'none'
    }
  }
}
