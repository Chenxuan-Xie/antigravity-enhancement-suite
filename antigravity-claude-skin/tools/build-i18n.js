const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('node:crypto');

const skinRoot = path.resolve(__dirname, '..');
const suiteRoot = path.resolve(skinRoot, '..');
const i18nDir = path.join(skinRoot, 'i18n');
const dictsDir = path.join(i18nDir, 'dicts');
const repoEnginePath = path.join(skinRoot, 'i18n-repo', 'localization_engine.js');
const engineTemplatePath = path.join(i18nDir, 'engine-template.js');
const outputI18nJsPath = path.join(i18nDir, 'claude-cn-i18n.js');
const overlayDictPath = path.join(dictsDir, 'v2.22.0_overlay.json');

let suiteModules = null;
try {
  suiteModules = require(path.join(suiteRoot, 'suite', 'modules.cjs'));
} catch (_) {}

function normalizeText(text) {
  if (!text) return '';
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\u2026/g, '...')
    .replace(/’/g, "'")
    .replace(/‘/g, "'")
    .replace(/“/g, '"')
    .replace(/”/g, '"');
}

function parseCliModules(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i] || '');
    if (arg === '--modules' && argv[i + 1] !== undefined) {
      return argv[i + 1];
    }
    if (arg.startsWith('--modules=')) {
      return arg.slice('--modules='.length);
    }
  }
  return undefined;
}

function resolveTargetModules(rawModules) {
  if (rawModules === undefined || rawModules === null || rawModules === '') {
    // 默认全量打包，100% 兼容既有 CI、verify-ui.mjs 与无参构建调用
    return suiteModules ? new Set(suiteModules.MODULE_IDS) : null;
  }
  if (suiteModules) {
    const sel = suiteModules.resolveModuleSelection(rawModules);
    return new Set(sel.modules);
  }
  if (rawModules === 'none') return new Set();
  const list = Array.isArray(rawModules)
    ? rawModules
    : String(rawModules).split(',').map((s) => s.trim()).filter(Boolean);
  return new Set(list);
}

// Ensure v2.22.0 custom overlay dictionary exists for any newest Antigravity 2.22+ strings
function ensureOverlayDict() {
  fs.mkdirSync(dictsDir, { recursive: true });
  const defaultOverlay = {
    "Ask anything, @ to mention, / for workflows": "输入任何问题，输入 @ 提及上下文，输入 / 调用技能与工作流",
    "Ask anything...": "输入任何问题...",
    "Type a message...": "输入消息...",
    "Running command": "正在运行命令",
    "Ran command": "已运行命令",
    "Thought Process": "思考过程",
    "Thinking...": "正在思考...",
    "Proceed": "继续执行",
    "Good response": "回答得好",
    "Bad response": "回答不佳",
    "Copy response": "复制回复",
    "Edit message": "编辑消息",
    "Rerun from here": "从此处重新运行"
  };
  if (!fs.existsSync(overlayDictPath)) {
    fs.writeFileSync(overlayDictPath, JSON.stringify(defaultOverlay, null, 2) + '\n', 'utf8');
  } else {
    try {
      const existing = JSON.parse(fs.readFileSync(overlayDictPath, 'utf8'));
      const merged = Object.assign({}, defaultOverlay, existing);
      fs.writeFileSync(overlayDictPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
    } catch (_) {}
  }
}

// Extract and persist the engine template from i18n-repo/localization_engine.js if not yet saved
function ensureEngineTemplate() {
  if (!fs.existsSync(engineTemplatePath) && fs.existsSync(repoEnginePath)) {
    const src = fs.readFileSync(repoEnginePath, 'utf8');
    const startMarker = 'const jsSource = `${SIGNATURE_START}';
    const endMarker = 'return jsSource.replace("DICT_PLACEHOLDER", dictJson).replace("REPLACEMENT_ENTRIES_PLACEHOLDER", entriesJson);';
    const sIdx = src.indexOf(startMarker);
    const eIdx = src.indexOf(endMarker);
    if (sIdx === -1 || eIdx === -1) {
      throw new Error('Could not locate generateJs template markers in localization_engine.js');
    }
    const rawSlice = src.slice(sIdx, eIdx + endMarker.length);
    const moduleCode = `"use strict";
const SIGNATURE_START = "'__ANTIGRAVITY_CHINESE_LOCALIZATION_START__';";
const SIGNATURE_END = "'__ANTIGRAVITY_CHINESE_LOCALIZATION_END__';";
function buildRendererScript(dictJson, entriesJson) {
  ${rawSlice}
}
module.exports = { buildRendererScript };
`;
    fs.writeFileSync(engineTemplatePath, moduleCode, 'utf8');
  }
}

// 后加载的文件优先：旧版 v2.21.1 快照优先级最低，让新同步的上游词典覆盖它；
// 套件自有 overlay 始终最高。
function dictPriority(file) {
  if (file === 'v2.21.1.json') return 0;
  if (file === 'v2.22.0_overlay.json') return 3;
  return 1;
}

function loadDictionary() {
  const totalMap = {};
  if (fs.existsSync(dictsDir)) {
    const files = fs.readdirSync(dictsDir).filter(f => f.endsWith('.json'))
      .sort((a, b) => dictPriority(a) - dictPriority(b) || a.localeCompare(b));
    for (const file of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(dictsDir, file), 'utf8'));
        for (const [k, v] of Object.entries(data)) {
          const normK = normalizeText(k);
          if (normK) totalMap[normK] = v;
        }
      } catch (e) {
        console.warn('[i18n] Warning reading dict', file, e.message);
      }
    }
  }
  delete totalMap[normalizeText('Antigravity')];
  return totalMap;
}

function buildI18nBundle(options = {}) {
  const rawModules = options.modules !== undefined
    ? options.modules
    : (parseCliModules() ?? (process.env.AGY_BUILD_MODULES || undefined));
  const selectedSet = resolveTargetModules(rawModules);
  const has = (id) => selectedSet === null || selectedSet.has(id);

  let js = 'window.__agySuiteModules={};';
  let dictCount = 0;

  if (has('i18n')) {
    ensureOverlayDict();
    ensureEngineTemplate();
    if (fs.existsSync(engineTemplatePath)) {
      const { buildRendererScript } = require(engineTemplatePath);
      const fullDict = loadDictionary();
      dictCount = Object.keys(fullDict).length;
      // 仅序列化长度 > 20 的长句进入 longEntries，剔除冗余短词条目（与 engine-template.js 运行时阈值完全一致）
      const longEntries = Object.entries(fullDict)
        .filter(([k]) => k.length > 20)
        .sort((a, b) => b[0].length - a[0].length);

      let i18nJs = buildRendererScript(JSON.stringify(fullDict), JSON.stringify(longEntries));

      i18nJs = i18nJs.replace(
        'const translatedValues = new WeakMap();',
        `if (typeof window !== 'undefined' && typeof window.__agyCnI18nCleanup === 'function') {
        try { window.__agyCnI18nCleanup(); } catch (_) {}
    }
    const translatedValues = new WeakMap();
    const origTextValues = (typeof window !== 'undefined' && window.__agyCnOrigTextValues) || new Map();
    const origAttrValues = (typeof window !== 'undefined' && window.__agyCnOrigAttrValues) || new Map();
    if (typeof window !== 'undefined') {
        window.__agyCnOrigTextValues = origTextValues;
        window.__agyCnOrigAttrValues = origAttrValues;
    }
    function recordOrigText(node) {
        if (node && (!origTextValues.has(node) || translatedValues.get(node) !== node.nodeValue)) {
            origTextValues.set(node, node.nodeValue);
        }
    }
    function recordOrigAttr(el, attr) {
        if (!el || !attr) return;
        let attrMap = origAttrValues.get(el);
        if (!attrMap) {
            attrMap = new Map();
            origAttrValues.set(el, attrMap);
        }
        if (!attrMap.has(attr)) {
            attrMap.set(attr, el.getAttribute(attr));
        }
    }`
      );

      i18nJs = i18nJs.replace(
        `function replaceTextNode(node, value) {
        if (!node) return false;
        translatedValues.set(node, value);
        if (node.nodeValue === value) return false;
        node.nodeValue = value;
        return true;
    }`,
        `function replaceTextNode(node, value) {
        if (!node) return false;
        recordOrigText(node);
        translatedValues.set(node, value);
        if (node.nodeValue === value) return false;
        node.nodeValue = value;
        return true;
    }`
      );

      i18nJs = i18nJs.replace(
        `if (newVal !== originalVal) {
                    translatedValues.set(node, newVal);
                    node.nodeValue = newVal;
                }`,
        `if (newVal !== originalVal) {
                    recordOrigText(node);
                    translatedValues.set(node, newVal);
                    node.nodeValue = newVal;
                }`
      );

      i18nJs = i18nJs.replace(
        /if \(target && target !== value\) node\.setAttribute\(attr, target\);/g,
        'if (target && target !== value) { recordOrigAttr(node, attr); node.setAttribute(attr, target); }'
      );
      i18nJs = i18nJs.replace(
        /if \(target && target !== v\) node\.setAttribute\(attr, target\);/g,
        'if (target && target !== v) { recordOrigAttr(node, attr); node.setAttribute(attr, target); }'
      );
      i18nJs = i18nJs.replace(
        /if \(searchingTrans && searchingTrans !== v\) \{\s*node\.setAttribute\(attr, searchingTrans\);/g,
        'if (searchingTrans && searchingTrans !== v) { recordOrigAttr(node, attr); node.setAttribute(attr, searchingTrans);'
      );

      i18nJs = i18nJs.replace(
        `if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startEngine);
    } else {
        startEngine();
    }
    window.addEventListener('load', startEngine);`,
        `if (typeof window !== 'undefined') {
        window.__agyCnI18nActive = true;
        window.__agyCnRetranslate = () => {
            try { translateNode(document.body || document.documentElement); } catch (_) {}
        };
        window.__agyCnI18nCleanup = () => {
            try { observer.disconnect(); } catch (_) {}
            document.removeEventListener('DOMContentLoaded', startEngine);
            window.removeEventListener('load', startEngine);
            try { Element.prototype.attachShadow = origAttachShadow; } catch (_) {}
            window.__agyCnI18nActive = false;
        };
        window.__agyCnRestore = () => {
            try {
                if (window.__agyCnI18nCleanup) window.__agyCnI18nCleanup();
                for (const [node, origVal] of origTextValues.entries()) {
                    try {
                        if (node && node.nodeValue !== origVal) {
                            node.nodeValue = origVal;
                        }
                    } catch (_) {}
                }
                origTextValues.clear();
                for (const [el, attrMap] of origAttrValues.entries()) {
                    try {
                        for (const [attr, origVal] of attrMap.entries()) {
                            if (origVal !== null && origVal !== undefined) {
                                el.setAttribute(attr, origVal);
                            }
                        }
                    } catch (_) {}
                }
                origAttrValues.clear();
            } catch (_) {}
        };
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startEngine);
    } else {
        startEngine();
    }
    window.addEventListener('load', startEngine);`
      );

      i18nJs = i18nJs.replace('function mountClaudeStartPageHero() {', 'function mountClaudeStartPageHero() { return;');
      js = `window.__agySuiteModules={i18n:function(){\n${i18nJs}\n}};`;
    }
  }

  // Helper to register an optional module cleanly into window.__agySuiteModules
  const appendModule = (id, filePaths) => {
    const sources = [];
    for (const rel of filePaths) {
      const full = path.join(suiteRoot, rel);
      if (fs.existsSync(full)) sources.push(fs.readFileSync(full, 'utf8'));
    }
    if (!sources.length) return false;
    js += `\nwindow.__agySuiteModules.${id}=function(){\n${sources.join('\n')}\n};`;
    return true;
  };

  // Modules are definitions, not unconditional side effects.
  if (has('accounts')) {
    appendModule('accounts', [
      'antigravity-account-switcher/core/settings-injector.js',
      'antigravity-account-switcher/core/quota-badge.js',
    ]);
  }

  if (has('api')) {
    const presetsPath = path.join(suiteRoot, 'antigravity-model-switcher', 'core', 'provider-presets.json');
    if (fs.existsSync(presetsPath)) {
      js += `\nwindow.__agyProviderPresets=${fs.readFileSync(presetsPath, 'utf8')};\n`;
    }
    appendModule('api', ['antigravity-model-switcher/core/chat-injector.js']);
  }

  if (has('skin')) {
    const themeCssPath = path.join(skinRoot, 'claude-theme.css');
    if (fs.existsSync(themeCssPath)) {
      js += `\nwindow.__agySuiteTheme=${JSON.stringify(fs.readFileSync(themeCssPath, 'utf8'))};\n`;
    }
    appendModule('skin', ['antigravity-claude-skin/src/theme-switcher.js']);
  }

  if (has('geminiPet')) {
    appendModule('geminiPet', ['antigravity-gemini-pet/core/pet-widget.js']);
  }

  if (has('outline')) {
    appendModule('outline', ['suite/conversation-tools.js']);
  }

  if (has('prompts') || has('secretShield')) {
    appendModule('prompts', ['suite/prompt-vault.js']);
  }

  if (has('pinboard')) {
    appendModule('pinboard', ['suite/pinboard.js']);
  }

  if (has('sidePreview')) {
    appendModule('sidePreview', ['suite/side-preview.js']);
  }

  if (has('tokenSpeed')) {
    appendModule('tokenSpeed', ['suite/token-speed.js']);
  }

  if (has('tokenStats')) {
    appendModule('tokenStats', ['suite/token-stats.js']);
  }

  if (has('historySearch')) {
    appendModule('historySearch', ['suite/history-search.js']);
  }

  if (has('contextHealth')) {
    appendModule('contextHealth', ['suite/context-health.js']);
  }

  if (has('notifier')) {
    appendModule('notifier', ['suite/notifier.js']);
  }

  if (has('networkDoctor')) {
    appendModule('networkDoctor', ['suite/network-doctor.js']);
  }

  const hasReverseProxyPanel = has('reverseProxy') && appendModule('reverseProxy', ['antigravity-reverse-proxy/core/proxy-panel.js']);
  const hasCommandPalette = has('commandPalette') && appendModule('commandPalette', ['suite/command-palette.js']);

  // 控制中心核心底座（必须先执行，其顶层 __agySuiteCleanup() 会在旧实例上先清理再挂载新模块）
  js += '\n' + fs.readFileSync(path.join(suiteRoot, 'suite', 'control-center.js'), 'utf8');

  // 严格保持 e0936c4 顺序：反代面板与命令面板在 control-center.js 之后按需就绪，
  // 避免被 control-center 顶部初始清理误杀，同时尊重模块开关与 installedModules 边界。
  if (hasReverseProxyPanel) {
    js += `\nif(!window.__agyReverseProxy&&window.__agySuiteModules?.reverseProxy&&(!Array.isArray(window.__agySuiteSettings?.installedModules)||window.__agySuiteSettings.installedModules.includes('reverseProxy'))){window.__agySuiteModules.reverseProxy();}\n`;
  }
  if (hasCommandPalette) {
    js += `\nif(!window.__agyCommandPalette&&window.__agySuiteSettings?.commandPalette!==false&&window.__agySuiteModules?.commandPalette&&(!Array.isArray(window.__agySuiteSettings?.installedModules)||window.__agySuiteSettings.installedModules.includes('commandPalette'))){window.__agySuiteModules.commandPalette();}\n`;
  }

  const bundleId = crypto.createHash('sha256').update(js).digest('hex');
  js = `(()=>{if(window.__agyRendererBundleId===${JSON.stringify(bundleId)}&&window.__agySuite)return;if(window.__AGY_MODEL_SWITCHER?.getState().isSendingCustomChat)return;\n${js}\nwindow.__agyRendererBundleId=${JSON.stringify(bundleId)};})();`;

  // Verify syntax with vm.Script
  new vm.Script(js);

  if (options.dryRun) {
    return {
      code: js,
      bytes: Buffer.byteLength(js, 'utf8'),
      dictCount,
      bundleId,
      modules: selectedSet ? [...selectedSet] : null,
    };
  }

  const outPath = options.outputPath ? path.resolve(options.outputPath) : outputI18nJsPath;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, js, 'utf8');
  console.log('[i18n] Built ' + path.basename(outPath) + ' (' + (Buffer.byteLength(js, 'utf8') / 1024).toFixed(1) + ' KB, ' + dictCount + ' dictionary entries)');
  return outPath;
}

if (require.main === module && process.env.AGY_BUILD_I18N_NO_AUTO !== '1') {
  buildI18nBundle();
}

module.exports = { buildI18nBundle, parseCliModules, resolveTargetModules };
