import { session } from 'electron'
import type { AuthContext } from '@shared/resolver-types'
import { BROWSER_PARTITION } from '../browser/tab-manager'

/**
 * Bridges authenticated cookies and User-Agent from the built-in browser's
 * persist:browser session into CloudDriveResolver calls.
 */
export class BrowserAuthBridge {
  async buildAuthContext(targetUrl: string): Promise<AuthContext> {
    const browserSession = session.fromPartition(BROWSER_PARTITION)
    const rawCookies = await browserSession.cookies.get({ url: targetUrl })
    const cookies: Record<string, string> = {}
    for (const c of rawCookies) {
      cookies[c.name] = c.value
    }

    let referer: string | undefined
    try {
      const parsed = new URL(targetUrl)
      referer = `${parsed.protocol}//${parsed.host}/`
    } catch {
      referer = undefined
    }

    return {
      cookies,
      userAgent: browserSession.getUserAgent(),
      referer
    }
  }

  formatCookieHeader(cookies: Record<string, string>): string {
    return Object.entries(cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ')
  }
}

export const browserAuthBridge = new BrowserAuthBridge()
