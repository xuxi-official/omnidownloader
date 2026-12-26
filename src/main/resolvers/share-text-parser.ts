import type { ParsedShareText } from '@shared/types'

const SHORT_LINK_HOSTS = /(?:^|\.)(t\.cn|dwz\.cn|url\.cn|bit\.ly|b23\.tv|tinyurl\.com)$/i
const URL_REGEX = /https?:\/\/[^\s，,。；;！）)\]>]+/i
const PWD_REGEX = /(?:提取码|访问码|密码|口令|pwd|code)\s*[:：=]?\s*([a-zA-Z0-9]{4,8})/i

const PROVIDER_PATTERNS: Array<{ id: string; name: string; regex: RegExp }> = [
  { id: 'quark', name: '夸克网盘', regex: /pan\.quark\.cn/i },
  { id: 'baidu', name: '百度网盘', regex: /pan\.baidu\.com/i },
  { id: 'aliyun', name: '阿里云盘', regex: /(alipan|aliyundrive)\.com/i },
  { id: '115', name: '115 网盘', regex: /115(cdn)?\.com/i },
  { id: 'pikpak', name: 'PikPak', regex: /mypikpak\.com/i },
  { id: 'uc', name: 'UC 网盘', regex: /drive\.uc\.cn/i },
  { id: '123', name: '123 云盘', regex: /123(pan|684|865)\.com/i },
  { id: 'lanzou', name: '蓝奏云', regex: /lanzou[a-z]?\.com/i },
  { id: 'gdrive', name: 'Google Drive', regex: /drive\.google\.com/i },
  { id: 'onedrive', name: 'OneDrive', regex: /(1drv\.ms|sharepoint\.com|onedrive\.live\.com)/i },
  { id: 'mediafire', name: 'MediaFire', regex: /mediafire\.com/i },
  { id: 'mega', name: 'MEGA', regex: /mega\.nz/i },
  { id: 'github', name: 'GitHub Release', regex: /github\.com\/[^/]+\/[^/]+\/releases/i }
]

/**
 * Unified share-text cleaner supporting messy Chinese copy-paste strings,
 * short-link 302 expansion, full/half-width colons, and ?pwd= URL params.
 */
export class ShareTextParser {
  parseSync(rawText: string): ParsedShareText {
    const urlMatch = rawText.match(URL_REGEX)
    const url = urlMatch ? urlMatch[0] : null
    const password = this.extractPassword(rawText, url)
    const provider = url ? PROVIDER_PATTERNS.find((p) => p.regex.test(url)) : undefined

    return {
      rawText,
      url,
      password,
      providerHint: provider?.id ?? null,
      providerName: provider?.name ?? null
    }
  }

  async parse(rawText: string): Promise<ParsedShareText> {
    const initial = this.parseSync(rawText)
    if (!initial.url) return initial

    const expandedUrl = await this.expandShortLink(initial.url)
    if (expandedUrl === initial.url) return initial

    const password = this.extractPassword(rawText, expandedUrl) ?? initial.password
    const provider = PROVIDER_PATTERNS.find((p) => p.regex.test(expandedUrl))
    return {
      rawText,
      url: expandedUrl,
      password,
      providerHint: provider?.id ?? initial.providerHint,
      providerName: provider?.name ?? initial.providerName
    }
  }

  private extractPassword(rawText: string, url: string | null): string | null {
    if (url) {
      try {
        const parsed = new URL(url)
        const queryPwd =
          parsed.searchParams.get('pwd') ||
          parsed.searchParams.get('password') ||
          parsed.searchParams.get('passcode')
        if (queryPwd) return queryPwd
      } catch {
        // Ignore malformed URL
      }
    }
    const match = rawText.match(PWD_REGEX)
    return match ? match[1] : null
  }

  private async expandShortLink(url: string): Promise<string> {
    try {
      const parsed = new URL(url)
      if (!SHORT_LINK_HOSTS.test(parsed.hostname)) return url
      const response = await fetch(url, { method: 'HEAD', redirect: 'follow' })
      return response.url || url
    } catch {
      return url
    }
  }
}

export const shareTextParser = new ShareTextParser()
