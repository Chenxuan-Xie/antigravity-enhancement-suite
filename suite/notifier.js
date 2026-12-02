(() => {
  window.__agyNotifierCleanup?.();

  const API = 'http://127.0.0.1:19823/api/suite/notify';
  const CACHE_KEY = '__agy_suite_notifier_config_v1__';
  const SKIP_I18N_ATTR = 'data-ag-localization-skip';

  const DEFAULT_CONFIG = {
    version: 1,
    enabled: true,
    onlyWhenUnfocused: true,
    minDurationSec: 15,
    debounceSec: 10,
    sound: { enabled: true, preset: 'chime', volume: 0.45 },
    toast: { enabled: true },
    quietHours: { enabled: false, start: '23:00', end: '08:00' },
    events: { completed: true, approval: true, error: true, quotaRecovered: true },
    webhook: { enabled: false, provider: 'feishu', urlConfigured: false, urlMasked: '', hasSecret: false },
  };

  let disposed = false;
  let config = loadCachedConfig();
  let audioCtx = null;
  let returnFocus = null;
  let modalOpen = false;
  let saving = false;
  let testing = false;
  let statusText = '';
  let statusIsError = false;
  let miniToastTimer = null;

  // 任务状态追踪（低开销，共享事件总线 + 轻量 DOM 节流监测）
  let generatingActive = false;
  let generatingStartedAt = 0;
  let generatingConvId = 'default';
  let generatingModelName = '';
  let settleTimer = null;
  let scanScheduled = false;
  let scanTimer = null;
  let quotaPollTimer = null;
  let liveWatchTimer = null;

  const seenApprovalNodes = new WeakSet();
  const seenAlertNodes = new WeakSet();
  const localDedupe = new Map();
  const prevQuotaByKey = new Map();

  const text = (cn, en) => (window.__agySuiteSettings?.i18n === false ? en : cn);

  const style = document.createElement('style');
  style.id = 'agy-notifier-style';
  style.setAttribute(SKIP_I18N_ATTR, 'true');
  style.textContent = `
    #agy-notifier-backdrop {
      position: fixed; inset: 0; z-index: 10028;
      background: var(--scrim, rgba(15, 14, 13, 0.46));
      backdrop-filter: blur(3px);
      display: flex; align-items: center; justify-content: center;
      padding: 20px;
    }
    #agy-notifier-modal {
      width: min(620px, calc(100vw - 32px));
      max-height: min(820px, calc(100vh - 36px));
      display: flex; flex-direction: column;
      border-radius: 20px;
      border: 1px solid var(--border, rgba(20, 20, 19, 0.13));
      background: var(--agy-bg-primary, var(--background, #FAF9F5));
      color: var(--agy-text-primary, var(--foreground, #141413));
      color-scheme: light;
      box-shadow: 0 28px 90px rgba(0, 0, 0, 0.25);
      font: 13px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      overflow: hidden;
      animation: agyNfPop 0.16s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    body.theme-dark #agy-notifier-modal,
    html.dark #agy-notifier-modal,
    html.theme-dark #agy-notifier-modal,
    body.dark #agy-notifier-modal {
      background: #22211F;
      color: #ECE9E2;
      color-scheme: dark;
      border-color: rgba(236, 233, 226, 0.13);
      box-shadow: 0 32px 100px rgba(0, 0, 0, 0.65);
    }
    @keyframes agyNfPop {
      from { opacity: 0; transform: translateY(6px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .agy-nf-head {
      padding: 17px 22px 13px;
      display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
      border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.15));
    }
    .agy-nf-title { margin: 0; font-size: 16.5px; font-weight: 650; display: flex; align-items: center; gap: 8px; letter-spacing: -0.01em; }
    .agy-nf-sub { margin: 3px 0 0; font-size: 11.5px; opacity: 0.62; }
    .agy-nf-close {
      border: 0; background: transparent; color: inherit; width: 30px; height: 30px;
      border-radius: 8px; font-size: 20px; line-height: 1; cursor: pointer; flex-shrink: 0;
    }
    .agy-nf-close:hover, .agy-nf-close:focus-visible { background: rgba(128, 128, 128, 0.16); outline: none; }
    .agy-nf-body {
      flex: 1 1 auto; min-height: 0; overflow-y: auto;
      padding: 14px 22px 18px; display: flex; flex-direction: column; gap: 14px;
      scrollbar-width: thin;
      scrollbar-color: rgba(128, 128, 128, 0.34) transparent;
    }
    .agy-nf-body::-webkit-scrollbar { width: 7px; }
    .agy-nf-body::-webkit-scrollbar-track { background: transparent; }
    .agy-nf-body::-webkit-scrollbar-thumb { background: rgba(128, 128, 128, 0.32); border-radius: 999px; }
    .agy-nf-body::-webkit-scrollbar-thumb:hover { background: rgba(128, 128, 128, 0.48); }
    body.theme-dark .agy-nf-body, html.dark .agy-nf-body,
    html.theme-dark .agy-nf-body, body.dark .agy-nf-body {
      scrollbar-color: rgba(236, 233, 226, 0.22) transparent;
    }
    body.theme-dark .agy-nf-body::-webkit-scrollbar-thumb,
    html.dark .agy-nf-body::-webkit-scrollbar-thumb,
    html.theme-dark .agy-nf-body::-webkit-scrollbar-thumb,
    body.dark .agy-nf-body::-webkit-scrollbar-thumb {
      background: rgba(236, 233, 226, 0.2);
    }
    body.theme-dark .agy-nf-body::-webkit-scrollbar-thumb:hover,
    html.dark .agy-nf-body::-webkit-scrollbar-thumb:hover,
    html.theme-dark .agy-nf-body::-webkit-scrollbar-thumb:hover,
    body.dark .agy-nf-body::-webkit-scrollbar-thumb:hover {
      background: rgba(236, 233, 226, 0.34);
    }
    .agy-nf-sec {
      border-radius: 14px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.16));
      background: var(--card, #FFFFFF);
      padding: 12px 15px;
      display: flex; flex-direction: column; gap: 10px;
    }
    body.theme-dark .agy-nf-sec, html.dark .agy-nf-sec {
      background: #292825;
      border-color: rgba(236, 233, 226, 0.1);
    }
    .agy-nf-sec-title {
      font-size: 11px; font-weight: 650; letter-spacing: 0.06em; text-transform: uppercase;
      opacity: 0.58; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .agy-nf-row {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      min-height: 28px;
    }
    .agy-nf-row + .agy-nf-row {
      padding-top: 9px; border-top: 1px solid var(--border, rgba(128, 128, 128, 0.11));
    }
    .agy-nf-label { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
    .agy-nf-label strong { font-size: 12.8px; font-weight: 550; }
    .agy-nf-label small { font-size: 11px; opacity: 0.6; line-height: 1.4; }
    .agy-nf-switch {
      appearance: none; width: 38px; height: 21px; border-radius: 999px;
      background: rgba(128, 128, 128, 0.42); position: relative; cursor: pointer;
      flex-shrink: 0; transition: background 0.15s ease; border: 0;
    }
    .agy-nf-switch::after {
      content: ''; position: absolute; width: 15px; height: 15px; left: 3px; top: 3px;
      border-radius: 50%; background: #FFFFFF; transition: left 0.15s ease;
    }
    .agy-nf-switch:checked { background: #D97757; }
    .agy-nf-switch:checked::after { left: 20px; }
    .agy-nf-switch:focus-visible { outline: 2px solid #D97757; outline-offset: 2px; }
    .agy-nf-input, .agy-nf-select {
      box-sizing: border-box; padding: 6px 10px; border-radius: 8px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.26));
      background: var(--background, #FAF9F5); color: inherit;
      font: 12.5px system-ui, sans-serif; outline: none;
    }
    body.theme-dark .agy-nf-input, body.theme-dark .agy-nf-select,
    html.dark .agy-nf-input, html.dark .agy-nf-select {
      background: #1C1B19; color: #ECE9E2; border-color: rgba(236, 233, 226, 0.18);
    }
    .agy-nf-input:focus, .agy-nf-select:focus { border-color: #D97757; }
    .agy-nf-select option { background: #FAF9F5; color: #141413; }
    body.theme-dark .agy-nf-select option, html.dark .agy-nf-select option { background: #22211F; color: #ECE9E2; }
    .agy-nf-inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .agy-nf-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .agy-nf-ev-pill {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 10px; border-radius: 10px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.15));
      background: rgba(128, 128, 128, 0.04); cursor: pointer;
    }
    .agy-nf-btn {
      padding: 6px 11px; border-radius: 8px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.25));
      background: transparent; color: inherit;
      font: 500 12px system-ui, sans-serif; cursor: pointer;
      transition: all 0.14s ease; white-space: nowrap;
    }
    .agy-nf-btn:hover:not(:disabled), .agy-nf-btn:focus-visible {
      border-color: #D97757; color: #D97757; background: rgba(217, 119, 87, 0.08); outline: none;
    }
    .agy-nf-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .agy-nf-btn.primary {
      background: #D97757; border-color: #D97757; color: #FFFFFF; font-weight: 600;
    }
    .agy-nf-btn.primary:hover:not(:disabled) {
      background: #C46344; border-color: #C46344; color: #FFFFFF;
    }
    .agy-nf-preview-bar { display: flex; flex-wrap: wrap; gap: 6px; padding-top: 2px; }
    .agy-nf-range { accent-color: #D97757; width: 112px; cursor: pointer; }
    .agy-nf-field { display: flex; flex-direction: column; gap: 5px; }
    .agy-nf-field label { font-size: 11.5px; font-weight: 550; opacity: 0.78; }
    .agy-nf-masked {
      font-size: 11px; opacity: 0.68; padding: 4px 8px; border-radius: 6px;
      background: rgba(128, 128, 128, 0.09); word-break: break-all;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .agy-nf-privacy-note {
      font-size: 11px; line-height: 1.45; padding: 7px 10px; border-radius: 9px;
      background: rgba(62, 142, 90, 0.08); color: #2D6E45;
      border: 1px solid rgba(62, 142, 90, 0.2);
    }
    body.theme-dark .agy-nf-privacy-note, html.dark .agy-nf-privacy-note {
      background: rgba(92, 196, 126, 0.1); color: #8DD9A6; border-color: rgba(92, 196, 126, 0.24);
    }
    .agy-nf-foot {
      padding: 12px 22px;
      border-top: 1px solid var(--border, rgba(128, 128, 128, 0.15));
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .agy-nf-status { font-size: 11.5px; opacity: 0.72; flex: 1; min-width: 140px; }
    .agy-nf-status[data-error="true"] { color: #C9563C; opacity: 1; font-weight: 500; }
    body.theme-dark .agy-nf-status[data-error="true"], html.dark .agy-nf-status[data-error="true"] { color: #F08A74; }
    #agy-notifier-toast {
      position: fixed; right: 20px; bottom: 26px; z-index: 10060;
      padding: 9px 14px; border-radius: 999px;
      background: #232220; color: #ECE9E2;
      border: 1px solid rgba(217, 119, 87, 0.48);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
      font: 500 12px system-ui, sans-serif;
      max-width: min(380px, calc(100vw - 32px));
    }
    @media (max-width: 560px) {
      .agy-nf-grid2 { grid-template-columns: 1fr; }
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  function mergeConfig(raw) {
    if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_CONFIG);
    return {
      version: 1,
      enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_CONFIG.enabled,
      onlyWhenUnfocused: raw.onlyWhenUnfocused !== undefined ? Boolean(raw.onlyWhenUnfocused) : DEFAULT_CONFIG.onlyWhenUnfocused,
      minDurationSec: Number.isFinite(Number(raw.minDurationSec)) ? Math.max(0, Number(raw.minDurationSec)) : DEFAULT_CONFIG.minDurationSec,
      debounceSec: Number.isFinite(Number(raw.debounceSec)) ? Math.max(0, Number(raw.debounceSec)) : DEFAULT_CONFIG.debounceSec,
      sound: { ...DEFAULT_CONFIG.sound, ...(raw.sound || {}) },
      toast: { ...DEFAULT_CONFIG.toast, ...(raw.toast || {}) },
      quietHours: { ...DEFAULT_CONFIG.quietHours, ...(raw.quietHours || {}) },
      events: { ...DEFAULT_CONFIG.events, ...(raw.events || {}) },
      webhook: { ...DEFAULT_CONFIG.webhook, ...(raw.webhook || {}) },
    };
  }

  function loadCachedConfig() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      return mergeConfig(parsed);
    } catch {
      return mergeConfig(null);
    }
  }

  function saveCachedConfig(cfg) {
    try {
      // 仅缓存已脱敏的公开配置，不落地任何密钥
      localStorage.setItem(CACHE_KEY, JSON.stringify(cfg));
    } catch {}
  }

  function showMiniToast(msg) {
    if (disposed) return;
    document.getElementById('agy-notifier-toast')?.remove();
    clearTimeout(miniToastTimer);
    const el = document.createElement('div');
    el.id = 'agy-notifier-toast';
    el.setAttribute('role', 'status');
    el.setAttribute(SKIP_I18N_ATTR, 'true');
    el.textContent = msg;
    document.body.appendChild(el);
    miniToastTimer = setTimeout(() => el.remove(), 2600);
  }

  function isWindowFocused() {
    try {
      return document.visibilityState === 'visible' && document.hasFocus();
    } catch {
      return true;
    }
  }

  function isInQuietHours(qh, now = new Date()) {
    if (!qh || !qh.enabled) return false;
    const parse = (s) => {
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(s || ''));
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const start = parse(qh.start);
    const end = parse(qh.end);
    if (start === null || end === null || start === end) return false;
    const cur = now.getHours() * 60 + now.getMinutes();
    return start < end ? (cur >= start && cur < end) : (cur >= start || cur < end);
  }

  function isEventEnabled(eventType) {
    if (eventType === 'test') return true;
    if (eventType === 'completed') return config.events.completed !== false;
    if (eventType === 'approval') return config.events.approval !== false;
    if (eventType === 'error') return config.events.error !== false;
    if (eventType === 'quota_recovered') return config.events.quotaRecovered !== false;
    return true;
  }

  // ===== 纯 Web Audio API 温和悦耳提示音合成引擎（零外部音频文件） =====
  function ensureAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  const SOUND_MOTIFS = {
    completed: [523.25, 659.25, 783.99],       // C5 -> E5 -> G5 柔和上行大三和弦
    approval: [659.25, 880.0, 659.25],          // E5 -> A5 -> E5 清晰温和提醒
    error: [440.0, 349.23],                     // A4 -> F4 克制温和双音
    quota_recovered: [523.25, 659.25, 783.99, 1046.5], // C5 -> E5 -> G5 -> C6 满血琶音
    test: [587.33, 880.0],                      // D5 -> A5 轻盈测试音
  };

  function playSound(eventType = 'completed', options = {}) {
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return false;
      const preset = options.preset || config.sound?.preset || 'chime';
      const vol = Math.max(0.02, Math.min(1, Number(options.volume ?? config.sound?.volume ?? 0.45)));
      const notes = SOUND_MOTIFS[eventType] || SOUND_MOTIFS.completed;
      const now = ctx.currentTime + 0.015;
      const stepSec = eventType === 'approval' ? 0.14 : (eventType === 'quota_recovered' ? 0.11 : 0.13);

      notes.forEach((freq, idx) => {
        const start = now + idx * stepSec;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        const overGain = ctx.createGain();

        let dur = 0.42;
        if (preset === 'marimba') {
          osc.type = 'sine';
          overtone.type = 'triangle';
          overtone.frequency.setValueAtTime(freq * 4, start);
          overGain.gain.setValueAtTime(vol * 0.08, start);
          overGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
          dur = 0.28;
        } else if (preset === 'droplet') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * 0.92, start);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.03, start + 0.08);
          overtone.type = 'sine';
          overtone.frequency.setValueAtTime(freq * 2, start);
          overGain.gain.setValueAtTime(vol * 0.06, start);
          overGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
          dur = 0.34;
        } else if (preset === 'bell') {
          osc.type = 'sine';
          overtone.type = 'sine';
          overtone.frequency.setValueAtTime(freq * 2.0, start);
          overGain.gain.setValueAtTime(vol * 0.12, start);
          overGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
          dur = 0.65;
        } else {
          // chime (默认柔和风铃)
          osc.type = 'triangle';
          overtone.type = 'sine';
          overtone.frequency.setValueAtTime(freq * 2, start);
          overGain.gain.setValueAtTime(vol * 0.07, start);
          overGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
          dur = 0.44;
        }

        if (preset !== 'droplet') {
          osc.frequency.setValueAtTime(freq, start);
        }

        // 平滑包络防爆音
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(vol * 0.32, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + dur + 0.03);
        overtone.stop(start + dur + 0.03);
      });
      return true;
    } catch {
      return false;
    }
  }

  // ===== 后端 API 通信 =====
  async function apiRequest(body) {
    const res = await fetch(API, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(9000),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Notifier backend unavailable');
    }
    return data;
  }

  async function refresh() {
    if (disposed) return config;
    try {
      const data = await apiRequest();
      if (data.config) {
        config = mergeConfig(data.config);
        saveCachedConfig(config);
        const modalEl = document.getElementById('agy-notifier-modal');
        const editingField = modalEl && modalEl.contains(document.activeElement)
          && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
        if (modalOpen && !editingField) renderModal();
      }
    } catch {}
    return config;
  }

  async function saveConfig(patch) {
    saving = true;
    statusIsError = false;
    statusText = text('正在保存配置…', 'Saving settings…');
    if (modalOpen) updateStatusLine();
    try {
      const data = await apiRequest({ action: 'save', config: patch });
      if (data.config) {
        config = mergeConfig(data.config);
        saveCachedConfig(config);
      }
      statusIsError = false;
      statusText = text('✓ 通知配置已保存', '✓ Notification settings saved');
      if (modalOpen) renderModal();
      return config;
    } catch (err) {
      statusIsError = true;
      statusText = err.message || text('保存失败，请确认 19823 守护进程运行中', 'Save failed (check :19823 daemon)');
      if (modalOpen) updateStatusLine();
      throw err;
    } finally {
      saving = false;
    }
  }

  async function notify(event = {}) {
    if (disposed) return { ok: false, skippedReason: 'disposed' };
    if (window.__agySuiteSettings?.notifier === false && !event.force) {
      return { ok: true, dispatched: false, skippedReason: 'suite-disabled' };
    }
    const eventType = event.eventType || 'completed';
    const force = Boolean(event.force);

    if (!force) {
      if (!config.enabled) return { ok: true, dispatched: false, skippedReason: 'disabled' };
      if (!isEventEnabled(eventType)) return { ok: true, dispatched: false, skippedReason: 'event-disabled' };
      if (isInQuietHours(config.quietHours)) return { ok: true, dispatched: false, skippedReason: 'quiet-hours' };
      // 核心防打扰原则：页面在前台聚焦时不打扰；切到后台失焦时才触发！
      if (config.onlyWhenUnfocused && isWindowFocused()) {
        return { ok: true, dispatched: false, skippedReason: 'window-focused' };
      }
      if (eventType === 'completed') {
        const dur = Number(event.durationSec) || 0;
        if (dur < (Number(config.minDurationSec) || 0)) {
          return { ok: true, dispatched: false, skippedReason: 'below-duration-threshold' };
        }
      }
      const key = `${event.convId || 'default'}:${eventType}`;
      const now = Date.now();
      const cooldownMs = Math.max(0, Number(config.debounceSec) || 10) * 1000;
      if (cooldownMs > 0 && now - (localDedupe.get(key) || 0) < cooldownMs) {
        return { ok: true, dispatched: false, skippedReason: 'debounced' };
      }
      localDedupe.set(key, now);
    }

    let soundPlayed = false;
    if (config.sound?.enabled || force) {
      soundPlayed = playSound(eventType);
    }

    const lang = window.__agySuiteSettings?.i18n === false ? 'en' : 'zh';
    const safeEvent = {
      eventType,
      lang,
      durationSec: Number.isFinite(Number(event.durationSec)) ? Math.round(Number(event.durationSec)) : undefined,
      modelName: String(event.modelName || '').slice(0, 48),
      errorCode: String(event.errorCode || '').slice(0, 32),
      convId: String(event.convId || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default',
      toastSilent: soundPlayed,
      force,
    };

    try {
      const res = await apiRequest({ action: 'send', event: safeEvent });
      return { ...res, soundPlayed };
    } catch {
      return { ok: true, dispatched: soundPlayed, soundPlayed, offlineFallback: true };
    }
  }

  async function testNotification({ channel = 'all', eventType = 'test' } = {}) {
    testing = true;
    statusIsError = false;
    statusText = text('正在发送测试通知…', 'Sending test notification…');
    if (modalOpen) updateStatusLine();
    if (channel === 'all' || channel === 'sound') {
      playSound(eventType);
    }
    if (channel === 'sound') {
      testing = false;
      statusText = text('♪ 已试听音效', '♪ Previewed sound');
      if (modalOpen) updateStatusLine();
      return { ok: true };
    }
    try {
      const lang = window.__agySuiteSettings?.i18n === false ? 'en' : 'zh';
      const data = await apiRequest({ action: 'test', channel, eventType, lang });
      const parts = [];
      if (data.toast && !data.toast.skipped) {
        parts.push(data.toast.ok ? text('Toast 成功', 'Toast OK') : `${text('Toast 失败', 'Toast failed')}: ${data.toast.error || ''}`);
      }
      if (data.webhook && !data.webhook.skipped) {
        parts.push(data.webhook.ok ? text('Webhook 成功', 'Webhook OK') : `${text('Webhook 失败', 'Webhook failed')}: ${data.webhook.error || ''}`);
      }
      const anyErr = (data.toast && !data.toast.skipped && !data.toast.ok) || (data.webhook && !data.webhook.skipped && !data.webhook.ok);
      statusIsError = Boolean(anyErr);
      statusText = parts.length ? parts.join(' · ') : text('✓ 测试完成', '✓ Test completed');
      if (modalOpen) updateStatusLine();
      return data;
    } catch (err) {
      statusIsError = true;
      statusText = err.message || text('测试发送失败', 'Test failed');
      if (modalOpen) updateStatusLine();
      return { ok: false, error: err.message };
    } finally {
      testing = false;
    }
  }

  // ===== Antigravity 状态检测（完成 / 等待审批 / 报错 / 配额恢复） =====
  function resolveActiveConvId() {
    const cascade = document.querySelector('[data-cascade-id]')?.getAttribute('data-cascade-id');
    if (cascade) return cascade;
    const m = location.pathname.match(/\/c\/([^/?#]+)/);
    return m ? m[1] : 'home';
  }

  function resolveCurrentModelName() {
    const btn = document.querySelector('button[data-testid="model-selector-trigger"]');
    if (!btn) return '';
    const custom = btn.querySelector('.agy-ms-trigger-custom-label');
    return ((custom ? custom.textContent : btn.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  }

  function isSuiteElement(el) {
    return Boolean(el?.closest?.('[data-ag-localization-skip="true"], #agy-suite-backdrop, #agy-notifier-backdrop, #agy-network-doctor-backdrop, #agy-command-palette-backdrop, #agy-pinboard-backdrop, #agy-prompt-vault-backdrop, #agy-account-toast, #agy-ms-error-notice'));
  }

  function detectGenerating() {
    if (document.querySelector('button[data-tooltip-id="input-send-button-cancel-tooltip"], button[data-testid="input-cancel-button"]')) {
      return true;
    }
    return Boolean(window.__AGY_MODEL_SWITCHER?.getState?.()?.isSendingCustomChat);
  }

  const ALLOW_RE = /^(accept|allow|allow once|always allow|approve|run command|run|proceed|confirm|允许|批准|继续执行|运行命令|确认执行|始终允许)$/i;
  const DENY_RE = /^(reject|deny|decline|cancel|skip|dismiss|拒绝|取消|跳过)$/i;

  function detectNewApprovalPrompt() {
    const candidates = document.querySelectorAll(
      '[data-testid*="approval"], [data-testid*="permission"], [data-testid*="confirm-command"], [data-testid*="review-policy"], main button, [data-testid="conversation-view"] button'
    );
    for (const node of candidates) {
      if (seenApprovalNodes.has(node) || isSuiteElement(node)) continue;
      const tid = String(node.getAttribute?.('data-testid') || '');
      if (/(approval|permission|confirm-command|review-policy)/i.test(tid) && node.offsetParent !== null) {
        seenApprovalNodes.add(node);
        return node;
      }
      if (node.tagName === 'BUTTON' && !node.disabled && node.offsetParent !== null) {
        const label = (node.getAttribute('aria-label') || node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!ALLOW_RE.test(label)) continue;
        // 必须在同容器内存在对应的拒绝/取消按钮，防止误判普通 UI 按钮
        const container = node.closest('[role="group"], [role="dialog"], [data-testid], div');
        if (!container || isSuiteElement(container)) continue;
        const buttons = container.querySelectorAll('button');
        if (buttons.length < 2 || buttons.length > 6) continue;
        let hasDeny = false;
        for (const sibling of buttons) {
          if (sibling === node) continue;
          const sLabel = (sibling.getAttribute('aria-label') || sibling.textContent || '').replace(/\s+/g, ' ').trim();
          if (DENY_RE.test(sLabel)) {
            hasDeny = true;
            break;
          }
        }
        if (hasDeny) {
          seenApprovalNodes.add(node);
          seenApprovalNodes.add(container);
          return container;
        }
      }
    }
    return null;
  }

  function classifyErrorAlertText(raw) {
    const str = String(raw || '');
    if (/\b503\b|high traffic|overloaded|temporarily unavailable/i.test(str)) return 'HTTP 503';
    if (/\b429\b|rate.?limit|too many requests|resource.?exhausted|quota/i.test(str)) return 'HTTP 429';
    if (/\b401\b|\b403\b|unauthorized|permission.?denied|location_not_eligible/i.test(str)) return 'AUTH/REGION';
    if (/timeout|timed out|network|disconnected|econnreset|连接中断|超时|网络/i.test(str)) return 'NETWORK';
    if (/error|failed|exception|报错|失败|异常|中断/i.test(str)) return 'ERROR';
    return '';
  }

  function detectNewErrorAlert() {
    const alerts = document.querySelectorAll('[role="alert"], [data-testid*="error-banner"], [data-testid*="turn-error"]');
    for (const el of alerts) {
      if (seenAlertNodes.has(el) || isSuiteElement(el)) continue;
      if (el.offsetParent === null) continue;
      const code = classifyErrorAlertText(el.textContent || '');
      if (code) {
        seenAlertNodes.add(el);
        return code;
      }
    }
    return '';
  }

  function scanDomState() {
    if (disposed || !config.enabled || window.__agySuiteSettings?.notifier === false) return;

    // 1. 等待人工审批（最高优先级，不受耗时阈值限制）
    const approvalNode = detectNewApprovalPrompt();
    if (approvalNode) {
      notify({
        eventType: 'approval',
        convId: resolveActiveConvId(),
        modelName: resolveCurrentModelName(),
      });
    }

    // 2. 报错/中断检测（仅提取分类状态码，不抓取正文）
    const errorCode = detectNewErrorAlert();
    if (errorCode) {
      notify({
        eventType: 'error',
        errorCode,
        convId: resolveActiveConvId(),
        modelName: resolveCurrentModelName(),
      });
    }

    // 3. 任务开始与完成检测
    const nowGenerating = detectGenerating();
    if (nowGenerating) {
      if (!generatingActive) {
        generatingActive = true;
        generatingStartedAt = Date.now();
        generatingConvId = resolveActiveConvId();
        generatingModelName = resolveCurrentModelName();
      }
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
    } else if (generatingActive && !settleTimer) {
      const capturedStart = generatingStartedAt;
      const capturedConv = generatingConvId;
      const capturedModel = generatingModelName;
      settleTimer = setTimeout(() => {
        settleTimer = null;
        if (disposed) return;
        if (detectGenerating()) return;
        generatingActive = false;
        const durationSec = Math.max(0, Math.round((Date.now() - capturedStart) / 1000));
        // 若刚触发审批或错误则不重复按完成提醒
        const pendingApproval = detectNewApprovalPrompt();
        if (pendingApproval) {
          notify({ eventType: 'approval', convId: capturedConv, modelName: capturedModel });
          return;
        }
        const pendingErr = detectNewErrorAlert();
        if (pendingErr) {
          notify({ eventType: 'error', errorCode: pendingErr, convId: capturedConv, modelName: capturedModel });
          return;
        }
        notify({
          eventType: 'completed',
          durationSec,
          convId: capturedConv,
          modelName: capturedModel,
        });
      }, 650);
    }
  }

  function scheduleScan() {
    if (disposed || scanScheduled) return;
    scanScheduled = true;
    scanTimer = setTimeout(() => {
      scanScheduled = false;
      scanTimer = null;
      scanDomState();
    }, 280);
  }

  // 4. 配额满血恢复检测（联动 window.__agyQuotaBadge，绝不发送邮箱）
  function checkQuotaRecovery(explicitAccounts) {
    if (disposed || !config.enabled || config.events.quotaRecovered === false) return;
    const list = Array.isArray(explicitAccounts)
      ? explicitAccounts
      : (window.__agyQuotaBadge?.getAccounts?.() || []);
    if (!Array.isArray(list) || !list.length) return;

    list.forEach((acc, idx) => {
      const buckets = (acc?.quotaSummary?.groups || []).flatMap((g) => g.buckets || []);
      const pcts = buckets.map((b) => Number(b?.remainingPercent)).filter(Number.isFinite);
      if (!pcts.length) return;
      const lowest = Math.min(...pcts);
      // 仅用非邮箱稳定键记录内存状态
      const key = String(acc.id || `acc_${idx}`);
      const prev = prevQuotaByKey.get(key);
      prevQuotaByKey.set(key, lowest);
      if (typeof prev === 'number' && prev <= 20 && lowest >= 90) {
        notify({
          eventType: 'quota_recovered',
          convId: `quota_${idx}`,
          modelName: acc.isCurrent ? text('当前账号', 'Active Account') : text('备用账号', 'Backup Account'),
        });
      }
    });
  }

  function clearSettleTimer() {
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
  }

  // 共享前端事件总线接入（与 token-speed / 桌宠等模块联动）
  function onTokenStream(e) {
    const d = e?.detail;
    if (!d || disposed) return;
    if (d.phase === 'start') {
      clearSettleTimer();
      generatingActive = true;
      generatingStartedAt = Date.now();
      generatingConvId = String(d.conversationId || 'relay');
      generatingModelName = String(d.modelName || '').slice(0, 40);
    } else if (d.phase === 'abort') {
      clearSettleTimer();
      generatingActive = false;
      generatingStartedAt = 0;
      const reasonRaw = String(d.reason || d.error || '').trim();
      const isSilentCancel = !reasonRaw || /^(user|cancel|cancelled|canceled|abort|aborted|stop|stopped|manual)$/i.test(reasonRaw);
      if (!isSilentCancel) {
        notify({
          eventType: 'error',
          errorCode: classifyErrorAlertText(reasonRaw) || 'ABORTED',
          convId: String(d.conversationId || 'relay'),
          modelName: String(d.modelName || '').slice(0, 40),
        });
      }
    } else if (d.phase === 'error') {
      clearSettleTimer();
      generatingActive = false;
      generatingStartedAt = 0;
      notify({
        eventType: 'error',
        errorCode: classifyErrorAlertText(d.error || 'RELAY_ERROR') || 'RELAY_ERROR',
        convId: String(d.conversationId || 'relay'),
        modelName: String(d.modelName || '').slice(0, 40),
      });
    } else if (d.phase === 'done') {
      clearSettleTimer();
      const dur = generatingStartedAt ? Math.round((Date.now() - generatingStartedAt) / 1000) : 0;
      generatingActive = false;
      generatingStartedAt = 0;
      notify({
        eventType: 'completed',
        durationSec: dur,
        convId: String(d.conversationId || 'relay'),
        modelName: String(d.modelName || '').slice(0, 40),
      });
    }
  }

  function onAgentStateEvent(e) {
    const d = e?.detail;
    if (!d || disposed) return;
    const typeMap = {
      completed: 'completed',
      done: 'completed',
      approval: 'approval',
      action_required: 'approval',
      error: 'error',
      quota_recovered: 'quota_recovered',
    };
    const mapped = typeMap[d.eventType || d.state];
    if (!mapped) return;
    notify({
      eventType: mapped,
      durationSec: d.durationSec,
      modelName: d.modelName,
      errorCode: d.errorCode,
      convId: d.convId,
    });
  }

  function onAccountsUpdated(e) {
    checkQuotaRecovery(e?.detail);
  }

  // ===== 配置弹窗 UI（Claude 双主题 + 双语 + 0 残留） =====
  function updateStatusLine() {
    const el = document.querySelector('#agy-notifier-modal .agy-nf-status');
    if (!el) return;
    el.textContent = statusText || text('仅前台聚焦不打扰 · 切到后台自动提醒', 'Silent while focused · notifies in background');
    el.dataset.error = String(statusIsError);
  }

  function close() {
    modalOpen = false;
    document.getElementById('agy-notifier-backdrop')?.remove();
    returnFocus?.focus?.();
    returnFocus = null;
  }

  function open() {
    if (disposed) return;
    if (document.getElementById('agy-notifier-backdrop')) return;
    returnFocus = document.activeElement;
    modalOpen = true;
    statusText = '';
    statusIsError = false;

    const backdrop = document.createElement('div');
    backdrop.id = 'agy-notifier-backdrop';
    backdrop.setAttribute(SKIP_I18N_ATTR, 'true');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    document.body.appendChild(backdrop);
    renderModal();
    refresh();
  }

  function createSwitch(checked, ariaLabel, onChange) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'agy-nf-switch';
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', ariaLabel);
    input.checked = Boolean(checked);
    input.onchange = () => onChange(input.checked);
    return input;
  }

  function renderModal() {
    const backdrop = document.getElementById('agy-notifier-backdrop');
    if (!backdrop || disposed) return;

    const draft = structuredClone(config);
    let pendingWebhookUrl; // undefined = 不改动已保存 URL
    let pendingWebhookSecret; // undefined = 不改动已保存密钥

    let modal = document.getElementById('agy-notifier-modal');
    if (!modal) {
      modal = document.createElement('section');
      modal.id = 'agy-notifier-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'agy-nf-heading');
      modal.setAttribute(SKIP_I18N_ATTR, 'true');
      backdrop.appendChild(modal);
    }
    modal.replaceChildren();

    // Header
    const head = document.createElement('div');
    head.className = 'agy-nf-head';
    const titleWrap = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.id = 'agy-nf-heading';
    h2.className = 'agy-nf-title';
    h2.textContent = text('🔔 智能任务通知中心', '🔔 Smart Task Notifier');
    const sub = document.createElement('p');
    sub.className = 'agy-nf-sub';
    sub.textContent = text(
      '前台专注时不打扰，切到后台自动通过柔和音效、Windows Toast 或可选 Webhook 提醒',
      'Silent while focused; gentle Web Audio, Windows Toast, or optional Webhook when in background'
    );
    titleWrap.append(h2, sub);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'agy-nf-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', text('关闭', 'Close'));
    closeBtn.onclick = close;
    head.append(titleWrap, closeBtn);

    const body = document.createElement('div');
    body.className = 'agy-nf-body';

    // Section 1: 总控与防打扰
    const secGeneral = document.createElement('div');
    secGeneral.className = 'agy-nf-sec';
    const secGenTitle = document.createElement('div');
    secGenTitle.className = 'agy-nf-sec-title';
    secGenTitle.textContent = text('触发策略与免打扰', 'TRIGGER & QUIET HOURS');
    secGeneral.appendChild(secGenTitle);

    const rowEnable = document.createElement('div');
    rowEnable.className = 'agy-nf-row';
    rowEnable.innerHTML = `<div class="agy-nf-label"><strong>${text('启用智能任务通知', 'Enable Smart Notifier')}</strong><small>${text('自动感知任务完成、等待审批、异常报错与配额恢复', 'Detects completion, approval prompts, errors, and quota recovery')}</small></div>`;
    rowEnable.appendChild(createSwitch(draft.enabled, text('启用智能任务通知', 'Enable Smart Notifier'), (v) => { draft.enabled = v; }));
    secGeneral.appendChild(rowEnable);

    const rowFocus = document.createElement('div');
    rowFocus.className = 'agy-nf-row';
    rowFocus.innerHTML = `<div class="agy-nf-label"><strong>${text('仅在后台 / 失焦时提醒（前台不打扰）', 'Only notify when unfocused / in background')}</strong><small>${text('当前窗口处于前台聚焦时保持安静，切走窗口后再提醒', 'Stays silent while Antigravity is focused')}</small></div>`;
    rowFocus.appendChild(createSwitch(draft.onlyWhenUnfocused, text('仅后台提醒', 'Only notify when unfocused'), (v) => { draft.onlyWhenUnfocused = v; }));
    secGeneral.appendChild(rowFocus);

    const rowThreshold = document.createElement('div');
    rowThreshold.className = 'agy-nf-row';
    rowThreshold.innerHTML = `<div class="agy-nf-label"><strong>${text('「任务完成」耗时阈值', 'Minimum duration for completion alert')}</strong><small>${text('短问答不打扰；审批与报错不受此阈值限制', 'Skip brief answers; approval & errors always notify')}</small></div>`;
    const durSelect = document.createElement('select');
    durSelect.className = 'agy-nf-select';
    for (const [val, zh, en] of [
      [0, '立即提醒 (0s)', 'Immediate (0s)'],
      [15, '≥ 15 秒（推荐）', '≥ 15s (Recommended)'],
      [30, '≥ 30 秒', '≥ 30s'],
      [60, '≥ 60 秒（长任务）', '≥ 60s (Long tasks)'],
    ]) {
      const opt = document.createElement('option');
      opt.value = String(val);
      opt.textContent = text(zh, en);
      if (draft.minDurationSec === val) opt.selected = true;
      durSelect.appendChild(opt);
    }
    durSelect.onchange = () => { draft.minDurationSec = Number(durSelect.value); };
    rowThreshold.appendChild(durSelect);
    secGeneral.appendChild(rowThreshold);

    const rowQuiet = document.createElement('div');
    rowQuiet.className = 'agy-nf-row';
    rowQuiet.innerHTML = `<div class="agy-nf-label"><strong>${text('免打扰静音时段', 'Quiet Hours')}</strong><small>${text('时段内不播放提示音、不弹 Toast 也不发 Webhook', 'Suppress sound, Toast, and Webhook during quiet hours')}</small></div>`;
    const quietControls = document.createElement('div');
    quietControls.className = 'agy-nf-inline';
    const startInput = document.createElement('input');
    startInput.type = 'time';
    startInput.className = 'agy-nf-input';
    startInput.value = draft.quietHours.start || '23:00';
    startInput.onchange = () => { draft.quietHours.start = startInput.value || '23:00'; };
    const sep = document.createElement('span');
    sep.textContent = '–';
    const endInput = document.createElement('input');
    endInput.type = 'time';
    endInput.className = 'agy-nf-input';
    endInput.value = draft.quietHours.end || '08:00';
    endInput.onchange = () => { draft.quietHours.end = endInput.value || '08:00'; };
    const quietSw = createSwitch(draft.quietHours.enabled, text('启用静音时段', 'Enable quiet hours'), (v) => {
      draft.quietHours.enabled = v;
      startInput.disabled = !v;
      endInput.disabled = !v;
    });
    startInput.disabled = !draft.quietHours.enabled;
    endInput.disabled = !draft.quietHours.enabled;
    quietControls.append(startInput, sep, endInput, quietSw);
    rowQuiet.appendChild(quietControls);
    secGeneral.appendChild(rowQuiet);

    // Section 2: 监听事件类型
    const secEvents = document.createElement('div');
    secEvents.className = 'agy-nf-sec';
    const secEvTitle = document.createElement('div');
    secEvTitle.className = 'agy-nf-sec-title';
    secEvTitle.textContent = text('监听事件分级', 'EVENT TYPES');
    secEvents.appendChild(secEvTitle);

    const evGrid = document.createElement('div');
    evGrid.className = 'agy-nf-grid2';
    for (const [key, zh, en] of [
      ['completed', '✅ 任务输出完成', '✅ Task Completed'],
      ['approval', '🔔 等待人工审批（优先）', '🔔 Approval Required'],
      ['error', '⚠️ 运行报错 / 中断', '⚠️ Error / Interrupted'],
      ['quotaRecovered', '🔋 配额恢复充足', '🔋 Quota Recovered'],
    ]) {
      const pill = document.createElement('label');
      pill.className = 'agy-nf-ev-pill';
      const span = document.createElement('span');
      span.textContent = text(zh, en);
      pill.append(span, createSwitch(draft.events[key], text(zh, en), (v) => { draft.events[key] = v; }));
      evGrid.appendChild(pill);
    }
    secEvents.appendChild(evGrid);

    // Section 3: 音效与 Windows Toast
    const secSound = document.createElement('div');
    secSound.className = 'agy-nf-sec';
    const secSoundTitle = document.createElement('div');
    secSoundTitle.className = 'agy-nf-sec-title';
    secSoundTitle.textContent = text('提示音与 Windows 原生通知', 'WEB AUDIO & WINDOWS TOAST');
    secSound.appendChild(secSoundTitle);

    const rowAudio = document.createElement('div');
    rowAudio.className = 'agy-nf-row';
    rowAudio.innerHTML = `<div class="agy-nf-label"><strong>${text('Web Audio 温和提示音', 'Gentle Web Audio Chime')}</strong><small>${text('零外部音频文件，按事件区分悦耳和弦', 'Zero external assets; distinct gentle harmonic tones')}</small></div>`;
    rowAudio.appendChild(createSwitch(draft.sound.enabled, text('启用提示音', 'Enable sound'), (v) => { draft.sound.enabled = v; }));
    secSound.appendChild(rowAudio);

    const rowPreset = document.createElement('div');
    rowPreset.className = 'agy-nf-row';
    const presetLeft = document.createElement('div');
    presetLeft.className = 'agy-nf-inline';
    const presetSel = document.createElement('select');
    presetSel.className = 'agy-nf-select';
    for (const [val, zh, en] of [
      ['chime', '🎐 柔和风铃', '🎐 Warm Chime'],
      ['marimba', '🪵 木琴清音', '🪵 Soft Marimba'],
      ['droplet', '💧 清晨水滴', '💧 Dew Droplet'],
      ['bell', '🔔 禅意铜铃', '🔔 Zen Bell'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text(zh, en);
      if (draft.sound.preset === val) opt.selected = true;
      presetSel.appendChild(opt);
    }
    presetSel.onchange = () => {
      draft.sound.preset = presetSel.value;
      playSound('completed', { preset: draft.sound.preset, volume: draft.sound.volume });
    };

    const volRange = document.createElement('input');
    volRange.type = 'range';
    volRange.className = 'agy-nf-range';
    volRange.min = '0.05';
    volRange.max = '1';
    volRange.step = '0.05';
    volRange.value = String(draft.sound.volume ?? 0.45);
    const volLabel = document.createElement('span');
    volLabel.style.cssText = 'font-size:11.5px;opacity:.7;min-width:34px;font-variant-numeric:tabular-nums;';
    volLabel.textContent = `${Math.round((draft.sound.volume ?? 0.45) * 100)}%`;
    volRange.oninput = () => {
      draft.sound.volume = Number(volRange.value);
      volLabel.textContent = `${Math.round(draft.sound.volume * 100)}%`;
    };
    presetLeft.append(presetSel, volRange, volLabel);
    rowPreset.appendChild(presetLeft);
    secSound.appendChild(rowPreset);

    const previewBar = document.createElement('div');
    previewBar.className = 'agy-nf-preview-bar';
    for (const [ev, zh, en] of [
      ['completed', '▶ 试听完成', '▶ Done'],
      ['approval', '▶ 试听审批', '▶ Approval'],
      ['error', '▶ 试听报错', '▶ Error'],
      ['quota_recovered', '▶ 试听配额', '▶ Quota'],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'agy-nf-btn';
      b.textContent = text(zh, en);
      b.onclick = () => playSound(ev, { preset: draft.sound.preset, volume: draft.sound.volume });
      previewBar.appendChild(b);
    }
    secSound.appendChild(previewBar);

    const rowToast = document.createElement('div');
    rowToast.className = 'agy-nf-row';
    rowToast.innerHTML = `<div class="agy-nf-label"><strong>${text('Windows 原生桌面 Toast 通知', 'Windows Native Toast Notification')}</strong><small>${text('通过安全环境变量传参弹出系统右下角横幅', 'Native Windows toast via injection-safe env parameters')}</small></div>`;
    const toastActions = document.createElement('div');
    toastActions.className = 'agy-nf-inline';
    const testToastBtn = document.createElement('button');
    testToastBtn.type = 'button';
    testToastBtn.className = 'agy-nf-btn';
    testToastBtn.textContent = text('🧪 测试 Toast', '🧪 Test Toast');
    testToastBtn.onclick = () => testNotification({ channel: 'toast', eventType: 'test' });
    toastActions.append(testToastBtn, createSwitch(draft.toast.enabled, text('启用 Toast', 'Enable Toast'), (v) => { draft.toast.enabled = v; }));
    rowToast.appendChild(toastActions);
    secSound.appendChild(rowToast);

    // Section 4: 可选 Webhook 远程推送（默认关闭）
    const secWh = document.createElement('div');
    secWh.className = 'agy-nf-sec';
    const secWhTitle = document.createElement('div');
    secWhTitle.className = 'agy-nf-sec-title';
    secWhTitle.innerHTML = `<span>${text('可选 Webhook 远程推送（默认关闭）', 'OPTIONAL WEBHOOK PUSH (DEFAULT OFF)')}</span>`;
    secWh.appendChild(secWhTitle);

    const privacyNote = document.createElement('div');
    privacyNote.className = 'agy-nf-privacy-note';
    privacyNote.textContent = text(
      '🔒 安全与隐私承诺：Webhook 默认关闭，仅允许 https:// 或本机回环调试地址，仅发送简短事件摘要（状态/耗时/模型名），绝不发送对话正文、账号邮箱或 API 密钥。',
      '🔒 Privacy Guarantee: Off by default. Only https:// or loopback debug URLs are allowed. Sends short event summaries only — never chat text, emails, or API keys.'
    );
    secWh.appendChild(privacyNote);

    const rowWhToggle = document.createElement('div');
    rowWhToggle.className = 'agy-nf-row';
    rowWhToggle.innerHTML = `<div class="agy-nf-label"><strong>${text('启用 Webhook 推送', 'Enable Webhook Push')}</strong><small>${text('离开电脑时推送至手机 / 办公 IM', 'Forward brief alerts to mobile or team chat when away')}</small></div>`;
    const whControls = document.createElement('div');
    whControls.className = 'agy-nf-inline';
    const providerSel = document.createElement('select');
    providerSel.className = 'agy-nf-select';
    for (const [val, zh, en] of [
      ['feishu', '飞书机器人', 'Feishu / Lark'],
      ['dingtalk', '钉钉机器人', 'DingTalk'],
      ['wecom', '企业微信', 'WeCom'],
      ['bark', 'Bark (iOS)', 'Bark (iOS)'],
      ['generic', '通用 JSON', 'Generic JSON'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text(zh, en);
      if (draft.webhook.provider === val) opt.selected = true;
      providerSel.appendChild(opt);
    }
    providerSel.onchange = () => { draft.webhook.provider = providerSel.value; };
    whControls.append(providerSel, createSwitch(draft.webhook.enabled, text('启用 Webhook', 'Enable Webhook'), (v) => { draft.webhook.enabled = v; }));
    rowWhToggle.appendChild(whControls);
    secWh.appendChild(rowWhToggle);

    const urlField = document.createElement('div');
    urlField.className = 'agy-nf-field';
    const urlLbl = document.createElement('label');
    urlLbl.textContent = text('Webhook URL（仅支持 https:// 或本机 127.0.0.1 / localhost）', 'Webhook URL (https:// or localhost only)');
    urlField.appendChild(urlLbl);
    if (draft.webhook.urlConfigured && draft.webhook.urlMasked) {
      const maskedRow = document.createElement('div');
      maskedRow.className = 'agy-nf-masked';
      const maskedTxt = document.createElement('span');
      maskedTxt.textContent = `${text('已配置：', 'Saved: ')}${draft.webhook.urlMasked}`;
      const clearUrlBtn = document.createElement('button');
      clearUrlBtn.type = 'button';
      clearUrlBtn.className = 'agy-nf-btn';
      clearUrlBtn.textContent = text('清空', 'Clear');
      clearUrlBtn.onclick = () => {
        pendingWebhookUrl = '';
        draft.webhook.urlConfigured = false;
        draft.webhook.urlMasked = '';
        maskedRow.remove();
        showMiniToast(text('已标记清空 URL，点击保存生效', 'URL marked for removal; click Save'));
      };
      maskedRow.append(maskedTxt, clearUrlBtn);
      urlField.appendChild(maskedRow);
    }
    const urlInput = document.createElement('input');
    urlInput.type = 'url';
    urlInput.className = 'agy-nf-input';
    urlInput.placeholder = draft.webhook.urlConfigured
      ? text('留空保持原 URL，或粘贴新的 https:// 地址覆盖', 'Leave blank to keep existing URL, or paste new https:// URL')
      : 'https://open.feishu.cn/open-apis/bot/v2/hook/...';
    urlInput.oninput = () => {
      const v = urlInput.value.trim();
      pendingWebhookUrl = v ? v : undefined;
    };
    urlField.appendChild(urlInput);
    secWh.appendChild(urlField);

    const secretField = document.createElement('div');
    secretField.className = 'agy-nf-field';
    const secLbl = document.createElement('label');
    secLbl.textContent = text('可选签名密钥 / Bark Device Key（安全脱敏存储）', 'Optional Signing Secret / Bark Device Key');
    const secRow = document.createElement('div');
    secRow.className = 'agy-nf-inline';
    const secretInput = document.createElement('input');
    secretInput.type = 'password';
    secretInput.className = 'agy-nf-input';
    secretInput.style.flex = '1';
    secretInput.autocomplete = 'new-password';
    secretInput.placeholder = draft.webhook.hasSecret
      ? text('已配置密钥（留空保留，输入新值覆盖）', 'Secret saved (leave blank to keep)')
      : text('可选：飞书/钉钉加签密钥或通用 HMAC 密钥', 'Optional HMAC signing secret');
    secretInput.oninput = () => {
      const v = secretInput.value.trim();
      pendingWebhookSecret = v ? v : undefined;
    };
    const testWhBtn = document.createElement('button');
    testWhBtn.type = 'button';
    testWhBtn.className = 'agy-nf-btn';
    testWhBtn.textContent = text('🧪 测试 Webhook', '🧪 Test Webhook');
    testWhBtn.onclick = async () => {
      if (pendingWebhookUrl !== undefined || pendingWebhookSecret !== undefined) {
        try {
          await commitDraft();
        } catch {
          return;
        }
      }
      await testNotification({ channel: 'webhook', eventType: 'test' });
    };
    secRow.append(secretInput, testWhBtn);
    secretField.append(secLbl, secRow);
    secWh.appendChild(secretField);

    body.append(secGeneral, secEvents, secSound, secWh);

    async function commitDraft() {
      const patch = {
        enabled: draft.enabled,
        onlyWhenUnfocused: draft.onlyWhenUnfocused,
        minDurationSec: draft.minDurationSec,
        debounceSec: draft.debounceSec,
        sound: { ...draft.sound },
        toast: { ...draft.toast },
        quietHours: { ...draft.quietHours },
        events: { ...draft.events },
        webhook: {
          enabled: draft.webhook.enabled,
          provider: draft.webhook.provider,
        },
      };
      if (pendingWebhookUrl !== undefined) patch.webhook.url = pendingWebhookUrl;
      if (pendingWebhookSecret !== undefined) patch.webhook.secret = pendingWebhookSecret;
      return saveConfig(patch);
    }

    // Footer
    const foot = document.createElement('div');
    foot.className = 'agy-nf-foot';
    const statusEl = document.createElement('div');
    statusEl.className = 'agy-nf-status';
    statusEl.setAttribute('role', 'status');
    const footBtns = document.createElement('div');
    footBtns.className = 'agy-nf-inline';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'agy-nf-btn';
    resetBtn.textContent = text('恢复默认', 'Reset');
    resetBtn.onclick = async () => {
      try {
        const data = await apiRequest({ action: 'reset' });
        if (data.config) {
          config = mergeConfig(data.config);
          saveCachedConfig(config);
        }
        statusIsError = false;
        statusText = text('已恢复默认配置', 'Restored defaults');
        renderModal();
      } catch (err) {
        statusIsError = true;
        statusText = err.message;
        updateStatusLine();
      }
    };

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'agy-nf-btn primary';
    saveBtn.textContent = text('💾 保存配置', '💾 Save Settings');
    saveBtn.onclick = async () => {
      saveBtn.disabled = true;
      try {
        await commitDraft();
        showMiniToast(text('🔔 智能通知配置已保存', '🔔 Notifier settings saved'));
      } catch {} finally {
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    };

    footBtns.append(resetBtn, saveBtn);
    foot.append(statusEl, footBtns);
    modal.append(head, body, foot);
    updateStatusLine();
    closeBtn.focus();
  }

  function hasHigherOverlay() {
    return Boolean(document.querySelector('#agy-command-palette-backdrop, .agy-mermaid-lightbox, #agy-mermaid-lightbox, #agy-network-doctor-backdrop, #agy-account-menu'));
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && modalOpen && !hasHigherOverlay()) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  function onSuiteSettingsUpdated() {
    if (modalOpen) renderModal();
  }

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (isSuiteElement(m.target)) continue;
      scheduleScan();
      break;
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  liveWatchTimer = setInterval(() => {
    if (!disposed && generatingActive) scanDomState();
  }, 1000);

  quotaPollTimer = setInterval(() => {
    if (!disposed) checkQuotaRecovery();
  }, 30000);

  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('agy-token-stream', onTokenStream);
  window.addEventListener('agy-agent-state', onAgentStateEvent);
  window.addEventListener('agy-accounts-updated', onAccountsUpdated);
  window.addEventListener('agy-suite-settings-updated', onSuiteSettingsUpdated);

  refresh();
  checkQuotaRecovery();

  window.__agyNotifier = {
    open,
    close,
    isOpen: () => modalOpen,
    getConfig: () => structuredClone(config),
    saveConfig,
    refresh,
    playSound,
    notify,
    testNotification,
    getStatus: () => ({
      enabled: config.enabled,
      focused: isWindowFocused(),
      quietHoursActive: isInQuietHours(config.quietHours),
      generatingActive,
      webhookEnabled: Boolean(config.webhook?.enabled && config.webhook?.urlConfigured),
    }),
  };

  window.__agyNotifierCleanup = () => {
    disposed = true;
    observer.disconnect();
    clearTimeout(settleTimer);
    clearTimeout(scanTimer);
    clearTimeout(miniToastTimer);
    clearInterval(liveWatchTimer);
    clearInterval(quotaPollTimer);
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('agy-token-stream', onTokenStream);
    window.removeEventListener('agy-agent-state', onAgentStateEvent);
    window.removeEventListener('agy-accounts-updated', onAccountsUpdated);
    window.removeEventListener('agy-suite-settings-updated', onSuiteSettingsUpdated);
    close();
    document.getElementById('agy-notifier-toast')?.remove();
    style.remove();
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
    audioCtx = null;
    delete window.__agyNotifier;
  };
})();
