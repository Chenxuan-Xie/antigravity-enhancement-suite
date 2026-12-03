<div align="center">

**简体中文** · [English](docs/readme/README_en.md)

<br />

<img src="./assets/banner-hero.png" width="100%" alt="Antigravity Enhancement Suite — 19 项真模块化全能增强套件：Claude 双色皮肤、全量汉化、粉金异瞳动漫 Gemini 娘桌宠、全量 Token 统计、全局历史检索、上下文健康透视、智能通知、网络医生与独立反代组件" />

<br />

<p align="center">
  <img src="https://img.shields.io/badge/Antigravity-v2.22--v2.33%2B-D97757?style=for-the-badge" alt="适用版本 Antigravity v2.22-v2.33+" />
  <img src="https://img.shields.io/badge/Modules-19%20Modular%20Components-B86B4B?style=for-the-badge" alt="19 项独立模块化组件" />
  <img src="https://img.shields.io/badge/Gemini%20Pet-v4.0%20%C2%B7%20106%20HD%20WebMs-7C3AED?style=for-the-badge" alt="Gemini 娘桌宠 v4.0 · 106 款 720p 透明动画" />
  <img src="https://img.shields.io/badge/app.asar-Zero%20Modification-6F5B4B?style=for-the-badge" alt="官方 app.asar 零改写" />
  <img src="https://img.shields.io/badge/i18n-2%2C890%2B%20%E8%AF%8D%E6%9D%A1-2E7D47?style=for-the-badge" alt="汉化词条 2890+" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge" alt="平台 Windows 10/11" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-141413?style=for-the-badge" alt="License MIT" /></a>
</p>

> **装这一个模块化全能套件，告别零散插件与脚本——零改写官方 `app.asar`、19 项功能按需单选、关闭即零残留。**

<p align="center">
  <a href="#gallery"><strong>🎨 视觉画廊</strong></a> &nbsp;·&nbsp;
  <a href="#modules"><strong>🧩 19 模块矩阵</strong></a> &nbsp;·&nbsp;
  <a href="#quick-start"><strong>🚀 快速安装</strong></a> &nbsp;·&nbsp;
  <a href="#shortcuts"><strong>⌨️ 快捷键速查</strong></a> &nbsp;·&nbsp;
  <a href="#reverse-proxy"><strong>🌐 独立反代</strong></a> &nbsp;·&nbsp;
  <a href="#architecture"><strong>🏗️ 系统架构</strong></a> &nbsp;·&nbsp;
  <a href="#security"><strong>🔒 安全边界</strong></a>
</p>

</div>

---

## 🎯 为什么选择 Antigravity Enhancement Suite？

**Antigravity Enhancement Suite** 是专为 **Google Antigravity 2.0 桌面端（Windows，全面兼容 v2.22 – v2.33+）** 打造的一站式开源模块化增强套件：

- **真模块化、零捆绑**：19 项独立组件统一由元数据注册表驱动，安装时可按 3 套预设或逐项勾选；未勾选的组件**不复制源码、不安装插件、不打入渲染脚本**，对应接口按未安装返回 `501`；已装模块可在控制中心热启停，关闭即清除全部 DOM、监听器与定时器（**0 残留**）。
- **零改写官方 `app.asar`**：通过外置无损引导与本机回环服务加载增强层，官方核心归档字节级原样不变；官方客户端自动更新后只需从快捷方式重启即可秒级恢复。
- **美学、陪伴与工程效率三位一体**：将 **Claude 羊皮纸/暖炭黑双色皮肤**、**2,890+ 全量汉化**、**Q 版异瞳猫娘「Gemini 娘」桌宠**，与 **总体 Token 统计中心**、**全局历史全文检索 & Brain 回收站清理**、**上下文健康 & KV Cache 透视镜**、**智能任务通知中心**、**6 维网络与代理医生**、**多账号热切 v2**、**第三方 API 中转赛马** 及 **独立可选反代网关** 融为一体。

---

<a id="gallery"></a>

## 🎨 视觉画廊（2× 实机渲染）

> [!NOTE]
> 以下所有高清界面图与动图均由本套件真实前端组件在独立隔离环境中渲染，所有账号、邮箱、配额、密钥、用量与对话均为匿名虚构示例，不含任何真实个人数据或有效凭据。

### 🐾 粉金异瞳动漫「Gemini 娘」桌面伴侣 v4.0（106 款原生 720p 24fps 透明真动画 · 全量随机池 · 零裁切停靠）

<p align="center">
  <img src="./assets/showcase-gemini-pet.png" width="100%" alt="粉金异瞳 Gemini 娘桌面宠物 v4.0：106 款原生 1280×720 24fps VP9-Alpha 透明真动画、浅/深双主题逐帧精抠零绿边、6 态工作联动、全量自动随机池、右缘实测零裁切停靠与跨重启偏好持久化" />
  <br />
  <sub>▲ <strong>🐾 Gemini 娘桌面伴侣 v4.0（<code>antigravity-gemini-pet</code>）</strong>：全面升级为 <strong>106 款原生 <code>1280×720 @ 24fps</code> VP9-Alpha 透明真动画</strong>（彻底淘汰旧版静态图与扁平 SVG 贴纸），逐帧绿幕精抠并在 Claude 羊皮纸浅色 / 暖炭黑深色双主题下 100% 通过视觉质检。仓库默认内置 <strong>核心 18 款高频动画（~55 MB，含待机/点击/移动/6 态工作联动/吃 Token）</strong> 保证秒装即用，并支持 <strong>一键安装全量 106 动作高清扩展包（+88 款日常/玩耍/美食/21 节气时节/额度状态）</strong>；内置 <strong>全量自动随机播放池（10 槽防重复）</strong>、<strong>106 动画右边界实测零裁切贴边</strong>、<strong>启动虚化页自动隐身</strong> 与 <strong><code>/api/suite/pet-prefs</code> 跨端口持久化</strong>。</sub>
</p>

<details>
<summary><strong>📋 点击展开查看全部 106 款原生 720p 透明动作图鉴与分类总表</strong></summary>

<p align="center">
  <img src="./assets/gemini-pet-catalog-106.png" width="100%" alt="Gemini 娘桌面伴侣 v4.0 全量 106 款原生 720p 透明动画分类图鉴（紫标内置为核心 18 款，其余 88 款支持扩展包一键解锁）" />
</p>

| 分类 | 数量 | 包含全部动作（标 **✦** 为仓库默认内置核心 18 款，其余 88 款通过全量高清扩展包一键解锁） |
| :--- | :---: | :--- |
| **🐾 核心、点击与移动** | 11 | **✦ 待机呼吸休闲** · **✦ 东张西望** · **✦ 被鼠标拖拽悬空反馈** · **✦ 点击回应-开心跃动** · **✦ 点击回应-害羞惊讶** · **✦ 点击回应-傲娇生气** · **✦ 点击回应-挠痒咯咯笑** · **✦ 点击回应-元气挥手** · **✦ 螃蟹走路** · **✦ 原地漂浮踏步** · **✦ 原地左转奔跑** |
| **🧰 6 态实时工作联动** | 6 | **✦ 工作状态-思考冒泡** · **✦ 工作状态-忙碌点按** · **✦ 工作状态-清点归档** · **✦ 工作状态-原地踱步张望** · **✦ 工作状态-雀跃庆祝** · **✦ 工作状态-垂头叹气冒汗** |
| **💰 余额状态 & 💬 碎碎念** | 9 | 余额-钱袋满溢 · 余额-金袋叮当 · 余额-钱袋如常 · 余额-数金皱眉 · 余额-袋空如洗 · 余额-分文不剩 · 碎碎念-擦桌碎碎念 · 碎碎念-发呆碎碎念 · 碎碎念-对屏碎碎念 |
| **✨ 日常小动作** | 18 | 悠闲哼歌 · 超大伸懒腰 · 原地敲击桌面互动 · 原地重力下蹲压缩 · 哈欠连天 · 原地小憩沉眠 · 星光礼裙屈膝礼 · 被吓一跳 · 小幅度原地360度旋转展示 · 偷吃零食被抓住 · 蓬松猫尾拍地玩耍 · 打瞌睡被惊醒 · 照镜子 · 整体换装试色 · 轻快记录 · 写代码 · 摇扇纳凉 · 晨间刷牙 |
| **🎮 玩耍与才艺** | 27 | 原地专心玩魔方 · 原地蹲下玩玩具汽车 · 星光泡泡魔法 · 原地跳跃抓碎头顶物品 · 玩游戏气急败坏 · 玩水枪 · 小提琴演奏 · 双子星召唤术 · 优雅星光华尔兹 · 轻快摇摆舞 · 可爱宅舞 · 吹气球 · 动物环绕 · 放风筝 · 拆礼物 · 变鸽子 · 扑克魔术 · 抽陀螺 · 吹笛子 · 蝴蝶蜜蜂环绕头顶开花 · 撸猫 · 凭空生花 · 骑木马 · 三球抛接 · 踢毽子 · 下五子棋 · 荡秋千 |
| **🍜 吃什么美食系列** | 12 | **✦ 吃Token** · 吃白饭 · 大口吃零食 · 吃早餐 · 吃午餐 · 吃晚餐 · 吃冰淇淋融化 · 吃大闸蟹 · 吃糖葫芦 · 吃长寿面 · 吃西瓜 · 涮火锅 |
| **🏮 传统节日与四季时节** | 21 | 放烟花 · 被落叶淹没 · 中秋赏月吃月饼 · 堆雪人 · 吃粽子 · 吃年糕 · 吃青团 · 吃腊八粥 · 吃重阳糕 · 收红包 · 写福字 · 穿针乞巧 · 舞狮头 · 讨糖南瓜灯 · 插茱萸赏菊 · 放河灯 · 萌化小幽灵 · 装点圣诞树 · 放孔明灯 · 吃汤圆 · 吃饺子 |
| **💭 思考文字彩蛋** | 2 | 是啊，吃什么 · 深度思考碎碎念 |

</details>

### 📊 全量 Token 用量统计 (`Alt+T`) · 🧠 上下文健康与 KV Cache 透视 (`Alt+H`)

<p align="center">
  <img src="./assets/showcase-token-stats.png" width="100%" alt="左：浅色主题总体 Token 统计与用量分析中心（Alt+T，实测/估算严格区分、整数 Y 轴趋势柱图与模型排行）；右：深色主题上下文健康与 KV Cache 断崖告警透视镜（Alt+H）" />
  <br />
  <sub>▲ <strong>📊 Token 统计中心 (<code>Alt+T</code>) &amp; 🧠 上下文健康透视镜 (<code>Alt+H</code>)</strong>：左侧采用借鉴 <code>cockpit-tools</code> 的<strong>本地只读 SQLite/Protobuf + <code>transcript.jsonl</code> 精确用量解析引擎</strong>，直接读取 Antigravity 官方会话 API 实测 Usage（新鲜输入 / 缓存读 / 缓存写 / 回答输出 / 思考 Token，零重复计数）并聚合中转与反代实测，支持带 BOM CSV / JSON 导出；右侧深色视图实时监测上下文水位、<strong>KV Prompt Cache 断崖跌落告警</strong>与 Rules/Skills/MCP 瘦身建议。</sub>
</p>

### 🧭 生态效率与诊断全家桶（历史检索 · 网络医生 · 智能通知 · Mermaid 灯箱）

<p align="center">
  <img src="./assets/showcase-ecosystem-tools.png" width="100%" alt="生态全能工具 2×2 四象限展示：Alt+F 全局历史全文检索与 Brain 回收站清理、6 维网络与代理诊断医生、智能任务通知中心与 Mermaid 全屏缩放灯箱" />
  <br />
  <sub>▲ <strong>🧭 效率与诊断全家桶</strong>：<code>Alt+F</code> 跨会话全文/正则检索与 Brain 回收站安全清理 · 6 维系统代理/TLS/LS 网络医生（自动脱敏报告）· 失焦防打扰智能通知（音效/Toast/Webhook）· Mermaid v10/v11 保色缩放灯箱与 <code>Alt+C</code> 工具折叠。</sub>
</p>

### 🎛️ 19 模块控制中心 · 🌐 独立反代 · 🏛️ 双色皮肤 · ⚡ 实时测速与工作流全景

<table>
  <tr>
    <td width="38%" align="center" valign="top">
      <img src="./assets/suite-control-center.png" width="100%" alt="增强套件控制中心完整视图：顶部快捷键胶囊、19 项模块化热开关、双语切换、外观排版设置与默认关闭反代警示" />
      <br />
      <sub><strong>🎛️ 增强套件控制中心（19 项独立开关）</strong><br />顶部直达全部工作台与诊断入口，支持已装组件实时热启停（未装组件灰显标注），反代默认关闭并醒目标注风险。</sub>
    </td>
    <td width="62%" align="center" valign="top">
      <img src="./assets/showcase-reverse-proxy.png" width="100%" alt="独立可选组件 antigravity-reverse-proxy 管理面板：红色封禁风险警示、默认关闭总开关、自选账号池与三协议一键复制" />
      <br />
      <sub><strong>🌐 独立可选反代网关 (<code>:19824</code> · 默认关闭)</strong><br />独立风险警示 + 逐账号勾选入池 + OpenAI / Anthropic / Gemini 三协议与 429 自动故障转移。</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/hero-banner.png" width="100%" alt="Claude 羊皮纸暖白浅色主界面：左侧增强套件控制中心、接入中转 API、Token 统计入口" />
      <br />
      <sub><strong>☀️ 羊皮纸暖白浅色皮肤 (<code>#FAF9F5</code>)</strong><br />离线 <code>Source Serif 4</code> 衬线混排 + 三档阅读宽度，长文阅读清爽护眼。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/theme-dark.png" width="100%" alt="Claude 暖炭黑深色主题高清界面：低眩光深炭底色与毛玻璃质感完整统一" />
      <br />
      <sub><strong>🌙 暖炭黑深色画布 (<code>#1F1E1D</code>)</strong><br />完整覆盖内嵌侧栏、毛玻璃气泡与全部 19 项组件弹窗，支持跟随系统自动切换。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/showcase-token-speed.png" width="100%" alt="模型选择器右侧同排实时 tok/s 输出速度胶囊与紧凑单卡详情面板" />
      <br />
      <sub><strong>⚡ 模型旁实时输出测速 (<code>tok/s</code>)</strong><br />紧邻模型选择器水平挂载，自动剥离工具等待耗时，并列衔接上下文健康微胶囊。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/showcase-workflow-suite.png" width="100%" alt="工作流效率套件全景：Alt+K 全能命令面板、侧边万能文件无损预览、同会话代码演进 Diff、跨会话暂存匣与密钥防漏护栏" />
      <br />
      <sub><strong>🧭 工作流生产力全景</strong><br /><code>Alt+K</code> 全能命令面板 · 零依赖侧边文件预览（PDF/Office/ZIP/SQLite/ipynb）· 代码 Diff · <code>Alt+B</code> 暂存匣与密钥防漏护盾。</sub>
    </td>
  </tr>
</table>

<details>
<summary>🖼️ 展开查看更多经典功能截图与 20 fps 动态演示（多账号热切 / API 中转批量导入 / 思考强度菜单 / 实时换肤）</summary>
<br />
<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/demo-skin-i18n.gif" width="100%" alt="白天与黑夜皮肤实时无感切换动图（20fps）" />
      <br />
      <sub><strong>☀️ / 🌙 实时无感换肤（20 fps）</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/account-quota-menu.png" width="100%" alt="输入框紧凑账号配额胶囊与一键切至最优余量账号菜单" />
      <br />
      <sub><strong>⚡ 输入框配额胶囊与最优余量推荐</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/account-settings.png" width="100%" alt="原生设置页多账号管理卡片：AI Ultra 套餐徽标与 Gemini/Claude 同屏配额对比" />
      <br />
      <sub><strong>👥 原生设置页多账号热切卡片 v2</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/demo-account-switcher.gif" width="100%" alt="原生账号设置页无感热切换与配额刷新动图" />
      <br />
      <sub><strong>🔄 多账号凭据双写热切演示（20 fps）</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/api-model-manager.png" width="100%" alt="第三方 API 模型管理面板与六大服务商预设" />
      <br />
      <sub><strong>🔌 第三方 API 六大预设与共享密钥</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/provider-batch-import.png" width="100%" alt="拉取模型列表后关键词实时过滤与一键批量导入" />
      <br />
      <sub><strong>📦 拉取模型过滤、批量导入与并发测速赛马</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./assets/demo-model-switcher.gif" width="100%" alt="原生输入框菜单选择中转模型与思考强度动图（20fps）" />
      <br />
      <sub><strong>🧠 同菜单切换官方/中转模型与思考强度</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./assets/relay-chat-and-usage.png" width="100%" alt="中转模型原生对话布局、工具状态展示与左侧 Token 消耗统计表" />
      <br />
      <sub><strong>📊 原生中转会话与实测 Token 消耗表</strong></sub>
    </td>
  </tr>
</table>
<p align="center">
  <img src="./assets/model-reasoning-menu.png" width="90%" alt="原生模型菜单与中转 Claude 思考强度子菜单高清截图" />
  <br />
  <sub>▲ 原生模型选择器内嵌每模型独立思考强度二级菜单</sub>
</p>
</details>

---

<a id="modules"></a>

## 🧩 19 模块全能矩阵与真正按需安装

套件全部 19 项模块均在 [`suite/modules.cjs`](./suite/modules.cjs) 集中声明，支持在安装向导或命令行 `-Modules` 中任意单选组合，也可在安装后于控制中心随时热启停。

### 一、核心体验与陪伴（5 项）

| 模块 ID | 名称 | 核心能力亮点 | 默认预设 |
| :--- | :--- | :--- | :---: |
| `skin` | **Claude 书卷双色皮肤** | 暖白羊皮纸 (`#FAF9F5`) / 暖炭黑 (`#1F1E1D`) / 跟随系统三档模式，离线 `Source Serif 4` 衬线混排与 `51rem / 68rem / 92%` 三档阅读宽度 | `minimal` / `recommended` / `full` |
| `i18n` | **简体中文全量汉化 2.0** | 覆盖主界面、插件市场、设置页、轮次提示与 Electron 原生菜单的 **2,890+ 词条 + 动态句式引擎**，自动同步上游词典，关闭即无损还原英文 | `minimal` / `recommended` / `full` |
| `geminiPet` | **🐾 Gemini 娘桌面宠物 v4.0** | 独立模块 [`antigravity-gemini-pet/`](./antigravity-gemini-pet/README.md)：**106 款原生 `1280×720 @ 24fps` VP9-Alpha 透明真动画**（仓库内置核心 18 款即装即用 + 支持一键扩充全量 106 动作包），**ResizeObserver 贴边自对齐 + 106 动画右缘实测零裁切 + 启动虚化页隐身 + 跨重启后端持久化 + 全量自动随机池 + 6 态工作联动 + 9 节日** | `recommended` / `full` |
| `accounts` | **Google 多账号无缝热切 v2** | 凭据双写（scoped + legacy）+ 文件降级同步 + 写后读回校验 + `language_server.exe` 重生确认 + 单飞锁；Gemini 优先配额胶囊与一键切最优余量（仅勾选才装账号插件） | `recommended` / `full` |
| `api` | **第三方 API 中转与测速赛马** | 直连 OpenAI / Anthropic 中转站，6 大预设共享密钥、批量导入、每模型思考强度、**全模型并发测速赛马**与官方/中转同会话无损混用（仅勾选才装中转插件） | `recommended` / `full` |

### 二、全能工作台与效率（6 项）

| 模块 ID | 名称 | 核心能力亮点 | 快捷键 |
| :--- | :--- | :--- | :---: |
| `commandPalette` | **⌘ 全能快捷命令面板** | 模糊检索全部已装功能：一键换肤、切号、测速赛马、历史检索、Token 统计、上下文透视、网络体检、提示词与暂存注入（精准过滤未装模块） | `Alt+K` |
| `outline` | **📑 对话目录、Diff、灯箱与导出** | 轮次与 `H1~H3` 导航、重点星标、同会话代码演进 Diff、HTML/SVG 零信任沙盒、**Mermaid v10/v11 全屏缩放灯箱（保色防黑块）**、**长对话工具块一键折叠**、沉浸阅读与 `.md`/书卷 `.html` 导出 | `Alt+O` / `Alt+C` / `Alt+Z` |
| `prompts` | **✦ 参数化提示词库 & 草稿时光机** | `{{变量名:默认值}}` 动态实时填空表单、模板 JSON 导入导出、自动快照未发送草稿一键找回 | `Alt+P` |
| `pinboard` | **📌 跨会话上下文暂存匣** | 划词或按轮次归集关键架构约束与结论，任意新会话一键注入 `<CONTEXT_PINBOARD>`；支持脱离 `prompts` 独立安装与注入 | `Alt+B` |
| `sidePreview` | **📂 侧边栏万能文件无损预览** | 零外部依赖原地预览 **PDF (`HTTP 206` 流式)**、**Word/Excel/PPT**、**UTF-16/GB18030 日志**、**ZIP/VSIX/WHL 压缩包内文件**、**SQLite3 表结构**、**`.ipynb`** 与超大文件采样 | 点击侧边文件 |
| `tokenSpeed` | **⚡ 实时输出速度监测 (`tok/s`)** | 紧邻模型选择器正右侧水平挂载，覆盖官方流式与中转 SSE 双通道，自动剥离 >1.5s 工具等待耗时，点击展开单卡速率详情 | 模型栏胶囊 |

### 三、诊断、监控与安全（6 项）

| 模块 ID | 名称 | 核心能力亮点 | 快捷键 |
| :--- | :--- | :--- | :---: |
| `tokenStats` | **📊 总体 Token 与用量统计中心** | 借鉴 `cockpit-tools` 逻辑，**只读解析本地 Antigravity 会话库（`conversations/*.db` SQLite/Protobuf + `transcript.jsonl`）精确 Usage**（输入 / 缓存读 / 缓存写 / 输出 / 思考，零重复计数 + WAL 增量指纹缓存），并与中转站、反代网关实测合并；内置模型别名归一化、日/周/月 SVG 趋势图、模型排行与 UTF-8 BOM CSV / JSON 导出 | `Alt+T` |
| `historySearch` | **🔍 全局历史全文检索 & Brain 清理** | 毫秒级跨会话全文/正则（带 ReDoS 防护）检索本地全部历史对话与 Artifact；可视化扫描并安全清理数 GB 旧 Brain 缓存（**仅移入 Windows 回收站**，自动保护当前活跃会话与敏感文件） | `Alt+F` |
| `contextHealth` | **🧠 上下文健康与 KV Cache 透视镜** | 模型栏紧凑微胶囊 + 透视面板：只读增量监控上下文占用水位与 **Prompt Cache 命中率断崖告警**，自动扫描超体积 Rules / Skills / MCP 配置并一键生成 `.antigravityignore` 瘦身建议 | `Alt+H` |
| `notifier` | **🔔 智能任务通知中心** | 精准区分 **任务完成 / 等待人工审批 / 运行报错 / 配额满血恢复**；默认**前台聚焦静默、后台失焦自动提醒**，支持零外部文件 Web Audio 温和提示音、Windows 原生 Toast 与可选飞书/钉钉/Bark/通用 Webhook（默认关闭） | 控制中心 / `Alt+K` |
| `networkDoctor` | **🩺 6 维网络/代理与进程医生** | 一键 6 维只读体检：Windows 系统代理注册表、双核心端点直连 vs 代理 3 次真实 TLS 握手延迟、`:19823`/`:19824` 服务探测、`language_server.exe` 内存与代理连接诊断，一键复制**全自动脱敏**排障报告 | 控制中心 / `Alt+K` |
| `secretShield` | **🛡️ 发送前密钥防泄露护盾** | 发送前毫秒级纯本地正则扫描疑似真实 API Key（OpenAI / Anthropic / GitHub / Google / AWS 等）与 PEM 私钥，拦截并支持「一键脱敏替换」；与 `prompts` 完全解耦，可独立开关 | 自动拦截 |

### 四、进阶独立组件与维护（2 项 · 默认关闭）

| 模块 ID | 名称 | 说明与风险边界 | 默认状态 |
| :--- | :--- | :--- | :---: |
| `reverseProxy` | **🌐 本地 API 反代网关 (`antigravity-reverse-proxy`)** | 独立回环网关 (`127.0.0.1:19824`)，自选已授权账号入池，提供 OpenAI / Anthropic / Gemini 三协议与 429 故障转移。安装须显式二次确认，**安装后运行开关仍默认关闭 (`keepRiskOff`)**，需在控制中心手动开启。<sub>⚠️ 存在账号受限/封号风险</sub> | **默认不安装、默认关闭** |
| `guardian` | **🔄 官方更新自愈守护（计划任务）** | 可选注册 Windows 计划任务，在官方静默升级覆盖引导后自动恢复无损引导（严格 ACL 系统自动提权防重复弹窗）。即使不开启，从桌面/开始菜单快捷方式启动同样可秒级自动恢复。 | **默认关闭（按需勾选）** |

---

<a id="quick-start"></a>

## 🚀 快速开始（3 套预设与按需安装）

### 环境要求
- **操作系统**：Windows 10 / 11（64 位）
- **运行环境**：[Node.js](https://nodejs.org/) **22 及以上版本**
- **目标软件**：Google Antigravity 桌面客户端（全面兼容 **v2.22 – v2.33+**）

### 3 套官方安装预设对比

| 预设 ID | 名称 | 包含模块数 | 定位与边界说明 |
| :--- | :--- | :---: | :--- |
| **`minimal`** | **轻量精简** | **3 项** | 仅安装 `skin` + `i18n` + `commandPalette`；**0 插件、0 反代**（仅保留随客户端退出自动回收的轻量本地设置服务） |
| **`recommended`** | **全能推荐（默认）** | **17 项** | 包含 Gemini 娘桌宠、Token 统计、历史检索、上下文透视、智能通知、网络医生、多账号、中转 API 与全部安全效率组件（**不含高风险反代与后台计划任务**） |
| **`full`** | **极客全开** | **18 项** | 包含全部安全效率组件 + 更新自愈守护计划任务；高风险 `reverseProxy` 仍需用户显式二次确认单独勾选，且安装后初始开关默认保持安全关闭 |

### 方式一：一行命令在线安装（推荐）

在 PowerShell 中粘贴运行（自动弹出可视化勾选向导，也可追加 `-Preset` / `-Modules` / `-NoUi` 参数）：

```powershell
# 启动可视化模块化安装向导（推荐）
& { $installer = Join-Path $env:TEMP 'agy-suite-install.ps1'; Invoke-WebRequest 'https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.ps1' -OutFile $installer; powershell -NoProfile -ExecutionPolicy Bypass -File $installer }

# 一键安装轻量精简预设（仅皮肤 + 汉化 + Alt+K 命令面板，0 插件 0 反代）
& { $installer = Join-Path $env:TEMP 'agy-suite-install.ps1'; Invoke-WebRequest 'https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.ps1' -OutFile $installer; powershell -NoProfile -ExecutionPolicy Bypass -File $installer -Preset minimal -NoUi }
```

### 方式二：下载 ZIP 或克隆仓库本地安装

下载 [仓库 ZIP](https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/archive/refs/heads/main.zip) 解压后，直接双击 **`双击一键安装.cmd`** 即可打开分组复选框向导（内置 3 套预设一键切换）。**安装完成后，套件运行在独立目录 `~/.gemini/antigravity-suite`，下载或克隆的源文件夹可随时删除。**

```powershell
git clone https://github.com/Chenxuan-Xie/antigravity-enhancement-suite.git
cd antigravity-enhancement-suite

# 1. 打开图形化 19 模块复选框安装向导（支持 3 套预设 + 逐项增减）
powershell -ExecutionPolicy Bypass -File .\install-all.ps1

# 2. 命令行静默安装指定预设（minimal / recommended / full）
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Preset recommended -NoUi

# 3. 真正零捆绑按需单选任意组合（例：只装 Claude 皮肤 + Gemini 娘桌宠）
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Modules skin,geminiPet -NoUi

# 4. 仅装中文汉化，保留官方原版外观（0 插件、0 桌宠、0 反代）
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Modules i18n -NoUi

# 5. 自定义运行时目录或 Antigravity 安装目录
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -RuntimeDir "D:\AppsData\antigravity-suite" -AntigravityDir "D:\YourPath\Antigravity"
```

### 📦 进阶：一键安装 Gemini 娘 v4.0 全量 106 动作高清包（可选）

为保持主仓库轻量极速下载，套件默认已内置 **核心 18 款 720p 24fps 原生透明动画（~55 MB）**，涵盖待机、东张西望、鼠标拖拽、5 组点击回应、3 组移动步态、全部 6 态实时工作联动与吃 Token。如需解锁全部 **106 款完整动画**（额外增加 **18 项日常小动作 · 27 项玩耍娱乐 · 12 项美食 · 21 项中国传统与四季时节 · 6 档余额状态 · 3 组碎碎念 · 2 项彩蛋**，约 `356 MB`），安装完主套件后任选以下一种方式即可秒级热扩充：

```powershell
# 方式 A：一行命令从 GitHub Release 在线自动下载并安装全量 106 动作包（推荐）
irm https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/antigravity-gemini-pet/install-full-pack.ps1 | iex

# 方式 B：已从 Releases 页面手动下载 gemini-pet-v4-106-hd-pack.zip 后离线安装
powershell -ExecutionPolicy Bypass -File .\antigravity-gemini-pet\install-full-pack.ps1 -ZipPath "D:\Downloads\gemini-pet-v4-106-hd-pack.zip"
```

> [!TIP]
> **零重启热生效**：扩展包解压至运行目录 `antigravity-gemini-pet/assets/webm/` 后，无需重启 Antigravity——桌宠会在 **45 秒内自动静默扫描**，或在桌宠右键菜单点击 **「🔄 重新扫描素材」** 立即刷新，全部 106 个动画将自动纳入分类面板与默认全量随机播放池！完整 106 动作清单详见 [`antigravity-gemini-pet/README.md`](./antigravity-gemini-pet/README.md)。

> [!TIP]
> **官方 v2.33.0+ 自动更新后的秒级无损恢复 & 原地升级保留偏好**：
> - 安装器会接管桌面与开始菜单的 `Antigravity` 快捷方式（自动备份原快捷方式，卸载还原），每次启动动态继承系统代理并 1~2 秒无损注入，**完全不改动 `app.asar`**。官方自动更新后如临时回到原版界面，彻底退出后双击快捷方式重启一次即可自动恢复。
> - 运行 `live-reload.ps1` 或 `suite/update-runtime.cjs` 原地升级时，系统会**完整保留您在控制中心已关闭的所有开关状态**（包括 `reverseProxy: false`），绝不会静默重启已关闭的组件。

---

<a id="shortcuts"></a>

## ⌨️ 全套快捷键与桌宠交互速查

### 键盘快捷键（全部支持 `Escape` 逐层关闭，互不误伤）

| 快捷键 | 模块入口 | 核心能力 |
| :---: | :--- | :--- |
| **`Alt + K`** | **⌘ 全能命令面板** | 模糊检索全部已安装模块操作：换肤、切号、并发测速赛马、历史检索、Token 统计、上下文透视、网络体检、提示词与暂存注入 |
| **`Alt + T`** | **📊 总体 Token 统计中心** | 切换今日/7天/30天/全部维度，筛选官方/中转/反代，查看 SVG 趋势图、模型排行与一键导出 CSV / JSON |
| **`Alt + F`** | **🔍 全局历史检索 & Brain 清理** | 毫秒全文/正则跨会话检索历史对话与 Artifact，一键存暂存匣，切换标签页安全清理 Brain 旧缓存至回收站 |
| **`Alt + H`** | **🧠 上下文健康 & KV Cache 透视** | 查看当前上下文占用水位、KV Prompt Cache 命中率趋势与断崖告警、超体积 Rules/Skills/MCP 排行及 `.antigravityignore` 建议 |
| **`Alt + P`** | **✦ 提示词灵感库** | 调用 `{{变量:默认值}}` 参数化工程/科研模板、实时填空表单、JSON 导入导出与「🕒 未发草稿时光机」 |
| **`Alt + B`** | **📌 跨会话暂存匣** | 跨对话归集核心公式、架构约束与结论，一键打包注入 `<CONTEXT_PINBOARD>` 上下文 |
| **`Alt + O`** | **📑 对话目录与书卷导出** | 轮次与 `H1~H3` 跳转、`★` 星标过滤、`🚀 长对话精简接力包`、纯净 `.md` 与 Claude 书卷单文件 `.html` 导出 |
| **`Alt + C`** | **🗜️ 历史工具块一键折叠** | 折叠/展开长对话中的历史工具执行卡片大幅提速滚动（不影响 Markdown 导出完整性） |
| **`Alt + Z`** | **🧘 沉浸专注阅读** | 一键隐藏外层侧栏与干扰元素，专注长文精读与代码评审，点击顶部胶囊或再按 `Alt+Z` 还原 |

### 🐾 Gemini 娘桌面伴侣 v4.0 专属交互

| 操作方式 | 触发效果 |
| :--- | :--- |
| **6 态实时工作联动 & 额度感知** | 自动感应思考中（`work_think`）、忙碌调用工具（`work_tool` 全息控制台 + 环绕扳手/齿轮）、清点归档（`work_result`）、等待审批（`work_wait`）、任务成功庆祝（`work_success`）、异常恢复（`work_error`）及 6 档账号余额动画 |
| **5 组随机点击回应 + 连戳彩蛋** | 每次轻戳随机演绎开心跃动 / 害羞脸红 / 傲娇哼气 / 挠痒咯咯笑 / 元气挥手，配合 `nya.wav` / `hiss.wav` / `palm.wav` 定制音效与 60fps 反重力星辰粒子 |
| **实测零裁切贴边 · 虚化启动页隐身** | 基于全量 106 支 720p 宽画幅动画实测 Alpha 右边界精准停靠，**`ResizeObserver` 实时贴合输入框顶边（粘贴图片增高同步上浮）**；软件刚启动处于虚化加载页时自动隐身，进入正式对话页后优雅淡入；`Ctrl + 滚轮` 实时调尺寸（64–180px） |
| **默认全量随机池 · 跨端口后端持久化** | 开启 `randomAllAvailable` 后自动从所有已安装 `.webm` 中随机播放（10 槽防近期重复）；在 **「控制中心 → ⚙️ 桌宠设置」** 或右键菜单可按分类试演、一键关闭全部文字气泡，所有偏好实时落盘至 `/api/suite/pet-prefs`，跨重启切换随机端口永不重置 |

---

<a id="reverse-proxy"></a>

## 🌐 独立可选组件：本地 API 反代网关（默认关闭）

> [!WARNING]
> **⚠️ 重要风险提示**：使用本地 API 反代存在触及服务条款的风险，**可能导致您的账号 Antigravity 功能被封禁或 Google 账号被封号**。
> `antigravity-reverse-proxy` 作为**独立可选组件**提供：默认不随 `minimal` / `recommended` 安装；即便在安装向导中显式二次确认勾选安装，其**运行开关默认仍保持关闭 (`false`)**，不会主动监听端口或挂载侧栏入口，仅在您充分评估并自愿承担风险后于控制中心手动开启才会启动。

1. **完全隔离的独立组件与入口**：源码与文档位于 [`antigravity-reverse-proxy/`](./antigravity-reverse-proxy/README.md)，配置独立存储于 `antigravity-reverse-proxy/data/reverse-proxy.json`（已默认 `.gitignore` 保护）。在控制中心点击 **「⚙️ 配置账号池」**（或 `Alt+K`）打开独立管理弹窗，开启后自动挂载侧边栏 **「🌐 本地 API 反代」** 入口，关闭即卸载。
2. **自选账号入池 + 本机回环鉴权**：自由勾选哪些已授权 Google 账号参与反代（未勾选账号绝不调用），严格绑定 `127.0.0.1`（默认端口 `19824`），并由可随时轮换的本地 Key (`sk-agy-local-...`) 鉴权；所有反代转发的实测 Token 消耗自动归类计入 Token 统计中心的 `proxy` 来源。
3. **三协议兼容与自动故障转移**：
   - **OpenAI 兼容**：`http://127.0.0.1:19824/v1/chat/completions` & `/v1/models`（流式 SSE、`reasoning_content`、`tool_calls`）
   - **Anthropic Messages 兼容**：`http://127.0.0.1:19824/v1/messages`（流式 `thinking_delta` / `text_delta` / `tool_use`）
   - **Gemini 原生兼容**：`http://127.0.0.1:19824/v1beta/models/{model}:streamGenerateContent`
   - 支持 **轮询均衡 / 优先高余量 / 同会话粘性** 三种策略，遇 `429` / `503` 自动冷却并无缝切至下一个健康账号。

```bash
# 本地客户端调用示例（仅在手动安装、勾选账号池并开启总开关后生效）
curl http://127.0.0.1:19824/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-agy-local-your-local-key" \
  -d '{"model":"gemini-2.5-pro","messages":[{"role":"user","content":"Hello"}]}'
```

---

<a id="architecture"></a>

## 🏗️ 架构原理与目录结构

```mermaid
flowchart LR
    subgraph Desktop["Windows 桌面端 · 零改写官方 app.asar"]
      Launch["launch.cjs 快捷方式引导<br/>动态继承代理 + 回环 CDP"] --> Boot["boot-on-launch.cjs<br/>1~2s 瞬时无损注入"]
      Boot --> UI["真模块化按需打包渲染引擎<br/>(仅含已选模块)"]
      UI --> CoreUI["🎨 皮肤 · 🇨🇳 2890+ 汉化 · 🐾 Gemini 娘桌宠"]
      UI --> WorkUI["⌘ 命令面板 · 📑 目录/Diff/灯箱 · 📂 文件预览<br/>✦ 提示词 · 📌 暂存匣 · 🛡️ 密钥护盾 · ⚡ 测速"]
      UI --> DiagUI["📊 Token 统计 · 🔍 历史检索/清理<br/>🧠 上下文健康 · 🔔 智能通知 · 🩺 网络医生"]
      UI --> AccRelay["👥 多账号卡片/胶囊 · 🔌 中转模型/赛马<br/>🌐 独立反代面板 (⚠️ 默认关闭)"]
      Control["🎛️ 增强套件控制中心<br/>19 项模块化热开关 · 关闭即零残留"] -. "实时热启停" .-> UI
    end

    subgraph LocalDaemon["本机回环后台服务 (127.0.0.1)"]
      Daemon["daemon.mjs (:19823)<br/>懒加载已装模块路由 (未装 501 / 关闭 403)"]
      Engines["本地无依赖分析引擎<br/>token-stats / history-brain / context-health<br/>notifier / network-doctor / file-preview"]
      HotSwitch["hot-switch-worker.mjs<br/>凭据双写 + 读回校验 + LS 重生确认"]
      Proxy["antigravity-reverse-proxy (:19824)<br/>⚠️ 独立组件 · 默认关闭 · 自选账号池"]
    end

    AccRelay <--> Daemon
    WorkUI <--> Daemon
    DiagUI <--> Daemon
    Daemon --> Engines
    Daemon --> HotSwitch
    Control -. "显式手动开启后启动" .-> Proxy
```

### 目录结构

```text
antigravity-enhancement-suite/
├── install-all.ps1 / uninstall-all.ps1  # 19 模块图形化/CLI 按需安装与一键卸载脚本
├── install-online.ps1 / live-reload.ps1 # 一行在线安装与开发者保留数据热更新脚本
├── 双击一键安装.cmd / 双击一键卸载.cmd  # Windows 双击可视化入口
├── suite/                               # 核心底座与独立效率/诊断模块
│   ├── modules.cjs / settings.cjs / api.mjs     # 19 模块统一注册表、持久化与严格同源回环 API
│   ├── control-center.js / command-palette.js   # 控制中心与 Alt+K 全能命令面板
│   ├── antigravity-telemetry.cjs                # 只读解析本地 Antigravity SQLite/Protobuf + transcript 精确 Usage（含 WAL 指纹缓存）
│   ├── token-stats.{cjs,js}                     # Alt+T 总体 Token 统计引擎与 SVG 仪表盘
│   ├── history-brain.cjs / history-search.js    # Alt+F 全文/正则历史检索与 Brain 回收站清理
│   ├── context-health.{cjs,js}                  # Alt+H 上下文水位、KV Cache 监测与瘦身诊断
│   ├── notifier.{cjs,js}                        # 智能任务通知（音效 / Windows Toast / 可选 Webhook）
│   ├── network-doctor.{cjs,js}                  # 6 维系统代理、TLS 握手与 language_server 体检医生
│   ├── conversation-tools.js / token-speed.js   # 对话目录、Diff、Mermaid 灯箱、工具折叠与实时 tok/s
│   ├── prompt-vault.js / pinboard.{cjs,js}      # 参数化提示词、草稿时光机、密钥防漏护盾与暂存匣
│   ├── file-preview.cjs / side-preview.js       # 零外部依赖侧边栏万能文件预览
│   └── install.cjs / update-runtime.cjs / launch.cjs / tests/
├── antigravity-claude-skin/             # Claude 双色书卷皮肤、2,890+ 自动同步汉化与无损引导
├── antigravity-gemini-pet/              # 独立组件：粉金异瞳「Gemini 娘」v4.0（内置核心 18 款 + 一键扩展全量 106 款 720p 24fps 透明动画）
├── antigravity-account-switcher/        # 独立组件：Google 多账号无缝热切 v2 与 Gemini 优先配额
├── antigravity-model-switcher/          # 独立组件：第三方 API 中转桥接、批量导入与并发测速赛马
└── antigravity-reverse-proxy/           # 独立组件：本地 API 反代网关（默认关闭 · 三协议 · 429 故障转移）
```

---

<a id="security"></a>

## 🔒 隐私、安全与透明边界

- **100% 本地闭环、零遥测**：除安装器主动拉取 GitHub 源码/上游汉化词典、或您主动点击网络体检/配额刷新/中转请求/配置 Webhook 推送外，套件**绝不向任何第三方服务器发起静默上报或遥测**。全部配置与数据均保存在本机 `~/.gemini/antigravity-suite/`。
- **数据诚实透明**：
  - `Token 统计中心` 对官方对话采用**严格只读（`readOnly + query_only`）**方式解析本地 `~/.gemini/antigravity/conversations/*.db`（原生 BigInt Protobuf 线协议解码）与 `transcript.jsonl` 提取 API 实测 Usage（新鲜输入、缓存读/写、回答输出与思考 Token 零重复计数，自动屏蔽负数 varint，并自带 WAL 增量指纹缓存存放在套件自身 `data/` 目录，绝不写入官方目录），与中转/反代实测合并统计；仅在缺少底层记录时才降级并明确标记为 `estimated` 估算。
  - `上下文健康透视` 仅做只读增量文件尾读取（配合 `realpath` 路径包含校验阻断符号链接/目录联接越界），绝不读取任何凭据或私钥。
  - `Brain 空间清理` 严格要求二次确认，默认跳过当前活跃会话及 `.pb`/`.key`/`.pem`/`accounts.json`/`.env*` 等保护文件，所有清理一律**移入 Windows 回收站**而非永久粉碎。
- **纵深安全防护**：
  - 本机回环服务仅监听 `127.0.0.1:19823`（反代默认关闭，开启后仅监听 `127.0.0.1:19824`），严格校验 `Origin` / `Referer` / `Sec-Fetch-Site` 阻断跨站访问；
  - `智能通知` Webhook 禁用重定向、屏蔽云元数据与链路本地地址、敏感 Token 掩码展示，Windows Toast 采用环境变量 + XML 文本节点彻底杜绝命令/XML 注入；
  - `网络诊断医生` 全程不读取进程 `CommandLine`，输出报告自动剥离邮箱、令牌、密码与代理凭据；
  - `发送前密钥护盾` 与 `侧边文件预览` 内置敏感密钥/凭据拦截名单；`.gitignore` 默认排除 `data/` 与全部用户凭据 JSON。

---

## 🛠️ 一键卸载与恢复官方原版

双击 **`双击一键卸载.cmd`**，或在固定安装目录中运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall-all.ps1
```

卸载脚本会自动移除外置启动引导、清理可选计划任务、停止本机后台与反代进程、卸载套件写入的插件目录并还原原桌面/开始菜单快捷方式；您的个人账号、密钥与本地会话数据保留在 `~/.gemini/antigravity-suite/` 中不会丢失，重启 Antigravity 即可恢复 100% 官方原版界面。

---

## 🙏 致谢与开源协议

- 简体中文基础词库参考并融合了 [Silas-02/antigravity-desktop-cn](https://github.com/Silas-02/antigravity-desktop-cn) 的开源词条贡献。
- 多账号热切加固机制与本地可选反代协议设计借鉴了开源项目 [lbjlaq/Antigravity-Manager](https://github.com/lbjlaq/Antigravity-Manager) 的工程实践。
- 粉金异瞳 Gemini 猫娘角色造型灵感、定制 WAV 音效与反重力星辰拖尾设计致谢 MIT 开源项目 [oliverpan0755/antigravity-pet](https://github.com/oliverpan0755/antigravity-pet)（社区二创形象，非官方，详见 [`antigravity-gemini-pet/THIRD_PARTY_LICENSES.md`](./antigravity-gemini-pet/THIRD_PARTY_LICENSES.md)）。
- v4.0 全量 106 项动作分类体系、A/B 双缓冲零闪烁渲染管线、公历/农历节日时段感知与桌面物理拖拽抛掷手感致谢 MIT 开源项目 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)。
- Antigravity 本地会话数据库（`conversations/*.db` SQLite + Protobuf 线协议解码、`transcript.jsonl` 降级解析、零重复计数公式、模型枚举映射表与 WAL 增量指纹缓存）精确 Token 统计方案借鉴并致谢开源项目 [jlcodes99/cockpit-tools](https://github.com/jlcodes99/cockpit-tools)。
- 本项目采用 [MIT License](./LICENSE) 开源协议，欢迎 Star、提 Issue 或提交 PR 共建 Antigravity 生态！
