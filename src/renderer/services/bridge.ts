import type {
  AppSettings,
  BinaryInfo,
  BrowserTabInfo,
  CloudFileNode,
  CreateTaskPayload,
  DownloadTask,
  OmniElectronAPI,
  OverlayStatePayload,
  ParsedShareText,
  SniffedMediaItem,
  ViewBoundsPayload
} from '@shared/types'
import { DEFAULT_SEED_HEX } from '../design-system/hct'
import { parseShareTextQuick } from './share-parser-preview'

const DEFAULT_FALLBACK_SETTINGS: AppSettings = {
  themeMode: 'system',
  colorSource: 'system',
  seedColorHex: DEFAULT_SEED_HEX,
  defaultSaveDir: '~/Downloads/OmniDownloader',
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

class FallbackBrowserBridge implements OmniElectronAPI {
  private settings: AppSettings = { ...DEFAULT_FALLBACK_SETTINGS }

  async getAppInfo() {
    return {
      name: 'OmniDownloader',
      version: '0.1.0',
      platform: 'darwin',
      arch: 'arm64',
      isDarkMode: window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
    }
  }

  async getSettings(): Promise<AppSettings> {
    return { ...this.settings }
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    this.settings = { ...this.settings, ...patch }
    return { ...this.settings }
  }

  async probeBinaries(): Promise<BinaryInfo[]> {
    return []
  }

  async listTasks(): Promise<DownloadTask[]> {
    return []
  }

  async createTask(payload: CreateTaskPayload): Promise<DownloadTask> {
    const now = Date.now()
    return {
      id: `task-${now}`,
      title: payload.title ?? payload.url,
      url: payload.url,
      saveDir: payload.saveDir ?? this.settings.defaultSaveDir,
      filename: payload.filename ?? 'download',
      protocol: payload.protocol ?? 'http',
      engine: 'aria2c',
      status: 'queued',
      progress: 0,
      totalBytes: 0,
      downloadedBytes: 0,
      speedBytesPerSec: 0,
      etaSeconds: null,
      connections: 0,
      createdAt: now,
      updatedAt: now
    }
  }

  async pauseTask(_taskId: string): Promise<DownloadTask | null> {
    return null
  }

  async resumeTask(_taskId: string): Promise<DownloadTask | null> {
    return null
  }

  async removeTask(_taskId: string): Promise<void> {
    return undefined
  }

  showTaskInFolder(_saveDir: string, _filename: string): void {
    // No-op outside Electron
  }

  async listSniffedMedia(): Promise<SniffedMediaItem[]> {
    return []
  }

  async parseShareText(rawText: string): Promise<ParsedShareText> {
    return parseShareTextQuick(rawText)
  }

  async listCloudFiles(_url: string): Promise<CloudFileNode[]> {
    return []
  }

  setBrowserBounds(_bounds: ViewBoundsPayload): void {
    // No-op outside Electron
  }

  setBrowserVisible(_visible: boolean): void {
    // No-op outside Electron
  }

  async reportOverlayState(_payload: OverlayStatePayload): Promise<string | null> {
    return null
  }

  async listBrowserTabs(): Promise<BrowserTabInfo[]> {
    return []
  }

  async createBrowserTab(url = 'https://www.bilibili.com'): Promise<BrowserTabInfo> {
    return {
      id: `tab-${Date.now()}`,
      url,
      title: url,
      isActive: true,
      hibernated: false,
      isLoading: false
    }
  }

  activateBrowserTab(_tabId: string): void {
    // No-op outside Electron
  }

  navigateBrowserTab(_tabId: string, _url: string): void {
    // No-op outside Electron
  }

  closeBrowserTab(_tabId: string): void {
    // No-op outside Electron
  }

  onBrowserTabsChanged(_callback: (tabs: BrowserTabInfo[]) => void): () => void {
    return () => undefined
  }

  onSnifferUpdated(_callback: (items: SniffedMediaItem[]) => void): () => void {
    return () => undefined
  }

  onProgressBatch(_callback: (tasks: DownloadTask[]) => void): () => void {
    return () => undefined
  }
}

export const isElectronRuntime = (): boolean => Boolean(window.electronAPI)

export const bridge: OmniElectronAPI = window.electronAPI ?? new FallbackBrowserBridge()
