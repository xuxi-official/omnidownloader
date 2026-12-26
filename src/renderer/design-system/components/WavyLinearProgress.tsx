import { useMemo } from 'react'
import { motion } from 'motion/react'
import { SPRING_SPATIAL_DEFAULT } from '../motion'

interface WavyLinearProgressProps {
  /** Progress value between 0 and 1 */
  value: number
  /** Active wavy animation; when false, smoothly flattens to a straight line */
  active?: boolean
  className?: string
  height?: number
}

function buildWavePath(
  width: number,
  midY: number,
  amplitude: number,
  wavelength: number,
  phase: number
): string {
  if (width <= 0) return ''
  const steps = Math.max(24, Math.ceil(width / 4))
  let d = ''
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width
    const y = midY + Math.sin((x / wavelength) * Math.PI * 2 + phase) * amplitude
    d += i === 0 ? `M ${x.toFixed(2)} ${y.toFixed(2)}` : ` L ${x.toFixed(2)} ${y.toFixed(2)}`
  }
  return d
}

export function WavyLinearProgress({
  value,
  active = true,
  className = '',
  height = 14
}: WavyLinearProgressProps) {
  const clamped = Math.max(0, Math.min(1, value))
  const totalWidth = 400
  const fillWidth = clamped * totalWidth
  const midY = height / 2
  const trackStart = Math.min(totalWidth, fillWidth + 6)
  const amplitude = active && clamped > 0 && clamped < 1 ? 3.2 : 0

  const flatPath = useMemo(() => `M 0 ${midY} L ${fillWidth.toFixed(2)} ${midY}`, [fillWidth, midY])
  const wavePathA = useMemo(
    () => buildWavePath(fillWidth, midY, amplitude, 28, 0),
    [fillWidth, midY, amplitude]
  )
  const wavePathB = useMemo(
    () => buildWavePath(fillWidth, midY, amplitude, 28, Math.PI * 2),
    [fillWidth, midY, amplitude]
  )

  return (
    <div
      className={`w-full overflow-hidden ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        preserveAspectRatio="none"
        className="block w-full"
        style={{ height }}
      >
        {/* Remaining track */}
        {trackStart < totalWidth && (
          <line
            x1={trackStart}
            y1={midY}
            x2={totalWidth - 2}
            y2={midY}
            stroke="var(--md-sys-color-secondary-container)"
            strokeWidth={4}
            strokeLinecap="round"
          />
        )}

        {/* Active indicator (wavy when active, spring-flattened when paused) */}
        {fillWidth > 0 && (
          <motion.path
            fill="none"
            stroke="var(--md-sys-color-primary)"
            strokeWidth={4}
            strokeLinecap="round"
            initial={false}
            animate={
              amplitude > 0
                ? { d: [wavePathA, wavePathB] }
                : { d: flatPath }
            }
            transition={
              amplitude > 0
                ? {
                    d: {
                      duration: 1.4,
                      repeat: Infinity,
                      repeatType: 'loop',
                      ease: 'linear'
                    }
                  }
                : SPRING_SPATIAL_DEFAULT
            }
          />
        )}

        {/* End stop indicator dot */}
        {clamped < 1 && (
          <circle
            cx={totalWidth - 2}
            cy={midY}
            r={2}
            fill="var(--md-sys-color-primary)"
          />
        )}
      </svg>
    </div>
  )
}
