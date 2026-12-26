export type DownloadProtocol =
  | 'http'
  | 'magnet'
  | 'torrent'
  | 'video'
  | 'hls'
  | 'dash'
  | 'cloud'

export type DownloadEngineId = 'aria2c' | 'yt-dlp' | 'n-m3u8dl-re' | 'bbdown' | 'mega-stream'

export type DownloadStatus =
  | 'queued'
  | 'resolving'
  | 'downloading'
  | 'refreshing'
  | 'paused'
  | 'merging'
  | 'completed'
  | 'error'
  | 'deleted'

export interface ResolverMeta {
  resolverId: string
  resolverName: string
  shareUrl: string
  password?: string
  fileId: string
  refreshRetries: number
  maxRefreshRetries: number
}

export interface DownloadTask {
  id: string
  title: string
  url: string
  saveDir: string
  filename: string
  protocol: DownloadProtocol
  engine: DownloadEngineId
  status: DownloadStatus
  progress: number // 0 to 1
  totalBytes: number
  downloadedBytes: number
  speedBytesPerSec: number
  etaSeconds: number | null
  connections: number
  mimeType?: string
  statusMessage?: string
  errorMessage?: string
  createdAt: number
  updatedAt: number
  resolverMeta?: ResolverMeta
}

export type OutputFormat = 'mp4' | 'mkv' | 'm4a' | 'mp3' | 'original'

export interface CreateTaskPayload {
  url: string
  saveDir?: string
  title?: string
  filename?: string
  headers?: Record<string, string>
  protocol?: DownloadProtocol
  split?: number
  outputFormat?: OutputFormat
  useBrowserCookies?: boolean
  resolverMeta?: ResolverMeta
}

export interface SniffedMediaItem {
  id: string
  tabId: string
  url: string
  pageUrl?: string
  title: string
  sourceType: 'network' | 'spa-ytdlp'
  mediaKind?: 'dash-video' | 'dash-audio' | 'stream' | 'file'
  mimeType: string
  resolution?: string
  codec?: string
  sizeBytes?: number
  hasAudio: boolean
  isDrmProtected: boolean
  drmScheme?: string
  headers: Record<string, string>
  capturedAt: number
}

export interface CloudFileNode {
  id: string
  name: string
  isDir: boolean
  sizeBytes: number
  path: string
  childrenLoaded: boolean
  children?: CloudFileNode[]
}

export interface ParsedShareText {
  rawText: string
  url: string | null
  password: string | null
  providerHint: string | null
  providerName: string | null
}

export type ThemeMode = 'system' | 'light' | 'dark'
export type ColorSourceMode = 'system' | 'custom' | 'cover'

export type ProxyMode = 'system' | 'direct' | 'custom'

export interface AppSettings {
  themeMode: ThemeMode
  colorSource: ColorSourceMode
  seedColorHex: string
  defaultSaveDir: string
  maxConcurrentDownloads: number
  defaultDownloadThreads: number
  globalSpeedLimitBps: number
  hasCompletedOnboarding: boolean
  // Advanced settings
  proxyMode: ProxyMode
  proxyUrl: string
  directDomesticDomains: boolean
  customUserAgent: string
  filenameTemplate: string
  ytdlpPoToken: string
  clipboardWatchEnabled: boolean
  postHookEnabled: boolean
  postHookAcknowledgedRisk: boolean
  postHookScriptPath: string
}

export type ManagedBinaryName =
  | 'aria2c'
  | 'yt-dlp'
  | 'deno'
  | 'N_m3u8DL-RE'
  | 'ffmpeg'
  | 'BBDown'

export interface BinaryInfo {
  name: ManagedBinaryName
  resolvedPath: string | null
  source: 'bundled' | 'managed' | 'homebrew' | 'system' | 'missing'
  bundledCore: boolean
  description: string
}

export type NavSection =
  | 'all'
  | 'downloading'
  | 'completed'
  | 'browser'
  | 'cloud'
  | 'trash'
  | 'settings'

export interface OverlayStatePayload {
  hasModal: boolean
  hasDrawer: boolean
  drawerWidth: number
}

export interface AppInfo {
  name: string
  version: string
  platform: string
  arch: string
  isDarkMode: boolean
}

export interface ViewBoundsPayload {
  x: number
  y: number
  width: number
  height: number
}

export interface BrowserTabInfo {
  id: string
  url: string
  title: string
  isActive: boolean
  hibernated: boolean
  isLoading: boolean
}

export interface OmniElectronAPI {
  getAppInfo(): Promise<AppInfo>
  getSettings(): Promise<AppSettings>
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>
  probeBinaries(): Promise<BinaryInfo[]>
  listTasks(): Promise<DownloadTask[]>
  createTask(payload: CreateTaskPayload): Promise<DownloadTask>
  pauseTask(taskId: string): Promise<DownloadTask | null>
  resumeTask(taskId: string): Promise<DownloadTask | null>
  removeTask(taskId: string): Promise<void>
  showTaskInFolder(saveDir: string, filename: string): void
  listSniffedMedia(): Promise<SniffedMediaItem[]>
  parseShareText(rawText: string): Promise<ParsedShareText>
  listCloudFiles(url: string, password?: string): Promise<CloudFileNode[]>
  setBrowserBounds(bounds: ViewBoundsPayload): void
  setBrowserVisible(visible: boolean): void
  reportOverlayState(payload: OverlayStatePayload): Promise<string | null>
  listBrowserTabs(): Promise<BrowserTabInfo[]>
  createBrowserTab(url?: string): Promise<BrowserTabInfo>
  activateBrowserTab(tabId: string): void
  navigateBrowserTab(tabId: string, url: string): void
  closeBrowserTab(tabId: string): void
  onBrowserTabsChanged(callback: (tabs: BrowserTabInfo[]) => void): () => void
  onSnifferUpdated(callback: (items: SniffedMediaItem[]) => void): () => void
  onProgressBatch(callback: (tasks: DownloadTask[]) => void): () => void
}
