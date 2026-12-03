<div align="center">

[简体中文](../../README.md) · **English**

<br />

<img src="../../assets/banner-hero.png" width="100%" alt="Antigravity Enhancement Suite — 19 Modular Components: Claude Dual Theme, Full i18n, Anime Heterochromia Gemini-chan Pet, Token Usage Analytics, Global History Search, Context Health & KV Cache Monitor, Smart Notifier, Network Doctor & Opt-in Reverse Proxy" />

<br />

<p align="center">
  <img src="https://img.shields.io/badge/Antigravity-v2.22--v2.33%2B-D97757?style=for-the-badge" alt="Antigravity v2.22-v2.33+" />
  <img src="https://img.shields.io/badge/Modules-19%20Modular%20Components-B86B4B?style=for-the-badge" alt="19 Modular Components" />
  <img src="https://img.shields.io/badge/Gemini%20Pet-v4.0%20%C2%B7%20106%20HD%20WebMs-7C3AED?style=for-the-badge" alt="Gemini Pet v4.0 · 106 HD WebMs" />
  <img src="https://img.shields.io/badge/app.asar-Zero%20Modification-6F5B4B?style=for-the-badge" alt="Zero app.asar modification" />
  <img src="https://img.shields.io/badge/Translations-2%2C890%2B-2E7D47?style=for-the-badge" alt="2,890+ translations" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge" alt="Windows 10/11" />
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/License-MIT-141413?style=for-the-badge" alt="License MIT" /></a>
</p>

> **Install one truly modular power suite and say goodbye to scattered scripts and plugins — zero `app.asar` patching, pick any of 19 independent modules, and get zero-residue teardown whenever you toggle off.**

<p align="center">
  <a href="#gallery"><strong>🎨 Gallery</strong></a> &nbsp;·&nbsp;
  <a href="#modules"><strong>🧩 19 Modules</strong></a> &nbsp;·&nbsp;
  <a href="#quick-start"><strong>🚀 Quick Start</strong></a> &nbsp;·&nbsp;
  <a href="#shortcuts"><strong>⌨️ Shortcuts</strong></a> &nbsp;·&nbsp;
  <a href="#reverse-proxy"><strong>🌐 Reverse Proxy</strong></a> &nbsp;·&nbsp;
  <a href="#architecture"><strong>🏗️ Architecture</strong></a> &nbsp;·&nbsp;
  <a href="#security"><strong>🔒 Security</strong></a>
</p>

</div>

---

## 🎯 Why Antigravity Enhancement Suite?

**Antigravity Enhancement Suite** is a non-destructive, modular all-in-one open-source toolkit built for the **Google Antigravity 2.0 desktop app on Windows (fully compatible with v2.22 – v2.33+)**:

- **True Zero-Bundling Modularity**: All 19 independent modules are governed by a single metadata registry ([`suite/modules.cjs`](../../suite/modules.cjs)). Choose from 3 presets or cherry-pick any combination: unselected modules are **never copied, never bundled into the renderer script, and never install sidecar plugins** (their backend routes return `501 Not Installed`). Installed modules hot-toggle live inside Control Center with **0 leftover DOM nodes, listeners, or timers**.
- **Zero `app.asar` Modification**: Loads purely via an external lossless bootstrapper and loopback services—official app archives stay byte-identical. After any Antigravity self-update, simply relaunch via the Desktop or Start Menu shortcut for 1–2s automatic recovery.
- **Aesthetics, Companion & Engineering Diagnostics in One**: Unifies the **Claude Warm Parchment / Charcoal Dual Theme**, **2,890+ Chinese Localization**, and **Chibi Heterochromia Catgirl "Gemini-chan" Desktop Companion** with **Token Usage Analytics**, **Global History Search & Safe Brain Cleaner**, **Context Health & KV Cache Monitor**, **Smart Task Notifier**, **6-Point Network & Proxy Doctor**, **Multi-Account Hot-Switch v2**, **Relay API Speed-Racing**, and an **opt-in Standalone Reverse Proxy**.

---

<a id="gallery"></a>

## 🎨 Visual Gallery (2× Live Renders)

> [!NOTE]
> Every high-DPI showcase and 20 fps animation below is rendered directly from production suite components in an isolated preview using 100% fictional accounts, emails, quotas, keys, usage metrics, and sample chats.

### 🐾 Anime Chibi "Gemini-chan" Desktop Companion v4.0 (106 Native 720p 24fps Alpha WebMs · Auto Random Pool · Zero-Clip Docking)

<p align="center">
  <img src="../../assets/showcase-gemini-pet.png" width="100%" alt="Anime chibi heterochromia catgirl Gemini-chan v4.0: 106 native 1280x720 24fps VP9-Alpha animations matted cleanly for both light parchment and dark charcoal themes, 6-state live work reactions, auto full-pool randomization, measured zero-clip right docking, and cross-restart backend persistence" />
  <br />
  <sub>▲ <strong>🐾 Gemini-chan Companion v4.0 (<code>antigravity-gemini-pet</code>)</strong>: Fully upgraded to <strong>106 native <code>1280×720 @ 24fps</code> VP9-Alpha animations</strong> (all legacy static PNGs &amp; flat SVG stickers retired), frame-matted and dual-theme QA-verified across Claude Warm Parchment &amp; Charcoal Dark. Ships with a fast <strong>Core 18 HD Pack (~55 MB)</strong> built right into the repo (idle, drag, turn, 5 clicks, 3 moves, all 6 live work states &amp; token munching) plus a <strong>one-command Full 106-Action HD Pack installer (+88 daily/play/food/21 seasonal/quota clips)</strong>, featuring <strong>auto full-pool randomization (10-slot anti-repeat)</strong>, <strong>106-clip bbox-calibrated zero-clip right docking</strong>, <strong>blurred splash-screen hide gate</strong>, and <strong><code>/api/suite/pet-prefs</code> cross-port persistence</strong>.</sub>
</p>

<details>
<summary><strong>📋 Expand to view the complete 106-action visual catalog &amp; categorized index</strong></summary>

<p align="center">
  <img src="../../assets/gemini-pet-catalog-106.png" width="100%" alt="Gemini-chan Desktop Companion v4.0 complete 106-action 720p alpha WebM categorized visual catalog" />
</p>

| Category | Count | Included Actions (**✦** = Bundled in Core 18 Pack; remaining 88 unlocked via Full 106 HD Pack) |
| :--- | :---: | :--- |
| **🐾 Core, Clicks & Movement** | 11 | **✦ Idle Breathing** (待机呼吸休闲) · **✦ Look Around** (东张西望) · **✦ Dragged Dangling** (被鼠标拖拽悬空反馈) · **✦ Happy Jump** (点击回应-开心跃动) · **✦ Shy Blush** (点击回应-害羞惊讶) · **✦ Tsundere Hmph** (点击回应-傲娇生气) · **✦ Tickled Giggle** (点击回应-挠痒咯咯笑) · **✦ Cheerful Wave** (点击回应-元气挥手) · **✦ Crab Walk** (螃蟹走路) · **✦ Bouncy Step** (原地漂浮踏步) · **✦ Sprint & Stumble** (原地左转奔跑) |
| **🧰 6-State Live Work Reactions** | 6 | **✦ Work Thinking** (工作状态-思考冒泡) · **✦ Work Tooling** (工作状态-忙碌点按) · **✦ Work Archiving** (工作状态-清点归档) · **✦ Work Waiting** (工作状态-原地踱步张望) · **✦ Work Success** (工作状态-雀跃庆祝) · **✦ Work Error** (工作状态-垂头叹气冒汗) |
| **💰 Quota Tiers & 💬 Whispers** | 9 | Balance Overflowing (余额-钱袋满溢) · Balance Jingling (余额-金袋叮当) · Balance Steady (余额-钱袋如常) · Balance Counting (余额-数金皱眉) · Balance Almost Empty (余额-袋空如洗) · Balance Zero (余额-分文不剩) · Whisper Wiping (碎碎念-擦桌碎碎念) · Whisper Daydreaming (碎碎念-发呆碎碎念) · Whisper To Screen (碎碎念-对屏碎碎念) |
| **✨ Daily Quirks** | 18 | Relaxed Humming (悠闲哼歌) · Big Stretch (超大伸懒腰) · Knock Screen (原地敲击桌面互动) · Squish Bounce (原地重力下蹲压缩) · Sleepy Yawn (哈欠连天) · Cozy Catnap (原地小憩沉眠) · Starlight Curtsy (星光礼裙屈膝礼) · Startled Jump (被吓一跳) · 360 Twirl Showcase (小幅度原地360度旋转展示) · Caught Snacking (偷吃零食被抓住) · Fluffy Tail Thump (蓬松猫尾拍地玩耍) · Dozing Startled Awake (打瞌睡被惊醒) · Hand Mirror (照镜子) · Starlight Outfit Shimmer (整体换装试色) · Quick Notes (轻快记录) · Coding Hologram (写代码) · Cooling Folding Fan (摇扇纳凉) · Morning Toothbrush (晨间刷牙) |
| **🎮 Play & Talents** | 27 | Rubik Cube (原地专心玩魔方) · Toy Car Play (原地蹲下玩玩具汽车) · Starlight Bubbles (星光泡泡魔法) · Jump Pop Star Orb (原地跳跃抓碎头顶物品) · Gamer Rage Cute (玩游戏气急败坏) · Water Squirt Gun (玩水枪) · Violin Recital (小提琴演奏) · Twin Star Summon (双子星召唤术) · Starlight Waltz (优雅星光华尔兹) · Upbeat Swing Dance (轻快摇摆舞) · Cute Idol Dance (可爱宅舞) · Blowing Balloon (吹气球) · Cute Critters Around (动物环绕) · Flying Star Kite (放风筝) · Unwrapping Gift (拆礼物) · Magician Dove Trick (变鸽子) · Playing Card Magic (扑克魔术) · Spinning Top (抽陀螺) · Crystal Flute (吹笛子) · Butterflies & Blossoms (蝴蝶蜜蜂环绕头顶开花) · Petting Kitty (撸猫) · Conjuring Star Flowers (凭空生花) · Rocking Horse (骑木马) · Juggling Three Balls (三球抛接) · Kicking Shuttlecock (踢毽子) · Board Game Strategy (下五子棋) · Starlight Swing (荡秋千) |
| **🍜 Food & Snacks** | 12 | **✦ Munch Tokens** (吃Token) · Eating Rice Bowl (吃白饭) · Munching Chips (大口吃零食) · Eating Breakfast (吃早餐) · Eating Bento Lunch (吃午餐) · Eating Cozy Dinner (吃晚餐) · Melting Ice Cream (吃冰淇淋融化) · Eating Golden Crab (吃大闸蟹) · Eating Tanghulu (吃糖葫芦) · Slurping Longevity Noodles (吃长寿面) · Eating Golden Watermelon (吃西瓜) · Enjoying Hotpot (涮火锅) |
| **🏮 Festivals & Seasons** | 21 | Fireworks (放烟花) · Autumn Leaves Shower (被落叶淹没) · Mid-Autumn Mooncake (中秋赏月吃月饼) · Building Snowman (堆雪人) · Eating Dragon Boat Zongzi (吃粽子) · Eating New Year Cake (吃年糕) · Eating Spring Mochi (吃青团) · Eating Laba Porridge (吃腊八粥) · Eating Double Ninth Cake (吃重阳糕) · Receiving Red Envelope (收红包) · Writing Calligraphy Fu (写福字) · Qixi Threading Needle (穿针乞巧) · Cute Lion Dance (舞狮头) · Halloween Pumpkin (讨糖南瓜灯) · Autumn Chrysanthemum (插茱萸赏菊) · Floating Lotus Lantern (放河灯) · Cute Chibi Ghost (萌化小幽灵) · Decorating Starlight Tree (装点圣诞树) · Releasing Sky Lantern (放孔明灯) · Eating Sweet Tangyuan (吃汤圆) · Eating Steaming Dumplings (吃饺子) |
| **💭 Thought Bubbles** | 2 | Hmm What To Eat (是啊，吃什么) · Deep Think Spiral (深度思考碎碎念) |

</details>

### 📊 Token Usage Analytics (`Alt+T`) · 🧠 Context Health &amp; KV Cache Monitor (`Alt+H`)

<p align="center">
  <img src="../../assets/showcase-token-stats.png" width="100%" alt="Left: light-theme Token Usage Analytics Hub (Alt+T) with calibrated vs estimated labeling, integer Y-axis trend chart and model rankings; Right: dark-theme Context Health and KV Cache cliff-drop monitor (Alt+H)" />
  <br />
  <sub>▲ <strong>📊 Token Usage Analytics (<code>Alt+T</code>) &amp; 🧠 Context Health Monitor (<code>Alt+H</code>)</strong>: Left panel runs a <code>cockpit-tools</code>-inspired <strong>read-only local SQLite/Protobuf + <code>transcript.jsonl</code> exact telemetry scanner</strong> to recover API-reported Official Antigravity usage (fresh input, cache read/write, response output &amp; thinking tokens with zero double-counting) unified with Relay API &amp; Proxy turns plus BOM-CSV/JSON export; right dark view tracks live context headroom, <strong>KV Prompt Cache cliff-drop alerts</strong>, and Rules/Skills/MCP bloat recommendations.</sub>
</p>

### 🧭 Ecosystem Productivity &amp; Diagnostics Suite (History · Doctor · Notifier · Mermaid)

<p align="center">
  <img src="../../assets/showcase-ecosystem-tools.png" width="100%" alt="2x2 ecosystem tools quadrant showcase: Alt+F Global History Search and Recycle Bin Brain Cleaner, 6-Point Network and Proxy Doctor, Smart Task Notifier, and Mermaid Fullscreen Lightbox" />
  <br />
  <sub>▲ <strong>🧭 Productivity &amp; Diagnostics Powerhouse</strong>: <code>Alt+F</code> instant full-text/regex history search &amp; safe Recycle Bin Brain cleanup · 6-point Proxy/TLS/LS Network Doctor (auto-redacted report) · Focus-aware Smart Notifier (Audio / Toast / Webhook) · Mermaid v10/v11 color-safe zoom lightbox &amp; <code>Alt+C</code> tool-block folding.</sub>
</p>

### 🎛️ 19-Module Control Center · 🌐 Opt-In Reverse Proxy · 🏛️ Dual Theme · ⚡ Speed &amp; Workflow Panorama

<table>
  <tr>
    <td width="38%" align="center" valign="top">
      <img src="../../assets/suite-control-center.png" width="100%" alt="Full Enhancement Suite Control Center view showing quick-action shortcut pills, 19 modular hot-toggles, bilingual UI, typography controls, and default-off reverse proxy warning" />
      <br />
      <sub><strong>🎛️ Enhancement Suite Control Center (19 Toggles)</strong><br />One-click bar into every workbench &amp; diagnostic panel with live hot-toggles and explicit reverse proxy risk badge.</sub>
    </td>
    <td width="62%" align="center" valign="top">
      <img src="../../assets/showcase-reverse-proxy.png" width="100%" alt="Standalone opt-in antigravity-reverse-proxy modal with prominent ban-risk warning, default-off switch, per-account pool selector and 3-protocol endpoints" />
      <br />
      <sub><strong>🌐 Standalone Opt-In Reverse Proxy (<code>:19824</code> · Default Off)</strong><br />Explicit ban-risk notice · per-account pool checkboxes · OpenAI / Anthropic / Gemini endpoints with 429 failover.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/hero-banner.png" width="100%" alt="Warm Parchment light workspace with Control Center, Connect Relay API, and token usage" />
      <br />
      <sub><strong>☀️ Warm Parchment Light Mode (<code>#FAF9F5</code>)</strong><br />Offline <code>Source Serif 4</code> typography and 3 reading widths crafted for effortless long-form reading.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/theme-dark.png" width="100%" alt="Warm Charcoal dark canvas unified across inset sidebar, glass bubbles, and all 19 suite panels" />
      <br />
      <sub><strong>🌙 Warm Charcoal Dark Canvas (<code>#1F1E1D</code>)</strong><br />Low-glare charcoal surface unified across the inset shell, glass surfaces, and every suite modal, with Follow System auto-sync.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/showcase-token-speed.png" width="100%" alt="Inline tok/s output speed pill beside model selector with single-card details popover" />
      <br />
      <sub><strong>⚡ Inline Output Speed Monitor (<code>tok/s</code>)</strong><br />Sits directly beside the model selector, filtering out tool-wait pauses and chaining cleanly with the Context Health micro-pill.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/showcase-workflow-suite.png" width="100%" alt="Workflow power suite panorama: Alt+K Command Palette, Zero-Dependency Side-Panel File Preview, Turn-to-Turn Code Diff, Cross-Session Pinboard, and Secret Leak Shield" />
      <br />
      <sub><strong>🧭 Workflow Power Suite Panorama</strong><br /><code>Alt+K</code> Command Palette · Zero-dep Side-Panel Preview (PDF/Office/ZIP/SQLite/ipynb) · Code Diff · <code>Alt+B</code> Pinboard &amp; Secret Shield.</sub>
    </td>
  </tr>
</table>

<details>
<summary>🖼️ Expand More Classic Captures &amp; 20 fps Demos (Account Hot-Switch / Relay Batch Import / Reasoning Submenu / Live Theme Switch)</summary>
<br />
<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/demo-skin-i18n.gif" width="100%" alt="Live light and dark theme switching at 20 fps" />
      <br />
      <sub><strong>☀️ / 🌙 Instant Theme Switching (20 fps)</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/account-quota-menu.png" width="100%" alt="Composer quota capsule and one-click highest-quota account switcher" />
      <br />
      <sub><strong>⚡ Composer Quota Capsule &amp; Best-Quota Switch</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/account-settings.png" width="100%" alt="Native Settings Account multi-account cards with AI Ultra tier badges and Gemini/Claude quotas" />
      <br />
      <sub><strong>👥 Native Settings Multi-Account Cards v2</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/demo-account-switcher.gif" width="100%" alt="Seamless multi-account hot-switching and quota refresh at 20 fps" />
      <br />
      <sub><strong>🔄 Dual-Write Multi-Account Hot-Switch (20 fps)</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/api-model-manager.png" width="100%" alt="Third-party API model manager with 6 presets and shared provider keys" />
      <br />
      <sub><strong>🔌 6 Relay Presets &amp; Shared Provider Keys</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/provider-batch-import.png" width="100%" alt="Live model discovery filter and batch import dialog" />
      <br />
      <sub><strong>📦 Live Filtering, Batch Import &amp; Latency Race</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/demo-model-switcher.gif" width="100%" alt="Composer model switching and reasoning effort submenu at 20 fps" />
      <br />
      <sub><strong>🧠 Unified Official/Relay Menu &amp; Reasoning Effort</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/relay-chat-and-usage.png" width="100%" alt="Relay conversation with native tool steps and verified token usage table" />
      <br />
      <sub><strong>📊 Native Relay Chat &amp; Verified Usage Table</strong></sub>
    </td>
  </tr>
</table>
<p align="center">
  <img src="../../assets/model-reasoning-menu.png" width="90%" alt="Model selector with Claude reasoning effort submenu" />
  <br />
  <sub>▲ Per-model reasoning effort submenu directly inside the native model selector</sub>
</p>
</details>

---

<a id="modules"></a>

## 🧩 19-Module Matrix &amp; True Zero-Bundling Modularity

All 19 modules are registered in [`suite/modules.cjs`](../../suite/modules.cjs). Pick a preset or pass any custom `-Modules` list at install time, and toggle installed modules live inside Control Center.

### 1. Core Experience &amp; Companion (5 Modules)

| Module ID | Name | Key Capabilities | Included In |
| :--- | :--- | :--- | :---: |
| `skin` | **Claude Warm Dual Theme** | Warm Parchment Light (`#FAF9F5`), Warm Charcoal Dark (`#1F1E1D`), Follow System, offline `Source Serif 4` typography, and `51rem / 68rem / 92%` reading widths | `minimal` / `recommended` / `full` |
| `i18n` | **Chinese Localization 2.0** | **2,890+ static entries + dynamic pattern engine** covering main UI, marketplace, settings, and native Electron menus; auto-syncs upstream dicts and restores English cleanly when toggled off | `minimal` / `recommended` / `full` |
| `geminiPet` | **🐾 Gemini-chan Desktop Pet v4.0** | Standalone [`antigravity-gemini-pet/`](../../antigravity-gemini-pet/README.md): **106 native `1280×720 @ 24fps` VP9-Alpha animations** (Core 18 built-in + one-click Full 106 HD Pack), **bbox-calibrated zero-clip composer docking + splash-screen hide gate + cross-port `/api/suite/pet-prefs` persistence + auto full-pool randomization + 6 live work states + 9 festivals** | `recommended` / `full` |
| `accounts` | **Multi-Account Hot-Switch v2** | Dual keyring writes + standalone token sync + read-back verification + bounded `language_server.exe` respawn check + single-flight lock; Gemini-first quota capsule &amp; highest-quota recommender (installs plugin only if selected) | `recommended` / `full` |
| `api` | **Third-Party API Relay &amp; Race** | OpenAI &amp; Anthropic relays right inside the native composer with 6 presets, shared provider keys, filtered batch import, per-model reasoning effort, and **parallel latency speed-racing** (installs plugin only if selected) | `recommended` / `full` |

### 2. Productivity Workbench (6 Modules)

| Module ID | Name | Key Capabilities | Shortcut |
| :--- | :--- | :--- | :---: |
| `commandPalette` | **⌘ Command Palette** | Fuzzy search every installed action: theme switches, account hot-switches, relay speed races, history search, token stats, context health, network doctor, prompts &amp; pinboard (strictly filters out uninstalled modules) | `Alt+K` |
| `outline` | **📑 Outline, Diff, Lightbox &amp; Export** | Turn &amp; `H1–H3` TOC, `★` bookmarks, turn-to-turn code evolution Diff, zero-trust HTML/SVG sandbox, **Mermaid v10/v11 fullscreen zoom lightbox (color-safe)**, **one-click tool-block folding**, Zen Focus &amp; `.md`/bookish `.html` export | `Alt+O` / `Alt+C` / `Alt+Z` |
| `prompts` | **✦ Prompt Vault &amp; Draft History** | Parameterized `{{variable:default}}` live fill-in templates, JSON import/export, and Unsent Draft Time Machine snapshots | `Alt+P` |
| `pinboard` | **📌 Cross-Session Pinboard** | Pin key formulas, invariants, or findings across chats and inject structured `<CONTEXT_PINBOARD>` blocks into any new session; works standalone even without `prompts` | `Alt+B` |
| `sidePreview` | **📂 Universal Side-Panel Preview** | Zero-dependency inline previews for **PDF (`HTTP 206` streaming)**, **`.docx`/`.xlsx`/`.pptx`**, **UTF-16/GB18030 logs**, **ZIP/VSIX/WHL archives**, **SQLite3 schemas**, **`.ipynb`**, and large-file head+tail sampling | Side Panel |
| `tokenSpeed` | **⚡ Live Output Speed (`tok/s`)** | Inline pill beside the model selector tracking official &amp; relay SSE throughput, stripping >1.5s tool-wait pauses, with single-card details popover | Model Bar |

### 3. Diagnostics, Analytics &amp; Security (6 Modules)

| Module ID | Name | Key Capabilities | Shortcut |
| :--- | :--- | :--- | :---: |
| `tokenStats` | **📊 Token Usage Analytics Hub** | Read-only local scanner inspired by `cockpit-tools`: parses Antigravity `conversations/*.db` (SQLite + zero-dep Protobuf) &amp; `transcript.jsonl` for **exact API-reported Official usage** (input, cache read/write, output &amp; thinking, zero double-counting + WAL incremental fingerprint cache), unified with Relay &amp; Proxy turns, canonical model aliases, SVG trend charts, model rankings &amp; BOM-CSV/JSON export | `Alt+T` |
| `historySearch` | **🔍 History Search &amp; Brain Cleaner** | Instant cross-session full-text &amp; ReDoS-hardened regex search across local transcripts &amp; artifacts, plus visual Brain storage scanner sending stale cache safely to **Windows Recycle Bin** while protecting active chats &amp; credentials | `Alt+F` |
| `contextHealth` | **🧠 Context Health &amp; KV Cache Monitor** | Compact model-bar pill + diagnostic modal: incremental read-only tracking of context headroom, **KV Prompt Cache cliff-drop alerts**, bloated Rules/Skills/MCP ranking &amp; one-click `.antigravityignore` recommendations | `Alt+H` |
| `notifier` | **🔔 Smart Task Notifier** | Distinct alerts for **Completed / Approval Needed / Error / Quota Recovered**; **silent while focused, notifies in background** via zero-asset Web Audio chimes, Windows Native Toast &amp; optional Feishu/DingTalk/Bark/Generic webhooks (off by default) | Control Center / `Alt+K` |
| `networkDoctor` | **🩺 6-Point Network &amp; Proxy Doctor** | Read-only 6-point check: Windows proxy registry, 3× direct vs. proxy TLS handshakes to core Google endpoints, `:19823`/`:19824` health, and `language_server.exe` RAM &amp; proxy-routing audit with **auto-redacted** copyable report | Control Center / `Alt+K` |
| `secretShield` | **🛡️ Pre-Send Secret Leak Shield** | Local millisecond scanner catching live API keys (OpenAI, Anthropic, GitHub, Google, AWS, etc.) and PEM private keys before sending with one-click redaction; fully decoupled from `prompts` | Automatic |

### 4. Standalone Opt-In &amp; Maintenance (2 Modules · Default Off)

| Module ID | Name | Scope &amp; Safety Posture | Default State |
| :--- | :--- | :--- | :---: |
| `reverseProxy` | **🌐 Local API Reverse Proxy (`antigravity-reverse-proxy`)** | Standalone loopback gateway (`127.0.0.1:19824`) serving OpenAI / Anthropic / Gemini from hand-picked authorized accounts with 429 failover. Requires explicit confirmation to install and **stays switched OFF by default (`keepRiskOff`)** until manually enabled in Control Center. <sub>⚠️ Carries suspension/ban risk</sub> | **Not Installed · Off by Default** |
| `guardian` | **🔄 Update Auto-Heal Guardian** | Optional Windows Scheduled Task that restores external hooks after silent app updates (handles strict Task Scheduler ACLs cleanly). Even when off, launching via the Desktop/Start Menu shortcut auto-heals in 1–2s. | **Off by Default (Opt-In)** |

---

<a id="quick-start"></a>

## 🚀 Quick Start (3 Presets &amp; À-La-Carte Install)

### Requirements
- **OS**: Windows 10 / 11 (64-bit)
- **Runtime**: [Node.js](https://nodejs.org/) **22 or newer**
- **App**: Google Antigravity Desktop (**v2.22 – v2.33+**)

### 3 Official Installation Presets

| Preset ID | Display Name | Modules | Scope |
| :--- | :--- | :---: | :--- |
| **`minimal`** | **Minimal** | **3** | `skin` + `i18n` + `commandPalette` only — **zero plugins, zero reverse proxy** (keeps only the lightweight local settings service that retires automatically when Antigravity exits) |
| **`recommended`** | **Recommended (Default)** | **17** | Full safe power suite including Gemini pet, token analytics, history search, context health, notifier, network doctor, accounts, relay API &amp; productivity tools (**excludes high-risk reverse proxy &amp; scheduled task**) |
| **`full`** | **Full (Geek)** | **18** | All safe modules plus Update Auto-Heal Guardian; high-risk `reverseProxy` still requires explicit opt-in confirmation and starts switched off |

### Option 1: One-Line PowerShell Installer (Recommended)

```powershell
# Launch interactive 19-module GUI picker (recommended)
& { $installer = Join-Path $env:TEMP 'agy-suite-install.ps1'; Invoke-WebRequest 'https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.ps1' -OutFile $installer; powershell -NoProfile -ExecutionPolicy Bypass -File $installer }

# Unattended Minimal preset (Theme + Localization + Alt+K Command Palette; zero plugins/proxy)
& { $installer = Join-Path $env:TEMP 'agy-suite-install.ps1'; Invoke-WebRequest 'https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.ps1' -OutFile $installer; powershell -NoProfile -ExecutionPolicy Bypass -File $installer -Preset minimal -NoUi }
```

### Option 2: Download ZIP or Clone Locally

Download the [repository ZIP](https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/archive/refs/heads/main.zip), extract it, and double-click **`双击一键安装.cmd`** to launch the categorized checkbox wizard. Once installed to `~/.gemini/antigravity-suite`, the downloaded/cloned source folder can be safely moved or deleted.

```powershell
git clone https://github.com/Chenxuan-Xie/antigravity-enhancement-suite.git
cd antigravity-enhancement-suite

# 1. Interactive 19-module GUI wizard (with 3 preset buttons + per-module checkboxes)
powershell -ExecutionPolicy Bypass -File .\install-all.ps1

# 2. Headless preset install (minimal / recommended / full)
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Preset recommended -NoUi

# 3. True zero-bundling custom subset (e.g., Claude Skin + Gemini-chan Pet only)
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Modules skin,geminiPet -NoUi

# 4. Localization only, keeping the official appearance (zero plugins, zero pet, zero proxy)
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Modules i18n -NoUi

# 5. Custom runtime or Antigravity directory
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -RuntimeDir "D:\AppsData\antigravity-suite" -AntigravityDir "D:\YourPath\Antigravity"
```

### 📦 Optional Upgrade: One-Click Full 106-Action HD Pack (`~356 MB`)

To keep clones and online installs snappy, the repository bundles the **Core 18 HD 720p 24fps Alpha WebMs (~55 MB)** covering idle, look-around, drag, all 5 click reactions, 3 movement gaits, all 6 live agent work states, and token munching. To unlock all **106 animations** (+88 daily, play, food, 21 traditional/seasonal festivals, quota tiers & whispers), run one command after installing the main suite:

```powershell
# Option A: Online one-click install from GitHub Releases (Recommended)
irm https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/antigravity-gemini-pet/install-full-pack.ps1 | iex

# Option B: Offline install from a manually downloaded gemini-pet-v4-106-hd-pack.zip
powershell -ExecutionPolicy Bypass -File .\antigravity-gemini-pet\install-full-pack.ps1 -ZipPath "D:\Downloads\gemini-pet-v4-106-hd-pack.zip"
```

> [!TIP]
> **Zero-Restart Hot Discovery**: Once extracted to `antigravity-gemini-pet/assets/webm/`, Gemini-chan auto-detects all 106 clips within **45 seconds** (or click **"Rescan Assets"** in her context menu for immediate refresh) and automatically adds them to every category tab and the default full random pool. See [`antigravity-gemini-pet/README.md`](../../antigravity-gemini-pet/README.md) for the full breakdown.

> [!TIP]
> **Self-Update Recovery (v2.33.0+) &amp; Non-Destructive Upgrades**:
> - The installer wraps Desktop and Start Menu `Antigravity` shortcuts (backing up originals for clean restore on uninstall), dynamically inheriting your Windows system proxy and injecting cleanly in 1–2s with **zero `app.asar` modification**. If an official self-update opens the stock UI, simply quit Antigravity and launch once via the shortcut.
> - In-place upgrades via `live-reload.ps1` or `suite/update-runtime.cjs` **preserve every disabled module toggle** you set in Control Center (including `reverseProxy: false`), never silently re-enabling turned-off modules.

---

<a id="shortcuts"></a>

## ⌨️ Keyboard Shortcuts &amp; Companion Interactions

### Global Keyboard Shortcuts (Layered `Escape` — Closes Top-Most Overlay Only)

| Shortcut | Entry Point | Highlights |
| :---: | :--- | :--- |
| **`Alt + K`** | **⌘ Command Palette** | Fuzzy search every installed action: themes, accounts, parallel relay latency race, history search, token stats, context health, network doctor, prompts &amp; pinboard |
| **`Alt + T`** | **📊 Token Usage Analytics** | Inspect Today / 7d / 30d / All token totals across Official, Relay &amp; Proxy sources with SVG trend charts, model leaderboard &amp; CSV/JSON export |
| **`Alt + F`** | **🔍 History Search &amp; Cleaner** | Full-text &amp; regex search across all local Brain transcripts &amp; artifacts, pin findings directly to Pinboard, or recycle stale cache safely |
| **`Alt + H`** | **🧠 Context Health &amp; KV Cache** | Live context headroom, KV Prompt Cache cliff-drop warnings, Rules/Skills/MCP bloat audit &amp; `.antigravityignore` recommendations |
| **`Alt + P`** | **✦ Prompt Vault** | Curated `{{variable:default}}` fill-in templates, JSON import/export &amp; Unsent Draft Time Machine |
| **`Alt + B`** | **📌 Context Pinboard** | Collect key formulas, invariants &amp; decisions across chats and inject `<CONTEXT_PINBOARD>` into any new session |
| **`Alt + O`** | **📑 Conversation Outline** | Turn &amp; `H1–H3` jump list, `★` bookmarks, `🚀 Session Handoff` brief generator, clean `.md` &amp; Claude bookish `.html` export |
| **`Alt + C`** | **🗜️ Collapse Tool Blocks** | Fold/unfold verbose historical tool cards in long chats for smoother scrolling (without affecting Markdown exports) |
| **`Alt + Z`** | **🧘 Zen Focus Mode** | Hide outer sidebars and chrome for distraction-free reading and code review; click exit pill or press `Alt+Z` again to restore |

### 🐾 Gemini-chan Companion v4.0 Interactions

| Gesture / Trigger | Behavior |
| :--- | :--- |
| **6-State Live Agent &amp; Quota Sync** | Auto-plays native 720p 24fps animations for thinking (`work_think`), tool calling (`work_tool` holographic console + orbiting wrench/gears), archiving (`work_result`), approval waits (`work_wait`), completion celebration (`work_success`), error recovery (`work_error`), and 6 quota balance tiers |
| **5 Click Reactions + Multi-Poke SFX** | Clicks cycle smoothly through Happy Jump, Shy Blush, Tsundere Hmph, Tickled Giggle, and Cheerful Wave with custom WAV SFX (`nya.wav` / `hiss.wav` / `palm.wav`) and 60fps starlight particles |
| **Zero-Clip Docking &amp; Splash Hide Gate** | Calibrated via a 106-clip alpha bounding-box scan so wide 16:9 props stay unclipped while hugging the right composer edge (`ResizeObserver` tracks pasted images live); stays hidden while Antigravity's blurred startup splash is active and fades in once the workspace is ready; `Ctrl + Wheel` scales `64–180px` |
| **Full Random Pool &amp; Backend Persistence** | `randomAllAvailable` randomly performs every installed `.webm` with a 10-slot anti-repeat ring buffer; customize categories, preview actions, or toggle Zero-Bubble Mode from Control Center (`⚙️ Pet Settings`) or right-click menu—persisted to `/api/suite/pet-prefs` so restarts on random localhost ports never reset your preferences |

---

<a id="reverse-proxy"></a>

## 🌐 Standalone Opt-In Module: Local API Reverse Proxy (Default Off)

> [!WARNING]
> **⚠️ Important Risk Warning**: Reverse-proxying carries Terms-of-Service risk and **may result in Antigravity feature suspension or Google account ban**.
> `antigravity-reverse-proxy` is strictly an **opt-in standalone module**: it is omitted from `minimal` and `recommended` presets, requires explicit confirmation to install, and **starts switched OFF (`false`) by default (`keepRiskOff`)**—opening no port and mounting no sidebar entry until you manually enable it in Control Center.

1. **Isolated Module &amp; Dedicated Panel**: Lives under [`antigravity-reverse-proxy/`](../../antigravity-reverse-proxy/README.md) with config isolated in `antigravity-reverse-proxy/data/reverse-proxy.json` (gitignored). Open via **⚙️ Pool &amp; Config** in Control Center (or `Alt+K`); enabling mounts a dedicated **🌐 Local API Proxy** sidebar entry, disabling tears it down immediately.
2. **Per-Account Pool &amp; Loopback Key Auth**: Hand-pick authorized Google accounts via checkboxes (unselected accounts are never touched), bound strictly to `127.0.0.1` (default port `19824`) behind a rotatable local key (`sk-agy-local-...`). Proxy usage is recorded automatically as calibrated `proxy` turns in Token Usage Analytics.
3. **3-Protocol Compatibility &amp; 429 Failover**:
   - **OpenAI**: `http://127.0.0.1:19824/v1/chat/completions` &amp; `/v1/models` (SSE, `reasoning_content`, `tool_calls`)
   - **Anthropic**: `http://127.0.0.1:19824/v1/messages` (SSE `thinking_delta`, `text_delta`, `tool_use`)
   - **Gemini**: `http://127.0.0.1:19824/v1beta/models/{model}:streamGenerateContent`
   - Supports **Round-Robin**, **Highest Quota**, and **Session Sticky** routing with automatic cooldown &amp; cross-account failover on `429` / `503`.

```bash
# Example local call (active only after installing, selecting pool accounts, and enabling the toggle)
curl http://127.0.0.1:19824/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-agy-local-your-local-key" \
  -d '{"model":"gemini-2.5-pro","messages":[{"role":"user","content":"Hello"}]}'
```

---

<a id="architecture"></a>

## 🏗️ Architecture &amp; Project Layout

```mermaid
flowchart LR
    subgraph Desktop["Windows Desktop · Zero app.asar Modification"]
      Launch["launch.cjs Shortcut Wrapper<br/>Dynamic Proxy + Loopback CDP"] --> Boot["boot-on-launch.cjs<br/>1–2s Non-Destructive Inject"]
      Boot --> UI["Zero-Bundling Modular Renderer<br/>(Selected Modules Only)"]
      UI --> CoreUI["🎨 Theme · 🇨🇳 2,890+ i18n · 🐾 Gemini Pet"]
      UI --> WorkUI["⌘ Palette · 📑 Outline/Diff/Lightbox · 📂 Preview<br/>✦ Prompts · 📌 Pinboard · 🛡️ Shield · ⚡ Speed"]
      UI --> DiagUI["📊 Token Stats · 🔍 History/Cleaner<br/>🧠 Context Health · 🔔 Notifier · 🩺 Doctor"]
      UI --> AccRelay["👥 Accounts · 🔌 Relay/Race<br/>🌐 Reverse Proxy UI (⚠️ Default Off)"]
      Control["🎛️ Control Center<br/>19 Modular Hot-Toggles · Zero Residue"] -. "Live Hot-Toggle" .-> UI
    end

    subgraph LocalDaemon["Loopback Local Services (127.0.0.1)"]
      Daemon["daemon.mjs (:19823)<br/>Lazy Module Router (501 Uninstalled / 403 Off)"]
      Engines["Zero-Dep Local Engines<br/>token-stats / history-brain / context-health<br/>notifier / network-doctor / file-preview"]
      HotSwitch["hot-switch-worker.mjs<br/>Dual-Write + Readback + LS Respawn"]
      Proxy["antigravity-reverse-proxy (:19824)<br/>⚠️ Standalone Opt-In · Default Off"]
    end

    AccRelay <--> Daemon
    WorkUI <--> Daemon
    DiagUI <--> Daemon
    Daemon --> Engines
    Daemon --> HotSwitch
    Control -. "Starts Only When Enabled" .-> Proxy
```

### Project Layout

```text
antigravity-enhancement-suite/
├── install-all.ps1 / uninstall-all.ps1  # 19-module GUI/CLI modular installer & uninstaller
├── install-online.ps1 / live-reload.ps1 # One-line online installer & dev hot-reload script
├── 双击一键安装.cmd / 双击一键卸载.cmd  # Windows double-click entry points
├── suite/                               # Core base + modular productivity & diagnostic engines
│   ├── modules.cjs / settings.cjs / api.mjs     # 19-module catalog, settings & same-origin loopback API
│   ├── control-center.js / command-palette.js   # Control Center & Alt+K Command Palette
│   ├── antigravity-telemetry.cjs                # Read-only Antigravity SQLite/Protobuf & transcript exact usage scanner (WAL-cached)
│   ├── token-stats.{cjs,js}                     # Alt+T Token Usage Analytics & SVG dashboard
│   ├── history-brain.cjs / history-search.js    # Alt+F Full-text/regex search & Recycle Bin cleaner
│   ├── context-health.{cjs,js}                  # Alt+H Context headroom, KV cache & bloat monitor
│   ├── notifier.{cjs,js}                        # Smart task alerts (Audio / Windows Toast / Webhook)
│   ├── network-doctor.{cjs,js}                  # 6-point proxy, TLS handshake & LS health doctor
│   ├── conversation-tools.js / token-speed.js   # Outline, Diff, Mermaid lightbox, tool folding & tok/s
│   ├── prompt-vault.js / pinboard.{cjs,js}      # Prompt Vault, Drafts, Secret Shield & Pinboard
│   ├── file-preview.cjs / side-preview.js       # Zero-dep universal side-panel file preview
│   └── install.cjs / update-runtime.cjs / launch.cjs / tests/
├── antigravity-claude-skin/             # Claude dual theme, 2,890+ auto-synced i18n & lossless hooks
├── antigravity-gemini-pet/              # Standalone module: Anime "Gemini-chan" v4.0 (Core 18 built-in + 106-action 720p 24fps HD Pack)
├── antigravity-account-switcher/        # Standalone module: Multi-Account Hot-Switch v2 & Gemini quotas
├── antigravity-model-switcher/          # Standalone module: Relay API bridge, batch import & speed racing
└── antigravity-reverse-proxy/           # Standalone module: Opt-in local reverse proxy (default off)
```

---

<a id="security"></a>

## 🔒 Privacy, Security &amp; Honest Boundaries

- **100% Local-First &amp; Zero Telemetry**: Aside from installer/dictionary updates and actions you explicitly trigger (network probes, quota refreshes, relay requests, or opt-in webhooks), the suite never phones home. All state lives strictly under `~/.gemini/antigravity-suite/`.
- **Honest Metrics &amp; Safe File Operations**:
  - **Token Analytics** reads local `~/.gemini/antigravity/conversations/*.db` strictly **read-only (`readOnly + query_only`)** via a zero-dependency BigInt Protobuf decoder plus `transcript.jsonl` fallback to extract exact API-reported Official usage (fresh input, cache read/write, response output &amp; thinking with zero double-counting, negative varint clamping, and a WAL-aware incremental cache kept exclusively under the suite's own `data/` folder), merged seamlessly with Relay &amp; Proxy upstream usage; turns fall back to `Estimated` only when underlying telemetry is absent.
  - **Context Health** performs read-only incremental tail reads with unconditional `realpath` containment checks (blocking symlinks/NTFS junctions) and never touches credentials.
  - **Brain Cleaner** requires explicit two-step confirmation, protects the active session and `.pb`/`.key`/`.pem`/`accounts.json`/`.env*` files, and moves items strictly to the **Windows Recycle Bin**.
- **Defense in Depth**:
  - Loopback-only servers (`127.0.0.1:19823`, optional `:19824`) enforce strict `Origin` / `Referer` / `Sec-Fetch-Site` validation against cross-site requests.
  - **Smart Notifier** disables HTTP redirects, blocks cloud metadata &amp; link-local SSRF ranges, masks stored webhook secrets, and passes Windows Toast content via environment variables + XML text nodes (zero shell/XML injection).
  - **Network Doctor** never reads process `CommandLine` arguments and automatically redacts emails, tokens, keys, and proxy credentials from every report.
  - **Pre-Send Secret Shield** &amp; **Side-Panel Preview** block sensitive credentials locally, and `.gitignore` excludes `data/` and all credential JSONs by default.

---

## 🛠️ Clean Uninstall

Double-click **`双击一键卸载.cmd`** or run from your installed runtime directory:

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall-all.ps1
```

This removes external launch hooks, optional scheduled tasks, suite-managed plugins, stops loopback services, and restores your original Desktop/Start Menu shortcuts while keeping your personal data safe in `~/.gemini/antigravity-suite/`. Restart Antigravity to return to the 100% stock experience.

---

## 🙏 Credits &amp; License

- Simplified Chinese localization builds on [Silas-02/antigravity-desktop-cn](https://github.com/Silas-02/antigravity-desktop-cn).
- Multi-account hot-switch hardening and opt-in local reverse proxy design draw inspiration from [lbjlaq/Antigravity-Manager](https://github.com/lbjlaq/Antigravity-Manager).
- Anime heterochromia Gemini catgirl design inspiration, custom WAV SFX, and anti-gravity starlight glide effects draw from MIT-licensed [oliverpan0755/antigravity-pet](https://github.com/oliverpan0755/antigravity-pet) (community fan art, non-official; see [`antigravity-gemini-pet/THIRD_PARTY_LICENSES.md`](../../antigravity-gemini-pet/THIRD_PARTY_LICENSES.md)).
- The v4.0 106-action catalog architecture, A/B double-buffered flicker-free crossfade rendering, solar/lunar calendar context, and spring-physics feel draw inspiration from MIT-licensed [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet).
- Exact local Antigravity token telemetry (`conversations/*.db` read-only SQLite + Protobuf wire decoding, `transcript.jsonl` fallback, zero-double-counting usage accounting, canonical model enum mapping, and WAL-aware incremental caching) draws inspiration from [jlcodes99/cockpit-tools](https://github.com/jlcodes99/cockpit-tools).
- Released under the [MIT License](../../LICENSE). Stars, issues, and PRs are always welcome!
