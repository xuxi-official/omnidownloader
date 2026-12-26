import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  CheckCircle2,
  Cloud,
  Download,
  Globe,
  RefreshCw,
  Rocket,
  Sparkles,
  AlertCircle
} from 'lucide-react'
import type { BinaryInfo } from '@shared/types'
import {
  ConnectedButtonGroup,
  ExpressiveButton
} from '../../design-system/components'
import { PRESET_SEEDS } from '../../design-system/hct'
import { SPRING_EFFECTS_DEFAULT, SPRING_SPATIAL_DEFAULT } from '../../design-system/motion'
import { bridge } from '../../services/bridge'
import { useAppStore } from '../../stores/useAppStore'

const STEP_LABELS = ['欢迎', '依赖内核', '偏好设置', '开始使用'] as const

interface OnboardingModalProps {
  open: boolean
  onClose: () => void
}

export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const {
    isDark,
    setDarkMode,
    seedColorHex,
    setSeedColor,
    settings,
    completeOnboarding,
    updateDefaultSaveDir
  } = useAppStore()

  const [step, setStep] = useState(0)
  const [binaries, setBinaries] = useState<BinaryInfo[]>([])
  const [probing, setProbing] = useState(false)
  const [saveDirInput, setSaveDirInput] = useState(settings.defaultSaveDir)

  const refreshBinaries = useCallback(async () => {
    setProbing(true)
    try {
      const list = await bridge.probeBinaries()
      setBinaries(list)
    } finally {
      setProbing(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setStep(0)
    setSaveDirInput(settings.defaultSaveDir)
    void refreshBinaries()
    void bridge.reportOverlayState({ hasModal: true, hasDrawer: false, drawerWidth: 0 })
    return () => {
      void bridge.reportOverlayState({ hasModal: false, hasDrawer: false, drawerWidth: 0 })
    }
  }, [open, refreshBinaries, settings.defaultSaveDir])

  const allReady = binaries.length > 0 && binaries.every((b) => b.source !== 'missing')

  const handleFinish = async (): Promise<void> => {
    await updateDefaultSaveDir(saveDirInput.trim() || settings.defaultSaveDir)
    await completeOnboarding()
    onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={SPRING_EFFECTS_DEFAULT}
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{ backgroundColor: 'color-mix(in srgb, var(--md-sys-color-scrim) 48%, transparent)' }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={SPRING_SPATIAL_DEFAULT}
            className="w-full max-w-[720px] max-h-[86vh] rounded-[28px] bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] flex flex-col overflow-hidden"
          >
            {/* Header + step pills */}
            <div className="px-6 pt-6 pb-4 border-b border-[var(--md-sys-color-outline-variant)] flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] inline-flex items-center justify-center">
                    <Rocket size={18} />
                  </div>
                  <div>
                    <h2 className="text-[18px] font-semibold text-[var(--md-sys-color-on-surface)]">
                      欢迎使用 OmniDownloader
                    </h2>
                    <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                      首次启动引导 · 步骤 <span className="tabular-nums">{step + 1} / {STEP_LABELS.length}</span>
                    </p>
                  </div>
                </div>
                <ExpressiveButton size="sm" variant="text" onClick={() => void handleFinish()}>
                  跳过
                </ExpressiveButton>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {STEP_LABELS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setStep(idx)}
                    className={`h-8 rounded-full text-[12px] font-medium cursor-pointer ${
                      idx === step
                        ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                        : idx < step
                          ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                          : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {idx + 1}. {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto m3-scroll p-6">
              <AnimatePresence mode="wait">
                {step === 0 && (
                  <motion.div
                    key="step-0"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={SPRING_SPATIAL_DEFAULT}
                    className="flex flex-col gap-4"
                  >
                    <p className="text-[14px] text-[var(--md-sys-color-on-surface)]">
                      OmniDownloader 是专为 macOS 打造的全功能高速下载器，严格遵循 Material 3 Expressive 设计规范。
                    </p>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-2">
                        <Download size={20} className="text-[var(--md-sys-color-primary)]" />
                        <div className="text-[13px] font-semibold">多内核高速调度</div>
                        <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                          自动路由 HTTP、BT/磁力、YouTube 4K、B 站 HDR 与 HLS/DASH。
                        </p>
                      </div>
                      <div className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-2">
                        <Globe size={20} className="text-[var(--md-sys-color-primary)]" />
                        <div className="text-[13px] font-semibold">无代理嗅探浏览器</div>
                        <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                          零代理、零根证书抓流，自动携带登录态并识别 DRM 保护。
                        </p>
                      </div>
                      <div className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-2">
                        <Cloud size={20} className="text-[var(--md-sys-color-primary)]" />
                        <div className="text-[13px] font-semibold">网盘口令直链解析</div>
                        <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                          智能清洗杂乱口令提取码，支持 403 自动续链断点续传。
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 1 && (
                  <motion.div
                    key="step-1"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={SPRING_SPATIAL_DEFAULT}
                    className="flex flex-col gap-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[14px] font-semibold">内置引擎完整性自检</div>
                        <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                          所有下载内核均随安装包全量内置，开箱即用，无需手动下载任何依赖。
                        </p>
                      </div>
                      <ExpressiveButton
                        size="sm"
                        variant="tonal"
                        disabled={probing}
                        icon={<RefreshCw size={14} />}
                        onClick={() => void refreshBinaries()}
                      >
                        重新自检
                      </ExpressiveButton>
                    </div>

                    <div className="flex flex-col gap-2">
                      {binaries.map((bin) => {
                        const ready = bin.source !== 'missing'
                        return (
                          <div
                            key={bin.name}
                            className="rounded-[16px] px-4 py-3 bg-[var(--md-sys-color-surface-container)] flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-semibold">{bin.name}</span>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]">
                                  内置引擎
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate mt-0.5">
                                {bin.description}
                              </div>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                                ready
                                  ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                                  : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
                              }`}
                            >
                              {ready ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                              {ready
                                ? bin.source === 'bundled'
                                  ? '内置已就绪'
                                  : `已就绪 (${bin.source})`
                                : '打包时待内置'}
                            </span>
                          </div>
                        )
                      })}
                    </div>

                    {!allReady && (
                      <div className="rounded-[16px] p-3.5 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
                        部分内置引擎未通过自检，请尝试点击「重新自检」或重新安装完整版 OmniDownloader。
                      </div>
                    )}
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step-2"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={SPRING_SPATIAL_DEFAULT}
                    className="flex flex-col gap-5"
                  >
                    <div className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-3">
                      <div className="text-[13px] font-semibold">主题模式与 HCT 动态种子色</div>
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <ConnectedButtonGroup
                          items={[
                            {
                              id: 'light',
                              label: '浅色模式',
                              active: !isDark,
                              onClick: () => setDarkMode(false)
                            },
                            {
                              id: 'dark',
                              label: '深色模式',
                              active: isDark,
                              onClick: () => setDarkMode(true)
                            }
                          ]}
                        />
                        <div className="inline-flex items-center gap-2">
                          {PRESET_SEEDS.map((seed) => (
                            <button
                              key={seed.id}
                              type="button"
                              title={seed.label}
                              aria-label={seed.label}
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

                    <div className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-2">
                      <label className="text-[13px] font-semibold" htmlFor="onboarding-save-dir">
                        默认下载保存目录
                      </label>
                      <input
                        id="onboarding-save-dir"
                        type="text"
                        value={saveDirInput}
                        onChange={(e) => setSaveDirInput(e.target.value)}
                        className="h-10 px-4 rounded-full text-[13px] outline-none bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
                      />
                    </div>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step-3"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={SPRING_SPATIAL_DEFAULT}
                    className="flex flex-col gap-3"
                  >
                    <div className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] flex items-start gap-3">
                      <Sparkles size={18} className="text-[var(--md-sys-color-primary)] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[13px] font-semibold">1. 搜索框即智能口令栏</div>
                        <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                          直接粘贴含“提取码：xxxx”的网盘杂乱文案，自动拆出提取码 Chip。
                        </p>
                      </div>
                    </div>
                    <div className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] flex items-start gap-3">
                      <Globe size={18} className="text-[var(--md-sys-color-primary)] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[13px] font-semibold">2. 顶栏嗅探徽章 + 防遮挡分栏</div>
                        <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                          在“内置浏览器”中登录 YouTube 或 B 站，点击地址栏右侧“嗅探”按钮展开分栏面板。
                        </p>
                      </div>
                    </div>
                    <div className="rounded-[20px] p-4 bg-[var(--md-sys-color-surface-container)] flex items-start gap-3">
                      <CheckCircle2 size={18} className="text-[var(--md-sys-color-primary)] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-[13px] font-semibold">3. 随时重新打开新手引导</div>
                        <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
                          可在左侧栏底部“新手引导”入口随时重检依赖内核与外观设置。
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[var(--md-sys-color-outline-variant)] flex items-center justify-between">
              <ExpressiveButton
                variant="outlined"
                size="sm"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                上一步
              </ExpressiveButton>

              {step < STEP_LABELS.length - 1 ? (
                <ExpressiveButton size="sm" onClick={() => setStep((s) => s + 1)}>
                  下一步
                </ExpressiveButton>
              ) : (
                <ExpressiveButton
                  size="sm"
                  icon={<Rocket size={14} />}
                  onClick={() => void handleFinish()}
                >
                  进入 OmniDownloader
                </ExpressiveButton>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
