<div align="center">

[简体中文](../../README.md) · **English**

<br />

<img src="../../assets/banner-hero.png" width="100%" alt="Antigravity Enhancement Suite — 19 Modular Components" />

<br />

<p align="center">
  <img src="https://img.shields.io/badge/Antigravity-v2.22--v2.38%2B-D97757?style=for-the-badge" alt="Antigravity v2.22-v2.38+" />
  <img src="https://img.shields.io/badge/Modules-19%20Pick--Any-B86B4B?style=for-the-badge" alt="19 Modular Components" />
  <img src="https://img.shields.io/badge/Gemini%20Pet-106%20HD%20WebMs-7C3AED?style=for-the-badge" alt="106 HD Animations" />
  <img src="https://img.shields.io/badge/i18n-3%2C059%20Entries-2E7D47?style=for-the-badge" alt="3,059 Localization Entries" />
  <img src="https://img.shields.io/badge/app.asar-Zero%20Modification-6F5B4B?style=for-the-badge" alt="Zero app.asar modification" />
  <img src="https://img.shields.io/badge/Windows-10%2F11-0078D6?style=for-the-badge" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/macOS-12%2B%20Beta-1F2937?style=for-the-badge&logo=apple" alt="macOS 12+ Beta" />
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/License-MIT-141413?style=for-the-badge" alt="MIT License" /></a>
</p>

> **All-in-one open-source enhancement suite for Google Antigravity 2.0 (Windows &amp; macOS)** — zero `app.asar` modification or `.app` code-signature tampering, 19 pick-and-choose modules, clean teardown when toggled off.

<p align="center">
  <a href="#features"><strong>✨ At a Glance</strong></a> &nbsp;·&nbsp;
  <a href="#demo"><strong>🎬 Live Demo</strong></a> &nbsp;·&nbsp;
  <a href="#install"><strong>🚀 Quick Install</strong></a> &nbsp;·&nbsp;
  <a href="#modules"><strong>🧩 19 Modules</strong></a> &nbsp;·&nbsp;
  <a href="#shortcuts"><strong>⌨️ Shortcuts</strong></a> &nbsp;·&nbsp;
  <a href="#uninstall"><strong>🛠️ Uninstall</strong></a>
</p>

</div>

---

<a id="features"></a>

## ✨ What It Does at a Glance

| Category | In One Line |
| :--- | :--- |
| 🎨 **Themes &amp; Chinese UI** | **Claude Warm Parchment / Charcoal dual themes** + **3,059 Simplified Chinese translations** (toggle back to English anytime) |
| 🐾 **Gemini-chan Desktop Pet** | **106 native 720p 24fps transparent animations** reacting to agent states, festivals &amp; clicks, with full random pool &amp; zero-bubble mode |
| 👥 **Multi-Account &amp; Relay API** | **Hot-switch Google accounts in seconds** without losing chat + quota display; connect **OpenAI / Anthropic relays** with speed racing |
| 📊 **Token Analytics &amp; Context** | **Exact API token stats** (`Alt+T`, incl. cache &amp; thinking trends/export), live **`tok/s` meter**, and **KV Cache alerts** (`Alt+H`) |
| 🧰 **Productivity &amp; Safety** | **Command Palette** (`Alt+K`), **History Search &amp; Cache Cleaner** (`Alt+F`), Outline/Diff/Mermaid Lightbox/Export (`Alt+O`), Prompt Vault (`Alt+P`), Pinboard (`Alt+B`), Side-Panel File Preview, **Secret Leak Shield**, Smart Notifier &amp; Network Doctor |
| 🌐 **Optional Local Reverse Proxy** | **Not installed &amp; OFF by default**; exposes chosen accounts via local OpenAI / Anthropic / Gemini endpoints (`:19824`) when manually enabled |

> 💡 **100% local, zero telemetry**: Never patches official app files. After an Antigravity auto-update, relaunch via the shortcut to recover automatically.

---

<a id="demo"></a>

## 🎬 Live Visual Demo

### 🐾 "Gemini-chan" Desktop Companion v4.0 — Animated Preview

> 💡 **Only want the desktop pet?** Check out the dedicated standalone repo 👉 **[Chenxuan-Xie/antigravity-gemini-pet](https://github.com/Chenxuan-Xie/antigravity-gemini-pet)** (4 live animated GIF showcases, full 106-action index & lightweight standalone installer — safely coexists with this suite).

<p align="center">
  <img src="../../assets/demo-gemini-pet.gif" width="100%" alt="Gemini-chan Desktop Companion v4.0 live animated demo across light parchment and dark charcoal themes" />
  <br />
  <sub>▲ <strong>Live animated preview</strong>: Transparent alpha animations docked neatly above the composer in both Light &amp; Dark themes, switching live as the agent thinks or runs tools. Ships with <strong>Core 18 animations built-in</strong> + a one-line installer for all <strong>106 HD clips</strong>.</sub>
</p>

<details>
<summary><strong>🖼️ Expand dual-theme static showcase &amp; full 106-action visual catalog</strong></summary>
<br />
<p align="center">
  <img src="../../assets/showcase-gemini-pet.png" width="100%" alt="Gemini-chan v4.0 dual-theme static showcase" />
</p>
<p align="center">
  <img src="../../assets/gemini-pet-catalog-106.png" width="100%" alt="Gemini-chan v4.0 full 106-action visual catalog" />
</p>

| Category | Count | Highlights (**✦** = Bundled in Core 18; full list in [`antigravity-gemini-pet/README.md`](../../antigravity-gemini-pet/README.md)) |
| :--- | :---: | :--- |
| **🐾 Core, Clicks &amp; Moves** | 11 | **✦ Idle** · **✦ Look Around** · **✦ Drag** · **✦ 5 Click Reactions** · **✦ Crab / Bouncy / Sprint** |
| **🧰 6-State Work Sync** | 6 | **✦ Thinking** · **✦ Tooling** · **✦ Archiving** · **✦ Waiting** · **✦ Success** · **✦ Error** |
| **💰 Quota &amp; 💬 Whispers** | 9 | 6 quota balance tiers (Overflowing → Zero) · 3 idle whispers |
| **✨ Daily Quirks &amp; Eggs** | 20 | Stretch · Catnap · Coding · Mirror · Outfit Shimmer · Humming · Deep Think Spiral, etc. |
| **🎮 Play &amp; Talents** | 27 | Twin Star Summon · Violin · Rubik Cube · Waltz · Card Magic · Petting Kitty · Swing, etc. |
| **🍜 Food &amp; Snacks** | 12 | **✦ Munch Tokens** · Hotpot · Golden Crab · Tanghulu · Noodles · Ice Cream · Watermelon, etc. |
| **🏮 Festivals &amp; Seasons** | 21 | Fireworks · Lion Dance · Red Envelope · Zongzi / Mooncake / Tangyuan / Dumplings · Snowman · Christmas Tree · Autumn Leaves, etc. |

</details>

### 📊 Token Analytics (`Alt+T`) · 🧠 Context Health (`Alt+H`) · 🧭 Productivity Suite

<p align="center">
  <img src="../../assets/showcase-token-stats.png" width="100%" alt="Token Usage Analytics Alt+T and Context Health Monitor Alt+H" />
  <br />
  <sub>▲ <strong>Left: Token Analytics (<code>Alt+T</code>)</strong> reads exact local Official usage alongside Relay &amp; Proxy turns with trend charts, rankings, and CSV/JSON export. <strong>Right: Context Health (<code>Alt+H</code>)</strong> tracks context headroom and KV Prompt Cache hit rates.</sub>
</p>

<p align="center">
  <img src="../../assets/showcase-ecosystem-tools.png" width="100%" alt="History Search, Network Doctor, Smart Notifier, and Mermaid Lightbox" />
  <br />
  <sub>▲ <code>Alt+F</code> cross-session search &amp; safe Recycle Bin Brain cleanup · 6-point Network Doctor · Focus-aware Smart Notifier · Mermaid zoom lightbox.</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/hero-banner.png" width="100%" alt="Warm Parchment Light Theme" />
      <br />
      <sub><strong>☀️ Warm Parchment Light</strong> (serif typography &amp; 3 reading widths)</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/theme-dark.png" width="100%" alt="Warm Charcoal Dark Theme" />
      <br />
      <sub><strong>🌙 Warm Charcoal Dark</strong> (with Follow System auto-sync)</sub>
    </td>
  </tr>
  <tr>
    <td width="38%" align="center" valign="top">
      <img src="../../assets/suite-control-center.png" width="100%" alt="19-Module Control Center" />
      <br />
      <sub><strong>🎛️ Control Center</strong> (19 live hot-toggles)</sub>
    </td>
    <td width="62%" align="center" valign="top">
      <img src="../../assets/showcase-reverse-proxy.png" width="100%" alt="Opt-in Local Reverse Proxy" />
      <br />
      <sub><strong>🌐 Opt-In Local Proxy (<code>:19824</code> · Default Off)</strong></sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>🎞️ Expand more captures &amp; animated demos (Theme / Hot-Switch / Relay API / Speed / Workflow)</strong></summary>
<br />
<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/demo-skin-i18n.gif" width="100%" alt="Instant theme switching" />
      <br /><sub><strong>☀️ / 🌙 Instant Theme Switching</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/demo-account-switcher.gif" width="100%" alt="Multi-account hot-switching" />
      <br /><sub><strong>🔄 Multi-Account Hot-Switch</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/demo-model-switcher.gif" width="100%" alt="Unified model menu" />
      <br /><sub><strong>🧠 Official / Relay Model Switching</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/account-quota-menu.png" width="100%" alt="Quota capsule" />
      <br /><sub><strong>⚡ Quota Capsule &amp; Best-Quota Switch</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/showcase-token-speed.png" width="100%" alt="Live tok/s pill" />
      <br /><sub><strong>⚡ Live Output Speed (<code>tok/s</code>)</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/showcase-workflow-suite.png" width="100%" alt="Workflow suite panorama" />
      <br /><sub><strong>🧭 Palette / Preview / Diff / Pinboard / Shield</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/api-model-manager.png" width="100%" alt="Relay API presets" />
      <br /><sub><strong>🔌 6 Relay Presets &amp; Shared Keys</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/provider-batch-import.png" width="100%" alt="Batch import and race" />
      <br /><sub><strong>📦 Batch Import &amp; Speed Racing</strong></sub>
    </td>
  </tr>
</table>
</details>

---

<a id="install"></a>

## 🚀 Quick Install

> **Requirements**: Windows 10 / 11 (64-bit) or macOS 12+ (Apple Silicon / Intel) · [Node.js 22+](https://nodejs.org/) · Antigravity Desktop (v2.22 – v2.38+)

### 📦 Dedicated Packages by Platform ([Download from Releases](https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/releases/latest))

| Platform | Dedicated Package | Install Method |
| :--- | :--- | :--- |
| **🪟 Windows 10 / 11** | `antigravity-enhancement-suite-windows-v2.38.0.zip` | Windows-only scripts; unzip and double-click **`双击一键安装.cmd`** |
| **🍎 macOS 12+ (Beta)** | `antigravity-enhancement-suite-macos-v2.38.0.tar.gz` | macOS-only scripts (`0755` preserved); extract and run **`bash ./install.sh`** (or right-click **`双击一键安装.command`**) |

#### 🪟 Windows (PowerShell One-Line Install)

Run in PowerShell to open the **interactive 19-module GUI picker**:

```powershell
# Interactive GUI installer (recommended)
& { $installer = Join-Path $env:TEMP 'agy-suite-install.ps1'; Invoke-WebRequest 'https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.ps1' -OutFile $installer; powershell -NoProfile -ExecutionPolicy Bypass -File $installer }

# Minimal preset only (Theme + Chinese i18n + Alt+K Command Palette)
& { $installer = Join-Path $env:TEMP 'agy-suite-install.ps1'; Invoke-WebRequest 'https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.ps1' -OutFile $installer; powershell -NoProfile -ExecutionPolicy Bypass -File $installer -Preset minimal -NoUi }
```

#### 🍎 macOS (Terminal · Beta)

> Requires Node.js 22+ (e.g. `brew install node@22`). The installer writes **zero files inside `/Applications/Antigravity.app`** (preserving Apple's code signature) and creates a standalone launcher **`~/Applications/Antigravity Enhanced.app`** (pin it to your Dock). Integrates natively with macOS Keychain, `scutil --proxy`, Notification Center, Finder Trash, and optional `LaunchAgent`.

```bash
# Interactive preset / module picker (recommended)
curl -fsSL https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.sh | bash

# Minimal preset only (Theme + Chinese i18n + Option+K Command Palette)
curl -fsSL https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.sh | bash -s -- --preset minimal --no-ui
```

> Quit stock Antigravity (`Cmd+Q`) and launch **`~/Applications/Antigravity Enhanced.app`**. Verified end-to-end on Apple Silicon GitHub Actions (`macos-latest`); feedback on real Macs is welcome!

| Preset | Modules | Scope |
| :--- | :---: | :--- |
| **`minimal`** | **3** | Theme + Chinese UI + Command Palette |
| **`recommended`** *(default)* | **17** | All safe appearance, pet, accounts, relay &amp; diagnostic tools (no proxy or background guardian) |
| **`full`** | **18** | Recommended + Update Auto-Heal Guardian (Task Scheduler / `LaunchAgent`) |

**📦 Optional: One-Line Full 106-Action HD Pet Pack (~356 MB, hot-loads with zero restart)**

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/antigravity-gemini-pet/install-full-pack.ps1 | iex
```

```bash
# macOS (Terminal)
curl -fsSL https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/antigravity-gemini-pet/install-full-pack.sh | bash
```

---

<a id="modules"></a>

## 🧩 19 Modules at a Glance

Every module can be cherry-picked at install time and hot-toggled live inside Control Center:

| Group | ID | Module | Summary |
| :--- | :--- | :--- | :--- |
| **Look &amp; Pet** | `skin` | Claude Dual Theme | Warm Parchment / Charcoal themes, serif typography &amp; 3 widths |
| | `i18n` | Chinese Localization | 3,059 entries + dynamic patterns with upstream dict sync |
| | `geminiPet` | Gemini-chan Pet v4.0 | 106 native 720p alpha WebMs, work sync, festivals &amp; random pool |
| **Accounts** | `accounts` | Account Hot-Switch | Switch Google accounts in place with live quota indicators |
| | `api` | Third-Party Relay API | OpenAI / Anthropic relays, batch import &amp; latency racing |
| **Workbench** | `commandPalette` | Command Palette | Fuzzy search and launch any installed action (`Alt+K`) |
| | `outline` | Outline / Diff / Export | Turn TOC, code diffs, Mermaid lightbox, tool folding &amp; export |
| | `prompts` | Prompt Vault | `{{variable:default}}` fill-in templates &amp; draft recovery (`Alt+P`) |
| | `pinboard` | Context Pinboard | Save snippets across chats and inject into new ones (`Alt+B`) |
| | `sidePreview` | Side-Panel Preview | Inline preview for PDF, Office, logs, ZIP, SQLite &amp; `.ipynb` |
| | `tokenSpeed` | Live Output Speed | Inline `tok/s` pill beside the model selector |
| **Diagnostics** | `tokenStats` | Token Usage Analytics | Exact Official + Relay + Proxy usage, trends &amp; CSV export (`Alt+T`) |
| | `historySearch` | History &amp; Cache Cleaner | Full-text/regex search + Recycle Bin cache cleanup (`Alt+F`) |
| | `contextHealth` | Context Health Monitor | Context headroom, KV cache hit-rate &amp; config bloat alerts (`Alt+H`) |
| | `notifier` | Smart Task Notifier | Background alerts for done/approval/error (audio, Toast, webhook) |
| | `networkDoctor` | Network &amp; Proxy Doctor | 6-point proxy, TLS latency &amp; process check (auto-redacted) |
| | `secretShield` | Pre-Send Secret Shield | Catches API keys &amp; private keys locally before sending |
| **Opt-In** | `reverseProxy` | Local Reverse Proxy | Exposes chosen accounts as local OpenAI/Anthropic/Gemini APIs <sub>⚠️ See note</sub> |
| | `guardian` | Update Auto-Heal | Optional scheduled task restoring hooks after silent updates |

> [!WARNING]
> **Reverse Proxy Risk**: `reverseProxy` is omitted by default and starts switched OFF. Enabling reverse-proxying carries ToS suspension/ban risk; opt in only after assessing the risk yourself.

---

<a id="shortcuts"></a>

## ⌨️ Keyboard Shortcuts

| Shortcut | Action | Shortcut | Action | Shortcut | Action |
| :---: | :--- | :---: | :--- | :---: | :--- |
| **`Alt+K`** | Command Palette | **`Alt+P`** | Prompt Vault | **`Alt+O`** | Outline &amp; Export |
| **`Alt+T`** | Token Analytics | **`Alt+B`** | Context Pinboard | **`Alt+C`** | Fold Tool Blocks |
| **`Alt+F`** | History &amp; Cleaner | **`Alt+H`** | Context Health | **`Alt+Z`** | Zen Focus Mode |

<sub>On macOS, use **`Option (⌥)`** instead of `Alt` (matched via `e.code` so Option special characters never break shortcuts). Press `Escape` to close overlays one layer at a time.</sub>

---

<a id="uninstall"></a>

## 🛠️ Clean Uninstall &amp; Advanced Details

- **Windows**: Double-click **`双击一键卸载.cmd`** or run `powershell -ExecutionPolicy Bypass -File .\uninstall-all.ps1` inside `~/.gemini/antigravity-suite`.
- **macOS**: Run `bash ~/.gemini/antigravity-suite/uninstall.sh` (removes `Antigravity Enhanced.app` &amp; optional `LaunchAgent`).

Removes external launch hooks, background guardian, and suite plugins while restoring original shortcuts (personal data stays safe in `~/.gemini/antigravity-suite`). Restart Antigravity to return to stock.

<details>
<summary><strong>📂 Expand CLI install options, proxy endpoints, layout &amp; privacy notes</strong></summary>

### Local CLI Install Examples
```powershell
git clone https://github.com/Chenxuan-Xie/antigravity-enhancement-suite.git
cd antigravity-enhancement-suite
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Preset recommended -NoUi
# Custom subset (e.g., Claude Theme + Gemini-chan Pet only)
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Modules skin,geminiPet -NoUi
```

### Local Reverse Proxy Endpoints (when manually enabled)
- OpenAI: `http://127.0.0.1:19824/v1/chat/completions`
- Anthropic: `http://127.0.0.1:19824/v1/messages`
- Gemini: `http://127.0.0.1:19824/v1beta/models/{model}:streamGenerateContent`

### Repository Layout
```text
├── install-all.ps1 / uninstall-all.ps1   # Installer & uninstaller
├── suite/                                # Control Center, Palette, Token Stats, History, etc.
├── antigravity-claude-skin/              # Dual themes, i18n dicts & lossless hooks
├── antigravity-gemini-pet/               # Gemini-chan v4.0 (Core 18 + 106-pack script)
├── antigravity-account-switcher/         # Multi-account hot-switch & quota tracking
├── antigravity-model-switcher/           # Third-party relay API & speed racing
└── antigravity-reverse-proxy/            # Opt-in local reverse proxy (default off)
```

### Privacy &amp; Safety
- Loopback-only local servers (`127.0.0.1:19823`, optional `:19824`) enforce same-origin checks with zero silent telemetry.
- Token Analytics &amp; Context Health read local session databases **strictly read-only** (exact Official usage inspired by `cockpit-tools`), never altering official app data.
- Brain Cleaner sends stale cache strictly to the Windows Recycle Bin while protecting active chats and credentials; Network Doctor reports are auto-redacted.

</details>

---

## 🙏 Credits &amp; License

- Simplified Chinese dictionary: [Silas-02/antigravity-desktop-cn](https://github.com/Silas-02/antigravity-desktop-cn)
- Multi-account hardening &amp; proxy reference: [lbjlaq/Antigravity-Manager](https://github.com/lbjlaq/Antigravity-Manager)
- Gemini catgirl inspiration &amp; SFX (MIT): [oliverpan0755/antigravity-pet](https://github.com/oliverpan0755/antigravity-pet) (see [`THIRD_PARTY_LICENSES.md`](../../antigravity-gemini-pet/THIRD_PARTY_LICENSES.md))
- 106-action catalog &amp; festival interaction inspiration (MIT): [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)
- Exact local Antigravity token usage telemetry reference: [jlcodes99/cockpit-tools](https://github.com/jlcodes99/cockpit-tools)
- Released under the [MIT License](../../LICENSE). Stars, issues, and PRs are welcome!

---

## ⭐ Star History

Every Star keeps Antigravity Enhancement Suite moving forward.

<a href="https://www.star-history.com/#Chenxuan-Xie/antigravity-enhancement-suite&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Chenxuan-Xie/antigravity-enhancement-suite&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=Chenxuan-Xie/antigravity-enhancement-suite&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=Chenxuan-Xie/antigravity-enhancement-suite&type=Date" />
  </picture>
</a>
