# OmniDownloader (`omnidownloader`)

面向 **macOS (Apple Silicon `arm64`)** 的全功能桌面高速下载器，集 **多内核高速下载**、**内置无代理媒体嗅探浏览器** 与 **插件化网盘直链解析** 于一体，界面遵循 **Google Material Design 3 Expressive** 规范。

> **开箱即用，零外部依赖**：发布版 `.dmg` 已全量内置 6 个 Sidecar 下载与处理内核，安装后无需用户手动下载任何依赖。

---

## 下载安装

- 前往 [Releases (v0.1.0)](https://github.com/xuxi-official/omnidownloader/releases/tag/v0.1.0) 下载最新安装包：
  - [`OmniDownloader-0.1.0-arm64.dmg`](https://github.com/xuxi-official/omnidownloader/releases/download/v0.1.0/OmniDownloader-0.1.0-arm64.dmg)（约 195 MB）
- 若在未签名环境下首次打开提示「已损坏」，可在终端执行：
  ```bash
  xattr -cr /Applications/OmniDownloader.app
  ```
  或运行仓库自带的 [`scripts/mac-fix-quarantine.sh`](scripts/mac-fix-quarantine.sh)。

---

## 核心特性

### 1. 全协议多内核高速调度（内置 Sidecar）
| 内核 | 职责 |
| :--- | :--- |
| **`aria2c`** | HTTP / HTTPS / FTP / BT / 磁力链接多线程下载（APFS `--file-allocation=trunc --disk-cache=64M` 优化） |
| **`yt-dlp` + `Deno`** | YouTube / B 站等 1000+ 站点解析，支持 `Deno` JS 挑战解算、临时 Netscape Cookie 注入与国内站点直连绕过代理 |
| **`N_m3u8DL-RE`** | HLS (`.m3u8`) / DASH (`.mpd`) / AES-128 加密切片与直播流下载 |
| **`BBDown`** | B 站高码率与弹幕特化辅助 |
| **`ffmpeg`** | `.m4s` 音视频无损自动合并及 `MP4 / MKV / M4A / MP3` 格式转换 |

### 2. 内置无代理多标签浏览器与媒体嗅探
- 基于 Electron `WebContentsView` 与 `persist:browser` 持久化会话，零代理、零根证书拦截。
- 自动拦截 `target="_blank"` / `window.open`（如 B 站视频卡片）并在内置新标签页打开，完整保留嗅探功能。
- 顶栏集成嗅探徽章与分栏式抽屉（`ResizeObserver` 坐标同步，避免原生视图遮挡弹窗）。
- 自动识别 Widevine / FairPlay / PlayReady DRM 保护流，禁用误导性下载。
- 针对 `.m4s` 分离轨支持一键整页合并下载与 `MP4 / MKV / M4A / MP3` 格式选择。

### 3. 插件化网盘直链解析
- 内置 `ShareTextParser`：自动清洗杂乱分享文案、展开短链 302、提取提取码并在搜索栏转化为 `InputChip`。
- 支持 GitHub Release / HuggingFace、Google Drive、蓝奏云、OpenList / AList 网关，以及经 SHA256 清单校验的外部 ESM `.js` 插件目录。
- 支持 `401 / 403 / 410` 自动续链熔断（单任务上限 3 次）与网盘安全并发策略。

### 4. 自定义线程与高级设置
- **多线程自定义（1–64 线程）**：支持全局默认线程设置与新建任务单次覆盖，联动 `aria2c` / `yt-dlp` / `N_m3u8DL-RE`（网盘任务默认限制 `<= 8` 线程防风控）。
- **高级设置面板**：
  - 代理与分流（跟随系统 / 强制直连 / 自定义 HTTP 或 SOCKS5 代理 + 国内视频站点自动直连开关）
  - 全局限速与同时下载任务上限（1–10 个）
  - `yt-dlp` 文件命名模板、自定义 `User-Agent`、可选 YouTube `PO Token`
  - 剪贴板下载链接监听与默认关闭的自定义 Shell Hook（需显式确认风险）

### 5. Material 3 Expressive 桌面设计
- 基于 `@material/material-color-utilities` 的 HCT 动态配色与亮/暗双模式 **5 级 Surface 容器色阶**。
- 基于 `motion` 的 Spring 弹簧动效、`WavyLinearProgress` 波浪进度条、`ShapeMorphingLoader` 形变加载器、`tabular-nums` 等宽跳动数字。
- 顶部 Search App Bar 精确预留 macOS `hiddenInset` 交通灯 `78px` 安全区。
- 首次启动自带 4 步新手引导与内置引擎完整性自检。

---

## 技术栈

- **桌面容器**：Electron 33 + `electron-vite` + `electron-builder`
- **前端**：React 19 + TypeScript (strict) + Vite 6 + Tailwind CSS v4
- **设计与动效**：`@material/material-color-utilities` + `motion` + `lucide-react`
- **状态与持久化**：Zustand + 零原生依赖原子 JSON 存储（避免 Electron/Node ABI 崩溃）

---

## 本地开发与打包

### 环境要求
- Node.js `>= 20`（当前推荐 `v22+`）
- macOS Apple Silicon (`arm64`)

### 常用命令
```bash
# 安装依赖
npm install

# 启动 Electron 开发模式
npm run dev

# 启动纯 Web 预览模式
npm run dev:web

# 静态检查（类型 / ESLint / M3 Expressive 设计红线）
npm run typecheck
npm run lint
npm run check:rules

# 构建生产包
npm run build

# 暂存 Sidecar 内核并打包 macOS arm64 .dmg
npm run stage:sidecars
CSC_IDENTITY_AUTO_DISCOVERY=false ./node_modules/.bin/electron-builder --mac --arm64
```

> 打包前可将全部 6 个 `arm64` 二进制放入 `resources/bin/arm64/`（已被 `.gitignore` 忽略），`electron-builder` 会自动将其封装进 `OmniDownloader.app/Contents/Resources/bin/`。

---

## 项目结构

```text
omnidownloader/
├── .antigravity/rules.md         # M3 Expressive 样式红线与工程强制规则
├── omnidownloader.md             # 产品与技术架构总纲
├── extensions/browser-companion/ # 外部浏览器 MV3 联动扩展脚手架
├── scripts/
│   ├── bundle-sidecars.sh        # 打包机暂存 Sidecar 脚本
│   ├── check-m3-rules.mjs        # M3 样式红线静态检查
│   └── mac-fix-quarantine.sh     # 移除 macOS Gatekeeper 隔离属性
└── src/
    ├── main/                     # 主进程（调度器、引擎、浏览器、嗅探、解析、macOS 集成）
    ├── preload/                  # 安全上下文桥接（contextIsolation + sandbox）
    ├── renderer/                 # React 19 UI 层（design-system、features、stores、services）
    └── shared/                   # 共享类型、IPC 通道契约与 Resolver 接口
```

---

## 合规说明

本项目严禁并拒绝内置任何破解版、灰产/共享账号池或绕过版权保护（DRM）的下载功能。
