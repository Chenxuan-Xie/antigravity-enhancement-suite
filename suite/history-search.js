(() => {
  window.__agyHistorySearchCleanup?.();

  const API = 'http://127.0.0.1:19823/api/suite/history';
  const PINBOARD_API = 'http://127.0.0.1:19823/api/suite/pinboard';

  let disposed = false;
  let isOpen = false;
  let activeTab = 'search'; // 'search' | 'storage'
  let returnFocus = null;
  let debounceTimer = null;
  let toastTimer = null;
  let searchAbort = null;
  let storageAbort = null;
  let previewAbort = null;
  let isComposing = false;
  let pendingModalRefresh = false;

  // Search state
  let query = '';
  let useRegex = false;
  let caseSensitive = false;
  let scope = 'all';
  let includeThinking = false;
  let includeToolOutputs = false;
  let searchLoading = false;
  let searchError = '';
  let searchData = null;

  // Preview state
  let previewConvId = '';
  let previewLoading = false;
  let previewError = '';
  let previewData = null;

  // Storage cleaner state
  let storageLoading = false;
  let storageError = '';
  let storageData = null;
  let storageSortBy = 'cleanable';
  let cleanMode = 'cache'; // 'cache' | 'conversation'
  let selectedIds = new Set();
  let pendingConfirm = null; // { convIds, mode, estimatedBytes }
  let cleaning = false;

  const text = (cn, en) => (window.__agySuiteSettings?.i18n === false ? en : cn);

  function getActiveConvId() {
    const m = String(location.pathname || '').match(/\/c\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '0 B';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatRelativeTime(isoOrMs) {
    const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(String(isoOrMs || ''));
    if (!ms || Number.isNaN(ms)) return '-';
    const diff = Math.max(0, Date.now() - ms);
    const min = Math.floor(diff / 60000);
    if (min < 1) return text('刚刚', 'Just now');
    if (min < 60) return text(`${min} 分钟前`, `${min}m ago`);
    const hr = Math.floor(min / 60);
    if (hr < 24) return text(`${hr} 小时前`, `${hr}h ago`);
    const day = Math.floor(hr / 24);
    if (day < 30) return text(`${day} 天前`, `${day}d ago`);
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function roleLabel(source, label) {
    if (source === 'user') return text('用户', 'User');
    if (source === 'assistant') return 'AI';
    if (source === 'thinking') return text('思考链', 'Thinking');
    if (source === 'tool') return text('工具输出', 'Tool');
    if (source === 'artifact') return label || 'Artifact';
    return label || source || '';
  }

  const style = document.createElement('style');
  style.id = 'agy-history-style';
  style.setAttribute('data-ag-localization-skip', 'true');
  style.textContent = `
    #agy-history-backdrop {
      position: fixed; inset: 0; z-index: 10032;
      background: var(--scrim, rgba(15, 14, 13, 0.46));
      backdrop-filter: blur(4px);
      display: flex; align-items: center; justify-content: center; padding: 18px;
    }
    #agy-history-modal {
      width: min(880px, 100%);
      height: min(690px, calc(100vh - 36px));
      display: flex; flex-direction: column;
      border-radius: 20px;
      border: 1px solid var(--border, rgba(20, 20, 19, 0.12));
      background: var(--background, #FAF9F5);
      color: var(--foreground, #141413);
      box-shadow: 0 28px 96px rgba(0, 0, 0, 0.26);
      font: 13px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      overflow: hidden;
      animation: agyHsPop 0.16s cubic-bezier(0.16, 1, 0.3, 1) both;
      position: relative;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) #agy-history-modal {
      background: #22211F;
      color: #ECE9E2;
      border-color: rgba(236, 233, 226, 0.13);
      box-shadow: 0 32px 104px rgba(0, 0, 0, 0.65);
    }
    @keyframes agyHsPop {
      from { opacity: 0; transform: translateY(8px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .agy-hs-head {
      padding: 15px 20px 12px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.15));
      flex-shrink: 0;
    }
    .agy-hs-head-left { display: flex; align-items: center; gap: 14px; min-width: 0; flex-wrap: wrap; }
    .agy-hs-title { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; display: flex; align-items: center; gap: 7px; }
    .agy-hs-tabs {
      display: inline-flex; gap: 4px; padding: 3px; border-radius: 10px;
      background: var(--sidebar, rgba(240, 238, 230, 0.85));
      border: 1px solid var(--border, rgba(128, 128, 128, 0.14));
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-tabs { background: #191817; }
    .agy-hs-tab {
      border: 0; background: transparent; color: inherit; cursor: pointer;
      padding: 5px 12px; border-radius: 7px; font: 500 12px system-ui, sans-serif;
      opacity: 0.72; transition: all 0.14s; white-space: nowrap;
    }
    .agy-hs-tab:hover { opacity: 1; }
    .agy-hs-tab[data-active="true"] {
      background: var(--card, #FFFFFF); color: #D97757; opacity: 1; font-weight: 600;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-tab[data-active="true"] {
      background: #2C2B28; color: #E58D6F; box-shadow: 0 1px 6px rgba(0, 0, 0, 0.35);
    }
    .agy-hs-close {
      border: 0; background: transparent; color: inherit; width: 30px; height: 30px;
      border-radius: 8px; font-size: 20px; line-height: 1; cursor: pointer; opacity: 0.7;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .agy-hs-close:hover, .agy-hs-close:focus-visible { background: rgba(128, 128, 128, 0.14); opacity: 1; outline: none; }
    .agy-hs-bar {
      padding: 11px 20px;
      display: flex; flex-direction: column; gap: 8px;
      border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.13));
      background: var(--sidebar, rgba(240, 238, 230, 0.56));
      flex-shrink: 0;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-bar { background: rgba(25, 24, 23, 0.72); }
    .agy-hs-search-row { display: flex; align-items: center; gap: 8px; }
    .agy-hs-input-wrap {
      flex: 1; display: flex; align-items: center; gap: 6px; padding: 0 10px;
      border-radius: 10px; border: 1px solid var(--border, rgba(128, 128, 128, 0.25));
      background: var(--card, #FFFFFF); transition: border-color 0.15s;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-input-wrap { background: #1A1918; }
    .agy-hs-input-wrap:focus-within { border-color: #D97757; }
    #agy-hs-query {
      flex: 1; border: 0; background: transparent; color: inherit; outline: none;
      padding: 8px 2px; font: 13.5px/1.4 system-ui, sans-serif; min-width: 0;
    }
    .agy-hs-flag {
      border: 1px solid transparent; background: transparent; color: inherit; cursor: pointer;
      padding: 2px 6px; border-radius: 6px; font: 600 11.5px ui-monospace, monospace;
      opacity: 0.58; transition: all 0.13s;
    }
    .agy-hs-flag:hover { opacity: 1; background: rgba(128, 128, 128, 0.12); }
    .agy-hs-flag[data-on="true"] {
      opacity: 1; color: #D97757; background: rgba(217, 119, 87, 0.14); border-color: rgba(217, 119, 87, 0.35);
    }
    .agy-hs-filter-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      font-size: 11.5px;
    }
    .agy-hs-filter-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .agy-hs-pill {
      padding: 4px 10px; border-radius: 999px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.24));
      background: transparent; color: inherit; font: 500 11.5px system-ui, sans-serif;
      cursor: pointer; transition: all 0.14s; white-space: nowrap;
    }
    .agy-hs-pill:hover { border-color: #D97757; color: #D97757; }
    .agy-hs-pill[data-active="true"] {
      background: rgba(217, 119, 87, 0.14); border-color: #D97757; color: #D97757; font-weight: 600;
    }
    .agy-hs-check-label {
      display: inline-flex; align-items: center; gap: 4px; cursor: pointer; opacity: 0.78;
      user-select: none; padding: 2px 4px;
    }
    .agy-hs-check-label:hover { opacity: 1; }
    .agy-hs-check-label input { accent-color: #D97757; cursor: pointer; }
    .agy-hs-meta { font-size: 11.5px; opacity: 0.62; font-variant-numeric: tabular-nums; }
    .agy-hs-btn {
      padding: 6px 11px; border-radius: 8px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.25));
      background: transparent; color: inherit; font: 500 12px system-ui, sans-serif;
      cursor: pointer; transition: all 0.14s; white-space: nowrap;
      display: inline-flex; align-items: center; gap: 5px;
    }
    .agy-hs-btn:hover:not(:disabled), .agy-hs-btn:focus-visible:not(:disabled) {
      border-color: #D97757; color: #D97757; outline: none;
    }
    .agy-hs-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .agy-hs-btn.primary { background: #D97757; border-color: #D97757; color: #FFFFFF; font-weight: 600; }
    .agy-hs-btn.primary:hover:not(:disabled) { background: #C46344; border-color: #C46344; color: #FFFFFF; }
    .agy-hs-btn.danger { background: #B84233; border-color: #B84233; color: #FFFFFF; font-weight: 600; }
    .agy-hs-btn.danger:hover:not(:disabled) { background: #9E3427; border-color: #9E3427; color: #FFFFFF; }
    .agy-hs-btn.sm { padding: 4px 9px; font-size: 11.5px; border-radius: 7px; }
    .agy-hs-body {
      flex: 1; overflow-y: auto; padding: 14px 20px; display: flex; flex-direction: column; gap: 10px;
      min-height: 0;
    }
    .agy-hs-empty {
      padding: 40px 20px; text-align: center; opacity: 0.64; font-size: 13px; line-height: 1.7;
    }
    .agy-hs-error {
      padding: 10px 14px; border-radius: 10px;
      background: rgba(197, 87, 69, 0.11); border: 1px solid rgba(197, 87, 69, 0.35);
      color: #A63626; font-size: 12.5px;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-error { color: #F2ADA0; }
    .agy-hs-card {
      border-radius: 13px; padding: 12px 14px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.18));
      background: var(--card, #FFFFFF);
      display: flex; flex-direction: column; gap: 8px;
      transition: border-color 0.14s, box-shadow 0.14s;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-card { background: #282725; }
    .agy-hs-card:hover { border-color: rgba(217, 119, 87, 0.45); }
    .agy-hs-card-head {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
    }
    .agy-hs-card-title-wrap { min-width: 0; flex: 1; }
    .agy-hs-card-title {
      font-size: 13.5px; font-weight: 600; margin: 0; word-break: break-word;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .agy-hs-card-sub {
      margin-top: 4px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
      font-size: 11px; opacity: 0.64; font-variant-numeric: tabular-nums;
    }
    .agy-hs-badge {
      padding: 1px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 500;
      background: var(--muted, rgba(128, 128, 128, 0.13)); white-space: nowrap;
    }
    .agy-hs-badge.accent {
      background: rgba(217, 119, 87, 0.15); color: #B85636; font-weight: 600;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-badge.accent { color: #F09B7E; }
    .agy-hs-badge.safe {
      background: rgba(46, 125, 71, 0.14); color: #24663A; font-weight: 600;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-badge.safe { color: #7FD199; }
    .agy-hs-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .agy-hs-snippets { display: flex; flex-direction: column; gap: 5px; }
    .agy-hs-snippet {
      padding: 6px 9px; border-radius: 8px;
      background: var(--muted, rgba(128, 128, 128, 0.08));
      font-size: 12px; line-height: 1.55; word-break: break-word;
      display: flex; align-items: baseline; gap: 7px;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-snippet { background: rgba(255, 255, 255, 0.04); }
    .agy-hs-role {
      font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 5px;
      background: rgba(128, 128, 128, 0.16); opacity: 0.85; flex-shrink: 0;
    }
    .agy-hs-snippet-text { flex: 1; min-width: 0; opacity: 0.9; }
    .agy-hs-mark {
      background: rgba(217, 119, 87, 0.28); color: inherit; font-weight: 700;
      padding: 0 2px; border-radius: 3px;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-mark { background: rgba(217, 119, 87, 0.42); }
    .agy-hs-kpi-grid {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;
    }
    .agy-hs-kpi {
      padding: 10px 13px; border-radius: 12px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.17));
      background: var(--card, #FFFFFF);
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-kpi { background: #282725; }
    .agy-hs-kpi-label { font-size: 11px; opacity: 0.62; }
    .agy-hs-kpi-val { font-size: 17px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .agy-hs-kpi-val.accent { color: #D97757; }
    .agy-hs-mode-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
    }
    .agy-hs-select {
      padding: 5px 9px; border-radius: 8px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.25));
      background: var(--card, #FFFFFF); color: inherit; font: 12px system-ui, sans-serif;
    }
    .agy-hs-select option { background: #FAF9F5; color: #141413; }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-select { background: #1B1A18; color: #ECE9E2; }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-select option { background: #1B1A18; color: #ECE9E2; }
    .agy-hs-storage-row {
      display: flex; align-items: flex-start; gap: 10px;
      padding: 10px 12px; border-radius: 12px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.17));
      background: var(--card, #FFFFFF);
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-storage-row { background: #282725; }
    .agy-hs-storage-row[data-selected="true"] { border-color: rgba(217, 119, 87, 0.55); background: rgba(217, 119, 87, 0.04); }
    .agy-hs-storage-row input[type="checkbox"] { margin-top: 3px; accent-color: #D97757; cursor: pointer; width: 15px; height: 15px; flex-shrink: 0; }
    .agy-hs-storage-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
    .agy-hs-bar-track {
      height: 6px; border-radius: 999px; overflow: hidden;
      background: rgba(128, 128, 128, 0.16); display: flex;
    }
    .agy-hs-bar-clean { background: #D97757; height: 100%; }
    .agy-hs-bar-keep { background: rgba(128, 128, 128, 0.42); height: 100%; }
    .agy-hs-foot {
      padding: 11px 20px;
      border-top: 1px solid var(--border, rgba(128, 128, 128, 0.15));
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      flex-shrink: 0; background: var(--background, #FAF9F5);
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-foot { background: #22211F; }
    .agy-hs-confirm-bar {
      width: 100%; padding: 11px 14px; border-radius: 12px;
      border: 1px solid rgba(197, 87, 69, 0.45);
      background: rgba(197, 87, 69, 0.09);
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    }
    .agy-hs-confirm-text { font-size: 12px; line-height: 1.5; flex: 1; min-width: 220px; }
    .agy-hs-confirm-text strong { color: #B84233; }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-confirm-text strong { color: #F2ADA0; }
    .agy-hs-preview-overlay {
      position: absolute; inset: 0; z-index: 5;
      background: var(--background, #FAF9F5);
      display: flex; flex-direction: column;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-preview-overlay { background: #22211F; }
    .agy-hs-preview-body {
      flex: 1; overflow-y: auto; padding: 14px 20px; display: flex; flex-direction: column; gap: 10px;
    }
    .agy-hs-msg {
      padding: 10px 12px; border-radius: 11px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.16));
      background: var(--card, #FFFFFF);
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-hs-msg { background: #282725; }
    .agy-hs-msg[data-role="user"] { border-left: 3px solid #D97757; }
    .agy-hs-msg-head { display: flex; align-items: center; justify-content: space-between; font-size: 11px; opacity: 0.65; margin-bottom: 5px; }
    .agy-hs-msg-body { margin: 0; white-space: pre-wrap; word-break: break-word; font: 12.5px/1.6 system-ui, sans-serif; }
    #agy-history-toast {
      position: fixed; right: 20px; bottom: 26px; z-index: 10060;
      padding: 9px 15px; border-radius: 999px;
      background: #232220; color: #ECE9E2; border: 1px solid rgba(217, 119, 87, 0.5);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28); font: 500 12px system-ui, sans-serif;
    }
    @media (max-width: 640px) {
      .agy-hs-kpi-grid { grid-template-columns: 1fr; }
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  function showToast(msg) {
    if (disposed) return;
    document.getElementById('agy-history-toast')?.remove();
    clearTimeout(toastTimer);
    const el = document.createElement('div');
    el.id = 'agy-history-toast';
    el.setAttribute('data-ag-localization-skip', 'true');
    el.setAttribute('role', 'status');
    el.textContent = msg;
    document.body.appendChild(el);
    toastTimer = setTimeout(() => el.remove(), 2800);
  }

  function navigateToConversation(convId) {
    const safe = encodeURIComponent(String(convId || '').trim());
    if (!safe) return;
    const targetPath = `/c/${safe}`;
    close();
    const existing = document.querySelector(`a[href="${targetPath}"]`) ||
      [...document.querySelectorAll('a[href*="/c/"]')].find((a) => {
        try {
          return new URL(a.href, location.origin).pathname === targetPath;
        } catch {
          return false;
        }
      });
    if (existing) {
      existing.click();
      showToast(text('已切换到目标对话', 'Switched to conversation'));
      return;
    }
    try {
      window.history.pushState({}, '', targetPath);
      window.dispatchEvent(new PopStateEvent('popstate'));
      showToast(text(`已跳转到 ${targetPath}`, `Navigated to ${targetPath}`));
    } catch {
      location.assign(targetPath);
    }
  }

  async function fetchSearch(opts = {}) {
    if (disposed) return null;
    if (opts.query !== undefined) query = String(opts.query);
    searchAbort?.abort();
    searchAbort = new AbortController();
    searchLoading = true;
    searchError = '';
    renderContent();

    const params = new URLSearchParams({
      action: 'search',
      q: query,
      regex: useRegex ? '1' : '0',
      case: caseSensitive ? '1' : '0',
      scope,
      thinking: includeThinking ? '1' : '0',
      tools: includeToolOutputs ? '1' : '0',
      limit: '50',
      refresh: opts.refresh ? '1' : '0',
    });

    try {
      const res = await fetch(`${API}?${params.toString()}`, {
        method: 'GET',
        signal: searchAbort.signal,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || text('历史检索服务不可用', 'History search unavailable'));
      if (disposed) return null;
      searchData = data;
      searchLoading = false;
      renderContent();
      return data;
    } catch (err) {
      if (err?.name === 'AbortError' || disposed) return null;
      searchLoading = false;
      searchError = err?.message || String(err);
      renderContent();
      return null;
    }
  }

  async function fetchStorage(forceRefresh = false) {
    if (disposed) return null;
    storageAbort?.abort();
    storageAbort = new AbortController();
    storageLoading = true;
    storageError = '';
    pendingConfirm = null;
    renderContent();

    const params = new URLSearchParams({
      action: 'storage',
      activeConvId: getActiveConvId(),
      sortBy: storageSortBy,
      refresh: forceRefresh ? '1' : '0',
    });

    try {
      const res = await fetch(`${API}?${params.toString()}`, {
        method: 'GET',
        signal: storageAbort.signal,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || text('空间扫描服务不可用', 'Storage scan unavailable'));
      if (disposed) return null;
      storageData = data;
      pruneSelectionsForMode(cleanMode);
      storageLoading = false;
      renderContent();
      return data;
    } catch (err) {
      if (err?.name === 'AbortError' || disposed) return null;
      storageLoading = false;
      storageError = err?.message || String(err);
      renderContent();
      return null;
    }
  }

  async function openPreview(convId) {
    if (disposed) return;
    previewAbort?.abort();
    previewAbort = new AbortController();
    previewConvId = convId;
    previewLoading = true;
    previewError = '';
    previewData = null;
    renderModal();

    const params = new URLSearchParams({
      action: 'preview',
      convId,
      thinking: includeThinking ? '1' : '0',
    });

    try {
      const res = await fetch(`${API}?${params.toString()}`, {
        method: 'GET',
        signal: previewAbort.signal,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || text('无法读取会话预览', 'Failed to load preview'));
      if (disposed) return;
      previewData = data;
      previewLoading = false;
      renderModal();
    } catch (err) {
      if (err?.name === 'AbortError' || disposed) return;
      previewLoading = false;
      previewError = err?.message || String(err);
      renderModal();
    }
  }

  function closePreview() {
    previewAbort?.abort();
    previewConvId = '';
    previewLoading = false;
    previewError = '';
    previewData = null;
    renderModal();
  }

  async function copyToClipboard(str, okMsg) {
    try {
      await navigator.clipboard.writeText(str);
      showToast(okMsg);
    } catch {
      showToast(text('复制失败，请检查剪贴板权限', 'Copy failed'));
    }
  }

  async function saveToPinboard(title, content) {
    try {
      const res = await fetch(PINBOARD_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert',
          pin: { title: title.slice(0, 80), content: content.slice(0, 15000), source: 'History Search' },
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Pinboard unavailable');
      window.__agyPinboard?.refresh?.();
      showToast(text('已存入跨会话暂存匣 (Alt+B)', 'Saved to Pinboard (Alt+B)'));
    } catch (err) {
      showToast(err?.message || text('存入暂存匣失败', 'Failed to save to Pinboard'));
    }
  }

  function isItemEligibleForMode(item, mode = cleanMode) {
    if (!item || item.isActive) return false;
    if (mode === 'conversation') {
      return !item.hasProtectedFiles && item.totalBytes > 0;
    }
    return item.cleanableBytes > 0;
  }

  function pruneSelectionsForMode(mode = cleanMode) {
    if (!storageData) return;
    const itemMap = new Map((storageData.items || []).map((it) => [it.convId, it]));
    for (const id of [...selectedIds]) {
      if (!isItemEligibleForMode(itemMap.get(id), mode)) {
        selectedIds.delete(id);
      }
    }
  }

  function requestCleanConfirm(convIds, mode) {
    if (!storageData || !convIds.length) return;
    const map = new Map((storageData.items || []).map((it) => [it.convId, it]));
    const eligible = [];
    let estimatedBytes = 0;
    for (const id of convIds) {
      const item = map.get(id);
      if (!isItemEligibleForMode(item, mode)) continue;
      const bytes = mode === 'conversation' ? item.totalBytes : item.cleanableBytes;
      eligible.push(id);
      estimatedBytes += bytes;
    }
    if (!eligible.length) {
      showToast(text('所选会话没有可安全清理的项目（已自动跳过活跃或受保护会话）', 'No eligible items to clean'));
      return;
    }
    pendingConfirm = { convIds: eligible, mode, estimatedBytes };
    renderFooter();
  }

  async function executeConfirmedClean() {
    if (!pendingConfirm || cleaning || disposed) return;
    cleaning = true;
    renderFooter();
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'clean',
          mode: pendingConfirm.mode,
          convIds: pendingConfirm.convIds,
          activeConvId: getActiveConvId(),
          confirm: true,
        }),
        signal: AbortSignal.timeout(65000),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || text('清理失败', 'Cleanup failed'));
      cleaning = false;
      pendingConfirm = null;
      selectedIds.clear();
      showToast(
        text(
          `已将 ${data.recycledTargets} 项移入回收站，释放 ${formatBytes(data.freedBytes)}`,
          `Moved ${data.recycledTargets} items to Recycle Bin, freed ${formatBytes(data.freedBytes)}`
        )
      );
      await fetchStorage(true);
    } catch (err) {
      cleaning = false;
      storageError = err?.message || String(err);
      pendingConfirm = null;
      renderContent();
    }
  }

  function scheduleSearch() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => fetchSearch(), 220);
  }

  function createEl(tag, className, textContent) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (textContent !== undefined) el.textContent = textContent;
    return el;
  }

  function buildSearchToolbar() {
    const bar = createEl('div', 'agy-hs-bar');

    const row1 = createEl('div', 'agy-hs-search-row');
    const wrap = createEl('div', 'agy-hs-input-wrap');
    const icon = createEl('span', '', '🔍');
    icon.style.opacity = '0.55';
    const input = document.createElement('input');
    input.id = 'agy-hs-query';
    input.type = 'text';
    input.value = query;
    input.placeholder = text(
      '全文搜索全部历史对话与 Artifact（支持关键词或开启正则 .*）…',
      'Full-text search all past conversations & Artifacts (keyword or regex .*)…'
    );
    input.setAttribute('aria-label', text('全文搜索历史对话', 'Search conversation history'));
    input.addEventListener('compositionstart', () => {
      isComposing = true;
      clearTimeout(debounceTimer);
    });
    input.addEventListener('compositionend', () => {
      isComposing = false;
      query = input.value;
      if (pendingModalRefresh) {
        pendingModalRefresh = false;
        renderModal();
      }
      scheduleSearch();
    });
    input.oninput = (e) => {
      if (isComposing || e?.isComposing) return;
      query = input.value;
      scheduleSearch();
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        if (isComposing || e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        clearTimeout(debounceTimer);
        query = input.value;
        fetchSearch();
      }
    };

    const regexBtn = createEl('button', 'agy-hs-flag', '.*');
    regexBtn.type = 'button';
    regexBtn.dataset.on = String(useRegex);
    regexBtn.title = text('启用正则表达式', 'Toggle regular expression');
    regexBtn.onclick = () => {
      useRegex = !useRegex;
      regexBtn.dataset.on = String(useRegex);
      fetchSearch();
    };

    const caseBtn = createEl('button', 'agy-hs-flag', 'Aa');
    caseBtn.type = 'button';
    caseBtn.dataset.on = String(caseSensitive);
    caseBtn.title = text('区分大小写', 'Match case');
    caseBtn.onclick = () => {
      caseSensitive = !caseSensitive;
      caseBtn.dataset.on = String(caseSensitive);
      fetchSearch();
    };

    wrap.append(icon, input, regexBtn, caseBtn);

    const refreshBtn = createEl('button', 'agy-hs-btn', text('↻ 刷新索引', '↻ Reindex'));
    refreshBtn.type = 'button';
    refreshBtn.onclick = () => fetchSearch({ refresh: true });

    row1.append(wrap, refreshBtn);

    const row2 = createEl('div', 'agy-hs-filter-row');
    const leftGroup = createEl('div', 'agy-hs-filter-group');

    for (const [val, cn, en] of [
      ['all', '全部范围', 'All'],
      ['messages', '仅对话消息', 'Messages'],
      ['artifacts', '仅 Artifact', 'Artifacts'],
    ]) {
      const pill = createEl('button', 'agy-hs-pill', text(cn, en));
      pill.type = 'button';
      pill.dataset.active = String(scope === val);
      pill.onclick = () => {
        scope = val;
        renderModal();
        fetchSearch();
      };
      leftGroup.appendChild(pill);
    }

    const mkCheck = (checked, labelText, onChange) => {
      const lbl = createEl('label', 'agy-hs-check-label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = checked;
      cb.onchange = () => onChange(cb.checked);
      lbl.append(cb, document.createTextNode(labelText));
      return lbl;
    };

    leftGroup.append(
      mkCheck(includeThinking, text('含思考链', 'Thinking'), (v) => {
        includeThinking = v;
        fetchSearch();
      }),
      mkCheck(includeToolOutputs, text('含工具输出', 'Tools'), (v) => {
        includeToolOutputs = v;
        fetchSearch();
      })
    );

    const meta = createEl('span', 'agy-hs-meta');
    meta.id = 'agy-hs-search-meta';
    row2.append(leftGroup, meta);

    bar.append(row1, row2);
    return bar;
  }

  function buildStorageToolbar() {
    const bar = createEl('div', 'agy-hs-bar');

    const kpis = createEl('div', 'agy-hs-kpi-grid');
    kpis.id = 'agy-hs-kpi-grid';
    bar.appendChild(kpis);

    const modeRow = createEl('div', 'agy-hs-mode-row');
    const modeGroup = createEl('div', 'agy-hs-filter-group');

    const cachePill = createEl(
      'button',
      'agy-hs-pill',
      text('🛡️ 仅清媒体与大缓存（保留对话文字与 Artifact）', '🛡️ Cache & Media Only (Keep Text & Artifacts)')
    );
    cachePill.type = 'button';
    cachePill.dataset.active = String(cleanMode === 'cache');
    cachePill.onclick = () => {
      cleanMode = 'cache';
      pendingConfirm = null;
      pruneSelectionsForMode(cleanMode);
      renderModal();
    };

    const convPill = createEl(
      'button',
      'agy-hs-pill',
      text('🗑️ 整会话移入回收站（非活跃）', '🗑️ Whole Inactive Sessions to Recycle Bin')
    );
    convPill.type = 'button';
    convPill.dataset.active = String(cleanMode === 'conversation');
    convPill.onclick = () => {
      cleanMode = 'conversation';
      pendingConfirm = null;
      pruneSelectionsForMode(cleanMode);
      renderModal();
    };

    modeGroup.append(cachePill, convPill);

    const rightGroup = createEl('div', 'agy-hs-filter-group');

    const selAllBtn = createEl('button', 'agy-hs-btn sm', text('全选可清理', 'Select Cleanable'));
    selAllBtn.type = 'button';
    selAllBtn.onclick = () => {
      if (!storageData) return;
      selectedIds.clear();
      for (const it of storageData.items || []) {
        if (it.isActive) continue;
        if (cleanMode === 'conversation' && it.hasProtectedFiles) continue;
        const b = cleanMode === 'conversation' ? it.totalBytes : it.cleanableBytes;
        if (b > 0) selectedIds.add(it.convId);
      }
      pendingConfirm = null;
      renderContent();
    };

    const selOldBtn = createEl('button', 'agy-hs-btn sm', text('勾选 >7 天', 'Select >7d'));
    selOldBtn.type = 'button';
    selOldBtn.onclick = () => {
      if (!storageData) return;
      selectedIds.clear();
      for (const it of storageData.items || []) {
        if (it.isActive || it.ageDays < 7) continue;
        if (cleanMode === 'conversation' && it.hasProtectedFiles) continue;
        const b = cleanMode === 'conversation' ? it.totalBytes : it.cleanableBytes;
        if (b > 0) selectedIds.add(it.convId);
      }
      pendingConfirm = null;
      renderContent();
    };

    const clearSelBtn = createEl('button', 'agy-hs-btn sm', text('清空勾选', 'Clear'));
    clearSelBtn.type = 'button';
    clearSelBtn.onclick = () => {
      selectedIds.clear();
      pendingConfirm = null;
      renderContent();
    };

    const sortSel = createEl('select', 'agy-hs-select');
    sortSel.setAttribute('aria-label', text('排序方式', 'Sort by'));
    for (const [val, cn, en] of [
      ['cleanable', '按可释放体积', 'Sort: Reclaimable'],
      ['total', '按总占用体积', 'Sort: Total Size'],
      ['updated', '按最近活跃时间', 'Sort: Recent'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text(cn, en);
      sortSel.appendChild(opt);
    }
    sortSel.value = storageSortBy;
    sortSel.onchange = () => {
      storageSortBy = sortSel.value;
      fetchStorage(false);
    };

    const rescanBtn = createEl('button', 'agy-hs-btn sm', text('↻ 重扫', '↻ Rescan'));
    rescanBtn.type = 'button';
    rescanBtn.onclick = () => fetchStorage(true);

    rightGroup.append(selAllBtn, selOldBtn, clearSelBtn, sortSel, rescanBtn);
    modeRow.append(modeGroup, rightGroup);
    bar.appendChild(modeRow);
    return bar;
  }

  function renderSearchBody(body) {
    const meta = document.getElementById('agy-hs-search-meta');
    if (meta) {
      if (searchLoading) {
        meta.textContent = text('正在检索本地 Brain 对话…', 'Indexing & searching local brain…');
      } else if (searchData) {
        const timeoutSuffix = searchData.timedOut
          ? text(' · 已达超时保护上限', ' · timeout guard reached')
          : '';
        meta.textContent = query.trim()
          ? text(
              `命中 ${searchData.matchedConversations}/${searchData.totalConversations} 个会话 · ${searchData.totalHits} 处匹配 · ${searchData.durationMs}ms${timeoutSuffix}`,
              `${searchData.matchedConversations}/${searchData.totalConversations} chats · ${searchData.totalHits} hits · ${searchData.durationMs}ms${timeoutSuffix}`
            )
          : text(
              `共索引 ${searchData.totalConversations} 个本地会话（按最近活跃排序） · ${searchData.durationMs}ms`,
              `${searchData.totalConversations} local conversations indexed · ${searchData.durationMs}ms`
            );
      } else {
        meta.textContent = '';
      }
    }

    body.replaceChildren();
    if (searchError) {
      body.appendChild(createEl('div', 'agy-hs-error', searchError));
      return;
    }
    if (searchLoading && !searchData) {
      body.appendChild(createEl('div', 'agy-hs-empty', text('正在扫描历史对话索引…', 'Scanning conversation history…')));
      return;
    }
    const items = searchData?.results || [];
    if (!items.length) {
      body.appendChild(
        createEl(
          'div',
          'agy-hs-empty',
          query.trim()
            ? text('未找到匹配的历史对话或 Artifact，可尝试缩短关键词或开启「含工具输出」。', 'No matching conversations or artifacts found.')
            : text('本地 Brain 目录暂未发现历史对话。', 'No local conversations found in brain directory.')
        )
      );
      return;
    }

    const activeId = getActiveConvId();
    for (const item of items) {
      const card = createEl('article', 'agy-hs-card');
      const head = createEl('div', 'agy-hs-card-head');
      const titleWrap = createEl('div', 'agy-hs-card-title-wrap');
      const titleEl = createEl('h4', 'agy-hs-card-title', item.title || item.convId);

      const sub = createEl('div', 'agy-hs-card-sub');
      if (item.convId === activeId) {
        sub.appendChild(createEl('span', 'agy-hs-badge safe', text('当前对话', 'Active')));
      }
      if (item.hitCount > 0) {
        sub.appendChild(createEl('span', 'agy-hs-badge accent', text(`${item.hitCount} 处命中`, `${item.hitCount} hits`)));
      }
      if (item.model) {
        sub.appendChild(createEl('span', 'agy-hs-badge', item.model));
      }
      sub.appendChild(createEl('span', '', `${formatRelativeTime(item.updatedAtMs || item.updatedAt)}`));
      sub.appendChild(createEl('span', '', text(`${item.messageCount} 条消息`, `${item.messageCount} msgs`)));
      if (item.artifactCount > 0) {
        sub.appendChild(createEl('span', '', `${item.artifactCount} Artifacts`));
      }
      if (item.totalBytes != null) {
        sub.appendChild(createEl('span', '', formatBytes(item.totalBytes)));
      }
      sub.appendChild(createEl('span', '', item.convId.slice(0, 8)));

      titleWrap.append(titleEl, sub);

      const actions = createEl('div', 'agy-hs-actions');
      const previewBtn = createEl('button', 'agy-hs-btn sm', text('👁 预览/恢复', '👁 Preview'));
      previewBtn.type = 'button';
      previewBtn.onclick = () => openPreview(item.convId);

      const openBtn = createEl('button', 'agy-hs-btn sm primary', text('↗ 打开', '↗ Open'));
      openBtn.type = 'button';
      openBtn.onclick = () => navigateToConversation(item.convId);

      actions.append(previewBtn, openBtn);
      head.append(titleWrap, actions);
      card.appendChild(head);

      if (Array.isArray(item.matches) && item.matches.length > 0) {
        const snWrap = createEl('div', 'agy-hs-snippets');
        for (const m of item.matches) {
          const line = createEl('div', 'agy-hs-snippet');
          line.appendChild(createEl('span', 'agy-hs-role', roleLabel(m.source, m.label)));
          const span = createEl('span', 'agy-hs-snippet-text');
          span.appendChild(document.createTextNode(m.before || ''));
          const mark = createEl('mark', 'agy-hs-mark', m.match || '');
          span.appendChild(mark);
          span.appendChild(document.createTextNode(m.after || ''));
          line.appendChild(span);
          snWrap.appendChild(line);
        }
        card.appendChild(snWrap);
      }

      body.appendChild(card);
    }
  }

  function renderStorageBody(body) {
    const kpiGrid = document.getElementById('agy-hs-kpi-grid');
    if (kpiGrid) {
      kpiGrid.replaceChildren();
      const mkKpi = (label, val, accent) => {
        const box = createEl('div', 'agy-hs-kpi');
        box.append(createEl('div', 'agy-hs-kpi-label', label), createEl('div', accent ? 'agy-hs-kpi-val accent' : 'agy-hs-kpi-val', val));
        return box;
      };
      kpiGrid.append(
        mkKpi(text('本地会话总数', 'Total Sessions'), storageData ? String(storageData.conversationCount) : '…', false),
        mkKpi(text('Brain 总占用空间', 'Total Brain Size'), storageData ? formatBytes(storageData.totalBytes) : '…', false),
        mkKpi(text('可安全释放缓存（非活跃）', 'Reclaimable Cache'), storageData ? formatBytes(storageData.totalCleanableBytes) : '…', true)
      );
    }

    body.replaceChildren();
    if (storageError) {
      body.appendChild(createEl('div', 'agy-hs-error', storageError));
    }
    if (storageLoading && !storageData) {
      body.appendChild(createEl('div', 'agy-hs-empty', text('正在统计 Brain 目录空间占用…', 'Scanning Brain directory storage…')));
      return;
    }
    const items = storageData?.items || [];
    if (!items.length) {
      body.appendChild(createEl('div', 'agy-hs-empty', text('Brain 目录为空。', 'Brain directory is empty.')));
      return;
    }

    for (const it of items) {
      const row = createEl('div', 'agy-hs-storage-row');
      const eligible = isItemEligibleForMode(it, cleanMode);
      const isSelected = eligible && selectedIds.has(it.convId);
      row.dataset.selected = String(isSelected);

      const disabled = !eligible;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isSelected;
      cb.disabled = disabled;
      cb.setAttribute('aria-label', it.title || it.convId);
      cb.onchange = () => {
        if (cb.checked) selectedIds.add(it.convId);
        else selectedIds.delete(it.convId);
        pendingConfirm = null;
        row.dataset.selected = String(cb.checked);
        renderFooter();
      };

      const main = createEl('div', 'agy-hs-storage-main');
      const top = createEl('div', 'agy-hs-card-head');
      const titleWrap = createEl('div', 'agy-hs-card-title-wrap');
      titleWrap.appendChild(createEl('div', 'agy-hs-card-title', it.title || it.convId));

      const sub = createEl('div', 'agy-hs-card-sub');
      if (it.isActive) {
        sub.appendChild(
          createEl(
            'span',
            'agy-hs-badge safe',
            it.activeReason === 'current' ? text('当前活跃 · 已保护', 'Active · Protected') : text('近期写入 · 已保护', 'Recent · Protected')
          )
        );
      }
      if (it.hasProtectedFiles) {
        sub.appendChild(createEl('span', 'agy-hs-badge safe', text('含 .pb/受保护文件', 'Protected files')));
      }
      sub.appendChild(createEl('span', 'agy-hs-badge', text(`总计 ${formatBytes(it.totalBytes)}`, `Total ${formatBytes(it.totalBytes)}`)));
      if (it.cleanableBytes > 0) {
        sub.appendChild(createEl('span', 'agy-hs-badge accent', text(`可清缓存 ${formatBytes(it.cleanableBytes)}`, `Cache ${formatBytes(it.cleanableBytes)}`)));
      }
      sub.appendChild(createEl('span', '', formatRelativeTime(it.updatedAtMs || it.updatedAt)));
      sub.appendChild(createEl('span', '', it.convId.slice(0, 8)));
      titleWrap.appendChild(sub);

      const actions = createEl('div', 'agy-hs-actions');
      const jumpBtn = createEl('button', 'agy-hs-btn sm', '↗');
      jumpBtn.type = 'button';
      jumpBtn.title = text('跳转到该对话', 'Open conversation');
      jumpBtn.onclick = () => navigateToConversation(it.convId);

      const oneCleanBtn = createEl(
        'button',
        'agy-hs-btn sm',
        cleanMode === 'conversation' ? text('移入回收站', 'Recycle') : text('清缓存', 'Clean Cache')
      );
      oneCleanBtn.type = 'button';
      const targetBytes = cleanMode === 'conversation' ? it.totalBytes : it.cleanableBytes;
      oneCleanBtn.disabled = disabled || targetBytes <= 0;
      oneCleanBtn.onclick = () => requestCleanConfirm([it.convId], cleanMode);

      actions.append(jumpBtn, oneCleanBtn);
      top.append(titleWrap, actions);

      const track = createEl('div', 'agy-hs-bar-track');
      const cleanPct = it.totalBytes > 0 ? Math.min(100, (it.cleanableBytes / it.totalBytes) * 100) : 0;
      const keepPct = Math.max(0, 100 - cleanPct);
      const cleanSeg = createEl('div', 'agy-hs-bar-clean');
      cleanSeg.style.width = `${cleanPct.toFixed(1)}%`;
      const keepSeg = createEl('div', 'agy-hs-bar-keep');
      keepSeg.style.width = `${keepPct.toFixed(1)}%`;
      track.append(cleanSeg, keepSeg);

      const bd = it.breakdown || {};
      const parts = [];
      if (bd.mediaBytes > 0) parts.push(`${text('媒体', 'Media')} ${formatBytes(bd.mediaBytes)}`);
      if (bd.tempMediaBytes > 0) parts.push(`${text('临时截图', 'TempMedia')} ${formatBytes(bd.tempMediaBytes)}`);
      if (bd.browserBytes > 0) parts.push(`${text('浏览器缓存', 'Browser')} ${formatBytes(bd.browserBytes)}`);
      if (bd.fullLogBytes > 0) parts.push(`${text('完整大日志', 'FullLog')} ${formatBytes(bd.fullLogBytes)}`);
      if (bd.stepsBytes > 0) parts.push(`${text('步骤输出', 'Steps')} ${formatBytes(bd.stepsBytes)}`);
      if (bd.transcriptBytes + bd.artifactBytes > 0) {
        parts.push(`${text('文字+Artifact', 'Text+Artifacts')} ${formatBytes(bd.transcriptBytes + bd.artifactBytes)}`);
      }
      const detail = createEl('div', 'agy-hs-meta', parts.join(' · ') || text('轻量会话目录', 'Lightweight session'));

      main.append(top, track, detail);
      row.append(cb, main);
      body.appendChild(row);
    }
  }

  function renderFooter() {
    const foot = document.getElementById('agy-hs-foot');
    if (!foot) return;
    foot.replaceChildren();

    if (activeTab === 'search') {
      foot.append(
        createEl('span', 'agy-hs-meta', text('快捷键 Alt+F 打开/关闭 · Esc 退出 · 100% 本机只读检索零上传', 'Alt+F toggle · Esc close · 100% local read-only search')),
        createEl('span', 'agy-hs-meta', text('支持恢复侧边栏消失的历史对话', 'Recover & export missing sidebar conversations'))
      );
      return;
    }

    if (pendingConfirm) {
      const box = createEl('div', 'agy-hs-confirm-bar');
      const txt = createEl('div', 'agy-hs-confirm-text');
      const strong = createEl(
        'strong',
        '',
        pendingConfirm.mode === 'conversation'
          ? text(
              `二次确认：将 ${pendingConfirm.convIds.length} 个非活跃完整会话目录移入 Windows 回收站（预计释放 ${formatBytes(pendingConfirm.estimatedBytes)}）？`,
              `Confirm: Move ${pendingConfirm.convIds.length} inactive sessions to Recycle Bin (~${formatBytes(pendingConfirm.estimatedBytes)})?`
            )
          : text(
              `二次确认：清理 ${pendingConfirm.convIds.length} 个会话的媒体/大日志缓存并移入 Windows 回收站（保留文字与 Artifact，预计释放 ${formatBytes(pendingConfirm.estimatedBytes)}）？`,
              `Confirm: Recycle cache/media for ${pendingConfirm.convIds.length} sessions (keeping text & Artifacts, ~${formatBytes(pendingConfirm.estimatedBytes)})?`
            )
      );
      const hint = createEl(
        'div',
        'agy-hs-meta',
        text(
          '安全承诺：所有清理项均进系统回收站可随时还原；当前活跃会话与 .pb/凭据文件已强制隔离保护。',
          'Safety: Items go to Recycle Bin (reversible). Active sessions and .pb/credential files are strictly protected.'
        )
      );
      txt.append(strong, hint);

      const btns = createEl('div', 'agy-hs-actions');
      const cancelBtn = createEl('button', 'agy-hs-btn', text('取消', 'Cancel'));
      cancelBtn.type = 'button';
      cancelBtn.disabled = cleaning;
      cancelBtn.onclick = () => {
        pendingConfirm = null;
        renderFooter();
      };
      const okBtn = createEl(
        'button',
        'agy-hs-btn danger',
        cleaning ? text('正在移入回收站…', 'Recycling…') : text('确认移入回收站', 'Confirm & Recycle')
      );
      okBtn.type = 'button';
      okBtn.disabled = cleaning;
      okBtn.onclick = () => executeConfirmedClean();

      btns.append(cancelBtn, okBtn);
      box.append(txt, btns);
      foot.appendChild(box);
      return;
    }

    let selectedBytes = 0;
    const eligibleIds = [];
    const itemMap = new Map((storageData?.items || []).map((it) => [it.convId, it]));
    for (const id of selectedIds) {
      const it = itemMap.get(id);
      if (!isItemEligibleForMode(it, cleanMode)) continue;
      eligibleIds.push(id);
      selectedBytes += cleanMode === 'conversation' ? it.totalBytes : it.cleanableBytes;
    }

    const left = createEl(
      'span',
      'agy-hs-meta',
      text(
        `已选 ${eligibleIds.length} 个会话 · 预计释放 ${formatBytes(selectedBytes)} · 默认移入 Windows 回收站`,
        `${eligibleIds.length} selected · ~${formatBytes(selectedBytes)} reclaimable · Moves to Recycle Bin`
      )
    );
    const cleanBtn = createEl(
      'button',
      'agy-hs-btn primary',
      text(`🧹 安全清理所选 (${formatBytes(selectedBytes)})`, `🧹 Clean Selected (${formatBytes(selectedBytes)})`)
    );
    cleanBtn.type = 'button';
    cleanBtn.disabled = eligibleIds.length === 0 || selectedBytes <= 0;
    cleanBtn.onclick = () => requestCleanConfirm(eligibleIds, cleanMode);

    foot.append(left, cleanBtn);
  }

  function renderContent() {
    const body = document.getElementById('agy-hs-body');
    if (!body) return;
    if (activeTab === 'search') renderSearchBody(body);
    else renderStorageBody(body);
    renderFooter();
  }

  function buildPreviewOverlay() {
    const overlay = createEl('div', 'agy-hs-preview-overlay');
    const head = createEl('div', 'agy-hs-head');
    const left = createEl('div', 'agy-hs-head-left');
    const backBtn = createEl('button', 'agy-hs-btn sm', text('← 返回列表', '← Back'));
    backBtn.type = 'button';
    backBtn.onclick = closePreview;

    const title = createEl('h3', 'agy-hs-title', previewData?.title || previewConvId);
    left.append(backBtn, title);

    const actions = createEl('div', 'agy-hs-actions');
    if (previewData) {
      const copyBtn = createEl('button', 'agy-hs-btn sm', text('📋 复制 Markdown', '📋 Copy Markdown'));
      copyBtn.type = 'button';
      copyBtn.onclick = () => copyToClipboard(previewData.markdown || '', text('已复制完整 Markdown', 'Copied Markdown'));

      const pinBtn = createEl('button', 'agy-hs-btn sm', text('📌 存入暂存匣', '📌 Save to Pinboard'));
      pinBtn.type = 'button';
      pinBtn.onclick = () => saveToPinboard(previewData.title || previewConvId, previewData.markdown || '');

      const openBtn = createEl('button', 'agy-hs-btn sm primary', text('↗ 打开对话', '↗ Open Chat'));
      openBtn.type = 'button';
      openBtn.onclick = () => navigateToConversation(previewData.convId);

      actions.append(copyBtn, pinBtn, openBtn);
    }
    head.append(left, actions);

    const body = createEl('div', 'agy-hs-preview-body');
    if (previewLoading) {
      body.appendChild(createEl('div', 'agy-hs-empty', text('正在读取本地转录与 Artifact…', 'Loading local transcript & artifacts…')));
    } else if (previewError) {
      body.appendChild(createEl('div', 'agy-hs-error', previewError));
    } else if (previewData) {
      const metaLine = createEl(
        'div',
        'agy-hs-meta',
        `ID: ${previewData.convId} · ${text('更新时间', 'Updated')}: ${formatRelativeTime(previewData.updatedAt)}${previewData.model ? ` · ${previewData.model}` : ''}`
      );
      body.appendChild(metaLine);

      if (Array.isArray(previewData.artifacts) && previewData.artifacts.length > 0) {
        const artBox = createEl('div', 'agy-hs-card');
        artBox.appendChild(createEl('strong', '', text(`📄 关联 Artifact (${previewData.artifacts.length})`, `📄 Artifacts (${previewData.artifacts.length})`)));
        for (const a of previewData.artifacts) {
          const item = createEl('div', 'agy-hs-meta', `${a.name} (${formatBytes(a.size)})`);
          artBox.appendChild(item);
        }
        body.appendChild(artBox);
      }

      for (const m of previewData.messages || []) {
        const card = createEl('div', 'agy-hs-msg');
        card.dataset.role = m.source;
        const mh = createEl('div', 'agy-hs-msg-head');
        mh.append(
          createEl('strong', '', roleLabel(m.source, m.label)),
          createEl('span', '', m.createdAt ? formatRelativeTime(m.createdAt) : '')
        );
        const pre = createEl('pre', 'agy-hs-msg-body', m.text || '');
        card.append(mh, pre);
        body.appendChild(card);
      }
    }

    overlay.append(head, body);
    return overlay;
  }

  function renderModal() {
    const backdrop = document.getElementById('agy-history-backdrop');
    if (!backdrop) return;
    let modal = document.getElementById('agy-history-modal');
    if (!modal) {
      modal = document.createElement('section');
      modal.id = 'agy-history-modal';
      modal.setAttribute('data-ag-localization-skip', 'true');
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', text('全局历史检索与 Brain 空间清理', 'Global History Search & Brain Cleaner'));
      backdrop.appendChild(modal);
    }

    const hadInputFocus = document.activeElement?.id === 'agy-hs-query';
    modal.replaceChildren();

    const head = createEl('div', 'agy-hs-head');
    const headLeft = createEl('div', 'agy-hs-head-left');
    const title = createEl('h2', 'agy-hs-title', text('📚 历史检索与空间清理', '📚 History & Brain Cleaner'));

    const tabs = createEl('div', 'agy-hs-tabs');
    const tabSearch = createEl('button', 'agy-hs-tab', text('🔍 全局历史检索', '🔍 History Search'));
    tabSearch.type = 'button';
    tabSearch.dataset.active = String(activeTab === 'search');
    tabSearch.onclick = () => {
      activeTab = 'search';
      pendingConfirm = null;
      renderModal();
      if (!searchData) fetchSearch();
    };

    const tabStorage = createEl('button', 'agy-hs-tab', text('🧹 Brain 空间清理', '🧹 Brain Cleaner'));
    tabStorage.type = 'button';
    tabStorage.dataset.active = String(activeTab === 'storage');
    tabStorage.onclick = () => {
      activeTab = 'storage';
      pendingConfirm = null;
      renderModal();
      fetchStorage(false);
    };
    tabs.append(tabSearch, tabStorage);
    headLeft.append(title, tabs);

    const closeBtn = createEl('button', 'agy-hs-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', text('关闭', 'Close'));
    closeBtn.onclick = close;
    head.append(headLeft, closeBtn);

    const toolbar = activeTab === 'search' ? buildSearchToolbar() : buildStorageToolbar();
    const body = createEl('div', 'agy-hs-body');
    body.id = 'agy-hs-body';
    const foot = createEl('div', 'agy-hs-foot');
    foot.id = 'agy-hs-foot';

    modal.append(head, toolbar, body, foot);
    renderContent();

    if (previewConvId) {
      modal.appendChild(buildPreviewOverlay());
    } else if (hadInputFocus && activeTab === 'search') {
      const inp = document.getElementById('agy-hs-query');
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }
  }

  function open(options = {}) {
    if (disposed) return;
    if (options.tab === 'storage' || options.tab === 'search') {
      activeTab = options.tab;
    }
    if (typeof options.query === 'string') {
      query = options.query;
      activeTab = 'search';
    }
    if (!isOpen) {
      returnFocus = document.activeElement;
      isOpen = true;
      const backdrop = document.createElement('div');
      backdrop.id = 'agy-history-backdrop';
      backdrop.setAttribute('data-ag-localization-skip', 'true');
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) close();
      });
      document.body.appendChild(backdrop);
    }
    renderModal();
    if (activeTab === 'search') {
      fetchSearch({ refresh: Boolean(options.refresh) });
      setTimeout(() => document.getElementById('agy-hs-query')?.focus(), 10);
    } else {
      fetchStorage(Boolean(options.refresh));
    }
  }

  function openCleaner() {
    open({ tab: 'storage' });
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    isComposing = false;
    pendingModalRefresh = false;
    pendingConfirm = null;
    previewConvId = '';
    previewData = null;
    clearTimeout(debounceTimer);
    searchAbort?.abort();
    storageAbort?.abort();
    previewAbort?.abort();
    document.getElementById('agy-history-backdrop')?.remove();
    returnFocus?.focus?.();
    returnFocus = null;
  }

  function hasHigherOverlayOpen() {
    return Boolean(
      document.querySelector(
        '#agy-command-palette-backdrop, #agy-mermaid-lightbox, .agy-ms-image-preview-overlay, #agy-token-speed-popover, #agy-account-menu'
      )
    );
  }

  function onKeyDown(e) {
    if (disposed) return;
    if (isComposing || e.isComposing || e.keyCode === 229) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (String(e.key || '').toLowerCase() === 'f' || e.code === 'KeyF')) {
      if (window.__agySuiteSettings?.historySearch === false) return;
      e.preventDefault();
      e.stopPropagation();
      if (isOpen) close();
      else open({ tab: 'search' });
      return;
    }
    if (!isOpen) return;
    if (e.key === 'Escape') {
      if (e.defaultPrevented || hasHigherOverlayOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (previewConvId) closePreview();
      else if (pendingConfirm) {
        pendingConfirm = null;
        renderFooter();
      } else {
        close();
      }
      return;
    }
    if (e.key === 'Tab') {
      const modal = document.getElementById('agy-history-modal');
      if (!modal) return;
      const focusables = [...modal.querySelectorAll('button,input,select,textarea')].filter(
        (el) => !el.disabled && el.offsetParent !== null
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function onSettingsUpdated() {
    if (!isOpen || disposed) return;
    if (isComposing) {
      pendingModalRefresh = true;
      return;
    }
    renderModal();
  }

  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('agy-suite-settings-updated', onSettingsUpdated);

  window.__agyHistorySearch = {
    open,
    openCleaner,
    close,
    search: (q, opts = {}) => {
      if (!isOpen) open({ tab: 'search', query: q });
      else {
        activeTab = 'search';
        return fetchSearch({ ...opts, query: q });
      }
    },
    refresh: () => (activeTab === 'storage' ? fetchStorage(true) : fetchSearch({ refresh: true })),
    getState: () => ({
      isOpen,
      activeTab,
      query,
      useRegex,
      caseSensitive,
      scope,
      selectedCount: selectedIds.size,
      cleanMode,
    }),
  };

  window.__agyHistorySearchCleanup = () => {
    disposed = true;
    isComposing = false;
    pendingModalRefresh = false;
    clearTimeout(debounceTimer);
    clearTimeout(toastTimer);
    searchAbort?.abort();
    storageAbort?.abort();
    previewAbort?.abort();
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('agy-suite-settings-updated', onSettingsUpdated);
    document.getElementById('agy-history-backdrop')?.remove();
    document.getElementById('agy-history-toast')?.remove();
    style.remove();
    delete window.__agyHistorySearch;
  };
})();
