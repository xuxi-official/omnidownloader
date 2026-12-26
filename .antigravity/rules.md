# OmniDownloader (`omnidownloader`) — Antigravity 工程与设计强制规则

> **执行优先级**：本文件为项目级硬性约束（Always-On Rules），优先级高于所有通用默认习惯。任何违反下列红线的代码均视为**验收不通过**，必须在提交前修正。

---

## 1. Material Design 3 Expressive 视觉与样式红线

本项目严格遵循 **Google Material Design 3 最新规范（Material 3 Expressive Desktop）**，严禁退化为旧版 Material 2 或通用后台模板风。

### 1.1 严禁事项（Zero Tolerance）
- **严禁硬编码颜色**：禁止在 JSX/TSX/CSS 中使用任何 Tailwind 默认颜色类（如 `bg-gray-*`、`text-slate-*`、`border-zinc-*`、`bg-blue-*`、`bg-white`、`bg-black`）及裸 Hex/RGB 值（如 `#ffffff`、`rgb(...)`）。唯一例外是 `transparent` 与 `currentColor`。
- **严禁旧版大阴影**：禁止使用 `shadow-sm`、`shadow-md`、`shadow-lg`、`shadow-xl` 等重阴影来区分卡片层级；空间层次必须由 **5 级 Surface 容器色阶**建立。
- **严禁僵硬缓动曲线**：交互元素禁止使用 CSS `linear`、`ease`、`ease-in-out` 或 Tailwind `transition-all`。
- **严禁破坏等宽数字**：任何实时跳动的数据禁止使用比例数字排版。

### 1.2 强制规范（Mandatory）
- **HCT 动态色彩 Token**：
  - 必须通过 `@material/material-color-utilities` 生成亮/暗双模式色板并注入 CSS Variables。
  - 所有组件颜色只能引用 `var(--md-sys-color-*)`（例如 `bg-[var(--md-sys-color-surface-container-low)]`、`text-[var(--md-sys-color-on-surface)]`）。
  - 5 级容器层级严格分工：
    1. `surface-container-lowest`：最底层任务列表/主画布背景
    2. `surface-container-low`：左侧 Navigation Rail / 静态列表容器
    3. `surface-container`：默认任务卡片 / 顶栏 Search App Bar
    4. `surface-container-high`：网盘目录树弹窗 / 媒体嗅探抽屉 / Modal Sheet
    5. `surface-container-highest`：悬浮态组件 / 下拉菜单 / 强调徽章
- **Expressive 弹簧物理动效**：
  - 统一从 `src/renderer/design-system/motion.ts` 导入基于 `motion`（Framer Motion）封装的 Spring Tokens：
    - 位置、尺寸、圆角形变必须使用 `SPRING_SPATIAL_FAST` / `SPRING_SPATIAL_DEFAULT` / `SPRING_SPATIAL_SLOW`（带自然弹性回弹）。
    - 透明度、颜色、背景切换必须使用 `SPRING_EFFECTS_FAST` / `SPRING_EFFECTS_DEFAULT`（无过冲）。
- **标志性组件与状态形变**：
  - 活跃下载进度必须使用 `WavyLinearProgress`（波浪动态进度条）；暂停态通过弹簧动效拉直为直线；解析中或网盘 403 自动续链时，平滑切换为 `ShapeMorphingLoader`（形变加载器）并显示状态文案，严禁弹出打断式报错框。
  - 按钮、FAB、选中态卡片必须引用 `var(--md-sys-shape-corner-*)`，悬停/按下时触发 M3 Expressive 圆角形变。
  - 批量操作使用 `ConnectedButtonGroup`，主操作+扩展选项使用 `SplitButton`，网盘分享口令提取码在 Search App Bar 内自动渲染为可编辑 `InputChip`。
- **字体与排版**：
  - 英文与数字优先使用 `Google Sans Flex`，中文回退 `'PingFang SC', 'Noto Sans SC', sans-serif`。
  - 所有速度（`MB/s`）、进度百分比、剩余时间（ETA）、文件体积、嗅探计数角标必须强制添加 `tabular-nums`（`font-variant-numeric: tabular-nums`）。
- **macOS 标题栏安全区**：
  - 主窗口强制配置 `titleBarStyle: 'hiddenInset'`。
  - 顶部 Expressive Search App Bar 左侧必须精确预留 `78px` 安全边距避开 macOS 红黄绿交通灯；空白区域设置 `-webkit-app-region: drag`，内部输入框与所有按钮必须显式声明 `-webkit-app-region: no-drag`。

---

## 2. Electron `WebContentsView` 防遮挡与内置浏览器硬约束

`WebContentsView` 在 macOS 上是原生 `NSView` 视图层，**永远盖在所有 React HTML/DOM 元素之上**，CSS `z-index` 对其完全无效。

### 2.1 防遮挡强制协议（Anti-Occlusion Protocol）
- **严禁 DOM 浮层直接叠在浏览器区域上方**：任何 React Modal、Dialog、Expressive Menu、Tooltip、Toast、Popover 都**不得**直接定位到活跃 `WebContentsView` 的像素矩形内。
- **强制实现 `BrowserBoundsManager`（位于 `src/main/browser/bounds-manager.ts`）**：
  - 渲染进程内置浏览器占位容器必须通过 `ResizeObserver` 将精确的逻辑坐标 `{ x, y, width, height }` 同步给主进程。
  - 渲染进程必须维护全局 `OverlayRegistry`（记录当前打开的模态弹窗、侧边抽屉、菜单），状态变化时立即通过 IPC 发送 `browser:overlay-state`。
- **三类浮层的标准防遮挡解法**：
  1. **侧边抽屉（如 Sniffer 嗅探面板、网盘目录抽屉）**：打开时**动态收缩 `WebContentsView` 的 `width`（或偏移 `x`）**，让抽屉以分栏形式并排显示，绝对不与视图重叠。
  2. **居中大弹窗 / 全局遮罩 Dialog / 设置弹窗**：打开瞬间主进程先对当前 `WebContentsView` 调用 `webContents.capturePage()` 返回静态截图 DataURL 给渲染进程做背景占位，同时立刻将原生 `WebContentsView` 移出可视区或 `setVisible(false)`；弹窗关闭后再恢复显示。
  3. **右键菜单与轻量浮动操作**：浏览器内右键菜单使用 Electron 原生 `Menu.popup()`；嗅探徽章（Sniffer Badge）固定放置于浏览器**顶栏/地址栏右侧或右侧固定工具条**内，严禁直接悬浮在 `WebContentsView` 画面上。

### 2.2 会话、内存与流媒体规范
- **持久化登录态**：所有内置浏览器标签页统一绑定 `partition: 'persist:browser'`，确保 YouTube、B 站及各大网盘登录态跨重启保留。
- **标签页闲置休眠**：非当前激活且未在播放音视频、未在抓流的标签页，闲置超过 15 分钟自动销毁底层 `WebContentsView` 仅保留 URL/标题/截图元数据，切回时懒重建。
- **双轨媒体嗅探去重**：`session.webRequest` 捕获流时必须完整保存当前请求快照的 `Cookie`、`Referer`、`Origin`、`User-Agent`；禁止下载时丢失鉴权头。
- **DRM 识别红线**：嗅探器解析 `.mpd`/`.m3u8` 时必须检查 `ContentProtection` / DRM 加密标识；命中 Widevine/FairPlay DRM 的流必须标记 `isDrmProtected: true`，在 UI 中明确提示“受 DRM 保护”并禁用下载按钮，避免产出损坏文件。

---

## 3. 代码架构与进程安全红线

### 3.1 严格分层与边界隔离
- **`src/main/**`**：仅存放 Electron 主进程、Sidecar 进程管理、SQLite、文件 IO、网络嗅探与网盘解析逻辑。严禁引入 React 或 DOM API。
- **`src/preload/**`**：仅通过 `contextBridge.exposeInMainWorld` 暴露最小化、强类型的 API。禁止直接暴露 `ipcRenderer` 原生对象。
- **`src/renderer/**`**：纯 React 19 UI 层。**严禁**导入任何 Node.js 内置模块（`fs`、`path`、`child_process`、`crypto` 等）或 `electron` 包。
- **`src/shared/**`**：存放纯 TypeScript 类型、枚举、IPC 通道契约与常量，禁止包含任何运行时平台依赖。

### 3.2 安全与通信约束
- 所有窗口与 `WebContentsView` 的 `webPreferences` 必须锁定：
  - `contextIsolation: true`
  - `nodeIntegration: false`
  - `sandbox: true`（内置浏览器视图必须启用沙箱）
- **类型安全 IPC**：所有 IPC 通道名与入参/出参结构必须在 `src/shared/ipc-channels.ts` 集中声明并由主/渲染进程共同引用，禁止散落硬编码字符串通道名。
- **250ms 进度节流红线**：`aria2c`、`yt-dlp`、`N_m3u8DL-RE`、`ffmpeg` 的高频进度输出必须在主进程内存聚合，通过定时器或节流器以 **最低 250ms 间隔（最高 4Hz）** 批量推送到渲染进程。严禁每收到一行 stdout 就发一次 IPC。
- **TypeScript 严格模式**：开启 `"strict": true`，禁止使用 `any`（第三方无类型库需编写 `.d.ts` 或使用 `unknown` + 类型守卫）。

---

## 4. 多内核 Sidecar 与 macOS 性能红线

- **统一内核管理 (`BinaryManager`)**：
  - 发布包全量内置目录为 `OmniDownloader.app/Contents/Resources/bin`（开发期暂存目录为 `resources/bin/<arch>`），确保终端用户开箱即用、**零外部依赖下载**。
  - 可选热更新覆盖目录固定为 `~/Library/Application Support/OmniDownloader/bin`；任何热更新下载的外部二进制在赋予可执行权限（`chmod +x`）前，**必须通过 SHA256 哈希校验**；校验失败立即删除文件并报错。
- **macOS APFS 磁盘优化**：
  - 启动 `aria2c` 时**必须**传递 `--file-allocation=trunc` 与 `--disk-cache=64M`（APFS 文件系统下严禁使用 `prealloc` 导致大文件卡顿）。
- **站点强制适配规则**：
  - 调用 `yt-dlp` 解析 YouTube 时必须注入内置 `Deno` 运行时路径以应对 JS/PO Token 挑战。
  - 下载 B 站 DASH 分离流（`.m4s`）时必须强制注入 `Referer: https://www.bilibili.com` 与匹配浏览器的 `User-Agent`，双轨完成后自动触发 `ffmpeg -c copy` 无损封装。
- **防僵尸进程**：所有通过 `child_process.spawn` 启动的 Sidecar 进程必须在 `ProcessRegistry` 登记，并在 Electron `before-quit` / `will-quit` 及未捕获异常时发送 `SIGTERM`（超时 3 秒升级 `SIGKILL`）彻底清理。
- **防休眠管理**：仅在存在活跃下载任务时通过 `powerSaveBlocker.start('prevent-app-suspension')` 阻止休眠；队列清空或全部暂停后必须立即释放锁。

---

## 5. 网盘直链解析插件与合规红线

- **解耦与安全热加载**：
  - 所有网盘解析逻辑必须实现 `src/shared/resolver-types.ts` 中定义的 `CloudDriveResolver` 接口，放置于 `src/main/resolvers/providers/`；用户数据目录 `resolvers/` 仅加载经过 **SHA256/签名清单校验的预编译 ESM `.js` 插件**，并在隔离的 `utilityProcess` / `worker_threads` 中运行。
  - 严禁在 `DownloadOrchestrator` 中写死任何具体网盘域名或 `if (url.includes('pan.baidu.com'))` 逻辑。
- **分享口令统一清洗**：
  - 所有用户输入和剪贴板文本必须先经过 `ShareTextParser`（支持短链 302 展开、杂乱文案过滤、全角/半角冒号、多种提取码关键词与 `?pwd=` 提取）。
- **防风控安全并发**：
  - `DownloadOrchestrator` 必须强制尊重每个解析器返回的 `recommendedSplit`（默认 4–8）与 `maxConcurrentTasks`（默认 1–2），严禁直接套用全局最高线程数（32/64）导致用户网盘账号被限速或封禁。
- **直链 401/403/410 自动续期熔断**：
  - SQLite 任务表必须持久化 `resolver_meta`（源链接、提取码、文件 ID、解析器 ID）。
  - 捕获直链失效错误时自动重新解析并通过 `aria2.changeUri` 无缝续传，但单任务必须强制设置 `maxRefreshRetries = 3` 熔断上限，防止无限死循环触发封号。
- **合规红线（不可逾越）**：
  - **严禁**内置或接入任何破解版、灰产/共享 SVIP Cookie 池、或绕过付费墙的非法爬虫逻辑。
  - 仅允许支持：公开免限速直链、用户本人在内置浏览器登录的自有账号会话、以及用户自行配置的第三方解析 Endpoint 或 OpenList/AList 实例。

---

## 6. Antigravity 智能体交付自检门禁（Definition of Done）

每次完成一个 Feature 或 Milestone 前，Agent 必须按顺序执行以下自检并全部通过，方可向用户汇报完成：

1. **类型与静态规范检查**：
   - 运行 `pnpm typecheck`（`tsc --noEmit`）零报错。
   - 检查新增的 `.tsx`/`.css` 文件：**0 个**裸 Tailwind 默认色类（`bg-gray-*` 等）、**0 个**重阴影类（`shadow-md/lg/xl`）、**0 个**渲染进程导入 Node/Electron 模块。
2. **M3 Expressive 视觉验收（涉及 UI 改动时必做）**：
   - 在 Antigravity 浏览器预览中同时检查 **Light Mode 与 Dark Mode** 截图。
   - 核验左侧 `78px` macOS 交通灯安全区、5 级 Surface 色彩层级、以及动态数字的 `tabular-nums` 防抖动。
3. **`WebContentsView` 防遮挡验收（涉及浏览器或弹窗改动时必做）**：
   - 在内置浏览器标签页激活状态下，依次打开“新建下载弹窗”、“嗅探抽屉”、“网盘目录树弹窗”、“设置抽屉”，确认所有浮层完整可见、无任何区域被原生浏览器画面裁切或覆盖。
4. **生命周期与稳定性验收（涉及主进程/引擎改动时必做）**：
   - 确认退出应用后系统无残留 `aria2c` / `yt-dlp` / `ffmpeg` 僵尸进程。
   - 确认高频下载场景下主进程到渲染进程的进度广播已做 `>= 250ms` 节流。