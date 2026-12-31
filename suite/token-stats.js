/**
 * Antigravity 总体 Token 统计与用量分析中心（前端交互式仪表盘 + 侧边快捷入口）
 * --------------------------------------------------------------------------
 * - 遵循 Claude 暖白羊皮纸 / 暖炭黑双主题美学，完美适配中英文双语切换
 * - 全部挂载节点统一设置 data-ag-localization-skip="true"，避免被汉化引擎误改
 * - 纯原生高清 SVG 趋势柱状图 + 悬浮 Tooltip + 模型消耗排行 + 来源与实测占比分析
 * - 100% 本地回环接口 (127.0.0.1:19823/api/suite/token-stats) + 离线本地缓存容错
 * - 暴露 window.__agyTokenStats 与 window.__agyTokenStatsCleanup（卸载 0 残留）
 */
(() => {
  window.__agyTokenStatsCleanup?.();

  const API_BASE = 'http://127.0.0.1:19823/api/suite/token-stats';
  const LOCAL_CACHE_KEY = '__agy_token_stats_local_v1__';
  const SKIP_I18N_ATTR = 'data-ag-localization-skip';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAX_LOCAL_EVENTS = 500;
  const VALID_SOURCES = ['official', 'relay', 'proxy'];
  const VALID_RANGES = ['today', '7d', '30d', 'all'];

  let disposed = false;
  let activeRange = '30d';
  let activeSource = 'all';
  let backendOnline = false;
  let cachedSummary = null;
  let cachedFilterKey = '';
  let localDirty = false;
  let loading = false;
  let refreshSeq = 0;
  let lastSidebarLang = null;
  let confirmResetOpen = false;
  let statusNotice = '';
  let statusError = false;
  let returnFocus = null;
  let mountTimer = null;
  let noticeTimer = null;
  let toastTimer = null;
  let tooltipEl = null;

  let localEvents = loadLocalEvents();

  const isCn = () => window.__agySuiteSettings?.i18n !== false;
  const text = (cn, en) => (isCn() ? cn : en);

  // ---------- 样式注入（Claude 暖白 / 暖炭黑双主题） ----------
  document.querySelectorAll('#agy-token-stats-style').forEach(el => el.remove());
  const style = document.createElement('style');
  style.id = 'agy-token-stats-style';
  style.setAttribute(SKIP_I18N_ATTR, 'true');
  style.textContent = `
    #agy-tstats-sidebar-btn {
      display: flex; align-items: center; gap: 8px; width: 100%; height: 32px;
      padding: 4px 8px; border: 0; border-radius: 8px; background: transparent;
      color: inherit; text-align: left; cursor: pointer; font: inherit;
      transition: background 0.14s ease;
    }
    #agy-tstats-sidebar-btn:hover, #agy-tstats-sidebar-btn:focus-visible {
      background: var(--sidebar-muted, rgba(136, 136, 136, 0.14)); outline: none;
    }
    #agy-tstats-sidebar-btn svg { flex-shrink: 0; color: #D97757; }
    #agy-tstats-sidebar-btn .agy-tstats-sb-label {
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; flex: 1; min-width: 0;
    }
    #agy-tstats-sidebar-badge {
      font: 600 10.5px/1.2 system-ui, sans-serif; font-variant-numeric: tabular-nums;
      padding: 2px 6px; border-radius: 999px; flex-shrink: 0;
      background: rgba(217, 119, 87, 0.13); color: #C65D3B;
    }
    body.theme-dark #agy-tstats-sidebar-badge, html.dark #agy-tstats-sidebar-badge,
    html.theme-dark #agy-tstats-sidebar-badge, body.dark #agy-tstats-sidebar-badge {
      background: rgba(217, 119, 87, 0.22); color: #EE9B7D;
    }

    #agy-token-stats-backdrop {
      position: fixed !important; inset: 0 !important; z-index: 10020 !important;
      background: var(--scrim, rgba(15, 14, 13, 0.44)) !important;
      backdrop-filter: blur(4px);
      display: flex !important; align-items: center !important; justify-content: center !important;
      padding: 14px !important; box-sizing: border-box !important;
    }
    #agy-token-stats-modal {
      --ts-bg: var(--agy-bg-primary, var(--background, #FAF9F5));
      --ts-surface: var(--card, #FFFFFF);
      --ts-subtle: var(--sidebar, #F0EEE6);
      --ts-fg: var(--agy-text-primary, var(--foreground, #141413));
      --ts-muted: var(--muted-foreground, #6E6A61);
      --ts-border: var(--border, rgba(20, 20, 19, 0.11));
      --ts-accent: #D97757;
      --ts-accent-hover: #C46040;
      --ts-accent-soft: rgba(217, 119, 87, 0.12);
      --ts-input-bar: #7C8FA6;
      --ts-official: #D97757;
      --ts-relay: #2E7D47;
      --ts-proxy: #4A7BA7;
      --ts-cal-fg: #256D3D;
      --ts-cal-bg: rgba(46, 125, 71, 0.12);
      --ts-est-fg: #9D600B;
      --ts-est-bg: rgba(184, 115, 20, 0.13);
      --ts-mix-fg: #3B6B91;
      --ts-mix-bg: rgba(74, 123, 167, 0.13);
      --ts-danger: #C54238;
      --ts-grid: rgba(20, 20, 19, 0.08);
      --ts-col-hl: rgba(217, 119, 87, 0.08);

      position: relative !important;
      width: min(920px, 100%) !important;
      max-height: min(856px, calc(100vh - 28px)) !important;
      display: flex !important; flex-direction: column !important;
      border-radius: 20px !important;
      border: 1px solid var(--ts-border) !important;
      background: var(--ts-bg) !important;
      color: var(--ts-fg) !important;
      box-shadow: 0 28px 92px rgba(0, 0, 0, 0.24) !important;
      font: 13px/1.48 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", sans-serif !important;
      font-variant-numeric: tabular-nums;
      overflow: hidden !important;
      box-sizing: border-box !important;
      animation: agyTstatsPop 0.17s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    body.theme-dark #agy-token-stats-modal, html.dark #agy-token-stats-modal,
    html.theme-dark #agy-token-stats-modal, body.dark #agy-token-stats-modal,
    :root.dark #agy-token-stats-modal {
      --ts-bg: #201F1D;
      --ts-surface: #282724;
      --ts-subtle: #181716;
      --ts-fg: #ECE9E2;
      --ts-muted: #A39F96;
      --ts-border: rgba(236, 233, 226, 0.12);
      --ts-accent: #E28263;
      --ts-accent-hover: #EC9477;
      --ts-accent-soft: rgba(226, 130, 99, 0.17);
      --ts-input-bar: #6E88A8;
      --ts-official: #E28263;
      --ts-relay: #5BC07E;
      --ts-proxy: #73A8D9;
      --ts-cal-fg: #7AD498;
      --ts-cal-bg: rgba(91, 192, 126, 0.16);
      --ts-est-fg: #EEBA5A;
      --ts-est-bg: rgba(223, 160, 58, 0.16);
      --ts-mix-fg: #8FC0EB;
      --ts-mix-bg: rgba(115, 168, 217, 0.16);
      --ts-danger: #E86A60;
      --ts-grid: rgba(236, 233, 226, 0.085);
      --ts-col-hl: rgba(226, 130, 99, 0.11);
      box-shadow: 0 32px 104px rgba(0, 0, 0, 0.65) !important;
    }
    #agy-token-stats-modal * { box-sizing: border-box; }
    @keyframes agyTstatsPop {
      from { opacity: 0; transform: translateY(7px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .agy-tstats-head {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 13px 20px 10px;
      border-bottom: 1px solid var(--ts-border);
      flex-shrink: 0;
    }
    .agy-tstats-title-wrap { display: flex; align-items: center; gap: 11px; min-width: 0; }
    .agy-tstats-logo {
      width: 34px; height: 34px; border-radius: 10px; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      background: var(--ts-accent-soft); color: var(--ts-accent);
      border: 1px solid rgba(217, 119, 87, 0.24);
    }
    .agy-tstats-title { margin: 0; font-size: 16.5px; font-weight: 700; letter-spacing: -0.02em; }
    .agy-tstats-sub { margin: 1px 0 0; font-size: 11.5px; color: var(--ts-muted); }
    .agy-tstats-head-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .agy-tstats-icon-btn {
      width: 30px; height: 30px; border-radius: 9px; border: 1px solid var(--ts-border);
      background: transparent; color: var(--ts-fg); cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 16px; line-height: 1; transition: all 0.14s ease;
    }
    .agy-tstats-icon-btn:hover, .agy-tstats-icon-btn:focus-visible {
      border-color: var(--ts-accent); color: var(--ts-accent); background: var(--ts-accent-soft); outline: none;
    }

    .agy-tstats-filters {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 8px 20px; background: var(--ts-subtle);
      border-bottom: 1px solid var(--ts-border); flex-shrink: 0;
    }
    .agy-tstats-seg {
      display: inline-flex; align-items: center; gap: 3px; padding: 3px;
      border-radius: 10px; border: 1px solid var(--ts-border); background: var(--ts-bg);
    }
    .agy-tstats-seg-btn {
      border: 0; background: transparent; color: var(--ts-muted);
      padding: 5px 11px; border-radius: 7px; font: 500 12px/1.2 system-ui, sans-serif;
      cursor: pointer; transition: all 0.14s ease; white-space: nowrap;
      display: inline-flex; align-items: center; gap: 5px;
    }
    .agy-tstats-seg-btn:hover { color: var(--ts-fg); }
    .agy-tstats-seg-btn[aria-pressed="true"] {
      background: var(--ts-accent); color: #FFFFFF; font-weight: 600;
      box-shadow: 0 2px 8px rgba(217, 119, 87, 0.28);
    }
    .agy-tstats-src-pills { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .agy-tstats-src-pill {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 5px 10px; border-radius: 999px;
      border: 1px solid var(--ts-border); background: var(--ts-bg); color: var(--ts-muted);
      font: 500 11.5px/1.2 system-ui, sans-serif; cursor: pointer; transition: all 0.14s ease;
    }
    .agy-tstats-src-pill:hover { border-color: var(--ts-accent); color: var(--ts-fg); }
    .agy-tstats-src-pill[aria-pressed="true"] {
      border-color: var(--ts-accent); background: var(--ts-accent-soft); color: var(--ts-fg); font-weight: 600;
    }
    .agy-tstats-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
    .agy-tstats-dot[data-src="official"] { background: var(--ts-official); }
    .agy-tstats-dot[data-src="relay"] { background: var(--ts-relay); }
    .agy-tstats-dot[data-src="proxy"] { background: var(--ts-proxy); }

    .agy-tstats-body {
      flex: 1 1 auto; min-height: 0; overflow-y: auto;
      padding: 11px 20px 13px; display: flex; flex-direction: column; gap: 10px;
    }

    .agy-tstats-kpi-grid {
      display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 9px;
    }
    .agy-tstats-kpi {
      position: relative; padding: 10px 12px; border-radius: 13px;
      border: 1px solid var(--ts-border); background: var(--ts-surface);
      display: flex; flex-direction: column; gap: 4px; min-width: 0;
      transition: border-color 0.15s ease, transform 0.15s ease;
    }
    .agy-tstats-kpi:hover { border-color: rgba(217, 119, 87, 0.36); }
    .agy-tstats-kpi.primary {
      border-color: rgba(217, 119, 87, 0.35);
      background: linear-gradient(180deg, rgba(217, 119, 87, 0.065) 0%, var(--ts-surface) 62%);
    }
    .agy-tstats-kpi-label {
      font-size: 11px; font-weight: 600; color: var(--ts-muted); letter-spacing: 0.02em;
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
    }
    .agy-tstats-kpi-val {
      font-size: 20px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15;
      color: var(--ts-fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .agy-tstats-kpi.primary .agy-tstats-kpi-val { color: var(--ts-accent); }
    .agy-tstats-kpi-sub {
      font-size: 11px; color: var(--ts-muted); display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
      line-height: 1.3;
    }
    .agy-tstats-split-bar {
      width: 100%; height: 5px; border-radius: 999px; overflow: hidden;
      background: var(--ts-grid); display: flex;
    }
    .agy-tstats-split-out { background: var(--ts-accent); height: 100%; transition: width 0.25s ease; }
    .agy-tstats-split-in { background: var(--ts-input-bar); height: 100%; transition: width 0.25s ease; }

    .agy-tstats-card {
      padding: 12px 14px; border-radius: 14px;
      border: 1px solid var(--ts-border); background: var(--ts-surface);
      display: flex; flex-direction: column; gap: 8px; min-width: 0;
    }
    .agy-tstats-card-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .agy-tstats-card-title { margin: 0; font-size: 13px; font-weight: 700; letter-spacing: -0.01em; }
    .agy-tstats-card-meta { font-size: 11px; color: var(--ts-muted); display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .agy-tstats-legend-item { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--ts-muted); }
    .agy-tstats-legend-swatch { width: 9px; height: 9px; border-radius: 3px; display: inline-block; }

    .agy-tstats-svg-wrap { position: relative; width: 100%; min-height: 152px; }
    .agy-tstats-svg { width: 100%; height: auto; display: block; overflow: visible; }
    .agy-tstats-hit { cursor: pointer; outline: none; }
    .agy-tstats-hit:focus-visible + .agy-tstats-col-hl { opacity: 1; }

    .agy-tstats-tooltip {
      position: absolute; z-index: 20; pointer-events: none;
      min-width: 196px; max-width: 248px; padding: 9px 11px; border-radius: 11px;
      background: var(--ts-bg); color: var(--ts-fg);
      border: 1px solid rgba(217, 119, 87, 0.4);
      box-shadow: 0 12px 34px rgba(0, 0, 0, 0.22);
      font-size: 11.5px; line-height: 1.45;
      transition: opacity 0.1s ease;
    }
    .agy-tstats-tt-date { font-weight: 700; font-size: 12px; margin-bottom: 5px; color: var(--ts-accent); }
    .agy-tstats-tt-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .agy-tstats-tt-k { color: var(--ts-muted); }
    .agy-tstats-tt-v { font-weight: 600; }
    .agy-tstats-tt-div { height: 1px; background: var(--ts-border); margin: 5px 0; }

    .agy-tstats-lower-grid {
      display: grid; grid-template-columns: 1.35fr 1fr; gap: 12px; min-width: 0;
    }

    .agy-tstats-model-list {
      display: flex; flex-direction: column; gap: 8px;
      max-height: 248px; overflow-y: auto; padding-right: 3px;
    }
    .agy-tstats-model-row { display: flex; flex-direction: column; gap: 3px; }
    .agy-tstats-model-top {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0;
    }
    .agy-tstats-model-name-wrap {
      display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1;
    }
    .agy-tstats-rank {
      width: 18px; height: 18px; border-radius: 6px; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 10.5px; font-weight: 700; background: var(--ts-subtle); color: var(--ts-muted);
    }
    .agy-tstats-rank.top { background: var(--ts-accent-soft); color: var(--ts-accent); }
    .agy-tstats-model-name {
      font-size: 12.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .agy-tstats-model-right {
      display: inline-flex; align-items: baseline; gap: 6px; flex-shrink: 0;
      font-size: 12px; font-weight: 700;
    }
    .agy-tstats-model-pct { font-size: 11px; font-weight: 500; color: var(--ts-muted); }
    .agy-tstats-bar-track {
      width: 100%; height: 6px; border-radius: 999px; background: var(--ts-grid); overflow: hidden; display: flex;
    }
    .agy-tstats-bar-fill-out { height: 100%; background: var(--ts-accent); }
    .agy-tstats-bar-fill-in { height: 100%; background: var(--ts-input-bar); }
    .agy-tstats-model-sub {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      font-size: 10.5px; color: var(--ts-muted); flex-wrap: wrap;
    }

    .agy-tstats-pill-tag {
      display: inline-flex; align-items: center; gap: 3px;
      padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 600; flex-shrink: 0;
    }
    .agy-tstats-pill-tag[data-mode="calibrated"] { background: var(--ts-cal-bg); color: var(--ts-cal-fg); }
    .agy-tstats-pill-tag[data-mode="estimated"] { background: var(--ts-est-bg); color: var(--ts-est-fg); }
    .agy-tstats-pill-tag[data-mode="mixed"] { background: var(--ts-mix-bg); color: var(--ts-mix-fg); }

    .agy-tstats-src-stack {
      width: 100%; height: 9px; border-radius: 999px; overflow: hidden;
      background: var(--ts-grid); display: flex; gap: 1px;
    }
    .agy-tstats-src-seg { height: 100%; transition: width 0.25s ease; }
    .agy-tstats-src-list { display: flex; flex-direction: column; gap: 5px; }
    .agy-tstats-src-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 6px 9px; border-radius: 9px; border: 1px solid var(--ts-border);
      background: var(--ts-bg); cursor: pointer; transition: border-color 0.14s, background 0.14s;
      text-align: left; width: 100%; color: inherit; font: inherit;
    }
    .agy-tstats-src-row:hover { border-color: var(--ts-accent); }
    .agy-tstats-src-row[data-active="true"] {
      border-color: var(--ts-accent); background: var(--ts-accent-soft);
    }
    .agy-tstats-src-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .agy-tstats-src-name { font-size: 12px; font-weight: 600; }
    .agy-tstats-src-hint { font-size: 10.5px; color: var(--ts-muted); display: block; }
    .agy-tstats-src-right { text-align: right; flex-shrink: 0; }
    .agy-tstats-src-tok { font-size: 12.5px; font-weight: 700; display: block; }
    .agy-tstats-src-meta { font-size: 10.5px; color: var(--ts-muted); }

    .agy-tstats-honesty {
      margin-top: 1px; padding: 7px 10px; border-radius: 9px;
      background: var(--ts-subtle); border: 1px dashed var(--ts-border);
      display: flex; flex-direction: column; gap: 4px; font-size: 11px;
    }
    .agy-tstats-honesty-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .agy-tstats-honesty-note { color: var(--ts-muted); font-size: 10px; line-height: 1.4; }

    .agy-tstats-empty {
      padding: 24px 14px; text-align: center; color: var(--ts-muted);
      font-size: 12px; line-height: 1.6;
    }

    .agy-tstats-foot {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 10px 20px; border-top: 1px solid var(--ts-border);
      background: var(--ts-subtle); flex-shrink: 0;
    }
    .agy-tstats-status { font-size: 11.5px; color: var(--ts-muted); min-width: 0; }
    .agy-tstats-status[data-error="true"] { color: var(--ts-danger); font-weight: 600; }
    .agy-tstats-actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
    .agy-tstats-btn {
      padding: 6px 11px; border-radius: 8px; border: 1px solid var(--ts-border);
      background: var(--ts-surface); color: var(--ts-fg);
      font: 500 11.5px/1.2 system-ui, sans-serif; cursor: pointer;
      transition: all 0.14s ease; white-space: nowrap;
    }
    .agy-tstats-btn:hover, .agy-tstats-btn:focus-visible {
      border-color: var(--ts-accent); color: var(--ts-accent); outline: none;
    }
    .agy-tstats-btn.danger { color: var(--ts-danger); border-color: rgba(197, 66, 56, 0.35); }
    .agy-tstats-btn.danger:hover { background: rgba(197, 66, 56, 0.1); border-color: var(--ts-danger); color: var(--ts-danger); }
    .agy-tstats-btn.danger-solid { background: var(--ts-danger); border-color: var(--ts-danger); color: #FFFFFF; font-weight: 600; }
    .agy-tstats-btn.danger-solid:hover { opacity: 0.9; color: #FFFFFF; }
    .agy-tstats-confirm-bar { display: inline-flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 11.5px; font-weight: 600; color: var(--ts-danger); }

    #agy-token-stats-toast {
      position: fixed; right: 20px; bottom: 26px; z-index: 10060;
      padding: 9px 14px; border-radius: 999px;
      background: #232220; color: #ECE9E2; border: 1px solid rgba(217, 119, 87, 0.45);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28); font: 500 12px system-ui, sans-serif;
    }

    @media (max-width: 980px) {
      .agy-tstats-kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (max-width: 760px) {
      .agy-tstats-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .agy-tstats-lower-grid { grid-template-columns: 1fr; }
    }
    @media (max-width: 520px) {
      #agy-token-stats-modal { border-radius: 14px !important; }
      .agy-tstats-head, .agy-tstats-filters, .agy-tstats-body, .agy-tstats-foot { padding-left: 14px; padding-right: 14px; }
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  // ---------- 工具与格式化函数 ----------
  function round1(v) {
    return Math.round(Number(v) * 10) / 10;
  }

  function formatCompact(n) {
    const num = Number(n) || 0;
    if (num >= 1e9) return `${(num / 1e9).toFixed(2).replace(/\.?0+$/, '')}B`;
    if (num >= 1e6) return `${(num / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
    if (num >= 1e4) return `${(num / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
    if (num >= 1e3) return `${(num / 1e3).toFixed(2).replace(/\.?0+$/, '')}K`;
    return String(Math.round(num));
  }

  function formatExact(n) {
    return (Number(n) || 0).toLocaleString(isCn() ? 'zh-CN' : 'en-US');
  }

  function formatCacheHitRate(rate) {
    if (!Number.isFinite(Number(rate))) return '--';
    const percent = Math.max(0, Math.min(100, Number(rate) * 100));
    if (percent >= 100) return '100%';
    return `${(Math.floor(percent * 10) / 10).toFixed(1)}%`;
  }

  function toLocalDateKey(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function buildRecentDateKeys(days, nowTs = Date.now()) {
    const base = new Date(nowTs);
    base.setHours(12, 0, 0, 0);
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      out.push(toLocalDateKey(d.getTime()));
    }
    return out;
  }

  function normalizeSource(raw) {
    const val = String(raw || '').trim().toLowerCase();
    if (val === 'relay' || val === 'custom' || val === 'api' || val === 'model-switcher') return 'relay';
    if (val === 'proxy' || val === 'reverse-proxy' || val === 'reverseproxy' || val === 'gateway') return 'proxy';
    return 'official';
  }

  function sourceDisplayName(src) {
    if (src === 'official') return text('官方对话', 'Official');
    if (src === 'relay') return text('API 中转', 'Relay API');
    if (src === 'proxy') return text('本地反代', 'Local Proxy');
    return text('全部来源', 'All Sources');
  }

  function sourceHintText(src, stats) {
    if (src === 'official') {
      if (stats?.meta?.telemetry?.active) {
        return text('SQLite / Protobuf 实测', 'SQLite / Protobuf Usage');
      }
      return text('本地 DOM 估算', 'Local DOM Est.');
    }
    if (src === 'relay') return text('中转 API Usage', 'Relay Usage');
    if (src === 'proxy') return text('反代网关转发', 'Gateway Proxy');
    return '';
  }

  function calibrationBadgeLabel(mode, calRatio) {
    if (mode === 'calibrated') return text('实测', 'Verified');
    if (mode === 'estimated') return text('估算', 'Estimated');
    return text(`混合 ${calRatio}% 实测`, `Mixed ${calRatio}%`);
  }

  function niceCeiling(rawMax) {
    if (!Number.isFinite(rawMax) || rawMax <= 0) return 100;
    const exp = Math.floor(Math.log10(rawMax));
    const mag = Math.pow(10, exp);
    const norm = rawMax / mag;
    let step = 10;
    if (norm <= 1) step = 1;
    else if (norm <= 2) step = 2;
    else if (norm <= 4) step = 4;
    else if (norm <= 5) step = 5;
    else if (norm <= 8) step = 8;
    return Math.ceil(step * mag);
  }

  // ---------- 本地离线镜像存储与轻量聚合（确保无后台进程或断连时同样流畅可用） ----------
  function loadLocalEvents() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_CACHE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLocalEvents() {
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(localEvents.slice(-MAX_LOCAL_EVENTS)));
    } catch {}
  }

  function toOptPosRate(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 && n <= 10000 ? round1(n) : null;
  }

  function toOptInt(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  }

  function normalizeClientSpeed(raw, outputTokens, tokPerSec, ttftMs, activeMs, wallMs) {
    const explicitMode = String(raw.speedMode || '').trim().toLowerCase();
    const speedMode = ['measured', 'estimated', 'reported'].includes(explicitMode)
      ? explicitMode
      : activeMs !== null && activeMs > 0
        ? 'measured'
        : wallMs !== null && wallMs > 0
          ? 'estimated'
          : tokPerSec !== null
            ? 'reported'
            : null;
    let generationMs = toOptInt(raw.speedGenerationMs);
    if (generationMs === null) {
      if (activeMs !== null && activeMs > 0) generationMs = activeMs;
      else if (wallMs !== null && wallMs > 0) generationMs = ttftMs !== null && wallMs > ttftMs ? wallMs - ttftMs : wallMs;
      else if (tokPerSec !== null && outputTokens > 0) generationMs = Math.round((outputTokens / tokPerSec) * 1000);
    }
    if (generationMs !== null && generationMs < 100) generationMs = null;
    const rate = tokPerSec !== null && generationMs !== null && generationMs > 0
      ? outputTokens / (generationMs / 1000)
      : null;
    const minOutput = speedMode === 'estimated' ? 200 : 100;
    const eligible = outputTokens >= minOutput && generationMs !== null &&
      generationMs >= 100 && Number.isFinite(rate) && rate > 0 && rate <= 10000;
    return {
      speedMode,
      speedGenerationMs: eligible ? generationMs : null,
      speedOutputTokens: eligible ? outputTokens : 0,
      speedEligible: eligible
    };
  }

  function normalizeClientTurn(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const source = normalizeSource(raw.source);
    const u = (raw.usage && typeof raw.usage === 'object' ? raw.usage : null)
      || (raw.usageMetadata && typeof raw.usageMetadata === 'object' ? raw.usageMetadata : null)
      || raw;
    const isGemini = u.promptTokenCount !== undefined || u.candidatesTokenCount !== undefined || u.thoughtsTokenCount !== undefined;
    const isResponsesStyle = u.input_tokens_details !== undefined || u.output_tokens_details !== undefined || u.prompt_tokens_details !== undefined;
    const isAnthSnake = u.input_tokens !== undefined && u.inputTokens === undefined && u.prompt_tokens === undefined && !isGemini && !isResponsesStyle;

    const cacheReadSource = u.cacheReadTokens ?? u.cache_read_tokens ?? u.cache_read_input_tokens ?? u.cachedContentTokenCount ?? u.prompt_tokens_details?.cached_tokens ?? u.input_tokens_details?.cached_tokens ?? raw.cacheReadTokens;
    const cacheReadTokens = toOptInt(cacheReadSource) || 0;
    const cacheWriteSource = u.cacheWriteTokens ?? u.cacheCreationTokens ?? u.cache_creation_input_tokens ?? raw.cacheWriteTokens;
    const cacheWriteTokens = toOptInt(cacheWriteSource) || 0;
    const cacheDataAvailable = raw.cacheDataAvailable === true ||
      u.cacheReadTokens !== undefined || u.cache_read_tokens !== undefined || u.cache_read_input_tokens !== undefined ||
      u.cachedContentTokenCount !== undefined || u.prompt_tokens_details?.cached_tokens !== undefined ||
      u.input_tokens_details?.cached_tokens !== undefined || u.cacheWriteTokens !== undefined || u.cacheCreationTokens !== undefined ||
      u.cache_creation_input_tokens !== undefined || cacheReadTokens > 0 || cacheWriteTokens > 0;
    const thinkingTokens = toOptInt(u.thinkingTokens ?? u.thoughtsTokenCount ?? u.reasoning_tokens ?? u.completion_tokens_details?.reasoning_tokens ?? u.output_tokens_details?.reasoning_tokens ?? raw.thinkingTokens) || 0;

    const explicitFresh = toOptInt(u.freshInputTokens ?? u.fresh_input_tokens ?? raw.freshInputTokens);
    const inputSemantics = String(u.inputTokenSemantics ?? u.input_token_semantics ?? raw.inputTokenSemantics ?? '').trim().toLowerCase();
    let inputTokens = toOptInt(u.inputTokens ?? u.prompt_tokens ?? u.promptTokenCount ?? u.input_tokens ?? raw.inputTokens);
    const rawInputBeforeAnthropicCache = inputTokens;
    // 仅累加 Anthropic 专属未计入字段，避免误加 OpenAI Responses API 的 input_tokens_details.cached_tokens
    if (isAnthSnake && inputTokens !== null) {
      inputTokens += (toOptInt(u.cache_read_input_tokens) || 0) + (toOptInt(u.cache_creation_input_tokens) || 0);
    }
    let freshInputTokens;
    if (explicitFresh !== null) {
      freshInputTokens = explicitFresh;
      inputTokens = Math.max(inputTokens || 0, explicitFresh + cacheReadTokens + cacheWriteTokens);
    } else if (inputSemantics === 'fresh') {
      freshInputTokens = inputTokens || 0;
      inputTokens = freshInputTokens + cacheReadTokens + cacheWriteTokens;
    } else if (isAnthSnake && rawInputBeforeAnthropicCache !== null) {
      freshInputTokens = rawInputBeforeAnthropicCache;
    } else {
      freshInputTokens = Math.max(0, (inputTokens || 0) - cacheReadTokens - cacheWriteTokens);
    }
    inputTokens = inputTokens ?? 0;

    let outputTokens = toOptInt(u.outputTokens ?? u.completion_tokens ?? u.output_tokens ?? raw.outputTokens);
    if (outputTokens === null && isGemini) {
      const cand = toOptInt(u.candidatesTokenCount) || 0;
      outputTokens = cand + thinkingTokens;
    }
    if (outputTokens === null && raw.tokens !== undefined) {
      outputTokens = toOptInt(raw.tokens);
    }
    outputTokens = outputTokens ?? thinkingTokens;

    const explicitTotal = toOptInt(u.totalTokens ?? u.total_tokens ?? u.totalTokenCount ?? raw.totalTokens);
    const totalTokens = explicitTotal !== null ? Math.max(explicitTotal, inputTokens + outputTokens) : (inputTokens + outputTokens);
    const cacheableInputTokens = cacheDataAvailable ? freshInputTokens + cacheReadTokens + cacheWriteTokens : null;
    const cacheHitRate = cacheableInputTokens > 0 ? cacheReadTokens / cacheableInputTokens : null;
    const realTotalTokens = Math.max(totalTokens, freshInputTokens + cacheReadTokens + cacheWriteTokens + outputTokens);
    if (totalTokens <= 0) return null;

    let calibrated;
    if (typeof raw.calibrated === 'boolean') calibrated = raw.calibrated;
    else if (typeof u.reportedRounds === 'number') calibrated = u.reportedRounds > 0;
    else if (source === 'official') calibrated = false;
    else calibrated = Boolean((raw.usage || raw.usageMetadata || isGemini || isAnthSnake || u.prompt_tokens !== undefined) && totalTokens > 0);

    const nowMs = Date.now();
    const rawTs = Number(raw.ts ?? raw.at ?? raw.timestamp);
    const ts = Number.isFinite(rawTs) && rawTs > 946684800000 && rawTs < nowMs + 86400000 * 365
      ? Math.round(rawTs)
      : nowMs;
    const rawId = typeof raw.turnId === 'string' ? raw.turnId : (typeof raw.id === 'string' ? raw.id : '');
    const turnId = rawId.trim() || ('trn_' + ts.toString(36) + '_' + Math.random().toString(36).slice(2, 8));
    const tokPerSec = toOptPosRate(raw.tokPerSec);
    const peakTokPerSec = toOptPosRate(raw.peakTokPerSec) ?? tokPerSec;

    return {
      turnId,
      ts,
      date: toLocalDateKey(ts),
      source,
      calibrated,
      modelId: String(raw.modelId || raw.model?.modelId || '').trim().slice(0, 120),
      modelName: String(raw.modelName || raw.model?.name || raw.modelId || 'Unknown Model').trim().slice(0, 120) || 'Unknown Model',
      conversationId: String(raw.conversationId || raw.convId || '').trim().slice(0, 96),
      protocol: String(raw.protocol || '').trim().toLowerCase().slice(0, 32),
      inputTokens,
      freshInputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      cacheDataAvailable,
      cacheableInputTokens,
      cacheHitRate,
      thinkingTokens,
      totalTokens,
      realTotalTokens,
      tokPerSec,
      peakTokPerSec: tokPerSec !== null && peakTokPerSec !== null ? Math.max(tokPerSec, peakTokPerSec) : peakTokPerSec,
      ttftMs: toOptInt(raw.ttftMs),
      activeMs: toOptInt(raw.activeMs),
      wallMs: toOptInt(raw.wallMs ?? raw.latencyMs),
      ...normalizeClientSpeed(raw, outputTokens, tokPerSec, toOptInt(raw.ttftMs), toOptInt(raw.activeMs), toOptInt(raw.wallMs ?? raw.latencyMs))
    };
  }

  function upsertLocalEvent(rec) {
    const idx = localEvents.findIndex(e => e.turnId === rec.turnId);
    if (idx >= 0) {
      const existing = localEvents[idx];
      if (!existing.calibrated && rec.calibrated) {
        localEvents[idx] = {
          ...rec,
          tokPerSec: rec.tokPerSec ?? existing.tokPerSec,
          peakTokPerSec: rec.peakTokPerSec ?? existing.peakTokPerSec,
          ttftMs: rec.ttftMs ?? existing.ttftMs,
          activeMs: rec.activeMs ?? existing.activeMs,
          wallMs: rec.wallMs ?? existing.wallMs
        };
      } else {
        const merged = { ...existing };
        for (const f of ['tokPerSec', 'peakTokPerSec', 'ttftMs', 'activeMs', 'wallMs']) {
          if (merged[f] === null && rec[f] !== null) merged[f] = rec[f];
        }
        localEvents[idx] = merged;
      }
    } else {
      localEvents.push(rec);
      if (localEvents.length > MAX_LOCAL_EVENTS) localEvents = localEvents.slice(-MAX_LOCAL_EVENTS);
    }
    localDirty = true;
    saveLocalEvents();
  }

  function makeBucket() {
    return {
      inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, thinkingTokens: 0, totalTokens: 0,
      freshInputTokens: 0, cacheWriteTokens: 0, realTotalTokens: 0, cacheableInputTokens: 0, cacheKnownTurns: 0,
      turns: 0, calibratedTurns: 0, estimatedTurns: 0, calibratedTokens: 0, estimatedTokens: 0,
      speedSum: 0, speedCount: 0, speedOutputTokens: 0, speedGenerationMs: 0, speedEligibleCount: 0,
      estimatedSpeedOutputTokens: 0, estimatedSpeedGenerationMs: 0, estimatedSpeedEligibleCount: 0,
      peakTokPerSec: null, ttftSum: 0, ttftCount: 0
    };
  }

  function pushBucket(b, r) {
    b.inputTokens += r.inputTokens;
    b.freshInputTokens += r.freshInputTokens ?? Math.max(0, r.inputTokens - (r.cacheReadTokens || 0) - (r.cacheWriteTokens || 0));
    b.outputTokens += r.outputTokens;
    b.cacheReadTokens += r.cacheReadTokens;
    b.cacheWriteTokens += r.cacheWriteTokens || 0;
    b.thinkingTokens += r.thinkingTokens;
    b.totalTokens += r.totalTokens;
    b.realTotalTokens += r.realTotalTokens ?? r.totalTokens;
    if (r.cacheDataAvailable) {
      b.cacheKnownTurns += 1;
      b.cacheableInputTokens += r.cacheableInputTokens ?? 0;
    }
    b.turns += 1;
    if (r.calibrated) { b.calibratedTurns += 1; b.calibratedTokens += r.totalTokens; }
    else { b.estimatedTurns += 1; b.estimatedTokens += r.totalTokens; }
    if (Number.isFinite(r.tokPerSec) && r.tokPerSec > 0) { b.speedSum += r.tokPerSec; b.speedCount += 1; }
    if (r.speedEligible && r.speedOutputTokens > 0 && r.speedGenerationMs > 0) {
      if (r.speedMode === 'estimated') {
        b.estimatedSpeedOutputTokens += r.speedOutputTokens;
        b.estimatedSpeedGenerationMs += r.speedGenerationMs;
        b.estimatedSpeedEligibleCount += 1;
      } else {
        b.speedOutputTokens += r.speedOutputTokens;
        b.speedGenerationMs += r.speedGenerationMs;
        b.speedEligibleCount += 1;
      }
    }
    const pk = Number.isFinite(r.peakTokPerSec) && r.peakTokPerSec > 0 ? r.peakTokPerSec : r.tokPerSec;
    if (Number.isFinite(pk) && pk > 0 && (b.peakTokPerSec === null || pk > b.peakTokPerSec)) b.peakTokPerSec = pk;
    if (Number.isFinite(r.ttftMs) && r.ttftMs >= 0) { b.ttftSum += r.ttftMs; b.ttftCount += 1; }
  }

  function finishBucket(b) {
    return {
      inputTokens: b.inputTokens,
      freshInputTokens: b.freshInputTokens,
      outputTokens: b.outputTokens,
      cacheReadTokens: b.cacheReadTokens,
      cacheWriteTokens: b.cacheWriteTokens,
      thinkingTokens: b.thinkingTokens,
      totalTokens: b.totalTokens,
      realTotalTokens: b.realTotalTokens || b.totalTokens,
      cacheableInputTokens: b.cacheableInputTokens,
      cacheKnownTurns: b.cacheKnownTurns,
      cacheHitRate: b.cacheableInputTokens > 0 ? b.cacheReadTokens / b.cacheableInputTokens : null,
      turns: b.turns,
      calibratedTurns: b.calibratedTurns,
      estimatedTurns: b.estimatedTurns,
      calibratedTokens: b.calibratedTokens,
      estimatedTokens: b.estimatedTokens,
      calibratedRatio: b.turns > 0 ? round1((b.calibratedTurns / b.turns) * 100) : 0,
      avgTokPerSec: b.speedGenerationMs > 0 ? round1(b.speedOutputTokens / (b.speedGenerationMs / 1000)) : null,
      peakTokPerSec: b.peakTokPerSec !== null ? round1(b.peakTokPerSec) : null,
      avgTtftMs: b.ttftCount > 0 ? Math.round(b.ttftSum / b.ttftCount) : null,
      speedSamples: b.speedEligibleCount,
      speedOutputTokens: b.speedOutputTokens,
      speedGenerationMs: b.speedGenerationMs,
      estimatedAvgTokPerSec: b.estimatedSpeedGenerationMs > 0
        ? round1(b.estimatedSpeedOutputTokens / (b.estimatedSpeedGenerationMs / 1000))
        : null,
      estimatedSpeedSamples: b.estimatedSpeedEligibleCount
    };
  }

  function computeLocalSummary({ range = activeRange, source = activeSource } = {}) {
    const r = VALID_RANGES.includes(range) ? range : '30d';
    const srcFilter = source === 'all' ? 'all' : normalizeSource(source);
    const nowTs = Date.now();
    const todayKey = toLocalDateKey(nowTs);
    const keys7 = buildRecentDateKeys(7, nowTs);
    const keys30 = buildRecentDateKeys(30, nowTs);
    const rangeSet = r === 'today' ? new Set([todayKey]) : r === '7d' ? new Set(keys7) : r === '30d' ? new Set(keys30) : null;

    const totalBucket = makeBucket();
    const srcBuckets = { official: makeBucket(), relay: makeBucket(), proxy: makeBucket() };
    const winBuckets = { today: makeBucket(), '7d': makeBucket(), '30d': makeBucket(), all: makeBucket() };
    const set7 = new Set(keys7);
    const set30 = new Set(keys30);
    const modelMap = new Map();
    const dayMap30 = new Map(keys30.map(dk => [dk, makeBucket()]));
    const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, label: `${String(hour).padStart(2, '0')}:00`, bucket: makeBucket() }));

    for (const ev of localEvents) {
      const dk = ev.date || toLocalDateKey(ev.ts);
      const inRange = !rangeSet || rangeSet.has(dk);
      if (inRange) pushBucket(srcBuckets[ev.source] || srcBuckets.official, ev);
      if (srcFilter !== 'all' && ev.source !== srcFilter) continue;

      pushBucket(winBuckets.all, ev);
      if (set30.has(dk)) pushBucket(winBuckets['30d'], ev);
      if (set7.has(dk)) pushBucket(winBuckets['7d'], ev);
      if (dk === todayKey) {
        pushBucket(winBuckets.today, ev);
        const hr = new Date(ev.ts).getHours();
        if (hourly[hr]) pushBucket(hourly[hr].bucket, ev);
      }
      if (dayMap30.has(dk)) pushBucket(dayMap30.get(dk), ev);
      if (!inRange) continue;

      pushBucket(totalBucket, ev);
      const mk = (ev.modelId || ev.modelName || 'unknown').toLowerCase();
      let me = modelMap.get(mk);
      if (!me) {
        me = { bucket: makeBucket(), modelKey: mk, modelName: ev.modelName, modelId: ev.modelId, sources: new Set(), lastUsedAt: ev.ts };
        modelMap.set(mk, me);
      }
      pushBucket(me.bucket, ev);
      me.sources.add(ev.source);
      if (ev.ts > me.lastUsedAt) me.lastUsedAt = ev.ts;
    }

    const totals = finishBucket(totalBucket);
    const allSrcTok = srcBuckets.official.totalTokens + srcBuckets.relay.totalTokens + srcBuckets.proxy.totalTokens;
    const bySource = {};
    for (const s of VALID_SOURCES) {
      const fin = finishBucket(srcBuckets[s]);
      bySource[s] = { source: s, ...fin, sharePct: allSrcTok > 0 ? round1((fin.totalTokens / allSrcTok) * 100) : 0 };
    }
    const byModel = [...modelMap.values()]
      .map(m => {
        const fin = finishBucket(m.bucket);
        const calibrationMode = fin.calibratedTurns > 0 && fin.estimatedTurns === 0
          ? 'calibrated'
          : fin.estimatedTurns > 0 && fin.calibratedTurns === 0
            ? 'estimated'
            : 'mixed';
        return {
          modelKey: m.modelKey, modelName: m.modelName, modelId: m.modelId,
          sources: [...m.sources], calibrationMode, ...fin,
          sharePct: totals.totalTokens > 0 ? round1((fin.totalTokens / totals.totalTokens) * 100) : 0,
          lastUsedAt: m.lastUsedAt
        };
      })
      .sort((a, b) => (b.totalTokens - a.totalTokens) || (b.turns - a.turns));

    const last30Days = keys30.map(dk => ({ date: dk, ...finishBucket(dayMap30.get(dk)) }));
    const seriesKeys = r === 'today' ? [todayKey] : r === '7d' ? keys7 : keys30;
    const dailySeries = seriesKeys.map(dk => last30Days.find(d => d.date === dk) || { date: dk, ...finishBucket(makeBucket()) });

    return {
      version: 1,
      generatedAt: nowTs,
      range: r,
      source: srcFilter,
      totals,
      windows: {
        today: finishBucket(winBuckets.today),
        '7d': finishBucket(winBuckets['7d']),
        '30d': finishBucket(winBuckets['30d']),
        all: finishBucket(winBuckets.all)
      },
      bySource,
      byModel,
      dailySeries,
      last30Days,
      hourlyToday: hourly.map(h => ({ hour: h.hour, label: h.label, ...finishBucket(h.bucket) })),
      recentTurns: localEvents.slice(-20).reverse(),
      meta: { totalStoredEvents: localEvents.length, archivedTurns: 0, maxEvents: MAX_LOCAL_EVENTS, firstEventAt: null, lastEventAt: null }
    };
  }

  function getSummary(options = {}) {
    const r = VALID_RANGES.includes(options.range) ? options.range : activeRange;
    const s = options.source ? (options.source === 'all' ? 'all' : normalizeSource(options.source)) : activeSource;
    const key = `${r}:${s}`;
    if (backendOnline && cachedSummary && cachedFilterKey === key && !localDirty) {
      return cachedSummary;
    }
    return computeLocalSummary({ range: r, source: s });
  }

  // ---------- 本地 HTTP API 通信 ----------
  async function fetchBackendSummary(range = activeRange, source = activeSource, forceRescan = false) {
    const qs = `range=${encodeURIComponent(range)}&source=${encodeURIComponent(source)}${forceRescan ? '&refresh=1' : ''}`;
    const url = `${API_BASE}?${qs}`;
    const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(30000) });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.stats) throw new Error(data.error || 'Token stats service unavailable');
    return data.stats;
  }

  async function postBackendAction(payload) {
    const res = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Token stats request failed');
    return data;
  }

  function setStatusNotice(msg, isErr = false) {
    statusNotice = msg;
    statusError = isErr;
    clearTimeout(noticeTimer);
    if (msg) {
      noticeTimer = setTimeout(() => {
        statusNotice = '';
        statusError = false;
        if (!disposed && isOpen()) renderModal();
      }, 3600);
    }
    if (!disposed && isOpen()) renderModal();
  }

  function showToast(msg) {
    document.getElementById('agy-token-stats-toast')?.remove();
    clearTimeout(toastTimer);
    const el = document.createElement('div');
    el.id = 'agy-token-stats-toast';
    el.setAttribute('role', 'status');
    el.setAttribute(SKIP_I18N_ATTR, 'true');
    el.textContent = msg;
    document.body.appendChild(el);
    toastTimer = setTimeout(() => el.remove(), 2500);
  }

  async function refresh(options = {}) {
    if (disposed) return getSummary(options);
    if (options.range && VALID_RANGES.includes(options.range)) activeRange = options.range;
    if (options.source) activeSource = options.source === 'all' ? 'all' : normalizeSource(options.source);
    const forceRescan = Boolean(options.forceRescan || options.refresh);
    const seq = ++refreshSeq;
    const reqRange = activeRange;
    const reqSource = activeSource;
    const reqKey = `${reqRange}:${reqSource}`;
    loading = true;
    try {
      const stats = await fetchBackendSummary(reqRange, reqSource, forceRescan);
      if (disposed || seq !== refreshSeq || reqRange !== activeRange || reqSource !== activeSource) {
        return stats;
      }
      backendOnline = true;
      cachedSummary = stats;
      cachedFilterKey = reqKey;
      localDirty = false;
      updateSidebarBadge(stats);
      if (isOpen()) renderModal();
      return stats;
    } catch {
      if (disposed || seq !== refreshSeq || reqRange !== activeRange || reqSource !== activeSource) {
        return getSummary();
      }
      backendOnline = false;
      const fallback = computeLocalSummary({ range: activeRange, source: activeSource });
      updateSidebarBadge(fallback);
      if (isOpen()) renderModal();
      return fallback;
    } finally {
      if (seq === refreshSeq) loading = false;
    }
  }

  function recordTurn(input) {
    const normalized = normalizeClientTurn(input);
    if (!normalized) return Promise.resolve({ ok: false, error: 'Invalid turn' });
    upsertLocalEvent(normalized);
    const reqRange = activeRange;
    const reqSource = activeSource;
    const reqKey = `${reqRange}:${reqSource}`;
    const localSnap = computeLocalSummary({ range: reqRange, source: reqSource });
    if (!backendOnline || !cachedSummary?.meta?.telemetry?.active) {
      updateSidebarBadge(localSnap);
      if (isOpen()) renderModal();
    }

    return postBackendAction({
      action: 'record',
      turn: normalized,
      range: reqRange,
      source: reqSource
    })
      .then(data => {
        if (disposed) return { ok: true, record: normalized, backendSynced: true };
        backendOnline = true;
        if (data.stats && reqRange === activeRange && reqSource === activeSource) {
          cachedSummary = data.stats;
          cachedFilterKey = reqKey;
          localDirty = false;
          updateSidebarBadge(data.stats);
          if (isOpen()) renderModal();
        }
        return { ok: true, record: data.record || normalized, stats: data.stats || getSummary(), backendSynced: true };
      })
      .catch(() => ({
        ok: true,
        record: normalized,
        stats: localSnap,
        backendSynced: false
      }));
  }

  // ---------- 导出与导入（BOM CSV / JSON） ----------
  function triggerFileDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.setAttribute(SKIP_I18N_ATTR, 'true');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function escapeCsvCell(v) {
    if (v === null || v === undefined) return '';
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function filterLocalEvents(range = activeRange, source = activeSource) {
    const nowTs = Date.now();
    const todayKey = toLocalDateKey(nowTs);
    const set7 = new Set(buildRecentDateKeys(7, nowTs));
    const set30 = new Set(buildRecentDateKeys(30, nowTs));
    return localEvents
      .filter(r => {
        if (source !== 'all' && r.source !== source) return false;
        const dk = r.date || toLocalDateKey(r.ts);
        if (range === 'today') return dk === todayKey;
        if (range === '7d') return set7.has(dk);
        if (range === '30d') return set30.has(dk);
        return true;
      })
      .sort((a, b) => b.ts - a.ts);
  }

  function buildLocalCsv() {
    const headers = [
      'turnId', 'timestamp', 'date', 'source', 'calibration', 'modelName', 'modelId', 'protocol',
      'inputTokens', 'freshInputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens',
      'cacheableInputTokens', 'cacheHitRate', 'thinkingTokens', 'totalTokens', 'realTotalTokens',
      'tokPerSec', 'peakTokPerSec', 'ttftMs', 'activeMs', 'wallMs', 'conversationId',
      'speedMode', 'speedGenerationMs', 'speedOutputTokens'
    ];
    const rows = filterLocalEvents(activeRange, activeSource);

    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push([
        escapeCsvCell(r.turnId), escapeCsvCell(new Date(r.ts).toISOString()), escapeCsvCell(r.date),
        escapeCsvCell(r.source), escapeCsvCell(r.calibrated ? 'calibrated' : 'estimated'),
        escapeCsvCell(r.modelName), escapeCsvCell(r.modelId), escapeCsvCell(r.protocol),
        r.inputTokens, r.freshInputTokens, r.outputTokens, r.cacheReadTokens, r.cacheWriteTokens,
        r.cacheableInputTokens ?? '', r.cacheHitRate ?? '', r.thinkingTokens, r.totalTokens, r.realTotalTokens ?? r.totalTokens,
        r.tokPerSec ?? '', r.peakTokPerSec ?? '', r.ttftMs ?? '', r.activeMs ?? '', r.wallMs ?? '',
        escapeCsvCell(r.conversationId), r.speedMode ?? '', r.speedGenerationMs ?? '', r.speedOutputTokens || 0
      ].join(','));
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  async function exportCsv() {
    const stamp = toLocalDateKey(Date.now());
    const filename = `antigravity-token-stats-${activeRange}-${stamp}.csv`;
    try {
      const url = `${API_BASE}?export=csv&range=${encodeURIComponent(activeRange)}&source=${encodeURIComponent(activeSource)}`;
      const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const csvText = await res.text();
      triggerFileDownload(new Blob([csvText], { type: 'text/csv;charset=utf-8' }), filename);
    } catch {
      const csvText = buildLocalCsv();
      triggerFileDownload(new Blob([csvText], { type: 'text/csv;charset=utf-8' }), filename);
    }
    setStatusNotice(text('✓ 已导出 Excel 友好 CSV 文件', '✓ Exported Excel-ready CSV'));
    showToast(text('✓ 已导出 CSV 统计报表', '✓ Exported CSV report'));
  }

  async function exportJson() {
    const stamp = toLocalDateKey(Date.now());
    const filename = `antigravity-token-stats-${activeRange}-${stamp}.json`;
    let payloadStr = '';
    try {
      const url = `${API_BASE}?export=json&range=${encodeURIComponent(activeRange)}&source=${encodeURIComponent(activeSource)}`;
      const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      payloadStr = JSON.stringify(data.export || data, null, 2) + '\n';
    } catch {
      const fallback = {
        version: 1,
        app: 'antigravity-enhancement-suite',
        exportedAt: new Date().toISOString(),
        filter: { range: activeRange, source: activeSource },
        summary: getSummary(),
        events: filterLocalEvents(activeRange, activeSource)
      };
      payloadStr = JSON.stringify(fallback, null, 2) + '\n';
    }
    triggerFileDownload(new Blob([payloadStr], { type: 'application/json;charset=utf-8' }), filename);
    setStatusNotice(text('✓ 已导出 JSON 统计备份', '✓ Exported JSON backup'));
    showToast(text('✓ 已导出 JSON 备份', '✓ Exported JSON backup'));
  }

  async function importJsonText(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(String(rawText || '').replace(/^\uFEFF/, ''));
    } catch {
      setStatusNotice(text('✗ JSON 文件解析失败', '✗ Failed to parse JSON file'), true);
      return;
    }
    try {
      const data = await postBackendAction({
        action: 'import',
        data: parsed,
        mode: 'merge',
        range: activeRange,
        source: activeSource
      });
      backendOnline = true;
      if (data.summary) {
        cachedSummary = data.summary;
        cachedFilterKey = `${activeRange}:${activeSource}`;
        localDirty = false;
      }
      setStatusNotice(
        text(
          `✓ 已导入 ${data.imported || 0} 条新记录（去重 ${data.deduplicated || 0} 条）`,
          `✓ Imported ${data.imported || 0} turns (${data.deduplicated || 0} deduplicated)`
        )
      );
      updateSidebarBadge(getSummary());
      if (isOpen()) renderModal();
    } catch {
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.events) ? parsed.events : []);
      if (!arr.length) {
        setStatusNotice(text('✗ 未在 JSON 中找到可导入的记录', '✗ No importable records found'), true);
        return;
      }
      let added = 0;
      for (const item of arr) {
        const clean = normalizeClientTurn(item);
        if (clean) {
          upsertLocalEvent(clean);
          added++;
        }
      }
      setStatusNotice(text(`✓ 已导入 ${added} 条记录到本地缓存`, `✓ Imported ${added} records locally`));
      updateSidebarBadge(getSummary());
      if (isOpen()) renderModal();
    }
  }

  async function reset(scopeSource = activeSource) {
    const targetSrc = scopeSource === 'all' ? 'all' : normalizeSource(scopeSource);
    confirmResetOpen = false;
    if (targetSrc === 'all') {
      localEvents = [];
    } else {
      localEvents = localEvents.filter(e => e.source !== targetSrc);
    }
    saveLocalEvents();
    try {
      const data = await postBackendAction({
        action: 'reset',
        source: targetSrc,
        range: activeRange
      });
      backendOnline = true;
      if (targetSrc === activeSource && data.stats) {
        cachedSummary = data.stats;
        cachedFilterKey = `${activeRange}:${activeSource}`;
        localDirty = false;
      } else {
        cachedSummary = null;
        cachedFilterKey = '';
        await refresh();
      }
    } catch {
      backendOnline = false;
      cachedSummary = null;
      localDirty = true;
    }
    const nextSnap = getSummary();
    updateSidebarBadge(nextSnap);
    setStatusNotice(
      targetSrc === 'all'
        ? text('✓ 已清空全部 Token 统计记录', '✓ Cleared all token statistics')
        : text(`✓ 已清空「${sourceDisplayName(targetSrc)}」统计记录`, `✓ Cleared ${sourceDisplayName(targetSrc)} stats`)
    );
    if (isOpen()) renderModal();
    return nextSnap;
  }

  // ---------- 纯原生高清 SVG 趋势柱状图（带悬浮 Tooltip） ----------
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.style.display = 'none';
  }

  function showTooltip(wrap, item, xRatio, isHourly) {
    if (!tooltipEl || !wrap.contains(tooltipEl)) {
      tooltipEl = document.createElement('div');
      tooltipEl.className = 'agy-tstats-tooltip';
      tooltipEl.setAttribute(SKIP_I18N_ATTR, 'true');
      wrap.appendChild(tooltipEl);
    }
    tooltipEl.replaceChildren();

    const head = document.createElement('div');
    head.className = 'agy-tstats-tt-date';
    head.textContent = isHourly
      ? `${text('今日', 'Today')} ${item.label}`
      : item.date;
    tooltipEl.appendChild(head);

    const addRow = (k, v) => {
      const row = document.createElement('div');
      row.className = 'agy-tstats-tt-row';
      const kEl = document.createElement('span');
      kEl.className = 'agy-tstats-tt-k';
      kEl.textContent = k;
      const vEl = document.createElement('span');
      vEl.className = 'agy-tstats-tt-v';
      vEl.textContent = v;
      row.append(kEl, vEl);
      tooltipEl.appendChild(row);
    };

    addRow(text('总 Token', 'Total'), formatExact(item.totalTokens));
    addRow(text('输出 Token', 'Output'), formatExact(item.outputTokens));
    addRow(text('输入 Token', 'Input'), formatExact(item.inputTokens));
    if (item.cacheReadTokens > 0) addRow(text('缓存读取', 'Cache Read'), formatExact(item.cacheReadTokens));
    if (item.cacheWriteTokens > 0) addRow(text('缓存写入', 'Cache Write'), formatExact(item.cacheWriteTokens));
    if (item.thinkingTokens > 0) addRow(text('思考 Token', 'Thinking'), formatExact(item.thinkingTokens));

    const div = document.createElement('div');
    div.className = 'agy-tstats-tt-div';
    tooltipEl.appendChild(div);

    addRow(
      text('对话轮次', 'Turns'),
      `${item.turns} (${text('实测', 'Ver.')} ${item.calibratedTurns} / ${text('估算', 'Est.')} ${item.estimatedTurns})`
    );
    if (item.cacheHitRate != null) {
      addRow(text('缓存命中率', 'Cache Hit Rate'), `${formatCacheHitRate(item.cacheHitRate)} · ${formatExact(item.cacheReadTokens)} / ${formatExact(item.cacheableInputTokens)}`);
    }
    if (Number.isFinite(item.avgTokPerSec) && item.avgTokPerSec > 0) {
      addRow(text('平均速率', 'Avg Speed'), `${item.avgTokPerSec.toFixed(1)} tok/s`);
    }

    tooltipEl.style.display = 'block';
    const wrapW = wrap.clientWidth || 720;
    const ttW = tooltipEl.offsetWidth || 210;
    const rawLeft = xRatio * wrapW - ttW / 2;
    const clampedLeft = Math.max(6, Math.min(rawLeft, wrapW - ttW - 6));
    tooltipEl.style.left = `${Math.round(clampedLeft)}px`;
    tooltipEl.style.top = '6px';
  }

  function buildTrendChart(stats) {
    const isHourly = activeRange === 'today';
    const points = isHourly
      ? (stats.hourlyToday || [])
      : (activeRange === '7d' ? (stats.dailySeries || []) : (stats.last30Days || stats.dailySeries || []));

    const wrap = document.createElement('div');
    wrap.className = 'agy-tstats-svg-wrap';

    const maxTok = points.reduce((acc, p) => Math.max(acc, p.totalTokens || 0), 0);
    if (!points.length || maxTok <= 0) {
      const empty = document.createElement('div');
      empty.className = 'agy-tstats-empty';
      empty.textContent = (activeRange === 'all' && (stats.totals?.totalTokens || 0) > 0)
        ? text(
            '近 30 天暂无趋势数据（更早历史记录已计入上方累计总计与模型排行）。',
            'No trend data in the last 30 days (older records are included in All-Time totals and rankings).'
          )
        : text(
            '当前筛选条件下暂无 Token 消耗记录。正常对话（官方估算）、使用 API 中转或启用本地反代后，系统将自动在此生成趋势图与模型排行。',
            'No token records in this filter yet. Official chats (local estimate), Relay API calls, and Local Reverse Proxy requests will appear here automatically.'
          );
      wrap.appendChild(empty);
      return wrap;
    }

    const W = 780;
    const H = 166;
    const padL = 50;
    const padR = 14;
    const padT = 12;
    const padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const yMax = niceCeiling(maxTok);

    const svg = svgEl('svg', {
      class: 'agy-tstats-svg',
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': isHourly
        ? text('今日 24 小时 Token 消耗柱状图', 'Today hourly token bar chart')
        : text('每日 Token 消耗趋势柱状图', 'Daily token usage bar chart')
    });

    // Y 轴 4 档整数网格刻度（0%, 25%, 50%, 75%, 100%），消除 1/3 循环小数
    for (let step = 0; step <= 4; step++) {
      const ratio = step / 4;
      const y = padT + plotH * (1 - ratio);
      const val = Math.round(yMax * ratio);
      svg.appendChild(svgEl('line', {
        x1: padL, x2: W - padR, y1: y.toFixed(1), y2: y.toFixed(1),
        stroke: 'var(--ts-grid)',
        'stroke-width': step === 0 ? '1.1' : '1',
        'stroke-dasharray': step === 0 ? 'none' : '3 3'
      }));
      const lbl = svgEl('text', {
        x: padL - 8, y: (y + 3.5).toFixed(1),
        'text-anchor': 'end', fill: 'var(--ts-muted)', 'font-size': '10.5'
      });
      lbl.textContent = formatCompact(val);
      svg.appendChild(lbl);
    }

    const n = points.length;
    const colW = plotW / n;
    const barW = Math.max(4, Math.min(34, colW * (n <= 7 ? 0.5 : n <= 24 ? 0.62 : 0.68)));
    const barRadius = Math.min(4, barW / 2.2);

    const hlLayer = svgEl('g');
    const barLayer = svgEl('g');
    const labelLayer = svgEl('g');
    const hitLayer = svgEl('g');
    svg.append(hlLayer, barLayer, labelLayer, hitLayer);

    const hlRects = [];

    points.forEach((p, idx) => {
      const colX = padL + idx * colW;
      const barX = colX + (colW - barW) / 2;
      const total = p.totalTokens || 0;
      const outTok = Math.min(total, p.outputTokens || 0);
      const inTok = Math.max(0, total - outTok);

      const hl = svgEl('rect', {
        class: 'agy-tstats-col-hl',
        x: colX.toFixed(1), y: padT, width: colW.toFixed(1), height: plotH,
        rx: 4, fill: 'var(--ts-col-hl)', opacity: '0'
      });
      hlLayer.appendChild(hl);
      hlRects.push(hl);

      if (total > 0) {
        const totalH = Math.max(3, (total / yMax) * plotH);
        const inH = inTok > 0 ? Math.max(1.5, (inTok / total) * totalH) : 0;
        const outH = Math.max(0, totalH - inH);
        const topY = padT + plotH - totalH;

        // 底部输入柱
        if (inH > 0) {
          barLayer.appendChild(svgEl('rect', {
            x: barX.toFixed(1),
            y: (padT + plotH - inH).toFixed(1),
            width: barW.toFixed(1),
            height: inH.toFixed(1),
            rx: outH <= 0.5 ? barRadius.toFixed(1) : '1',
            fill: 'var(--ts-input-bar)'
          }));
        }
        // 顶部输出柱（Claude 标志暖陶土色）
        if (outH > 0.5) {
          barLayer.appendChild(svgEl('rect', {
            x: barX.toFixed(1),
            y: topY.toFixed(1),
            width: barW.toFixed(1),
            height: (outH + (inH > 0 ? 1 : 0)).toFixed(1),
            rx: barRadius.toFixed(1),
            fill: 'var(--ts-accent)'
          }));
        }
      } else {
        // 0 消耗基线刻度，保持时间轴节奏清晰
        barLayer.appendChild(svgEl('rect', {
          x: barX.toFixed(1),
          y: (padT + plotH - 2).toFixed(1),
          width: barW.toFixed(1),
          height: '2',
          rx: '1',
          fill: 'var(--ts-grid)'
        }));
      }

      // X 轴智能稀疏刻度标签，避免重叠
      const showLabel = isHourly
        ? (idx % 4 === 0 || idx === n - 1)
        : (n <= 7 || idx === 0 || idx === n - 1 || idx % 5 === 0);
      if (showLabel) {
        const xLbl = svgEl('text', {
          x: (colX + colW / 2).toFixed(1),
          y: H - 8,
          'text-anchor': idx === 0 ? 'start' : idx === n - 1 ? 'end' : 'middle',
          fill: 'var(--ts-muted)',
          'font-size': '10.5'
        });
        xLbl.textContent = isHourly ? p.label.slice(0, 2) + 'h' : p.date.slice(5);
        labelLayer.appendChild(xLbl);
      }

      // 整列透明交互热区（哪怕 0 高度或极矮柱子也能顺畅悬浮查看详情）
      const hit = svgEl('rect', {
        class: 'agy-tstats-hit',
        x: colX.toFixed(1), y: padT, width: colW.toFixed(1), height: plotH,
        fill: 'transparent', tabindex: '0',
        'aria-label': `${isHourly ? p.label : p.date}: ${formatExact(total)} tokens`
      });
      const activate = () => {
        hlRects.forEach((r, i) => r.setAttribute('opacity', i === idx ? '1' : '0'));
        const xRatio = (colX + colW / 2) / W;
        showTooltip(wrap, p, xRatio, isHourly);
      };
      const deactivate = () => {
        hl.setAttribute('opacity', '0');
        hideTooltip();
      };
      hit.addEventListener('mouseenter', activate);
      hit.addEventListener('focus', activate);
      hit.addEventListener('mouseleave', deactivate);
      hit.addEventListener('blur', deactivate);
      hitLayer.appendChild(hit);
    });

    wrap.appendChild(svg);
    return wrap;
  }

  // ---------- 仪表盘主体渲染 ----------
  function renderModal() {
    const backdrop = document.getElementById('agy-token-stats-backdrop');
    if (!backdrop) return;
    let modal = document.getElementById('agy-token-stats-modal');
    if (!modal) {
      modal = document.createElement('section');
      modal.id = 'agy-token-stats-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'agy-ts-dash-title');
      modal.setAttribute(SKIP_I18N_ATTR, 'true');
      backdrop.appendChild(modal);
    }

    const stats = getSummary();
    const t = stats.totals;

    modal.replaceChildren();

    // 1. Header
    const head = document.createElement('div');
    head.className = 'agy-tstats-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'agy-tstats-title-wrap';
    const logo = document.createElement('div');
    logo.className = 'agy-tstats-logo';
    logo.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6" rx="1"/><rect x="12.5" y="7" width="3" height="11" rx="1"/><rect x="18" y="4" width="3" height="14" rx="1"/></svg>';
    const titleBox = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.id = 'agy-ts-dash-title';
    h2.className = 'agy-tstats-title';
    h2.textContent = text('Token 用量统计中心', 'Token Usage Analytics');
    const sub = document.createElement('p');
    sub.className = 'agy-tstats-sub';
    const telemetryActive = Boolean(stats.meta?.telemetry?.active);
    sub.textContent = telemetryActive
      ? text(
          '100% 本地只读解析 · 官方会话 SQLite/Protobuf 精确 Usage + 中转/反代实测',
          '100% local read-only · Exact Antigravity SQLite/Protobuf usage + Relay & Proxy'
        )
      : text(
          '100% 本地统计 · 零遥测 · 严格区分 API 实测 Usage 与本地估算',
          '100% local · Zero telemetry · Verified API Usage and local estimates strictly separated'
        );
    titleBox.append(h2, sub);
    titleWrap.append(logo, titleBox);

    const headActs = document.createElement('div');
    headActs.className = 'agy-tstats-head-actions';
    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.id = 'agy-tstats-refresh-btn';
    refreshBtn.className = 'agy-tstats-icon-btn';
    refreshBtn.textContent = '↻';
    refreshBtn.title = text('强制重新扫描统计', 'Force rescan & refresh stats');
    refreshBtn.setAttribute('aria-label', text('刷新统计', 'Refresh stats'));
    refreshBtn.onclick = () => refresh({ forceRescan: true });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'agy-tstats-close-btn';
    closeBtn.className = 'agy-tstats-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.title = text('关闭 (Esc)', 'Close (Esc)');
    closeBtn.setAttribute('aria-label', text('关闭', 'Close'));
    closeBtn.onclick = close;
    headActs.append(refreshBtn, closeBtn);
    head.append(titleWrap, headActs);

    // 2. Filter Bar（时间范围 + 来源筛选）
    const filters = document.createElement('div');
    filters.className = 'agy-tstats-filters';

    const rangeSeg = document.createElement('div');
    rangeSeg.className = 'agy-tstats-seg';
    rangeSeg.setAttribute('role', 'group');
    rangeSeg.setAttribute('aria-label', text('时间范围', 'Time Range'));
    for (const [val, cn, en] of [
      ['today', '今日', 'Today'],
      ['7d', '近 7 天', '7 Days'],
      ['30d', '近 30 天', '30 Days'],
      ['all', '全部', 'All Time']
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'agy-tstats-seg-btn';
      btn.dataset.range = val;
      btn.setAttribute('aria-pressed', String(activeRange === val));
      btn.textContent = text(cn, en);
      btn.onclick = () => setFilter({ range: val });
      rangeSeg.appendChild(btn);
    }

    const srcPills = document.createElement('div');
    srcPills.className = 'agy-tstats-src-pills';
    srcPills.setAttribute('role', 'group');
    srcPills.setAttribute('aria-label', text('来源筛选', 'Source Filter'));
    for (const [val, cn, en] of [
      ['all', '全部', 'All'],
      ['official', '官方对话', 'Official'],
      ['relay', 'API 中转', 'Relay'],
      ['proxy', '本地反代', 'Proxy']
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'agy-tstats-src-pill';
      btn.dataset.source = val;
      btn.setAttribute('aria-pressed', String(activeSource === val));
      if (val !== 'all') {
        const dot = document.createElement('span');
        dot.className = 'agy-tstats-dot';
        dot.dataset.src = val;
        btn.appendChild(dot);
      }
      const lbl = document.createElement('span');
      lbl.textContent = text(cn, en);
      btn.appendChild(lbl);
      if (val !== 'all' && stats.bySource?.[val]?.turns > 0) {
        const cnt = document.createElement('span');
        cnt.style.opacity = '0.68';
        cnt.textContent = String(stats.bySource[val].turns);
        btn.appendChild(cnt);
      }
      btn.onclick = () => setFilter({ source: val });
      srcPills.appendChild(btn);
    }
    filters.append(rangeSeg, srcPills);

    // 3. Body
    const body = document.createElement('div');
    body.className = 'agy-tstats-body';

    // 3A. 核心 KPI 卡片
    const kpiGrid = document.createElement('div');
    kpiGrid.className = 'agy-tstats-kpi-grid';

    // KPI 1: 总 Token
    const kpiTotal = document.createElement('div');
    kpiTotal.className = 'agy-tstats-kpi primary';
    kpiTotal.dataset.kpi = 'total';
    const k1Label = document.createElement('div');
    k1Label.className = 'agy-tstats-kpi-label';
    k1Label.textContent = text('总 Token 消耗', 'Total Tokens');
    const k1Val = document.createElement('div');
    k1Val.className = 'agy-tstats-kpi-val';
    k1Val.textContent = formatCompact(t.totalTokens);
    k1Val.title = `${formatExact(t.totalTokens)} tokens`;
    const k1Sub = document.createElement('div');
    k1Sub.className = 'agy-tstats-kpi-sub';
    const extraParts = [];
    if (t.cacheReadTokens > 0) extraParts.push(`${text('缓存读', 'Cache')} ${formatCompact(t.cacheReadTokens)}`);
    if (t.cacheWriteTokens > 0) extraParts.push(`${text('缓存写', 'C.Write')} ${formatCompact(t.cacheWriteTokens)}`);
    if (t.thinkingTokens > 0) extraParts.push(`${text('思考', 'Think')} ${formatCompact(t.thinkingTokens)}`);
    k1Sub.textContent = extraParts.length
      ? extraParts.join(' · ')
      : (t.totalTokens > 0 ? `${formatExact(t.totalTokens)} tok` : text('暂无消耗记录', 'No usage yet'));
    kpiTotal.append(k1Label, k1Val, k1Sub);

    // KPI 2: 输出 / 输入拆分
    const kpiSplit = document.createElement('div');
    kpiSplit.className = 'agy-tstats-kpi';
    kpiSplit.dataset.kpi = 'split';
    const k2Label = document.createElement('div');
    k2Label.className = 'agy-tstats-kpi-label';
    k2Label.textContent = text('输出 / 输入拆分', 'Output / Input');
    const k2Val = document.createElement('div');
    k2Val.className = 'agy-tstats-kpi-val';
    k2Val.style.fontSize = '17px';
    k2Val.textContent = `${formatCompact(t.outputTokens)} / ${formatCompact(t.inputTokens)}`;
    k2Val.title = `${text('输出', 'Output')}: ${formatExact(t.outputTokens)} · ${text('输入', 'Input')}: ${formatExact(t.inputTokens)}`;
    const ioSum = t.outputTokens + t.inputTokens;
    const outPct = ioSum > 0 ? round1((t.outputTokens / ioSum) * 100) : 0;
    const inPct = ioSum > 0 ? round1(100 - outPct) : 0;
    const splitBar = document.createElement('div');
    splitBar.className = 'agy-tstats-split-bar';
    const splitOut = document.createElement('div');
    splitOut.className = 'agy-tstats-split-out';
    splitOut.style.width = `${outPct}%`;
    const splitIn = document.createElement('div');
    splitIn.className = 'agy-tstats-split-in';
    splitIn.style.width = `${inPct}%`;
    splitBar.append(splitOut, splitIn);
    const k2Sub = document.createElement('div');
    k2Sub.className = 'agy-tstats-kpi-sub';
    k2Sub.textContent = ioSum > 0
      ? text(`输出 ${outPct}% · 输入 ${inPct}%`, `Out ${outPct}% · In ${inPct}%`)
      : text('输出 -- · 输入 --', 'Out -- · In --');
    kpiSplit.append(k2Label, k2Val, splitBar, k2Sub);

    // KPI 3: 累计轮次与实测占比
    const kpiTurns = document.createElement('div');
    kpiTurns.className = 'agy-tstats-kpi';
    kpiTurns.dataset.kpi = 'turns';
    const k3Label = document.createElement('div');
    k3Label.className = 'agy-tstats-kpi-label';
    k3Label.textContent = text('累计轮次与实测占比', 'Turns & Verified');
    const k3Val = document.createElement('div');
    k3Val.className = 'agy-tstats-kpi-val';
    k3Val.textContent = `${formatExact(t.turns)} ${text('轮', 'turns')}`;
    const k3Sub = document.createElement('div');
    k3Sub.className = 'agy-tstats-kpi-sub';
    if (t.turns > 0) {
      const calPill = document.createElement('span');
      calPill.className = 'agy-tstats-pill-tag';
      calPill.dataset.mode = 'calibrated';
      calPill.textContent = text(`实测 ${t.calibratedRatio}%`, `Ver. ${t.calibratedRatio}%`);
      const estPill = document.createElement('span');
      estPill.className = 'agy-tstats-pill-tag';
      estPill.dataset.mode = 'estimated';
      estPill.textContent = text(`估算 ${t.estimatedTurns} 轮`, `Est. ${t.estimatedTurns}`);
      k3Sub.append(calPill, estPill);
    } else {
      k3Sub.textContent = text('实测 0 · 估算 0', 'Verified 0 · Est. 0');
    }
    kpiTurns.append(k3Label, k3Val, k3Sub);

    // KPI 4: 缓存命中率。没有上游缓存字段时显示 --，避免把未知伪装成 0%。
    const kpiCache = document.createElement('div');
    kpiCache.className = 'agy-tstats-kpi';
    kpiCache.dataset.kpi = 'cache';
    const kCacheLabel = document.createElement('div');
    kCacheLabel.className = 'agy-tstats-kpi-label';
    kCacheLabel.textContent = text('缓存命中率', 'Cache Hit Rate');
    const kCacheVal = document.createElement('div');
    kCacheVal.className = 'agy-tstats-kpi-val';
    kCacheVal.textContent = formatCacheHitRate(t.cacheHitRate);
    kCacheVal.title = t.cacheHitRate == null
      ? text('当前样本没有可用的缓存读写字段', 'Cache read/write fields are unavailable for the current samples')
      : `${formatExact(t.cacheReadTokens)} / ${formatExact(t.cacheableInputTokens)} ${text('可缓存输入', 'cacheable input')}`;
    const kCacheSub = document.createElement('div');
    kCacheSub.className = 'agy-tstats-kpi-sub';
    kCacheSub.textContent = t.cacheHitRate == null
      ? text('无缓存字段样本', 'No cache fields')
      : `${text('命中', 'Read')} ${formatCompact(t.cacheReadTokens)} · ${text('新输入', 'Fresh')} ${formatCompact(t.freshInputTokens)} · ${text('写入', 'Write')} ${formatCompact(t.cacheWriteTokens)}`;
    kpiCache.append(kCacheLabel, kCacheVal, kCacheSub);

    // KPI 5: 平均输出速率
    const kpiSpeed = document.createElement('div');
    kpiSpeed.className = 'agy-tstats-kpi';
    kpiSpeed.dataset.kpi = 'speed';
    const k4Label = document.createElement('div');
    k4Label.className = 'agy-tstats-kpi-label';
    k4Label.textContent = text('加权平均输出速率', 'Weighted Output Speed');
    const k4Val = document.createElement('div');
    k4Val.className = 'agy-tstats-kpi-val';
    k4Val.textContent = Number.isFinite(t.avgTokPerSec)
      ? `${t.avgTokPerSec.toFixed(1)} tok/s`
      : Number.isFinite(t.estimatedAvgTokPerSec) ? `≈ ${t.estimatedAvgTokPerSec.toFixed(1)} tok/s` : '-- tok/s';
    const k4Sub = document.createElement('div');
    k4Sub.className = 'agy-tstats-kpi-sub';
    const spdHints = [];
    if (Number.isFinite(t.peakTokPerSec)) spdHints.push(`${text('峰值', 'Peak')} ${t.peakTokPerSec.toFixed(1)} tok/s`);
    if (Number.isFinite(t.avgTtftMs)) spdHints.push(`${text('首字', 'TTFT')} ${(t.avgTtftMs / 1000).toFixed(1)}s`);
    if (t.speedSamples > 0) spdHints.push(`${text('样本', 'Samples')} ${t.speedSamples}`);
    if (t.estimatedSpeedSamples > 0) spdHints.push(`≈ ${text('估算', 'Est.')} ${t.estimatedSpeedSamples}`);
    k4Sub.textContent = spdHints.length ? spdHints.join(' · ') : text('等待测速样本', 'Awaiting speed samples');
    kpiSpeed.append(k4Label, k4Val, k4Sub);

    kpiGrid.append(kpiTotal, kpiSplit, kpiTurns, kpiCache, kpiSpeed);
    body.appendChild(kpiGrid);

    // 3B. SVG 趋势柱状图卡片
    const chartCard = document.createElement('div');
    chartCard.className = 'agy-tstats-card';
    const chartHead = document.createElement('div');
    chartHead.className = 'agy-tstats-card-head';
    const chartTitle = document.createElement('h3');
    chartTitle.className = 'agy-tstats-card-title';
    chartTitle.textContent = activeRange === 'today'
      ? text('今日 24 小时 Token 分布', "Today's Hourly Token Usage")
      : activeRange === '7d'
        ? text('近 7 天每日消耗趋势', 'Last 7 Days Daily Trend')
        : text('近 30 天每日消耗趋势', 'Last 30 Days Daily Trend');

    const chartMeta = document.createElement('div');
    chartMeta.className = 'agy-tstats-card-meta';
    const mkLegend = (colorVar, labelStr) => {
      const item = document.createElement('span');
      item.className = 'agy-tstats-legend-item';
      const sw = document.createElement('span');
      sw.className = 'agy-tstats-legend-swatch';
      sw.style.background = colorVar;
      const tx = document.createElement('span');
      tx.textContent = labelStr;
      item.append(sw, tx);
      return item;
    };
    chartMeta.append(
      mkLegend('var(--ts-accent)', text('输出 Output', 'Output')),
      mkLegend('var(--ts-input-bar)', text('输入 Input', 'Input'))
    );
    chartHead.append(chartTitle, chartMeta);
    chartCard.append(chartHead, buildTrendChart(stats));
    body.appendChild(chartCard);

    // 3C. 下半区：左侧模型消耗排行 + 右侧来源与实测占比分析
    const lower = document.createElement('div');
    lower.className = 'agy-tstats-lower-grid';

    // 左卡：模型消耗排行
    const modelCard = document.createElement('div');
    modelCard.className = 'agy-tstats-card';
    const mHead = document.createElement('div');
    mHead.className = 'agy-tstats-card-head';
    const mTitle = document.createElement('h3');
    mTitle.className = 'agy-tstats-card-title';
    mTitle.textContent = text('模型消耗排行', 'Top Models');
    const mMeta = document.createElement('span');
    mMeta.className = 'agy-tstats-card-meta';
    mMeta.textContent = text(`共 ${stats.byModel.length} 个模型`, `${stats.byModel.length} models`);
    mHead.append(mTitle, mMeta);
    modelCard.appendChild(mHead);

    if (!stats.byModel.length) {
      const emptyM = document.createElement('div');
      emptyM.className = 'agy-tstats-empty';
      emptyM.textContent = text('暂无模型消耗记录', 'No model usage recorded yet');
      modelCard.appendChild(emptyM);
    } else {
      const list = document.createElement('div');
      list.className = 'agy-tstats-model-list';
      const maxModelTok = Math.max(1, stats.byModel[0].totalTokens || 1);
      stats.byModel.slice(0, 15).forEach((m, idx) => {
        const row = document.createElement('div');
        row.className = 'agy-tstats-model-row';

        const top = document.createElement('div');
        top.className = 'agy-tstats-model-top';
        const nameWrap = document.createElement('div');
        nameWrap.className = 'agy-tstats-model-name-wrap';

        const rank = document.createElement('span');
        rank.className = 'agy-tstats-rank' + (idx < 3 ? ' top' : '');
        rank.textContent = String(idx + 1);

        const mName = document.createElement('span');
        mName.className = 'agy-tstats-model-name';
        mName.textContent = m.modelName;
        mName.title = m.modelId && m.modelId !== m.modelName ? `${m.modelName} (${m.modelId})` : m.modelName;

        const calBadge = document.createElement('span');
        calBadge.className = 'agy-tstats-pill-tag';
        calBadge.dataset.mode = m.calibrationMode;
        calBadge.textContent = calibrationBadgeLabel(m.calibrationMode, m.calibratedRatio);

        nameWrap.append(rank, mName, calBadge);

        const right = document.createElement('div');
        right.className = 'agy-tstats-model-right';
        const tokSpan = document.createElement('span');
        tokSpan.textContent = formatCompact(m.totalTokens);
        tokSpan.title = `${formatExact(m.totalTokens)} tokens`;
        const pctSpan = document.createElement('span');
        pctSpan.className = 'agy-tstats-model-pct';
        pctSpan.textContent = `${m.sharePct}%`;
        right.append(tokSpan, pctSpan);
        top.append(nameWrap, right);

        const track = document.createElement('div');
        track.className = 'agy-tstats-bar-track';
        const widthPct = Math.max(2, (m.totalTokens / maxModelTok) * 100);
        const mOutShare = m.totalTokens > 0 ? (m.outputTokens / m.totalTokens) : 0;
        const fillOut = document.createElement('div');
        fillOut.className = 'agy-tstats-bar-fill-out';
        fillOut.style.width = `${(widthPct * mOutShare).toFixed(2)}%`;
        const fillIn = document.createElement('div');
        fillIn.className = 'agy-tstats-bar-fill-in';
        fillIn.style.width = `${(widthPct * (1 - mOutShare)).toFixed(2)}%`;
        track.append(fillOut, fillIn);

        const subRow = document.createElement('div');
        subRow.className = 'agy-tstats-model-sub';
        const leftDetail = document.createElement('span');
        const parts = [`${text('入', 'In')} ${formatCompact(m.inputTokens)}`, `${text('出', 'Out')} ${formatCompact(m.outputTokens)}`];
        if (m.cacheReadTokens > 0) parts.push(`${text('缓存', 'Cache')} ${formatCompact(m.cacheReadTokens)}`);
        if (m.thinkingTokens > 0) parts.push(`${text('思考', 'Think')} ${formatCompact(m.thinkingTokens)}`);
        leftDetail.textContent = parts.join(' · ');

        const rightDetail = document.createElement('span');
        rightDetail.textContent = Number.isFinite(m.avgTokPerSec)
          ? `${m.turns} ${text('轮', 'turns')} · ${m.avgTokPerSec.toFixed(1)} tok/s`
          : `${m.turns} ${text('轮', 'turns')}`;
        subRow.append(leftDetail, rightDetail);

        row.append(top, track, subRow);
        list.appendChild(row);
      });
      modelCard.appendChild(list);
    }

    // 右卡：来源分布与实测/估算透明面板
    const srcCard = document.createElement('div');
    srcCard.className = 'agy-tstats-card';
    const sHead = document.createElement('div');
    sHead.className = 'agy-tstats-card-head';
    const sTitle = document.createElement('h3');
    sTitle.className = 'agy-tstats-card-title';
    sTitle.textContent = text('来源分布与数据口径', 'Sources & Accuracy');
    sHead.appendChild(sTitle);
    srcCard.appendChild(sHead);

    const srcStack = document.createElement('div');
    srcStack.className = 'agy-tstats-src-stack';
    const srcColors = { official: 'var(--ts-official)', relay: 'var(--ts-relay)', proxy: 'var(--ts-proxy)' };
    for (const s of VALID_SOURCES) {
      const share = stats.bySource?.[s]?.sharePct || 0;
      if (share <= 0) continue;
      const seg = document.createElement('div');
      seg.className = 'agy-tstats-src-seg';
      seg.style.width = `${share}%`;
      seg.style.background = srcColors[s];
      seg.title = `${sourceDisplayName(s)}: ${share}%`;
      srcStack.appendChild(seg);
    }
    srcCard.appendChild(srcStack);

    const srcList = document.createElement('div');
    srcList.className = 'agy-tstats-src-list';
    for (const s of VALID_SOURCES) {
      const info = stats.bySource?.[s] || { totalTokens: 0, turns: 0, sharePct: 0, calibratedTurns: 0, estimatedTurns: 0 };
      const rowBtn = document.createElement('button');
      rowBtn.type = 'button';
      rowBtn.className = 'agy-tstats-src-row';
      rowBtn.dataset.active = String(activeSource === s);
      rowBtn.onclick = () => setFilter({ source: activeSource === s ? 'all' : s });

      const left = document.createElement('div');
      left.className = 'agy-tstats-src-left';
      const dot = document.createElement('span');
      dot.className = 'agy-tstats-dot';
      dot.dataset.src = s;
      const txtWrap = document.createElement('div');
      const nameEl = document.createElement('span');
      nameEl.className = 'agy-tstats-src-name';
      nameEl.textContent = sourceDisplayName(s);
      const hintEl = document.createElement('span');
      hintEl.className = 'agy-tstats-src-hint';
      hintEl.textContent = sourceHintText(s, stats);
      txtWrap.append(nameEl, hintEl);
      left.append(dot, txtWrap);

      const right = document.createElement('div');
      right.className = 'agy-tstats-src-right';
      const tokEl = document.createElement('span');
      tokEl.className = 'agy-tstats-src-tok';
      tokEl.textContent = formatCompact(info.totalTokens);
      const metaEl = document.createElement('span');
      metaEl.className = 'agy-tstats-src-meta';
      metaEl.textContent = `${info.turns} ${text('轮', 'turns')} · ${info.sharePct}%`;
      right.append(tokEl, metaEl);

      rowBtn.append(left, right);
      srcList.appendChild(rowBtn);
    }
    srcCard.appendChild(srcList);

    const honesty = document.createElement('div');
    honesty.className = 'agy-tstats-honesty';
    const hRow = document.createElement('div');
    hRow.className = 'agy-tstats-honesty-row';
    const calSummary = document.createElement('span');
    calSummary.className = 'agy-tstats-pill-tag';
    calSummary.dataset.mode = 'calibrated';
    calSummary.textContent = text(
      `实测 Usage: ${formatCompact(t.calibratedTokens)} (${t.calibratedTurns}轮)`,
      `Verified: ${formatCompact(t.calibratedTokens)} (${t.calibratedTurns})`
    );
    const estSummary = document.createElement('span');
    estSummary.className = 'agy-tstats-pill-tag';
    estSummary.dataset.mode = 'estimated';
    estSummary.textContent = text(
      `本地估算: ${formatCompact(t.estimatedTokens)} (${t.estimatedTurns}轮)`,
      `Estimated: ${formatCompact(t.estimatedTokens)} (${t.estimatedTurns})`
    );
    hRow.append(calSummary, estSummary);
    const hNote = document.createElement('div');
    hNote.className = 'agy-tstats-honesty-note';
    hNote.textContent = telemetryActive
      ? text(
          '口径说明：官方对话只读解析本地 Antigravity 会话库（conversations/*.db Protobuf 与 transcript.jsonl）提取真实 API Usage（含缓存读/写与思考 Token，零重复计数）；中转站与反代同步记录上游实测 Usage，仅在缺少底层记录时降级标记为「估算」。',
          'Transparency: Official usage is parsed read-only from local Antigravity conversations/*.db Protobuf & transcript.jsonl (exact input, cache read/write, output & thinking, zero double-counting), unified with Relay & Proxy upstream usage.'
        )
      : text(
          '口径说明：中转站与反代网关返回官方 Usage 时标记为「实测」；未检测到本地会话库时，官方对话按本地字符模型估算并明确标记为「估算」，绝不混淆虚报。',
          'Transparency: Relay & proxy responses with upstream usage are tagged Verified; when local Antigravity DB telemetry is unavailable, official chat estimates are clearly tagged Estimated.'
        );
    honesty.append(hRow, hNote);
    srcCard.appendChild(honesty);

    lower.append(modelCard, srcCard);
    body.appendChild(lower);

    // 4. Footer（状态 + 导入/导出 + 二次内联确认重置）
    const foot = document.createElement('div');
    foot.className = 'agy-tstats-foot';

    const statusEl = document.createElement('div');
    statusEl.className = 'agy-tstats-status';
    statusEl.setAttribute('role', 'status');
    statusEl.dataset.error = String(statusError);
    const telMeta = stats.meta?.telemetry;
    statusEl.textContent = statusNotice || (
      backendOnline
        ? (telemetryActive
            ? text(
                `只读解析 ${telMeta.conversationsScanned} 个 Antigravity 会话（${telMeta.dbCount} DB）· 中转/反代 ${stats.meta?.totalStoredEvents || 0} 条`,
                `Read-only scan: ${telMeta.conversationsScanned} Antigravity chats (${telMeta.dbCount} DB) · ${stats.meta?.totalStoredEvents || 0} stored`
              )
            : text(
                `本地存储 data/token-stats.json · 共 ${stats.meta?.totalStoredEvents || 0} 条记录`,
                `Local data/token-stats.json · ${stats.meta?.totalStoredEvents || 0} records`
              ))
        : text(
            `本地缓存模式 · 共 ${stats.meta?.totalStoredEvents || 0} 条记录`,
            `Local cache mode · ${stats.meta?.totalStoredEvents || 0} records`
          )
    );

    const actions = document.createElement('div');
    actions.className = 'agy-tstats-actions';

    if (confirmResetOpen) {
      const confirmBar = document.createElement('div');
      confirmBar.className = 'agy-tstats-confirm-bar';
      const promptTxt = document.createElement('span');
      promptTxt.textContent = telemetryActive
        ? text('清空本地记录？（仅清 data/token-stats.json，不改动官方会话库）', 'Clear local log? (data/token-stats.json only; official DB untouched)')
        : activeSource === 'all'
          ? text('确认清空全部统计数据？', 'Reset ALL token stats?')
          : text(`确认清空「${sourceDisplayName(activeSource)}」数据？`, `Reset ${sourceDisplayName(activeSource)} stats?`);
      const yesBtn = document.createElement('button');
      yesBtn.type = 'button';
      yesBtn.id = 'agy-tstats-confirm-reset-btn';
      yesBtn.className = 'agy-tstats-btn danger-solid';
      yesBtn.textContent = text('确认清空', 'Confirm Reset');
      yesBtn.onclick = () => reset(activeSource);
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.id = 'agy-tstats-cancel-reset-btn';
      cancelBtn.className = 'agy-tstats-btn';
      cancelBtn.textContent = text('取消', 'Cancel');
      cancelBtn.onclick = () => { confirmResetOpen = false; renderModal(); };
      confirmBar.append(promptTxt, yesBtn, cancelBtn);
      actions.appendChild(confirmBar);
    } else {
      const importInput = document.createElement('input');
      importInput.type = 'file';
      importInput.accept = '.json,application/json';
      importInput.style.display = 'none';
      importInput.onchange = async () => {
        const file = importInput.files?.[0];
        if (!file) return;
        try {
          const content = await file.text();
          await importJsonText(content);
        } finally {
          importInput.value = '';
        }
      };

      const importBtn = document.createElement('button');
      importBtn.type = 'button';
      importBtn.id = 'agy-tstats-import-btn';
      importBtn.className = 'agy-tstats-btn';
      importBtn.textContent = text('导入 JSON', 'Import JSON');
      importBtn.onclick = () => importInput.click();

      const csvBtn = document.createElement('button');
      csvBtn.type = 'button';
      csvBtn.id = 'agy-tstats-export-csv-btn';
      csvBtn.className = 'agy-tstats-btn';
      csvBtn.textContent = text('导出 CSV', 'Export CSV');
      csvBtn.onclick = exportCsv;

      const jsonBtn = document.createElement('button');
      jsonBtn.type = 'button';
      jsonBtn.id = 'agy-tstats-export-json-btn';
      jsonBtn.className = 'agy-tstats-btn';
      jsonBtn.textContent = text('导出 JSON', 'Export JSON');
      jsonBtn.onclick = exportJson;

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.id = 'agy-tstats-reset-btn';
      resetBtn.className = 'agy-tstats-btn danger';
      resetBtn.textContent = text('清空重置', 'Reset');
      resetBtn.onclick = () => { confirmResetOpen = true; renderModal(); };

      actions.append(importInput, importBtn, csvBtn, jsonBtn, resetBtn);
    }

    foot.append(statusEl, actions);
    modal.append(head, filters, body, foot);
  }

  function isOpen() {
    return Boolean(document.getElementById('agy-token-stats-backdrop'));
  }

  function setFilter({ range, source } = {}) {
    let changed = false;
    if (range && VALID_RANGES.includes(range) && range !== activeRange) {
      activeRange = range;
      changed = true;
    }
    if (source !== undefined) {
      const nextSrc = source === 'all' ? 'all' : normalizeSource(source);
      if (nextSrc !== activeSource) {
        activeSource = nextSrc;
        changed = true;
      }
    }
    confirmResetOpen = false;
    if (changed) {
      if (isOpen()) renderModal();
      refresh();
    }
  }

  function close() {
    confirmResetOpen = false;
    hideTooltip();
    tooltipEl = null;
    document.getElementById('agy-token-stats-backdrop')?.remove();
    returnFocus?.focus?.();
    returnFocus = null;
  }

  function open(options = {}) {
    if (disposed) return;
    if (options.range && VALID_RANGES.includes(options.range)) activeRange = options.range;
    if (options.source) activeSource = options.source === 'all' ? 'all' : normalizeSource(options.source);
    confirmResetOpen = false;

    if (!document.getElementById('agy-token-stats-backdrop')) {
      returnFocus = document.activeElement;
      const backdrop = document.createElement('div');
      backdrop.id = 'agy-token-stats-backdrop';
      backdrop.setAttribute(SKIP_I18N_ATTR, 'true');
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) close();
      });
      document.body.appendChild(backdrop);
    }
    renderModal();
    document.getElementById('agy-tstats-close-btn')?.focus?.();
    refresh();
  }

  // ---------- 侧边栏快捷入口（不与其他套件按钮争抢位置） ----------
  function updateSidebarBadge(stats) {
    const badge = document.getElementById('agy-tstats-sidebar-badge');
    if (!badge) return;
    const todayTotal = stats?.windows?.today?.totalTokens || 0;
    if (todayTotal > 0) {
      badge.textContent = formatCompact(todayTotal);
      badge.style.display = '';
      badge.title = text(`今日已消耗 ${formatExact(todayTotal)} tokens`, `Today: ${formatExact(todayTotal)} tokens`);
    } else {
      badge.textContent = '';
      badge.style.display = 'none';
    }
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

  function mountSidebarEntry(forceBadge = false) {
    if (disposed) return;
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
    if (window.__agySuiteSettings?.tokenStats === false) {
      document.getElementById('agy-tstats-sidebar-btn')?.remove();
      lastSidebarLang = null;
      return;
    }
    const rawAnchor =
      document.getElementById('agy-rp-sidebar-btn') ||
      document.getElementById('agy-ms-usage') ||
      document.querySelector('[data-agy-custom-api-nav="1"]') ||
      document.getElementById('agy-suite-sidebar-button') ||
      document.querySelector('a[href="/customizations"]');
    const anchor = rawAnchor ? resolveSidebarAnchorRow(rawAnchor) : null;
    if (!anchor?.parentElement) return;

    const cnNow = isCn();
    let btn = document.getElementById('agy-tstats-sidebar-btn');
    const newlyCreated = !btn;
    if (!newlyCreated && btn.isConnected && anchor.nextElementSibling === btn && lastSidebarLang === cnNow) {
      if (forceBadge) updateSidebarBadge(getSummary());
      return;
    }
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'agy-tstats-sidebar-btn';
      btn.type = 'button';
      btn.setAttribute(SKIP_I18N_ATTR, 'true');
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.innerHTML =
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6" rx="0.8"/><rect x="12.5" y="7" width="3" height="11" rx="0.8"/><rect x="18" y="4" width="3" height="14" rx="0.8"/></svg><span class="agy-tstats-sb-label"></span><span id="agy-tstats-sidebar-badge" style="display:none"></span>';
      btn.onclick = () => open();
    }
    const label = text('Token 统计', 'Token Stats');
    const lblEl = btn.querySelector('.agy-tstats-sb-label');
    if (lblEl && lblEl.textContent !== label) lblEl.textContent = label;
    if (anchor.nextElementSibling !== btn) anchor.after(btn);
    lastSidebarLang = cnNow;
    updateSidebarBadge(getSummary());
  }

  function scheduleMountSidebar() {
    if (disposed || mountTimer) return;
    mountTimer = setTimeout(() => {
      mountTimer = null;
      mountSidebarEntry();
    }, 120);
  }

  // ---------- 全局事件监听 ----------
  const HIGHER_OVERLAY_SELECTOR = [
    '#agy-command-palette-backdrop',
    '#agy-mermaid-lightbox',
    '.agy-ms-image-preview-overlay',
    '#agy-token-speed-popover',
    '#agy-account-menu',
    '#agy-network-doctor-backdrop',
    '#agy-notifier-backdrop',
    '#agy-history-backdrop',
    '#agy-pinboard-backdrop',
    '#agy-context-health-backdrop',
    '#agy-prompt-vault-backdrop',
    '.agy-ms-modal-backdrop'
  ].join(', ');

  function hasHigherOverlayOpen() {
    return Boolean(document.querySelector(HIGHER_OVERLAY_SELECTOR));
  }

  function onKeyDown(e) {
    if (disposed) return;
    if (e.key === 'Escape' && isOpen()) {
      if (hasHigherOverlayOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      if (confirmResetOpen) {
        confirmResetOpen = false;
        renderModal();
      } else {
        close();
      }
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 't' || e.code === 'KeyT')) {
      if (window.__agySuiteSettings?.tokenStats === false) return;
      e.preventDefault();
      if (isOpen()) close();
      else open();
    }
  }

  function onSettingsUpdated() {
    if (disposed) return;
    if (window.__agySuiteSettings?.tokenStats === false) {
      close();
    }
    mountSidebarEntry();
    if (isOpen()) renderModal();
  }

  function onTurnRecordedEvent(e) {
    if (disposed || !e?.detail) return;
    recordTurn(e.detail);
  }

  function onResize() {
    hideTooltip();
  }

  const observer = new MutationObserver(mutations => {
    if (disposed) return;
    for (const m of mutations) {
      if (m.target?.closest?.('#agy-token-stats-backdrop, #agy-tstats-sidebar-btn, #agy-token-stats-toast')) continue;
      scheduleMountSidebar();
      break;
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('agy-suite-settings-updated', onSettingsUpdated);
  window.addEventListener('agy-token-turn-recorded', onTurnRecordedEvent);
  window.addEventListener('resize', onResize);

  mountSidebarEntry();
  refresh();

  const api = {
    open,
    close,
    refresh,
    recordTurn,
    getSummary,
    isOpen,
    setFilter,
    exportCsv,
    exportJson,
    reset
  };
  window.__agyTokenStats = api;

  window.__agyTokenStatsCleanup = () => {
    disposed = true;
    clearTimeout(mountTimer);
    clearTimeout(noticeTimer);
    clearTimeout(toastTimer);
    mountTimer = null;
    noticeTimer = null;
    toastTimer = null;
    observer.disconnect();
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('agy-suite-settings-updated', onSettingsUpdated);
    window.removeEventListener('agy-token-turn-recorded', onTurnRecordedEvent);
    window.removeEventListener('resize', onResize);
    close();
    document.querySelectorAll('#agy-tstats-sidebar-btn, #agy-token-stats-toast, #agy-token-stats-backdrop').forEach(el => el.remove());
    style.remove();
    if (window.__agyTokenStats === api) delete window.__agyTokenStats;
  };
})();
