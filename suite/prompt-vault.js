(() => {
  window.__agyPromptVaultCleanup?.();
  const API = 'http://127.0.0.1:19823/api/suite/prompts';
  const CACHE_KEY = '__agy_suite_prompts_cache__';
  let disposed = false;
  let prompts = [];
  let selectedId = null;
  let editingItem = null; // null | { id?, title, category, pinned, content }
  let searchQuery = '';
  let activeCategory = 'all';
  let varValues = {};
  let statusNotice = '';
  let statusError = false;
  let returnFocus = null;
  let scheduled = false;
  let scheduleTimer = null;
  let isSearchComposing = false;
  let lastFocusedComposer = null;
  let bypassedSecretSignature = '';
  let draftSaveTimer = null;
  const DRAFTS_KEY = '__agy_composer_drafts__';

  const SECRET_RULES = [
    { label: 'Anthropic API Key', re: /\bsk-ant-api\d{2}-[A-Za-z0-9_-]{24,}\b/g },
    { label: 'OpenAI / Relay Secret Key', re: /\bsk-(?:proj-|svcacct-|live-)?[A-Za-z0-9_-]{32,}\b/g },
    { label: 'GitHub Token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{35,}\b/g },
    { label: 'Google API Key', re: /\bAIzaSy[A-Za-z0-9_-]{33}\b/g },
    { label: 'AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/g },
    { label: 'Google OAuth Refresh Token', re: /\b1\/\/0[A-Za-z0-9_-]{40,}\b/g },
    { label: 'PEM Private Key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----|$)/g }
  ];

  function isDummyToken(tok) {
    return /example|fixture|dummy|placeholder|sample/i.test(tok) || /(.)\1{9,}/.test(tok);
  }

  function detectSecrets(rawText) {
    const src = String(rawText || '');
    if (src.length < 16) return [];
    const found = [];
    for (const rule of SECRET_RULES) {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(src))) {
        if (!isDummyToken(m[0])) {
          found.push({ label: rule.label, match: m[0] });
          break;
        }
      }
    }
    return found;
  }

  function redactSecrets(rawText) {
    let out = String(rawText || '');
    for (const rule of SECRET_RULES) {
      rule.re.lastIndex = 0;
      out = out.replace(rule.re, tok => isDummyToken(tok) ? tok : '[REDACTED_SECRET]');
    }
    return out;
  }

  function getDrafts() {
    try {
      const arr = JSON.parse(sessionStorage.getItem(DRAFTS_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function getActiveConversationId(el = null) {
    if (window.__agySuiteCore?.getActiveConversationId) {
      try {
        const coreId = window.__agySuiteCore.getActiveConversationId(el);
        if (coreId) return coreId;
      } catch {}
    }
    const target = el || lastFocusedComposer || resolveComposerBox();
    const paneId = target?.closest?.('[data-cascade-id]')?.getAttribute('data-cascade-id')
      || document.querySelector('[data-cascade-id]')?.getAttribute('data-cascade-id');
    if (paneId) return paneId;
    return location.pathname.match(/\/c\/([^/?#]+)/)?.[1] || 'home';
  }

  function saveDraftSnapshot(rawText, el = null) {
    const clean = String(rawText || '').trim();
    if (clean.length < 12 || detectSecrets(clean).length > 0) return;
    const convId = getActiveConversationId(el);
    const title = clean.replace(/\s+/g, ' ').slice(0, 44);
    const list = getDrafts().filter(d => d.convId !== convId && d.content !== clean);
    list.unshift({
      id: 'draft-' + convId,
      convId,
      title: `🕒 ${title}`,
      category: '__drafts__',
      content: clean,
      updatedAt: Date.now()
    });
    try {
      sessionStorage.setItem(DRAFTS_KEY, JSON.stringify(list.slice(0, 8)));
    } catch {}
  }

  const FALLBACK_PROMPTS = [
    {
      id: 'builtin-root-cause',
      title: '🔬 深度根因排查与最小修复',
      category: '调试',
      pinned: true,
      content: '我遇到了以下异常 / 问题现象：\n{{问题现象或报错日志}}\n\n相关模块或上下文：{{涉及模块或文件:自动检索相关代码}}\n\n请按以下步骤处理：\n1. 先定位真实根因（给出调用链与代码行号依据），不要猜测或只做表面兜底；\n2. 设计最小侵入且无副作用的修复方案；\n3. 修改后运行并补充针对该边界场景的回归验证。'
    },
    {
      id: 'builtin-arch-design',
      title: '🏛️ 模块架构设计与边界评审',
      category: '工程',
      pinned: true,
      content: '请帮我设计并实现 **{{功能或模块名称}}**：\n- 核心目标：{{核心业务或技术目标}}\n- 关键约束：{{性能与兼容约束:保持现有接口向后兼容，零冗余依赖}}\n\n请先梳理数据流、状态边界与异常恢复策略，确认无架构隐患后直接完成高质量实现与测试。'
    },
    {
      id: 'builtin-research-pilot',
      title: '📐 算法 / 论文核心创新点提炼',
      category: '科研',
      pinned: true,
      content: '围绕课题 **{{研究课题或赛题方向}}**，结合当前代码库与实验基线：\n- 现有瓶颈：{{基线方法痛点}}\n- 目标场景：{{实验平台或评价指标}}\n\n请从第一性原理出发，提炼 2~3 个机制自洽、可消融验证、具备强差异化的核心创新点，并给出最小可行先导实验（Pilot）验证路径。'
    }
  ];

  const text = (cn, en) => window.__agySuiteSettings?.i18n === false ? en : cn;

  const style = document.createElement('style');
  style.id = 'agy-prompt-vault-style';
  style.setAttribute('data-ag-localization-skip', 'true');
  style.textContent = `
    #agy-account-capsule { gap: 6px; flex-wrap: wrap; }
    #agy-prompt-capsule {
      display: flex; align-items: center; justify-content: flex-end; align-self: flex-end;
      flex: 0 0 auto; flex-wrap: wrap; margin: 4px 12px 8px; gap: 6px; max-width: 100%;
    }
    #agy-prompt-vault-trigger {
      display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; width: auto !important;
      border: 1px solid var(--border, #8883); border-radius: 999px; padding: 5px 10px; margin: 0;
      background: transparent; color: inherit; font: 12px system-ui, sans-serif; cursor: pointer;
      transition: background 0.15s, border-color 0.15s, color 0.15s; user-select: none;
    }
    #agy-prompt-vault-trigger:hover, #agy-prompt-vault-trigger:focus-visible {
      background: #8882; border-color: #D97757; outline: none;
    }
    #agy-prompt-vault-trigger .agy-pv-spark { color: #D97757; font-size: 12px; line-height: 1; }
    #agy-prompt-vault-backdrop {
      position: fixed; inset: 0; z-index: 10024; background: var(--scrim, rgba(15, 14, 13, 0.42));
      backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 20px;
    }
    #agy-prompt-vault {
      width: min(860px, 100%); height: min(600px, calc(100vh - 40px));
      display: grid; grid-template-columns: 290px 1fr;
      border-radius: 20px; border: 1px solid var(--border, rgba(20, 20, 19, 0.12));
      background: var(--background, #FAF9F5); color: var(--foreground, #141413);
      box-shadow: 0 28px 90px rgba(0, 0, 0, 0.24); overflow: hidden;
      font: 13px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      animation: agyPvPop 0.18s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    body.theme-dark #agy-prompt-vault, html.dark #agy-prompt-vault {
      background: #22211F; border-color: rgba(236, 233, 226, 0.12);
      box-shadow: 0 32px 100px rgba(0, 0, 0, 0.62);
    }
    @keyframes agyPvPop {
      from { opacity: 0; transform: translateY(6px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .agy-pv-left {
      display: flex; flex-direction: column; border-right: 1px solid var(--border, rgba(128, 128, 128, 0.16));
      background: var(--sidebar, #F0EEE6); min-height: 0;
    }
    body.theme-dark .agy-pv-left, html.dark .agy-pv-left { background: #191817; }
    .agy-pv-left-head { padding: 14px 14px 10px; display: flex; flex-direction: column; gap: 9px; }
    .agy-pv-brand {
      display: flex; align-items: center; justify-content: space-between; font-size: 14.5px; font-weight: 600;
    }
    .agy-pv-search {
      width: 100%; box-sizing: border-box; padding: 7px 10px; border-radius: 9px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.22));
      background: var(--card, #FFFFFF); color: inherit; font: 12px system-ui, sans-serif; outline: none;
    }
    body.theme-dark .agy-pv-search, html.dark .agy-pv-search { background: #252422; }
    .agy-pv-search:focus { border-color: #D97757; }
    .agy-pv-cats { display: flex; gap: 5px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
    .agy-pv-cat {
      border: 1px solid var(--border, rgba(128, 128, 128, 0.2)); background: transparent; color: inherit;
      padding: 3px 9px; border-radius: 999px; font: 500 11px system-ui, sans-serif; cursor: pointer;
      white-space: nowrap; opacity: 0.75; transition: all 0.14s;
    }
    .agy-pv-cat[data-active="true"] {
      background: #D97757; border-color: #D97757; color: #FFFFFF; opacity: 1; font-weight: 600;
    }
    .agy-pv-list { flex: 1; overflow-y: auto; padding: 6px 10px; display: flex; flex-direction: column; gap: 5px; }
    .agy-pv-card {
      padding: 9px 11px; border-radius: 10px; border: 1px solid transparent;
      background: transparent; color: inherit; text-align: left; cursor: pointer;
      display: flex; flex-direction: column; gap: 4px; transition: all 0.14s;
    }
    .agy-pv-card:hover { background: rgba(128, 128, 128, 0.09); }
    .agy-pv-card[data-selected="true"] {
      background: var(--card, #FFFFFF); border-color: rgba(217, 119, 87, 0.5);
      box-shadow: 0 2px 8px rgba(20, 20, 19, 0.05);
    }
    body.theme-dark .agy-pv-card[data-selected="true"], html.dark .agy-pv-card[data-selected="true"] {
      background: #2A2926; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
    }
    .agy-pv-card-title { font-size: 12.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .agy-pv-card-meta { display: flex; align-items: center; gap: 6px; font-size: 10.5px; opacity: 0.62; }
    .agy-pv-left-foot {
      padding: 10px 12px; border-top: 1px solid var(--border, rgba(128, 128, 128, 0.16));
      display: flex; gap: 6px;
    }
    .agy-pv-right { display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 16px 20px; gap: 12px; }
    .agy-pv-right-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .agy-pv-detail-title { font-size: 16px; font-weight: 600; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .agy-pv-head-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .agy-pv-btn {
      padding: 6px 11px; border-radius: 8px; border: 1px solid var(--border, rgba(128, 128, 128, 0.25));
      background: transparent; color: inherit; font: 500 12px system-ui, sans-serif; cursor: pointer;
      transition: all 0.14s; white-space: nowrap;
    }
    .agy-pv-btn:hover { border-color: #D97757; color: #D97757; }
    .agy-pv-btn.primary { background: #D97757; border-color: #D97757; color: #FFFFFF; font-weight: 600; }
    .agy-pv-btn.primary:hover { background: #C46344; border-color: #C46344; color: #FFFFFF; }
    .agy-pv-vars {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 9px;
      padding: 11px 13px; border-radius: 12px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.18));
      background: var(--muted, rgba(128, 128, 128, 0.06));
      max-height: 175px; overflow-y: auto;
    }
    .agy-pv-var-field { display: flex; flex-direction: column; gap: 4px; }
    .agy-pv-var-label { font-size: 11px; font-weight: 600; color: #D97757; }
    .agy-pv-input, .agy-pv-textarea {
      width: 100%; box-sizing: border-box; padding: 6px 9px; border-radius: 7px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.25));
      background: var(--card, #FFFFFF); color: inherit; font: 12.5px/1.45 system-ui, sans-serif; outline: none;
    }
    body.theme-dark .agy-pv-input, body.theme-dark .agy-pv-textarea, html.dark .agy-pv-input, html.dark .agy-pv-textarea {
      background: #1B1A18;
    }
    .agy-pv-input:focus, .agy-pv-textarea:focus { border-color: #D97757; }
    .agy-pv-preview-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 5px; }
    .agy-pv-section-label { font-size: 11px; font-weight: 600; opacity: 0.58; letter-spacing: 0.04em; }
    #agy-pv-preview {
      flex: 1; overflow-y: auto; margin: 0; padding: 12px 14px; border-radius: 12px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.16));
      background: var(--card, #FDFCF9); font: 12.5px/1.62 var(--claude-font-sans, system-ui, sans-serif);
      white-space: pre-wrap; word-break: break-word;
    }
    body.theme-dark #agy-pv-preview, html.dark #agy-pv-preview { background: #1B1A18; }
    .agy-pv-foot {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding-top: 8px; border-top: 1px solid var(--border, rgba(128, 128, 128, 0.14));
    }
    .agy-pv-status { font-size: 11.5px; opacity: 0.75; min-height: 16px; }
    .agy-pv-status[data-error="true"] { color: #C94038; opacity: 1; }
    .agy-pv-foot-btns { display: flex; gap: 8px; align-items: center; }
    #agy-secret-shield-banner {
      margin: 0 0 8px; padding: 10px 13px; border-radius: 12px;
      border: 1px solid rgba(201, 64, 56, 0.42);
      background: var(--background, #FAF9F5); color: var(--foreground, #141413);
      box-shadow: 0 8px 26px rgba(201, 64, 56, 0.14);
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      font: 500 12px/1.45 system-ui, sans-serif;
    }
    body.theme-dark #agy-secret-shield-banner, html.dark #agy-secret-shield-banner {
      background: #282322; color: #ECE9E2; border-color: rgba(224, 90, 82, 0.48);
    }
    .agy-ss-actions { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .agy-ss-actions button {
      border: 1px solid var(--border, rgba(128, 128, 128, 0.28));
      background: transparent; color: inherit; border-radius: 7px; padding: 4px 10px;
      font: 500 11.5px system-ui, sans-serif; cursor: pointer;
    }
    .agy-ss-actions button.primary {
      background: #D97757; border-color: #D97757; color: #FFFFFF; font-weight: 600;
    }
    @media (max-width: 700px) {
      #agy-prompt-vault { grid-template-columns: 1fr; height: calc(100vh - 24px); }
      .agy-pv-left { max-height: 200px; border-right: 0; border-bottom: 1px solid var(--border, #8883); }
    }
  `;
  document.head.appendChild(style);

  function loadCachedPrompts() {
    try {
      const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch {}
    return [...FALLBACK_PROMPTS];
  }

  function saveCachedPrompts(list) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(list));
    } catch {}
  }

  function parseVariables(content) {
    const seen = new Map();
    const regex = /\{\{\s*([^}:]+?)(?::([^}]*))?\s*\}\}/g;
    let m;
    while ((m = regex.exec(String(content || '')))) {
      const name = m[1].trim();
      const defaultValue = m[2] !== undefined ? m[2].trim() : '';
      if (name && !seen.has(name)) seen.set(name, { name, defaultValue });
    }
    return [...seen.values()];
  }

  function composePrompt(content, values = {}) {
    return String(content || '').replace(/\{\{\s*([^}:]+?)(?::([^}]*))?\s*\}\}/g, (_, rawName, rawDef) => {
      const name = rawName.trim();
      const def = rawDef !== undefined ? rawDef.trim() : '';
      const provided = values[name];
      if (provided !== undefined && String(provided).trim() !== '') return String(provided);
      if (def !== '') return def;
      return `{{${name}}}`;
    });
  }

  async function apiCall(body) {
    const res = await fetch(API, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw Error(data.error || 'Prompts service unavailable');
    return data.prompts;
  }

  async function refresh() {
    const prevSig = JSON.stringify(prompts);
    try {
      prompts = await apiCall();
      saveCachedPrompts(prompts);
    } catch {
      if (!prompts.length) prompts = loadCachedPrompts();
    }
    if (!selectedId || !prompts.some(p => p.id === selectedId)) {
      selectedId = prompts[0]?.id || null;
    }
    const modal = document.getElementById('agy-prompt-vault');
    const focusedInput = modal?.querySelector('input:focus, textarea:focus');
    const editingVarOrForm = Boolean(focusedInput && !focusedInput.classList.contains('agy-pv-search'));
    if (modal && !editingItem && !editingVarOrForm && !isSearchComposing && JSON.stringify(prompts) !== prevSig) {
      renderModal();
    }
    return prompts;
  }

  function resolveComposerBox(explicitBox = null) {
    if (explicitBox && explicitBox.isConnected) return explicitBox;
    if (lastFocusedComposer && lastFocusedComposer.isConnected) return lastFocusedComposer;
    return [...document.querySelectorAll('[data-testid="agent-input-box"]')].find(el => !el.closest('[data-side-panel-body]')) ||
      document.querySelector('[data-testid="agent-input-box"]');
  }

  function insertIntoComposer(value, { append = false, composerBox = null } = {}) {
    const box = resolveComposerBox(composerBox);
    const editor = box?.querySelector('[data-lexical-editor="true"]');
    if (!editor || !value) return false;

    const currentText = (editor.textContent || '').trim();
    const targetText = append && currentText ? `${currentText}\n\n${value}` : value;

    const lex = editor.__lexicalEditor;
    let updatedViaLex = false;
    if (lex && typeof lex.update === 'function') {
      try {
        lex.update(() => {
          const st = lex._pendingEditorState || lex.getEditorState?.();
          if (!st?._nodeMap) return;
          const textNodes = [];
          for (const [, node] of st._nodeMap.entries()) {
            if (node && node.__type === 'text' && typeof node.setTextContent === 'function') {
              textNodes.push(node);
            }
          }
          if (textNodes.length === 1) {
            textNodes[0].setTextContent(targetText);
            updatedViaLex = true;
          } else if (textNodes.length > 1) {
            for (let i = 1; i < textNodes.length; i++) {
              if (typeof textNodes[i].remove === 'function') textNodes[i].remove();
              else textNodes[i].setTextContent('');
            }
            textNodes[0].setTextContent(targetText);
            updatedViaLex = true;
          } else if (!append) {
            const root = st._nodeMap.get('root');
            root?.getWritable?.()?.clear?.();
          }
        }, { discrete: true });
      } catch {}
    }

    if (!updatedViaLex) {
      editor.focus();
      let execWorked = false;
      try {
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(editor);
        if (append && currentText) range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        execWorked = document.execCommand('insertText', false, append && currentText ? `\n\n${value}` : value);
      } catch {}
      if (!execWorked || !(editor.textContent || '').includes(value.slice(0, 12))) {
        editor.textContent = targetText;
        editor.dispatchEvent(new InputEvent('input', { bubbles: true, data: targetText }));
      }
    }

    editor.focus();
    return true;
  }

  function setStatus(msg, isErr = false) {
    statusNotice = msg;
    statusError = isErr;
    const el = document.querySelector('#agy-prompt-vault .agy-pv-status');
    if (el) {
      el.textContent = msg;
      el.dataset.error = String(isErr);
    }
  }

  function close() {
    document.getElementById('agy-prompt-vault-backdrop')?.remove();
    editingItem = null;
    returnFocus?.focus?.();
    returnFocus = null;
  }

  async function open(draft = null) {
    if (disposed || window.__agySuiteSettings?.prompts === false) return;
    if (!prompts.length) prompts = loadCachedPrompts();
    if (!selectedId && prompts[0]) selectedId = prompts[0].id;
    if (draft && typeof draft === 'object' && draft.content) {
      editingItem = {
        title: String(draft.title || '').trim().slice(0, 60),
        category: String(draft.category || text('摘录', 'Saved')).trim(),
        pinned: true,
        content: String(draft.content || '').trim()
      };
    }
    if (!document.getElementById('agy-prompt-vault-backdrop')) {
      returnFocus = document.activeElement;
      const backdrop = document.createElement('div');
      backdrop.id = 'agy-prompt-vault-backdrop';
      backdrop.setAttribute('data-ag-localization-skip', 'true');
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) close();
      });
      document.body.appendChild(backdrop);
    }
    renderModal();
    if (editingItem) document.getElementById('agy-pv-edit-title')?.focus();
    else document.querySelector('#agy-prompt-vault .agy-pv-search')?.focus();
    refresh();
  }

  function updatePreviewOnly() {
    const active = prompts.find(p => p.id === selectedId);
    const preview = document.getElementById('agy-pv-preview');
    if (active && preview) {
      preview.textContent = composePrompt(active.content, varValues);
    }
  }

  function ensureModalShell(backdrop) {
    let modal = document.getElementById('agy-prompt-vault');
    if (modal && modal._agyRefs) return modal;
    if (modal) modal.remove();

    modal = document.createElement('section');
    modal.id = 'agy-prompt-vault';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', text('提示词灵感库', 'Prompt Vault'));

    const left = document.createElement('div');
    left.className = 'agy-pv-left';
    const leftHead = document.createElement('div');
    leftHead.className = 'agy-pv-left-head';
    const brand = document.createElement('div');
    brand.className = 'agy-pv-brand';
    const brandTitle = document.createElement('span');
    brandTitle.style.cssText = 'display:flex;align-items:center;gap:6px';
    const brandStar = document.createElement('span');
    brandStar.style.color = '#D97757';
    brandStar.textContent = '✦';
    const brandLabel = document.createElement('span');
    brandTitle.append(brandStar, brandLabel);

    const closeTop = document.createElement('button');
    closeTop.type = 'button';
    closeTop.className = 'agy-pv-btn';
    closeTop.style.padding = '2px 8px';
    closeTop.textContent = '×';
    closeTop.onclick = close;
    brand.append(brandTitle, closeTop);

    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'agy-pv-search';
    search.value = searchQuery;
    search.addEventListener('compositionstart', () => {
      isSearchComposing = true;
    });
    search.addEventListener('compositionend', () => {
      isSearchComposing = false;
      searchQuery = search.value;
      renderModalContent(modal);
    });
    search.addEventListener('input', e => {
      if (isSearchComposing || e.isComposing) return;
      searchQuery = search.value;
      renderModalContent(modal);
    });

    const catsRow = document.createElement('div');
    catsRow.className = 'agy-pv-cats';
    leftHead.append(brand, search, catsRow);

    const list = document.createElement('div');
    list.className = 'agy-pv-list';

    const leftFoot = document.createElement('div');
    leftFoot.className = 'agy-pv-left-foot';
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.id = 'agy-pv-new-btn';
    addBtn.className = 'agy-pv-btn primary';
    addBtn.style.flex = '1';
    addBtn.onclick = () => {
      editingItem = { title: '', category: text('工程', 'Engineering'), pinned: true, content: '' };
      renderModal();
      document.getElementById('agy-pv-edit-title')?.focus();
    };
    const importFileInput = document.createElement('input');
    importFileInput.type = 'file';
    importFileInput.accept = '.json,application/json';
    importFileInput.style.display = 'none';
    importFileInput.onchange = async () => {
      const f = importFileInput.files?.[0];
      if (!f) return;
      try {
        const count = await importPromptsJson(await f.text());
        setStatus(text(`✓ 成功导入 ${count} 个模板`, `✓ Imported ${count} templates`));
        renderModal();
      } catch (err) {
        setStatus(err.message || String(err), true);
      } finally {
        importFileInput.value = '';
      }
    };
    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.id = 'agy-pv-import-btn';
    importBtn.className = 'agy-pv-btn';
    importBtn.onclick = () => importFileInput.click();

    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'agy-pv-btn';
    exportBtn.onclick = async () => {
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(JSON.stringify(prompts, null, 2));
        setStatus(text('✓ 已复制模板库 JSON 到剪贴板', '✓ Copied templates JSON to clipboard'));
      } catch {
        setStatus(text('复制失败，请检查剪贴板权限', 'Copy failed — check clipboard permissions'), true);
      }
    };
    leftFoot.append(addBtn, importBtn, exportBtn, importFileInput);
    left.append(leftHead, list, leftFoot);

    const right = document.createElement('div');
    right.className = 'agy-pv-right';

    modal.append(left, right);
    modal._agyRefs = { brandLabel, closeTop, search, catsRow, list, addBtn, importBtn, exportBtn, right };
    backdrop.appendChild(modal);
    return modal;
  }

  function renderModalContent(modal) {
    if (!modal || !modal._agyRefs) return;
    const { brandLabel, closeTop, search, catsRow, list, addBtn, importBtn, exportBtn, right } = modal._agyRefs;

    modal.setAttribute('aria-label', text('提示词灵感库', 'Prompt Vault'));
    brandLabel.textContent = text('提示词灵感库', 'Prompt Vault');
    closeTop.setAttribute('aria-label', text('关闭', 'Close'));
    search.placeholder = text('搜索模板标题或内容…', 'Search templates…');
    if (document.activeElement !== search && search.value !== searchQuery) {
      search.value = searchQuery;
    }
    addBtn.textContent = text('+ 新建模板', '+ New Template');
    importBtn.title = text('从 JSON 文件导入提示词模板包', 'Import templates from JSON file');
    importBtn.textContent = text('导入', 'Import');
    exportBtn.title = text('复制全部模板 JSON 备份', 'Copy all templates as JSON');
    exportBtn.textContent = text('导出', 'Export');

    const savedDrafts = getDrafts();
    const categories = ['all', 'pinned', ...(savedDrafts.length ? ['__drafts__'] : []), ...new Set(prompts.map(p => p.category).filter(Boolean))];
    catsRow.replaceChildren();
    for (const cat of categories) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'agy-pv-cat';
      chip.dataset.active = String(activeCategory === cat);
      chip.textContent = cat === 'all'
        ? text('全部', 'All')
        : cat === 'pinned'
          ? text('★ 置顶', '★ Pinned')
          : cat === '__drafts__'
            ? text(`🕒 草稿 (${savedDrafts.length})`, `🕒 Drafts (${savedDrafts.length})`)
            : cat;
      chip.onclick = () => {
        activeCategory = cat;
        if (cat === '__drafts__' && savedDrafts[0]) selectedId = savedDrafts[0].id;
        else if (cat !== '__drafts__' && String(selectedId || '').startsWith('draft-')) selectedId = prompts[0]?.id || null;
        renderModalContent(modal);
      };
      catsRow.appendChild(chip);
    }

    const q = searchQuery.trim().toLowerCase();
    const sourcePool = activeCategory === '__drafts__' ? savedDrafts : prompts;
    const filtered = sourcePool.filter(p => {
      if (activeCategory === 'pinned' && !p.pinned) return false;
      if (activeCategory !== 'all' && activeCategory !== 'pinned' && activeCategory !== '__drafts__' && p.category !== activeCategory) return false;
      if (!q) return true;
      return p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q);
    });

    list.replaceChildren();
    for (const item of filtered) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'agy-pv-card';
      btn.dataset.promptId = item.id;
      btn.dataset.selected = String(!editingItem && item.id === selectedId);
      const isDraft = item.category === '__drafts__';
      const varsCount = isDraft ? 0 : parseVariables(item.content).length;
      const t = document.createElement('div');
      t.className = 'agy-pv-card-title';
      t.textContent = (item.pinned ? '★ ' : '') + item.title;
      const meta = document.createElement('div');
      meta.className = 'agy-pv-card-meta';
      meta.textContent = isDraft
        ? text('未发送草稿快照', 'Unsent composer draft')
        : `${item.category || text('通用', 'General')}${varsCount ? ` · ${varsCount} ${text('个参数', 'vars')}` : ''}`;
      btn.append(t, meta);
      btn.onclick = () => {
        editingItem = null;
        selectedId = item.id;
        varValues = {};
        renderModalContent(modal);
      };
      list.appendChild(btn);
    }

    right.replaceChildren();

    if (editingItem) {
      const head = document.createElement('div');
      head.className = 'agy-pv-right-head';
      const h3 = document.createElement('h3');
      h3.className = 'agy-pv-detail-title';
      h3.textContent = editingItem.id ? text('编辑提示词模板', 'Edit Template') : text('新建提示词模板', 'Create Template');
      head.appendChild(h3);

      const form = document.createElement('div');
      form.style.cssText = 'display:flex;flex-direction:column;gap:10px;flex:1;min-height:0';
      const row1 = document.createElement('div');
      row1.style.cssText = 'display:grid;grid-template-columns:1fr 140px auto;gap:8px;align-items:center';
      const titleInput = document.createElement('input');
      titleInput.id = 'agy-pv-edit-title';
      titleInput.className = 'agy-pv-input';
      titleInput.maxLength = 80;
      titleInput.placeholder = text('模板标题（例如：🚀 接口契约审查）', 'Template title');
      titleInput.value = editingItem.title;
      titleInput.oninput = () => { editingItem.title = titleInput.value; };
      const catInput = document.createElement('input');
      catInput.id = 'agy-pv-edit-category';
      catInput.className = 'agy-pv-input';
      catInput.maxLength = 24;
      catInput.placeholder = text('分类', 'Category');
      catInput.value = editingItem.category;
      catInput.oninput = () => { editingItem.category = catInput.value; };
      const pinWrap = document.createElement('label');
      pinWrap.style.cssText = 'display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;white-space:nowrap';
      const pinCheck = document.createElement('input');
      pinCheck.type = 'checkbox';
      pinCheck.id = 'agy-pv-edit-pinned';
      pinCheck.checked = Boolean(editingItem.pinned);
      pinCheck.onchange = () => { editingItem.pinned = pinCheck.checked; };
      pinWrap.append(pinCheck, document.createTextNode(text('置顶', 'Pin')));
      row1.append(titleInput, catInput, pinWrap);

      const helperRow = document.createElement('div');
      helperRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
      const hint = document.createElement('span');
      hint.className = 'agy-pv-section-label';
      hint.textContent = text('支持 {{变量名}} 或 {{变量名:默认值}} 动态参数占位符', 'Use {{variable}} or {{variable:default}} placeholders');
      const insertTokenBtn = document.createElement('button');
      insertTokenBtn.type = 'button';
      insertTokenBtn.className = 'agy-pv-btn';
      insertTokenBtn.style.padding = '3px 8px';
      insertTokenBtn.textContent = text('+ 插入 {{参数}}', '+ Insert {{var}}');
      helperRow.append(hint, insertTokenBtn);

      const contentArea = document.createElement('textarea');
      contentArea.id = 'agy-pv-edit-content';
      contentArea.className = 'agy-pv-textarea';
      contentArea.style.cssText = 'flex:1;resize:none;min-height:180px';
      contentArea.placeholder = text('输入提示词模板内容，例如：\n请针对 {{目标模块}} 进行审查，重点关注 {{关注维度:并发安全与边界条件}}。', 'Enter prompt template content…');
      contentArea.value = editingItem.content;
      contentArea.oninput = () => { editingItem.content = contentArea.value; };
      insertTokenBtn.onclick = () => {
        const token = '{{参数名:默认值}}';
        const start = contentArea.selectionStart ?? contentArea.value.length;
        contentArea.value = contentArea.value.slice(0, start) + token + contentArea.value.slice(contentArea.selectionEnd ?? start);
        editingItem.content = contentArea.value;
        contentArea.focus();
      };
      form.append(row1, helperRow, contentArea);

      const foot = document.createElement('div');
      foot.className = 'agy-pv-foot';
      const status = document.createElement('div');
      status.className = 'agy-pv-status';
      status.textContent = statusNotice;
      status.dataset.error = String(statusError);
      const btns = document.createElement('div');
      btns.className = 'agy-pv-foot-btns';
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'agy-pv-btn';
      cancelBtn.textContent = text('取消', 'Cancel');
      cancelBtn.onclick = () => {
        editingItem = null;
        setStatus('');
        renderModalContent(modal);
      };
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.id = 'agy-pv-save-btn';
      saveBtn.className = 'agy-pv-btn primary';
      saveBtn.textContent = text('保存模板', 'Save Template');
      saveBtn.onclick = async () => {
        const nextItem = {
          id: editingItem.id,
          title: titleInput.value.trim(),
          category: catInput.value.trim() || text('通用', 'General'),
          pinned: pinCheck.checked,
          content: contentArea.value.trim()
        };
        if (!nextItem.title || !nextItem.content) {
          setStatus(text('请填写模板标题与内容', 'Title and content are required'), true);
          return;
        }
        try {
          prompts = await apiCall({ action: 'upsert', prompt: nextItem });
          saveCachedPrompts(prompts);
          const saved = (nextItem.id ? prompts.find(p => p.id === nextItem.id) : null)
            || prompts.find(p => p.title === nextItem.title && p.content === nextItem.content)
            || prompts[0];
          selectedId = saved?.id || null;
          editingItem = null;
          varValues = {};
          setStatus(text('✓ 模板已保存', '✓ Template saved'));
          renderModalContent(modal);
        } catch (err) {
          setStatus(err.message, true);
        }
      };
      btns.append(cancelBtn, saveBtn);
      foot.append(status, btns);
      right.append(head, form, foot);
    } else {
      const active = sourcePool.find(p => p.id === selectedId) || filtered[0];
      if (!active) {
        const empty = document.createElement('div');
        empty.style.cssText = 'margin:auto;opacity:0.55;text-align:center';
        empty.textContent = text('选择左侧模板或点击「+ 新建模板」', 'Select or create a prompt template');
        right.appendChild(empty);
      } else {
        const isDraftItem = active.category === '__drafts__';
        selectedId = active.id;
        const head = document.createElement('div');
        head.className = 'agy-pv-right-head';
        const h3 = document.createElement('h3');
        h3.className = 'agy-pv-detail-title';
        h3.textContent = active.title;
        const actions = document.createElement('div');
        actions.className = 'agy-pv-head-actions';
        if (!isDraftItem) {
          const pinBtn = document.createElement('button');
          pinBtn.type = 'button';
          pinBtn.className = 'agy-pv-btn';
          pinBtn.textContent = active.pinned ? text('★ 已置顶', '★ Pinned') : text('☆ 置顶', '☆ Pin');
          pinBtn.onclick = async () => {
            try {
              prompts = await apiCall({ action: 'upsert', prompt: { ...active, pinned: !active.pinned } });
              saveCachedPrompts(prompts);
              renderModalContent(modal);
            } catch (err) {
              setStatus(err.message, true);
            }
          };
          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'agy-pv-btn';
          editBtn.textContent = text('✎ 编辑', '✎ Edit');
          editBtn.onclick = () => {
            editingItem = { ...active };
            renderModalContent(modal);
          };
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.id = 'agy-pv-delete-btn';
          delBtn.className = 'agy-pv-btn';
          delBtn.textContent = text('🗑 删除', '🗑 Delete');
          delBtn.onclick = async () => {
            try {
              prompts = await apiCall({ action: 'delete', id: active.id });
              saveCachedPrompts(prompts);
              selectedId = prompts[0]?.id || null;
              varValues = {};
              setStatus(text('已删除模板', 'Template deleted'));
              renderModalContent(modal);
            } catch (err) {
              setStatus(err.message, true);
            }
          };
          actions.append(pinBtn, editBtn, delBtn);
        }
        head.append(h3, actions);
        right.appendChild(head);

        const vars = isDraftItem ? [] : parseVariables(active.content);
        if (vars.length > 0) {
          const varsBox = document.createElement('div');
          varsBox.className = 'agy-pv-vars';
          for (const v of vars) {
            const field = document.createElement('label');
            field.className = 'agy-pv-var-field';
            const lbl = document.createElement('span');
            lbl.className = 'agy-pv-var-label';
            lbl.textContent = v.name;
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.className = 'agy-pv-input';
            inp.dataset.promptVar = v.name;
            inp.placeholder = v.defaultValue || text(`输入 ${v.name}…`, `Enter ${v.name}…`);
            inp.value = varValues[v.name] ?? '';
            inp.oninput = () => {
              varValues[v.name] = inp.value;
              updatePreviewOnly();
            };
            inp.onkeydown = e => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                if (insertIntoComposer(composePrompt(active.content, varValues), { append: false })) close();
              }
            };
            field.append(lbl, inp);
            varsBox.appendChild(field);
          }
          right.appendChild(varsBox);
        }

        const previewWrap = document.createElement('div');
        previewWrap.className = 'agy-pv-preview-wrap';
        const pLabel = document.createElement('span');
        pLabel.className = 'agy-pv-section-label';
        pLabel.textContent = text('实时合成预览（Ctrl+Enter 直接填入输入框）', 'LIVE PREVIEW (Ctrl+Enter to insert)');
        const preview = document.createElement('pre');
        preview.id = 'agy-pv-preview';
        preview.textContent = composePrompt(active.content, varValues);
        previewWrap.append(pLabel, preview);
        right.appendChild(previewWrap);

        const foot = document.createElement('div');
        foot.className = 'agy-pv-foot';
        const status = document.createElement('div');
        status.className = 'agy-pv-status';
        status.textContent = statusNotice;
        status.dataset.error = String(statusError);
        const btns = document.createElement('div');
        btns.className = 'agy-pv-foot-btns';
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.id = 'agy-pv-copy';
        copyBtn.className = 'agy-pv-btn';
        copyBtn.textContent = text('📋 复制', '📋 Copy');
        copyBtn.onclick = async () => {
          try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(composePrompt(active.content, varValues));
            setStatus(text('✓ 已复制到剪贴板', '✓ Copied to clipboard'));
          } catch {
            setStatus(text('复制失败，请检查剪贴板权限', 'Copy failed — check clipboard permissions'), true);
          }
        };
        const appendBtn = document.createElement('button');
        appendBtn.type = 'button';
        appendBtn.id = 'agy-pv-append';
        appendBtn.className = 'agy-pv-btn';
        appendBtn.textContent = text('+ 追加末尾', '+ Append');
        appendBtn.onclick = () => {
          if (insertIntoComposer(composePrompt(active.content, varValues), { append: true })) close();
        };
        const insertBtn = document.createElement('button');
        insertBtn.type = 'button';
        insertBtn.id = 'agy-pv-insert';
        insertBtn.className = 'agy-pv-btn primary';
        insertBtn.textContent = text('↵ 填入输入框', '↵ Insert into Composer');
        insertBtn.onclick = () => {
          if (insertIntoComposer(composePrompt(active.content, varValues), { append: false })) close();
        };
        btns.append(copyBtn, appendBtn, insertBtn);
        foot.append(status, btns);
        right.appendChild(foot);
      }
    }
  }

  function renderModal() {
    const backdrop = document.getElementById('agy-prompt-vault-backdrop');
    if (!backdrop) return;
    const modal = ensureModalShell(backdrop);
    renderModalContent(modal);
  }

  function renderTrigger() {
    if (disposed) return;
    if (window.__agySuiteSettings?.secretShield === false) {
      document.getElementById('agy-secret-shield-banner')?.remove();
    }
    if (window.__agySuiteSettings?.prompts === false) {
      document.getElementById('agy-prompt-vault-trigger')?.remove();
      const host = document.getElementById('agy-prompt-capsule');
      if (host && host.children.length === 0) host.remove();
      close();
      window.__agyComposerBar?.scheduleSync?.();
      return;
    }
    const composer = [...document.querySelectorAll('[data-testid="agent-input-box"]')].find(el => !el.closest('[data-side-panel-body]')) ||
      document.querySelector('[data-testid="agent-input-box"]');
    if (!composer) return;

    let btn = document.getElementById('agy-prompt-vault-trigger');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'agy-prompt-vault-trigger';
      btn.type = 'button';
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('data-ag-localization-skip', 'true');
      btn.innerHTML = '<span class="agy-pv-spark" aria-hidden="true">✦</span><span class="agy-pv-label"></span>';
      btn.onclick = () => open();
    }
    const labelText = text('提示词库', 'Prompts');
    const lbl = btn.querySelector('.agy-pv-label');
    if (lbl.textContent !== labelText) lbl.textContent = labelText;
    btn.title = text('打开提示词灵感库与 {{参数}} 模板（Alt+P）', 'Open Prompt Vault & {{variable}} templates (Alt+P)');

    const accountCapsule = document.getElementById('agy-account-capsule');
    if (accountCapsule && composer.contains(accountCapsule)) {
      const oldHost = document.getElementById('agy-prompt-capsule');
      if (oldHost) {
        const pinBtn = document.getElementById('agy-pinboard-trigger');
        if (pinBtn && pinBtn.parentElement === oldHost) accountCapsule.insertBefore(pinBtn, accountCapsule.firstChild);
        if (oldHost.children.length === 0) oldHost.remove();
      }
      if (btn.parentElement !== accountCapsule) {
        const badge = document.getElementById('agy-account-badge');
        accountCapsule.insertBefore(btn, badge || null);
      }
      window.__agyComposerBar?.mountCapsule?.(accountCapsule, composer);
    } else {
      let host = document.getElementById('agy-prompt-capsule');
      if (!host) {
        host = document.createElement('div');
        host.id = 'agy-prompt-capsule';
        host.setAttribute('data-ag-localization-skip', 'true');
      }
      if (!window.__agyComposerBar?.mountCapsule?.(host, composer) && host.parentElement !== composer) composer.appendChild(host);
      if (btn.parentElement !== host) host.appendChild(btn);
    }
    window.__agyComposerBar?.scheduleSync?.();
  }

  function scheduleRender(immediate = false) {
    if (disposed) return;
    if (immediate) {
      if (scheduleTimer) {
        clearTimeout(scheduleTimer);
        scheduleTimer = null;
      }
      scheduled = false;
      renderTrigger();
      return;
    }
    if (scheduled || scheduleTimer) return;
    scheduleTimer = setTimeout(() => {
      scheduleTimer = null;
      if (disposed) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        renderTrigger();
      });
    }, 120);
  }

  function showSecretShieldBanner(composerBox, rawText, hits, resumeSend) {
    document.getElementById('agy-secret-shield-banner')?.remove();
    const banner = document.createElement('div');
    banner.id = 'agy-secret-shield-banner';
    banner.setAttribute('role', 'alert');
    banner.setAttribute('data-ag-localization-skip', 'true');

    const msg = document.createElement('span');
    const labels = [...new Set(hits.map(h => h.label))].join(', ');
    msg.textContent = text(
      `🛡️ 检测到疑似真实密钥 (${labels})，已暂停发送以防泄露`,
      `🛡️ Detected potential live secret (${labels}) — paused before sending`
    );

    const acts = document.createElement('div');
    acts.className = 'agy-ss-actions';

    const redactBtn = document.createElement('button');
    redactBtn.type = 'button';
    redactBtn.id = 'agy-secret-redact-btn';
    redactBtn.className = 'primary';
    redactBtn.textContent = text('✂️ 一键脱敏替换', '✂️ Redact Secrets');
    redactBtn.onclick = () => {
      banner.remove();
      insertIntoComposer(redactSecrets(rawText), { append: false, composerBox });
    };

    const allowBtn = document.createElement('button');
    allowBtn.type = 'button';
    allowBtn.id = 'agy-secret-allow-btn';
    allowBtn.textContent = text('仍然发送', 'Send Anyway');
    allowBtn.onclick = () => {
      banner.remove();
      bypassedSecretSignature = rawText;
      resumeSend?.();
    };

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.id = 'agy-secret-cancel-btn';
    cancelBtn.textContent = text('取消', 'Cancel');
    cancelBtn.onclick = () => banner.remove();

    acts.append(redactBtn, allowBtn, cancelBtn);
    banner.append(msg, acts);
    composerBox.insertBefore(banner, composerBox.firstChild);
  }

  function onFocusIn(e) {
    const box = e.target?.closest?.('[data-testid="agent-input-box"]');
    if (box) lastFocusedComposer = box;
  }

  function onComposerInput(e) {
    if (disposed || window.__agySuiteSettings?.prompts === false) return;
    const editor = e.target?.closest?.('[data-testid="agent-input-box"] [data-lexical-editor="true"]');
    if (!editor) return;
    clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(() => {
      if (!disposed && window.__agySuiteSettings?.prompts !== false) {
        saveDraftSnapshot(editor.textContent || '', editor);
      }
    }, 650);
  }

  function checkSecretBeforeSend(e, composerBox, triggerSubmit) {
    if (disposed || window.__agySuiteSettings?.secretShield === false || !composerBox) return false;
    const editor = composerBox.querySelector('[data-lexical-editor="true"]');
    if (!editor) return false;
    const rawText = (editor.textContent || '').trim();
    if (!rawText) return false;
    if (bypassedSecretSignature === rawText) {
      bypassedSecretSignature = '';
      return false;
    }
    const hits = detectSecrets(rawText);
    if (!hits.length) return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    showSecretShieldBanner(composerBox, rawText, hits, triggerSubmit);
    return true;
  }

  const SEND_BTN_SEL = 'button[data-testid="send-button"], button[aria-label="Send message"], button[aria-label="发送消息"], button[data-tooltip-id*="send-button-send"]';
  const HIGHER_OVERLAY_SEL = '#agy-mermaid-lightbox, .agy-ms-image-preview-overlay, #agy-command-palette-backdrop, #agy-account-menu, #agy-network-doctor-backdrop, #agy-history-search-backdrop, #agy-notifier-backdrop, #agy-pinboard-backdrop, #agy-context-health-backdrop';

  function onCaptureClick(e) {
    const sendBtn = e.target?.closest?.(SEND_BTN_SEL);
    if (!sendBtn) return;
    const box = sendBtn.closest('[data-testid="agent-input-box"]');
    checkSecretBeforeSend(e, box, () => sendBtn.click());
  }

  function onCaptureKeyDown(e) {
    if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    const editor = e.target?.closest?.('[data-testid="agent-input-box"] [data-lexical-editor="true"]');
    if (!editor) return;
    if (document.querySelector('[role="listbox"], .lexical-typeahead-menu')) return;
    const box = editor.closest('[data-testid="agent-input-box"]');
    checkSecretBeforeSend(e, box, () => {
      box?.querySelector(SEND_BTN_SEL)?.click();
    });
  }

  function onKeyDown(e) {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'p' || e.code === 'KeyP')) {
      if (window.__agySuiteSettings?.prompts === false) return;
      e.preventDefault();
      if (document.getElementById('agy-prompt-vault-backdrop')) close();
      else open();
    } else if (document.getElementById('agy-prompt-vault-backdrop')) {
      if (e.key === 'Escape') {
        if (document.querySelector(HIGHER_OVERLAY_SEL)) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        close();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (editingItem) document.getElementById('agy-pv-save-btn')?.click();
        else document.getElementById('agy-pv-insert')?.click();
      }
    }
  }

  const onImmediateSync = () => scheduleRender(true);
  const observer = new MutationObserver(mutations => {
    for (const m of mutations) {
      if (m.target?.closest?.('#agy-prompt-vault-backdrop, #agy-secret-shield-banner')) continue;
      scheduleRender();
      break;
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('agy-suite-settings-updated', onImmediateSync);
  window.addEventListener('agy-composer-capsules-sync', onImmediateSync);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('input', onComposerInput, true);
  window.addEventListener('click', onCaptureClick, true);
  window.addEventListener('keydown', onCaptureKeyDown, true);
  document.addEventListener('keydown', onKeyDown);
  renderTrigger();

  async function importPromptsJson(rawJson) {
    let parsed;
    try {
      parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    } catch {
      throw new Error(text('JSON 格式无效', 'Invalid JSON format'));
    }
    const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.prompts) ? parsed.prompts : []);
    const valid = items.filter(it => it && typeof it.title === 'string' && it.title.trim() && typeof it.content === 'string' && it.content.trim());
    if (!valid.length) throw new Error(text('未找到有效的模板条目', 'No valid templates found'));
    const normalized = valid.slice(0, 50).map(it => ({
      id: typeof it.id === 'string' && it.id.trim() ? it.id.trim() : undefined,
      title: it.title.trim().slice(0, 80),
      category: typeof it.category === 'string' && it.category.trim() ? it.category.trim().slice(0, 24) : text('导入', 'Imported'),
      pinned: Boolean(it.pinned),
      content: it.content.trim()
    }));
    let latest = prompts;
    try {
      latest = await apiCall({ action: 'import', prompts: normalized });
    } catch {
      for (const item of normalized) {
        latest = await apiCall({ action: 'upsert', prompt: item });
      }
    }
    prompts = latest;
    saveCachedPrompts(prompts);
    if (!selectedId && prompts[0]) selectedId = prompts[0].id;
    return normalized.length;
  }

  window.__agySuiteCore = Object.assign(window.__agySuiteCore || {}, {
    insertIntoComposer
  });

  window.__agyPromptVault = {
    open,
    openWithDraft: draft => open(draft),
    close,
    refresh,
    importPromptsJson,
    detectSecrets,
    redactSecrets,
    checkSecretBeforeSend,
    saveDraftSnapshot,
    getDrafts,
    getPrompts: () => prompts.length ? prompts : loadCachedPrompts(),
    parseVariables,
    composePrompt,
    insertIntoComposer
  };

  window.__agyPromptVaultCleanup = () => {
    disposed = true;
    clearTimeout(draftSaveTimer);
    if (scheduleTimer) {
      clearTimeout(scheduleTimer);
      scheduleTimer = null;
    }
    observer.disconnect();
    window.removeEventListener('agy-suite-settings-updated', onImmediateSync);
    window.removeEventListener('agy-composer-capsules-sync', onImmediateSync);
    document.removeEventListener('focusin', onFocusIn);
    document.removeEventListener('input', onComposerInput, true);
    window.removeEventListener('click', onCaptureClick, true);
    window.removeEventListener('keydown', onCaptureKeyDown, true);
    document.removeEventListener('keydown', onKeyDown);
    document.getElementById('agy-prompt-vault-trigger')?.remove();
    const host = document.getElementById('agy-prompt-capsule');
    if (host && host.children.length === 0) host.remove();
    document.getElementById('agy-prompt-vault-backdrop')?.remove();
    document.getElementById('agy-secret-shield-banner')?.remove();
    style.remove();
    if (window.__agySuiteCore?.insertIntoComposer === insertIntoComposer) {
      delete window.__agySuiteCore.insertIntoComposer;
    }
    delete window.__agyPromptVault;
  };
})();
