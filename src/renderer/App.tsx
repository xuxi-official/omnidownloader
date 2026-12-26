import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  CheckCircle2,
  Cloud,
  Download,
  FolderOpen,
  Globe,
  HardDrive,
  HelpCircle,
  KeyRound,
  Layers,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2
} from 'lucide-react'
import type { DownloadProtocol, DownloadTask, NavSection, OutputFormat } from '@shared/types'
import {
  ConnectedButtonGroup,
  ExpressiveButton,
  FilterChip,
  InputChip,
  ShapeMorphingLoader,
  SplitButton,
  WavyLinearProgress
} from './design-system/components'
import { PRESET_SEEDS } from './design-system/hct'
import { SPRING_EFFECTS_DEFAULT, SPRING_SPATIAL_DEFAULT, SPRING_SPATIAL_FAST } from './design-system/motion'
import { BrowserWorkspace } from './features/browser/BrowserWorkspace'
import { CloudDrivePanel } from './features/cloud-drive/CloudDrivePanel'
import { OnboardingModal } from './features/onboarding/OnboardingModal'
import { AdvancedSettingsPanel } from './features/settings/AdvancedSettingsPanel'
import { bridge } from './services/bridge'
import { parseShareTextQuick } from './services/share-parser-preview'
import { useAppStore } from './stores/useAppStore'

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / 1024 ** idx
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[idx]}`
}

function formatEta(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '--:--'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

interface NavItem {
  id: NavSection
  label: string
  icon: ReactNode
}

const NAV_ITEMS: NavItem[] = [
  { id: 'all', label: '全部任务', icon: <Layers size={18} /> },
  { id: 'downloading', label: '下载中', icon: <Download size={18} /> },
  { id: 'completed', label: '已完成', icon: <CheckCircle2 size={18} /> },
  { id: 'browser', label: '内置浏览器', icon: <Globe size={18} /> },
  { id: 'cloud', label: '网盘解析', icon: <Cloud size={18} /> },
  { id: 'trash', label: '回收站', icon: <Trash2 size={18} /> },
  { id: 'settings', label: '设置', icon: <Settings size={18} /> }
]

const PROTOCOL_CHIPS: Array<{ id: DownloadProtocol | 'all'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'video', label: '视频' },
  { id: 'cloud', label: '网盘' },
  { id: 'magnet', label: 'BT/磁力' },
  { id: 'dash', label: 'HLS/DASH' }
]

function TaskCard({
  task,
  onTogglePause,
  onRemove
}: {
  task: DownloadTask
  onTogglePause: (id: string) => void
  onRemove: (id: string) => void
}) {
  const isActive = task.status === 'downloading'
  const isRefreshing = task.status === 'refreshing' || task.status === 'resolving'
  const isError = task.status === 'error'

  const statusLabel = isActive
    ? `${formatBytes(task.speedBytesPerSec)}/s`
    : task.status === 'completed'
      ? '已完成'
      : task.status === 'paused'
        ? '已暂停'
        : isError
          ? '下载失败'
          : task.status === 'merging'
            ? '合并封装中'
            : task.status === 'queued'
              ? '排队中'
              : '续链中'

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SPATIAL_DEFAULT}
      className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] flex flex-col gap-3"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-[8px] text-[11px] font-semibold uppercase bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
              {task.engine}
            </span>
            <h3 className="text-[14px] font-semibold truncate text-[var(--md-sys-color-on-surface)]">
              {task.title}
            </h3>
          </div>
          <p className="text-[12px] mt-1 truncate text-[var(--md-sys-color-on-surface-variant)]">
            {isError && task.errorMessage ? task.errorMessage : `${task.saveDir}/${task.filename}`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right tabular-nums mr-1">
            <div
              className={`text-[14px] font-semibold ${
                isError ? 'text-[var(--md-sys-color-error)]' : 'text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              {statusLabel}
            </div>
            <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              {formatBytes(task.downloadedBytes)} / {formatBytes(task.totalBytes)}
              {isActive && ` · 剩余 ${formatEta(task.etaSeconds)}`}
            </div>
          </div>

          {task.status === 'completed' && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={SPRING_SPATIAL_FAST}
              onClick={() => bridge.showTaskInFolder(task.saveDir, task.filename)}
              aria-label="在访达中显示"
              title="在访达中显示"
              className="h-9 w-9 rounded-full inline-flex items-center justify-center cursor-pointer bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]"
            >
              <FolderOpen size={15} />
            </motion.button>
          )}

          {(task.status === 'downloading' || task.status === 'paused') && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={SPRING_SPATIAL_FAST}
              onClick={() => onTogglePause(task.id)}
              aria-label={isActive ? '暂停' : '继续'}
              className="h-9 w-9 rounded-full inline-flex items-center justify-center cursor-pointer bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
            >
              {isActive ? <Pause size={16} /> : <Play size={16} />}
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SPATIAL_FAST}
            onClick={() => onRemove(task.id)}
            aria-label="删除任务"
            className="h-9 w-9 rounded-full inline-flex items-center justify-center cursor-pointer text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-on-error-container)]"
          >
            <Trash2 size={15} />
          </motion.button>
        </div>
      </div>

      {isRefreshing ? (
        <div className="flex items-center justify-between pt-1">
          <ShapeMorphingLoader
            size={20}
            label={task.statusMessage ?? '正在自动续期直链…'}
          />
          <span className="tabular-nums text-[12px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
            {Math.round(task.progress * 100)}%
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <WavyLinearProgress value={task.progress} active={isActive} />
          <span className="tabular-nums text-[12px] font-semibold w-10 text-right text-[var(--md-sys-color-on-surface-variant)]">
            {Math.round(task.progress * 100)}%
          </span>
        </div>
      )}
    </motion.article>
  )
}

export function App() {
  const {
    activeSection,
    sidebarCollapsed,
    isDark,
    protocolFilter,
    searchQuery,
    extractedPwd,
    extractedProvider,
    tasks,
    sniffedItems,
    snifferOpen,
    onboardingOpen,
    seedColorHex,
    settings,
    setActiveSection,
    toggleSidebar,
    setDarkMode,
    setSeedColor,
    setProtocolFilter,
    setSearchInput,
    clearExtractedChip,
    createTask,
    toggleTaskPause,
    removeTask,
    pauseAllTasks,
    resumeAllTasks,
    toggleSnifferDrawer,
    setOnboardingOpen,
    updateDefaultSaveDir,
    updateDefaultDownloadThreads,
    bootstrap
  } = useAppStore()

  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const [newTaskUrl, setNewTaskUrl] = useState('')
  const [newTaskFormat, setNewTaskFormat] = useState<OutputFormat>('mp4')
  const [newTaskThreads, setNewTaskThreads] = useState<number>(settings.defaultDownloadThreads)
  const [settingsSaveDir, setSettingsSaveDir] = useState(settings.defaultSaveDir)

  useEffect(() => {
    setSettingsSaveDir(settings.defaultSaveDir)
  }, [settings.defaultSaveDir])

  useEffect(() => {
    setNewTaskThreads(settings.defaultDownloadThreads)
  }, [settings.defaultDownloadThreads])

  useEffect(() => {
    if (!newTaskOpen) return
    void bridge.reportOverlayState({ hasModal: true, hasDrawer: false, drawerWidth: 0 })
    return () => {
      void bridge.reportOverlayState({ hasModal: false, hasDrawer: false, drawerWidth: 0 })
    }
  }, [newTaskOpen])

  const handleCreateNewTask = async (): Promise<void> => {
    const trimmed = newTaskUrl.trim()
    if (!trimmed) return
    const parsed = parseShareTextQuick(trimmed)
    const targetUrl = parsed.url || trimmed
    await createTask({
      url: targetUrl,
      outputFormat: newTaskFormat,
      split: newTaskThreads,
      useBrowserCookies: true
    })
    setNewTaskUrl('')
    setNewTaskOpen(false)
    setActiveSection('downloading')
  }

  const handlePasteFromClipboard = async (): Promise<void> => {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (text) {
        setNewTaskUrl(text)
      }
    } catch {
      // Clipboard may require focus
    }
    setNewTaskOpen(true)
  }

  useEffect(() => {
    void bootstrap()
  }, [bootstrap])

  const totalSpeed = useMemo(
    () => tasks.reduce((sum, t) => sum + (t.status === 'downloading' ? t.speedBytesPerSec : 0), 0),
    [tasks]
  )

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (activeSection === 'downloading' && !['downloading', 'refreshing', 'resolving', 'queued'].includes(t.status)) {
        return false
      }
      if (activeSection === 'completed' && t.status !== 'completed') return false
      if (activeSection === 'cloud' && t.protocol !== 'cloud') return false
      if (activeSection === 'trash' && t.status !== 'deleted') return false
      if (protocolFilter !== 'all' && t.protocol !== protocolFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q)
      }
      return true
    })
  }, [tasks, activeSection, protocolFilter, searchQuery])

  const handleSearchChange = (value: string): void => {
    const parsed = parseShareTextQuick(value)
    setSearchInput(value, parsed.password, parsed.providerName)
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] overflow-hidden">
      {/* Top Expressive Search App Bar — reserves exact 78px macOS traffic light inset */}
      <header
        className="app-drag shrink-0 flex items-center gap-3 pr-4 bg-[var(--md-sys-color-surface-container)] border-b border-[var(--md-sys-color-outline-variant)]"
        style={{
          height: 'var(--app-topbar-height)',
          paddingLeft: 'var(--app-traffic-lights-inset)'
        }}
      >
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="切换侧边栏"
          className="app-no-drag h-9 w-9 rounded-full inline-flex items-center justify-center cursor-pointer text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] shrink-0"
        >
          {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>

        {/* Expressive Search / Share-Text Smart Bar */}
        <div className="app-no-drag flex-1 max-w-[680px] h-10 px-3 rounded-full bg-[var(--md-sys-color-surface-container-high)] flex items-center gap-2 focus-within:ring-2 focus-within:ring-[var(--md-sys-color-primary)]">
          <Search size={16} className="text-[var(--md-sys-color-on-surface-variant)] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="搜索任务，或粘贴网盘分享口令 / 链接 / 磁力链…"
            className="flex-1 min-w-0 bg-transparent text-[13px] outline-none text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]"
          />
          <AnimatePresence>
            {extractedPwd && (
              <InputChip
                icon={<KeyRound size={12} />}
                label={`${extractedProvider ? `${extractedProvider} · ` : ''}提取码: ${extractedPwd}`}
                onRemove={clearExtractedChip}
              />
            )}
          </AnimatePresence>
        </div>

        <div className="flex-1" />

        {/* Live throughput hero indicator */}
        <div className="app-no-drag flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] shrink-0">
          <HardDrive size={14} className="text-[var(--md-sys-color-primary)]" />
          <span className="tabular-nums text-[13px] font-semibold text-[var(--md-sys-color-on-surface)]">
            {formatBytes(totalSpeed)}/s
          </span>
        </div>

        <button
          type="button"
          onClick={() => setDarkMode(!isDark)}
          aria-label="切换明暗主题"
          className="app-no-drag h-9 w-9 rounded-full inline-flex items-center justify-center cursor-pointer text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] shrink-0"
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <ExpressiveButton size="sm" icon={<Plus size={15} />} onClick={() => setNewTaskOpen(true)}>
          新建任务
        </ExpressiveButton>
      </header>

      {/* Body: Navigation Rail + Main Surface */}
      <div className="flex-1 min-h-0 flex">
        <motion.aside
          initial={false}
          animate={{ width: sidebarCollapsed ? 72 : 216 }}
          transition={SPRING_SPATIAL_DEFAULT}
          className="shrink-0 flex flex-col gap-1 p-2.5 bg-[var(--md-sys-color-surface-container-low)] border-r border-[var(--md-sys-color-outline-variant)] overflow-hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id
            return (
              <motion.button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                whileTap={{ scale: 0.97 }}
                transition={SPRING_SPATIAL_FAST}
                className={`h-10 px-3 rounded-full flex items-center gap-3 text-[13px] font-medium cursor-pointer whitespace-nowrap overflow-hidden ${
                  active
                    ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'
                }`}
              >
                <span className="shrink-0 inline-flex">{item.icon}</span>
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </motion.button>
            )
          })}

          <div className="flex-1" />

          {!sidebarCollapsed && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="h-9 px-3 rounded-full flex items-center gap-2.5 text-[12px] font-medium cursor-pointer text-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] hover:brightness-95"
              >
                <HelpCircle size={15} />
                <span>新手引导与依赖检查</span>
              </button>
              <div className="rounded-[16px] p-3 bg-[var(--md-sys-color-surface-container)] text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                <div className="font-semibold text-[var(--md-sys-color-on-surface)]">
                  OmniDownloader
                </div>
                <div className="mt-0.5 tabular-nums">v0.1.0</div>
              </div>
            </div>
          )}
        </motion.aside>

        {/* Main workspace content */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col">
          {activeSection === 'browser' ? (
            <BrowserWorkspace
              sniffedItems={sniffedItems}
              snifferOpen={snifferOpen}
              onToggleSniffer={toggleSnifferDrawer}
            />
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto m3-scroll p-6">
              {activeSection === 'cloud' ? (
                <CloudDrivePanel />
              ) : activeSection === 'settings' ? (
                <div className="max-w-[720px] mx-auto flex flex-col gap-5">
                  <div>
                    <h1 className="text-[22px] font-semibold tracking-tight">设置</h1>
                    <p className="text-[13px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                      外观主题、默认保存目录与内置引擎自检
                    </p>
                  </div>

                  <div className="rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-4">
                    <div className="text-[14px] font-semibold">外观与 HCT 动态配色</div>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <ConnectedButtonGroup
                        items={[
                          { id: 'light', label: '浅色模式', active: !isDark, onClick: () => setDarkMode(false) },
                          { id: 'dark', label: '深色模式', active: isDark, onClick: () => setDarkMode(true) }
                        ]}
                      />
                      <div className="inline-flex items-center gap-2">
                        {PRESET_SEEDS.map((seed) => (
                          <button
                            key={seed.id}
                            type="button"
                            title={seed.label}
                            onClick={() => setSeedColor(seed.hex)}
                            className={`h-7 w-7 rounded-full cursor-pointer border-2 ${
                              seedColorHex === seed.hex
                                ? 'border-[var(--md-sys-color-on-surface)] scale-110'
                                : 'border-transparent opacity-80 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: seed.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-3">
                    <label className="text-[14px] font-semibold" htmlFor="settings-save-dir">
                      默认下载目录
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        id="settings-save-dir"
                        type="text"
                        value={settingsSaveDir}
                        onChange={(e) => setSettingsSaveDir(e.target.value)}
                        className="flex-1 h-10 px-4 rounded-full text-[13px] outline-none bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
                      />
                      <ExpressiveButton
                        size="sm"
                        onClick={() => void updateDefaultSaveDir(settingsSaveDir.trim() || settings.defaultSaveDir)}
                      >
                        保存路径
                      </ExpressiveButton>
                    </div>
                  </div>

                  <div className="rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[14px] font-semibold">默认下载线程数</div>
                        <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                          适用于 HTTP/FTP、视频分片与 HLS/DASH（网盘默认自动限制 4–8 线程防风控）
                        </p>
                      </div>
                      <span className="tabular-nums text-[15px] font-semibold text-[var(--md-sys-color-primary)]">
                        {settings.defaultDownloadThreads} 线程
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {[4, 8, 16, 32, 64].map((count) => (
                        <FilterChip
                          key={count}
                          label={`${count} 线程`}
                          selected={settings.defaultDownloadThreads === count}
                          onClick={() => void updateDefaultDownloadThreads(count)}
                        />
                      ))}
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={64}
                      value={settings.defaultDownloadThreads}
                      onChange={(e) => void updateDefaultDownloadThreads(Number(e.target.value))}
                      className="w-full accent-[var(--md-sys-color-primary)]"
                    />
                  </div>

                  <AdvancedSettingsPanel />

                  <div className="rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container)] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[14px] font-semibold">内置引擎完整性自检</div>
                      <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                        查看内置的 aria2c、ffmpeg、yt-dlp、deno、N_m3u8DL-RE、BBDown 状态
                      </p>
                    </div>
                    <ExpressiveButton size="sm" variant="tonal" onClick={() => setOnboardingOpen(true)}>
                      打开自检引导
                    </ExpressiveButton>
                  </div>
                </div>
              ) : (
                <div className="max-w-[960px] mx-auto flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="text-[22px] font-semibold tracking-tight">
                        {NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? '全部任务'}
                      </h1>
                      <p className="text-[13px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                        管理你的高速下载队列、视频流与网盘任务
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <ConnectedButtonGroup
                        items={[
                          { id: 'start', label: '全部开始', icon: <Play size={14} />, onClick: () => void resumeAllTasks() },
                          { id: 'pause', label: '全部暂停', icon: <Pause size={14} />, onClick: () => void pauseAllTasks() }
                        ]}
                      />
                      <SplitButton
                        label="粘贴链接"
                        icon={<Download size={15} />}
                        onPrimaryClick={() => void handlePasteFromClipboard()}
                        options={[
                          { id: 'new', label: '手动输入下载链接', onSelect: () => setNewTaskOpen(true) },
                          { id: 'cloud', label: '前往网盘口令解析', onSelect: () => setActiveSection('cloud') }
                        ]}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {PROTOCOL_CHIPS.map((chip) => (
                      <FilterChip
                        key={chip.id}
                        label={chip.label}
                        selected={protocolFilter === chip.id}
                        onClick={() => setProtocolFilter(chip.id)}
                      />
                    ))}
                  </div>

                  <div className="flex flex-col gap-3">
                    {filteredTasks.length === 0 ? (
                      <div className="rounded-[24px] p-12 text-center bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] text-[13px]">
                        暂无下载任务，点击右上角「新建任务」或在搜索栏粘贴链接开始下载
                      </div>
                    ) : (
                      filteredTasks.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          onTogglePause={(id) => void toggleTaskPause(id)}
                          onRemove={(id) => void removeTask(id)}
                        />
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <OnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
      />

      {/* New Task Modal */}
      <AnimatePresence>
        {newTaskOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={SPRING_EFFECTS_DEFAULT}
            onClick={() => setNewTaskOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-6"
            style={{ backgroundColor: 'color-mix(in srgb, var(--md-sys-color-scrim) 48%, transparent)' }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={SPRING_SPATIAL_DEFAULT}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[560px] rounded-[28px] p-6 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] flex flex-col gap-4"
            >
              <div>
                <h2 className="text-[18px] font-semibold">新建下载任务</h2>
                <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                  支持 HTTP/HTTPS、磁力链、YouTube / B 站视频页与 HLS/DASH 链接
                </p>
              </div>

              <textarea
                rows={3}
                value={newTaskUrl}
                onChange={(e) => setNewTaskUrl(e.target.value)}
                placeholder="粘贴下载链接、视频网址或磁力链…"
                className="w-full rounded-[16px] p-3.5 text-[13px] resize-none outline-none bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
              />

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                  视频合并格式：
                </span>
                {(['mp4', 'mkv', 'm4a', 'mp3'] as const).map((fmt) => (
                  <FilterChip
                    key={fmt}
                    label={fmt.toUpperCase()}
                    selected={newTaskFormat === fmt}
                    onClick={() => setNewTaskFormat(fmt)}
                  />
                ))}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[var(--md-sys-color-on-surface-variant)]">
                    下载线程数（1–64）：
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--md-sys-color-primary)]">
                    {newTaskThreads} 线程
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[4, 8, 16, 32, 64].map((count) => (
                    <FilterChip
                      key={count}
                      label={`${count}`}
                      selected={newTaskThreads === count}
                      onClick={() => setNewTaskThreads(count)}
                    />
                  ))}
                  <input
                    type="range"
                    min={1}
                    max={64}
                    value={newTaskThreads}
                    onChange={(e) => setNewTaskThreads(Number(e.target.value))}
                    className="flex-1 min-w-[100px] ml-2 accent-[var(--md-sys-color-primary)]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <ExpressiveButton size="sm" variant="outlined" onClick={() => setNewTaskOpen(false)}>
                  取消
                </ExpressiveButton>
                <ExpressiveButton
                  size="sm"
                  disabled={!newTaskUrl.trim()}
                  icon={<Download size={14} />}
                  onClick={() => void handleCreateNewTask()}
                >
                  开始下载
                </ExpressiveButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
