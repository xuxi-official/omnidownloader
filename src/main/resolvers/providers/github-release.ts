import type {
  AuthContext,
  CloudDriveResolver,
  ResolvedDownloadSource
} from '@shared/resolver-types'
import type { CloudFileNode } from '@shared/types'

const GITHUB_RELEASE_RE = /https?:\/\/github\.com\/[^/\s]+\/[^/\s]+\/releases\/download\/[^\s]+/i
const HF_FILE_RE = /https?:\/\/huggingface\.co\/[^/\s]+\/[^/\s]+\/resolve\/[^\s]+/i

export class DirectRepoResolver implements CloudDriveResolver {
  readonly id = 'github-hf'
  readonly name = 'GitHub Release / HuggingFace'

  match(rawText: string): { url: string } | null {
    const gh = rawText.match(GITHUB_RELEASE_RE)
    if (gh) return { url: gh[0] }
    const hf = rawText.match(HF_FILE_RE)
    if (hf) return { url: hf[0] }
    return null
  }

  async listFiles(url: string): Promise<CloudFileNode[]> {
    const name = url.split('/').pop()?.split('?')[0] || 'release-asset'
    return [
      {
        id: url,
        name: decodeURIComponent(name),
        isDir: false,
        sizeBytes: 0,
        path: `/${name}`,
        childrenLoaded: true
      }
    ]
  }

  async resolveDirectLink(
    fileMeta: CloudFileNode,
    authContext?: AuthContext
  ): Promise<ResolvedDownloadSource> {
    const headers: Record<string, string> = {}
    if (authContext?.userAgent) headers['User-Agent'] = authContext.userAgent

    return {
      url: fileMeta.id,
      headers,
      filename: fileMeta.name,
      recommendedSplit: 16,
      maxConcurrentTasks: 4,
      decryptStrategy: 'none'
    }
  }
}
