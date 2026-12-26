import type { CloudFileNode } from '@shared/types'

export interface OpenListConfig {
  baseUrl: string
  token?: string
}

interface OpenListItem {
  name: string
  size: number
  is_dir: boolean
}

interface OpenListListResponse {
  code: number
  message: string
  data?: {
    content: OpenListItem[] | null
  }
}

interface OpenListGetResponse {
  code: number
  message: string
  data?: {
    raw_url: string
    name: string
    size: number
  }
}

/**
 * OpenList / AList gateway client allowing users to mount and pull files
 * from their self-hosted NAS or cloud storage aggregator.
 */
export class OpenListClient {
  private readonly config: OpenListConfig

  constructor(config: OpenListConfig) {
    this.config = {
      ...config,
      baseUrl: config.baseUrl.replace(/\/+$/, '')
    }
  }

  async listPath(remotePath = '/'): Promise<CloudFileNode[]> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (this.config.token) headers['Authorization'] = this.config.token

    const response = await fetch(`${this.config.baseUrl}/api/fs/list`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ path: remotePath, page: 1, per_page: 200, refresh: false })
    })
    const payload = (await response.json()) as OpenListListResponse
    if (payload.code !== 200 || !payload.data?.content) {
      throw new Error(`OpenList error (${payload.code}): ${payload.message}`)
    }

    return payload.data.content.map((item) => {
      const fullPath =
        remotePath === '/' ? `/${item.name}` : `${remotePath.replace(/\/+$/, '')}/${item.name}`
      return {
        id: fullPath,
        name: item.name,
        isDir: item.is_dir,
        sizeBytes: item.size || 0,
        path: fullPath,
        childrenLoaded: !item.is_dir
      }
    })
  }

  async resolveRawUrl(remotePath: string): Promise<{ url: string; name: string; size: number }> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (this.config.token) headers['Authorization'] = this.config.token

    const response = await fetch(`${this.config.baseUrl}/api/fs/get`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ path: remotePath })
    })
    const payload = (await response.json()) as OpenListGetResponse
    if (payload.code !== 200 || !payload.data?.raw_url) {
      throw new Error(`OpenList resolve error (${payload.code}): ${payload.message}`)
    }
    return {
      url: payload.data.raw_url,
      name: payload.data.name,
      size: payload.data.size
    }
  }
}
