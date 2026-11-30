<div align="center">

**简体中文** · [English](docs/readme/README_en.md)

<br />

<img src="./assets/banner-hero.svg" width="100%" alt="Antigravity Enhancement Suite — Claude 书卷风换肤、2867+ 全量汉化、多账号热切 v2、独立本机 API 反代组件与效率套件" />

<br />

<p align="center">
  <img src="https://img.shields.io/badge/Antigravity-v2.22--v2.33%2B-D97757?style=for-the-badge" alt="适用版本 Antigravity v2.22-v2.33+" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge" alt="平台 Windows 10/11" />
  <img src="https://img.shields.io/badge/i18n-2%2C867%2B%20%E8%AF%8D%E6%9D%A1-2E7D47?style=for-the-badge" alt="汉化词条 2867+" />
  <img src="https://img.shields.io/badge/app.asar-%E9%9B%B6%E6%94%B9%E5%86%99%E6%97%A0%E6%8D%9F-6F5B4B?style=for-the-badge" alt="官方 app.asar 零改写" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-141413?style=for-the-badge" alt="License MIT" /></a>
</p>

<p align="center">
  <a href="#-核心能力全景"><strong>✨ 核心亮点</strong></a> &nbsp;·&nbsp;
  <a href="#-精美界面与功能画廊"><strong>🎨 界面画廊</strong></a> &nbsp;·&nbsp;
  <a href="#-快速开始一键安装"><strong>🚀 一键安装</strong></a> &nbsp;·&nbsp;
  <a href="#五独立功能组件本地-api-反代网关-antigravity-reverse-proxy默认关闭"><strong>🌐 独立反代组件</strong></a> &nbsp;·&nbsp;
  <a href="#️-工作原理与系统架构"><strong>🏗️ 系统架构</strong></a> &nbsp;·&nbsp;
  <a href="#-隐私与安全边界"><strong>🔒 安全声明</strong></a>
</p>

</div>

---

## ✨ 核心能力全景

**Antigravity Enhancement Suite** 是专为 **Google Antigravity 2.0 桌面端（Windows）** 打造的一站式开源增强套件。全程遵循 **零改写官方 `app.asar`** 红线，通过外置无损引导与本机回环后台服务提供 **14 项独立开关** 与 **4 项外观排版设置**——安装后点击左侧 **「增强套件控制中心」**，每一项能力都可随时热切换启停。

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎨 Claude 书卷双色皮肤</h3>
      <p>复刻 Claude Desktop 标志性的 <strong>羊皮纸暖白 (<code>#FAF9F5</code> / 侧栏 <code>#F0EEE6</code>)</strong> 与 <strong>暖炭黑深色 (<code>#1F1E1D</code> / 侧栏 <code>#161514</code>)</strong>，完整适配新版内嵌壳层与毛玻璃气泡；内置离线 <code>Source Serif 4</code> 衬线混排及三档阅读宽度（<code>51rem</code> / <code>68rem</code> / <code>92%</code>）实时切换。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🇨🇳 简体中文全量汉化 2.0</h3>
      <p>融合并自动跟随上游 <a href="https://github.com/Silas-02/antigravity-desktop-cn">antigravity-desktop-cn</a>（含每日同步工作流），完整补齐 Antigravity v2.22–v2.33+（<strong>2,867+ 条静态词条 + 动态参数化句式引擎</strong>），覆盖主界面、插件市场、账户套餐页、轮次无障碍提示与原生菜单；关闭即无损还原英文。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>👥 Google 多账号无缝热切 v2</h3>
      <p>参考 <code>Antigravity-Manager</code> 升级高可靠热切机制：<strong>凭据双写（scoped + legacy）+ 文件降级同步（<code>jetski-standalone-oauth-token</code>）+ 写后读回校验 + <code>language_server.exe</code> 重生确认 + 单飞并发锁</strong>；置顶高亮 <strong>Gemini 优先配额</strong>、<code>loadCodeAssist</code> 套餐标识与一键智能切至最优余量账号。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🔌 第三方 API 中转与并发测速赛马</h3>
      <p>原生聊天框直连 <strong>OpenAI / Anthropic</strong> 中转站，提供 6 大预设、共享服务商密钥、关键词检索批量导入模型、每模型独立思考强度及 Token 实测统计；内置 <strong>🏁 全模型并发测速赛马</strong> 与 <strong>「⚡ 选用最快」</strong>，官方与中转模型可在同一对话无损混用。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📑 独创生产力效率套件</h3>
      <p>包含 <strong>⚡ 模型旁实时 <code>tok/s</code> 输出测速</strong>、<strong>📂 侧边万能文件无损预览（PDF / Word / Excel / PPT / UTF-16 / ZIP / SQLite / ipynb）</strong>、<strong>⇄ 同会话代码演进 Diff</strong>、<strong>🎨 零信任 HTML/SVG 沙盒</strong>、<strong>📌 跨会话暂存匣 (<code>Alt+B</code>)</strong>、<strong>🛡️ 发送前密钥防漏护栏</strong>、<strong>✦ 参数化提示词库 (<code>Alt+P</code>)</strong>、<strong>🧘 沉浸阅读 (<code>Alt+Z</code>)</strong> 与 <strong>⌘ 全能命令面板 (<code>Alt+K</code>)</strong>。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🌐 独立组件：本地 API 反代网关（默认关闭）</h3>
      <p>作为独立功能模块 <code>antigravity-reverse-proxy/</code>（安装器与控制中心均为<strong>默认关闭</strong>的独立组件），拥有专属管理面板与可选侧栏入口：自由勾选已授权 Google 账号入池，提供 <strong>OpenAI (<code>/v1</code>) · Anthropic (<code>/v1/messages</code>) · Gemini (<code>/v1beta</code>)</strong> 三协议回环网关（<code>127.0.0.1</code>）、本机 Key 鉴权与 <code>429</code> 自动故障转移。<br /><sub>⚠️ 反代存在封禁或封号风险，请充分评估后按需开启。</sub></p>
    </td>
  </tr>
</table>

---

## 🎨 精美界面与功能画廊

> [!NOTE]
> 以下所有展示图与 20 fps 动图均由本套件真实前端组件在隔离预览中渲染，账号、邮箱、配额、密钥及对话数据均为匿名虚构示例，不含任何真实个人信息或有效凭据。

### 🏛️ 首页视觉 · 浅色羊皮纸 & 深色暖炭黑

<p align="center">
  <img src="./assets/hero-banner.png" width="100%" alt="浅色羊皮纸主界面：左侧增强套件控制中心、接入中转 API 与 Token 消耗统计" />
  <br />
  <sub>▲ <strong>羊皮纸暖白主页</strong>：左侧集成「增强套件控制中心」「接入中转 API」与中转 Token 统计，原生排版清爽护眼。</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/demo-skin-i18n.gif" width="100%" alt="白天与黑夜皮肤实时无感切换动图（20fps）" />
      <br />
      <sub><strong>☀️ / 🌙 实时无感换肤（20 fps 演示）</strong><br />控制中心支持白天、黑夜与跟随系统三档模式，无需重启即时生效。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/theme-dark.png" width="100%" alt="暖炭黑深色主题高清界面" />
      <br />
      <sub><strong>🌙 暖炭黑深色护眼画布</strong><br />低眩光暖炭黑底色 + 米白正文 + 内嵌侧栏与毛玻璃质感完整统一。</sub>
    </td>
  </tr>
</table>

---

### 🎛️ 增强套件控制中心 · 独立功能组件 `antigravity-reverse-proxy`（默认关闭）

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/suite-control-center.png" width="100%" alt="增强套件控制中心：五大独立功能模块与 14 项细粒度开关" />
      <br />
      <sub><strong>🎛️ 增强套件控制中心</strong><br />顶部快捷键胶囊 + 五大独立模块开关 + 字体/字号/阅读宽度即时生效；点击反代卡片「⚙️ 配置账号池」直达独立管理面板。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/showcase-reverse-proxy.png" width="100%" alt="独立组件 antigravity-reverse-proxy 管理面板：显眼风险警示、默认关闭总开关、逐账号勾选反代池与三协议一键复制" />
      <br />
      <sub><strong>🌐 独立组件：本地 API 反代网关（默认关闭）</strong><br />独立弹窗与启用后专属侧栏入口 · 红色封号风险警示 · 自选账号池 · OpenAI / Anthropic / Gemini 三协议一键复制。</sub>
    </td>
  </tr>
</table>

---

### ⚡ 模型右侧实时输出测速 · 生产力效率套件全景

<p align="center">
  <img src="./assets/showcase-token-speed.png" width="100%" alt="输入框模型选择器正右侧水平同排挂载输出速度胶囊，点击展开简洁单卡当前速度详情" />
  <br />
  <sub>▲ <strong>当前对话实时输出速度监测 (<code>tok/s</code>)</strong>：紧邻模型选择器正右侧同排挂载，自动剥离工具等待耗时；点击展开单卡详情面板，直观呈现当前 <code>tok/s</code>、字符速率 (<code>字/s</code>)、生成量 (<code>tok</code>) 及 API Usage 实测 / 本地估算标注。</sub>
</p>

<p align="center">
  <img src="./assets/showcase-workflow-suite.png" width="100%" alt="生产力效率套件全景：Alt+K 全能命令面板、侧边万能文件无损预览、同会话代码演进 Diff 与跨会话暂存匣/密钥防漏护栏" />
  <br />
  <sub>▲ <strong>生产力效率套件全景</strong>：<code>Alt+K</code> 全能命令面板 · 零依赖侧边文件预览（PDF / Office / ZIP / SQLite / UTF-16）· <code>⇄</code> 代码演进 Diff · <code>Alt+B</code> 跨会话暂存匣与发送前密钥防误发护栏。</sub>
</p>

---

### 👥 多账号无缝热切 v2 · Gemini 优先配额洞察

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/account-quota-menu.png" width="100%" alt="输入框旁紧凑账号配额胶囊与一键智能切换菜单" />
      <br />
      <sub><strong>⚡ 输入框紧凑配额胶囊</strong><br />精准匹配当前模型池的最低周期额度（周 / 5h）与重置倒计时，支持一键切换最优余量账号。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/account-settings.png" width="100%" alt="原生设置页多账号热切换卡片：AI Ultra 套餐徽标与 Gemini/Claude 同屏配额对比" />
      <br />
      <sub><strong>👥 原生设置页多账号管理卡片</strong><br />自动识别 <code>AI Ultra / AI Pro</code> 套餐，置顶高亮 Gemini 实时配额，凭据双写校验切号不掉登录。</sub>
    </td>
  </tr>
</table>

<details>
<summary>🎬 展开查看多账号热切换动态演示（20 fps）</summary>
<p align="center">
  <img src="./assets/demo-account-switcher.gif" width="100%" alt="原生账号设置页无感热切换与配额刷新动图" />
</p>
</details>

---

### 🔌 第三方 API 中转站 · 批量导入 · 思考强度与 Token 统计

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/api-model-manager.png" width="100%" alt="第三方 API 模型管理面板与六大服务商预设" />
      <br />
      <sub><strong>🔌 服务商共享密钥与预设管理</strong><br />支持 OneAPI/NewAPI、DeepSeek、OpenRouter、硅基流动、OpenAI 与 Anthropic，一处改 Key 全局同步。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/provider-batch-import.png" width="100%" alt="拉取模型列表后关键词实时过滤与一键批量导入" />
      <br />
      <sub><strong>📦 拉取模型实时过滤与批量导入</strong><br />拉取 <code>/v1/models</code> 后按关键词实时筛选并一键全选导入，支持并发测速赛马优选最快节点。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/demo-model-switcher.gif" width="100%" alt="原生输入框菜单选择中转模型与思考强度动图（20fps）" />
      <br />
      <sub><strong>🧠 同菜单切换模型与思考强度（20 fps）</strong><br />官方与中转模型统一呈现，悬停即选各模型独立思考深度，按会话自动隔离记忆。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/relay-chat-and-usage.png" width="100%" alt="中转模型原生对话布局、工具状态展示与左侧 Token 消耗统计表" />
      <br />
      <sub><strong>📊 原生中转会话与真实 Token 消耗表</strong><br />完整展示思考流、工具调用状态与本轮/累计 Token（仅统计中转接口实测返回值，绝不虚构）。</sub>
    </td>
  </tr>
</table>

<details>
<summary>🖼️ 展开查看思考强度二级菜单高清截图</summary>
<p align="center">
  <img src="./assets/model-reasoning-menu.png" width="100%" alt="原生模型菜单与中转 Claude 思考强度子菜单高清截图" />
</p>
</details>

---

## ⌨️ 效率快捷键速查

| 快捷键 | 功能入口 | 核心能力 |
| :---: | :--- | :--- |
| **`Alt + K`** | **⌘ 全能命令面板** | 模糊检索一键换肤、切号、全模型并发测速赛马、调整阅读宽度、打开本地反代池配置、注入暂存上下文与恢复未发草稿 |
| **`Alt + P`** | **✦ 提示词灵感库** | 内置精选工程/科研模板，支持 `{{变量名:默认值}}` 动态表单实时填空、JSON 导入导出与「🕒 未发草稿时光机」 |
| **`Alt + B`** | **📌 跨会话暂存匣** | 划词或按轮次归集核心公式、架构约束与结论，在任意新对话中一键打包注入 `<CONTEXT_PINBOARD>` 上下文 |
| **`Alt + O`** | **📑 对话目录与导出** | 轮次与 `H1~H3` 跳转、上下文估算 Token 水位条、`★` 星标筛选、`🚀 长对话精简接力包`、纯净 `.md` / Claude 书卷单文件 `.html` 导出 |
| **`Alt + Z`** | **🧘 沉浸专注阅读** | 一键隐藏外层侧栏与干扰元素，专注长文精读与代码评审，随时点击退出胶囊或再按 `Alt+Z` 还原 |

---

## 🚀 快速开始（一键安装）

### 环境要求
- **操作系统**：Windows 10 / 11（64 位）
- **运行环境**：已安装 [Node.js](https://nodejs.org/) **22 及以上版本**
- **目标软件**：已安装 Google Antigravity 桌面客户端（全面兼容 **v2.22 – v2.33+**）

### 方式一：一行命令在线安装（推荐）

在 PowerShell 中直接粘贴执行：

```powershell
& { $installer = Join-Path $env:TEMP 'agy-suite-install.ps1'; Invoke-WebRequest 'https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.ps1' -OutFile $installer; powershell -NoProfile -ExecutionPolicy Bypass -File $installer }
```

### 方式二：下载 ZIP 或克隆仓库本地安装

下载 [仓库 ZIP](https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/archive/refs/heads/main.zip) 解压后，直接双击 **`双击一键安装.cmd`** 勾选需要的功能即可。**安装完成后，下载或克隆的源文件夹可随时移动或删除。**

```powershell
git clone https://github.com/Chenxuan-Xie/antigravity-enhancement-suite.git
cd antigravity-enhancement-suite

# 打开可视化功能选择窗口
powershell -ExecutionPolicy Bypass -File .\install-all.ps1

# 只启用中文汉化，保留官方原版外观（不注册计划任务）
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Modules i18n -NoUi

# 自定义固定运行时目录或 Antigravity 安装目录
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -RuntimeDir "D:\AppsData\antigravity-suite" -AntigravityDir "D:\YourPath\Antigravity"
```

> [!TIP]
> **Antigravity v2.33.0+ 自动更新后的秒级恢复说明**：
> 安装器会自动接管**桌面**与**开始菜单**的 `Antigravity` 快捷方式（自动备份原快捷方式并在卸载时还原），启动时注入本机回环调试参数并通过 `boot-on-launch.cjs` 实现 1~2 秒无损注入，**完全不改动官方 `app.asar`**。
> 如果官方在应用内自动更新后临时拉起了原版界面，**无需重装**——只需彻底退出 Antigravity，再从桌面或开始菜单的 `Antigravity` 快捷方式重新启动一次即可自动恢复全部增强功能！

---

## 📚 详细功能指南

### 一、Claude 书卷双色皮肤与 2,867+ 全量汉化 (`antigravity-claude-skin`)
- **三档皮肤模式**：在控制中心「外观设置」随时切换 `☀️ 白天（羊皮纸浅色）`、`🌙 黑夜（暖炭黑深色）` 或 `💻 跟随系统`（同步原生标题栏深浅色）。
- **自动跟随上游词典**：安装器会自动尝试从 `Silas-02/antigravity-desktop-cn` 拉取最新词典（断网自动回退使用内置 2,867+ 词条），完整覆盖 Antigravity 2.3x 插件市场与新版设置页。
- **自愈计划任务兼容加固**：在严格任务计划 ACL 系统上遇到 `0x80070005` 权限拒绝时，守护注册脚本会自动拉起 UAC 提权重试且避免重复弹窗。
- **离线衬线排版与阅读宽度**：支持「跟随主题 / 书卷衬线体 / 现代无衬线体」、「小 / 标准 / 大」字号，以及「标准书卷 `51rem` / 宽屏代码 `68rem` / 全宽画布 `92%`」实时切换。
- **动态代理继承**：桌面与开始菜单启动器每次启动自动读取当前 Windows 系统代理并绕过本机回环地址，不写入全局环境变量，也不保存任何代理节点 IP。
- 开发者修改源码样式或词典后，运行 `powershell -ExecutionPolicy Bypass -File .\live-reload.ps1` 即可保留数据原地热更新。

---

### 二、Google 多账号无缝热切换 v2 (`antigravity-account-switcher`)

参考开源生态 `Antigravity-Manager` 的工程实践，对多账号热切换底层进行了全面加固，解决切号竞态、偶发“仍需登录”与并发点击冲突问题：

| 对比维度 | 升级后热切换 v2 机制 | 实际收益 |
| :--- | :--- | :--- |
| **凭据全链路同步** | 同时写入 `antigravity-<scope>`、`gemini:antigravity`、`app_storage.json`，并同步写入 `~/.gemini/jetski-standalone-oauth-token`、CLI 凭据及已有 `oauth_creds.json` | 彻底消除语言服务回退读旧文件导致的“还需要登录认证”弹窗 |
| **写后读回一致性校验** | 写入 Windows Credential Manager 后立即读回验证 `refresh_token` 与 `id_token_email` 一致（异常自动重试一次） | 杜绝凭据库短暂锁定时静默写丢 |
| **语言服务重生确认** | 记录旧 `language_server.exe` PID → 仅杀子进程 → 补写覆盖退出竞态 → 有界轮询 12 秒确认新 PID 拉起并写入 `switch-status.json` | 保留当前窗口与全部未保存对话，且确切感知后台引擎就绪状态 |
| **并发保护与状态诊断** | 单飞并发切换锁 + 原子临时文件写入 `accounts.json` + 识别 `invalid_grant` / `403` 生成可读中文提示 | 避免连点竞态与配置损坏，授权过期一目了然 |

- **快捷入口**：输入框右下方账号胶囊展示当前模型池最低周期配额与重置倒计时，提供 **「⚡ 智能切至最优余量账号」**；完整账号卡片内嵌于 **「设置 (`Ctrl+,`) → 账号」**，支持浏览器 OAuth 登录、回调链接粘贴与 `refresh_token` 导入。

---

### 三、第三方 API / 中转站桥接与并发测速赛马 (`antigravity-model-switcher`)
- **六大预设 + 共享密钥**：内置 **OneAPI/NewAPI、DeepSeek、OpenRouter、硅基流动、OpenAI、Anthropic** 预设，同一站点多模型共享 Base URL 与 API Key；修改站点密钥自动联动所有关联模型。
- **拉取列表与批量导入**：拉取 `/v1/models` 后支持关键词实时过滤、勾选多模型一次导入。
- **🏁 全模型并发测速赛马**：模型管理面板与 `Alt+K` 均支持并发握手测速，展示各节点延迟条与 `🏆 最快` 徽章，一键切换延迟最低的可用节点。
- **原生体验融合**：兼容原生 `/` 命令与 `@` 文件/行号引用展开，支持按会话独立记住官方/中转模型、每模型思考强度，以及左侧仅统计中转接口真实返回值的 Token 消耗表。

---

### 四、侧边万能文件无损预览与生产力套件 (`suite/`)
- **⚡ 模型右侧当前对话输出速度监测 (`suite/token-speed.js`)**：紧邻模型选择器**正右侧同排**挂载紧凑胶囊，支持 Antigravity v2.33+ 官方流式与中转 SSE 双通道（自动以接口 `usage.outputTokens` 校准），剥离 >1.5s 工具等待停顿；点击展开清爽单卡视图，聚焦展示当前速度 (`tok/s`)、字符速率 (`字/s`) 与本轮生成量 (`tok`)。
- **📂 侧边万能文件预览 (`suite/side-preview.js` & `suite/file-preview.cjs`)**：零外部依赖原地升级侧边栏预览，覆盖 **PDF (`HTTP 206` 分段流式)**、**Word `.docx` / Excel `.xlsx` / PowerPoint `.pptx`**、含 `0x00` 字节的 **UTF-16LE / UTF-16BE / GB18030 日志**、**Jupyter `.ipynb`**、**`.zip` / `.whl` / `.vsix` 压缩包内文件直读**、**SQLite3 DDL 表结构**及超大文件头尾采样；支持 `.csv` / `.tsv` / `.jsonl` / `.svg` / `.html` 一键增强预览与跨盘符 `file://#L10-L20` 侧边抽屉高亮，内置 `.env*` / 私钥 / 凭据屏蔽保护。
- **⇄ 代码演进 Diff · 🎨 零信任沙盒 · 📊 Excel 表格导出**：AI 多轮改写代码自动挂载 `⇄ 对比 (+X/-Y)` 行级差异与 `.diff` 复制；`html`/`svg` 代码块可在 `sandbox="allow-scripts"` + `connect-src 'none'` 零信任沙盒中实时预览并切换桌面/手机视口；所有 Markdown 表格一键复制 Excel TSV 或导出带 UTF-8 BOM 的 `.csv`。
- **📌 暂存匣 (`Alt+B`) · ✦ 提示词库 (`Alt+P`) · 🛡️ 密钥防漏护栏 · 📑 目录与接力包 (`Alt+O`)**：发送前毫秒级本地扫描疑似真实 API Key / PEM 私钥并提供一键脱敏替换；自动快照未发草稿；一键编译长对话精简接力包并导出双主题书卷 HTML 报告。

---

### 五、独立功能组件：本地 API 反代网关 (`antigravity-reverse-proxy`，默认关闭)

> [!WARNING]
> **⚠️ 重要风险提示**：使用本地 API 反代存在风险，**可能导致您的账号 Antigravity 功能被封禁或 Google 账号被封号**。
> `antigravity-reverse-proxy` 作为**独立可选功能组件**提供，在安装器与控制中心中均**默认关闭**，不会主动监听反代端口或挂载侧栏入口；仅当您充分了解并自愿承担风险后手动开启才会启用。

1. **独立组件化入口与配置隔离**：
   - 独立存放于 [`antigravity-reverse-proxy/`](./antigravity-reverse-proxy/README.md)，配置独立保存在 `antigravity-reverse-proxy/data/reverse-proxy.json`（已默认 `.gitignore` 保护）。
   - 在 **「增强套件控制中心 → 独立功能模块」** 中拥有独立卡片与 **「⚙️ 配置账号池」** 按钮（也可通过 `Alt+K` 直达）；开启后会在左侧边栏挂载专属 **「🌐 本地 API 反代」** 快捷入口，关闭时立即卸载服务与入口。
2. **自主勾选反代账号池**：在独立管理弹窗中实时列出所有已授权的 Google 账号（含套餐徽标、Gemini 剩余额度与代理次数统计），支持逐个勾选或一键全选/清空，未勾选账号绝不参与反代。
3. **严格本机回环 + 本地 Key 鉴权 + 三协议自动故障转移**：
   - **OpenAI 兼容**：`http://127.0.0.1:19824/v1/chat/completions` & `/v1/models`（支持流式 SSE、`reasoning_content` 思考流与 `tool_calls`）
   - **Anthropic Messages 兼容**：`http://127.0.0.1:19824/v1/messages`（支持流式 `thinking_delta` / `text_delta` / `tool_use`）
   - **Gemini 原生兼容**：`http://127.0.0.1:19824/v1beta/models/{model}:streamGenerateContent`
   - 支持 **轮询均衡 / 优先高余量 / 同会话粘性** 三种调度策略；当池内某账号返回 `429` 或 `503` 时自动进入冷却窗口并无缝切换至池内下一个健康账号。

```bash
# 本地客户端调用示例（仅在控制中心手动启用反代并勾选账号后生效）
curl http://127.0.0.1:19824/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-agy-local-你的本机Key" \
  -d '{"model":"gemini-2.5-pro","messages":[{"role":"user","content":"Hello"}]}'
```

---

## 🏗️ 工作原理与系统架构

```mermaid
flowchart LR
    subgraph Desktop["Windows 桌面端 · 零改写官方 app.asar"]
      Launch["launch.cjs 快捷方式引导<br/>动态代理 + 回环 CDP"] --> Boot["boot-on-launch.cjs<br/>1~2s 瞬时无损注入"]
      Boot --> UI["渲染层模块化引擎"]
      UI --> Skin["🎨 Claude 双色皮肤<br/>& 2867+ 全量汉化"]
      UI --> Tools["📑 效率套件<br/>测速/预览/Diff/暂存/命令面板"]
      UI --> AccUI["👥 多账号卡片 & 胶囊"]
      UI --> RelayUI["🔌 中转模型菜单 & 测速赛马"]
      UI --> ProxyUI["🌐 独立反代管理面板<br/>⚠️ 默认关闭"]
      Control["🎛️ 增强套件控制中心<br/>5 大独立模块 · 14 项开关"] -. "实时热切换" .-> UI
    end

    subgraph LocalDaemon["本机回环后台服务 (127.0.0.1)"]
      Daemon["daemon.mjs (:19823)<br/>设置 / 账号 / 中转 / 预览"]
      HotSwitch["hot-switch-worker.mjs<br/>凭据双写 + 读回校验 + LS 重生确认"]
      Proxy["antigravity-reverse-proxy (:19824)<br/>⚠️ 独立组件 · 默认关闭 · 自选账号池"]
    end

    AccUI <--> Daemon
    RelayUI <--> Daemon
    Tools <--> Daemon
    ProxyUI <--> Daemon
    Daemon --> HotSwitch
    Control -. "手动显式开启后启动" .-> Proxy
```

> 💡 **本机后台服务说明**：套件核心服务仅监听 `127.0.0.1:19823`（反代网关默认关闭，开启后仅监听 `127.0.0.1:19824`），绝不绑定公网网卡，也不会向任何第三方遥测服务器上传数据。

---

## 🔒 隐私与安全边界

- **本地优先、零遥测**：所有账号凭据、模型配置、提示词与暂存匣均仅保存在您本机固定目录 `~/.gemini/antigravity-suite/`，项目不含任何埋点或统计上报代码。
- **凭据文件防呆与权限隔离**：`.gitignore` 已默认排除 `data/`、`accounts.json`、`models.json`、`reverse-proxy.json` 与日志缓存；本机服务严格校验 `Origin` 防止外部网页跨站调用；侧边文件预览内置敏感凭据与私钥拦截名单。
- **官方核心零破坏**：安装与更新全程不修改官方 `app.asar`，卸载时自动清理启动引导、计划任务并还原桌面/开始菜单快捷方式，个人数据保留在固定目录不丢失。

---

## 🛠️ 一键卸载与恢复官方原版

双击 **`双击一键卸载.cmd`**，或在固定安装目录中运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall-all.ps1
```

卸载脚本将自动移除开机自启与可选自愈任务、停止本机后台与反代服务、清理外置启动引导并恢复原桌面/开始菜单快捷方式；您的账号、密钥与本地会话数据默认保留在固定目录中。

---

## 📁 目录结构

```text
antigravity-enhancement-suite/
├── install-all.ps1 / uninstall-all.ps1  # 一键安装与卸载脚本
├── install-online.ps1 / live-reload.ps1 # 一行在线安装与开发者热更新脚本
├── 双击一键安装.cmd / 双击一键卸载.cmd  # Windows 可视化双击入口
├── suite/                               # 控制中心、命令面板、输出测速、侧边文件预览、提示词库、暂存匣、对话工具、启动器与全套回归测试
├── antigravity-claude-skin/             # [模块一] Claude 双色书卷皮肤 + 2,867+ 自动同步汉化词典 + 无损引导与 UAC 兼容自愈守护
├── antigravity-account-switcher/        # [模块二] Google 多账号无缝热切 v2、凭据校验与 Gemini 优先配额面板
├── antigravity-model-switcher/          # [模块三] 第三方 API 中转桥接、全模型并发测速赛马与同会话上下文衔接
└── antigravity-reverse-proxy/           # [模块四] 独立本地 API 反代网关（默认关闭 · 自选账号池 · OpenAI/Anthropic/Gemini 三协议）
```

---

## 🙏 致谢与开源协议

- 简体中文基础词库参考并融合了 [Silas-02/antigravity-desktop-cn](https://github.com/Silas-02/antigravity-desktop-cn) 项目的翻译贡献。
- 多账号热切换可靠性加固与本机可选反代协议设计借鉴了开源项目 [lbjlaq/Antigravity-Manager](https://github.com/lbjlaq/Antigravity-Manager) 的架构思路。
- 本项目采用 [MIT License](./LICENSE) 开源协议，欢迎 Star、Issue 与提交 PR！
