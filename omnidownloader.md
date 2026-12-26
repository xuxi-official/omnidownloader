

---

# OmniDownloader (`omnidownloader`) — macOS 全功能下载器产品与技术总纲

## 1. 项目定位与目标平台

- **应用名称**：OmniDownloader（包名 / Slug：`omnidownloader`）
- **目标平台**：macOS（优先适配 Apple Silicon `arm64`，兼容 Intel `x64` 通用构建）
- **核心定位**：集 **全协议多内核高速下载**、**内置无代理媒体嗅探浏览器**、**插件化网盘直链解析** 于一体的 macOS 桌面全功能下载器，界面严格遵循 **Google Material Design 3 最新规范（Material 3 Expressive）**。

---

## 2. 技术栈与系统架构

### 2.1 应用层技术栈
| 模块 | 选型 | 说明 |
| :--- | :--- | :--- |
| **桌面容器** | Electron（最新稳定版） | 原生支持 `WebContentsView` 与 `session.webRequest`，实现**零代理、零根证书**深度网络抓流 |
| **前端框架** | Vite + React 19 + TypeScript | 高效渲染与强类型约束，适配 Antigravity 视觉预览与自动化验证 |
| **样式系统** | M3 Expressive CSS Variables + Tailwind CSS v4 | Tailwind **仅限用于布局/间距原子类**，严禁使用默认色板与阴影 |
| **色彩与动效** | `@material/material-color-utilities` + `motion` | 实现 HCT 动态取色与 M3 Expressive 弹簧物理动效 |
| **状态与持久化** | Zustand + SQLite (`better-sqlite3`) | 管理实时任务队列、下载历史、网盘元数据、站点配置与嗅探规则 |

### 2.2 推荐项目目录结构
```text
omnidownloader/
├── .antigravity/
│   └── rules.md                  # M3 Expressive 样式红线与工程防漂移规则
├── src/
│   ├── main/
│   │   ├── core/                 # DownloadOrchestrator、任务状态机、SQLite 持久化
│   │   ├── binaries/             # BinaryManager（内核检测、下载、SHA256 校验、热更新）
│   │   ├── engines/              # aria2c / yt-dlp / N_m3u8DL-RE / BBDown / ffmpeg 适配器
│   │   ├── browser/              # WebContentsView 多标签管理、双轨媒体嗅探引擎
│   │   ├── resolvers/            # 网盘直链解析插件层、ShareTextParser、BrowserAuthBridge
│   │   ├── macos/                # Menu Bar 状态栏、剪贴板监听、防休眠、原生通知、系统代理
│   │   └── ipc/                  # 类型安全 IPC 通信与 250ms 节流进度推送
│   ├── preload/                  # 安全上下文桥接脚本
│   ├── renderer/
│   │   ├── design-system/        # M3 Expressive Tokens、HCT 引擎、Spring 动效、核心组件库
│   │   ├── features/             # 任务列表、内置浏览器视图、网盘解析抽屉、设置中心、远端面板
│   │   └── stores/               # Zustand 状态管理
│   └── shared/                   # 主/渲染进程共享类型定义与协议枚举
└── extensions/
    └── browser-companion/        # 外部 Chrome / Arc / Safari 联动扩展（Manifest V3）
```

---

## 3. 核心功能模块规范

### 3.1 全协议多内核下载调度引擎（Sidecar 架构）

由统一的 `DownloadOrchestrator` 负责协议自动识别路由、队列调度、全局/单任务限速、断点续传与状态持久化。

| 下载类型 | 绑定内核 | 职责与特性 |
| :--- | :--- | :--- |
| **HTTP / HTTPS / FTP / SFTP / Metalink** | `aria2c` (JSON-RPC) | 多线程分片（可配 1–64 连接）、断点续传、自定义 Header/Cookie/Referer、限速 |
| **BitTorrent / Magnet 磁力链接** | `aria2c`（或 `libtorrent`） | DHT、PEX、uTP、Tracker 自动更新、选择性下载种子内文件、做种率与时长控制 |
| **主流视频平台（YouTube / B站 / X / TikTok 等 1000+ 站点）** | `yt-dlp` + `Deno` 运行时 | 分离轨解析、4K/8K/HDR/杜比视界、多语言音轨、字幕、封面、播放列表与频道批量拉取 |
| **B 站特化增强（可选辅助）** | `BBDown` | 大会员高码率、杜比全景声、XML/ASS 弹幕拉取与番剧特化处理 |
| **HLS (`.m3u8`) / DASH (`.mpd`) / 加密切片 / 直播录制** | `N_m3u8DL-RE` | 高并发切片下载、AES-128 自动解密、直播流实时录制与断线重连 |
| **混流 / 转码 / 元数据封装** | `FFmpeg` | 音视频无损合并（MP4/MKV）、音轨提取（FLAC/MP3/M4A）、章节/封面/软字幕内嵌 |

**`BinaryManager` 内核生命周期规范**：
- **统一存放目录**：`~/Library/Application Support/OmniDownloader/bin`。
- **全量内置零下载策略**：发布打包时通过 `scripts/bundle-sidecars.sh` 与 `electron-builder` `extraResources` 将 `aria2c`、`ffmpeg`、`yt-dlp`、`Deno`、`N_m3u8DL-RE`、`BBDown` 全量内置进 `OmniDownloader.app/Contents/Resources/bin/`，终端用户安装 `.dmg` 后**开箱即用，无需下载任何外部依赖**。
- 启动时后台异步检查 `yt-dlp` 等高频迭代内核的新版本（强制 SHA256 校验，保存至 `~/Library/Application Support/OmniDownloader/bin` 作为热更新覆盖层）。

---

### 3.2 内置多标签浏览器与双轨媒体嗅探引擎

- **浏览器内核**：基于 Electron `WebContentsView` 实现多标签页、前进/后退/刷新、地址栏、书签及持久化登录会话（`partition: 'persist:browser'`），支持登录 YouTube、B 站及各大网盘保持登录态。
- **闲置休眠**：长时间未激活的标签页自动休眠释放内存。
- **双轨媒体嗅探引擎**：
  1. **网络层无代理拦截**：挂载 `session.webRequest.onBeforeSendHeaders` 与 `onHeadersReceived`，按 URL 特征与 MIME Type（`.m3u8`、`.mpd`、`.m4s`、`.mp4`、`.webm`、`.flv`、`video/*`、`audio/*`、`application/vnd.apple.mpegurl`）结合体积阈值实时捕获并去重，完整记录请求对应的 `Cookie`、`Referer`、`Origin`、`User-Agent`。
  2. **站点 SPA 智能预解析**：监听 `did-navigate-in-page` 与主框架导航，命中 YouTube、B 站等支持站点时，后台静默执行 `yt-dlp --dump-json` 预加载画质列表、音轨、字幕与弹幕选项。
- **Sniffer 嗅探徽章与面板**：嗅探徽章固定放置在浏览器**顶栏/地址栏右侧或右侧固定工具条内**，禁止悬浮在 `WebContentsView` 原生画面之上；点击后以分栏式侧边抽屉展开清晰度/格式/字幕选择，自动携带当前浏览器 Session 的 Cookie 与请求头移交对应下载内核。

---

### 3.3 插件化网盘直链解析子系统（Cloud Drive Direct Link Resolver）

采用可热加载的插件化架构 `CloudDriveResolver`，避免网盘接口变动导致主程序重新发版。

#### 统一解析接口契约
```typescript
export interface ResolvedDownloadSource {
  url: string;
  headers: Record<string, string>;
  filename?: string;
  size?: number;
  expiresAt?: number;          // 直链过期时间戳
  recommendedSplit: number;    // 该网盘安全并发分片数（防风控）
  maxConcurrentTasks: number;  // 该网盘同时下载任务上限
  decryptStrategy?: 'none' | 'mega-aes-ctr';
}

export interface CloudDriveResolver {
  id: string;
  name: string;
  match(rawText: string): { url: string; password?: string } | null;
  listFiles(url: string, password?: string, authContext?: AuthContext): Promise<CloudFileNode[]>;
  resolveDirectLink(fileMeta: CloudFileNode, authContext?: AuthContext): Promise<ResolvedDownloadSource>;
}
```

#### 三级混合解析策略
1. **第一级 — 本地轻量原生插件（TS）**：
   - **蓝奏云（Lanzou）**：多域名镜像识别、提取码自动代入、单文件与文件夹递归抓取。
   - **Google Drive**：自动绕过大文件“无法扫描病毒”确认页（提取 `confirm`/`uuid` 参数）。
   - **OneDrive / SharePoint**：自动转换为直链下载链接。
   - **MediaFire / GitHub Release / HuggingFace / SourceForge**：CDN 节点与直链提取。
   - **MEGA**：集成轻量 Node 流式解密模块（如 `megajs`）进行边下边解 AES-CTR。
2. **第二级 — 内置浏览器联动解析（`BrowserAuthBridge`）**：
   - 覆盖 **夸克网盘、百度网盘、阿里云盘、115、PikPak、UC 网盘、123 云盘**。
   - 直接复用内置浏览器 `persist:browser` 的登录 Cookie / Authorization / Refresh Token，零门槛过扫码与滑块验证。
   - **网页抓链兜底模式**：当某网盘 API 改版失效时，自动通过 `WebContentsView` 打开分享页、填充提取码，并利用 `webRequest` 拦截网页真实高速下载链接及完整请求头转交 `aria2c`。
3. **第三级 — 外部节点与网盘网关扩展**：
   - **自定义解析 API（Custom Resolver Endpoint）**：支持用户配置外部解析端点，按标准 JSON 协议返回直链与 Header。
   - **OpenList / AList 挂载支持**：接入用户本地或 NAS 部署的 OpenList / AList 实例，统一浏览与高速拉取已挂载网盘资源。

#### 网盘解析核心协同机制
- **分享口令清洗器（`ShareTextParser`）**：支持直接粘贴含中文杂乱文案的分享文本，自动展开短链（302）、提取链接与各种格式的提取码（“提取码/访问码/密码/pwd”及 URL `?pwd=` 参数）。
- **防盗链 Header 严格透传**：将 `User-Agent`、`Cookie`、`Referer` 原封不动写入 `aria2c` 单任务选项。
- **直链过期无感续期（401/403/410 Auto-Refresh）**：SQLite 任务表记录 `resolver_meta`（原始分享链接、提取码、文件唯一 ID、解析器 ID）。捕获 `401/403/410` 时自动挂起、后台重新调用解析器刷新直链，并通过 `aria2.changeUri` 替换 URL 无缝断点续传（单任务上限自动重试 3 次，防死循环）。
- **分享目录树解析**：支持文件夹懒加载/递归勾选，下载到本地时自动还原原始目录结构。
- **插件热更新（安全隔离）**：网盘解析插件以**预编译 ESM `.js` + SHA256/签名清单校验**形式存放在用户数据目录 `resolvers/` 下，支持从远程规则仓库一键拉取更新，并在隔离的 `utilityProcess` / `worker_threads` 中加载执行。

---

### 3.4 扩展与效率增强功能

- **外部浏览器联动扩展**：提供轻量 Manifest V3 扩展（Chrome / Arc / Edge，预留 Safari 适配），通过本地 WebSocket 将外部浏览器正在播放的视频链接、下载链接及标签页 Cookie 一键推送到 OmniDownloader 接管。
- **智能分类与可视化命名模板**：按文件类型或来源域名自动分目录归档，支持如 `%(uploader)s/[%(upload_date)s] %(title)s.%(ext)s` 的命名规则编辑器。
- **YouTube / B 站深度增强**：
  - 集成 **SponsorBlock**：自动标记章节或裁剪广告插播与片头片尾。
  - **弹幕与双语字幕**：B 站自动拉取 XML 弹幕转 ASS 软字幕封装至 MKV；YouTube 自动下载双语字幕并支持合并软字幕。
- **订阅与定时追更（Watchlist / RSS）**：订阅 YouTube 频道、B 站 UP 主、播客或 BT/PT RSS 源，支持定时静默拉取与夜间低峰期自动限速计划。
- **独立代理与域名分流**：支持为下载器单独配置 HTTP/SOCKS5 代理及按域名分流规则（如 YouTube 走代理、B 站与国内网盘直连），自动同步 macOS 系统代理设置。
- **下载后自动化工作流（Post-Processing Hooks）**：支持自动 SHA256/MD5 校验、带密码本自动解压压缩包、自动转码移动设备友好的 HEVC 视频、以及执行自定义 Shell 脚本。
- **macOS 深度系统集成**：
  - **菜单栏微组件（Menu Bar Widget）**：顶部状态栏实时显示全局上下行速度与活跃任务进度。
  - **全局拖拽接管**：支持将链接或 `.torrent` 文件直接拖拽至 Dock 图标或轻量悬浮窗创建任务。
  - **剪贴板监听、防休眠与原生通知**：自动检测剪贴板中的下载链接/磁力链/网盘口令；下载期间通过 `powerSaveBlocker` 防止系统休眠；任务完成发送 macOS 原生通知。
- **远端 Aria2 RPC 接管模式**：支持一键切换底层引擎至远程 NAS（群晖等）或 OpenWrt 路由器上的 `aria2` 实例，将 OmniDownloader 作为高颜值远端下载控制台使用。

---

## 4. 严格 UI/UX 设计规范：Google Material Design 3 Expressive

> **设计红线（强制约束）**：严禁使用旧版 Material 2 大面积阴影卡片、通用管理后台风格或硬编码的 Tailwind 默认颜色/阴影类（如 `bg-gray-100`、`shadow-md`）。所有色彩、圆角、动效必须引用 `design-system` 中的 CSS Tokens，并配置 ESLint 规则强制拦截违规样式。

1. **HCT 动态配色与 5 级 Surface 容器层级**
   - 基于 `@material/material-color-utilities` 生成完整亮/暗双模式 Token。
   - 支持三种动态取色源：**跟随 macOS 系统强调色**、**自定义种子色**、**从当前正在下载视频的封面提取动态主题色**。
   - 严格通过 5 级表面色阶建立层次：`surfaceContainerLowest`（最底层内容区）→ `surfaceContainerLow` → `surfaceContainer` → `surfaceContainerHigh`（目录弹窗/抽屉）→ `surfaceContainerHighest`（悬浮卡片），禁止依赖厚重阴影。
2. **Expressive 弹簧物理动效（Spring Motion System）**
   - 基于 `motion` 封装 M3 Expressive Spring Tokens，严格区分 **Spatial（空间位移与形变，带自然弹性回弹）** 与 **Effects（色彩与透明度变化，无过冲）**。
   - 遵循桌面端距离自适应时长原则，弃用僵硬的线性/传统贝塞尔曲线。
3. **形状对比、交互形变与标志性组件**
   - **桌面端自适应脚手架**：左侧可折叠 **Navigation Rail / Navigation Drawer**（全部任务、下载中、已完成、内置浏览器、网盘管理、订阅追更、回收站、设置）；顶部为 **Expressive Search App Bar**，与 macOS `titleBarStyle: 'hiddenInset'` 的红黄绿交通灯做精确的 **78px 左侧安全区对齐**。
   - **口令智能 Chip 化**：将含提取码的网盘分享文案粘贴进顶部 Search App Bar 时，自动提取链接并将提取码转化为带网盘图标的 **Expressive Input Chip**（如 `提取码: A1b2`）吸附在输入栏内，支持点击微调。
   - **Wavy Linear Progress Indicator（波浪进度条）**：活跃下载任务采用平滑动态 SVG/Canvas 波浪进度条；暂停时通过弹簧动效平滑拉直为直线；触发网盘 403 自动续链或解析中时，无缝过渡为 **Shape-morphing Loading（形变加载指示器）** 并提示 `正在自动续期直链...`，不弹打断式报错框。
   - **核心交互控件**：悬停/按下触发圆角形变的 **Expressive FAB / 按钮**、**Split Button**（如“一键默认画质下载 + 下拉选清晰度/仅复制直链”）、**Connected Button Groups**（批量操作栏）、**Expressive Filter Chips**（协议/文件类型筛选）、**Expressive Menus**（分段圆角菜单）及 **Expressive Modal Sheet**（网盘目录树选择弹窗）。
4. **富有表现力的字体排版（Expressive Typography）**
   - 英文与数值使用 **Google Sans Flex**（全量速度、进度百分比、剩余时间强制启用 `font-variant-numeric: tabular-nums` 防止数字抖动），中文回退至 `PingFang SC` / `Noto Sans SC`。
   - 关键统计数据（如全局实时速率 `42.8 MB/s`）与标题使用阶梯字重与大字号建立视觉焦点（Hero Moment）。

---

## 5. 已知工程难题、风险与强制解决方案

开发过程中必须在架构层预先规避以下 12 类高频问题：

| 编号 | 潜在问题 / 风险 | 成因分析 | 强制工程解决方案 |
| :--- | :--- | :--- | :--- |
| **P1** | **YouTube 反爬与 `PO Token` / JS 挑战** | YouTube 频繁升级校验，纯 `yt-dlp` 易遇机器人拦截或 403 限速 | 随需下载/集成 `Deno` 运行时解算 JS 挑战；内置 `yt-dlp` 启动异步热更新；主进程通过 `session.cookies.get()` 临时导出 Netscape 格式 `cookies.txt`（`0600` 权限，任务后清理），并预留 `bgutil-ytdlp-pot-provider` 与手动 PO Token 入口 |
| **P2** | **B 站高画质音视频分离与 403 防盗链** | 1080P+/4K 采用 DASH 分离轨（`.m4s`），直接请求单链报 403 或无声 | 下载引擎强制注入 `Referer: https://www.bilibili.com` 与匹配 `User-Agent`，双轨拉取后自动调用 `ffmpeg -c copy` 无损混流 |
| **P3** | **Electron `WebContentsView` 层级遮挡弹窗** | `WebContentsView` 属于原生 OS 视图层，会覆盖在 React DOM 的 M3 Dialog、右键菜单、抽屉之上 | 1) 侧边抽屉展开时动态收缩/偏移 `WebContentsView` 的 `bounds`；2) 居中大弹窗打开前调用 `capturePage()` 做背景占位并隐藏原生视图；3) 嗅探徽章固定在顶栏/地址栏右侧工具条内，禁止悬浮于原生画面之上 |
| **P4** | **版权保护流（Widevine DRM）误导下载** | Netflix、Disney+ 及部分版权番剧使用 EME/Widevine 加密，切片无法直接播放 | 嗅探器检测 `ContentProtection` / DRM `EXT-X-KEY` 标识，在列表中明确标注“受 DRM 保护”并禁用误导性下载 |
| **P5** | **macOS Gatekeeper 拦截与公证失败** | 未签名的主应用及内嵌 Sidecar 二进制在其他 Mac 上会被提示“已损坏” | 构建脚本支持分别打包 `arm64` / `x64` 二进制；分发阶段必须使用 Apple Developer ID 对主程序及 **每一个 Sidecar 二进制文件** 开启 Hardened Runtime 签名并执行公证（自用阶段提供 `xattr -cr` 辅助脚本） |
| **P6** | **内存飙升与 APFS SSD 写入卡顿** | 多标签浏览器 + `aria2c` 高并发写盘 + 高频 IPC 进度广播导致界面掉帧 | 启用标签页闲置休眠；`aria2c` 强制配置 `disk-cache=64M` 与 APFS 最优分配模式 `file-allocation=trunc`；主进程向渲染进程推送进度做 `250ms` 节流 |
| **P7** | **多轮迭代导致 M3 Expressive 样式漂移** | AI 编写新页面时易混入默认 Tailwind 色值、硬阴影或非弹簧动效 | 建立 `.antigravity/rules.md` 强约束规则，并配置 ESLint 规则禁止裸颜色/阴影类，强制走 `design-system` 组件库 |
| **P8** | **网盘高并发触发风控/账号限速** | 百度、夸克、115 等对单文件 32/64 线程极其敏感，易瞬间限速或封 Cookie | 禁止全局一刀切高并发；由每个 Resolver 指定安全 `recommendedSplit`（默认 4–8）与 `maxConcurrentTasks`（默认 1–2），高并发需用户在高级设置显式确认 |
| **P9** | **免费网盘账号服务端带宽限制与合规风险** | 部分网盘在服务端限速，且集成黑产/共享 SVIP 池存在封号与法律风险 | **严禁内置任何破解/灰产账号池**；坚持合规路线：支持用户自有账号/OpenAPI 满速 + 免限速网盘满速 + 用户自建解析节点/OpenList 接入 |
| **P10** | **网盘分享文案格式杂乱导致提取失败** | 文案含短链、全角冒号、多种提取码关键词或 URL Query 参数 | 实现独立的 `ShareTextParser` 模块，统一覆盖短链 302 展开、正则多关键词提取码识别与 `?pwd=` 参数读取 |
| **P11** | **网盘前端加密与接口频繁变更** | 签名算法和 WAF Token 变动快，写死在主程序内维护成本极高 | 解析器采用独立热加载插件目录（`resolvers/`），支持从远程规则仓库一键拉取更新，辅以内置浏览器 `webRequest` 抓链兜底 |
| **P12** | **特殊加密流与客户端 UA 强制校验** | MEGA 客户端侧加密无法直接走 `aria2c`；部分网盘大文件拒绝网页 UA | MEGA 路由至内置 Node 流式解密下载管线；强制校验客户端 UA 的网盘在请求头层做对应特征适配，无法绕过时输出清晰状态指引 |

---

## 6. 分阶段开发里程碑与并行 Agent 执行计划

请将实施过程拆分为以下 5 个 Milestone，并在规划中明确标注可并行拆分的 Agent 工作流：

- **Milestone 1：项目脚手架与 M3 Expressive 设计系统（UI Agent）**
  - 初始化 Electron + Vite + React 19 + TS + Tailwind v4 项目，配置 `hiddenInset` 标题栏与 78px 安全区。
  - 实现 HCT 动态配色引擎、亮暗模式同步、Spring Motion 工具、波浪进度条、形变按钮/加载器、Split Button、Connected Button Groups、Search App Bar 与桌面端脚手架。
  - **验收标准**：在内置浏览器中渲染组件画廊（Component Showcase）并截图验收，确认零 M2 残留、零硬编码 Tailwind 颜色。
- **Milestone 2：多引擎 Sidecar 与统一任务调度（Core Engine Agent）**
  - 实现 `BinaryManager`、`DownloadOrchestrator`、SQLite 持久化及 `aria2c` / `yt-dlp` (+ `Deno`) / `N_m3u8DL-RE` / `ffmpeg`（及可选 `BBDown`）适配器。
  - 完成协议自动路由、BT 选文件、APFS IO 参数优化及 `250ms` IPC 进度节流。
  - **验收标准**：通过单元测试与真实链接验证 HTTP 多线程、Magnet、YouTube 4K、B 站 1080P+ 混流与 `.m3u8` 完整下载流程。
- **Milestone 3：内置多标签浏览器与双轨媒体嗅探（Browser Agent）**
  - 基于 `WebContentsView` 实现多标签浏览器、`persist:browser` 持久化会话、闲置休眠与 bounds 防遮挡协调。
  - 实现 `webRequest` 网络拦截 + SPA 页面自动预解析 + DRM 识别 + Sniffer FAB 悬浮抽屉与 Cookie/Header 自动移交。
  - **验收标准**：在内置浏览器打开 YouTube 与 B 站播放页，自动嗅探画质与流地址，一键带登录态无报错创建下载任务且弹窗不被视图遮挡。
- **Milestone 4：插件化网盘直链解析子系统（Resolver Agent）**
  - 实现 `CloudDriveResolver` 插件引擎、`ShareTextParser`、第一批原生插件（蓝奏、Google Drive、OneDrive、MediaFire、GitHub、MEGA 流式解密）、`BrowserAuthBridge` 联动与抓链兜底、以及 OpenList/AList 与自定义 API 接入。
  - 打通 401/403/410 自动续链、安全并发策略及 M3 Expressive Input Chip 口令识别与目录树选择弹窗。
  - **验收标准**：粘贴杂乱分享文案自动拆出链接与提取码 Chip；文件夹链接正确渲染目录树；模拟直链过期后无弹窗静默完成续链续传。
- **Milestone 5：扩展效率功能、macOS 深度集成与打包发布（Release Agent）**
  - 集成菜单栏速度微组件、剪贴板监听、拖拽悬浮接管、防休眠、原生通知、独立代理分流、智能归档命名、SponsorBlock/弹幕字幕、RSS 追更、下载后 Hooks、远端 Aria2 RPC 接管与外部浏览器扩展脚手架。
  - 配置 macOS `arm64`/`x64` 打包脚本、Sidecar 签名与公证配置。
  - **验收标准**：完成端到端集成测试并成功构建可独立运行的 macOS `.dmg` / `.app` 包。