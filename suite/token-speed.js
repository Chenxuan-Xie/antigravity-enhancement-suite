(() => {
  window.__agyTokenSpeedCleanup?.();

  const STORAGE_KEY = '__agy_token_speed_v1__';
  const MAX_CONVERSATIONS = 40;
  const ACTIVE_GAP_LIMIT_MS = 1500;
  const PAUSE_RESUME_QUANTUM_MS = 180;
  const MIN_LIVE_ACTIVE_MS = 300;
  const MIN_DOM_COMMIT_MS = 100;
  const MAX_SHORT_WINDOW_TOK_PER_SEC = 500;
  const SKIP_I18N_ATTR = 'data-ag-localization-skip';

  let disposed = false;
  let scheduled = false;
  let store = loadStore();
  let popoverEl = null;
  let popoverConvId = null;
  let popoverAnchor = null;
  let pendingHomeSession = null;

  const paneSessions = new WeakMap();
  const relayConvSessions = new Map();
  const knownComposers = new Set();
  const pendingCommitTimers = new Set();

  function pruneDisconnectedComposers() {
    for (const c of knownComposers) {
      if (!c?.isConnected) knownComposers.delete(c);
    }
  }

  const text = (cn, en) => window.__agySuiteSettings?.i18n === false ? en : cn;

  const style = document.createElement('style');
  style.id = 'agy-token-speed-style';
  style.setAttribute(SKIP_I18N_ATTR, 'true');
  style.textContent = `
    body button.agy-ts-pill[data-agy-token-speed="true"] {
      display: inline-flex !important;
      align-items: center !important;
      gap: 5px !important;
      flex: 0 0 auto !important;
      height: 24px !important;
      min-height: 24px !important;
      width: auto !important;
      max-width: 156px !important;
      margin: 0 2px !important;
      padding: 0 9px !important;
      border-radius: 999px !important;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.22)) !important;
      background: rgba(128, 128, 128, 0.06) !important;
      color: var(--muted-foreground, #6E6A61) !important;
      font: 500 11px/1 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
      font-variant-numeric: tabular-nums !important;
      white-space: nowrap !important;
      cursor: pointer !important;
      user-select: none !important;
      vertical-align: middle !important;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.15s ease !important;
    }
    body.theme-dark button.agy-ts-pill[data-agy-token-speed="true"],
    html.dark button.agy-ts-pill[data-agy-token-speed="true"] {
      background: rgba(255, 255, 255, 0.05) !important;
      color: #B4AFA6 !important;
      border-color: rgba(236, 233, 226, 0.14) !important;
    }
    body button.agy-ts-pill[data-agy-token-speed="true"]:hover,
    body button.agy-ts-pill[data-agy-token-speed="true"]:focus-visible,
    body button.agy-ts-pill[data-agy-token-speed="true"][aria-expanded="true"] {
      background: rgba(217, 119, 87, 0.1) !important;
      border-color: rgba(217, 119, 87, 0.45) !important;
      color: #D97757 !important;
      outline: none !important;
    }
    body button.agy-ts-pill[data-agy-token-speed="true"][data-live="true"] {
      background: rgba(217, 119, 87, 0.12) !important;
      border-color: rgba(217, 119, 87, 0.5) !important;
      color: #C65D3B !important;
    }
    body.theme-dark button.agy-ts-pill[data-agy-token-speed="true"][data-live="true"],
    html.dark button.agy-ts-pill[data-agy-token-speed="true"][data-live="true"] {
      color: #EA8B6C !important;
    }
    .agy-ts-dot {
      width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0;
      background: #9A958C; transition: background 0.15s ease;
    }
    button.agy-ts-pill[data-tier="fast"] .agy-ts-dot { background: #3E8E5A; }
    button.agy-ts-pill[data-tier="normal"] .agy-ts-dot { background: #D97757; }
    button.agy-ts-pill[data-tier="slow"] .agy-ts-dot { background: #C9563C; }
    button.agy-ts-pill[data-live="true"] .agy-ts-dot {
      background: #D97757;
      animation: agyTsPulse 1s ease-in-out infinite;
    }
    @keyframes agyTsPulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(0.82); }
    }
    .agy-ts-value { overflow: hidden; text-overflow: ellipsis; }
    @media (max-width: 1180px) {
      body button.agy-ts-pill[data-agy-token-speed="true"] {
        flex: 0 1 auto !important;
        min-width: 0 !important;
        max-width: 120px !important;
        padding: 0 7px !important;
      }
    }
    #agy-token-speed-popover {
      position: fixed;
      z-index: 10040;
      width: min(352px, calc(100vw - 20px));
      max-height: min(440px, calc(100vh - 24px));
      display: flex; flex-direction: column;
      border-radius: 15px;
      border: 1px solid var(--border, rgba(20, 20, 19, 0.13));
      background: var(--agy-bg-primary, var(--background, #FAF9F5));
      color: var(--agy-text-primary, var(--foreground, #141413));
      box-shadow: 0 20px 58px rgba(0, 0, 0, 0.22);
      font: 12.5px/1.45 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-variant-numeric: tabular-nums;
      overflow: hidden;
      animation: agyTsPop 0.14s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    body.theme-dark #agy-token-speed-popover,
    html.dark #agy-token-speed-popover {
      background: #232220;
      border-color: rgba(236, 233, 226, 0.15);
      box-shadow: 0 24px 66px rgba(0, 0, 0, 0.62);
    }
    @keyframes agyTsPop {
      from { opacity: 0; transform: translateY(4px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .agy-ts-pop-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 11px 14px 9px;
      border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.16));
    }
    .agy-ts-pop-title {
      font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px;
    }
    .agy-ts-pop-actions { display: flex; align-items: center; gap: 4px; }
    .agy-ts-pop-actions button {
      border: 1px solid var(--border, rgba(128, 128, 128, 0.22));
      background: transparent; color: inherit; border-radius: 6px;
      padding: 2px 7px; font: 500 11px system-ui, sans-serif; cursor: pointer;
      transition: border-color 0.14s, color 0.14s, background 0.14s;
    }
    .agy-ts-pop-actions button:hover {
      border-color: #D97757; color: #D97757; background: rgba(217, 119, 87, 0.08);
    }
    .agy-ts-pop-body { flex: 1 1 auto; min-height: 0; padding: 11px 14px 13px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
    .agy-ts-hero {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px;
    }
    .agy-ts-stat {
      padding: 8px 9px; border-radius: 10px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.15));
      background: rgba(128, 128, 128, 0.045);
      display: flex; flex-direction: column; gap: 2px;
    }
    .agy-ts-stat-k { font-size: 10.5px; opacity: 0.62; }
    .agy-ts-stat-v { font-size: 13.5px; font-weight: 700; color: inherit; }
    .agy-ts-stat.primary .agy-ts-stat-v { color: #D97757; }
    .agy-ts-meta-line {
      font-size: 11px; opacity: 0.72; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
    }
    .agy-ts-badge {
      padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 600;
      background: rgba(217, 119, 87, 0.12); color: #D97757;
    }
    .agy-ts-empty { font-size: 11.5px; opacity: 0.62; padding: 8px 2px; line-height: 1.5; }
  `;
  document.head.appendChild(style);

  function loadStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (parsed && typeof parsed.conversations === 'object' && parsed.conversations) return parsed;
    } catch {}
    return { version: 1, conversations: {} };
  }

  function saveStore() {
    try {
      const entries = Object.entries(store.conversations || {})
        .sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
        .slice(0, MAX_CONVERSATIONS);
      store.conversations = Object.fromEntries(entries);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {}
  }

  function estimateTokens(raw) {
    const str = String(raw || '');
    if (!str) return 0;
    let cjk = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if ((code >= 0x4E00 && code <= 0x9FFF) || (code >= 0x3000 && code <= 0x30FF) || (code >= 0xFF00 && code <= 0xFFEF)) cjk++;
    }
    const rest = str.length - cjk;
    return Math.max(1, Math.round(cjk * 0.68 + rest * 0.27));
  }

  function cleanModelLabel(btn) {
    if (!btn) return text('默认模型', 'Model');
    const custom = btn.querySelector('.agy-ms-trigger-custom-label');
    const raw = (custom ? custom.textContent : (btn.innerText || btn.textContent || '')).replace(/\s+/g, ' ').trim();
    return raw || text('默认模型', 'Model');
  }

  function findComposerBox(el) {
    return el?.closest?.('[data-testid="agent-input-box"]') || null;
  }

  function findPaneRoot(composer) {
    if (!composer) return null;
    const cascade = composer.closest('[data-cascade-id], [data-testid="conversation-view"]');
    if (cascade) return cascade;
    let cur = composer.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.querySelector('[data-testid="user-input-step"], [data-testid="user-message-bubble"], [data-testid="planner-response-text"], .agy-ms-chat-body')) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return composer.closest('main') || document.body;
  }

  function resolveConversationId(composer, paneRoot) {
    const direct = composer?.closest?.('[data-cascade-id]')?.getAttribute('data-cascade-id')
      || paneRoot?.getAttribute?.('data-cascade-id')
      || paneRoot?.querySelector?.('[data-cascade-id]')?.getAttribute('data-cascade-id');
    if (direct) return direct;
    if (window.__AGY_MODEL_SWITCHER?.getState) {
      const st = window.__AGY_MODEL_SWITCHER.getState();
      if (st?.activeLocalSessionId) return st.activeLocalSessionId;
    }
    const match = location.pathname.match(/\/c\/([^/?#]+)/);
    return match ? match[1] : 'home';
  }

  const SKIP_TAGS = new Set(['BUTTON', 'STYLE', 'SCRIPT', 'SVG', 'CAPTION']);
  const SKIP_TESTIDS = new Set(['worked-for-collapsible', 'turn-cards-container', 'tool-group-collapsible']);
  const SKIP_CLASSES = ['sr-only', 'katex-mathml', 'agy-code-fold-btn', 'agy-code-preview-btn', 'agy-code-diff-btn', 'agy-live-preview-panel', 'agy-code-diff-panel', 'agy-table-tools', 'agy-code-header-actions', 'agy-ms-live-status'];

  function shouldSkipElement(el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    const tid = el.getAttribute?.('data-testid');
    if (tid && SKIP_TESTIDS.has(tid)) return true;
    if (el.getAttribute?.('data-find-ignore') === 'true') return true;
    const cls = el.classList;
    if (cls) {
      for (let i = 0; i < SKIP_CLASSES.length; i++) {
        if (cls.contains(SKIP_CLASSES[i])) return true;
      }
    }
    return false;
  }

  function fastCollectText(node, chunks) {
    if (!node) return;
    if (node.nodeType === 3) {
      if (node.nodeValue) chunks.push(node.nodeValue);
      return;
    }
    if (node.nodeType !== 1 || shouldSkipElement(node)) return;
    for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
      fastCollectText(ch, chunks);
    }
  }

  function extractCleanAssistantText(node) {
    if (!node) return '';
    // Antigravity v2.33+ 将正文流放入 [data-testid="agent-response"] 内的 [data-markdown-root]，
    // 排除步骤状态栏（含秒表计时器）、思考折叠标题及 KaTeX 隐藏 MathML。
    let roots = [node];
    if (node.getAttribute?.('data-testid') === 'agent-response') {
      const mdRoots = node.querySelectorAll('[data-markdown-root]');
      if (!mdRoots.length) return '';
      roots = [...mdRoots];
    }
    const chunks = [];
    for (const rootNode of roots) {
      fastCollectText(rootNode, chunks);
      chunks.push('\n');
    }
    return chunks.join('');
  }

  function snapshotPaneTurns(paneRoot, textNeeded = true) {
    if (!paneRoot) return { userCount: 0, lastUserEl: null, replyText: '' };
    const nodes = [...paneRoot.querySelectorAll('[data-testid="user-input-step"], [data-testid="user-message"], [data-testid="user-message-bubble"], [data-testid="planner-response-text"], [data-testid="agent-response"], .agy-ms-chat-body')];
    let userCount = 0;
    let lastUserEl = null;
    let trailingReplies = [];
    for (const el of nodes) {
      if (el.closest('[data-side-panel-body], #agy-suite-backdrop, #agy-outline-drawer, #agy-prompt-vault-backdrop, #agy-command-palette-backdrop, #agy-pinboard-backdrop, #agy-token-speed-popover')) continue;
      const tid = el.getAttribute('data-testid');
      if ((tid === 'user-message-bubble' || tid === 'user-message') && el.closest('[data-testid="user-input-step"]')) continue;
      if (tid === 'user-input-step' || tid === 'user-message' || tid === 'user-message-bubble') {
        userCount++;
        lastUserEl = el;
        trailingReplies = [];
      } else if (textNeeded) {
        if ((tid === 'planner-response-text' || tid === 'agent-response') && el.querySelector('.agy-ms-chat-body')) continue;
        if (tid === 'planner-response-text' && el.closest('[data-testid="agent-response"]')) continue;
        trailingReplies.push(el);
      }
    }
    if (!textNeeded || !trailingReplies.length) return { userCount, lastUserEl, replyText: '' };
    const replyParts = [];
    for (const el of trailingReplies) {
      const txt = extractCleanAssistantText(el).trim();
      if (txt) replyParts.push(txt);
    }
    return { userCount, lastUserEl, replyText: replyParts.join('\n') };
  }

  function isPaneGenerating(composer, paneRoot) {
    const cancelSel = 'button[data-tooltip-id="input-send-button-cancel-tooltip"], button[data-testid="input-cancel-button"]';
    if (composer?.querySelector(cancelSel)) return true;
    if (paneRoot?.querySelector(cancelSel)) return true;
    const msState = window.__AGY_MODEL_SWITCHER?.getState?.();
    if (msState?.isSendingCustomChat) {
      const cid = resolveConversationId(composer, paneRoot);
      if (!msState.activeConversationId || msState.activeConversationId === cid) return true;
    }
    return false;
  }

  function resolvePillAnchor(triggerBtn, composer) {
    let cur = triggerBtn;
    while (cur && cur.parentElement && composer.contains(cur.parentElement)) {
      const parent = cur.parentElement;
      const cs = getComputedStyle(parent);
      if (cs.display && cs.display.includes('flex') && cs.flexDirection.startsWith('row') && !cs.flexDirection.includes('reverse')) {
        return cur;
      }
      cur = parent;
    }
    return triggerBtn;
  }

  function speedTier(tokPerSec) {
    if (!Number.isFinite(tokPerSec) || tokPerSec <= 0) return 'idle';
    if (tokPerSec >= 80) return 'fast';
    if (tokPerSec >= 35) return 'normal';
    return 'slow';
  }

  function round1(v) {
    return Math.round(Number(v) * 10) / 10;
  }

  function createSession({ convId, composer, triggerBtn, source, modelName }) {
    const now = performance.now();
    const paneRoot = findPaneRoot(composer);
    const snap = paneRoot ? snapshotPaneTurns(paneRoot) : { userCount: 0, lastUserEl: null, replyText: '' };
    return {
      convId,
      composer,
      paneRoot,
      source: source || 'dom',
      modelName: modelName || cleanModelLabel(triggerBtn),
      submittedAt: now,
      firstTokenAt: null,
      lastSampleAt: null,
      activeMs: 0,
      sampleCount: 0,
      firstSampleTokens: 0,
      firstSampleChars: 0,
      chars: 0,
      tokens: 0,
      liveTokPerSec: 0,
      peakTokPerSec: 0,
      paused: false,
      samples: [],
      baselineUserCount: snap.userCount,
      baselineLastUserEl: snap.lastUserEl,
      baselineReplyLen: snap.replyText.length,
      baselineReplyText: snap.replyText,
      seenNewUserTurn: false,
      rawReplyText: '',
      rawThinkingText: '',
      calibratedUsage: null,
      exchangeId: null,
      finished: false
    };
  }

  function isInitialBatchBurst(session) {
    return (session.firstSampleTokens || 0) > 30 && (session.firstSampleTokens || 0) > session.tokens * 0.65;
  }

  function computeLiveMetrics(session) {
    if (!session || !session.firstTokenAt) {
      return { tokPerSec: 0, charsPerSec: 0, hasRate: false };
    }
    const activeMs = Math.max(0, session.activeMs || 0);
    const hasEnoughSampling = session.sampleCount >= 2 && activeMs >= MIN_LIVE_ACTIVE_MS;
    const burst = isInitialBatchBurst(session);
    const streamedTokens = Math.max(0, session.tokens - (session.firstSampleTokens || 0));
    const streamedChars = Math.max(0, session.chars - (session.firstSampleChars || 0));

    let tokPerSec = session.liveTokPerSec || 0;
    if (!tokPerSec && hasEnoughSampling) {
      const numer = burst ? streamedTokens : session.tokens;
      if (numer >= 2) {
        const candidate = round1((numer * 1000) / activeMs);
        if (!(activeMs < 500 && candidate > MAX_SHORT_WINDOW_TOK_PER_SEC)) {
          tokPerSec = candidate;
        }
      }
    }

    let charsPerSec = 0;
    if (hasEnoughSampling) {
      const cNumer = burst ? streamedChars : session.chars;
      if (cNumer > 0) charsPerSec = round1((cNumer * 1000) / activeMs);
    }

    return { tokPerSec, charsPerSec, hasRate: tokPerSec > 0 };
  }

  function pushTokenSample(session, nextTokens, nextChars, now = performance.now()) {
    if (session.finished || nextChars <= 0) return;
    if (!session.firstTokenAt) {
      session.firstTokenAt = now;
      session.lastSampleAt = now;
      session.activeMs = 0;
      session.sampleCount = 1;
      session.firstSampleTokens = nextTokens;
      session.firstSampleChars = nextChars;
    } else {
      const dt = now - (session.lastSampleAt || now);
      if (dt > 0 && dt <= ACTIVE_GAP_LIMIT_MS) {
        session.activeMs += dt;
      }
      session.lastSampleAt = now;
      session.sampleCount += 1;
    }
    session.paused = false;
    session.chars = nextChars;
    session.tokens = nextTokens;
    session.samples.push({ t: now, tokens: nextTokens, chars: nextChars });
    const cutoff = now - 2600;
    while (session.samples.length > 2 && session.samples[0].t < cutoff) {
      session.samples.shift();
    }
    if (session.sampleCount < 2) return;
    // 计算近 1.5s 滑窗瞬时速率并做轻量平滑，避免单个 chunk 或批量渲染抖动失真
    const anchor = session.samples.find(s => s.t >= now - 1600) || session.samples[0];
    const windowMs = anchor ? Math.max(0, now - anchor.t) : 0;
    const windowTokens = anchor ? Math.max(0, nextTokens - anchor.tokens) : 0;
    const burst = isInitialBatchBurst(session);
    const streamedTokens = Math.max(0, nextTokens - (session.firstSampleTokens || 0));
    let instant = 0;
    if (windowMs >= 260 && windowTokens >= 2) {
      instant = (windowTokens * 1000) / windowMs;
    } else if (session.activeMs >= MIN_LIVE_ACTIVE_MS) {
      const numer = burst ? streamedTokens : nextTokens;
      if (numer >= 3) instant = (numer * 1000) / session.activeMs;
    }
    if (instant > 0 && !(session.activeMs < 500 && instant > MAX_SHORT_WINDOW_TOK_PER_SEC)) {
      session.liveTokPerSec = session.liveTokPerSec > 0
        ? round1(instant * 0.45 + session.liveTokPerSec * 0.55)
        : round1(instant);
      if (session.liveTokPerSec > session.peakTokPerSec) {
        session.peakTokPerSec = session.liveTokPerSec;
      }
    }
  }

  function commitSession(session) {
    if (!session || session.finished) return null;
    session.finished = true;
    const now = performance.now();
    const totalChars = session.chars;
    const usageTokens = Number.isFinite(session.calibratedUsage?.outputTokens) && session.calibratedUsage.outputTokens > 0
      ? Number(session.calibratedUsage.outputTokens)
      : null;
    const totalTokens = usageTokens ?? session.tokens;
    if (totalTokens <= 0 || !session.firstTokenAt) return null;

    const rawActiveMs = Math.max(0, session.activeMs || 0);
    const wallSinceFirstMs = Math.max(0, (session.lastSampleAt || now) - session.firstTokenAt);
    const totalWallMs = Math.max(0, (session.lastSampleAt || now) - session.submittedAt);
    const streamedTokens = Math.max(0, session.tokens - (session.firstSampleTokens || 0));
    const streamedChars = Math.max(0, totalChars - (session.firstSampleChars || 0));
    const burst = isInitialBatchBurst(session);
    const protoTiming = session.protocolTiming && typeof session.protocolTiming === 'object' ? session.protocolTiming : null;

    let tokPerSec = null;
    let e2eTokPerSec = null;
    let charsPerSec = null;
    let effectiveMs = Math.round(rawActiveMs);
    let insufficient = false;
    let burstSuspect = false;
    let timingOrigin = 'renderer';

    if (protoTiming && Number.isFinite(protoTiming.wallMs) && protoTiming.wallMs > 0) {
      // 优先采用 Node SSE socket 层单调时钟测速（免疫渲染进程卡顿、节流与 React 重绘抖动）
      timingOrigin = 'sse';
      burstSuspect = Boolean(protoTiming.burstSuspect);
      effectiveMs = Math.round(protoTiming.streamMs || protoTiming.wallMs);
      const baseTokens = usageTokens ?? protoTiming.outputTokens ?? totalTokens;
      if (Number.isFinite(protoTiming.decodeTokPerSec) && protoTiming.decodeTokPerSec > 0 && !burstSuspect) {
        tokPerSec = round1(protoTiming.decodeTokPerSec);
      } else if (!burstSuspect && protoTiming.streamMs >= 200 && baseTokens > 1) {
        const candidate = round1((baseTokens - 1) / (protoTiming.streamMs / 1000));
        if (!(protoTiming.streamMs < 500 && candidate > MAX_SHORT_WINDOW_TOK_PER_SEC)) tokPerSec = candidate;
      }
      if (Number.isFinite(protoTiming.e2eTokPerSec) && protoTiming.e2eTokPerSec > 0) {
        e2eTokPerSec = round1(protoTiming.e2eTokPerSec);
      } else if (baseTokens > 0 && protoTiming.wallMs >= 200) {
        e2eTokPerSec = round1(baseTokens / (protoTiming.wallMs / 1000));
      }
      const charDenom = (tokPerSec !== null && protoTiming.streamMs >= 200 ? protoTiming.streamMs : protoTiming.wallMs) / 1000;
      charsPerSec = totalChars > 0 && charDenom > 0 ? round1(totalChars / charDenom) : 0;
      insufficient = tokPerSec === null && e2eTokPerSec === null;
    } else if (usageTokens !== null) {
      // 有实测 API Usage：采用 vLLM (n - 1) / streamSec 计算解码速度，同时保留 Cherry Studio 风格的端到端吞吐 E2E TPS；
      // 若短窗口突发返回导致解码速率失真，则置 decode 为 null（绝不虚高显示 656 tok/s）
      const e2eDenom = totalWallMs >= 200 ? totalWallMs / 1000 : 0;
      if (e2eDenom > 0) e2eTokPerSec = round1(usageTokens / e2eDenom);
      if (session.sampleCount >= 2 && (rawActiveMs >= 150 || wallSinceFirstMs >= 150)) {
        const effectiveSec = Math.max(0.2, (rawActiveMs >= 200 ? rawActiveMs : wallSinceFirstMs) / 1000);
        const numer = usageTokens > 1 ? usageTokens - 1 : usageTokens;
        const candidate = round1(numer / effectiveSec);
        if (effectiveSec < 0.5 && candidate > MAX_SHORT_WINDOW_TOK_PER_SEC) {
          burstSuspect = true;
          tokPerSec = null;
          charsPerSec = totalChars > 0 && e2eDenom > 0 ? round1(totalChars / e2eDenom) : 0;
          effectiveMs = Math.round(totalWallMs);
        } else {
          tokPerSec = candidate;
          charsPerSec = totalChars > 0 ? round1(totalChars / effectiveSec) : 0;
          effectiveMs = Math.round(effectiveSec * 1000);
        }
      } else if (e2eTokPerSec !== null) {
        burstSuspect = true;
        tokPerSec = null;
        charsPerSec = totalChars > 0 && e2eDenom > 0 ? round1(totalChars / e2eDenom) : 0;
        effectiveMs = Math.round(totalWallMs);
      } else {
        insufficient = true;
      }
    } else if (session.sampleCount < 2 || rawActiveMs < MIN_DOM_COMMIT_MS) {
      // DOM 单次批量渲染或采样时长极短，避免被最小分母放大为数千 tok/s
      insufficient = true;
    } else if (burst) {
      if (rawActiveMs >= MIN_LIVE_ACTIVE_MS && streamedTokens >= 3) {
        const effectiveSec = rawActiveMs / 1000;
        const numer = streamedTokens > 1 ? streamedTokens - 1 : streamedTokens;
        const candidate = round1(numer / effectiveSec);
        if (rawActiveMs < 500 && candidate > MAX_SHORT_WINDOW_TOK_PER_SEC) {
          insufficient = true;
        } else {
          tokPerSec = candidate;
          charsPerSec = streamedChars > 0 ? round1(streamedChars / effectiveSec) : 0;
          effectiveMs = Math.round(rawActiveMs);
        }
      } else {
        insufficient = true;
      }
    } else {
      const effectiveSec = Math.max(0.2, (rawActiveMs >= 200 ? rawActiveMs : Math.max(rawActiveMs, wallSinceFirstMs)) / 1000);
      const numer = totalTokens > 1 ? totalTokens - 1 : totalTokens;
      const candidate = round1(numer / effectiveSec);
      if (rawActiveMs < 500 && candidate > MAX_SHORT_WINDOW_TOK_PER_SEC) {
        insufficient = true;
      } else {
        tokPerSec = candidate;
        charsPerSec = totalChars > 0 ? round1(totalChars / effectiveSec) : 0;
        effectiveMs = Math.round(effectiveSec * 1000);
        if (totalWallMs >= 200) e2eTokPerSec = round1(totalTokens / (totalWallMs / 1000));
      }
    }

    const ttftMs = protoTiming && Number.isFinite(protoTiming.ttftMs)
      ? Math.round(protoTiming.ttftMs)
      : Math.max(0, Math.round(session.firstTokenAt - session.submittedAt));
    const wallMs = protoTiming && Number.isFinite(protoTiming.wallMs) && protoTiming.wallMs > 0
      ? Math.max(100, Math.round(protoTiming.wallMs))
      : Math.max(100, Math.round(totalWallMs));

    const recordTurn = {
      id: 'ts-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      at: Date.now(),
      modelName: session.modelName || text('默认模型', 'Model'),
      tokPerSec,
      e2eTokPerSec,
      peakTokPerSec: tokPerSec ? Math.max(tokPerSec, session.peakTokPerSec || tokPerSec) : null,
      charsPerSec,
      tokens: totalTokens,
      chars: totalChars,
      ttftMs,
      activeMs: effectiveMs,
      wallMs,
      calibrated: usageTokens !== null,
      insufficient,
      burstSuspect,
      timingOrigin,
      source: session.source
    };

    const conv = {
      convId: session.convId,
      updatedAt: Date.now(),
      lastTurn: recordTurn
    };
    store.conversations[session.convId] = conv;
    saveStore();
    try {
      const turnId = session.source === 'relay' && session.exchangeId
        ? String(session.exchangeId)
        : recordTurn.id;
      const usage = session.calibratedUsage || {};
      window.dispatchEvent(new CustomEvent('agy-token-turn-recorded', {
        detail: {
          turnId,
          source: recordTurn.source === 'relay' ? 'relay' : 'official',
          calibrated: recordTurn.calibrated,
          modelName: recordTurn.modelName,
          conversationId: session.convId,
          outputTokens: recordTurn.tokens,
          inputTokens: Number.isFinite(usage.inputTokens) ? Number(usage.inputTokens) : 0,
          cacheReadTokens: Number.isFinite(usage.cacheReadTokens) ? Number(usage.cacheReadTokens) : 0,
          cacheWriteTokens: Number.isFinite(usage.cacheWriteTokens) ? Number(usage.cacheWriteTokens) : 0,
          cacheDataAvailable: Object.prototype.hasOwnProperty.call(usage, 'cacheReadTokens') || Object.prototype.hasOwnProperty.call(usage, 'cacheWriteTokens'),
          thinkingTokens: Number.isFinite(usage.thinkingTokens) ? Number(usage.thinkingTokens) : 0,
          tokPerSec: recordTurn.tokPerSec,
          peakTokPerSec: recordTurn.peakTokPerSec,
          ttftMs: recordTurn.ttftMs,
          activeMs: recordTurn.activeMs,
          wallMs: recordTurn.wallMs
        }
      }));
    } catch {}
    return conv;
  }

  function updateDomSessionForComposer(composer, triggerBtn) {
    const paneRoot = findPaneRoot(composer);
    const convId = resolveConversationId(composer, paneRoot);
    let session = paneSessions.get(composer);

    // 若刚在首页 (home) 发送消息后跳进了新生成的 /c/<uuid>，自动把会话上下文迁移到新 ID
    if (session && !session.finished && session.convId !== convId && session.convId === 'home' && convId !== 'home') {
      session.convId = convId;
      if (pendingHomeSession === session) pendingHomeSession = null;
    }
    if ((!session || session.finished) && convId !== 'home' && pendingHomeSession && !pendingHomeSession.finished &&
        (!pendingHomeSession.composer?.isConnected || pendingHomeSession.composer === composer) &&
        performance.now() - pendingHomeSession.submittedAt < 15000) {
      session = pendingHomeSession;
      session.convId = convId;
      session.composer = composer;
      session.paneRoot = paneRoot;
      session.baselineUserCount = 0;
      session.seenNewUserTurn = true;
      paneSessions.set(composer, session);
      pendingHomeSession = null;
    }

    const activeRelay = relayConvSessions.get(convId);
    if (activeRelay && !activeRelay.finished) {
      session = activeRelay;
      paneSessions.set(composer, activeRelay);
    }

    const generating = isPaneGenerating(composer, paneRoot);
    if (!session || session.finished) {
      if (generating) {
        session = createSession({ convId, composer, triggerBtn, source: 'dom' });
        paneSessions.set(composer, session);
      } else {
        return { convId, session: null, generating: false };
      }
    }

    if (session.source === 'dom') {
      const snap = snapshotPaneTurns(paneRoot);
      if (snap.userCount > session.baselineUserCount || (snap.lastUserEl && snap.lastUserEl !== session.baselineLastUserEl)) {
        session.seenNewUserTurn = true;
      }
      let nextText = '';
      if (session.seenNewUserTurn) {
        nextText = snap.replyText;
      } else if (snap.replyText.length > session.baselineReplyLen && snap.replyText.startsWith(session.baselineReplyText.slice(0, 24))) {
        nextText = snap.replyText.slice(session.baselineReplyLen);
      } else if (snap.replyText && snap.replyText !== session.baselineReplyText && generating) {
        nextText = snap.replyText;
      }

      const trimmed = nextText.trim();
      if (trimmed.length > session.chars) {
        pushTokenSample(session, estimateTokens(trimmed), trimmed.length);
      } else if (session.firstTokenAt && session.lastSampleAt && performance.now() - session.lastSampleAt > ACTIVE_GAP_LIMIT_MS && generating) {
        session.paused = true;
      }

      const sinceLast = session.firstTokenAt
        ? (performance.now() - (session.lastSampleAt || session.firstTokenAt))
        : 0;
      const idleEnough = session.firstTokenAt
        ? (sinceLast >= 200)
        : (performance.now() - session.submittedAt > 12000);
      if (!generating) {
        if ((session.tokens > 0 && idleEnough) || (!session.firstTokenAt && performance.now() - session.submittedAt > 4000)) {
          if (session.tokens > 0) commitSession(session);
          else session.finished = true;
        } else if (session.tokens > 0 && !session._commitScheduled) {
          session._commitScheduled = true;
          const t = setTimeout(() => {
            pendingCommitTimers.delete(t);
            session._commitScheduled = false;
            if (!disposed) renderAll();
          }, Math.max(20, 210 - sinceLast));
          pendingCommitTimers.add(t);
        }
      }
    }

    return { convId, session: session.finished ? null : session, generating };
  }

  function renderPill(triggerBtn, composer) {
    if (disposed || !triggerBtn?.isConnected) return;
    const { convId, session, generating } = updateDomSessionForComposer(composer, triggerBtn);
    const convRecord = store.conversations?.[convId];

    const anchor = resolvePillAnchor(triggerBtn, composer);
    let pill = anchor.nextElementSibling?.classList?.contains('agy-ts-pill') ? anchor.nextElementSibling : null;
    if (!pill) {
      const existing = composer.querySelector('.agy-ts-pill[data-agy-token-speed="true"]');
      if (existing) pill = existing;
      else {
        pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'agy-ts-pill';
        pill.setAttribute('data-agy-token-speed', 'true');
        pill.setAttribute(SKIP_I18N_ATTR, 'true');
        pill.setAttribute('aria-haspopup', 'dialog');
        pill.setAttribute('aria-expanded', 'false');
        pill.innerHTML = '<span class="agy-ts-dot" aria-hidden="true"></span><span class="agy-ts-value"></span>';
      }
    }
    if (anchor.nextElementSibling !== pill) {
      anchor.after(pill);
      window.__agyComposerBar?.scheduleSync?.();
    }

    pill.dataset.convId = convId;
    pill.onclick = e => {
      e.stopPropagation();
      if (popoverEl && popoverAnchor === pill) closePopover();
      else openPopover(pill, pill.dataset.convId || convId);
    };

    const valEl = pill.querySelector('.agy-ts-value');
    let label = '';
    let title = '';
    let live = false;
    let tier = 'idle';

    if (session && !session.finished) {
      live = true;
      const liveMetrics = computeLiveMetrics(session);
      if (!session.firstTokenAt) {
        const waitSec = ((performance.now() - session.submittedAt) / 1000).toFixed(1);
        label = text(`首字 ${waitSec}s…`, `TTFT ${waitSec}s…`);
        title = text('正在等待首字输出… 点击查看详情', 'Waiting for first token… Click for details');
      } else if (session.paused && generating) {
        // 工具调用或长停顿阶段不展示易失真的实时速率，仅展示等待状态
        tier = 'idle';
        label = text('工具执行中…', 'Tool step…');
        const prevRateHint = liveMetrics.hasRate
          ? text(`（前段 ${liveMetrics.tokPerSec.toFixed(1)} tok/s）`, ` (prev ${liveMetrics.tokPerSec.toFixed(1)} tok/s)`)
          : '';
        title = text(`工具执行或等待继续 · 当前约 ${session.tokens} tok${prevRateHint}`, `Waiting for tool step · ~${session.tokens} tok so far${prevRateHint}`);
      } else {
        tier = liveMetrics.hasRate ? speedTier(liveMetrics.tokPerSec) : 'normal';
        label = liveMetrics.hasRate ? `${liveMetrics.tokPerSec.toFixed(1)} tok/s` : text('生成中…', 'Streaming…');
        title = text(`实时输出速度 · 已生成约 ${session.tokens} tokens`, `Live output speed · ~${session.tokens} tokens generated`);
      }
    } else if (convRecord?.lastTurn) {
      const last = convRecord.lastTurn;
      const hasDecode = !last.insufficient && Number.isFinite(last.tokPerSec) && last.tokPerSec > 0;
      const hasE2e = !last.insufficient && Number.isFinite(last.e2eTokPerSec) && last.e2eTokPerSec > 0;
      if (!hasDecode && !hasE2e) {
        tier = 'idle';
        label = '-- tok/s';
        title = text(
          `采样时长不足（已输出 ${last.tokens} tok），未计算瞬时速率\n点击查看详情`,
          `Insufficient sampling window (${last.tokens} tok) for speed estimate\nClick for details`
        );
      } else {
        const displayRate = hasDecode ? last.tokPerSec : last.e2eTokPerSec;
        tier = speedTier(displayRate);
        label = hasDecode ? `${displayRate.toFixed(1)} tok/s` : `E2E ${displayRate.toFixed(1)}`;
        const activeSec = (last.activeMs / 1000).toFixed(1);
        const ttftSec = Number.isFinite(last.ttftMs) ? `${(last.ttftMs / 1000).toFixed(2)}s` : '--';
        const srcTag = last.timingOrigin === 'sse'
          ? text('SSE 实测', 'SSE Measured')
          : (last.calibrated ? text('实测 Usage', 'Measured Usage') : text('本地估算', 'Est.'));
        const parts = [];
        if (hasDecode) parts.push(text(`解码 ${last.tokPerSec.toFixed(1)} tok/s`, `Decode ${last.tokPerSec.toFixed(1)} tok/s`));
        else if (last.burstSuspect) parts.push(text('突发整包返回（未虚报解码速率）', 'Buffered burst (decode rate withheld)'));
        if (hasE2e) parts.push(text(`端到端 ${last.e2eTokPerSec.toFixed(1)} tok/s`, `E2E ${last.e2eTokPerSec.toFixed(1)} tok/s`));
        parts.push(`${text('首字', 'TTFT')} ${ttftSec}`);
        title = `${parts.join(' · ')}\n${last.tokens} tok · ${activeSec}s · ${srcTag}\n${text('点击查看详情', 'Click for details')}`;
      }
    } else {
      label = text('-- tok/s', '-- tok/s');
      title = text('发送消息后自动显示当前对话实时输出速度 (tok/s)', 'Send a message to measure current conversation output speed (tok/s)');
    }

    pill.dataset.live = String(live);
    pill.dataset.tier = tier;
    if (valEl && valEl.textContent !== label) valEl.textContent = label;
    if (pill.title !== title) pill.title = title;
    if (popoverEl && popoverAnchor === pill) renderPopoverContent(convId);
  }

  function closePopover() {
    if (popoverAnchor?.isConnected) popoverAnchor.setAttribute('aria-expanded', 'false');
    popoverEl?.remove();
    popoverEl = null;
    popoverConvId = null;
    popoverAnchor = null;
  }

  function positionPopover(anchor, pop) {
    const rawRect = anchor.getBoundingClientRect();
    const rect = (rawRect.width === 0 && rawRect.height === 0)
      ? (document.getElementById('agy-composer-overflow-btn')?.getBoundingClientRect() || rawRect)
      : rawRect;
    const width = Math.min(352, window.innerWidth - 20);
    const left = Math.max(10, Math.min(rect.left, window.innerWidth - width - 10));
    pop.style.left = left + 'px';
    if (rect.top > 240) {
      pop.style.bottom = Math.max(10, window.innerHeight - rect.top + 8) + 'px';
      pop.style.top = 'auto';
    } else {
      pop.style.top = Math.min(window.innerHeight - 240, rect.bottom + 8) + 'px';
      pop.style.bottom = 'auto';
    }
  }

  function renderPopoverContent(convId) {
    if (!popoverEl) return;
    const conv = store.conversations?.[convId];
    const active = [...relayConvSessions.values()].find(s => s.convId === convId && !s.finished)
      || Array.from(knownComposers).map(c => paneSessions.get(c)).find(s => s && !s.finished && s.convId === convId);

    popoverEl.replaceChildren();

    const head = document.createElement('div');
    head.className = 'agy-ts-pop-head';
    const title = document.createElement('div');
    title.className = 'agy-ts-pop-title';
    title.innerHTML = `<span style="color:#D97757">⚡</span><span>${text('对话输出速度监测', 'Output Speed Monitor')}</span>`;

    const acts = document.createElement('div');
    acts.className = 'agy-ts-pop-actions';

    if (conv?.lastTurn) {
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.textContent = text('重置', 'Reset');
      clearBtn.onclick = () => {
        delete store.conversations[convId];
        saveStore();
        renderAll();
        renderPopoverContent(convId);
      };
      acts.appendChild(clearBtn);
    }
    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.textContent = text('隐藏', 'Hide');
    hideBtn.title = text('可在控制中心重新开启', 'Re-enable anytime in Control Center');
    hideBtn.onclick = () => {
      closePopover();
      window.__agySuite?.save?.({ tokenSpeed: false });
    };
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', text('关闭', 'Close'));
    closeBtn.onclick = closePopover;
    acts.append(hideBtn, closeBtn);
    head.append(title, acts);

    const body = document.createElement('div');
    body.className = 'agy-ts-pop-body';

    const liveMetrics = active && !active.finished ? computeLiveMetrics(active) : null;
    const cur = active && !active.finished
      ? {
          tokPerSec: liveMetrics.tokPerSec,
          tokens: active.tokens,
          charsPerSec: liveMetrics.charsPerSec,
          activeMs: Math.round(active.activeMs || 0),
          modelName: active.modelName,
          calibrated: false,
          insufficient: false,
          paused: Boolean(active.paused),
          live: true
        }
      : conv?.lastTurn || null;

    if (cur) {
      const hero = document.createElement('div');
      hero.className = 'agy-ts-hero';
      const hasValidRate = !cur.insufficient && Number.isFinite(cur.tokPerSec) && cur.tokPerSec > 0;
      const hasValidE2e = !cur.insufficient && Number.isFinite(cur.e2eTokPerSec) && cur.e2eTokPerSec > 0;
      const liveTtftMs = cur.live && active?.firstTokenAt ? Math.round(active.firstTokenAt - active.submittedAt) : cur.ttftMs;
      const speedLabel = cur.live
        ? (cur.paused ? text('当前状态', 'Status') : text('实时解码', 'Live Decode'))
        : text('解码速率', 'Decode TPS');
      const speedVal = cur.live
        ? (cur.paused ? text('工具执行中', 'Tool step') : (hasValidRate ? `${cur.tokPerSec.toFixed(1)} tok/s` : text('采样中…', 'Sampling…')))
        : (hasValidRate ? `${cur.tokPerSec.toFixed(1)} tok/s` : '--');
      const e2eVal = hasValidE2e ? `${cur.e2eTokPerSec.toFixed(1)} tok/s` : '--';
      const ttftVal = Number.isFinite(liveTtftMs) && liveTtftMs >= 0 ? `${(liveTtftMs / 1000).toFixed(2)}s` : '--';
      const stats = [
        { k: speedLabel, v: speedVal, primary: true },
        { k: text('端到端速率', 'E2E TPS'), v: e2eVal },
        { k: text('首字延迟', 'TTFT'), v: ttftVal }
      ];
      for (const st of stats) {
        const card = document.createElement('div');
        card.className = 'agy-ts-stat' + (st.primary ? ' primary' : '');
        card.innerHTML = `<span class="agy-ts-stat-k">${st.k}</span><span class="agy-ts-stat-v">${st.v}</span>`;
        hero.appendChild(card);
      }
      body.appendChild(hero);

      const meta = document.createElement('div');
      meta.className = 'agy-ts-meta-line';
      const leftMeta = document.createElement('span');
      const secText = cur.activeMs >= 100
        ? `${(cur.activeMs / 1000).toFixed(1)}s`
        : (cur.live
          ? (cur.paused ? text('等待继续', 'Waiting') : text('等待采样', 'Sampling'))
          : text('采样不足', 'Short burst'));
      leftMeta.textContent = `${cur.modelName} · ${cur.tokens} tok · ${secText}`;

      const rightBadge = document.createElement('span');
      rightBadge.className = 'agy-ts-badge';
      rightBadge.textContent = cur.live
        ? (cur.paused ? text('● 工具/等待中', '● Tool Wait') : text('● 实时监测中', '● Live'))
        : (cur.insufficient || (!hasValidRate && !hasValidE2e)
          ? text('数据不足', 'Insufficient Data')
          : (cur.burstSuspect && !hasValidRate
            ? text('突发整包 · 仅显示 E2E', 'Burst · E2E Only')
            : (cur.timingOrigin === 'sse'
              ? (cur.calibrated ? text('SSE 实测 · Verified Usage', 'SSE · Verified Usage') : text('SSE 流式实测', 'SSE Measured'))
              : (cur.calibrated ? text('API Usage 实测', 'Verified Usage') : text('本地 Token 估算', 'Local Est.')))));
      meta.append(leftMeta, rightBadge);
      body.appendChild(meta);
    } else {
      const empty = document.createElement('div');
      empty.className = 'agy-ts-empty';
      empty.textContent = text(
        '当前对话尚无测速数据。发送一条消息后，模型选择器右侧会实时显示当前输出速度 (tok/s)。',
        'No measurement yet. Send a message to display live tok/s output speed right beside the model selector.'
      );
      body.appendChild(empty);
    }

    popoverEl.append(head, body);
  }

  function openPopover(anchor, convId) {
    closePopover();
    const targetAnchor = anchor || document.querySelector('.agy-ts-pill[data-agy-token-speed="true"]');
    if (!targetAnchor) return;
    popoverAnchor = targetAnchor;
    popoverConvId = convId || targetAnchor.dataset.convId || 'home';
    popoverAnchor.setAttribute('aria-expanded', 'true');
    popoverEl = document.createElement('section');
    popoverEl.id = 'agy-token-speed-popover';
    popoverEl.setAttribute('role', 'dialog');
    popoverEl.setAttribute('aria-label', text('对话输出速度详情', 'Token Output Speed Details'));
    popoverEl.setAttribute(SKIP_I18N_ATTR, 'true');
    renderPopoverContent(popoverConvId);
    document.body.appendChild(popoverEl);
    positionPopover(popoverAnchor, popoverEl);
  }

  function renderAll() {
    if (disposed) return;
    pruneDisconnectedComposers();
    if (window.__agySuiteSettings?.tokenSpeed === false) {
      closePopover();
      document.querySelectorAll('.agy-ts-pill[data-agy-token-speed="true"]').forEach(el => el.remove());
      return;
    }
    const triggers = [...document.querySelectorAll('button[data-testid="model-selector-trigger"]')];
    for (const triggerBtn of triggers) {
      if (triggerBtn.closest('#agy-suite-backdrop, #agy-command-palette-backdrop, #agy-prompt-vault-backdrop, #agy-pinboard-backdrop')) continue;
      const composer = findComposerBox(triggerBtn);
      if (!composer) continue;
      knownComposers.add(composer);
      renderPill(triggerBtn, composer);
    }
  }

  let lastRenderAt = 0;
  let renderTimer = null;
  function scheduleRender() {
    if (disposed || scheduled) return;
    scheduled = true;
    const wait = Math.max(0, 120 - (performance.now() - lastRenderAt));
    renderTimer = setTimeout(() => {
      scheduled = false;
      renderTimer = null;
      if (!disposed) {
        lastRenderAt = performance.now();
        renderAll();
      }
    }, wait);
  }

  function startTurnForComposer(composerBox, source = 'dom') {
    if (!composerBox) return;
    const triggerBtn = composerBox.querySelector('button[data-testid="model-selector-trigger"]');
    const paneRoot = findPaneRoot(composerBox);
    const convId = resolveConversationId(composerBox, paneRoot);
    const existing = paneSessions.get(composerBox);
    if (existing && !existing.finished && performance.now() - existing.submittedAt < 300) return;
    const session = createSession({ convId, composer: composerBox, triggerBtn, source });
    paneSessions.set(composerBox, session);
    if (convId === 'home') pendingHomeSession = session;
    scheduleRender();
  }

  function onDocumentKeyDown(e) {
    if (e.key === 'Escape' && popoverEl) {
      if (e.defaultPrevented || document.querySelector('#agy-command-palette-backdrop, #agy-mermaid-lightbox, .agy-ms-image-preview-overlay')) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      closePopover();
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const editor = e.target?.closest?.('[data-testid="agent-input-box"] [data-lexical-editor="true"]');
    if (!editor) return;
    const composer = findComposerBox(editor);
    if (!composer || !(editor.textContent || '').trim()) return;
    if (document.querySelector('[role="listbox"], [data-testid="mention-menu"], [data-testid="slash-command-menu"]')) return;
    startTurnForComposer(composer);
  }

  function onDocumentClick(e) {
    const target = e.target;
    if (popoverEl && !target?.closest?.('#agy-token-speed-popover, .agy-ts-pill[data-agy-token-speed="true"]')) {
      closePopover();
    }
    const sendBtn = target?.closest?.('button[data-testid="send-button"], button[aria-label="发送消息"], button[aria-label="Send message"]');
    if (!sendBtn) return;
    const composer = findComposerBox(sendBtn);
    if (composer) startTurnForComposer(composer);
  }

  function onRelayStream(e) {
    const d = e?.detail;
    if (!d || !d.conversationId) return;
    const cid = String(d.conversationId);
    if (d.phase === 'start') {
      const composer = [...knownComposers].find(c => c.isConnected && resolveConversationId(c, findPaneRoot(c)) === cid)
        || document.querySelector('[data-testid="agent-input-box"]');
      const triggerBtn = composer?.querySelector('button[data-testid="model-selector-trigger"]');
      const session = createSession({ convId: cid, composer, triggerBtn, source: 'relay', modelName: d.modelName });
      if (d.exchangeId) session.exchangeId = String(d.exchangeId);
      relayConvSessions.set(cid, session);
      if (composer) paneSessions.set(composer, session);
      scheduleRender();
    } else if (d.phase === 'delta') {
      let session = relayConvSessions.get(cid);
      if (!session || session.finished) {
        session = createSession({ convId: cid, composer: document.querySelector('[data-testid="agent-input-box"]'), source: 'relay', modelName: d.modelName });
        if (d.exchangeId) session.exchangeId = String(d.exchangeId);
        relayConvSessions.set(cid, session);
      }
      if (d.kind === 'thinking') session.rawThinkingText += String(d.delta || '');
      else session.rawReplyText += String(d.delta || '');
      const combined = (session.rawThinkingText + '\n' + session.rawReplyText).trim();
      if (combined) pushTokenSample(session, estimateTokens(combined), combined.length);
      scheduleRender();
    } else if (d.phase === 'done') {
      const session = relayConvSessions.get(cid);
      if (!session || session.finished) return;
      const finalCombined = (String(d.totalThinking ?? session.rawThinkingText) + '\n' + String(d.totalText ?? session.rawReplyText)).trim();
      if (finalCombined && finalCombined.length >= session.chars) {
        pushTokenSample(session, estimateTokens(finalCombined), finalCombined.length);
      }
      if (d.exchangeId) session.exchangeId = String(d.exchangeId);
      session.calibratedUsage = d.usage || null;
      session.protocolTiming = d.timing || null;
      commitSession(session);
      relayConvSessions.delete(cid);
      renderAll();
    } else if (d.phase === 'abort') {
      const session = relayConvSessions.get(cid);
      if (session && !session.finished) {
        if (session.tokens > 0) commitSession(session);
        else session.finished = true;
      }
      relayConvSessions.delete(cid);
      scheduleRender();
    }
  }

  function onResize() {
    if (popoverEl && popoverAnchor?.isConnected) positionPopover(popoverAnchor, popoverEl);
  }

  const observer = new MutationObserver(mutations => {
    for (const m of mutations) {
      if (m.target?.closest?.('#agy-token-speed-popover, .agy-ts-pill, #agy-suite-backdrop, #agy-command-palette-backdrop, #agy-prompt-vault-backdrop, [data-testid="tool-group-collapsible"], [data-testid="worked-for-collapsible"]')) continue;
      scheduleRender();
      break;
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  const liveTicker = setInterval(() => {
    if (disposed) return;
    pruneDisconnectedComposers();
    const hasActive = [...relayConvSessions.values()].some(s => !s.finished)
      || [...knownComposers].some(c => c.isConnected && paneSessions.get(c) && !paneSessions.get(c).finished);
    if (hasActive) {
      lastRenderAt = performance.now();
      renderAll();
    }
  }, 220);

  window.addEventListener('keydown', onDocumentKeyDown, true);
  window.addEventListener('click', onDocumentClick, true);
  window.addEventListener('resize', onResize);
  window.addEventListener('agy-token-stream', onRelayStream);
  window.addEventListener('agy-suite-settings-updated', scheduleRender);
  lastRenderAt = performance.now();
  renderAll();

  window.__agyTokenSpeed = {
    refresh: renderAll,
    getState: () => store,
    getConversationRecord: cid => store.conversations?.[cid || resolveConversationId(document.querySelector('[data-testid="agent-input-box"]'), findPaneRoot(document.querySelector('[data-testid="agent-input-box"]')))] || null,
    clearConversation: cid => {
      if (cid && store.conversations?.[cid]) {
        delete store.conversations[cid];
        saveStore();
        renderAll();
      }
    },
    openPopover: () => {
      const pill = document.querySelector('.agy-ts-pill[data-agy-token-speed="true"]');
      if (pill) openPopover(pill, pill.dataset.convId || 'home');
    },
    closePopover,
    estimateTokens
  };

  window.__agyTokenSpeedCleanup = () => {
    disposed = true;
    clearInterval(liveTicker);
    clearTimeout(renderTimer);
    for (const t of pendingCommitTimers) clearTimeout(t);
    pendingCommitTimers.clear();
    observer.disconnect();
    window.removeEventListener('keydown', onDocumentKeyDown, true);
    window.removeEventListener('click', onDocumentClick, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('agy-token-stream', onRelayStream);
    window.removeEventListener('agy-suite-settings-updated', scheduleRender);
    closePopover();
    pendingHomeSession = null;
    knownComposers.clear();
    relayConvSessions.clear();
    document.querySelectorAll('.agy-ts-pill[data-agy-token-speed="true"]').forEach(el => el.remove());
    style.remove();
    delete window.__agyTokenSpeed;
  };
})();
