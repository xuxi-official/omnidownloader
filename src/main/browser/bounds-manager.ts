import type { WebContentsView } from 'electron'
import type { OverlayStatePayload } from '@shared/types'

export interface ViewBounds {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Coordinates native Electron WebContentsView bounds against React DOM overlays
 * to eliminate native NSView occlusion on macOS.
 *
 * - Side drawers shrink the view width so panels sit side-by-side (zero overlap).
 * - Center modals capture a static screenshot DataURL placeholder and hide the view.
 */
export class BrowserBoundsManager {
  private logicalBounds: ViewBounds = { x: 0, y: 0, width: 0, height: 0 }
  private overlayState: OverlayStatePayload = {
    hasModal: false,
    hasDrawer: false,
    drawerWidth: 0
  }
  private activeView: WebContentsView | null = null
  private browserSectionVisible = false

  setActiveView(view: WebContentsView | null): void {
    if (this.activeView && this.activeView !== view) {
      this.activeView.setVisible(false)
    }
    this.activeView = view
    this.apply()
  }

  setBrowserSectionVisible(visible: boolean): void {
    this.browserSectionVisible = visible
    this.apply()
  }

  updateBounds(bounds: ViewBounds): void {
    this.logicalBounds = {
      x: Math.max(0, Math.round(bounds.x)),
      y: Math.max(0, Math.round(bounds.y)),
      width: Math.max(0, Math.round(bounds.width)),
      height: Math.max(0, Math.round(bounds.height))
    }
    this.apply()
  }

  async updateOverlayState(state: OverlayStatePayload): Promise<string | null> {
    const enteringModal = !this.overlayState.hasModal && state.hasModal
    let placeholderDataUrl: string | null = null

    if (enteringModal && this.activeView && this.browserSectionVisible) {
      try {
        const image = await this.activeView.webContents.capturePage()
        if (!image.isEmpty()) {
          placeholderDataUrl = image.toDataURL()
        }
      } catch {
        placeholderDataUrl = null
      }
    }

    this.overlayState = state
    this.apply()
    return placeholderDataUrl
  }

  apply(): void {
    if (!this.activeView) return

    const shouldShow =
      this.browserSectionVisible &&
      !this.overlayState.hasModal &&
      this.logicalBounds.width > 0 &&
      this.logicalBounds.height > 0

    if (!shouldShow) {
      this.activeView.setVisible(false)
      return
    }

    // NOTE: logicalBounds is measured from viewportRef.getBoundingClientRect(),
    // which is a flex sibling of the side drawer and ALREADY excludes drawerWidth.
    // Subtracting drawerWidth again would double-shrink the WebContentsView and leave a blank gap.
    this.activeView.setBounds({
      x: this.logicalBounds.x,
      y: this.logicalBounds.y,
      width: this.logicalBounds.width,
      height: this.logicalBounds.height
    })
    this.activeView.setVisible(true)
  }
}
