import type { Transition } from 'motion/react'

/**
 * M3 Expressive Spring Motion Tokens
 * Spatial springs allow gentle natural overshoot for movement, size, and shape morphing.
 * Effects springs are critically damped (zero overshoot) for opacity and color changes.
 */
export const SPRING_SPATIAL_FAST: Transition = {
  type: 'spring',
  stiffness: 650,
  damping: 32,
  mass: 0.7
}

export const SPRING_SPATIAL_DEFAULT: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 26,
  mass: 0.85
}

export const SPRING_SPATIAL_SLOW: Transition = {
  type: 'spring',
  stiffness: 220,
  damping: 24,
  mass: 1
}

export const SPRING_EFFECTS_FAST: Transition = {
  type: 'spring',
  stiffness: 800,
  damping: 52,
  mass: 0.8
}

export const SPRING_EFFECTS_DEFAULT: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 42,
  mass: 1
}
