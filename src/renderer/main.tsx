import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './design-system/tokens.css'
import { App } from './App'
import { applyM3Theme, DEFAULT_SEED_HEX } from './design-system/hct'

// Apply initial theme immediately before React mounts to avoid flash of unstyled surface
applyM3Theme(DEFAULT_SEED_HEX, false)

const rootElement = document.getElementById('root')
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}
