import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Gauge, Globe, ShieldAlert, SlidersHorizontal, Terminal } from 'lucide-react'
import type { ProxyMode } from '@shared/types'
import { ExpressiveButton, FilterChip } from '../../design-system/components'
import { SPRING_SPATIAL_DEFAULT, SPRING_SPATIAL_FAST } from '../../design-system/motion'
import { useAppStore } from '../../stores/useAppStore'

const SPEED_PRESETS = [
  { label: '不限速', bps: 0 },
  { label: '5 MB/s', bps: 5 * 1024 * 1024 },
  { label: '10 MB/s', bps: 10 * 1024 * 1024 },
  { label: '20 MB/s', bps: 20 * 1024 * 1024 },
  { label: '50 MB/s', bps: 50 * 1024 * 1024 }
] as const

const PROXY_MODES: Array<{ id: ProxyMode; label: string }> = [
  { id: 'system', label: '跟随系统' },
  { id: 'direct', label: '强制直连' },
  { id: 'custom', label: '自定义代理' }
]

export function AdvancedSettingsPanel() {
  const { settings, updateSettings } = useAppStore()
  const [expanded, setExpanded] = useState(false)
  const [proxyInput, setProxyInput] = useState(settings.proxyUrl)
  const [uaInput, setUaInput] = useState(settings.customUserAgent)
  const [tplInput, setTplInput] = useState(settings.filenameTemplate)
  const [poTokenInput, setPoTokenInput] = useState(settings.ytdlpPoToken)
  const [hookPathInput, setHookPathInput] = useState(settings.postHookScriptPath)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const flashSaved = (label: string): void => {
    setSavedNotice(label)
    setTimeout(() => setSavedNotice(null), 2000)
  }

  return (
    <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container)] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full p-6 flex items-center justify-between gap-4 cursor-pointer text-left hover:bg-[var(--md-sys-color-surface-container-high)]"
      >
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] inline-flex items-center justify-center shrink-0">
            <SlidersHorizontal size={16} />
          </div>
          <div>
            <div className="text-[14px] font-semibold">高级设置</div>
            <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
              代理与域名分流、全局限速、并发任务上限、User-Agent、命名模板与自动化脚本
            </p>
          </div>
        </div>
        <motion.span animate={{ rotate: expanded ? 180 : 0 }} transition={SPRING_SPATIAL_FAST}>
          <ChevronDown size={18} className="text-[var(--md-sys-color-on-surface-variant)]" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_SPATIAL_DEFAULT}
            className="overflow-hidden border-t border-[var(--md-sys-color-outline-variant)]"
          >
            <div className="p-6 flex flex-col gap-6">
              {savedNotice && (
                <div className="rounded-[12px] px-3 py-2 text-[12px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
                  已保存：{savedNotice}
                </div>
              )}

              {/* 1. Proxy & Domain Routing */}
              <section className="flex flex-col gap-3">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <Globe size={15} className="text-[var(--md-sys-color-primary)]" />
                  <span>代理与分流策略</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PROXY_MODES.map((m) => (
                    <FilterChip
                      key={m.id}
                      label={m.label}
                      selected={settings.proxyMode === m.id}
                      onClick={() => void updateSettings({ proxyMode: m.id })}
                    />
                  ))}
                </div>

                {settings.proxyMode === 'custom' && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={proxyInput}
                      onChange={(e) => setProxyInput(e.target.value)}
                      placeholder="例如：http://127.0.0.1:7890 或 socks5://127.0.0.1:1080"
                      className="flex-1 h-9 px-3.5 rounded-full text-[12px] outline-none bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
                    />
                    <ExpressiveButton
                      size="sm"
                      variant="tonal"
                      onClick={() => {
                        void updateSettings({ proxyUrl: proxyInput.trim() })
                        flashSaved('自定义代理地址')
                      }}
                    >
                      应用
                    </ExpressiveButton>
                  </div>
                )}

                <label className="flex items-center gap-2.5 text-[12px] cursor-pointer text-[var(--md-sys-color-on-surface-variant)]">
                  <input
                    type="checkbox"
                    checked={settings.directDomesticDomains}
                    onChange={(e) =>
                      void updateSettings({ directDomesticDomains: e.target.checked })
                    }
                    className="accent-[var(--md-sys-color-primary)]"
                  />
                  <span>国内视频站点自动直连（B 站 / 抖音 / 优酷 / 爱奇艺 / 腾讯视频绕过代理防 503）</span>
                </label>
              </section>

              {/* 2. Concurrency & Speed Limit */}
              <section className="flex flex-col gap-3 pt-4 border-t border-[var(--md-sys-color-outline-variant)]">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <Gauge size={15} className="text-[var(--md-sys-color-primary)]" />
                  <span>全局限速与并发任务上限</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SPEED_PRESETS.map((p) => (
                    <FilterChip
                      key={p.label}
                      label={p.label}
                      selected={settings.globalSpeedLimitBps === p.bps}
                      onClick={() => void updateSettings({ globalSpeedLimitBps: p.bps })}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[12px] text-[var(--md-sys-color-on-surface-variant)] shrink-0">
                    同时下载任务上限：
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={settings.maxConcurrentDownloads}
                    onChange={(e) =>
                      void updateSettings({ maxConcurrentDownloads: Number(e.target.value) })
                    }
                    className="flex-1 accent-[var(--md-sys-color-primary)]"
                  />
                  <span className="tabular-nums text-[12px] font-semibold w-10 text-right">
                    {settings.maxConcurrentDownloads} 个
                  </span>
                </div>
              </section>

              {/* 3. Request Headers, Filename Template & PO Token */}
              <section className="flex flex-col gap-3 pt-4 border-t border-[var(--md-sys-color-outline-variant)]">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <Terminal size={15} className="text-[var(--md-sys-color-primary)]" />
                  <span>请求头、命名模板与 YouTube PO Token</span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                    视频文件命名模板（yt-dlp）
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={tplInput}
                      onChange={(e) => setTplInput(e.target.value)}
                      placeholder="%(title)s.%(ext)s"
                      className="flex-1 h-9 px-3.5 rounded-full text-[12px] outline-none bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
                    />
                    <ExpressiveButton
                      size="sm"
                      variant="tonal"
                      onClick={() => {
                        void updateSettings({ filenameTemplate: tplInput.trim() || '%(title)s.%(ext)s' })
                        flashSaved('命名模板')
                      }}
                    >
                      保存
                    </ExpressiveButton>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                    自定义 User-Agent（留空使用标准桌面版 Chrome UA）
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={uaInput}
                      onChange={(e) => setUaInput(e.target.value)}
                      placeholder="Mozilla/5.0 (Macintosh; Intel Mac OS X ...)"
                      className="flex-1 h-9 px-3.5 rounded-full text-[12px] outline-none bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
                    />
                    <ExpressiveButton
                      size="sm"
                      variant="tonal"
                      onClick={() => {
                        void updateSettings({ customUserAgent: uaInput.trim() })
                        flashSaved('User-Agent')
                      }}
                    >
                      保存
                    </ExpressiveButton>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                    YouTube PO Token（可选，用于应对严格风控）
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={poTokenInput}
                      onChange={(e) => setPoTokenInput(e.target.value)}
                      placeholder="留空则仅使用内置 Deno + 登录 Cookie"
                      className="flex-1 h-9 px-3.5 rounded-full text-[12px] outline-none bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
                    />
                    <ExpressiveButton
                      size="sm"
                      variant="tonal"
                      onClick={() => {
                        void updateSettings({ ytdlpPoToken: poTokenInput.trim() })
                        flashSaved('PO Token')
                      }}
                    >
                      保存
                    </ExpressiveButton>
                  </div>
                </div>
              </section>

              {/* 4. Clipboard & Post-download Hook (Decision 6A: default OFF) */}
              <section className="flex flex-col gap-3 pt-4 border-t border-[var(--md-sys-color-outline-variant)]">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <ShieldAlert size={15} className="text-[var(--md-sys-color-primary)]" />
                  <span>自动化与下载后脚本（安全受控）</span>
                </div>

                <label className="flex items-center gap-2.5 text-[12px] cursor-pointer text-[var(--md-sys-color-on-surface-variant)]">
                  <input
                    type="checkbox"
                    checked={settings.clipboardWatchEnabled}
                    onChange={(e) =>
                      void updateSettings({ clipboardWatchEnabled: e.target.checked })
                    }
                    className="accent-[var(--md-sys-color-primary)]"
                  />
                  <span>监听剪贴板中的下载链接、磁力链与网盘分享口令</span>
                </label>

                <label className="flex items-center gap-2.5 text-[12px] cursor-pointer text-[var(--md-sys-color-on-surface-variant)]">
                  <input
                    type="checkbox"
                    checked={settings.postHookEnabled}
                    onChange={(e) =>
                      void updateSettings({ postHookEnabled: e.target.checked })
                    }
                    className="accent-[var(--md-sys-color-primary)]"
                  />
                  <span>启用下载完成后自定义 Shell 脚本 Hook（默认关闭）</span>
                </label>

                {settings.postHookEnabled && (
                  <div className="rounded-[16px] p-3.5 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] flex flex-col gap-2.5">
                    <label className="flex items-center gap-2 text-[11px] cursor-pointer text-[var(--md-sys-color-error)]">
                      <input
                        type="checkbox"
                        checked={settings.postHookAcknowledgedRisk}
                        onChange={(e) =>
                          void updateSettings({ postHookAcknowledgedRisk: e.target.checked })
                        }
                        className="accent-[var(--md-sys-color-error)]"
                      />
                      <span>我已知晓并信任该脚本以当前用户权限执行</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={hookPathInput}
                        onChange={(e) => setHookPathInput(e.target.value)}
                        placeholder="请输入脚本绝对路径（例如 /Users/you/scripts/post.sh）"
                        className="flex-1 h-9 px-3.5 rounded-full text-[12px] outline-none bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
                      />
                      <ExpressiveButton
                        size="sm"
                        variant="tonal"
                        onClick={() => {
                          void updateSettings({ postHookScriptPath: hookPathInput.trim() })
                          flashSaved('Hook 脚本路径')
                        }}
                      >
                        保存
                      </ExpressiveButton>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
