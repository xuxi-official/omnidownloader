import type { ParsedShareText } from '@shared/types'

const PROVIDER_PATTERNS: Array<{ id: string; name: string; regex: RegExp }> = [
  { id: 'quark', name: '夸克网盘', regex: /pan\.quark\.cn/i },
  { id: 'baidu', name: '百度网盘', regex: /pan\.baidu\.com/i },
  { id: 'aliyun', name: '阿里云盘', regex: /(alipan|aliyundrive)\.com/i },
  { id: '115', name: '115 网盘', regex: /115(cdn)?\.com/i },
  { id: 'lanzou', name: '蓝奏云', regex: /lanzou[a-z]?\.com/i },
  { id: 'gdrive', name: 'Google Drive', regex: /drive\.google\.com/i },
  { id: 'mega', name: 'MEGA', regex: /mega\.nz/i },
  { id: '123', name: '123 云盘', regex: /123(pan|684|865)\.com/i }
]

const URL_REGEX = /https?:\/\/[^\s，,。；;！）)]+/i
const PWD_REGEX = /(?:提取码|访问码|密码|口令|pwd|code)\s*[:：=]?\s*([a-zA-Z0-9]{4,8})/i

export function parseShareTextQuick(rawText: string): ParsedShareText {
  const urlMatch = rawText.match(URL_REGEX)
  const url = urlMatch ? urlMatch[0] : null

  let password: string | null = null
  if (url) {
    try {
      const parsedUrl = new URL(url)
      password = parsedUrl.searchParams.get('pwd') || parsedUrl.searchParams.get('password')
    } catch {
      // Ignore malformed URLs during typing
    }
  }
  if (!password) {
    const pwdMatch = rawText.match(PWD_REGEX)
    password = pwdMatch ? pwdMatch[1] : null
  }

  let providerHint: string | null = null
  let providerName: string | null = null
  if (url) {
    const hit = PROVIDER_PATTERNS.find((p) => p.regex.test(url))
    if (hit) {
      providerHint = hit.id
      providerName = hit.name
    }
  }

  return {
    rawText,
    url,
    password,
    providerHint,
    providerName
  }
}
