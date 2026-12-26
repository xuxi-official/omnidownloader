import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { CheckSquare, Cloud, Download, File, Folder, KeyRound, Square } from 'lucide-react'
import type { CloudFileNode, ParsedShareText } from '@shared/types'
import {
  ExpressiveButton,
  InputChip,
  ShapeMorphingLoader
} from '../../design-system/components'
import { bridge } from '../../services/bridge'
import { useAppStore } from '../../stores/useAppStore'

function formatSize(bytes: number): string {
  if (bytes <= 0) return '文件夹'
  const units = ['B', 'KB', 'MB', 'GB']
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / 1024 ** idx
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[idx]}`
}

function FileTreeRow({
  node,
  depth,
  selectedIds,
  onToggle
}: {
  node: CloudFileNode
  depth: number
  selectedIds: Set<string>
  onToggle: (id: string) => void
}) {
  const checked = selectedIds.has(node.id)
  return (
    <div>
      <div
        onClick={() => onToggle(node.id)}
        style={{ paddingLeft: `${12 + depth * 20}px` }}
        className="h-10 pr-3 rounded-[12px] flex items-center gap-2.5 cursor-pointer hover:bg-[var(--md-sys-color-surface-container-high)]"
      >
        <span className="text-[var(--md-sys-color-primary)] shrink-0">
          {checked ? <CheckSquare size={16} /> : <Square size={16} />}
        </span>
        <span className="text-[var(--md-sys-color-on-surface-variant)] shrink-0">
          {node.isDir ? <Folder size={16} /> : <File size={16} />}
        </span>
        <span className="text-[13px] flex-1 truncate text-[var(--md-sys-color-on-surface)]">
          {node.name}
        </span>
        <span className="text-[11px] tabular-nums text-[var(--md-sys-color-on-surface-variant)] shrink-0">
          {formatSize(node.sizeBytes)}
        </span>
      </div>
      {node.children?.map((child) => (
        <FileTreeRow
          key={child.id}
          node={child}
          depth={depth + 1}
          selectedIds={selectedIds}
          onToggle={onToggle}
        />
      ))}
    </div>
  )
}

export function CloudDrivePanel() {
  const [rawText, setRawText] = useState('')
  const [parsed, setParsed] = useState<ParsedShareText | null>(null)
  const [loading, setLoading] = useState(false)
  const [files, setFiles] = useState<CloudFileNode[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const { createTask, setActiveSection } = useAppStore()

  const handleDownloadSelected = async (): Promise<void> => {
    const picked: CloudFileNode[] = []
    const walk = (nodes: CloudFileNode[]): void => {
      for (const n of nodes) {
        if (!n.isDir && selectedIds.has(n.id)) picked.push(n)
        if (n.children) walk(n.children)
      }
    }
    walk(files)
    for (const file of picked) {
      await createTask({
        url: file.id.startsWith('http') ? file.id : parsed?.url || file.id,
        title: file.name,
        filename: file.name,
        protocol: 'cloud'
      })
    }
    if (picked.length > 0) setActiveSection('downloading')
  }

  const handleParse = async (): Promise<void> => {
    setLoading(true)
    try {
      const info = await bridge.parseShareText(rawText)
      setParsed(info)
      if (info.url) {
        const list = await bridge.listCloudFiles(info.url, info.password ?? undefined)
        setFiles(list)
        const nextSel = new Set<string>()
        const collect = (nodes: CloudFileNode[]): void => {
          for (const n of nodes) {
            if (!n.isDir) nextSel.add(n.id)
            if (n.children) collect(n.children)
          }
        }
        collect(list)
        setSelectedIds(nextSel)
      }
    } finally {
      setLoading(false)
    }
  }

  const toggleSelect = (id: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="max-w-[960px] mx-auto flex flex-col gap-5">
      <div className="rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container)] flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Cloud size={22} className="text-[var(--md-sys-color-primary)]" />
          <div>
            <h1 className="text-[20px] font-semibold">插件化网盘直链解析</h1>
            <p className="text-[12px] text-[var(--md-sys-color-on-surface-variant)]">
              支持蓝奏云、Google Drive、GitHub Release、OpenList / AList 及隔离热加载 ESM 插件
            </p>
          </div>
        </div>

        <textarea
          rows={3}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="粘贴任意含中文杂乱文案的分享链接、短链或提取码…"
          className="w-full rounded-[16px] p-3.5 text-[13px] resize-none outline-none bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <AnimatePresence>
              {parsed?.providerName && (
                <InputChip label={parsed.providerName} icon={<Cloud size={12} />} />
              )}
              {parsed?.password && (
                <InputChip
                  label={`提取码: ${parsed.password}`}
                  icon={<KeyRound size={12} />}
                  onRemove={() => setParsed((p) => (p ? { ...p, password: null } : null))}
                />
              )}
            </AnimatePresence>
            {loading && <ShapeMorphingLoader size={20} label="正在清洗口令并解析目录…" />}
          </div>

          <ExpressiveButton
            disabled={loading || !rawText.trim()}
            icon={<Download size={15} />}
            onClick={() => void handleParse()}
          >
            解析分享目录
          </ExpressiveButton>
        </div>
      </div>

      {files.length > 0 && (
        <div className="rounded-[24px] p-5 bg-[var(--md-sys-color-surface-container-low)] flex flex-col gap-3">
          <div className="flex items-center justify-between px-2">
            <h2 className="text-[14px] font-semibold">分享目录树</h2>
            <span className="text-[12px] tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              已选 {selectedIds.size} 项
            </span>
          </div>
          <div className="flex flex-col">
            {files.map((node) => (
              <FileTreeRow
                key={node.id}
                node={node}
                depth={0}
                selectedIds={selectedIds}
                onToggle={toggleSelect}
              />
            ))}
          </div>
          <div className="flex justify-end pt-2">
            <ExpressiveButton
              disabled={selectedIds.size === 0}
              icon={<Download size={15} />}
              onClick={() => void handleDownloadSelected()}
            >
              <span className="tabular-nums">下载所选 ({selectedIds.size})</span>
            </ExpressiveButton>
          </div>
        </div>
      )}
    </div>
  )
}
