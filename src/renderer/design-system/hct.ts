import {
  argbFromHex,
  hexFromArgb,
  themeFromSourceColor
} from '@material/material-color-utilities'

export const DEFAULT_SEED_HEX = '#3B65B0'

export const PRESET_SEEDS = [
  { id: 'ocean', label: '海渊蓝', hex: '#3B65B0' },
  { id: 'sage', label: '青苔绿', hex: '#2D6A4F' },
  { id: 'violet', label: '鸢尾紫', hex: '#6750A4' },
  { id: 'amber', label: '琥珀橙', hex: '#9A5B13' },
  { id: 'rose', label: '绯樱红', hex: '#9C3D54' }
] as const

export interface M3ColorTokens {
  primary: string
  onPrimary: string
  primaryContainer: string
  onPrimaryContainer: string
  secondary: string
  onSecondary: string
  secondaryContainer: string
  onSecondaryContainer: string
  tertiary: string
  onTertiary: string
  tertiaryContainer: string
  onTertiaryContainer: string
  error: string
  onError: string
  errorContainer: string
  onErrorContainer: string
  surface: string
  onSurface: string
  surfaceVariant: string
  onSurfaceVariant: string
  surfaceContainerLowest: string
  surfaceContainerLow: string
  surfaceContainer: string
  surfaceContainerHigh: string
  surfaceContainerHighest: string
  outline: string
  outlineVariant: string
  inverseSurface: string
  inverseOnSurface: string
  inversePrimary: string
  scrim: string
}

function toneHex(palette: { tone: (t: number) => number }, tone: number): string {
  return hexFromArgb(palette.tone(tone))
}

export function generateM3ColorTokens(seedHex: string, isDark: boolean): M3ColorTokens {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(seedHex) ? seedHex : DEFAULT_SEED_HEX
  const theme = themeFromSourceColor(argbFromHex(safeHex))
  const { primary, secondary, tertiary, neutral, neutralVariant, error } = theme.palettes

  if (isDark) {
    return {
      primary: toneHex(primary, 80),
      onPrimary: toneHex(primary, 20),
      primaryContainer: toneHex(primary, 30),
      onPrimaryContainer: toneHex(primary, 90),
      secondary: toneHex(secondary, 80),
      onSecondary: toneHex(secondary, 20),
      secondaryContainer: toneHex(secondary, 30),
      onSecondaryContainer: toneHex(secondary, 90),
      tertiary: toneHex(tertiary, 80),
      onTertiary: toneHex(tertiary, 20),
      tertiaryContainer: toneHex(tertiary, 30),
      onTertiaryContainer: toneHex(tertiary, 90),
      error: toneHex(error, 80),
      onError: toneHex(error, 20),
      errorContainer: toneHex(error, 30),
      onErrorContainer: toneHex(error, 90),
      surface: toneHex(neutral, 6),
      onSurface: toneHex(neutral, 90),
      surfaceVariant: toneHex(neutralVariant, 30),
      onSurfaceVariant: toneHex(neutralVariant, 80),
      surfaceContainerLowest: toneHex(neutral, 4),
      surfaceContainerLow: toneHex(neutral, 10),
      surfaceContainer: toneHex(neutral, 12),
      surfaceContainerHigh: toneHex(neutral, 17),
      surfaceContainerHighest: toneHex(neutral, 22),
      outline: toneHex(neutralVariant, 60),
      outlineVariant: toneHex(neutralVariant, 30),
      inverseSurface: toneHex(neutral, 90),
      inverseOnSurface: toneHex(neutral, 20),
      inversePrimary: toneHex(primary, 40),
      scrim: toneHex(neutral, 0)
    }
  }

  return {
    primary: toneHex(primary, 40),
    onPrimary: toneHex(primary, 100),
    primaryContainer: toneHex(primary, 90),
    onPrimaryContainer: toneHex(primary, 10),
    secondary: toneHex(secondary, 40),
    onSecondary: toneHex(secondary, 100),
    secondaryContainer: toneHex(secondary, 90),
    onSecondaryContainer: toneHex(secondary, 10),
    tertiary: toneHex(tertiary, 40),
    onTertiary: toneHex(tertiary, 100),
    tertiaryContainer: toneHex(tertiary, 90),
    onTertiaryContainer: toneHex(tertiary, 10),
    error: toneHex(error, 40),
    onError: toneHex(error, 100),
    errorContainer: toneHex(error, 90),
    onErrorContainer: toneHex(error, 10),
    surface: toneHex(neutral, 98),
    onSurface: toneHex(neutral, 10),
    surfaceVariant: toneHex(neutralVariant, 90),
    onSurfaceVariant: toneHex(neutralVariant, 30),
    surfaceContainerLowest: toneHex(neutral, 100),
    surfaceContainerLow: toneHex(neutral, 96),
    surfaceContainer: toneHex(neutral, 94),
    surfaceContainerHigh: toneHex(neutral, 92),
    surfaceContainerHighest: toneHex(neutral, 90),
    outline: toneHex(neutralVariant, 50),
    outlineVariant: toneHex(neutralVariant, 80),
    inverseSurface: toneHex(neutral, 20),
    inverseOnSurface: toneHex(neutral, 95),
    inversePrimary: toneHex(primary, 80),
    scrim: toneHex(neutral, 0)
  }
}

const TOKEN_VAR_MAP: Record<keyof M3ColorTokens, string> = {
  primary: '--md-sys-color-primary',
  onPrimary: '--md-sys-color-on-primary',
  primaryContainer: '--md-sys-color-primary-container',
  onPrimaryContainer: '--md-sys-color-on-primary-container',
  secondary: '--md-sys-color-secondary',
  onSecondary: '--md-sys-color-on-secondary',
  secondaryContainer: '--md-sys-color-secondary-container',
  onSecondaryContainer: '--md-sys-color-on-secondary-container',
  tertiary: '--md-sys-color-tertiary',
  onTertiary: '--md-sys-color-on-tertiary',
  tertiaryContainer: '--md-sys-color-tertiary-container',
  onTertiaryContainer: '--md-sys-color-on-tertiary-container',
  error: '--md-sys-color-error',
  onError: '--md-sys-color-on-error',
  errorContainer: '--md-sys-color-error-container',
  onErrorContainer: '--md-sys-color-on-error-container',
  surface: '--md-sys-color-surface',
  onSurface: '--md-sys-color-on-surface',
  surfaceVariant: '--md-sys-color-surface-variant',
  onSurfaceVariant: '--md-sys-color-on-surface-variant',
  surfaceContainerLowest: '--md-sys-color-surface-container-lowest',
  surfaceContainerLow: '--md-sys-color-surface-container-low',
  surfaceContainer: '--md-sys-color-surface-container',
  surfaceContainerHigh: '--md-sys-color-surface-container-high',
  surfaceContainerHighest: '--md-sys-color-surface-container-highest',
  outline: '--md-sys-color-outline',
  outlineVariant: '--md-sys-color-outline-variant',
  inverseSurface: '--md-sys-color-inverse-surface',
  inverseOnSurface: '--md-sys-color-inverse-on-surface',
  inversePrimary: '--md-sys-color-inverse-primary',
  scrim: '--md-sys-color-scrim'
}

export function applyM3Theme(seedHex: string, isDark: boolean): void {
  const tokens = generateM3ColorTokens(seedHex, isDark)
  const root = document.documentElement
  root.dataset.theme = isDark ? 'dark' : 'light'
  root.style.colorScheme = isDark ? 'dark' : 'light'

  const entries = Object.entries(TOKEN_VAR_MAP) as Array<[keyof M3ColorTokens, string]>
  for (const [key, cssVar] of entries) {
    root.style.setProperty(cssVar, tokens[key])
  }
}
