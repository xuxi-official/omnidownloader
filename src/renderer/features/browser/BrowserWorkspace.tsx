import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Download, Film, Globe, Music, Plus, ShieldAlert, Sparkles, X } from 'lucide-react'
import type { BrowserTabInfo, OutputFormat, SniffedMediaItem } from '@shared/types'
import { ExpressiveButton, FilterChip } from '../../design-system/components'
import { SPRING_SPATIAL_DEFAULT } from '../../design-system/motion'
import { bridge, isElectronRuntime } from '../../services/bridge'
import { useAppStore } from '../../stores/useAppStore'

interface BrowserWorkspaceProps {
  sniffedItems: SniffedMediaItem[]
  snifferOpen: boolean
  onToggleSniffer: () => void
}

const FORMAT_OPTIONS: Array<{ id: OutputFormat; label: string }> = [
  { id: 'mp4', label: 'MP4' },
  { id: 'mkv', label: 'MKV' },
  { id: 'm4a', label: 'M4A 音频' },
  { id: 'mp3', label: 'MP3 音频' }
]

export function BrowserWorkspace({
  sniffedItems,
  snifferOpen,
  onToggleSniffer
}: BrowserWorkspaceProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const [tabs, setTabs] = useState<BrowserTabInfo[]>([])
  const [addressInput, setAddressInput] = useState('https://www.bilibili.com')
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('mp4')
  const [feedback, setFeedback] = useState<string | null>(null)
  const { createTask, setActiveSection } = useAppStore()

  const activeTab = tabs.find((t) => t.isActive) ?? tabs[0]

  useEffect(() => {
    const syncBounds = (): void => {
      const el = viewportRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      bridge.setBrowserBounds({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height
      })
    }

    bridge.setBrowserVisible(true)
    const unsubscribeTabs = bridge.onBrowserTabsChanged((nextTabs) => {
      setTabs(nextTabs)
      const current = nextTabs.find((t) => t.isActive)
      if (current) setAddressInput(current.url)
    })

    if (isElectronRuntime()) {
      // Reuse existing tabs if already created so switching nav sections never spawns duplicates
      void bridge.listBrowserTabs().then((existing) => {
        if (existing.length > 0) {
          setTabs(existing)
          const current = existing.find((t) => t.isActive) ?? existing[0]
          if (current) {
            setAddressInput(current.url)
            bridge.activateBrowserTab(current.id)
          }
        } else {
          void bridge.createBrowserTab('https://www.bilibili.com').then((tab) => {
            setTabs([tab])
          })
        }
      })
    } else {
      setTabs([
        {
          id: 'default-tab',
          url: 'https://www.bilibili.com',
          title: '新标签页',
          isActive: true,
          hibernated: false,
          isLoading: false
        }
      ])
      setAddressInput('https://www.bilibili.com')
    }

    const observer = new ResizeObserver(syncBounds)
    if (viewportRef.current) {
      observer.observe(viewportRef.current)
    }
    window.addEventListener('resize', syncBounds)
    syncBounds()

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncBounds)
      unsubscribeTabs()
      bridge.setBrowserVisible(false)
    }
  }, [])

  const notifyQueued = (label: string): void => {
    setFeedback(`已加入下载队列：${label}`)
    setTimeout(() => setFeedback(null), 3500)
  }

  const handleNavigate = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!activeTab) return
    bridge.navigateBrowserTab(activeTab.id, addressInput)
  }

  const handleNewTab = (): void => {
    void bridge.createBrowserTab('https://www.bilibili.com').then((tab) => {
      setTabs((prev) => [...prev.map((t) => ({ ...t, isActive: false })), tab])
      setAddressInput(tab.url)
    })
  }

  const handleDownloadCurrentPage = async (): Promise<void> => {
    const pageUrl = activeTab?.url || addressInput.trim()
    if (!pageUrl) return
    await createTask({
      url: pageUrl,
      title: activeTab?.title || pageUrl,
      protocol: 'video',
      outputFormat,
      useBrowserCookies: true
    })
    notifyQueued(`${activeTab?.title || '当前视频'} (${outputFormat.toUpperCase()})`)
  }

  const handleDownloadSniffedItem = async (item: SniffedMediaItem): Promise<void> => {
    const isDashSegment =
      item.mediaKind === 'dash-video' ||
      item.mediaKind === 'dash-audio' ||
      /\.m4s(\?.*)?$/i.test(item.url)

    // For .m4s DASH tracks (e.g. Bilibili / YouTube), route through the page URL + yt-dlp + ffmpeg
    // so video & audio tracks are automatically merged and converted into a playable MP4/MKV/M4A/MP3.
    if (isDashSegment) {
      const targetPage = activeTab?.url || item.pageUrl || item.url
      await createTask({
        url: targetPage,
        title: activeTab?.title || item.title,
        protocol: 'video',
        outputFormat,
        useBrowserCookies: true
      })
      notifyQueued(`自动合并音视频 → ${outputFormat.toUpperCase()}`)
      return
    }

    await createTask({
      url: item.url,
      title: item.title,
      headers: item.headers,
      outputFormat,
      useBrowserCookies: true
    })
    notifyQueued(item.title)
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Multi-tab strip */}
      <div className="h-9 px-3 flex items-center gap-1.5 bg-[var(--md-sys-color-surface-container-low)] border-b border-[var(--md-sys-color-outline-variant)] overflow-x-auto">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            onClick={() => bridge.activateBrowserTab(tab.id)}
            className={`group h-7 px-3 rounded-full inline-flex items-center gap-2 text-[12px] cursor-pointer max-w-[200px] shrink-0 ${
              tab.isActive
                ? 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] font-medium'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)]'
            }`}
          >
            <Globe size={12} className="shrink-0" />
            <span className="truncate">{tab.title || tab.url}</span>
            {tab.hibernated && (
              <span className="text-[10px] opacity-65 shrink-0">休眠</span>
            )}
            <button
              type="button"
              aria-label="关闭标签"
              onClick={(e) => {
                e.stopPropagation()
                bridge.closeBrowserTab(tab.id)
                setTabs((prev) => prev.filter((t) => t.id !== tab.id))
              }}
              className="opacity-60 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button
          type="button"
          aria-label="新建标签"
          onClick={handleNewTab}
          className="h-7 w-7 rounded-full inline-flex items-center justify-center cursor-pointer text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)] shrink-0"
        >
          <Plus size={14} />
        </button>
      </div>

      {/* Browser chrome bar — Sniffer badge lives strictly in top toolbar (Decision 1A) */}
      <form
        onSubmit={handleNavigate}
        className="h-12 px-4 flex items-center gap-3 bg-[var(--md-sys-color-surface-container)] border-b border-[var(--md-sys-color-outline-variant)]"
      >
        <input
          type="text"
          value={addressInput}
          onChange={(e) => setAddressInput(e.target.value)}
          placeholder="输入网址（如 YouTube / B 站 / 网盘分享页）…"
          className="flex-1 h-8 px-4 rounded-full bg-[var(--md-sys-color-surface-container-low)] text-[12px] outline-none text-[var(--md-sys-color-on-surface)] focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
        />
        <ExpressiveButton
          size="sm"
          variant={snifferOpen ? 'filled' : 'tonal'}
          icon={<Sparkles size={14} />}
          onClick={onToggleSniffer}
        >
          <span className="tabular-nums">嗅探 ({sniffedItems.length})</span>
        </ExpressiveButton>
      </form>

      {/* Anti-occlusion split-pane container: viewportRef shrinks naturally via Flex */}
      <div className="flex-1 min-h-0 flex">
        <div
          ref={viewportRef}
          className="flex-1 min-w-0 bg-[var(--md-sys-color-surface-container-lowest)]"
        />

        <AnimatePresence>
          {snifferOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={SPRING_SPATIAL_DEFAULT}
              className="shrink-0 overflow-hidden bg-[var(--md-sys-color-surface-container-high)] border-l border-[var(--md-sys-color-outline-variant)] flex flex-col"
            >
              {/* Smart page merge & format selector */}
              <div className="p-4 border-b border-[var(--md-sys-color-outline-variant)] flex flex-col gap-3">
                <div>
                  <h3 className="text-[14px] font-semibold">媒体嗅探与自动合并</h3>
                  <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                    检测到 .m4s 分离轨时将自动合并音视频并转为所选格式
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {FORMAT_OPTIONS.map((opt) => (
                    <FilterChip
                      key={opt.id}
                      label={opt.label}
                      selected={outputFormat === opt.id}
                      onClick={() => setOutputFormat(opt.id)}
                    />
                  ))}
                </div>

                <ExpressiveButton
                  size="sm"
                  icon={
                    outputFormat === 'mp3' || outputFormat === 'm4a' ? (
                      <Music size={14} />
                    ) : (
                      <Film size={14} />
                    )
                  }
                  onClick={() => void handleDownloadCurrentPage()}
                >
                  整页合并下载（{outputFormat.toUpperCase()}）
                </ExpressiveButton>

                {feedback && (
                  <div className="rounded-[12px] px-3 py-2 text-[11px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-between gap-2">
                    <span className="truncate">{feedback}</span>
                    <button
                      type="button"
                      onClick={() => setActiveSection('downloading')}
                      className="underline font-semibold shrink-0 cursor-pointer"
                    >
                      查看进度
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto m3-scroll p-3 flex flex-col gap-2.5">
                {sniffedItems.length === 0 ? (
                  <div className="text-center py-8 text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                    打开视频页面播放后将自动捕获媒体流
                  </div>
                ) : (
                  sniffedItems.map((item) => {
                    const isDash =
                      item.mediaKind === 'dash-video' ||
                      item.mediaKind === 'dash-audio' ||
                      /\.m4s(\?.*)?$/i.test(item.url)
                    return (
                      <div
                        key={item.id}
                        className="rounded-[16px] p-3 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[13px] font-medium leading-snug break-all">
                            {item.title}
                          </div>
                          {item.isDrmProtected && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]">
                              <ShieldAlert size={11} /> {item.drmScheme ?? 'DRM'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                          {isDash
                            ? `DASH 分片 · 将自动合并为 ${outputFormat.toUpperCase()}`
                            : `${item.resolution ?? '媒体流'} · ${item.mimeType}`}
                        </div>
                        <ExpressiveButton
                          size="sm"
                          disabled={item.isDrmProtected}
                          icon={<Download size={13} />}
                          onClick={() => void handleDownloadSniffedItem(item)}
                        >
                          {item.isDrmProtected
                            ? '受 DRM 保护，不可下载'
                            : isDash
                              ? `自动合并下载 (${outputFormat.toUpperCase()})`
                              : '一键下载'}
                        </ExpressiveButton>
                      </div>
                    )
                  })
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
