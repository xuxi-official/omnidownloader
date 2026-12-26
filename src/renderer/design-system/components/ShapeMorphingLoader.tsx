import { motion } from 'motion/react'
import { SPRING_SPATIAL_SLOW } from '../motion'

interface ShapeMorphingLoaderProps {
  size?: number
  label?: string
  className?: string
}

const SHAPES = [
  'M 50 10 C 66 10 90 34 90 50 C 90 66 66 90 50 90 C 34 90 10 66 10 50 C 10 34 34 10 50 10 Z',
  'M 50 6 C 72 18 82 28 94 50 C 82 72 72 82 50 94 C 28 82 18 72 6 50 C 18 28 28 18 50 6 Z',
  'M 50 12 C 62 6 78 20 86 38 C 94 56 80 78 60 88 C 40 96 18 80 12 60 C 6 40 24 18 50 12 Z',
  'M 50 10 C 66 10 90 34 90 50 C 90 66 66 90 50 90 C 34 90 10 66 10 50 C 10 34 34 10 50 10 Z'
]

export function ShapeMorphingLoader({
  size = 22,
  label,
  className = ''
}: ShapeMorphingLoaderProps) {
  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        animate={{ rotate: 360 }}
        transition={{
          duration: 3.2,
          repeat: Infinity,
          ease: 'linear'
        }}
        aria-hidden="true"
      >
        <motion.path
          fill="var(--md-sys-color-primary)"
          initial={{ d: SHAPES[0] }}
          animate={{ d: SHAPES }}
          transition={{
            duration: 2.6,
            repeat: Infinity,
            repeatType: 'loop',
            ...SPRING_SPATIAL_SLOW
          }}
        />
      </motion.svg>
      {label && (
        <span className="text-[12px] font-medium text-[var(--md-sys-color-primary)]">
          {label}
        </span>
      )}
    </div>
  )
}
