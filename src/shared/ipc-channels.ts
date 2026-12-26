export const IPC_CHANNELS = {
  APP_GET_INFO: 'app:get-info',
  APP_GET_SETTINGS: 'app:get-settings',
  APP_UPDATE_SETTINGS: 'app:update-settings',

  BINARIES_PROBE: 'binaries:probe',

  TASKS_LIST: 'tasks:list',
  TASKS_CREATE: 'tasks:create',
  TASKS_PAUSE: 'tasks:pause',
  TASKS_RESUME: 'tasks:resume',
  TASKS_REMOVE: 'tasks:remove',
  TASKS_SHOW_IN_FOLDER: 'tasks:show-in-folder',
  TASKS_PROGRESS_BATCH: 'tasks:progress-batch',

  RESOLVER_PARSE_TEXT: 'resolver:parse-text',
  RESOLVER_LIST_FILES: 'resolver:list-files',

  BROWSER_SET_BOUNDS: 'browser:set-bounds',
  BROWSER_SET_VISIBLE: 'browser:set-visible',
  BROWSER_OVERLAY_STATE: 'browser:overlay-state',
  BROWSER_CAPTURE_PLACEHOLDER: 'browser:capture-placeholder',
  BROWSER_TAB_LIST: 'browser:tab-list',
  BROWSER_TAB_CREATE: 'browser:tab-create',
  BROWSER_TAB_ACTIVATE: 'browser:tab-activate',
  BROWSER_TAB_NAVIGATE: 'browser:tab-navigate',
  BROWSER_TAB_CLOSE: 'browser:tab-close',
  BROWSER_TABS_CHANGED: 'browser:tabs-changed',
  SNIFFER_LIST: 'sniffer:list',
  SNIFFER_UPDATED: 'sniffer:updated'
} as const

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]
