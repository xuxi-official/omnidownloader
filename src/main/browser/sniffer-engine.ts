import { randomUUID } from 'node:crypto'
import type { Session } from 'electron'
import type { SniffedMediaItem } from '@shared/types'
import type { NetscapeCookieEntry } from '../engines/types'

const MEDIA_URL_RE = /\.(m3u8|mpd|m4s|mp4|webm|flv|mkv|ts)(\?.*)?$/i
const MEDIA_MIME_RE =
  /^(video\/|audio\/|application\/vnd\.apple\.mpegurl|application\/x-mpegurl|application\/dash\+xml)/i

const DRM_HINT_RE =
  /(widevine|fairplay|playready|contentprotection|edef8ba9-79d6-4ace-a3c8-27dcd51d21ed|sample-aes-ctr|drm)/i

const CAPTURED_HEADERS = ['cookie', 'referer', 'origin', 'user-agent'] as const

export function detectDrmFromText(input: string): { isDrm: boolean; scheme?: string } {
  const match = input.match(DRM_HINT_RE)
  if (!match) return { isDrm: false }
  const token = match[1].toLowerCase()
  if (token.includes('widevine') || token.includes('edef8ba9')) {
    return { isDrm: true, scheme: 'Widevine' }
  }
  if (token.includes('fairplay')) return { isDrm: true, scheme: 'FairPlay' }
  if (token.includes('playready')) return { isDrm: true, scheme: 'PlayReady' }
  return { isDrm: true, scheme: 'DRM' }
}

/**
 * Dual-track media sniffer attached to persist:browser session.
 * Zero proxy, zero root certificate interception.
 */
export class MediaSnifferEngine {
  private readonly items = new Map<string, SniffedMediaItem>()
  private readonly requestHeaders = new Map<number, Record<string, string>>()
  private readonly dedupeKeys = new Set<string>()
  private attached = false
  private onUpdate: ((items: SniffedMediaItem[]) => void) | null = null

  setUpdateListener(listener: (items: SniffedMediaItem[]) => void): void {
    this.onUpdate = listener
  }

  attach(browserSession: Session): void {
    if (this.attached) return
    this.attached = true

    // Only observe http/https traffic — NEVER intercept blob:/data: MSE playback URLs.
    // Pass empty object to callback({}) so Chromium does not re-serialize CORS/Range headers.
    const httpFilter = { urls: ['http://*/*', 'https://*/*'] }

    browserSession.webRequest.onBeforeSendHeaders(httpFilter, (details, callback) => {
      try {
        const snapshot: Record<string, string> = {}
        for (const [key, value] of Object.entries(details.requestHeaders)) {
          const lower = key.toLowerCase()
          if ((CAPTURED_HEADERS as readonly string[]).includes(lower)) {
            snapshot[key] = String(value)
          }
        }
        this.requestHeaders.set(details.id, snapshot)
      } catch {
        // Never block requests on sniffer errors
      }
      callback({})
    })

    browserSession.webRequest.onHeadersReceived(httpFilter, (details, callback) => {
      try {
        const headers = details.responseHeaders ?? {}
        const mimeRaw =
          headers['content-type']?.[0] ?? headers['Content-Type']?.[0] ?? ''
        const mimeType = mimeRaw.split(';')[0].trim().toLowerCase()

        const matchesUrl = MEDIA_URL_RE.test(details.url)
        const matchesMime = MEDIA_MIME_RE.test(mimeType)

        if (matchesUrl || matchesMime) {
          const lengthRaw =
            headers['content-length']?.[0] ?? headers['Content-Length']?.[0] ?? '0'
          const sizeBytes = Number(lengthRaw) || undefined
          const tabId = String(details.webContentsId ?? 'unknown')
          const dedupeKey = `${tabId}:${details.url}`

          if (!this.dedupeKeys.has(dedupeKey)) {
            this.dedupeKeys.add(dedupeKey)
            const drm = detectDrmFromText(`${details.url} ${mimeRaw}`)
            const savedHeaders = this.requestHeaders.get(details.id) ?? {}
            const isM4s = /\.m4s(\?.*)?$/i.test(details.url)
            const isAudioTrack =
              mimeType.startsWith('audio/') ||
              (isM4s && /(?:302\d{2}|audio)/i.test(details.url))
            const mediaKind: SniffedMediaItem['mediaKind'] = isM4s
              ? isAudioTrack
                ? 'dash-audio'
                : 'dash-video'
              : /\.(m3u8|mpd)(\?.*)?$/i.test(details.url) ||
                  mimeType.includes('mpegurl') ||
                  mimeType.includes('dash')
                ? 'stream'
                : 'file'
            const refererHeader =
              savedHeaders['Referer'] ?? savedHeaders['referer'] ?? undefined

            const item: SniffedMediaItem = {
              id: randomUUID(),
              tabId,
              url: details.url,
              pageUrl: refererHeader,
              title: this.deriveTitle(details.url, mimeType, mediaKind),
              sourceType: 'network',
              mediaKind,
              mimeType: mimeType || 'application/octet-stream',
              sizeBytes,
              hasAudio: mediaKind !== 'dash-video',
              isDrmProtected: drm.isDrm,
              drmScheme: drm.scheme,
              headers: savedHeaders,
              capturedAt: Date.now()
            }

            this.items.set(item.id, item)
            this.onUpdate?.(this.list())
          }
        }
      } finally {
        this.requestHeaders.delete(details.id)
      }

      callback({})
    })
  }

  list(): SniffedMediaItem[] {
    return Array.from(this.items.values()).sort((a, b) => b.capturedAt - a.capturedAt)
  }

  clearForTab(tabId: string): void {
    for (const [id, item] of this.items.entries()) {
      if (item.tabId === tabId) {
        this.dedupeKeys.delete(`${tabId}:${item.url}`)
        this.items.delete(id)
      }
    }
    this.onUpdate?.(this.list())
  }

  async exportCookiesForUrl(
    browserSession: Session,
    targetUrl: string
  ): Promise<NetscapeCookieEntry[]> {
    const cookies = await browserSession.cookies.get({ url: targetUrl })
    return cookies.map((c) => ({
      domain: c.domain ?? '',
      hostOnly: Boolean(c.hostOnly),
      path: c.path ?? '/',
      secure: Boolean(c.secure),
      expires: c.expirationDate ?? 0,
      name: c.name,
      value: c.value
    }))
  }

  private deriveTitle(
    rawUrl: string,
    mimeType: string,
    mediaKind: SniffedMediaItem['mediaKind']
  ): string {
    const prefix =
      mediaKind === 'dash-video'
        ? '[DASH 视频轨] '
        : mediaKind === 'dash-audio'
          ? '[DASH 音频轨] '
          : ''
    try {
      const u = new URL(rawUrl)
      const tail = u.pathname.split('/').filter(Boolean).pop()
      if (tail) return `${prefix}${decodeURIComponent(tail).slice(0, 72)}`
    } catch {
      // Fallback below
    }
    return `${prefix}捕获媒体 (${mimeType || 'stream'})`
  }
}
