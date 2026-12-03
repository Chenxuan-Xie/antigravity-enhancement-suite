# Antigravity Gemini 娘桌面伴侣 v4.0 (`antigravity-gemini-pet`)

专为 **Antigravity Enhancement Suite** 打造的独立模块化 **粉金异瞳动漫猫娘「Gemini 娘」** 伴生宠物组件：完全零侵入官方 `app.asar`、按需安装、关闭即零残留（0 DOM / 0 Canvas / 0 定时器 / 0 CPU）。

---

## ✨ v4.0 核心升级亮点

1. **全量 106 款原生 `1280×720 @ 24fps` VP9-Alpha 透明真动画（1:1 复刻 `dsh-pet` 动作体系）**：
   - 彻底告别旧版静态贴图与扁平 SVG 贴纸，全面升级为逐帧绿幕精抠、双主题（浅色羊皮纸 `#FAF9F5` + 深色炭黑 `#1F1E1D`）视觉质检通过的 **106 款 720p 24fps 透明 `.webm` 动画**：
     - **核心 & 互动**：待机呼吸、东张西望、鼠标悬空拖拽、5 组点击回应、3 组移动步态；
     - **6 态工作联动 (`workStatus`)**：深度思考冒泡、忙碌工具控制台、清点归档、原地踱步等待、雀跃庆祝、垂头叹气恢复；
     - **6 档余额/额度状态 (`balance`) & 3 组碎碎念 (`whisper`)**：钱袋满溢 → 金袋叮当 → 如常 → 皱眉数金 → 袋空如洗 → 分文不剩；
     - **日常小动作（18 项）· 玩耍娱乐（27 项）· 吃什么美食（12 项）· 传统与四季时节（21 项）· 深度思考彩蛋（2 项）**。
   - **默认全量随机播放池**：开启 `randomAllAvailable` 后自动将当前所有已安装 `.webm` 纳入随机播放（内置 10 槽防近期重复环形队列），新增动画放进 `assets/webm/` 后每 45 秒静默热发现、即时纳入菜单与随机池。
2. **106 动作实测右缘零裁切停靠 + 启动虚化页自动隐身 + 跨端口后端持久化**：
   - 扫描全部 106 个宽画幅 `.webm` 的 Alpha 像素右边界，精确校准贴靠留白与视口右安全区：在确保工具环绕、画笔、气球、烟花等道具零裁切的前提下尽量贴紧聊天输入框最右侧；支持 `ResizeObserver` 实时追踪粘贴图片/多行输入顶边。
   - **启动虚化页防提前现身 (`agp-awaiting-page`)**：软件刚启动处于背景虚化/骨架加载态时自动隐藏，待正式对话工作区渲染就绪后优雅淡入。
   - **跨重启偏好持久化 (`/api/suite/pet-prefs`)**：气泡显隐、尺寸、随机池与停靠位置同步落盘至 `data/pet-prefs.json`，避免 Antigravity 每次重启切换随机本地端口导致 `localStorage` 重置。
3. **A/B 双缓冲零闪烁切换 + 60fps 反重力星辰滑行 + 定制 WAV 音效**：
   - `fetch → Blob URL` 内存缓存 + A/B 双 `<video>` 槽位 `0.18s` 交叉淡入淡出，彻底消除动作切换闪烁；首帧同比例裁剪 `idle.png` 占位海报确保冷启动像素级无缝衔接。
   - 独立 Canvas 粒子层在静止时自动休眠（0% 空闲 CPU），内置 7 套定制 WAV 音效、公历/农历节日时段感知与轻量倒计时待办。

---

## 📦 核心 18 款内置 vs 全量 106 款高清扩展包安装指南

为兼顾主套件在线一键安装的极速下载体验与完整动作库的可玩性，v4.0 采用**「核心内置 + 全量一键热扩充」**分层发行策略：

| 版本 | 动画数量 | 体积 | 包含范围 | 获取方式 |
| :--- | :---: | :---: | :--- | :--- |
| **核心精选包（仓库默认内置）** | **18 款** | `~55 MB` | `idle`、`turn`、`drag`、5 款点击回应、3 款移动步态、全部 6 态工作联动、`eat_token` | 安装主套件勾选 `geminiPet` 自动自带，开箱即用 |
| **全量 106 动作高清包（扩展包）** | **106 款** | `~356 MB` | 以上全部 18 款 + **6 档余额状态 + 3 款碎碎念 + 18 款日常小动作 + 27 款玩耍 + 11 款美食 + 21 款传统与四季时节 + 2 款思考彩蛋** | 运行下方一行命令即可安全校验并热解压至运行目录 |

### 方式一：一行 PowerShell 命令在线一键安装（推荐）

```powershell
irm https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/antigravity-gemini-pet/install-full-pack.ps1 | iex
```

### 方式二：离线安装本地下载的 ZIP 扩展包

若网络访问 GitHub Releases 较慢，可先在浏览器从 [Releases (`pet-pack-v4.0`)](https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/releases/tag/pet-pack-v4.0) 下载 `gemini-pet-v4-106-hd-pack.zip`，再执行：

```powershell
# 默认自动识别 ~/.gemini/antigravity-suite；如使用自定义运行目录，追加 -RuntimeDir "你的路径"
powershell -ExecutionPolicy Bypass -File .\antigravity-gemini-pet\install-full-pack.ps1 -ZipPath "D:\Downloads\gemini-pet-v4-106-hd-pack.zip"
```

### 方式三：手动解压热加载

直接将扩展包内 `webm/*.webm` 复制到运行目录 `<你的运行目录>\antigravity-gemini-pet\assets\webm\`。安装脚本内置严格文件名白名单（彻底防路径穿越），解压完毕后**无需重启 Antigravity**——桌宠将在 **45 秒内自动静默扫描上线**（或在桌宠右键菜单点击 **「🔄 重新扫描素材」** 立刻刷新），自动纳入所有分类面板与默认全量随机播放池！

---

## 🏗️ 主套件正式集成架构

- **模块注册**：在 `suite/modules.cjs` 中登记为 `geminiPet`（`runtimeDirs: ['antigravity-gemini-pet']`、`backendRoutes: ['/api/suite/pet-assets', '/api/suite/pet-prefs']`），仅勾选安装时才将本目录与素材复制到运行目录，未选则零磁盘占用。
- **静态素材与偏好路由**：`suite/api.mjs` 提供回环专属 `/api/suite/pet-assets`（含清单扫描、`HTTP 206 Range` 断点续传、严格文件名白名单与符号链接逃逸拦截）以及 `/api/suite/pet-prefs`（白名单字段校验 + 原子落盘），未安装返回 `501`、控制中心关闭返回 `403`。
- **渲染注入与隔离**：经 `antigravity-claude-skin/tools/build-i18n.js` 按需打包进渲染层，固定层 `z-index` 严格锁定在 `9920–9940`，控制中心关闭时立即调用 `window.__agyGeminiPetCleanup()` 释放所有 DOM、Canvas、Blob URL、定时器与音频资源。

---

## 🙏 致谢与授权

- 粉金异瞳猫娘形象灵感、定制 WAV 音效及反重力星辰拖尾设计源自 MIT 开源项目 **[oliverpan0755/antigravity-pet](https://github.com/oliverpan0755/antigravity-pet)**。
- 全量 106 项动作分类体系、A/B 双缓冲零闪烁切换、公历/农历时段感知与物理拖拽抛掷机制借鉴自 MIT 开源项目 **[PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)**。
- 完整第三方许可与非官方社区二创声明详见 [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)。
