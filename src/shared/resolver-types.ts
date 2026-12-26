import type { CloudFileNode } from './types'

export interface AuthContext {
  cookies: Record<string, string>
  userAgent?: string
  authorization?: string
  referer?: string
}

export interface ResolvedDownloadSource {
  url: string
  headers: Record<string, string>
  filename?: string
  size?: number
  expiresAt?: number
  recommendedSplit: number
  maxConcurrentTasks: number
  decryptStrategy?: 'none' | 'mega-aes-ctr'
}

export interface CloudDriveResolver {
  id: string
  name: string
  match(rawText: string): { url: string; password?: string } | null
  listFiles(
    url: string,
    password?: string,
    authContext?: AuthContext
  ): Promise<CloudFileNode[]>
  resolveDirectLink(
    fileMeta: CloudFileNode,
    authContext?: AuthContext
  ): Promise<ResolvedDownloadSource>
}
