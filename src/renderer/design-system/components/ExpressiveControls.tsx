import { useState, useRef, useEffect, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { ChevronDown, X } from 'lucide-react'
import { SPRING_EFFECTS_FAST, SPRING_SPATIAL_FAST } from '../motion'

type ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text'

interface ExpressiveButtonProps {
  children: ReactNode
  variant?: ButtonVariant
  size?: 'sm' | 'md'
  icon?: ReactNode
  onClick?: () => void
  disabled?: boolean
  className?: string
  title?: string
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  filled:
    'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-92',
  tonal:
    'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] hover:brightness-95',
  outlined:
    'bg-transparent text-[var(--md-sys-color-primary)] border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]',
  text: 'bg-transparent text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)]'
}

export function ExpressiveButton({
  children,
  variant = 'filled',
  size = 'md',
  icon,
  onClick,
  disabled = false,
  className = '',
  title
}: ExpressiveButtonProps) {
  const sizeClass =
    size === 'sm' ? 'h-8 px-3.5 text-[13px] gap-1.5' : 'h-10 px-5 text-[14px] gap-2'

  return (
    <motion.button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { borderRadius: '14px' }}
      whileTap={disabled ? undefined : { scale: 0.96, borderRadius: '10px' }}
      transition={SPRING_SPATIAL_FAST}
      style={{ borderRadius: 'var(--md-sys-shape-corner-full)' }}
      className={`app-no-drag inline-flex items-center justify-center font-medium whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${sizeClass} ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {icon && <span className="inline-flex shrink-0">{icon}</span>}
      <span>{children}</span>
    </motion.button>
  )
}

export interface SplitButtonOption {
  id: string
  label: string
  onSelect: () => void
}

interface SplitButtonProps {
  label: string
  icon?: ReactNode
  onPrimaryClick: () => void
  options: SplitButtonOption[]
  disabled?: boolean
}

export function SplitButton({
  label,
  icon,
  onPrimaryClick,
  options,
  disabled = false
}: SplitButtonProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutside = (event: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-[2px] app-no-drag">
      <motion.button
        type="button"
        disabled={disabled}
        onClick={onPrimaryClick}
        whileTap={disabled ? undefined : { scale: 0.97 }}
        transition={SPRING_SPATIAL_FAST}
        className="inline-flex items-center gap-2 h-10 pl-4 pr-3.5 text-[14px] font-medium cursor-pointer bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] rounded-l-full rounded-r-[6px] disabled:opacity-45"
      >
        {icon}
        <span>{label}</span>
      </motion.button>

      <motion.button
        type="button"
        aria-label="更多操作"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        whileTap={disabled ? undefined : { scale: 0.94 }}
        transition={SPRING_SPATIAL_FAST}
        className="inline-flex items-center justify-center h-10 w-9 cursor-pointer bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] rounded-l-[6px] rounded-r-full disabled:opacity-45"
      >
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={SPRING_SPATIAL_FAST}>
          <ChevronDown size={16} />
        </motion.span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            transition={SPRING_EFFECTS_FAST}
            className="absolute right-0 top-[46px] z-40 min-w-[180px] p-1.5 rounded-[16px] bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)]"
          >
            {options.map((opt, idx) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setOpen(false)
                  opt.onSelect()
                }}
                className={`w-full text-left px-3 py-2 text-[13px] font-medium cursor-pointer text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)] ${
                  idx === 0
                    ? 'rounded-t-[12px] rounded-b-[4px]'
                    : idx === options.length - 1
                      ? 'rounded-t-[4px] rounded-b-[12px]'
                      : 'rounded-[4px]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export interface ConnectedButtonItem {
  id: string
  label: string
  icon?: ReactNode
  onClick: () => void
  active?: boolean
}

export function ConnectedButtonGroup({ items }: { items: ConnectedButtonItem[] }) {
  return (
    <div className="inline-flex items-center gap-[2px] app-no-drag" role="group">
      {items.map((item, idx) => {
        const isFirst = idx === 0
        const isLast = idx === items.length - 1
        const radiusClass = isFirst
          ? 'rounded-l-full rounded-r-[6px]'
          : isLast
            ? 'rounded-l-[6px] rounded-r-full'
            : 'rounded-[6px]'
        const stateClass = item.active
          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
          : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]'

        return (
          <motion.button
            key={item.id}
            type="button"
            onClick={item.onClick}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SPATIAL_FAST}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 text-[13px] font-medium cursor-pointer ${radiusClass} ${stateClass}`}
          >
            {item.icon}
            <span>{item.label}</span>
          </motion.button>
        )
      })}
    </div>
  )
}

interface InputChipProps {
  label: string
  icon?: ReactNode
  onRemove?: () => void
  onClick?: () => void
}

export function InputChip({ label, icon, onRemove, onClick }: InputChipProps) {
  return (
    <motion.span
      layout
      initial={{ opacity: 0, scale: 0.88 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.88 }}
      transition={SPRING_SPATIAL_FAST}
      onClick={onClick}
      className="app-no-drag inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[10px] text-[12px] font-medium bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] shrink-0 cursor-pointer"
    >
      {icon && <span className="inline-flex">{icon}</span>}
      <span className="tabular-nums">{label}</span>
      {onRemove && (
        <button
          type="button"
          aria-label="移除"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="inline-flex items-center justify-center rounded-full p-0.5 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer"
        >
          <X size={12} />
        </button>
      )}
    </motion.span>
  )
}

interface FilterChipProps {
  label: string
  selected: boolean
  count?: number
  onClick: () => void
}

export function FilterChip({ label, selected, count, onClick }: FilterChipProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.95 }}
      animate={{
        borderRadius: selected ? '10px' : '9999px'
      }}
      transition={SPRING_SPATIAL_FAST}
      className={`app-no-drag inline-flex items-center gap-1.5 h-8 px-3.5 text-[13px] font-medium cursor-pointer border ${
        selected
          ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-transparent'
          : 'bg-transparent text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'
      }`}
    >
      <span>{label}</span>
      {count !== undefined && (
        <span className="tabular-nums text-[11px] opacity-80">{count}</span>
      )}
    </motion.button>
  )
}
