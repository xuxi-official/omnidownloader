import { randomUUID } from 'node:crypto'
import { session, WebContentsView, type BaseWindow } from 'electron'
import type { BrowserBoundsManager } from './bounds-manager'
import type { MediaSnifferEngine } from './sniffer-engine'

export const BROWSER_PARTITION = 'persist:browser'
const IDLE_HIBERNATE_MS = 15 * 60 * 1000

export interface BrowserTabSummary {
  id: string
  url: string
  title: string
  isActive: boolean
  hibernated: boolean
  isLoading: boolean
}

interface InternalTab {
  id: string
  url: string
  title: string
  isLoading: boolean
  lastActiveAt: number
  view: WebContentsView | null
}

/**
 * Multi-tab WebContentsView manager with:
 * - Persistent login session (partition: 'persist:browser')
 * - Strict sandboxed webPreferences
 * - 15-minute idle tab hibernation to keep memory usage bounded
 */
export class BrowserTabManager {
  private readonly hostWindow: BaseWindow
  private readonly boundsManager: BrowserBoundsManager
  private readonly sniffer: MediaSnifferEngine
  private readonly tabs = new Map<string, InternalTab>()
  private activeTabId: string | null = null
  private hibernateTimer: NodeJS.Timeout | null = null
  private onTabsChanged: ((tabs: BrowserTabSummary[]) => void) | null = null

  constructor(
    hostWindow: BaseWindow,
    boundsManager: BrowserBoundsManager,
    sniffer: MediaSnifferEngine
  ) {
    this.hostWindow = hostWindow
    this.boundsManager = boundsManager
    this.sniffer = sniffer

    const browserSession = session.fromPartition(BROWSER_PARTITION)
    // Strip Electron/<ver> and OmniDownloader/<ver> from User-Agent so Bilibili/YouTube
    // players and CDNs treat the built-in browser as standard desktop Chrome.
    const cleanUa = browserSession
      .getUserAgent()
      .replace(/\s*OmniDownloader\/[^\s]+/gi, '')
      .replace(/\s*Electron\/[^\s]+/gi, '')
      .trim()
    if (cleanUa) {
      browserSession.setUserAgent(cleanUa)
    }
    this.sniffer.attach(browserSession)

    this.hibernateTimer = setInterval(() => {
      this.hibernateIdleTabs()
    }, 60_000)
    this.hibernateTimer.unref()
  }

  setTabsChangedListener(listener: (tabs: BrowserTabSummary[]) => void): void {
    this.onTabsChanged = listener
  }

  getBrowserSession() {
    return session.fromPartition(BROWSER_PARTITION)
  }

  createTab(initialUrl = 'https://www.bilibili.com'): BrowserTabSummary {
    const id = randomUUID()
    const tab: InternalTab = {
      id,
      url: initialUrl,
      title: initialUrl,
      isLoading: true,
      lastActiveAt: Date.now(),
      view: null
    }
    this.tabs.set(id, tab)
    this.ensureView(tab)
    this.activateTab(id)
    return this.toSummary(tab)
  }

  activateTab(tabId: string): void {
    const tab = this.tabs.get(tabId)
    if (!tab) return
    this.activeTabId = tabId
    tab.lastActiveAt = Date.now()
    const view = this.ensureView(tab)
    this.boundsManager.setActiveView(view)
    this.emitTabsChanged()
  }

  navigateTab(tabId: string, rawUrl: string): void {
    const tab = this.tabs.get(tabId)
    if (!tab) return
    const normalized = /^https?:\/\//i.test(rawUrl.trim())
      ? rawUrl.trim()
      : `https://${rawUrl.trim()}`
    tab.url = normalized
    tab.lastActiveAt = Date.now()
    const view = this.ensureView(tab)
    void view.webContents.loadURL(normalized)
    this.emitTabsChanged()
  }

  closeTab(tabId: string): void {
    const tab = this.tabs.get(tabId)
    if (!tab) return
    if (tab.view) {
      this.hostWindow.contentView.removeChildView(tab.view)
      tab.view.webContents.close()
      tab.view = null
    }
    this.tabs.delete(tabId)

    if (this.activeTabId === tabId) {
      const next = Array.from(this.tabs.keys())[0] ?? null
      this.activeTabId = next
      if (next) {
        this.activateTab(next)
      } else {
        this.boundsManager.setActiveView(null)
      }
    }
    this.emitTabsChanged()
  }

  listTabs(): BrowserTabSummary[] {
    return Array.from(this.tabs.values()).map((t) => this.toSummary(t))
  }

  dispose(): void {
    if (this.hibernateTimer) {
      clearInterval(this.hibernateTimer)
      this.hibernateTimer = null
    }
    for (const tab of this.tabs.values()) {
      if (tab.view) {
        this.hostWindow.contentView.removeChildView(tab.view)
        tab.view.webContents.close()
        tab.view = null
      }
    }
    this.tabs.clear()
  }

  private ensureView(tab: InternalTab): WebContentsView {
    if (tab.view) return tab.view

    const view = new WebContentsView({
      webPreferences: {
        partition: BROWSER_PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    view.setVisible(false)
    this.hostWindow.contentView.addChildView(view)

    view.webContents.on('page-title-updated', (_event, title) => {
      tab.title = title
      this.emitTabsChanged()
    })

    view.webContents.on('did-start-loading', () => {
      tab.isLoading = true
      this.emitTabsChanged()
    })

    view.webContents.on('did-stop-loading', () => {
      tab.isLoading = false
      tab.url = view.webContents.getURL() || tab.url
      this.emitTabsChanged()
    })

    view.webContents.on('did-navigate-in-page', (_event, url) => {
      tab.url = url
      this.emitTabsChanged()
    })

    // Intercept target="_blank" / window.open (e.g. Bilibili video cards)
    // and open them inside the built-in tab manager so the Sniffer stays available.
    view.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) {
        this.createTab(url)
      }
      return { action: 'deny' }
    })

    void view.webContents.loadURL(tab.url)
    tab.view = view
    return view
  }

  private hibernateIdleTabs(): void {
    const now = Date.now()
    let changed = false

    for (const tab of this.tabs.values()) {
      if (tab.id === this.activeTabId || !tab.view) continue
      if (tab.view.webContents.isCurrentlyAudible()) continue
      if (now - tab.lastActiveAt >= IDLE_HIBERNATE_MS) {
        tab.url = tab.view.webContents.getURL() || tab.url
        this.hostWindow.contentView.removeChildView(tab.view)
        tab.view.webContents.close()
        tab.view = null
        changed = true
      }
    }

    if (changed) {
      this.emitTabsChanged()
    }
  }

  private toSummary(tab: InternalTab): BrowserTabSummary {
    return {
      id: tab.id,
      url: tab.url,
      title: tab.title,
      isActive: tab.id === this.activeTabId,
      hibernated: tab.view === null,
      isLoading: tab.isLoading
    }
  }

  private emitTabsChanged(): void {
    this.onTabsChanged?.(this.listTabs())
  }
}
