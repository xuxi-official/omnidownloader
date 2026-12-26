import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc-channels'
import type {
  BrowserTabInfo,
  DownloadTask,
  OmniElectronAPI,
  SniffedMediaItem
} from '@shared/types'

const api: OmniElectronAPI = {
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_SETTINGS),
  updateSettings: (patch) => ipcRenderer.invoke(IPC_CHANNELS.APP_UPDATE_SETTINGS, patch),
  probeBinaries: () => ipcRenderer.invoke(IPC_CHANNELS.BINARIES_PROBE),
  listTasks: () => ipcRenderer.invoke(IPC_CHANNELS.TASKS_LIST),
  createTask: (payload) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_CREATE, payload),
  pauseTask: (taskId) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_PAUSE, taskId),
  resumeTask: (taskId) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_RESUME, taskId),
  removeTask: (taskId) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_REMOVE, taskId),
  showTaskInFolder: (saveDir, filename) =>
    ipcRenderer.send(IPC_CHANNELS.TASKS_SHOW_IN_FOLDER, saveDir, filename),
  listSniffedMedia: () => ipcRenderer.invoke(IPC_CHANNELS.SNIFFER_LIST),
  parseShareText: (rawText) => ipcRenderer.invoke(IPC_CHANNELS.RESOLVER_PARSE_TEXT, rawText),
  listCloudFiles: (url, password) =>
    ipcRenderer.invoke(IPC_CHANNELS.RESOLVER_LIST_FILES, url, password),
  setBrowserBounds: (bounds) => ipcRenderer.send(IPC_CHANNELS.BROWSER_SET_BOUNDS, bounds),
  setBrowserVisible: (visible) => ipcRenderer.send(IPC_CHANNELS.BROWSER_SET_VISIBLE, visible),
  reportOverlayState: (payload) =>
    ipcRenderer.invoke(IPC_CHANNELS.BROWSER_OVERLAY_STATE, payload),
  listBrowserTabs: () => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_TAB_LIST),
  createBrowserTab: (url) => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_TAB_CREATE, url),
  activateBrowserTab: (tabId) => ipcRenderer.send(IPC_CHANNELS.BROWSER_TAB_ACTIVATE, tabId),
  navigateBrowserTab: (tabId, url) =>
    ipcRenderer.send(IPC_CHANNELS.BROWSER_TAB_NAVIGATE, tabId, url),
  closeBrowserTab: (tabId) => ipcRenderer.send(IPC_CHANNELS.BROWSER_TAB_CLOSE, tabId),
  onBrowserTabsChanged: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, tabs: BrowserTabInfo[]): void => {
      callback(tabs)
    }
    ipcRenderer.on(IPC_CHANNELS.BROWSER_TABS_CHANGED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.BROWSER_TABS_CHANGED, handler)
    }
  },
  onSnifferUpdated: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, items: SniffedMediaItem[]): void => {
      callback(items)
    }
    ipcRenderer.on(IPC_CHANNELS.SNIFFER_UPDATED, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.SNIFFER_UPDATED, handler)
    }
  },
  onProgressBatch: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, tasks: DownloadTask[]): void => {
      callback(tasks)
    }
    ipcRenderer.on(IPC_CHANNELS.TASKS_PROGRESS_BATCH, handler)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.TASKS_PROGRESS_BATCH, handler)
    }
  }
}

contextBridge.exposeInMainWorld('electronAPI', api)
