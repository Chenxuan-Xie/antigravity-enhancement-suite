(() => {
  const API = 'http://127.0.0.1:19823';
  window.__agySuiteCleanup?.();

  let disposed = false;
  let settings = null;
  let saving = false;
  let queued = {};
  let pending = {};
  let saveTask = null;
  let statusMessage = '';
  let statusError = false;
  let statusNetworkError = false;
  let localAppearancePending = {};
  let poll = null;
  let scheduled = false;
  let returnFocus = null;
  const active = {};
  const LOCAL_APPEARANCE_KEYS = new Set(['themeMode', 'replyFont', 'replySize', 'readingWidth']);

  const labels = {
    // 核心与陪伴
    skin: ['Claude 书卷皮肤', 'Claude warm theme'],
    i18n: ['中文全量汉化', 'Chinese localization'],
    accounts: ['多账号无缝热切', 'Account switcher'],
    api: ['API 中转切换', 'API model switcher'],
    geminiPet: ['🐾 Gemini 娘桌面宠物', '🐾 Gemini companion pet'],
    reverseProxy: ['本地 API 反代网关（默认关闭）', 'Local API Reverse Proxy (Default Off)'],
    // 全能工作台与诊断
    outline: ['对话目录与导出', 'Conversation outline & export'],
    showOutlinePill: ['显示对话目录悬浮球', 'Show floating outline pill'],
    prompts: ['提示词灵感库', 'Prompt vault & variables'],
    pinboard: ['跨会话暂存匣', 'Cross-session pinboard'],
    secretShield: ['发送前密钥防漏护盾', 'Pre-send secret shield'],
    sidePreview: ['侧边万能文件预览', 'Universal side-panel preview'],
    tokenSpeed: ['对话输出测速 (tok/s)', 'Token output speed (tok/s)'],
    tokenStats: ['总体 Token 统计中心', 'Token usage analytics'],
    historySearch: ['全局历史检索与清理', 'History search & cleaner'],
    contextHealth: ['上下文健康与缓存透视', 'Context & KV cache health'],
    notifier: ['智能任务通知中心', 'Smart task notifier'],
    networkDoctor: ['6 维网络与代理诊断', 'Network & proxy doctor'],
    commandPalette: ['全能快捷命令面板', 'Command palette (Alt+K)'],
    // 显示与后台
    showQuota: ['显示账号额度', 'Show account quota'],
    showUsage: ['中转 API Token 消耗', 'Relay API token usage'],
    quotaReminder: ['配额低水位提醒', 'Low quota reminders'],
    guardian: ['更新自愈守护（计划任务）', 'Update recovery (scheduled task)'],
  };

  const descriptions = {
    skin: ['暖白羊皮纸与暖炭黑主题，离线衬线排版', 'Warm parchment light and charcoal dark themes with custom typography'],
    i18n: ['中文菜单、插件市场、设置页与动态句式汉化', 'Chinese menus, marketplace, settings and dynamic interface copy'],
    accounts: ['凭据双写校验热切账号，Gemini 优先配额洞察', 'Switch accounts safely with verified credentials and Gemini-first quotas'],
    api: ['接入第三方中转服务商、批量导入与并发测速赛马', 'Connect custom relay providers, batch import models and speed-race nodes'],
    geminiPet: ['输入框右上角粉金异瞳动漫猫娘（24fps 动画 / 场景联动道具 / 9 节日），点右侧「桌宠设置」统一调整或右键呼出', 'Anime chibi Gemini catgirl (24fps WebM, live work props & 9 festivals); click Pet Settings or right-click pet'],
    reverseProxy: ['独立反代组件 (antigravity-reverse-proxy)：自选已授权账号入池，提供 OpenAI/Anthropic/Gemini 本机接口', 'Standalone module (antigravity-reverse-proxy): select authorized accounts for local OpenAI/Anthropic/Gemini proxy'],
    outline: ['按 Alt+O 调出对话轮次目录、代码 Diff、重点星标与书卷导出', 'Press Alt+O for turn outline, code diffs, bookmarks & Markdown/HTML export'],
    showOutlinePill: ['在对话侧边常驻显示轮次悬浮按钮（悬浮球右上角 × 可一键隐藏）', 'Floating turn badge on conversation edge (click × on badge to hide anytime)'],
    prompts: ['输入框快捷调出 {{参数}} 提示词模板、实时填空与草稿时光机 (Alt+P)', 'Parameterized {{variable}} prompt templates & unsent draft recovery (Alt+P)'],
    pinboard: ['按 Alt+B 跨会话归集架构约束与关键结论，一键注入上下文', 'Press Alt+B to collect key snippets across sessions and inject context'],
    secretShield: ['发送前毫秒级本地扫描疑似真实 API Key / 私钥并一键脱敏', 'Local pre-send scanner catching live API keys and PEM private keys'],
    sidePreview: ['侧边栏直接预览 PDF、Word/Excel/PPT、UTF-16、压缩包与 SQLite', 'Preview PDF, Word/Excel/PPT, UTF-16, ZIP & SQLite right in side panel'],
    tokenSpeed: ['在模型选择旁实时显示当前对话的 tok/s 输出速度', 'Show current conversation tok/s output speed beside the model selector'],
    tokenStats: ['按 Alt+T 查看官方估算/中转实测/反代转发的全量 Token 趋势与排行', 'Press Alt+T for unified Token usage charts, model rankings & CSV export'],
    historySearch: ['按 Alt+F 全文/正则检索全部历史对话，安全清理 Brain 缓存进回收站', 'Press Alt+F for full-text/regex history search & safe Recycle Bin cleanup'],
    contextHealth: ['按 Alt+H 透视实时上下文水位、KV Cache 骤降告警与 Rules/MCP 瘦身', 'Press Alt+H for live context headroom, KV cache drop alerts & bloat audit'],
    notifier: ['任务完成、等待审批、报错与配额恢复时触发温和音效、Toast 或 Webhook', 'Distinct alerts for completion, approvals, errors & quota resets'],
    networkDoctor: ['一键 6 维检测系统代理、直连/代理 TLS 延迟、本机守护与 LS 内存', 'One-click 6-point check for proxy, TLS latency, daemon & LS memory'],
    commandPalette: ['按 Alt+K 模糊检索换肤、切号、测速、历史检索与全部已安装功能', 'Press Alt+K to fuzzy-search all suite actions, themes, accounts & models'],
    showQuota: ['在输入框旁展示紧凑账号配额胶囊与重置倒计时', 'Compact quota capsule with reset countdown beside composer'],
    showUsage: ['仅统计中转 API 实测返回值，官方模型不计入', 'Relay API only; excludes official models'],
    quotaReminder: ['当前模型池剩余配额低于低水位时提示手动切号', 'Remind when active model pool drops to low remaining quota'],
    guardian: ['注册 Windows 计划任务，官方更新后自动恢复无损引导（默认关闭）', 'Register Windows Scheduled Task to restore hooks after app updates (default off)'],
  };

  const CORE_MODULE_KEYS = ['skin', 'i18n', 'accounts', 'api', 'geminiPet', 'reverseProxy'];
  const WORKBENCH_KEYS = [
    'outline',
    'prompts',
    'pinboard',
    'secretShield',
    'sidePreview',
    'tokenSpeed',
    'tokenStats',
    'historySearch',
    'contextHealth',
    'notifier',
    'networkDoctor',
    'commandPalette',
  ];
  const BACKGROUND_KEYS = ['showOutlinePill', 'showQuota', 'showUsage', 'quotaReminder', 'guardian'];
  const TRANSFER_SAFE_KEYS = new Set([
    ...Object.keys(labels),
    ...LOCAL_APPEARANCE_KEYS,
    'installedModules',
  ]);

  const DEFAULT_ON_KEYS = new Set([
    'outline',
    'prompts',
    'pinboard',
    'secretShield',
    'sidePreview',
    'tokenSpeed',
    'tokenStats',
    'geminiPet',
    'historySearch',
    'contextHealth',
    'notifier',
    'networkDoctor',
    'commandPalette',
  ]);

  const text = (cn, en) => (settings?.i18n === false ? en : cn);

  function isModuleInstalled(key, s = settings) {
    if (!Array.isArray(s?.installedModules)) return true;
    if (['themeMode', 'replyFont', 'replySize', 'readingWidth'].includes(key)) return s.installedModules.includes('skin');
    if (key === 'showOutlinePill') return s.installedModules.includes('outline');
    if (key === 'showQuota' || key === 'quotaReminder') return s.installedModules.includes('accounts');
    if (key === 'showUsage') return s.installedModules.includes('api');
    return s.installedModules.includes(key);
  }

  function isSwitchChecked(key, val) {
    if (DEFAULT_ON_KEYS.has(key)) return val !== false;
    return Boolean(val);
  }

  function buildTransferSettings(source = settings) {
    const out = {};
    for (const key of TRANSFER_SAFE_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(source || {}, key)) continue;
      const value = source[key];
      if (key === 'installedModules') {
        out[key] = value === null ? null : Array.isArray(value) ? value.filter((id) => labels[id]) : null;
      } else if (typeof value === 'boolean' || ['themeMode', 'replyFont', 'replySize', 'readingWidth'].includes(key)) {
        out[key] = value;
      }
    }
    return out;
  }

  function setTransferStatus(message, isError = false) {
    statusMessage = message;
    statusError = isError;
    renderCenter(false);
  }

  function exportSettingsFile() {
    const payload = {
      format: 'antigravity-enhancement-suite-settings',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      settings: buildTransferSettings(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    link.href = url;
    link.download = `antigravity-suite-settings-${stamp}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    setTransferStatus(text('已导出设置（不含账号、密钥和聊天记录）', 'Settings exported without accounts, keys or chat history'));
  }

  async function importSettingsFile(file) {
    if (Number.isFinite(file?.size) && file.size > 512 * 1024) {
      throw Error(text('设置文件过大，最大支持 512 KB', 'The settings file is too large. Maximum size is 512 KB'));
    }
    const raw = await file.text();
    const payload = JSON.parse(raw);
    if (!payload || payload.format !== 'antigravity-enhancement-suite-settings' || payload.schemaVersion !== 1) {
      throw Error(text('这不是可识别的套件设置文件', 'This is not a recognized suite settings file'));
    }
    if (!payload.settings || typeof payload.settings !== 'object' || Array.isArray(payload.settings)) {
      throw Error(text('设置文件内容无效', 'The settings file is invalid'));
    }
    const patch = {};
    for (const key of TRANSFER_SAFE_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(payload.settings, key)) continue;
      const value = payload.settings[key];
      if (key === 'installedModules') {
        if (value === null) patch[key] = null;
        else if (Array.isArray(value)) patch[key] = value.filter((id) => labels[id]);
      } else if (typeof value === 'boolean' || ['themeMode', 'replyFont', 'replySize', 'readingWidth'].includes(key)) {
        patch[key] = value;
      }
    }
    if (!Object.keys(patch).length) throw Error(text('设置文件没有可导入的内容', 'The settings file has no importable settings'));
    const risky = ['guardian', 'reverseProxy'].filter((key) => patch[key] === true);
    if (risky.length && !window.confirm(text(
      '该文件会开启更新自愈守护或本地反代，请确认这是你想要的设置。账号和密钥不会被导入。',
      'This file enables update recovery or the local reverse proxy. Confirm if that is intended. Accounts and keys are never imported.'
    ))) return;
    await save(patch);
    const applied = Object.entries(patch).every(([key, value]) => JSON.stringify(settings?.[key]) === JSON.stringify(value));
    if (!applied && !statusNetworkError) throw Error(text('设置未能应用，请检查后台服务状态', 'Settings could not be applied. Check the local service status'));
    setTransferStatus(statusNetworkError
      ? text('设置已应用到当前界面，后台恢复后会自动同步', 'Settings applied to this view and will sync when the local service reconnects')
      : text('设置已导入并保存', 'Settings imported and saved'));
  }

  const style = document.createElement('style');
  style.id = 'agy-suite-style';
  style.setAttribute('data-ag-localization-skip', 'true');
  document.querySelectorAll('.agy-suite-greeting,.agy-claude-hero-greeting,.agy-claude-starter-pills').forEach((el) => el.remove());
  style.textContent = `
    #agy-suite-backdrop{position:fixed;inset:0;z-index:10010;background:#0005;backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:20px}
    #agy-suite-center{position:relative;width:min(740px,100%);max-height:calc(100vh - 40px);overflow:auto;margin:0;padding:24px 26px;border:1px solid var(--border,#8885);border-radius:20px;background:var(--agy-bg-primary,var(--background,#FAF9F5));color:var(--agy-text-primary,var(--foreground,#141413));box-sizing:border-box;font:13px/1.5 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 24px 90px #0003;scrollbar-width:thin;scrollbar-color:rgba(128,128,128,.28) transparent}
    #agy-suite-center::-webkit-scrollbar{width:6px;height:6px}
    #agy-suite-center::-webkit-scrollbar-track{background:transparent}
    #agy-suite-center::-webkit-scrollbar-thumb{background:rgba(20,20,19,.18);border-radius:999px}
    #agy-suite-center::-webkit-scrollbar-thumb:hover{background:rgba(20,20,19,.32)}
    :is(body.theme-dark,html.dark,html.theme-dark,body.dark) #agy-suite-center{background:#22211F;color:#ECE9E2;border-color:rgba(236,233,226,.13);box-shadow:0 28px 96px rgba(0,0,0,.62);color-scheme:dark;scrollbar-color:rgba(236,233,226,.24) transparent}
    :is(body.theme-dark,html.dark,html.theme-dark,body.dark) #agy-suite-center::-webkit-scrollbar-thumb{background:rgba(236,233,226,.22)}
    :is(body.theme-dark,html.dark,html.theme-dark,body.dark) #agy-suite-center::-webkit-scrollbar-thumb:hover{background:rgba(236,233,226,.36)}
    #agy-suite-center h2{font-size:20px;font-weight:600;margin:0;letter-spacing:-.02em}
    #agy-suite-center .suite-subtitle{margin:5px 0 14px;opacity:.58;font-size:12px}
    #agy-suite-center .suite-quickbar{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 16px}
    #agy-suite-center .suite-quick-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;border:1px solid #8883;background:transparent;color:inherit;font:500 11.5px system-ui,sans-serif;cursor:pointer;transition:all .15s}
    #agy-suite-center .suite-quick-pill:hover:not(:disabled),#agy-suite-center .suite-quick-pill:focus-visible:not(:disabled){border-color:#D97757;color:#D97757;background:rgba(217,119,87,.08);outline:none}
    #agy-suite-center .suite-quick-pill:disabled{opacity:.42;cursor:not-allowed}
    #agy-suite-center .suite-quick-kbd{font:500 10px ui-monospace,monospace;opacity:.62;padding:1px 5px;border-radius:4px;background:#8882}
    #agy-suite-center h3{font-size:11px;font-weight:600;letter-spacing:.08em;opacity:.55;margin:18px 0 9px;text-transform:uppercase}
    #agy-suite-center .suite-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    #agy-suite-center .suite-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;font-size:13px}
    #agy-suite-center .suite-row > span{min-width:0;flex:1}
    #agy-suite-center .suite-feature{padding:12px 14px;border:1px solid #8882;border-radius:13px;background:rgba(136,136,136,.05);align-items:center;gap:12px;cursor:pointer;transition:border-color .15s,background .15s,box-shadow .15s}
    #agy-suite-center .suite-feature:hover{background:rgba(136,136,136,.09);border-color:#8884}
    #agy-suite-center .suite-feature:has(input:checked){border-color:rgba(217,119,87,.38);background:rgba(217,119,87,.045)}
    #agy-suite-center .suite-feature[data-uninstalled="true"],#agy-suite-center .suite-row[data-uninstalled="true"]{opacity:.52;cursor:default}
    #agy-suite-center .suite-feature-pet{grid-column:1 / -1;border-color:rgba(217,119,87,.3);background:rgba(217,119,87,.04)}
    #agy-suite-center .suite-feature-pet:hover{border-color:rgba(217,119,87,.46)}
    #agy-suite-pet-drawer{grid-column:1 / -1;margin-top:-2px}
    #agy-suite-center .suite-feature-wide{grid-column:1 / -1;border-color:rgba(197,87,69,.28);background:rgba(197,87,69,.035)}
    #agy-suite-center .suite-feature-wide:hover{border-color:rgba(197,87,69,.44)}
    #agy-suite-center .suite-risk-inline{display:block;margin-top:4px;font-size:11px;line-height:1.45;color:#A63626;font-weight:500}
    :is(body.theme-dark,html.dark,html.theme-dark,body.dark) #agy-suite-center .suite-risk-inline{color:#F2ADA0}
    #agy-suite-center .suite-uninstalled-tag{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:500;background:#8882;opacity:.85;vertical-align:middle}
    #agy-suite-center .suite-feature-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
    #agy-suite-center .suite-config-btn{padding:4px 9px;border-radius:8px;border:1px solid #8883;background:transparent;color:inherit;font:500 11px system-ui,sans-serif;cursor:pointer;white-space:nowrap;transition:all .15s}
    #agy-suite-center .suite-config-btn:hover:not(:disabled),#agy-suite-center .suite-config-btn:focus-visible:not(:disabled){border-color:#D97757;color:#D97757;background:rgba(217,119,87,.08);outline:none}
    #agy-suite-center .suite-config-btn:disabled{opacity:.42;cursor:not-allowed}
    #agy-suite-center .suite-description{display:block;margin-top:3px;font-size:11px;line-height:1.4;opacity:.58}
    #agy-suite-center .suite-form{padding:4px 14px;border:1px solid #8882;border-radius:13px}
    #agy-suite-center .suite-form .suite-row{padding:10px 0}
    #agy-suite-center .suite-form .suite-row+.suite-row{border-top:1px solid #8881}
    #agy-suite-center .agy-suite-transfer-row{align-items:flex-start}
    #agy-suite-center .agy-suite-transfer-actions{display:flex;gap:6px;flex-shrink:0}
    #agy-suite-center .agy-suite-transfer-btn{border:1px solid #8884;border-radius:8px;background:rgba(136,136,136,.08);color:inherit;padding:6px 9px;font:600 11px/1.2 system-ui,sans-serif;cursor:pointer;white-space:nowrap}
    #agy-suite-center .agy-suite-transfer-btn:hover,#agy-suite-center .agy-suite-transfer-btn:focus-visible{background:rgba(217,119,87,.12);border-color:rgba(217,119,87,.48);color:#D97757;outline:none}
    :is(body.theme-dark,html.dark) #agy-suite-center .agy-suite-transfer-btn{background:rgba(255,255,255,.06);border-color:rgba(236,233,226,.16)}
    #agy-suite-center input[type=checkbox]{appearance:none;width:38px;height:22px;border-radius:12px;background:#8887;cursor:pointer;position:relative;flex-shrink:0;transition:background .15s}
    #agy-suite-center input[type=checkbox]:after{content:'';position:absolute;width:16px;height:16px;left:3px;top:3px;background:#fff;border-radius:50%;transition:left .15s}
    #agy-suite-center input[type=checkbox]:checked{background:#bd684b}
    #agy-suite-center input[type=checkbox]:checked:after{left:19px}
    #agy-suite-center input[data-pending=true]{opacity:.65;cursor:wait}
    #agy-suite-center input:disabled,#agy-suite-center select:disabled{opacity:.48;cursor:default}
    #agy-suite-center input:focus-visible,#agy-suite-center select:focus-visible{outline:2px solid #bd684b;outline-offset:2px}
    #agy-suite-center select,#agy-suite-center input[type=text]{border:1px solid #8883;border-radius:8px;padding:7px 9px;background:var(--card,transparent);color:inherit;font:12px system-ui,sans-serif;max-width:230px}
    #agy-suite-center select option{background:var(--background,#FAF9F5);color:var(--foreground,#141413)}
    :is(body.theme-dark,html.dark,html.theme-dark,body.dark) #agy-suite-center select option{background:#232220;color:#ECE9E2}
    #agy-suite-center [role=status]{margin:16px 0 0;padding-top:12px;border-top:1px solid #8882;font-size:11px;opacity:.65;min-height:18px}
    #agy-suite-center [role=status][data-error=true]{color:#c55745;opacity:1}
    #agy-suite-close{position:absolute;right:18px;top:18px;border:0;background:transparent;color:inherit;border-radius:6px;font-size:20px;line-height:24px;width:32px;height:32px;padding:2px;cursor:pointer}
    #agy-suite-close:hover,#agy-suite-close:focus-visible{background:#8882;outline:none}
    #agy-suite-sidebar-tools{display:flex;flex-direction:column;gap:1px;min-width:0;max-height:min(42vh,420px);overflow:auto;scrollbar-width:thin}
    #agy-suite-sidebar-tools>*{flex:none}
    #agy-suite-sidebar-button{display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:4px 8px;border:0;border-radius:8px;background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit}
    #agy-suite-sidebar-button:hover,#agy-suite-sidebar-button:focus-visible{background:var(--sidebar-muted,#8882);outline:none}
    #agy-suite-sidebar-button svg{flex-shrink:0}
    #agy-suite-sidebar-button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}
    @media(max-width:600px){#agy-suite-center{padding:18px}#agy-suite-center .suite-grid{grid-template-columns:1fr}#agy-suite-center select,#agy-suite-center input[type=text]{max-width:180px}}
    #agy-account-capsule[data-agy-inline-bar="true"],#agy-prompt-capsule[data-agy-inline-bar="true"]{display:inline-flex!important;align-items:center!important;justify-content:flex-start!important;align-self:center!important;flex:0 0 auto!important;flex-wrap:nowrap!important;gap:4px!important;margin:0 0 0 2px!important;max-width:none!important}
    #agy-account-capsule[data-agy-inline-bar="true"] #agy-prompt-vault-trigger,#agy-prompt-capsule[data-agy-inline-bar="true"] #agy-prompt-vault-trigger,#agy-account-capsule[data-agy-inline-bar="true"] #agy-account-badge,#agy-account-capsule[data-agy-inline-bar="true"] #agy-pinboard-trigger,#agy-prompt-capsule[data-agy-inline-bar="true"] #agy-pinboard-trigger{height:24px!important;min-height:24px!important;padding:0 9px!important;margin:0!important;font:500 11px/1 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important;white-space:nowrap!important;gap:5px!important;border-radius:999px!important;vertical-align:middle!important}
    #agy-account-capsule[data-agy-inline-bar="true"] #agy-prompt-vault-trigger,#agy-prompt-capsule[data-agy-inline-bar="true"] #agy-prompt-vault-trigger,#agy-account-capsule[data-agy-inline-bar="true"] #agy-account-badge{background:rgba(128,128,128,.06)!important;color:var(--muted-foreground,#6E6A61)!important;border:1px solid var(--border,rgba(128,128,128,.22))!important}
    :is(body.theme-dark,html.dark) #agy-account-capsule[data-agy-inline-bar="true"] #agy-prompt-vault-trigger,:is(body.theme-dark,html.dark) #agy-prompt-capsule[data-agy-inline-bar="true"] #agy-prompt-vault-trigger,:is(body.theme-dark,html.dark) #agy-account-capsule[data-agy-inline-bar="true"] #agy-account-badge{background:rgba(255,255,255,.05)!important;color:#B4AFA6!important;border-color:rgba(236,233,226,.14)!important}
    #agy-account-capsule[data-agy-inline-bar="true"] #agy-prompt-vault-trigger:hover,#agy-prompt-capsule[data-agy-inline-bar="true"] #agy-prompt-vault-trigger:hover,#agy-account-capsule[data-agy-inline-bar="true"] #agy-account-badge:hover{background:rgba(217,119,87,.1)!important;border-color:rgba(217,119,87,.45)!important;color:#D97757!important}
    #agy-account-capsule[data-agy-inline-bar="true"] #agy-account-badge{font-variant-numeric:tabular-nums!important}
    .agy-cb-compact #agy-prompt-vault-trigger{padding:0 7px!important;gap:0!important}
    .agy-cb-compact #agy-prompt-vault-trigger .agy-pv-label{display:none!important}
    .agy-cb-compact #agy-account-badge{padding:0 7px!important;gap:4px!important}
    .agy-cb-compact #agy-account-badge .quota-name{display:none!important}
    .agy-cb-compact button.agy-ts-pill[data-agy-token-speed="true"]{padding:0 7px!important;max-width:82px!important}
    .agy-cb-compact button.agy-ch-pill[data-agy-context-health="true"]{padding:0 7px!important;max-width:84px!important}
    .agy-cb-compact #agy-pinboard-trigger{padding:0 7px!important}
    [data-agy-overflow-hidden="true"]{display:none!important}
    #agy-composer-overflow-btn{display:inline-flex;align-items:center;gap:3px;flex:0 0 auto;height:24px;padding:0 8px;margin:0 0 0 2px;border-radius:999px;border:1px solid var(--border,rgba(128,128,128,.24));background:rgba(128,128,128,.08);color:var(--muted-foreground,#6E6A61);font:600 11px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap;transition:all .15s ease;user-select:none}
    :is(body.theme-dark,html.dark) #agy-composer-overflow-btn{background:rgba(255,255,255,.06);color:#C2BDB4;border-color:rgba(236,233,226,.16)}
    #agy-composer-overflow-btn:hover,#agy-composer-overflow-btn:focus-visible,#agy-composer-overflow-btn[aria-expanded="true"]{background:rgba(217,119,87,.12);border-color:rgba(217,119,87,.48);color:#D97757;outline:none}
    #agy-composer-overflow-btn .agy-ov-count{font-size:10px;opacity:.78;font-variant-numeric:tabular-nums}
    #agy-composer-overflow-menu{position:fixed;z-index:10040;min-width:216px;max-width:min(296px,calc(100vw - 16px));padding:6px;border-radius:13px;border:1px solid var(--border,rgba(128,128,128,.22));background:var(--agy-bg-primary,var(--background,#FAF9F5));color:var(--agy-text-primary,var(--foreground,#141413));box-shadow:0 14px 42px rgba(0,0,0,.2);font:12px system-ui,sans-serif;display:flex;flex-direction:column;gap:2px;box-sizing:border-box}
    :is(body.theme-dark,html.dark) #agy-composer-overflow-menu{background:#232220;color:#ECE9E2;border-color:rgba(236,233,226,.14);box-shadow:0 18px 50px rgba(0,0,0,.56)}
    #agy-composer-overflow-menu .agy-ov-title{padding:4px 8px 6px;font-size:10.5px;font-weight:600;opacity:.56;letter-spacing:.02em}
    #agy-composer-overflow-menu button{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:7px 9px;border:0;border-radius:8px;background:transparent;color:inherit;font:500 12px/1.3 system-ui,sans-serif;text-align:left;cursor:pointer;transition:background .14s}
    #agy-composer-overflow-menu button:hover,#agy-composer-overflow-menu button:focus-visible{background:rgba(217,119,87,.12);color:#D97757;outline:none}
    #agy-composer-overflow-menu .agy-ov-main{display:inline-flex;align-items:center;gap:7px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #agy-composer-overflow-menu .agy-ov-kbd{font:500 10px ui-monospace,monospace;opacity:.58;flex-shrink:0}
  `;
  (document.head || document.documentElement).appendChild(style);

  async function request(patch) {
    let res;
    try {
      res = await fetch(API + '/api/suite/settings', {
        method: patch ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' },
        body: patch ? JSON.stringify(patch) : undefined,
        signal: AbortSignal.timeout(25000),
      });
    } catch (err) {
      const netErr = err instanceof Error ? err : Error(String(err || 'Failed to fetch'));
      netErr.isNetworkError = true;
      throw netErr;
    }
    const data = await res.json();
    if (!res.ok || !data.ok) {
      const apiErr = Error(data.error || 'Suite service unavailable');
      apiErr.httpStatus = res.status;
      throw apiErr;
    }
    return data.settings;
  }

  function cleanupModule(key) {
    if (key === 'i18n') window.__agyCnRestore?.();
    else if (key === 'accounts') window.__agyAccountSwitcherCleanup?.();
    else if (key === 'api') {
      window.__AGY_MODEL_SWITCHER_CLEANUP?.();
      delete window.__AGY_MODEL_SWITCHER;
    } else if (key === 'skin') {
      window.__agyThemeSwitcherCleanup?.();
      delete window.__AGY_THEME_SWITCHER;
    } else if (key === 'geminiPet') window.__agyGeminiPetCleanup?.();
    else if (key === 'reverseProxy') window.__agyReverseProxyCleanup?.();
    else if (key === 'outline') window.__agyConvToolsCleanup?.();
    else if (key === 'prompts') window.__agyPromptVaultCleanup?.();
    else if (key === 'pinboard') window.__agyPinboardCleanup?.();
    else if (key === 'sidePreview') window.__agySidePreviewCleanup?.();
    else if (key === 'tokenSpeed') window.__agyTokenSpeedCleanup?.();
    else if (key === 'tokenStats') window.__agyTokenStatsCleanup?.();
    else if (key === 'historySearch') window.__agyHistorySearchCleanup?.();
    else if (key === 'contextHealth') window.__agyContextHealthCleanup?.();
    else if (key === 'notifier') window.__agyNotifierCleanup?.();
    else if (key === 'networkDoctor') window.__agyNetworkDoctorCleanup?.();
    else if (key === 'commandPalette') window.__agyCommandPaletteCleanup?.();
  }

  const MANAGED_MODULES = [
    'i18n',
    'accounts',
    'api',
    'skin',
    'geminiPet',
    'outline',
    'prompts',
    'pinboard',
    'sidePreview',
    'tokenSpeed',
    'tokenStats',
    'historySearch',
    'contextHealth',
    'notifier',
    'networkDoctor',
    'commandPalette',
  ];

  function shouldModuleRun(key, next) {
    if (key === 'prompts') {
      // prompt-vault.js 同时承载「提示词灵感库」与「发送前密钥防漏护盾」；任一已安装且开启时保持宿主运行，由其内部按各自开关独立门控
      const promptsActive = isModuleInstalled('prompts', next) && isSwitchChecked('prompts', next.prompts);
      const shieldActive = isModuleInstalled('secretShield', next) && isSwitchChecked('secretShield', next.secretShield);
      return promptsActive || shieldActive;
    }
    if (!isModuleInstalled(key, next)) return false;
    return isSwitchChecked(key, next[key]);
  }

  function apply(next) {
    if (settings && JSON.stringify(settings) === JSON.stringify(next)) return;
    const previous = settings;
    settings = next;
    window.__agySuiteSettings = settings;

    for (const key of MANAGED_MODULES) {
      const enabled = shouldModuleRun(key, next);
      if (active[key] === enabled) continue;
      if (key === 'api' && !enabled && window.__AGY_MODEL_SWITCHER?.getState?.().isSendingCustomChat) continue;
      if (enabled) {
        if (key === 'commandPalette' && window.__agyCommandPalette) {
          active[key] = true;
          continue;
        }
        window.__agySuiteModules?.[key]?.();
      } else {
        cleanupModule(key);
      }
      active[key] = enabled;
    }

    // 反代面板：已安装则允许控制中心「⚙️ 配置账号池」随时打开（其内部按 reverseProxy 布尔值决定侧栏入口显隐）；未安装则卸载
    const rpInstalled = isModuleInstalled('reverseProxy', next);
    if (!rpInstalled && active.reverseProxy !== false) {
      cleanupModule('reverseProxy');
      active.reverseProxy = false;
    } else if (rpInstalled && next.reverseProxy && !window.__agyReverseProxy && window.__agySuiteModules?.reverseProxy) {
      window.__agySuiteModules.reverseProxy();
      active.reverseProxy = true;
    }

    let skin = document.getElementById('agy-claude-skin');
    if (next.skin && isModuleInstalled('skin', next)) {
      if (!skin) {
        skin = document.createElement('style');
        skin.id = 'agy-claude-skin';
        skin.setAttribute('data-ag-localization-skip', 'true');
        (document.head || document.documentElement).appendChild(skin);
      }
      if (window.__agySuiteTheme && skin.textContent !== window.__agySuiteTheme) {
        skin.textContent = window.__agySuiteTheme;
      }
    } else {
      skin?.remove();
      window.__agyClaudeObserver?.disconnect();
      delete window.__agyClaudeObserver;
      document.querySelectorAll('.agy-claude-hero-greeting,.agy-claude-starter-pills').forEach((el) => el.remove());
    }

    if (next.skin && isModuleInstalled('skin', next) && next.themeMode && (!previous?.skin || previous.themeMode !== next.themeMode)) {
      window.__AGY_THEME_SWITCHER?.setMode(next.themeMode, { fromSuite: true });
    }

    let typography = document.getElementById('agy-suite-typography');
    if (!typography) {
      typography = document.createElement('style');
      typography.id = 'agy-suite-typography';
      typography.setAttribute('data-ag-localization-skip', 'true');
      (document.head || document.documentElement).appendChild(typography);
    }
    if ((document.head || document.documentElement).lastElementChild !== typography) {
      (document.head || document.documentElement).appendChild(typography);
    }
    document.getElementById('agy-suite-fonts')?.remove();

    const font =
      next.replyFont === 'default'
        ? next.skin
          ? 'var(--claude-font-serif)'
          : 'inherit'
        : next.replyFont === 'sans'
          ? 'system-ui, sans-serif'
          : `'ClaudeSerif', 'Noto Serif SC', 'SimSun', serif`;
    const size = { small: 14, standard: 15.5, large: 18 }[next.replySize] || 15.5;
    const width = { standard: '51rem', wide: '68rem', full: 'min(92vw, 96rem)' }[next.readingWidth || 'standard'] || '51rem';
    const typographyCss =
      next.skin && isModuleInstalled('skin', next)
        ? `:root,html,body{--max-conversation-width:${width}!important}[data-testid="planner-response-text"],.md-divider-spacing{font-family:${font}!important;font-size:${size}px!important}`
        : '';
    if (typography.textContent !== typographyCss) typography.textContent = typographyCss;

    renderCenter(false);
    mountSidebar();
    window.dispatchEvent(new CustomEvent('agy-suite-settings-updated'));
  }

  function save(patch) {
    if (patch.api === false && window.__AGY_MODEL_SWITCHER?.getState?.().isSendingCustomChat) {
      statusError = true;
      statusNetworkError = false;
      statusMessage = text('请先等待或停止正在运行的 API 请求', 'Finish or stop the active API request first');
      renderCenter(false);
      return Promise.resolve();
    }
    // 切换白天/黑夜/跟随系统时零延迟立即在本地生效，不因后台请求抖动或离线产生回弹
    if (
      patch &&
      ['light', 'dark', 'system'].includes(patch.themeMode) &&
      settings?.skin &&
      isModuleInstalled('skin', settings)
    ) {
      window.__AGY_THEME_SWITCHER?.setMode(patch.themeMode, { fromSuite: true });
    }
    Object.assign(queued, patch);
    Object.assign(pending, patch);
    statusError = false;
    statusNetworkError = false;
    statusMessage = text('正在保存…', 'Saving…');
    renderCenter(false);
    if (saveTask) return saveTask;
    saving = true;
    saveTask = (async () => {
      let currentUpdate = null;
      try {
        while (Object.keys(queued).length) {
          const update = queued;
          queued = {};
          currentUpdate = update;
          const next = await request(update);
          if (disposed) return;
          for (const key of Object.keys(update)) {
            if (!(key in queued)) {
              delete pending[key];
              if (localAppearancePending[key] === update[key]) delete localAppearancePending[key];
            }
          }
          const merged = Object.keys(localAppearancePending).length ? { ...next, ...localAppearancePending } : next;
          apply(merged);
          renderCenter(false);
        }
        statusNetworkError = false;
        statusMessage = text('已保存', 'Saved');
      } catch (error) {
        const failedCombined = { ...(currentUpdate || {}), ...queued };
        queued = {};
        pending = {};
        if (error?.isNetworkError) {
          const appearancePatch = {};
          let hasNonAppearance = false;
          for (const [k, v] of Object.entries(failedCombined)) {
            if (LOCAL_APPEARANCE_KEYS.has(k)) appearancePatch[k] = v;
            else hasNonAppearance = true;
          }
          const hasAppearance = Object.keys(appearancePatch).length > 0;
          statusError = true;
          statusNetworkError = true;
          if (hasAppearance) {
            Object.assign(localAppearancePending, appearancePatch);
            apply({ ...(settings || {}), ...appearancePatch });
            statusMessage = hasNonAppearance
              ? text('后台服务 (19823) 暂不可达：外观已本地生效，其余开关请重连后重试', 'Local service (19823) unreachable: appearance applied locally; retry other toggles after reconnect')
              : text('后台服务 (19823) 暂不可达：外观已本地生效，重连后将自动保存', 'Local service (19823) unreachable: appearance applied locally and will sync on reconnect');
          } else {
            statusMessage = error.message;
          }
        } else {
          // 服务端明确拒绝（HTTP 4xx/5xx 校验失败）：如曾乐观切换过皮肤则回滚至已提交状态
          if (failedCombined.themeMode && settings?.themeMode && settings?.skin && isModuleInstalled('skin', settings)) {
            window.__AGY_THEME_SWITCHER?.setMode(settings.themeMode, { fromSuite: true });
          }
          statusError = true;
          statusNetworkError = false;
          statusMessage = error.message;
        }
      } finally {
        saving = false;
        saveTask = null;
        if (!disposed) renderCenter(false);
      }
    })();
    return saveTask;
  }

  function resolveSidebarAnchorRow(el) {
    let node = el;
    let steps = 0;
    while (node && node.parentElement && steps < 3) {
      const parent = node.parentElement;
      if (parent === document.body || parent === document.documentElement || parent.matches('nav, aside, main, [role="navigation"]')) break;
      const cs = getComputedStyle(parent);
      const isHorizontalFlex =
        (cs.display === 'flex' || cs.display === 'inline-flex') &&
        cs.flexDirection !== 'column' &&
        cs.flexDirection !== 'column-reverse';
      if (!isHorizontalFlex) break;
      node = parent;
      steps += 1;
    }
    return node;
  }

  // Antigravity 2.43 removed the Customizations link. Keep the native
  // navigation and Settings row outside the scrollable suite group.
  function sidebarTools() {
    const navigation = document.querySelector('[data-testid="sidebar-navigation-items"]');
    const settingsButton = navigation ? null : document.querySelector(
      ':is(.bg-sidebar,nav,aside,[role="navigation"]) [data-testid="settings-button"]'
    );
    const footer = settingsButton && resolveSidebarAnchorRow(settingsButton);
    const parent = navigation || footer?.parentElement;
    if (!parent) return null;
    let tools = document.getElementById('agy-suite-sidebar-tools');
    if (!tools) {
      tools = document.createElement('div');
      tools.id = 'agy-suite-sidebar-tools';
    }
    if (footer) {
      if (footer.previousElementSibling !== tools) footer.before(tools);
    } else if (tools.parentElement !== parent) {
      parent.appendChild(tools);
    }
    return tools;
  }

  function mountSidebar() {
    const api = document.querySelector('[data-agy-custom-api-nav="1"]');
    const custom = document.querySelector('a[href="/customizations"]');
    const apiRow = api ? resolveSidebarAnchorRow(api) : null;
    const customRow = custom ? resolveSidebarAnchorRow(custom) : null;
    const tools = customRow ? null : sidebarTools();
    if (!tools && !apiRow && !customRow) return;
    let button = document.getElementById('agy-suite-sidebar-button');
    if (!button) {
      button = document.createElement('button');
      button.id = 'agy-suite-sidebar-button';
      button.type = 'button';
      button.setAttribute('data-ag-localization-skip', 'true');
      button.setAttribute('aria-haspopup', 'dialog');
      button.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--agy-bg-primary,var(--background,#fff))"/><circle cx="15" cy="17" r="3" fill="var(--agy-bg-primary,var(--background,#fff))"/></svg><span></span>';
      button.onclick = openCenter;
    }
    const name = text('增强套件控制中心', 'Enhancement Suite');
    if (button.lastElementChild.textContent !== name) button.lastElementChild.textContent = name;
    if (button.title !== name + ' (Alt+,)') button.title = name + ' (Alt+,)';
    if (!button.hasAttribute('aria-keyshortcuts')) button.setAttribute('aria-keyshortcuts', 'Alt+,');
    if (tools) {
      if (tools.firstElementChild !== button) tools.prepend(button);
    } else if (customRow) {
      if (customRow.nextElementSibling !== button) customRow.after(button);
      document.getElementById('agy-suite-sidebar-tools')?.remove();
    } else if (button.nextElementSibling !== apiRow) {
      apiRow.before(button);
    }
  }

  let petDrawerOpen = false;

  function syncPetDrawer(forceMount = false) {
    const center = document.getElementById('agy-suite-center');
    const petRow = center?.querySelector('.suite-feature-pet');
    const toggleBtn = center?.querySelector('#agy-suite-open-pet');
    const canShow =
      petDrawerOpen &&
      !!petRow &&
      isModuleInstalled('geminiPet', settings) &&
      isSwitchChecked('geminiPet', settings?.geminiPet);

    const nextBtnLabel = canShow
      ? text('🔼 收起设置', '🔼 Hide')
      : text('⚙️ 桌宠设置', '⚙️ Pet Settings');
    if (toggleBtn && toggleBtn.textContent !== nextBtnLabel) {
      toggleBtn.textContent = nextBtnLabel;
    }

    const existing = center?.querySelector('#agy-suite-pet-drawer');
    if (!canShow) {
      if (existing) {
        window.__agyGeminiPet?.unmountSettingsPanel?.();
        existing.remove();
      }
      if (!isSwitchChecked('geminiPet', settings?.geminiPet)) petDrawerOpen = false;
      return;
    }

    let drawer = existing;
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'agy-suite-pet-drawer';
      drawer.setAttribute('data-ag-localization-skip', 'true');
      petRow.after(drawer);
      forceMount = true;
    }
    if (forceMount || !drawer.childElementCount) {
      if (!window.__agyGeminiPet && window.__agySuiteModules?.geminiPet) {
        window.__agySuiteModules.geminiPet();
      }
      window.__agyGeminiPet?.mountSettingsPanel?.(drawer, 'settings');
    }
  }

  function closeCenter() {
    petDrawerOpen = false;
    window.__agyGeminiPet?.unmountSettingsPanel?.();
    document.getElementById('agy-suite-backdrop')?.remove();
    returnFocus?.focus?.();
    returnFocus = null;
  }

  function openCenter() {
    if (document.getElementById('agy-suite-backdrop')) return;
    returnFocus = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.id = 'agy-suite-backdrop';
    backdrop.setAttribute('data-ag-localization-skip', 'true');
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeCenter();
    });
    document.body.appendChild(backdrop);
    renderCenter(true);
    document.getElementById('agy-suite-close')?.focus();
  }

  const HIGHER_OVERLAY_SELECTOR = [
    '#agy-command-palette-backdrop',
    '#agy-mermaid-lightbox',
    '.agy-ms-image-preview-overlay',
    '#agy-account-menu',
    '#agy-composer-overflow-menu',
    '#agy-token-speed-popover',
    '#agy-history-backdrop',
    '#agy-network-doctor-backdrop',
    '#agy-notifier-backdrop',
    '#agy-pinboard-backdrop',
    '#agy-context-health-backdrop',
    '#agy-prompt-vault-backdrop',
    '.agy-ms-modal-backdrop',
    '#agy-token-stats-backdrop',
    '#agy-reverse-proxy-backdrop',
  ].join(', ');

  function onKey(event) {
    const center = document.getElementById('agy-suite-center');
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        (event.code === 'Comma' || event.key === ',') && !event.isComposing &&
        !event.repeat && !event.defaultPrevented && settings && !document.querySelector(HIGHER_OVERLAY_SELECTOR)) {
      event.preventDefault();
      if (center) closeCenter();
      else openCenter();
      return;
    }
    if (!center) return;
    if (event.key === 'Escape') {
      if (event.defaultPrevented || document.querySelector(HIGHER_OVERLAY_SELECTOR)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      closeCenter();
    } else if (event.key === 'Tab') {
      const focus = [...center.querySelectorAll('button,input,select')].filter((el) => !el.disabled);
      const first = focus[0];
      const last = focus.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  function getRowActionConfig(key) {
    if (key === 'geminiPet') {
      return {
        id: 'agy-suite-open-pet',
        cn: '⚙️ 桌宠设置',
        en: '⚙️ Pet Settings',
        run: () => {
          petDrawerOpen = !petDrawerOpen;
          syncPetDrawer(true);
        },
      };
    }
    if (key === 'reverseProxy') {
      return {
        id: 'agy-suite-open-proxy',
        cn: '⚙️ 配置账号池',
        en: '⚙️ Pool & Config',
        run: () => {
          closeCenter();
          if (!window.__agyReverseProxy && window.__agySuiteModules?.reverseProxy) {
            window.__agySuiteModules.reverseProxy();
          }
          window.__agyReverseProxy?.openModal?.();
        },
      };
    }
    if (key === 'tokenStats') {
      return {
        id: 'agy-suite-open-stats',
        cn: '📊 面板',
        en: '📊 Open',
        run: () => {
          closeCenter();
          window.__agyTokenStats?.open?.();
        },
      };
    }
    if (key === 'historySearch') {
      return {
        id: 'agy-suite-open-history',
        cn: '🔍 检索',
        en: '🔍 Search',
        run: () => {
          closeCenter();
          window.__agyHistorySearch?.open?.();
        },
      };
    }
    if (key === 'contextHealth') {
      return {
        id: 'agy-suite-open-context',
        cn: '🧠 透视',
        en: '🧠 Inspect',
        run: () => {
          closeCenter();
          window.__agyContextHealth?.open?.();
        },
      };
    }
    if (key === 'notifier') {
      return {
        id: 'agy-suite-open-notifier',
        cn: '⚙️ 配置',
        en: '⚙️ Config',
        run: () => {
          closeCenter();
          window.__agyNotifier?.open?.();
        },
      };
    }
    if (key === 'networkDoctor') {
      return {
        id: 'agy-suite-open-doctor',
        cn: '🩺 体检',
        en: '🩺 Check',
        run: () => {
          closeCenter();
          window.__agyNetworkDoctor?.open?.();
        },
      };
    }
    return null;
  }

  function renderCenter(rebuild = true) {
    if (!settings) return;
    const anchor = document.getElementById('agy-suite-backdrop');
    let center = document.getElementById('agy-suite-center');
    if (!anchor) return;
    if (!center) {
      center = document.createElement('section');
      center.id = 'agy-suite-center';
      center.setAttribute('data-ag-localization-skip', 'true');
      center.setAttribute('role', 'dialog');
      center.setAttribute('aria-modal', 'true');
      center.setAttribute('aria-labelledby', 'agy-suite-heading');
      anchor.prepend(center);
      rebuild = true;
    } else if (center.parentElement !== anchor) {
      anchor.prepend(center);
    }

    const localeKey = String(settings.i18n !== false);
    const installedKey = Array.isArray(settings.installedModules) ? settings.installedModules.join(',') : '*';
    const renderKey = `${localeKey}|${installedKey}`;
    if (!rebuild && center.dataset.locale === renderKey) {
      for (const input of center.querySelectorAll('[data-setting]')) {
        const key = input.dataset.setting;
        const value = key in pending ? pending[key] : settings[key];
        const installed = isModuleInstalled(key, settings);
        if (input.type === 'checkbox') {
          input.checked = installed && isSwitchChecked(key, value);
        } else if (document.activeElement !== input) {
          input.value = value ?? '';
        }
        const isTypography = ['themeMode', 'replyFont', 'replySize', 'readingWidth'].includes(key);
        input.disabled =
          !installed ||
          key in pending ||
          (isTypography && (!settings.skin || !isModuleInstalled('skin', settings)));
        const waiting = String(key in pending);
        if (input.dataset.pending !== waiting) input.dataset.pending = waiting;
      }
      for (const btn of center.querySelectorAll('[data-row-action-for]')) {
        const key = btn.dataset.rowActionFor;
        const installed = isModuleInstalled(key, settings);
        const value = key in pending ? pending[key] : settings[key];
        btn.disabled = key === 'reverseProxy' ? !installed : (!installed || !isSwitchChecked(key, value));
      }
      for (const pill of center.querySelectorAll('[data-quick-module]')) {
        const modKey = pill.dataset.quickModule;
        const installed = isModuleInstalled(modKey, settings);
        const value = modKey in pending ? pending[modKey] : settings[modKey];
        pill.disabled = !installed || !isSwitchChecked(modKey, value);
      }
      const status = center.querySelector('[role=status]');
      const message = statusMessage || text('设置自动保存到本机 · 按需开关即时生效', 'Settings save automatically on this device');
      if (status && status.textContent !== message) status.textContent = message;
      if (status) status.dataset.error = String(statusError);
      syncPetDrawer(false);
      return;
    }

    const focused = center.contains(document.activeElement) ? document.activeElement.dataset.setting : null;
    if (focused && (document.activeElement.type === 'text' || document.activeElement.tagName === 'SELECT')) return;

    center.dataset.locale = renderKey;
    center.replaceChildren();

    const heading = document.createElement('h2');
    heading.id = 'agy-suite-heading';
    heading.textContent = text('增强套件控制中心', 'Enhancement Suite');
    center.appendChild(heading);

    const subtitle = document.createElement('p');
    subtitle.className = 'suite-subtitle';
    subtitle.textContent = text('按需独立启停，零改写官方 app.asar，关闭即零残留', 'Modular toggles with zero app.asar modification and clean teardown');
    center.appendChild(subtitle);

    const quickbar = document.createElement('div');
    quickbar.className = 'suite-quickbar';
    const quickItems = [
      ['agy-suite-open-palette', 'commandPalette', '⌘ 命令面板', '⌘ Command Palette', 'Alt+K', () => { closeCenter(); if (!window.__agyCommandPalette && window.__agySuiteModules?.commandPalette) window.__agySuiteModules.commandPalette(); window.__agyCommandPalette?.open?.(); }],
      ['agy-suite-open-token-stats', 'tokenStats', '📊 Token 统计', '📊 Token Stats', 'Alt+T', () => { closeCenter(); window.__agyTokenStats?.open?.(); }],
      ['agy-suite-open-history-quick', 'historySearch', '🔍 历史检索', '🔍 History Search', 'Alt+F', () => { closeCenter(); window.__agyHistorySearch?.open?.(); }],
      ['agy-suite-open-context-quick', 'contextHealth', '🧠 上下文健康', '🧠 Context Health', 'Alt+H', () => { closeCenter(); window.__agyContextHealth?.open?.(); }],
      ['agy-suite-open-doctor-quick', 'networkDoctor', '🩺 网络医生', '🩺 Network Doctor', '', () => { closeCenter(); window.__agyNetworkDoctor?.open?.(); }],
      ['agy-suite-open-notifier-quick', 'notifier', '🔔 通知设置', '🔔 Notifier', '', () => { closeCenter(); window.__agyNotifier?.open?.(); }],
      ['agy-suite-open-prompts', 'prompts', '✦ 提示词库', '✦ Prompt Vault', 'Alt+P', () => { closeCenter(); window.__agyPromptVault?.open?.(); }],
      ['agy-suite-open-pinboard', 'pinboard', '📌 暂存匣', '📌 Pinboard', 'Alt+B', () => { closeCenter(); window.__agyPinboard?.open?.(); }],
      ['agy-suite-open-outline', 'outline', '📑 对话目录', '📑 Outline', 'Alt+O', () => { closeCenter(); window.__agyConvTools?.open?.(); }],
      ['agy-suite-open-zen', 'outline', '🧘 沉浸阅读', '🧘 Zen Focus', 'Alt+Z', () => { closeCenter(); window.__agyConvTools?.toggleZenMode?.(); }],
    ];
    for (const [id, modKey, zh, en, kbd, fn] of quickItems) {
      if (!isModuleInstalled(modKey, settings)) continue;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.id = id;
      pill.className = 'suite-quick-pill';
      pill.dataset.quickModule = modKey;
      pill.disabled = !isSwitchChecked(modKey, settings[modKey]);
      pill.onclick = fn;
      const lbl = document.createElement('span');
      lbl.textContent = text(zh, en);
      pill.appendChild(lbl);
      if (kbd) {
        const keyEl = document.createElement('span');
        keyEl.className = 'suite-quick-kbd';
        keyEl.textContent = kbd;
        pill.appendChild(keyEl);
      }
      quickbar.appendChild(pill);
    }
    if (quickbar.childElementCount > 0) center.appendChild(quickbar);

    const close = document.createElement('button');
    close.id = 'agy-suite-close';
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', text('关闭', 'Close'));
    close.onclick = closeCenter;
    center.appendChild(close);

    const makeSection = (title, classes) => {
      const h = document.createElement('h3');
      h.textContent = title;
      const content = document.createElement('div');
      content.className = classes;
      center.append(h, content);
      return content;
    };

    const coreSection = makeSection(text('核心与陪伴', 'CORE & COMPANION'), 'suite-grid');
    const workbenchSection = makeSection(text('全能工作台与诊断', 'WORKBENCH & DIAGNOSTICS'), 'suite-grid');
    const appearanceSection = makeSection(text('外观设置', 'APPEARANCE'), 'suite-form');
    const backgroundSection = makeSection(text('显示与后台', 'DISPLAY & BACKGROUND'), 'suite-form');

    const buildSwitchRow = (key, asCard) => {
      const installed = isModuleInstalled(key, settings);
      const row = document.createElement('label');
      row.className = asCard ? 'suite-row suite-feature' : 'suite-row';
      if (key === 'geminiPet') row.classList.add('suite-feature-pet');
      if (key === 'reverseProxy') row.classList.add('suite-feature-wide');
      if (!installed) row.dataset.uninstalled = 'true';

      const label = document.createElement('span');
      label.textContent = labels[key][settings.i18n === false ? 1 : 0];
      if (!installed) {
        const tag = document.createElement('span');
        tag.className = 'suite-uninstalled-tag';
        tag.textContent = text('未安装', 'Not installed');
        label.appendChild(tag);
      }
      if (descriptions[key]) {
        const desc = document.createElement('small');
        desc.className = 'suite-description';
        desc.textContent = descriptions[key][settings.i18n === false ? 1 : 0];
        label.appendChild(desc);
      }
      if (key === 'reverseProxy') {
        const riskLine = document.createElement('small');
        riskLine.className = 'suite-risk-inline';
        riskLine.id = 'agy-suite-proxy-risk';
        riskLine.textContent = text(
          '⚠️ 风险提示：反代存在风险，可能导致账号 Antigravity 功能被封禁或封号。',
          '⚠️ Risk Warning: Reverse-proxying may cause Antigravity feature suspension or account ban.'
        );
        label.appendChild(riskLine);
      }

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('role', 'switch');
      input.setAttribute('aria-label', labels[key][settings.i18n === false ? 1 : 0]);
      input.dataset.setting = key;
      input.checked = installed && isSwitchChecked(key, settings[key]);
      input.disabled = !installed;
      input.onchange = () => save({ [key]: input.checked });

      const actionCfg = getRowActionConfig(key);
      if (actionCfg) {
        const rightWrap = document.createElement('div');
        rightWrap.className = 'suite-feature-actions';
        const cfgBtn = document.createElement('button');
        cfgBtn.type = 'button';
        cfgBtn.id = actionCfg.id;
        cfgBtn.className = 'suite-config-btn';
        cfgBtn.dataset.rowActionFor = key;
        cfgBtn.textContent = text(actionCfg.cn, actionCfg.en);
        cfgBtn.disabled = key === 'reverseProxy' ? !installed : (!installed || !isSwitchChecked(key, settings[key]));
        cfgBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          actionCfg.run();
        };
        rightWrap.append(cfgBtn, input);
        row.append(label, rightWrap);
      } else {
        row.append(label, input);
      }
      return row;
    };

    for (const key of CORE_MODULE_KEYS) coreSection.appendChild(buildSwitchRow(key, true));
    for (const key of WORKBENCH_KEYS) workbenchSection.appendChild(buildSwitchRow(key, true));
    for (const key of BACKGROUND_KEYS) backgroundSection.appendChild(buildSwitchRow(key, false));

    const transferRow = document.createElement('div');
    transferRow.className = 'suite-row agy-suite-transfer-row';
    const transferLabel = document.createElement('span');
    transferLabel.textContent = text('配置迁移与备份', 'Settings transfer & backup');
    const transferDesc = document.createElement('small');
    transferDesc.className = 'suite-description';
    transferDesc.textContent = text('只包含套件偏好与开关，不包含账号、密钥、聊天记录，也不会安装模块文件', 'Preferences and switches only. Accounts, keys and chat history are excluded. Module files are not installed');
    transferLabel.appendChild(transferDesc);
    const transferActions = document.createElement('div');
    transferActions.className = 'agy-suite-transfer-actions';
    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'agy-suite-transfer-btn';
    exportBtn.textContent = text('导出', 'Export');
    exportBtn.onclick = exportSettingsFile;
    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'agy-suite-transfer-btn';
    importBtn.textContent = text('导入', 'Import');
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'application/json,.json';
    fileInput.hidden = true;
    importBtn.onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        await importSettingsFile(file);
      } catch (error) {
        setTransferStatus(error?.message || text('设置导入失败', 'Settings import failed'), true);
      }
    };
    transferActions.append(exportBtn, importBtn, fileInput);
    transferRow.append(transferLabel, transferActions);
    backgroundSection.appendChild(transferRow);

    const skinInstalled = isModuleInstalled('skin', settings);
    for (const [key, cn, en, selectOptions] of [
      [
        'themeMode',
        '切换皮肤（白天/黑夜/跟随系统）',
        'Skin theme mode',
        [
          ['light', '☀️ 白天（羊皮纸浅色）', '☀️ Light (Warm Parchment)'],
          ['dark', '🌙 黑夜（暖炭黑深色）', '🌙 Dark (Warm Charcoal)'],
          ['system', '💻 跟随系统', '💻 Follow System'],
        ],
      ],
      [
        'replyFont',
        'AI 回复字体',
        'Reply font',
        [
          ['default', '跟随主题', 'Follow theme'],
          ['serif', '书卷衬线体', 'Serif'],
          ['sans', '现代无衬线体', 'Sans serif'],
        ],
      ],
      [
        'replySize',
        '字号',
        'Reply size',
        [
          ['small', '小', 'Small'],
          ['standard', '标准', 'Standard'],
          ['large', '大', 'Large'],
        ],
      ],
      [
        'readingWidth',
        '对话阅读宽度',
        'Reading width',
        [
          ['standard', '标准书卷（51rem）', 'Standard (51rem)'],
          ['wide', '宽屏代码（68rem）', 'Wide (68rem)'],
          ['full', '全宽画布（92%）', 'Full width (92%)'],
        ],
      ],
    ]) {
      const row = document.createElement('label');
      row.className = 'suite-row';
      if (!skinInstalled) row.dataset.uninstalled = 'true';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = text(cn, en);
      if (!skinInstalled) {
        const tag = document.createElement('span');
        tag.className = 'suite-uninstalled-tag';
        tag.textContent = text('未安装', 'Not Installed');
        labelSpan.appendChild(tag);
      }
      row.appendChild(labelSpan);
      const input = document.createElement('select');
      for (const [value, zh, english] of selectOptions) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text(zh, english);
        input.appendChild(option);
      }
      input.dataset.setting = key;
      input.value = settings[key] || (key === 'themeMode' ? 'light' : key === 'readingWidth' ? 'standard' : 'default');
      input.disabled = !skinInstalled || !settings.skin;
      input.onchange = () => save({ [key]: input.value });
      row.appendChild(input);
      appearanceSection.appendChild(row);
    }

    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    center.appendChild(status);
    syncPetDrawer(true);
    renderCenter(false);
    if (focused) center.querySelector('[data-setting="' + focused + '"]')?.focus();
  }

  function refreshUI() {
    if (disposed || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (disposed || !settings) return;
      renderCenter(false);
      mountSidebar();
    });
  }

  // ---- 统一输入框底栏单行胶囊协调器（宽屏全展 → 窄屏渐进紧凑 → 极窄 ··· 溢出菜单） ----
  const composerBar = (() => {
    let resizeObs = null;
    let observedSlot = null;
    let lastObservedSlotW = -1;
    let overflowMenu = null;
    let barSyncQueued = false;
    let lastState = { mode: 'full', overflowCount: 0, availWidth: 0 };
    const HYSTERESIS_PX = 24;
    const DEFAULT_METRICS = {
      ts: { fullW: 96, compactW: 72, priority: 3, kbd: '' },
      ch: { fullW: 92, compactW: 54, priority: 2, kbd: 'Alt+H' },
      pb: { fullW: 56, compactW: 42, priority: 4, kbd: 'Alt+B' },
      pv: { fullW: 80, compactW: 26, priority: 5, kbd: 'Alt+P' },
      acc: { fullW: 132, compactW: 72, priority: 1, kbd: '' },
    };

    function findMainComposer() {
      return (
        [...document.querySelectorAll('[data-testid="agent-input-box"]')].find((el) => !el.closest('[data-side-panel-body]')) ||
        document.querySelector('[data-testid="agent-input-box"]')
      );
    }

    function resolveRowContext(composer) {
      if (!composer) return null;
      const triggerBtn = [...composer.querySelectorAll('button[data-testid="model-selector-trigger"]')].find(
        (b) => !b.closest('#agy-suite-backdrop, #agy-command-palette-backdrop')
      );
      if (!triggerBtn) return null;
      let modelAnchor = triggerBtn;
      let flexRow = triggerBtn.parentElement;
      let cur = triggerBtn;
      while (cur && cur.parentElement && composer.contains(cur.parentElement)) {
        const parent = cur.parentElement;
        const cs = getComputedStyle(parent);
        if (cs.display && cs.display.includes('flex') && cs.flexDirection.startsWith('row') && !cs.flexDirection.includes('reverse')) {
          modelAnchor = cur;
          flexRow = parent;
          break;
        }
        cur = parent;
      }
      if (!flexRow || !composer.contains(flexRow)) return null;

      // 查找包含 flexRow 的最宽水平槽位（原生 Antigravity 为左侧 flex-1 容器，恰好避开右侧极速/语音/发送按钮）
      let slotContainer = flexRow;
      let slotBranch = null;
      let walk = flexRow;
      while (walk && walk.parentElement && walk.parentElement !== composer && composer.contains(walk.parentElement)) {
        if (Number(getComputedStyle(slotContainer).flexGrow) >= 1) break;
        const parent = walk.parentElement;
        const cs = getComputedStyle(parent);
        if (!cs.display || !cs.display.includes('flex') || !cs.flexDirection.startsWith('row')) break;
        const hasRightControls = [...parent.children].some(
          (ch) => ch !== walk && ch.querySelector?.('button[data-testid="send-button"], button[data-testid="input-cancel-button"]')
        );
        if (hasRightControls) break;
        slotBranch = walk;
        slotContainer = parent;
        walk = parent;
      }
      return { composer, triggerBtn, modelAnchor, flexRow, slotContainer, slotBranch };
    }

    function getTrailingAnchor(ctx) {
      const ch = ctx.flexRow.querySelector(':scope > .agy-ch-pill[data-agy-context-health="true"]');
      if (ch) return ch;
      const ts = ctx.flexRow.querySelector(':scope > .agy-ts-pill[data-agy-token-speed="true"]');
      if (ts) return ts;
      return ctx.modelAnchor;
    }

    function mountCapsule(hostEl, composerArg) {
      const composer = composerArg || findMainComposer();
      if (!hostEl || !composer) return false;
      const ctx = resolveRowContext(composer);
      if (!ctx) {
        if (hostEl.dataset.agyInlineBar) delete hostEl.dataset.agyInlineBar;
        if (hostEl.parentElement !== composer) composer.appendChild(hostEl);
        return false;
      }
      if (hostEl.dataset.agyInlineBar !== 'true') hostEl.dataset.agyInlineBar = 'true';
      const anchor = getTrailingAnchor(ctx);
      if (hostEl.parentElement !== ctx.flexRow || anchor.nextElementSibling !== hostEl) {
        anchor.after(hostEl);
      }
      scheduleSync();
      return true;
    }

    function closeOverflowMenu() {
      overflowMenu?.remove();
      overflowMenu = null;
      const btn = document.getElementById('agy-composer-overflow-btn');
      if (btn && btn.getAttribute('aria-expanded') !== 'false') btn.setAttribute('aria-expanded', 'false');
    }

    function describeOverflowItem(item) {
      const el = item.el;
      if (item.kind === 'ts') {
        const val = el.querySelector('.agy-ts-value')?.textContent?.trim() || '-- tok/s';
        return { icon: '⚡', label: `${text('输出测速', 'Speed')} · ${val}`, kbd: '' };
      }
      if (item.kind === 'ch') {
        const val = el.querySelector('.agy-ch-pill-text')?.textContent?.trim() || text('上下文', 'Context');
        return { icon: '🧠', label: `${text('上下文', 'Context')} · ${val}`, kbd: 'Alt+H' };
      }
      if (item.kind === 'pv') {
        return { icon: '✦', label: text('提示词库', 'Prompt Vault'), kbd: 'Alt+P' };
      }
      if (item.kind === 'pb') {
        const val = el.textContent?.trim() || '📌';
        return { icon: '📌', label: `${text('暂存匣', 'Pinboard')} ${val.replace(/^📌\s*/, '')}`, kbd: 'Alt+B' };
      }
      const val = el.querySelector('.quota-label')?.textContent?.trim() || text('账号配额', 'Account Quota');
      return { icon: '●', label: val, kbd: '' };
    }

    function openOverflowMenu(btn, hiddenItems) {
      closeOverflowMenu();
      if (!hiddenItems.length || !btn?.isConnected) return;
      btn.setAttribute('aria-expanded', 'true');
      overflowMenu = document.createElement('div');
      overflowMenu.id = 'agy-composer-overflow-menu';
      overflowMenu.setAttribute('role', 'menu');
      overflowMenu.setAttribute('data-ag-localization-skip', 'true');

      const title = document.createElement('div');
      title.className = 'agy-ov-title';
      title.textContent = text('更多输入框工具（窄屏自动收纳）', 'More composer tools');
      overflowMenu.appendChild(title);

      for (const item of hiddenItems) {
        const meta = describeOverflowItem(item);
        const rowBtn = document.createElement('button');
        rowBtn.type = 'button';
        rowBtn.setAttribute('role', 'menuitem');
        rowBtn.dataset.ovKind = item.kind;
        const main = document.createElement('span');
        main.className = 'agy-ov-main';
        main.textContent = `${meta.icon} ${meta.label}`;
        rowBtn.appendChild(main);
        if (meta.kbd) {
          const k = document.createElement('span');
          k.className = 'agy-ov-kbd';
          k.textContent = meta.kbd;
          rowBtn.appendChild(k);
        }
        rowBtn.onclick = () => {
          closeOverflowMenu();
          if (item.el?.isConnected) item.el.click();
        };
        overflowMenu.appendChild(rowBtn);
      }

      document.body.appendChild(overflowMenu);
      const r = btn.getBoundingClientRect();
      const mw = overflowMenu.offsetWidth || 228;
      overflowMenu.style.left = `${Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8))}px`;
      if (r.top > 180) {
        overflowMenu.style.bottom = `${Math.max(8, window.innerHeight - r.top + 8)}px`;
      } else {
        overflowMenu.style.top = `${Math.min(window.innerHeight - 160, r.bottom + 8)}px`;
      }
      overflowMenu.querySelector('button')?.focus();
    }

    function measureAvailableWidth(ctx) {
      const slotW = Math.round(ctx.slotContainer.getBoundingClientRect().width || ctx.slotContainer.clientWidth || 0);
      if (slotW < 120) return 9999; // 隐藏或极简测试夹具不误折叠
      let siblingUsed = 0;
      if (ctx.slotContainer !== ctx.flexRow) {
        for (const ch of ctx.slotContainer.children) {
          if (ch === ctx.slotBranch || ch.contains(ctx.flexRow)) continue;
          const r = ch.getBoundingClientRect();
          if (r.width > 0) siblingUsed += Math.ceil(r.width) + 4;
        }
      } else {
        // 同一行中排除套件自身元素后的原生兄弟（如 send-button）
        for (const ch of ctx.flexRow.children) {
          if (
            ch === ctx.modelAnchor ||
            ch.id === 'agy-account-capsule' ||
            ch.id === 'agy-prompt-capsule' ||
            ch.id === 'agy-composer-overflow-btn' ||
            ch.classList?.contains('agy-ts-pill') ||
            ch.classList?.contains('agy-ch-pill')
          ) continue;
          const r = ch.getBoundingClientRect();
          if (r.width > 0) siblingUsed += Math.ceil(r.width) + 4;
        }
      }
      // 固定预留模型选择器宽度（仅依赖外层槽宽，绝不读取被 flex 挤压后的实时 triggerBtn 宽度，根绝溢出↔展开振荡）
      const reserveModel = slotW < 420 ? 90 : 124;
      return Math.max(0, slotW - siblingUsed - reserveModel - 16);
    }

    function ensureResizeObserver(slotEl) {
      if (disposed || typeof ResizeObserver !== 'function' || !slotEl) return;
      if (observedSlot === slotEl && resizeObs) return;
      try { resizeObs?.disconnect(); } catch {}
      observedSlot = slotEl;
      lastObservedSlotW = Math.round(slotEl.getBoundingClientRect().width || 0);
      resizeObs = new ResizeObserver((entries) => {
        const w = Math.round(entries?.[0]?.contentRect?.width ?? slotEl.getBoundingClientRect().width ?? 0);
        if (lastObservedSlotW >= 0 && Math.abs(w - lastObservedSlotW) < 4) return;
        lastObservedSlotW = w;
        scheduleSync();
      });
      try { resizeObs.observe(slotEl); } catch {}
    }

    function sync(composerArg) {
      if (disposed) return lastState;
      const composer = composerArg || findMainComposer();
      const ctx = resolveRowContext(composer);
      if (!ctx) return lastState;

      ensureResizeObserver(ctx.slotContainer);

      // 确保 #agy-account-capsule 或 #agy-prompt-capsule 紧贴在缓存 / 测速胶囊右侧同一行
      const capsule =
        document.getElementById('agy-account-capsule') ||
        document.getElementById('agy-prompt-capsule');
      if (capsule && composer.contains(capsule)) {
        if (capsule.dataset.agyInlineBar !== 'true') capsule.dataset.agyInlineBar = 'true';
        const anchor = getTrailingAnchor(ctx);
        if (capsule.parentElement !== ctx.flexRow || anchor.nextElementSibling !== capsule) {
          anchor.after(capsule);
        }
      }

      // 收集本行内全部已挂载的套件胶囊
      const items = [];
      const ts = ctx.flexRow.querySelector(':scope > .agy-ts-pill[data-agy-token-speed="true"]');
      const ch = ctx.flexRow.querySelector(':scope > .agy-ch-pill[data-agy-context-health="true"]');
      const pb = capsule?.querySelector('#agy-pinboard-trigger') || null;
      const pv = capsule?.querySelector('#agy-prompt-vault-trigger') || null;
      const acc = capsule?.querySelector('#agy-account-badge') || null;
      for (const [kind, el] of [['ts', ts], ['ch', ch], ['pb', pb], ['pv', pv], ['acc', acc]]) {
        if (!el || !el.isConnected) continue;
        const def = DEFAULT_METRICS[kind];
        // 使用稳定基线宽（禁止被实时流式跳字或 flex 压缩反馈污染），杜绝胶囊边界来回跳动
        items.push({
          kind,
          el,
          priority: def.priority,
          fullW: def.fullW,
          compactW: def.compactW,
        });
      }

      const existingOv = document.getElementById('agy-composer-overflow-btn');
      if (!items.length) {
        if (ctx.flexRow.classList.contains('agy-cb-compact')) ctx.flexRow.classList.remove('agy-cb-compact');
        existingOv?.remove();
        closeOverflowMenu();
        lastState = { mode: 'full', overflowCount: 0, availWidth: 0 };
        return lastState;
      }

      const avail = measureAvailableWidth(ctx);
      const gapCost = Math.max(0, items.length - 1) * 5 + 4;
      const fullTotal = items.reduce((sum, it) => sum + it.fullW, 0) + gapCost;
      const compactTotal = items.reduce((sum, it) => sum + it.compactW, 0) + gapCost;

      // 迟滞防抖（Hysteresis）：向更宽松档位恢复时需多出 +24px 余量，彻底杜绝边界抖动
      const prevMode = lastState.mode || 'full';
      const expandToFullMargin = prevMode === 'full' ? 0 : HYSTERESIS_PX;
      const expandToCompactMargin = prevMode === 'overflow' ? HYSTERESIS_PX : 0;

      let mode = 'full';
      const hiddenItems = [];
      if (fullTotal + expandToFullMargin <= avail) {
        mode = 'full';
      } else if (compactTotal + expandToCompactMargin <= avail) {
        mode = 'compact';
      } else {
        mode = 'overflow';
        const budgetForKept = Math.max(0, avail - 48); // 预留 ··· +N 溢出按钮稳定宽度
        const byPriority = [...items].sort((a, b) => a.priority - b.priority);
        const keptSet = new Set();
        let used = 0;
        for (const it of byPriority) {
          const cost = it.compactW + (keptSet.size > 0 ? 5 : 0);
          if (used + cost <= budgetForKept) {
            keptSet.add(it);
            used += cost;
          } else {
            break;
          }
        }
        for (const it of items) {
          if (!keptSet.has(it)) hiddenItems.push(it);
        }
      }

      const wantCompact = mode !== 'full';
      if (ctx.flexRow.classList.contains('agy-cb-compact') !== wantCompact) {
        ctx.flexRow.classList.toggle('agy-cb-compact', wantCompact);
      }

      const hiddenSet = new Set(hiddenItems);
      for (const it of items) {
        const wantHide = hiddenSet.has(it);
        const isHide = it.el.dataset.agyOverflowHidden === 'true';
        if (wantHide && !isHide) it.el.dataset.agyOverflowHidden = 'true';
        else if (!wantHide && isHide) delete it.el.dataset.agyOverflowHidden;
      }

      // 若容器内全部子项均已折叠，隐藏空 capsule 避免占 2px 缝隙
      if (capsule) {
        const anyVisibleInCap = [...capsule.children].some((el) => el.dataset.agyOverflowHidden !== 'true');
        const capHidden = capsule.dataset.agyOverflowHidden === 'true';
        if (!anyVisibleInCap && !capHidden) capsule.dataset.agyOverflowHidden = 'true';
        else if (anyVisibleInCap && capHidden) delete capsule.dataset.agyOverflowHidden;
      }

      if (hiddenItems.length > 0) {
        let ovBtn = existingOv;
        if (!ovBtn) {
          ovBtn = document.createElement('button');
          ovBtn.id = 'agy-composer-overflow-btn';
          ovBtn.type = 'button';
          ovBtn.setAttribute('aria-haspopup', 'menu');
          ovBtn.setAttribute('aria-expanded', 'false');
          ovBtn.setAttribute('data-ag-localization-skip', 'true');
          ovBtn.innerHTML = '<span aria-hidden="true">···</span><span class="agy-ov-count"></span>';
        }
        const countStr = `+${hiddenItems.length}`;
        const countEl = ovBtn.querySelector('.agy-ov-count');
        if (countEl && countEl.textContent !== countStr) countEl.textContent = countStr;
        const tip = text(
          `展开被窄屏收纳的 ${hiddenItems.length} 项工具`,
          `Show ${hiddenItems.length} folded composer tool(s)`
        );
        if (ovBtn.title !== tip) ovBtn.title = tip;
        ovBtn.onclick = (e) => {
          e.stopPropagation();
          if (overflowMenu) closeOverflowMenu();
          else openOverflowMenu(ovBtn, hiddenItems);
        };
        const tail = capsule && capsule.parentElement === ctx.flexRow ? capsule : getTrailingAnchor(ctx);
        if (ovBtn.parentElement !== ctx.flexRow || tail.nextElementSibling !== ovBtn) {
          tail.after(ovBtn);
        }
      } else {
        existingOv?.remove();
        closeOverflowMenu();
      }

      lastState = { mode, overflowCount: hiddenItems.length, availWidth: avail };
      return lastState;
    }

    function scheduleSync() {
      if (disposed || barSyncQueued) return;
      barSyncQueued = true;
      requestAnimationFrame(() => {
        barSyncQueued = false;
        if (!disposed) sync();
      });
    }

    function onDocPointer(e) {
      if (overflowMenu && !overflowMenu.contains(e.target) && !e.target?.closest?.('#agy-composer-overflow-btn')) {
        closeOverflowMenu();
      }
    }
    function onDocKey(e) {
      if (e.key === 'Escape' && overflowMenu) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeOverflowMenu();
        document.getElementById('agy-composer-overflow-btn')?.focus();
      }
    }
    function onWinResize() {
      closeOverflowMenu();
      scheduleSync();
    }
    document.addEventListener('pointerdown', onDocPointer);
    document.addEventListener('keydown', onDocKey, true);
    window.addEventListener('resize', onWinResize);
    window.addEventListener('agy-composer-capsules-sync', scheduleSync);

    function cleanup() {
      try { resizeObs?.disconnect(); } catch {}
      resizeObs = null;
      observedSlot = null;
      closeOverflowMenu();
      document.removeEventListener('pointerdown', onDocPointer);
      document.removeEventListener('keydown', onDocKey, true);
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('agy-composer-capsules-sync', scheduleSync);
      document.getElementById('agy-composer-overflow-btn')?.remove();
      document.querySelectorAll('.agy-cb-compact').forEach((el) => el.classList.remove('agy-cb-compact'));
      document.querySelectorAll('[data-agy-overflow-hidden="true"]').forEach((el) => delete el.dataset.agyOverflowHidden);
    }

    return { mountCapsule, sync, scheduleSync, closeOverflowMenu, getState: () => ({ ...lastState }), cleanup };
  })();
  window.__agyComposerBar = composerBar;

  const observer = new MutationObserver(() => {
    refreshUI();
    composerBar.scheduleSync();
  });
  observer.observe(document.body || document.documentElement, { childList: true, subtree: true });

  async function refresh() {
    if (disposed || saving) return;
    try {
      const pendingKeys = Object.keys(localAppearancePending);
      if (pendingKeys.length > 0) {
        const toSync = { ...localAppearancePending };
        const synced = await request(toSync);
        if (disposed) return;
        for (const k of pendingKeys) {
          if (localAppearancePending[k] === toSync[k]) delete localAppearancePending[k];
        }
        if (statusNetworkError) {
          statusError = false;
          statusNetworkError = false;
          statusMessage = text('已重连后台并自动同步外观设置', 'Reconnected and synced appearance settings');
        }
        const merged = Object.keys(localAppearancePending).length ? { ...synced, ...localAppearancePending } : synced;
        apply(merged);
        renderCenter(false);
        return;
      }
      const remote = await request();
      if (disposed || saving) return;
      if (statusNetworkError) {
        statusError = false;
        statusNetworkError = false;
        statusMessage = '';
        renderCenter(false);
      }
      const merged = Object.keys(localAppearancePending).length ? { ...remote, ...localAppearancePending } : remote;
      apply(merged);
    } catch (error) {
      if (!settings) console.warn('[Suite]', error.message);
    }
  }

  if (window.__agySuiteInitialSettings) {
    const initial = window.__agySuiteInitialSettings;
    delete window.__agySuiteInitialSettings;
    apply(initial);
  }
  poll = setInterval(refresh, 5000);
  refresh();
  document.addEventListener('keydown', onKey);

  window.__agySuite = { apply, save, getSettings: () => settings, refresh, openCenter, closeCenter, isSaving: () => saving };
  window.__agySuiteCleanup = () => {
    disposed = true;
    observer.disconnect();
    clearInterval(poll);
    document.removeEventListener('keydown', onKey);
    for (const key of [
      'i18n',
      'accounts',
      'api',
      'skin',
      'geminiPet',
      'reverseProxy',
      'outline',
      'prompts',
      'pinboard',
      'sidePreview',
      'tokenSpeed',
      'tokenStats',
      'historySearch',
      'contextHealth',
      'notifier',
      'networkDoctor',
      'commandPalette',
    ]) {
      try {
        cleanupModule(key);
      } catch {}
    }
    document.getElementById('agy-claude-skin')?.remove();
    document.getElementById('agy-suite-typography')?.remove();
    style.remove();
    document.getElementById('agy-suite-center')?.remove();
    document.getElementById('agy-suite-backdrop')?.remove();
    document.getElementById('agy-suite-sidebar-button')?.remove();
    document.getElementById('agy-suite-sidebar-tools')?.remove();
    composerBar.cleanup();
    delete window.__agyComposerBar;
    delete window.__agySuite;
  };
})();
