'use strict';

/**
 * Antigravity Enhancement Suite — 统一模块化元数据注册表（Single Source of Truth）
 *
 * 供安装器（install-all.ps1 / suite/install.cjs）、设置存储（suite/settings.cjs）、
 * 后端守护进程（suite/daemon.mjs / suite/api.mjs）、前端构建器（build-i18n.js）
 * 与控制中心（suite/control-center.js）共享，实现真正的“零捆绑、按需安装、0 残留卸载”。
 */

const CATEGORIES = Object.freeze([
  Object.freeze({
    id: 'appearance',
    zhName: '外观与陪伴',
    enName: 'Appearance & Companion',
  }),
  Object.freeze({
    id: 'accounts_models',
    zhName: '账号与模型',
    enName: 'Accounts & Models',
  }),
  Object.freeze({
    id: 'productivity_diagnostics',
    zhName: '效率与诊断',
    enName: 'Productivity & Diagnostics',
  }),
  Object.freeze({
    id: 'maintenance',
    zhName: '系统维护',
    enName: 'System Maintenance',
  }),
]);

const CORE_BASE = Object.freeze({
  suiteFiles: Object.freeze([
    'suite/modules.cjs',
    'suite/settings.cjs',
    'suite/api.mjs',
    'suite/control-center.js',
    'suite/install.cjs',
    'suite/update-runtime.cjs',
    'suite/launch.cjs',
  ]),
  bootstrapFiles: Object.freeze([
    'antigravity-claude-skin/tools/native-bootstrap.cjs',
    'antigravity-claude-skin/tools/install-core.js',
    'antigravity-claude-skin/tools/restore-core.js',
    'antigravity-claude-skin/tools/agy-paths.cjs',
    'antigravity-claude-skin/tools/cdp-discovery.cjs',
    'antigravity-claude-skin/tools/native-proxy.cjs',
    'antigravity-claude-skin/tools/renderer-startup.cjs',
    'antigravity-claude-skin/tools/runtime-transforms.cjs',
    'antigravity-claude-skin/tools/boot-on-launch.cjs',
    'antigravity-claude-skin/tools/build-i18n.js',
    'antigravity-claude-skin/tools/build-theme.js',
  ]),
});

const RAW_MODULES = [
  // ── 一、外观与陪伴 ──────────────────────────────────────────
  {
    id: 'skin',
    category: 'appearance',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: 'Claude 书卷双色皮肤',
    enName: 'Claude Warm Theme',
    zhDesc: '羊皮纸暖白与暖炭黑双色主题、离线衬线混排与三档阅读宽度',
    enDesc: 'Warm parchment light & charcoal dark themes, offline serif typography and reading widths',
    requiresDaemon: false,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [
      'antigravity-claude-skin/src',
      'antigravity-claude-skin/fonts',
      'antigravity-claude-skin/claude-theme.css',
    ],
    suiteFiles: [],
    plugins: [],
    rendererFiles: ['antigravity-claude-skin/src/theme-switcher.js'],
    backendRoutes: [],
    cleanupGlobal: '__agyThemeSwitcherCleanup',
    shortcut: null,
  },
  {
    id: 'i18n',
    category: 'appearance',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '简体中文全量汉化',
    enName: 'Chinese Localization',
    zhDesc: '覆盖主界面、插件市场、设置页与原生菜单的 2,890+ 全量汉化引擎',
    enDesc: '2,890+ Chinese localization entries for menus, marketplace and settings',
    requiresDaemon: false,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [
      'antigravity-claude-skin/i18n/dicts',
      'antigravity-claude-skin/i18n/engine-template.js',
      'antigravity-claude-skin/tools/fetch-i18n.js',
    ],
    suiteFiles: [],
    plugins: [],
    rendererFiles: ['antigravity-claude-skin/i18n/engine-template.js'],
    backendRoutes: [],
    cleanupGlobal: '__agyCnRestore',
    shortcut: null,
  },
  {
    id: 'geminiPet',
    category: 'appearance',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: 'Gemini 娘桌面宠物',
    enName: 'Gemini Companion Pet',
    zhDesc: '精致紧凑 Q 版粉金异瞳猫娘（106 款 720p 24fps 透明动画 + 反重力星辰滑行 + 节日装扮 + 全量随机动作池）',
    enDesc: 'Compact anime chibi Gemini catgirl companion (106 native 720p 24fps alpha WebMs, starlight glide, festivals & full random action pool)',
    requiresDaemon: false,
    dependencies: [],
    runtimeDirs: ['antigravity-gemini-pet'],
    runtimeAssets: [
      'antigravity-gemini-pet/core/pet-widget.js',
      'antigravity-gemini-pet/core/desktop-window.cjs',
      'antigravity-gemini-pet/core/desktop-preload.cjs',
      'antigravity-gemini-pet/core/desktop-pet.html',
      'antigravity-gemini-pet/core/macos-desktop-pet.js',
      'antigravity-gemini-pet/core/windows-desktop-pet.ps1',
      'antigravity-gemini-pet/core/webm-alpha-extract.cjs',
      'antigravity-gemini-pet/assets',
    ],
    suiteFiles: [],
    plugins: [],
    rendererFiles: ['antigravity-gemini-pet/core/pet-widget.js'],
    backendRoutes: ['/api/suite/pet-assets', '/api/suite/pet-prefs', '/api/suite/pet-state', '/api/suite/pet-desktop-html'],
    cleanupGlobal: '__agyGeminiPetCleanup',
    shortcut: null,
  },

  // ── 二、账号与模型 ──────────────────────────────────────────
  {
    id: 'accounts',
    category: 'accounts_models',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: 'Google 多账号无缝热切',
    enName: 'Multi-Account Switcher',
    zhDesc: '凭据双写校验、保留当前对话热切个人账号、Gemini 优先配额胶囊与最优余量推荐',
    enDesc: 'Verified credential sync, in-place account switching and Gemini-priority quota badges',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: ['antigravity-account-switcher'],
    runtimeAssets: [],
    suiteFiles: [],
    plugins: [
      {
        id: 'account-switcher',
        moduleDir: 'antigravity-account-switcher',
        sourceDir: 'antigravity-account-switcher/plugin',
        mcp: false,
      },
    ],
    rendererFiles: [
      'antigravity-account-switcher/core/settings-injector.js',
      'antigravity-account-switcher/core/quota-badge.js',
    ],
    backendRoutes: ['/api/accounts', '/api/switch', '/api/oauth'],
    cleanupGlobal: '__agyAccountSwitcherCleanup',
    shortcut: null,
  },
  {
    id: 'api',
    category: 'accounts_models',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '第三方 API 中转与测速赛马',
    enName: 'Custom Relay API Switcher',
    zhDesc: '直连 OpenAI/Anthropic 中转站、六大预设共享密钥、批量导入、思考强度与并发测速赛马',
    enDesc: 'Connect OpenAI/Anthropic relay providers, batch import models, reasoning controls and speed racing',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: ['antigravity-model-switcher'],
    runtimeAssets: ['antigravity-model-switcher/core/provider-presets.json'],
    suiteFiles: [],
    plugins: [
      {
        id: 'api-model-switcher',
        moduleDir: 'antigravity-model-switcher',
        sourceDir: 'antigravity-model-switcher/plugin',
        mcp: true,
      },
    ],
    rendererFiles: ['antigravity-model-switcher/core/chat-injector.js'],
    backendRoutes: ['/api/models'],
    cleanupGlobal: '__AGY_MODEL_SWITCHER_CLEANUP',
    shortcut: null,
  },
  {
    id: 'reverseProxy',
    category: 'accounts_models',
    defaultEnabled: false,
    requiresExplicitConfirm: true,
    riskNotice: Object.freeze({
      zh: '⚠️ 高风险提示：开启本地 API 反代存在导致账号 Antigravity 功能被封禁或 Google 账号封号的风险（触及服务条款红线），默认关闭，请充分评估并自愿承担风险后再手动启用。',
      en: '⚠️ High-Risk Notice: Enabling local API reverse-proxying carries Antigravity suspension or account ban risks under Google ToS. Disabled by default; enable only after evaluating the risk.',
    }),
    zhName: '本地 API 反代网关（默认关闭）',
    enName: 'Local API Reverse Proxy (Default Off)',
    zhDesc: '独立回环网关（127.0.0.1:19824），自选已授权账号入池提供 OpenAI/Anthropic/Gemini 接口',
    enDesc: 'Standalone loopback gateway (127.0.0.1:19824) exposing OpenAI/Anthropic/Gemini protocols from selected accounts',
    requiresDaemon: true,
    dependencies: ['accounts'],
    runtimeDirs: ['antigravity-reverse-proxy'],
    runtimeAssets: [],
    suiteFiles: ['suite/reverse-proxy.mjs'],
    plugins: [],
    rendererFiles: ['antigravity-reverse-proxy/core/proxy-panel.js'],
    backendRoutes: ['/api/suite/reverse-proxy'],
    cleanupGlobal: '__agyReverseProxyCleanup',
    shortcut: null,
  },

  // ── 三、效率与诊断 ──────────────────────────────────────────
  {
    id: 'outline',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '对话目录、代码 Diff 与导出',
    enName: 'Conversation Outline, Diff & Export',
    zhDesc: '轮次与标题导航、重点星标、同会话代码演进 Diff、HTML 零信任沙盒、接力包与书卷导出',
    enDesc: 'Turn & heading outline, bookmarks, code evolution diffs, sandboxed HTML preview and Markdown/HTML export',
    requiresDaemon: false,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/conversation-tools.js'],
    plugins: [],
    rendererFiles: ['suite/conversation-tools.js'],
    backendRoutes: [],
    cleanupGlobal: '__agyConvToolsCleanup',
    shortcut: 'Alt+O',
  },
  {
    id: 'prompts',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '参数化提示词库与草稿时光机',
    enName: 'Prompt Vault & Draft History',
    zhDesc: '支持 {{变量:默认值}} 实时填空表单、模板导入导出与未发草稿自动快照恢复',
    enDesc: 'Parameterized {{variable:default}} prompt templates, import/export and unsent draft snapshots',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/prompts.cjs', 'suite/prompt-vault.js'],
    plugins: [],
    rendererFiles: ['suite/prompt-vault.js'],
    backendRoutes: ['/api/suite/prompts'],
    cleanupGlobal: '__agyPromptVaultCleanup',
    shortcut: 'Alt+P',
  },
  {
    id: 'pinboard',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '跨会话上下文暂存匣',
    enName: 'Cross-Session Context Pinboard',
    zhDesc: '划词或按轮次归集关键结论与架构约束，任意新会话一键注入 <CONTEXT_PINBOARD>',
    enDesc: 'Collect key snippets across sessions and inject <CONTEXT_PINBOARD> into any new chat',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/pinboard.cjs', 'suite/pinboard.js'],
    plugins: [],
    rendererFiles: ['suite/pinboard.js'],
    backendRoutes: ['/api/suite/pinboard'],
    cleanupGlobal: '__agyPinboardCleanup',
    shortcut: 'Alt+B',
  },
  {
    id: 'secretShield',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '发送前密钥防泄露护盾',
    enName: 'Pre-Send Secret Shield',
    zhDesc: '毫秒级本地扫描疑似真实 API Key、Token 与 PEM 私钥，发送前拦截并提供一键脱敏',
    enDesc: 'Local millisecond scanner intercepting API keys, tokens and PEM private keys before send',
    requiresDaemon: false,
    dependencies: [],
    hostedIn: 'prompts',
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/prompt-vault.js'],
    plugins: [],
    rendererFiles: ['suite/prompt-vault.js'],
    backendRoutes: [],
    cleanupGlobal: '__agyPromptVaultCleanup',
    shortcut: null,
  },
  {
    id: 'sidePreview',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '侧边栏万能文件增强预览',
    enName: 'Universal Side-Panel Preview',
    zhDesc: '原地预览 PDF、Word/Excel/PPT、UTF-16/GB18030 日志、ZIP/SQLite/ipynb，内置敏感文件拦截',
    enDesc: 'Preview PDF, Office docs, UTF-16 logs, ZIP, SQLite and ipynb inline with sensitive-file blocking',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/file-preview.cjs', 'suite/side-preview.js'],
    plugins: [],
    rendererFiles: ['suite/side-preview.js'],
    backendRoutes: ['/api/suite/file-preview'],
    cleanupGlobal: '__agySidePreviewCleanup',
    shortcut: null,
  },
  {
    id: 'tokenSpeed',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '实时输出速度监测 (tok/s)',
    enName: 'Live Token Speed (tok/s)',
    zhDesc: '紧邻模型选择器实时展示当前对话输出 tok/s、字符速率与生成量，自动剥离工具等待耗时',
    enDesc: 'Live tok/s pill beside the model selector excluding tool wait pauses across official and relay streams',
    requiresDaemon: false,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/token-speed.js'],
    plugins: [],
    rendererFiles: ['suite/token-speed.js'],
    backendRoutes: [],
    cleanupGlobal: '__agyTokenSpeedCleanup',
    shortcut: null,
  },
  {
    id: 'tokenStats',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '总体 Token 与用量统计中心',
    enName: 'Token Usage Analytics Hub',
    zhDesc: '本地只读解析 Antigravity 会话库（SQLite/Protobuf + transcript）精确 Usage，聚合官方对话、中转与反代全量 Token 趋势、模型排行与 CSV 导出',
    enDesc: 'Read-only Antigravity SQLite/Protobuf & transcript exact usage scanner unified with relay and proxy analytics, trend charts, model rankings & CSV export',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/antigravity-telemetry.cjs', 'suite/token-stats.cjs', 'suite/token-stats.js'],
    plugins: [],
    rendererFiles: ['suite/token-stats.js'],
    backendRoutes: ['/api/suite/token-stats'],
    cleanupGlobal: '__agyTokenStatsCleanup',
    shortcut: 'Alt+T',
  },
  {
    id: 'historySearch',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '全局历史全文检索与 Brain 清理',
    enName: 'Global History Search & Brain Cleaner',
    zhDesc: 'Alt+F 跨会话毫秒全文/正则检索全部历史对话与 Artifact，可视化清理数 GB 旧缓存（安全进回收站）',
    enDesc: 'Press Alt+F for instant full-text/regex search across all local transcripts & artifacts plus safe Recycle Bin cache cleanup',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/history-brain.cjs', 'suite/history-search.js'],
    plugins: [],
    rendererFiles: ['suite/history-search.js'],
    backendRoutes: ['/api/suite/history'],
    cleanupGlobal: '__agyHistorySearchCleanup',
    shortcut: 'Alt+F',
  },
  {
    id: 'contextHealth',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '上下文健康与 KV Cache 透视镜',
    enName: 'Context Health & KV Cache Monitor',
    zhDesc: '实时监测上下文水位与 Gemini Prompt Cache 命中率骤降，诊断超体积 Rules/Skills/MCP 与忽略配置',
    enDesc: 'Track live context headroom, detect KV prompt-cache drops and audit bloated Rules/Skills/MCP configs',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/context-health.cjs', 'suite/context-health.js'],
    plugins: [],
    rendererFiles: ['suite/context-health.js'],
    backendRoutes: ['/api/suite/context-health'],
    cleanupGlobal: '__agyContextHealthCleanup',
    shortcut: 'Alt+H',
  },
  {
    id: 'notifier',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '智能任务通知中心',
    enName: 'Smart Task Notifier',
    zhDesc: '精准区分任务完成、等待审批、报错与配额恢复，支持失焦防打扰音效、Windows Toast 与可选 Webhook',
    enDesc: 'Distinct alerts for completion, approval waits, errors and quota recovery via Web Audio, Windows Toast and optional webhooks',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/notifier.cjs', 'suite/notifier.js'],
    plugins: [],
    rendererFiles: ['suite/notifier.js'],
    backendRoutes: ['/api/suite/notify'],
    cleanupGlobal: '__agyNotifierCleanup',
    shortcut: null,
  },
  {
    id: 'networkDoctor',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '6 维网络/代理与进程自检医生',
    enName: '6-Point Network & Process Doctor',
    zhDesc: '一键检测系统代理、直连/代理 TLS 握手延迟、本机守护与 language_server 内存占用并生成脱敏诊断',
    enDesc: 'One-click diagnostics for system proxy, direct vs proxy TLS latency, local daemon and language_server health',
    requiresDaemon: true,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/network-doctor.cjs', 'suite/network-doctor.js'],
    plugins: [],
    rendererFiles: ['suite/network-doctor.js'],
    backendRoutes: ['/api/suite/network-doctor'],
    cleanupGlobal: '__agyNetworkDoctorCleanup',
    shortcut: null,
  },
  {
    id: 'commandPalette',
    category: 'productivity_diagnostics',
    defaultEnabled: true,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '全能快捷命令面板',
    enName: 'Command Palette',
    zhDesc: 'Alt+K 模糊检索一键换肤、切号、测速赛马、历史检索、网络体检与开关已安装功能',
    enDesc: 'Press Alt+K to fuzzy-search theme switches, account switches, speed races, history search and diagnostics',
    requiresDaemon: false,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [],
    suiteFiles: ['suite/command-palette.js'],
    plugins: [],
    rendererFiles: ['suite/command-palette.js'],
    backendRoutes: [],
    cleanupGlobal: '__agyCommandPaletteCleanup',
    shortcut: 'Alt+K',
  },

  // ── 四、系统维护 ──────────────────────────────────────────
  {
    id: 'guardian',
    category: 'maintenance',
    defaultEnabled: false,
    requiresExplicitConfirm: false,
    riskNotice: null,
    zhName: '官方更新后台自愈守护（计划任务）',
    enName: 'Auto-Heal Update Guardian (Scheduled Task)',
    zhDesc: '可选注册 Windows 计划任务，在官方客户端静默升级覆盖引导后自动恢复增强套件（默认关闭）',
    enDesc: 'Optional Windows Scheduled Task that restores the lossless bootstrap after Antigravity auto-updates (default off)',
    requiresDaemon: false,
    dependencies: [],
    runtimeDirs: [],
    runtimeAssets: [
      'antigravity-claude-skin/tools/auto-heal-daemon.js',
      'antigravity-claude-skin/tools/guardian-runtime.cjs',
      'antigravity-claude-skin/tools/register-guardian.ps1',
      'antigravity-claude-skin/tools/start-auto-heal.vbs',
    ],
    suiteFiles: [],
    plugins: [],
    rendererFiles: [],
    backendRoutes: [],
    cleanupGlobal: null,
    shortcut: null,
  },
];

function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  Object.freeze(value);
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return value;
}

const MODULES = deepFreeze(RAW_MODULES);

const MODULE_MAP = Object.create(null);
for (const mod of MODULES) {
  MODULE_MAP[mod.id] = mod;
}

const MODULE_IDS = Object.freeze(MODULES.map((m) => m.id));
const LEGACY_MAIN_MODULES = Object.freeze(['skin', 'i18n', 'accounts', 'api', 'reverseProxy']);
const LEGACY_DEFAULT_MODULES = Object.freeze(['skin', 'i18n', 'accounts', 'api']);

const RECOMMENDED_MODULES = Object.freeze(
  MODULES.filter((m) => m.id !== 'reverseProxy' && m.id !== 'guardian').map((m) => m.id)
);

const FULL_SAFE_MODULES = Object.freeze(
  MODULES.filter((m) => m.id !== 'reverseProxy').map((m) => m.id)
);

const PRESETS = deepFreeze({
  minimal: {
    id: 'minimal',
    zhName: '轻量精简',
    enName: 'Minimal',
    zhDesc: '仅保留 Claude 书卷皮肤、简体中文汉化与 Alt+K 命令面板；0 插件、0 反代（仅保留轻量本地设置服务）',
    enDesc: 'Claude theme, Chinese localization and Alt+K command palette only; zero plugins or reverse proxy (keeps only the lightweight local settings service)',
    modules: ['skin', 'i18n', 'commandPalette'],
    optionalRiskModules: [],
  },
  recommended: {
    id: 'recommended',
    zhName: '全能推荐',
    enName: 'Recommended',
    zhDesc: '包含 Gemini 娘桌宠、全量 Token 统计、历史全文检索、智能通知、网络医生与全部常用安全效率模块（不含高风险反代与后台计划任务）',
    enDesc: 'Full safe productivity suite including Gemini pet, token analytics, history search, notifier and network doctor (excludes reverse proxy & scheduled task)',
    modules: [...RECOMMENDED_MODULES],
    optionalRiskModules: [],
  },
  full: {
    id: 'full',
    zhName: '极客全开',
    enName: 'Full (Geek)',
    zhDesc: '除高风险本地反代（仍需用户显式二次确认单独勾选）外全部开启，包含更新自愈守护计划任务',
    enDesc: 'Enables all safe modules including update auto-heal guardian; high-risk reverse proxy still requires explicit opt-in confirmation',
    modules: [...FULL_SAFE_MODULES],
    optionalRiskModules: ['reverseProxy'],
  },
});

const PRESET_ALIASES = Object.freeze(Object.assign(Object.create(null), {
  minimal: 'minimal',
  lite: 'minimal',
  recommended: 'recommended',
  default: 'recommended',
  standard: 'recommended',
  full: 'full',
  geek: 'full',
  all: 'full',
}));

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getModuleById(id) {
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(MODULE_MAP, id)) {
    return null;
  }
  return clone(MODULE_MAP[id]);
}

function getModuleCatalog() {
  return {
    categories: clone(CATEGORIES),
    modules: clone(MODULES),
    presets: clone(PRESETS),
    coreBase: clone(CORE_BASE),
  };
}

function getDefaultSettings() {
  const out = {};
  for (const mod of MODULES) {
    out[mod.id] = Boolean(mod.defaultEnabled);
  }
  return out;
}

function validateModules(list) {
  let rawList;
  if (typeof list === 'string') {
    const trimmed = list.trim();
    if (!trimmed || trimmed.toLowerCase() === 'none') return [];
    rawList = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  } else if (Array.isArray(list)) {
    rawList = list;
  } else {
    throw new Error('模块清单必须为数组或逗号分隔字符串');
  }

  const seen = new Set();
  for (const entry of rawList) {
    if (typeof entry !== 'string') {
      throw new Error('模块 ID 必须为字符串');
    }
    const id = entry.trim();
    if (!id) continue;
    if (!Object.prototype.hasOwnProperty.call(MODULE_MAP, id)) {
      throw new Error(`未知的功能模块: ${id}`);
    }
    seen.add(id);
  }

  return MODULE_IDS.filter((id) => seen.has(id));
}

function expandPreset(name, options = {}) {
  const key = typeof name === 'string' ? name.trim().toLowerCase() : '';
  const canonical = PRESET_ALIASES[key];
  if (!canonical || !Object.prototype.hasOwnProperty.call(PRESETS, canonical)) {
    throw new Error(`未知的安装预设: ${String(name || '')}（支持 minimal / recommended / full）`);
  }
  const preset = PRESETS[canonical];
  const ids = [...preset.modules];
  if (options.includeRiskModules === true && Array.isArray(preset.optionalRiskModules)) {
    for (const riskId of preset.optionalRiskModules) {
      if (!ids.includes(riskId)) ids.push(riskId);
    }
  }
  return validateModules(ids);
}

function collectDerivedArtifacts(selectedIds, options = {}) {
  const runtimeDirs = [];
  const runtimeAssets = [];
  const suiteFiles = [];
  const plugins = [];
  const rendererFiles = [];
  const backendRoutes = [];
  const riskModules = [];
  const cleanupGlobals = {};
  let requiresDaemon = false;

  const pushUnique = (arr, val) => {
    if (val && !arr.includes(val)) arr.push(val);
  };

  for (const id of selectedIds) {
    const mod = MODULE_MAP[id];
    if (!mod) continue;
    if (mod.requiresDaemon) requiresDaemon = true;
    if (mod.riskNotice) riskModules.push(id);
    if (mod.cleanupGlobal) cleanupGlobals[id] = mod.cleanupGlobal;
    for (const d of mod.runtimeDirs) pushUnique(runtimeDirs, d);
    for (const a of mod.runtimeAssets) pushUnique(runtimeAssets, a);
    for (const f of mod.suiteFiles) pushUnique(suiteFiles, f);
    for (const r of mod.rendererFiles) pushUnique(rendererFiles, r);
    for (const rt of mod.backendRoutes) pushUnique(backendRoutes, rt);
    for (const p of mod.plugins) {
      if (!plugins.some((existing) => existing.id === p.id)) {
        plugins.push(clone(p));
      }
    }
  }

  const selectedSet = new Set(selectedIds);
  const keepRiskOff = options.keepRiskOff === true;
  const settingsPatch = {};
  for (const mod of MODULES) {
    if (!selectedSet.has(mod.id)) {
      settingsPatch[mod.id] = false;
    } else if (keepRiskOff && mod.requiresExplicitConfirm) {
      settingsPatch[mod.id] = false;
    } else {
      settingsPatch[mod.id] = true;
    }
  }

  return {
    requiresDaemon,
    runtimeDirs,
    runtimeAssets,
    suiteFiles,
    plugins,
    rendererFiles,
    backendRoutes,
    riskModules,
    cleanupGlobals,
    settingsPatch,
  };
}

function resolveModuleSelection(raw, options = {}) {
  let presetUsed = null;
  let initialIds = [];

  if (raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim())) {
    if (options.legacyDefault === true) {
      initialIds = [...LEGACY_DEFAULT_MODULES];
    } else {
      const defPreset = options.defaultPreset || 'recommended';
      presetUsed = PRESET_ALIASES[String(defPreset).toLowerCase()] || 'recommended';
      initialIds = expandPreset(presetUsed, { includeRiskModules: Boolean(options.includeRiskModules) });
    }
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (lower === 'none') {
      initialIds = [];
    } else if (lower.startsWith('preset:')) {
      const presetName = trimmed.slice('preset:'.length).trim();
      presetUsed = PRESET_ALIASES[presetName.toLowerCase()] || presetName;
      initialIds = expandPreset(presetName, { includeRiskModules: Boolean(options.includeRiskModules) });
    } else if (!trimmed.includes(',') && Object.prototype.hasOwnProperty.call(PRESET_ALIASES, lower) && !Object.prototype.hasOwnProperty.call(MODULE_MAP, trimmed)) {
      presetUsed = PRESET_ALIASES[lower];
      initialIds = expandPreset(presetUsed, { includeRiskModules: Boolean(options.includeRiskModules) });
    } else {
      initialIds = validateModules(trimmed);
    }
  } else if (Array.isArray(raw)) {
    initialIds = validateModules(raw);
  } else if (typeof raw === 'object') {
    const base = new Set();
    if (raw.preset) {
      presetUsed = PRESET_ALIASES[String(raw.preset).trim().toLowerCase()] || String(raw.preset);
      for (const id of expandPreset(raw.preset, { includeRiskModules: Boolean(raw.includeRiskModules || options.includeRiskModules) })) {
        base.add(id);
      }
    }
    if (raw.modules !== undefined) {
      for (const id of validateModules(raw.modules)) base.add(id);
    }
    if (raw.add !== undefined) {
      for (const id of validateModules(raw.add)) base.add(id);
    }
    if (raw.remove !== undefined) {
      for (const id of validateModules(raw.remove)) base.delete(id);
    }
    initialIds = MODULE_IDS.filter((id) => base.has(id));
  } else {
    throw new Error('无效的模块选择参数');
  }

  const resolvedSet = new Set(initialIds);
  const autoAddedDependencies = [];
  if (options.resolveDependencies !== false) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const id of [...resolvedSet]) {
        const mod = MODULE_MAP[id];
        if (!mod || !Array.isArray(mod.dependencies)) continue;
        for (const dep of mod.dependencies) {
          if (!resolvedSet.has(dep)) {
            resolvedSet.add(dep);
            autoAddedDependencies.push(dep);
            changed = true;
          }
        }
      }
    }
  }

  const modules = MODULE_IDS.filter((id) => resolvedSet.has(id));
  const derived = collectDerivedArtifacts(modules, options);

  return {
    preset: presetUsed,
    modules,
    installedModules: [...modules],
    autoAddedDependencies,
    ...derived,
  };
}

module.exports = {
  CATEGORIES,
  CORE_BASE,
  MODULES,
  MODULE_IDS,
  LEGACY_MAIN_MODULES,
  LEGACY_DEFAULT_MODULES,
  PRESETS,
  getModuleCatalog,
  getModuleById,
  getDefaultSettings,
  validateModules,
  expandPreset,
  resolveModuleSelection,
};
