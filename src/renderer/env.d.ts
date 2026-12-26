/// <reference types="vite/client" />

import type { OmniElectronAPI } from '@shared/types'

declare global {
  interface Window {
    electronAPI?: OmniElectronAPI
  }
}

export {}
