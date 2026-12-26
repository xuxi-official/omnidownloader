import { clipboard, Menu, Notification, Tray, nativeImage } from 'electron'

/**
 * Watches system clipboard for new download links / magnet URIs / cloud share texts.
 */
export class ClipboardWatcher {
  private timer: NodeJS.Timeout | null = null
  private lastText = ''
  private readonly onMatch: (text: string) => void

  constructor(onMatch: (text: string) => void) {
    this.onMatch = onMatch
  }

  start(intervalMs = 1500): void {
    if (this.timer) return
    this.lastText = clipboard.readText().trim()
    this.timer = setInterval(() => {
      const current = clipboard.readText().trim()
      if (!current || current === this.lastText) return
      this.lastText = current
      if (this.looksDownloadable(current)) {
        this.onMatch(current)
      }
    }, intervalMs)
    this.timer.unref()
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private looksDownloadable(text: string): boolean {
    if (/^magnet:\?xt=urn:btih:/i.test(text)) return true
    if (/https?:\/\/[^\s]+/i.test(text)) {
      if (/(pan\.quark\.cn|pan\.baidu\.com|alipan\.com|aliyundrive\.com|lanzou[a-z]?\.com|drive\.google\.com|github\.com\/.*\/releases)/i.test(text)) {
        return true
      }
      if (/\.(zip|rar|7z|dmg|pkg|iso|mp4|mkv|m3u8|mpd|torrent)(\?.*)?$/i.test(text)) {
        return true
      }
    }
    return false
  }
}

/**
 * Minimal macOS Menu Bar widget showing live download speed and active task count.
 */
export class MacTrayManager {
  private tray: Tray | null = null

  init(onShowWindow: () => void, onQuit: () => void): void {
    if (this.tray) return
    const emptyIcon = nativeImage.createEmpty()
    this.tray = new Tray(emptyIcon)
    this.tray.setTitle('Omni ↓ 0 B/s')
    this.tray.setToolTip('OmniDownloader')

    const menu = Menu.buildFromTemplate([
      { label: '显示主窗口', click: onShowWindow },
      { type: 'separator' },
      { label: '退出 OmniDownloader', click: onQuit }
    ])
    this.tray.setContextMenu(menu)
  }

  updateSpeed(speedText: string, activeCount: number): void {
    if (!this.tray) return
    const suffix = activeCount > 0 ? ` (${activeCount})` : ''
    this.tray.setTitle(`↓ ${speedText}${suffix}`)
  }

  dispose(): void {
    this.tray?.destroy()
    this.tray = null
  }
}

export function notifyTaskCompleted(title: string, saveDir: string): void {
  if (!Notification.isSupported()) return
  const notification = new Notification({
    title: '下载完成',
    body: `${title}\n已保存至：${saveDir}`
  })
  notification.show()
}
