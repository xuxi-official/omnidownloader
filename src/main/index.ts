import { app, BrowserWindow, ipcMain, nativeTheme, powerSaveBlocker, shell } from 'electron'
import { join } from 'node:path'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import type {
  AppSettings,
  CreateTaskPayload,
  DownloadTask,
  OverlayStatePayload
} from '@shared/types'
import { binaryManager } from './binaries/binary-manager'
import { BrowserBoundsManager, type ViewBounds } from './browser/bounds-manager'
import { MediaSnifferEngine } from './browser/sniffer-engine'
import { BrowserTabManager } from './browser/tab-manager'
import { createDefaultResolverHost } from './resolvers'
import { shareTextParser } from './resolvers/share-text-parser'
import { browserAuthBridge } from './resolvers/browser-auth-bridge'
import { AppDatabase } from './core/db'
import { DownloadOrchestrator } from './core/download-orchestrator'
import { processRegistry } from './core/process-registry'
import { CompanionBridgeServer } from './macos/companion-server'
import { ClipboardWatcher, MacTrayManager } from './macos/system-integration'

let mainWindow: BrowserWindow | null = null
let db: AppDatabase | null = null
let orchestrator: DownloadOrchestrator | null = null
let boundsManager: BrowserBoundsManager | null = null
let snifferEngine: MediaSnifferEngine | null = null
let tabManager: BrowserTabManager | null = null
let trayManager: MacTrayManager | null = null
let clipboardWatcher: ClipboardWatcher | null = null
let companionServer: CompanionBridgeServer | null = null
let powerBlockerId: number | null = null

const defaultSettings: AppSettings = {
  themeMode: 'system',
  colorSource: 'system',
  seedColorHex: '#3B65B0',
  defaultSaveDir: join(app.getPath('downloads'), 'OmniDownloader'),
  maxConcurrentDownloads: 5,
  defaultDownloadThreads: 16,
  globalSpeedLimitBps: 0,
  hasCompletedOnboarding: false,
  proxyMode: 'system',
  proxyUrl: '',
  directDomesticDomains: true,
  customUserAgent: '',
  filenameTemplate: '%(title)s.%(ext)s',
  ytdlpPoToken: '',
  clipboardWatchEnabled: true,
  postHookEnabled: false,
  postHookAcknowledgedRisk: false,
  postHookScriptPath: ''
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 20 },
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#111318' : '#f9f9ff',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  boundsManager = new BrowserBoundsManager()
  snifferEngine = new MediaSnifferEngine()
  snifferEngine.setUpdateListener((items) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.SNIFFER_UPDATED, items)
    }
  })

  tabManager = new BrowserTabManager(mainWindow, boundsManager, snifferEngine)
  tabManager.setTabsChangedListener((tabs) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.BROWSER_TABS_CHANGED, tabs)
    }
  })
}

const resolverHost = createDefaultResolverHost()

function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    isDarkMode: nativeTheme.shouldUseDarkColors
  }))

  ipcMain.handle(IPC_CHANNELS.APP_GET_SETTINGS, () => {
    return db ? db.loadSettings(defaultSettings) : defaultSettings
  })

  ipcMain.handle(
    IPC_CHANNELS.APP_UPDATE_SETTINGS,
    (_event, patch: Partial<AppSettings>): AppSettings => {
      const current = db ? db.loadSettings(defaultSettings) : defaultSettings
      const next = { ...current, ...patch }
      db?.saveSettings(next)
      return next
    }
  )

  ipcMain.handle(IPC_CHANNELS.BINARIES_PROBE, () => {
    return binaryManager.probeAll()
  })

  ipcMain.handle(IPC_CHANNELS.TASKS_LIST, () => orchestrator?.listTasks() ?? [])

  ipcMain.handle(IPC_CHANNELS.TASKS_CREATE, async (_event, payload: CreateTaskPayload) => {
    if (!orchestrator) throw new Error('Orchestrator not initialized')
    const settings = db ? db.loadSettings(defaultSettings) : defaultSettings
    const cookieLines =
      payload.useBrowserCookies && snifferEngine && tabManager
        ? await snifferEngine
            .exportCookiesForUrl(tabManager.getBrowserSession(), payload.url)
            .catch(() => undefined)
        : undefined
    const effectiveSplit =
      payload.split ??
      (payload.protocol === 'cloud'
        ? Math.min(8, settings.defaultDownloadThreads)
        : settings.defaultDownloadThreads)
    const DOMESTIC_RE =
      /(?:^|\.)(bilibili\.com|b23\.tv|douyin\.com|iqiyi\.com|youku\.com|v\.qq\.com|weibo\.com|ixigua\.com)$/i
    let isDomestic = false
    try {
      isDomestic = DOMESTIC_RE.test(new URL(payload.url).hostname)
    } catch {
      isDomestic = false
    }
    const forceDirect =
      settings.proxyMode === 'direct' || (settings.directDomesticDomains && isDomestic)
    const proxyUrl =
      !forceDirect && settings.proxyMode === 'custom' && settings.proxyUrl.trim()
        ? settings.proxyUrl.trim()
        : undefined
    return orchestrator.createTask({
      url: payload.url,
      saveDir: payload.saveDir?.trim() || settings.defaultSaveDir,
      title: payload.title,
      filename: payload.filename ?? (payload.protocol === 'video' ? settings.filenameTemplate || undefined : undefined),
      headers: payload.headers,
      protocol: payload.protocol,
      split: Math.max(1, Math.min(64, Math.round(effectiveSplit))),
      maxSpeedBps: settings.globalSpeedLimitBps > 0 ? settings.globalSpeedLimitBps : undefined,
      outputFormat: payload.outputFormat,
      proxyUrl,
      forceDirect,
      userAgent: settings.customUserAgent.trim() || undefined,
      poToken: settings.ytdlpPoToken.trim() || undefined,
      cookieLines,
      resolverMeta: payload.resolverMeta
    })
  })

  ipcMain.handle(IPC_CHANNELS.TASKS_PAUSE, (_event, taskId: string) => {
    return orchestrator?.pauseTask(taskId) ?? null
  })

  ipcMain.handle(IPC_CHANNELS.TASKS_RESUME, (_event, taskId: string) => {
    return orchestrator?.resumeTask(taskId) ?? null
  })

  ipcMain.handle(IPC_CHANNELS.TASKS_REMOVE, (_event, taskId: string) => {
    return orchestrator?.removeTask(taskId)
  })

  ipcMain.on(IPC_CHANNELS.TASKS_SHOW_IN_FOLDER, (_event, saveDir: string, filename: string) => {
    const fullPath = join(saveDir, filename)
    shell.showItemInFolder(fullPath)
  })

  ipcMain.handle(IPC_CHANNELS.SNIFFER_LIST, () => snifferEngine?.list() ?? [])

  ipcMain.handle(IPC_CHANNELS.RESOLVER_PARSE_TEXT, (_event, rawText: string) => {
    return shareTextParser.parse(rawText)
  })

  ipcMain.handle(
    IPC_CHANNELS.RESOLVER_LIST_FILES,
    async (_event, url: string, password?: string) => {
      const matched = resolverHost.match(url)
      if (!matched) return []
      const authContext = await browserAuthBridge.buildAuthContext(matched.url)
      return matched.resolver.listFiles(matched.url, password ?? matched.password, authContext)
    }
  )

  ipcMain.on(IPC_CHANNELS.BROWSER_SET_BOUNDS, (_event, bounds: ViewBounds) => {
    boundsManager?.updateBounds(bounds)
  })

  ipcMain.on(IPC_CHANNELS.BROWSER_SET_VISIBLE, (_event, visible: boolean) => {
    boundsManager?.setBrowserSectionVisible(visible)
  })

  ipcMain.handle(
    IPC_CHANNELS.BROWSER_OVERLAY_STATE,
    (_event, payload: OverlayStatePayload): Promise<string | null> => {
      if (!boundsManager) return Promise.resolve(null)
      return boundsManager.updateOverlayState(payload)
    }
  )

  ipcMain.handle(IPC_CHANNELS.BROWSER_TAB_LIST, () => {
    return tabManager?.listTabs() ?? []
  })

  ipcMain.handle(IPC_CHANNELS.BROWSER_TAB_CREATE, (_event, url?: string) => {
    if (!tabManager) throw new Error('BrowserTabManager not initialized')
    return tabManager.createTab(url)
  })

  ipcMain.on(IPC_CHANNELS.BROWSER_TAB_ACTIVATE, (_event, tabId: string) => {
    tabManager?.activateTab(tabId)
  })

  ipcMain.on(IPC_CHANNELS.BROWSER_TAB_NAVIGATE, (_event, tabId: string, url: string) => {
    tabManager?.navigateTab(tabId, url)
  })

  ipcMain.on(IPC_CHANNELS.BROWSER_TAB_CLOSE, (_event, tabId: string) => {
    tabManager?.closeTab(tabId)
  })
}

function bootstrapCoreServices(): void {
  const dbPath = join(app.getPath('userData'), 'omnidownloader.db')
  db = new AppDatabase(dbPath)
  orchestrator = new DownloadOrchestrator(
    db,
    (batch: DownloadTask[]) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.TASKS_PROGRESS_BATCH, batch)
      }
    },
    {
      acquire: () => {
        if (powerBlockerId === null || !powerSaveBlocker.isStarted(powerBlockerId)) {
          powerBlockerId = powerSaveBlocker.start('prevent-app-suspension')
        }
      },
      release: () => {
        if (powerBlockerId !== null && powerSaveBlocker.isStarted(powerBlockerId)) {
          powerSaveBlocker.stop(powerBlockerId)
          powerBlockerId = null
        }
      }
    }
  )
}

app.whenReady().then(() => {
  bootstrapCoreServices()
  registerIpcHandlers()
  createWindow()

  trayManager = new MacTrayManager()
  trayManager.init(
    () => {
      mainWindow?.show()
      mainWindow?.focus()
    },
    () => app.quit()
  )

  clipboardWatcher = new ClipboardWatcher(() => {
    // Future: emit clipboard suggestion toast to renderer
  })
  clipboardWatcher.start()

  companionServer = new CompanionBridgeServer(async (payload) => {
    if (!orchestrator) return
    const settings = db ? db.loadSettings(defaultSettings) : defaultSettings
    await orchestrator.createTask({
      url: payload.url,
      filename: payload.filename,
      headers: payload.headers,
      saveDir: settings.defaultSaveDir
    })
  })
  companionServer.start()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  clipboardWatcher?.stop()
  companionServer?.stop()
  trayManager?.dispose()
  tabManager?.dispose()
  orchestrator?.dispose()
  void processRegistry.shutdownAll(3000)
  db?.close()
})

process.on('uncaughtException', (error) => {
  console.error('[OmniDownloader] Uncaught exception:', error)
  void processRegistry.shutdownAll(3000)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
