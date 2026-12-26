import { create } from 'zustand'
import type {
  AppSettings,
  CreateTaskPayload,
  DownloadProtocol,
  DownloadTask,
  NavSection,
  SniffedMediaItem,
  ThemeMode
} from '@shared/types'
import { DEFAULT_SEED_HEX, applyM3Theme } from '../design-system/hct'
import { bridge } from '../services/bridge'

interface AppState {
  activeSection: NavSection
  sidebarCollapsed: boolean
  isDark: boolean
  themeMode: ThemeMode
  seedColorHex: string
  protocolFilter: DownloadProtocol | 'all'
  searchQuery: string
  extractedPwd: string | null
  extractedProvider: string | null
  tasks: DownloadTask[]
  sniffedItems: SniffedMediaItem[]
  snifferOpen: boolean
  onboardingOpen: boolean
  settings: AppSettings

  setActiveSection: (section: NavSection) => void
  toggleSidebar: () => void
  setDarkMode: (dark: boolean) => void
  setSeedColor: (hex: string) => void
  setProtocolFilter: (filter: DownloadProtocol | 'all') => void
  setSearchInput: (query: string, pwd?: string | null, provider?: string | null) => void
  clearExtractedChip: () => void
  createTask: (payload: CreateTaskPayload) => Promise<DownloadTask>
  toggleTaskPause: (taskId: string) => Promise<void>
  removeTask: (taskId: string) => Promise<void>
  pauseAllTasks: () => Promise<void>
  resumeAllTasks: () => Promise<void>
  toggleSnifferDrawer: () => void
  setOnboardingOpen: (open: boolean) => void
  completeOnboarding: () => Promise<void>
  updateDefaultSaveDir: (dir: string) => Promise<void>
  updateDefaultDownloadThreads: (threads: number) => Promise<void>
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
  bootstrap: () => Promise<void>
}

export const useAppStore = create<AppState>((set, get) => ({
  activeSection: 'all',
  sidebarCollapsed: false,
  isDark: false,
  themeMode: 'light',
  seedColorHex: DEFAULT_SEED_HEX,
  protocolFilter: 'all',
  searchQuery: '',
  extractedPwd: null,
  extractedProvider: null,
  tasks: [],
  sniffedItems: [],
  snifferOpen: false,
  onboardingOpen: false,
  settings: {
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
  },

  setActiveSection: (activeSection) => set({ activeSection }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  setDarkMode: (isDark) => {
    const seed = get().seedColorHex
    applyM3Theme(seed, isDark)
    set({ isDark, themeMode: isDark ? 'dark' : 'light' })
  },

  setSeedColor: (seedColorHex) => {
    applyM3Theme(seedColorHex, get().isDark)
    set({ seedColorHex })
  },

  setProtocolFilter: (protocolFilter) => set({ protocolFilter }),

  setSearchInput: (searchQuery, pwd = null, provider = null) =>
    set({
      searchQuery,
      extractedPwd: pwd,
      extractedProvider: provider
    }),

  clearExtractedChip: () => set({ extractedPwd: null, extractedProvider: null }),

  createTask: async (payload) => {
    const created = await bridge.createTask(payload)
    set((state) => ({
      tasks: [created, ...state.tasks.filter((t) => t.id !== created.id)]
    }))
    return created
  },

  toggleTaskPause: async (taskId) => {
    const target = get().tasks.find((t) => t.id === taskId)
    if (!target) return
    const updated =
      target.status === 'downloading'
        ? await bridge.pauseTask(taskId)
        : await bridge.resumeTask(taskId)
    if (updated) {
      set((state) => ({
        tasks: state.tasks.map((t) => (t.id === taskId ? updated : t))
      }))
    }
  },

  removeTask: async (taskId) => {
    await bridge.removeTask(taskId)
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== taskId)
    }))
  },

  pauseAllTasks: async () => {
    const active = get().tasks.filter((t) => t.status === 'downloading')
    for (const t of active) {
      await get().toggleTaskPause(t.id)
    }
  },

  resumeAllTasks: async () => {
    const paused = get().tasks.filter((t) => t.status === 'paused')
    for (const t of paused) {
      await get().toggleTaskPause(t.id)
    }
  },

  toggleSnifferDrawer: () => {
    const next = !get().snifferOpen
    set({ snifferOpen: next })
    void bridge.reportOverlayState({
      hasModal: false,
      hasDrawer: next,
      drawerWidth: next ? 340 : 0
    })
  },

  setOnboardingOpen: (onboardingOpen) => set({ onboardingOpen }),

  completeOnboarding: async () => {
    const next = await bridge.updateSettings({ hasCompletedOnboarding: true })
    set({ settings: next, onboardingOpen: false })
  },

  updateDefaultSaveDir: async (defaultSaveDir) => {
    const next = await bridge.updateSettings({ defaultSaveDir })
    set({ settings: next })
  },

  updateDefaultDownloadThreads: async (threads) => {
    const clamped = Math.max(1, Math.min(64, Math.round(threads)))
    const next = await bridge.updateSettings({ defaultDownloadThreads: clamped })
    set({ settings: next })
  },

  updateSettings: async (patch) => {
    const next = await bridge.updateSettings(patch)
    set({ settings: next })
  },

  bootstrap: async () => {
    const [settings, tasks, sniffedItems] = await Promise.all([
      bridge.getSettings(),
      bridge.listTasks(),
      bridge.listSniffedMedia()
    ])
    const isDark =
      settings.themeMode === 'dark' ||
      (settings.themeMode === 'system' &&
        (window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false))
    applyM3Theme(settings.seedColorHex, isDark)
    bridge.onSnifferUpdated((nextItems) => {
      set({ sniffedItems: nextItems })
    })

    bridge.onProgressBatch((batch) => {
      set((state) => {
        const map = new Map(state.tasks.map((t) => [t.id, t]))
        for (const updated of batch) {
          map.set(updated.id, updated)
        }
        return { tasks: Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt) }
      })
    })

    set({
      settings,
      seedColorHex: settings.seedColorHex,
      isDark,
      themeMode: settings.themeMode,
      onboardingOpen: !settings.hasCompletedOnboarding,
      tasks,
      sniffedItems
    })
  }
}))
