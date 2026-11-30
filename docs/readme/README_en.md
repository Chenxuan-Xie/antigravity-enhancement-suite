<div align="center">

[简体中文](../../README.md) · **English**

<br />

<img src="../../assets/banner-hero.svg" width="100%" alt="Antigravity Enhancement Suite — Claude Parchment Theme, 2,867+ Localization, Multi-Account Hot-Switch v2, Standalone Reverse Proxy Module & Productivity Suite" />

<br />

<p align="center">
  <img src="https://img.shields.io/badge/Antigravity-v2.22--v2.33%2B-D97757?style=for-the-badge" alt="Antigravity v2.22-v2.33+" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/Translations-2%2C867%2B-2E7D47?style=for-the-badge" alt="2,867+ translations" />
  <img src="https://img.shields.io/badge/app.asar-Zero%20Modification-6F5B4B?style=for-the-badge" alt="Zero app.asar modification" />
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/License-MIT-141413?style=for-the-badge" alt="License MIT" /></a>
</p>

<p align="center">
  <a href="#-feature-panorama"><strong>✨ Highlights</strong></a> &nbsp;·&nbsp;
  <a href="#-visual-gallery"><strong>🎨 Gallery</strong></a> &nbsp;·&nbsp;
  <a href="#-quick-start"><strong>🚀 Quick Start</strong></a> &nbsp;·&nbsp;
  <a href="#5-standalone-module-local-api-reverse-proxy-antigravity-reverse-proxy-default-off"><strong>🌐 Reverse Proxy</strong></a> &nbsp;·&nbsp;
  <a href="#️-architecture"><strong>🏗️ Architecture</strong></a> &nbsp;·&nbsp;
  <a href="#-privacy--security"><strong>🔒 Security</strong></a>
</p>

</div>

---

## ✨ Feature Panorama

**Antigravity Enhancement Suite** is a non-destructive, all-in-one open-source enhancement toolkit for the **Google Antigravity 2.0 desktop app on Windows**. Without modifying a single byte of the official `app.asar`, it provides **14 independent toggles** and **4 typography & layout controls** right inside the left-sidebar **Enhancement Suite Control Center**.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🎨 Claude Parchment Dual Theme</h3>
      <p>Faithfully recreates Claude's <strong>Warm Parchment Light (<code>#FAF9F5</code> / sidebar <code>#F0EEE6</code>)</strong> and <strong>Warm Charcoal Dark (<code>#1F1E1D</code> / sidebar <code>#161514</code>)</strong> palettes across the inset shell and glass surfaces, bundled with offline <code>Source Serif 4</code> typography and 3 live reading widths (<code>51rem</code> / <code>68rem</code> / <code>92%</code>).</p>
    </td>
    <td width="50%" valign="top">
      <h3>🇨🇳 Full Simplified Chinese i18n 2.0</h3>
      <p>Automatically stays synced with <a href="https://github.com/Silas-02/antigravity-desktop-cn">antigravity-desktop-cn</a> (with daily upstream sync workflow), covering Antigravity v2.22–v2.33+ with <strong>2,867+ static entries + dynamic pattern engine</strong> across the main UI, plugin marketplace, account settings, and menus.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>👥 Google Multi-Account Hot-Switch v2</h3>
      <p>Hardened with best practices from <code>Antigravity-Manager</code>: <strong>dual keyring writes (scoped + legacy) + standalone file fallback sync (<code>jetski-standalone-oauth-token</code>) + read-back verification + bounded <code>language_server.exe</code> respawn check + single-flight lock</strong>, alongside Gemini-first quota bars, plan tier badges, and one-click switch to highest quota.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🔌 Third-Party API Relay &amp; Latency Race</h3>
      <p>Bridge <strong>OpenAI</strong> and <strong>Anthropic</strong> relays straight into the native composer with 6 presets, shared provider keys, real-time keyword filtering for batch imports, per-model reasoning effort, and verified token stats—plus a <strong>🏁 Parallel Latency Race</strong> with one-click <strong>⚡ Pick Fastest</strong>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📑 Exclusive Productivity Power Suite</h3>
      <p>Includes <strong>⚡ Inline Output Speed Monitor (<code>tok/s</code>)</strong>, <strong>📂 Universal Side-Panel Preview (PDF / Word / Excel / PPT / UTF-16 / ZIP / SQLite / ipynb)</strong>, <strong>⇄ Turn-to-Turn Code Diff</strong>, <strong>🎨 Zero-Trust HTML/SVG Sandbox</strong>, <strong>📌 Cross-Session Pinboard (<code>Alt+B</code>)</strong>, <strong>🛡️ Secret Leak Shield</strong>, <strong>✦ Prompt Vault (<code>Alt+P</code>)</strong>, <strong>🧘 Zen Focus (<code>Alt+Z</code>)</strong>, and <strong>⌘ Command Palette (<code>Alt+K</code>)</strong>.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🌐 Standalone Module: Local API Reverse Proxy (Default Off)</h3>
      <p>Packaged as an independent module under <code>antigravity-reverse-proxy/</code> (<strong>default OFF</strong> in both installer and Control Center) with its own dedicated management dialog &amp; optional sidebar entry: hand-pick authorized Google accounts into a loopback (<code>127.0.0.1</code>) <strong>OpenAI · Anthropic · Gemini</strong> pool with local key auth &amp; <code>429</code> failover.<br /><sub>⚠️ Reverse-proxying carries feature-suspension or account-ban risk.</sub></p>
    </td>
  </tr>
</table>

---

## 🎨 Visual Gallery

> [!NOTE]
> Every screenshot and 20 fps animation below is rendered from production suite components inside an isolated preview using 100% fictional accounts, emails, quotas, keys, and sample conversations.

### 🏛️ Home Workspace · Warm Parchment & Warm Charcoal

<p align="center">
  <img src="../../assets/hero-banner.png" width="100%" alt="Light parchment home workspace with Enhancement Suite Control Center, Connect Relay API, and relay token usage" />
  <br />
  <sub>▲ <strong>Warm Parchment Light Mode</strong>: Control Center sits cleanly above “Connect Relay API” and real-time relay token stats.</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/demo-skin-i18n.gif" width="100%" alt="Live light and dark theme switching at 20 fps" />
      <br />
      <sub><strong>☀️ / 🌙 Instant Theme Switching (20 fps)</strong><br />Switch Light, Dark, or Follow System live from Control Center without restarting.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/theme-dark.png" width="100%" alt="Warm charcoal dark theme full workspace" />
      <br />
      <sub><strong>🌙 Warm Charcoal Dark Canvas</strong><br />Low-glare charcoal surface paired with soft parchment ink across sidebars and glass bubbles.</sub>
    </td>
  </tr>
</table>

---

### 🎛️ Control Center · Standalone `antigravity-reverse-proxy` Module (Default Off)

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/suite-control-center.png" width="100%" alt="Enhancement Suite Control Center with 5 independent modules and 14 toggles" />
      <br />
      <sub><strong>🎛️ Enhancement Suite Control Center</strong><br />Quick-action shortcut pills, 5 independent module cards (14 switches total), and live font/size/width controls.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/showcase-reverse-proxy.png" width="100%" alt="Standalone antigravity-reverse-proxy management modal with ban-risk notice, per-account pool picker, and one-click OpenAI/Anthropic/Gemini endpoint copy" />
      <br />
      <sub><strong>🌐 Standalone Reverse Proxy Modal (Default Off)</strong><br />Dedicated dialog + optional sidebar entry when enabled · ban-risk notice · per-account checkboxes · 3-protocol endpoints.</sub>
    </td>
  </tr>
</table>

---

### ⚡ Inline Output Speed Monitor · Workflow Power Suite

<p align="center">
  <img src="../../assets/showcase-token-speed.png" width="100%" alt="Inline tok/s output speed pill beside the model selector with compact single-card current-speed popover" />
  <br />
  <sub>▲ <strong>Current-Conversation Output Speed Monitor (<code>tok/s</code>)</strong>: mounts inline directly to the right of the model selector, filtering out tool-wait pauses and opening a streamlined single-card popover with live <code>tok/s</code>, <code>ch/s</code>, token count, and API Usage calibration badge.</sub>
</p>

<p align="center">
  <img src="../../assets/showcase-workflow-suite.png" width="100%" alt="Workflow Power Suite bento showcase: Command Palette Alt+K, Universal Side-Panel File Preview, Turn-to-Turn Code Diff, Cross-Session Pinboard, and Secret Leak Shield" />
  <br />
  <sub>▲ <strong>Productivity Power Suite Panorama</strong>: <code>Alt+K</code> Command Palette · Zero-dependency Side-Panel Preview (PDF / Office / ZIP / SQLite / UTF-16) · <code>⇄</code> Code Evolution Diff · <code>Alt+B</code> Pinboard &amp; Pre-Send Secret Leak Shield.</sub>
</p>

---

### 👥 Multi-Account Hot-Switch v2 · Gemini-First Quota Insights

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/account-quota-menu.png" width="100%" alt="Composer account quota capsule and one-click highest-quota switch menu" />
      <br />
      <sub><strong>⚡ Composer Quota Capsule</strong><br />Tracks the limiting weekly/5h pool for the active model with reset countdowns and one-click highest-quota switching.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/account-settings.png" width="100%" alt="Native Settings Account multi-account cards with AI Ultra tier badges and Gemini/Claude quotas" />
      <br />
      <sub><strong>👥 Native Account Settings Cards</strong><br />Resolves <code>AI Ultra / AI Pro</code> tiers, prioritizes 1P Gemini quotas, and switches seamlessly with verified dual writes.</sub>
    </td>
  </tr>
</table>

<details>
<summary>🎬 Expand Multi-Account Hot-Switch Animation (20 fps)</summary>
<p align="center">
  <img src="../../assets/demo-account-switcher.gif" width="100%" alt="Seamless multi-account switching and quota refresh in native Account Settings" />
</p>
</details>

---

### 🔌 Third-Party API Relays · Batch Import · Reasoning Effort &amp; Usage

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/api-model-manager.png" width="100%" alt="API model manager with 6 provider presets and shared keys" />
      <br />
      <sub><strong>🔌 Shared Provider Profiles &amp; Presets</strong><br />OneAPI/NewAPI, DeepSeek, OpenRouter, SiliconFlow, OpenAI, and Anthropic presets—update a provider key once for all models.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/provider-batch-import.png" width="100%" alt="Real-time model discovery filter and batch import dialog" />
      <br />
      <sub><strong>📦 Live Filtering &amp; Batch Model Import</strong><br />Discover <code>/v1/models</code>, filter in real time, import in bulk, and race all nodes concurrently to pick the fastest endpoint.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/demo-model-switcher.gif" width="100%" alt="Composer model switching and reasoning effort submenu at 20 fps" />
      <br />
      <sub><strong>🧠 Unified Menu &amp; Reasoning Effort (20 fps)</strong><br />Switch official and relay models in one menu with per-model reasoning effort and per-conversation state isolation.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="../../assets/relay-chat-and-usage.png" width="100%" alt="Relay conversation with native tool steps and verified token usage table" />
      <br />
      <sub><strong>📊 Native Relay Chat &amp; Verified Token Usage</strong><br />Streams reasoning and tool calls natively while tracking real provider-reported turn &amp; session token totals.</sub>
    </td>
  </tr>
</table>

<details>
<summary>🖼️ Expand Reasoning Effort Submenu High-Resolution Screenshot</summary>
<p align="center">
  <img src="../../assets/model-reasoning-menu.png" width="100%" alt="Model selector with Claude reasoning effort submenu" />
</p>
</details>

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Entry Point | Highlights |
| :---: | :--- | :--- |
| **`Alt + K`** | **⌘ Command Palette** | Fuzzy search across themes, reading widths, account switches, parallel relay latency benchmark, reverse proxy pool config, pinboard injection &amp; draft recovery |
| **`Alt + P`** | **✦ Prompt Vault** | Curated templates with `{{variable:default}}` live fill-in forms, JSON import/export &amp; Unsent Draft Time Machine |
| **`Alt + B`** | **📌 Context Pinboard** | Pin key formulas, invariants, or milestones from any chat and inject structured `<CONTEXT_PINBOARD>` blocks into new sessions |
| **`Alt + O`** | **📑 Conversation Outline** | Turn &amp; `H1–H3` navigation, estimated context token bar, `★` bookmarks, `🚀 Session Handoff` compiler, clean `.md` &amp; Claude bookish `.html` export |
| **`Alt + Z`** | **🧘 Zen Focus Mode** | Collapse outer sidebars and chrome for distraction-free reading and code review |

---

## 🚀 Quick Start

### Requirements
- **OS**: Windows 10 / 11 (64-bit)
- **Runtime**: [Node.js](https://nodejs.org/) **22 or newer**
- **App**: Google Antigravity Desktop (**v2.22 – v2.33+**)

### Option 1: One-Line PowerShell Installer (Recommended)

```powershell
& { $installer = Join-Path $env:TEMP 'agy-suite-install.ps1'; Invoke-WebRequest 'https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.ps1' -OutFile $installer; powershell -NoProfile -ExecutionPolicy Bypass -File $installer }
```

### Option 2: Download ZIP or Clone Locally

Download the [repository ZIP](https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/archive/refs/heads/main.zip), extract it, and double-click **`双击一键安装.cmd`**. Once installed into the fixed runtime directory (`~/.gemini/antigravity-suite`), the source folder can be safely moved or deleted.

```powershell
git clone https://github.com/Chenxuan-Xie/antigravity-enhancement-suite.git
cd antigravity-enhancement-suite

# Interactive module picker UI
powershell -ExecutionPolicy Bypass -File .\install-all.ps1

# Localization only, official appearance, no background guardian task
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -Modules i18n -NoUi

# Custom runtime or Antigravity install path
powershell -ExecutionPolicy Bypass -File .\install-all.ps1 -RuntimeDir "D:\AppsData\antigravity-suite" -AntigravityDir "D:\YourPath\Antigravity"
```

> [!TIP]
> **Seamless recovery after Antigravity v2.33.0+ self-updates**:
> The installer manages Desktop and Start Menu `Antigravity` shortcuts (backing up originals for clean restore on uninstall), supplying loopback `--remote-debugging-port=0` and running `boot-on-launch.cjs` for 1–2s non-destructive injection with **zero `app.asar` modification**. If an in-app update relaunches the unpatched UI, simply quit Antigravity completely and launch it once via the Desktop or Start Menu shortcut.

---

## 📚 Feature Guides

### 1. Claude Dual Theme &amp; 2,867+ Localization (`antigravity-claude-skin`)
- Switch Light (`#FAF9F5`), Dark (`#1F1E1D`), or Follow System live inside Control Center, together with Serif / Sans reply fonts, font sizes, and Standard (`51rem`) / Wide (`68rem`) / Full (`92%`) reading widths.
- Installer automatically syncs upstream dictionaries from `Silas-02/antigravity-desktop-cn` (falling back gracefully to bundled 2,867+ entries offline), and the optional update guardian automatically retries via UAC elevation on strict Windows Task Scheduler ACLs (`0x80070005`).
- Dynamic Windows system proxy inheritance routes language-server traffic smoothly while keeping loopback pages direct; never mutates global environment variables.

### 2. Multi-Account Hot-Switch v2 (`antigravity-account-switcher`)
Inspired by `Antigravity-Manager`'s production switching pipeline, hot-switch v2 adds:
- **Full Credential Sync**: Writes both `antigravity-<scope>` and legacy `gemini:antigravity` in Windows Credential Manager, updates `app_storage.json`, and mirrors `~/.gemini/jetski-standalone-oauth-token`, `antigravity-cli/antigravity-oauth-token`, and existing `oauth_creds.json` to prevent post-switch re-login prompts.
- **Write-Then-Readback Verification**: Reads back the stored keyring payload immediately after writing to confirm `refresh_token` and `id_token_email` match (auto-retrying once if locked).
- **Bounded Respawn Verification**: Records previous `language_server.exe` PIDs, restarts only the language server (keeping your window and unsaved edits intact), re-asserts credentials to eliminate exit-flush races, and polls up to 12s to confirm a fresh `language_server.exe` PID respawns (`GET /api/switch/status`).
- **Single-Flight Concurrency Lock &amp; Diagnostics**: Prevents overlapping switch races, saves `accounts.json` atomically, and surfaces clear actionable messages on `invalid_grant` or `403` license failures.

### 3. Third-Party API Relays &amp; Parallel Latency Race (`antigravity-model-switcher`)
- Supports OpenAI (`/v1/chat/completions`) and Anthropic (`/v1/messages`) relays with 6 presets, shared provider keys, real-time filtered batch model import, native `/` &amp; `@` compatibility, per-conversation model memory, and verified relay-only token usage tracking.
- Run **🏁 Parallel Relay Latency Race** from Model Manager or `Alt+K` to benchmark every configured node concurrently and switch to the lowest-latency healthy endpoint in one click.

### 4. Universal Side-Panel Preview &amp; Productivity Suite (`suite/`)
- **⚡ Current-Conversation Output Speed Monitor (`suite/token-speed.js`)**: Inline `tok/s` pill right beside the model selector for both v2.33+ official streams and relay SSE (auto-calibrated with `usage.outputTokens`), opening a clean single-card popover with `tok/s`, `ch/s`, and token output.
- **📂 Universal Side-Panel Preview (`suite/side-preview.js` &amp; `suite/file-preview.cjs`)**: Zero-dependency previews for **PDF (`HTTP 206` streaming)**, **`.docx` / `.xlsx` / `.pptx`**, **UTF-16LE / UTF-16BE / GB18030**, **Jupyter `.ipynb`**, **`.zip` / `.whl` / `.vsix` archives**, **SQLite3 schemas**, and large-file head+tail sampling, plus rich preview pills for `.csv` / `.tsv` / `.jsonl` / `.svg` / `.html` and workspace-external `file://#L10-L20` side drawers.
- **⇄ Code Evolution Diff · 🎨 Zero-Trust HTML/SVG Sandbox · 📊 Excel TSV/CSV Export · 📌 Pinboard (`Alt+B`) · 🛡️ Secret Leak Shield**: Inline line-level diffs across turns, opaque `sandbox="allow-scripts"` (`connect-src 'none'`) HTML/SVG live previews, UTF-8 BOM CSV exports, pre-send secret redaction, and dual-theme bookish HTML session reports.

### 5. Standalone Module: Local API Reverse Proxy (`antigravity-reverse-proxy`, Default Off)

> [!WARNING]
> **⚠️ Important Risk Warning**: Reverse-proxying carries risk and **may result in your account's Antigravity features being suspended or your Google account being banned**.
> `antigravity-reverse-proxy` is packaged as a **standalone optional module** that is **disabled by default** in both the installer and Control Center—it opens no port and mounts no sidebar entry until you explicitly enable it.

1. **Independent Module &amp; Dedicated Panel**: Lives under [`antigravity-reverse-proxy/`](../../antigravity-reverse-proxy/README.md) with isolated config in `antigravity-reverse-proxy/data/reverse-proxy.json`. Open via Control Center's **⚙️ Pool &amp; Config** button (or `Alt+K`), and when enabled, a dedicated **🌐 Local API Proxy** sidebar entry appears automatically.
2. **Per-Account Pool Selection &amp; Loopback Key Auth**: Hand-pick authorized Google accounts with individual checkboxes, bound strictly to `127.0.0.1` (default port `19824`) and protected by a rotatable local key (`sk-agy-local-...`).
3. **Multi-Protocol Endpoints &amp; 429 Failover**:
   - **OpenAI**: `http://127.0.0.1:19824/v1/chat/completions` &amp; `/v1/models` (streaming SSE, `reasoning_content`, `tool_calls`)
   - **Anthropic**: `http://127.0.0.1:19824/v1/messages` (streaming `thinking_delta`, `text_delta`, `tool_use`)
   - **Gemini**: `http://127.0.0.1:19824/v1beta/models/{model}:streamGenerateContent`
   - Supports **Round-Robin**, **Highest Quota**, and **Session Sticky** routing with automatic cooldown &amp; cross-account failover on `429` / `503`.

```bash
# Example local call (works only after enabling Reverse Proxy & selecting pool accounts)
curl http://127.0.0.1:19824/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-agy-local-your-local-key" \
  -d '{"model":"gemini-2.5-pro","messages":[{"role":"user","content":"Hello"}]}'
```

---

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Desktop["Windows Desktop · Zero app.asar Modification"]
      Launch["launch.cjs Shortcut Wrapper<br/>Dynamic Proxy + Loopback CDP"] --> Boot["boot-on-launch.cjs<br/>1–2s Non-Destructive Inject"]
      Boot --> UI["Modular Renderer Runtime"]
      UI --> Skin["🎨 Claude Theme<br/>& 2,867+ i18n"]
      UI --> Tools["📑 Productivity Suite<br/>Speed / Preview / Diff / Pinboard"]
      UI --> AccUI["👥 Account Cards & Capsule"]
      UI --> RelayUI["🔌 Relay Menu & Race"]
      UI --> ProxyUI["🌐 Standalone Reverse Proxy UI<br/>⚠️ Default Off"]
      Control["🎛️ Control Center<br/>5 Independent Modules · 14 Toggles"] -. "Live Hot-Toggle" .-> UI
    end

    subgraph LocalDaemon["Loopback Local Services (127.0.0.1)"]
      Daemon["daemon.mjs (:19823)<br/>Settings / Accounts / Relay / Preview"]
      HotSwitch["hot-switch-worker.mjs<br/>Dual-Write + Readback + LS Respawn"]
      Proxy["antigravity-reverse-proxy (:19824)<br/>⚠️ Standalone Module · Default Off"]
    end

    AccUI <--> Daemon
    RelayUI <--> Daemon
    Tools <--> Daemon
    ProxyUI <--> Daemon
    Daemon --> HotSwitch
    Control -. "Starts Only When Enabled" .-> Proxy
```

---

## 🔒 Privacy &amp; Security

- **Local-First &amp; Zero Telemetry**: All credentials, provider profiles, prompts, and pinboard notes remain strictly on your device under `~/.gemini/antigravity-suite/`.
- **Origin Protection &amp; Secret Redaction**: Local APIs reject untrusted web origins, `.gitignore` excludes all `data/` &amp; personal JSON files, and the side-panel preview blocks `.env*`, SSH/PEM keys, and credential files.
- **Clean Uninstall**: Double-click **`双击一键卸载.cmd`** or run `powershell -ExecutionPolicy Bypass -File .\uninstall-all.ps1` to remove bootstrap hooks, optional tasks, and restore original shortcuts while preserving your local data.

---

## 🙏 Credits &amp; License

- Simplified Chinese dictionary builds on [Silas-02/antigravity-desktop-cn](https://github.com/Silas-02/antigravity-desktop-cn).
- Multi-account hot-switch hardening and opt-in local reverse proxy architecture are inspired by [lbjlaq/Antigravity-Manager](https://github.com/lbjlaq/Antigravity-Manager).
- Released under the [MIT License](../../LICENSE). Stars, issues, and PRs are always welcome!
