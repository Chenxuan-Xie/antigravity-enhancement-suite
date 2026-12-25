/**
 * Antigravity 上下文健康与 KV Cache 透视镜 + Rules/MCP 瘦身诊断（前端面板与微胶囊）
 * -------------------------------------------------------------------------------
 * - 遵循 Claude 暖白羊皮纸 / 暖炭黑双主题美学，完美支持中英文双语热切换
 * - 全部挂载节点与样式统一标注 data-ag-localization-skip="true"
 * - 仅在打开面板或对话轮次结束事件时按需增量请求 127.0.0.1:19823/api/suite/context-health（平时 0 轮询 CPU）
 * - 展示上下文占用水位条、KV Cache 命中率趋势 SVG 与断崖归零告警、Rules/MCP/Skills 体积分布及 .antigravityignore 一键模板生成
 * - 暴露 window.__agyContextHealth 与 window.__agyContextHealthCleanup（关闭 0 残留）
 */
(() => {
  window.__agyContextHealthCleanup?.();

  const API_BASE = 'http://127.0.0.1:19823/api/suite/context-health';
  const SKIP_I18N_ATTR = 'data-ag-localization-skip';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let disposed = false;
  let report = null;
  let mockReportOverride = null;
  let selectedConvId = 'auto';
  let workspacePath = '';
  let refreshSeq = 0;
  let lastContextKey = '';
  let dataVersion = 0;
  let activeBloatTab = 'rules'; // 'rules' | 'mcp' | 'skills'
  let selectedIgnorePatterns = new Set();
  let ignoreInitializedFor = '';
  let statusNotice = '';
  let statusError = false;
  let returnFocus = null;
  let mountTimer = null;
  let noticeTimer = null;
  let toastTimer = null;
  let cacheTooltipEl = null;

  const isCn = () => window.__agySuiteSettings?.i18n !== false;
  const text = (cn, en) => (isCn() ? cn : en);

  // ---------- 样式注入（Claude 暖白 / 暖炭黑双主题） ----------
  document.querySelectorAll('#agy-context-health-style').forEach(el => el.remove());
  const style = document.createElement('style');
  style.id = 'agy-context-health-style';
  style.setAttribute(SKIP_I18N_ATTR, 'true');
  style.textContent = `
    body button.agy-ch-pill[data-agy-context-health="true"] {
      display: inline-flex !important; align-items: center !important; gap: 5px !important;
      flex: 0 0 auto !important; height: 24px !important; min-height: 24px !important;
      width: auto !important; max-width: 178px !important; margin: 0 2px !important; padding: 0 9px !important;
      border-radius: 999px !important;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.22)) !important;
      background: rgba(128, 128, 128, 0.06) !important;
      color: var(--muted-foreground, #6E6A61) !important;
      font: 500 11px/1 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
      font-variant-numeric: tabular-nums !important; white-space: nowrap !important;
      cursor: pointer !important; user-select: none !important; vertical-align: middle !important;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease !important;
    }
    body.theme-dark button.agy-ch-pill[data-agy-context-health="true"],
    html.dark button.agy-ch-pill[data-agy-context-health="true"] {
      background: rgba(255, 255, 255, 0.05) !important;
      color: #B4AFA6 !important;
      border-color: rgba(236, 233, 226, 0.14) !important;
    }
    body button.agy-ch-pill[data-agy-context-health="true"]:hover,
    body button.agy-ch-pill[data-agy-context-health="true"]:focus-visible {
      background: rgba(217, 119, 87, 0.1) !important;
      border-color: rgba(217, 119, 87, 0.45) !important;
      color: #D97757 !important; outline: none !important;
    }
    body button.agy-ch-pill[data-alert="true"] {
      background: rgba(197, 66, 56, 0.12) !important;
      border-color: rgba(197, 66, 56, 0.48) !important;
      color: #B53930 !important; font-weight: 600 !important;
    }
    body.theme-dark button.agy-ch-pill[data-alert="true"],
    html.dark button.agy-ch-pill[data-alert="true"] {
      background: rgba(232, 106, 96, 0.18) !important;
      border-color: rgba(232, 106, 96, 0.5) !important;
      color: #F39B93 !important;
    }
    .agy-ch-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; background: #9A958C; }
    .agy-ch-pill[data-health="healthy"] .agy-ch-dot { background: #2E7D47; }
    .agy-ch-pill[data-health="warning"] .agy-ch-dot { background: #C47D18; }
    .agy-ch-pill[data-health="critical"] .agy-ch-dot { background: #C94038; }
    .agy-ch-pill-text { overflow: hidden; text-overflow: ellipsis; }

    #agy-context-health-backdrop {
      position: fixed !important; inset: 0 !important; z-index: 10025 !important;
      background: var(--scrim, rgba(15, 14, 13, 0.44)) !important;
      backdrop-filter: blur(4px);
      display: flex !important; align-items: center !important; justify-content: center !important;
      padding: 18px !important; box-sizing: border-box !important;
    }
    #agy-context-health-modal {
      --ch-bg: var(--agy-bg-primary, var(--background, #FAF9F5));
      --ch-surface: var(--card, #FFFFFF);
      --ch-subtle: var(--sidebar, #F0EEE6);
      --ch-fg: var(--agy-text-primary, var(--foreground, #141413));
      --ch-muted: var(--muted-foreground, #6E6A61);
      --ch-border: var(--border, rgba(20, 20, 19, 0.11));
      --ch-accent: #D97757;
      --ch-accent-soft: rgba(217, 119, 87, 0.12);
      --ch-ok: #256D3D;
      --ch-ok-bg: rgba(46, 125, 71, 0.12);
      --ch-warn: #9D600B;
      --ch-warn-bg: rgba(184, 115, 20, 0.13);
      --ch-crit: #BA362D;
      --ch-crit-bg: rgba(197, 66, 56, 0.12);
      --ch-info: #36648B;
      --ch-info-bg: rgba(74, 123, 167, 0.12);
      --ch-grid: rgba(20, 20, 19, 0.08);
      --ch-sb-thumb: rgba(20, 20, 19, 0.18);
      --ch-sb-thumb-hover: rgba(20, 20, 19, 0.32);

      color-scheme: light;
      position: relative !important;
      width: min(900px, 100%) !important;
      max-height: min(856px, calc(100vh - 28px)) !important;
      display: flex !important; flex-direction: column !important;
      border-radius: 20px !important;
      border: 1px solid var(--ch-border) !important;
      background: var(--ch-bg) !important;
      color: var(--ch-fg) !important;
      box-shadow: 0 28px 92px rgba(0, 0, 0, 0.24) !important;
      font: 13px/1.48 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", sans-serif !important;
      font-variant-numeric: tabular-nums;
      overflow: hidden !important;
      box-sizing: border-box !important;
      animation: agyChPop 0.17s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    body.theme-dark #agy-context-health-modal, html.dark #agy-context-health-modal,
    html.theme-dark #agy-context-health-modal, body.dark #agy-context-health-modal,
    :root.dark #agy-context-health-modal {
      color-scheme: dark;
      --ch-bg: #201F1D;
      --ch-surface: #282724;
      --ch-subtle: #181716;
      --ch-fg: #ECE9E2;
      --ch-muted: #A39F96;
      --ch-border: rgba(236, 233, 226, 0.12);
      --ch-accent: #E28263;
      --ch-accent-soft: rgba(226, 130, 99, 0.17);
      --ch-ok: #76D395;
      --ch-ok-bg: rgba(91, 192, 126, 0.16);
      --ch-warn: #F0BC5E;
      --ch-warn-bg: rgba(223, 160, 58, 0.16);
      --ch-crit: #F28B82;
      --ch-crit-bg: rgba(232, 106, 96, 0.17);
      --ch-info: #8DC0EB;
      --ch-info-bg: rgba(115, 168, 217, 0.16);
      --ch-grid: rgba(236, 233, 226, 0.085);
      --ch-sb-thumb: rgba(236, 233, 226, 0.2);
      --ch-sb-thumb-hover: rgba(236, 233, 226, 0.35);
      box-shadow: 0 32px 104px rgba(0, 0, 0, 0.65) !important;
    }
    #agy-context-health-modal * { box-sizing: border-box; }
    #agy-context-health-modal .agy-ch-body,
    #agy-context-health-modal .agy-ch-list,
    #agy-context-health-modal .agy-ch-ignore-list,
    #agy-context-health-modal .agy-ch-code {
      scrollbar-width: thin;
      scrollbar-color: var(--ch-sb-thumb) transparent;
    }
    #agy-context-health-modal .agy-ch-body::-webkit-scrollbar,
    #agy-context-health-modal .agy-ch-list::-webkit-scrollbar,
    #agy-context-health-modal .agy-ch-ignore-list::-webkit-scrollbar,
    #agy-context-health-modal .agy-ch-code::-webkit-scrollbar {
      width: 6px; height: 6px;
    }
    #agy-context-health-modal .agy-ch-body::-webkit-scrollbar-track,
    #agy-context-health-modal .agy-ch-list::-webkit-scrollbar-track,
    #agy-context-health-modal .agy-ch-ignore-list::-webkit-scrollbar-track,
    #agy-context-health-modal .agy-ch-code::-webkit-scrollbar-track {
      background: transparent;
    }
    #agy-context-health-modal .agy-ch-body::-webkit-scrollbar-thumb,
    #agy-context-health-modal .agy-ch-list::-webkit-scrollbar-thumb,
    #agy-context-health-modal .agy-ch-ignore-list::-webkit-scrollbar-thumb,
    #agy-context-health-modal .agy-ch-code::-webkit-scrollbar-thumb {
      background: var(--ch-sb-thumb); border-radius: 999px;
    }
    #agy-context-health-modal .agy-ch-body::-webkit-scrollbar-thumb:hover,
    #agy-context-health-modal .agy-ch-list::-webkit-scrollbar-thumb:hover,
    #agy-context-health-modal .agy-ch-ignore-list::-webkit-scrollbar-thumb:hover,
    #agy-context-health-modal .agy-ch-code::-webkit-scrollbar-thumb:hover {
      background: var(--ch-sb-thumb-hover);
    }
    @keyframes agyChPop {
      from { opacity: 0; transform: translateY(7px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .agy-ch-head {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 13px 20px 10px; border-bottom: 1px solid var(--ch-border); flex-shrink: 0;
    }
    .agy-ch-title-wrap { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .agy-ch-logo {
      width: 36px; height: 36px; border-radius: 11px; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      background: var(--ch-accent-soft); color: var(--ch-accent);
      border: 1px solid rgba(217, 119, 87, 0.24);
    }
    .agy-ch-title { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -0.02em; }
    .agy-ch-sub { margin: 2px 0 0; font-size: 11.5px; color: var(--ch-muted); }
    .agy-ch-head-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .agy-ch-select, .agy-ch-input {
      border: 1px solid var(--ch-border); border-radius: 8px; padding: 5px 9px;
      background: var(--ch-surface); color: var(--ch-fg); font: 12px system-ui, sans-serif; outline: none;
    }
    .agy-ch-select:focus, .agy-ch-input:focus { border-color: var(--ch-accent); }
    .agy-ch-select option { background: var(--ch-surface); color: var(--ch-fg); }
    .agy-ch-icon-btn {
      width: 31px; height: 31px; border-radius: 9px; border: 1px solid var(--ch-border);
      background: transparent; color: var(--ch-fg); cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; font-size: 16px; transition: all 0.14s ease;
    }
    .agy-ch-icon-btn:hover, .agy-ch-icon-btn:focus-visible {
      border-color: var(--ch-accent); color: var(--ch-accent); background: var(--ch-accent-soft); outline: none;
    }

    .agy-ch-body {
      flex: 1 1 auto; min-height: 0; overflow-y: auto;
      padding: 12px 20px 14px; display: flex; flex-direction: column; gap: 10px;
    }
    .agy-ch-card {
      padding: 12px 14px; border-radius: 14px;
      border: 1px solid var(--ch-border); background: var(--ch-surface);
      display: flex; flex-direction: column; gap: 8px; min-width: 0;
    }
    .agy-ch-card-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .agy-ch-card-title { margin: 0; font-size: 13.5px; font-weight: 700; display: flex; align-items: center; gap: 7px; }
    .agy-ch-badge {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600;
    }
    .agy-ch-badge[data-tone="healthy"] { background: var(--ch-ok-bg); color: var(--ch-ok); }
    .agy-ch-badge[data-tone="warning"] { background: var(--ch-warn-bg); color: var(--ch-warn); }
    .agy-ch-badge[data-tone="critical"] { background: var(--ch-crit-bg); color: var(--ch-crit); }
    .agy-ch-badge[data-tone="info"] { background: var(--ch-info-bg); color: var(--ch-info); }

    .agy-ch-meter-top {
      display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .agy-ch-meter-big { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .agy-ch-meter-meta { font-size: 11.5px; color: var(--ch-muted); }
    .agy-ch-progress-wrap { position: relative; width: 100%; height: 12px; border-radius: 999px; background: var(--ch-grid); overflow: hidden; display: flex; }
    .agy-ch-prog-cached { height: 100%; background: var(--ch-ok); transition: width 0.25s ease; }
    .agy-ch-prog-fresh { height: 100%; background: var(--ch-accent); transition: width 0.25s ease; }
    .agy-ch-tick { position: absolute; top: 0; bottom: 0; width: 1.5px; background: var(--ch-bg); opacity: 0.7; pointer-events: none; }
    .agy-ch-meter-legend {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      font-size: 11px; color: var(--ch-muted);
    }
    .agy-ch-legend-group { display: inline-flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .agy-ch-swatch { width: 8px; height: 8px; border-radius: 2px; display: inline-block; margin-right: 4px; vertical-align: middle; }

    .agy-ch-alert {
      padding: 10px 13px; border-radius: 11px; font-size: 12px; line-height: 1.5;
      border: 1px solid transparent; display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
    }
    .agy-ch-alert[data-tone="critical"] { background: var(--ch-crit-bg); border-color: rgba(197, 66, 56, 0.35); color: var(--ch-crit); }
    .agy-ch-alert[data-tone="warning"] { background: var(--ch-warn-bg); border-color: rgba(184, 115, 20, 0.35); color: var(--ch-warn); }

    .agy-ch-cache-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
    .agy-ch-mini-kpi {
      padding: 9px 11px; border-radius: 11px; border: 1px solid var(--ch-border); background: var(--ch-bg);
      display: flex; flex-direction: column; gap: 2px;
    }
    .agy-ch-mini-k { font-size: 10.5px; color: var(--ch-muted); }
    .agy-ch-mini-v { font-size: 16px; font-weight: 700; }

    .agy-ch-spark-wrap { position: relative; width: 100%; min-height: 92px; }
    .agy-ch-spark-svg { width: 100%; height: auto; display: block; overflow: visible; }
    .agy-ch-spark-tt {
      position: absolute; z-index: 20; pointer-events: none;
      padding: 7px 10px; border-radius: 9px; background: var(--ch-bg); color: var(--ch-fg);
      border: 1px solid rgba(217, 119, 87, 0.4); box-shadow: 0 10px 26px rgba(0, 0, 0, 0.22);
      font-size: 11px; line-height: 1.45; min-width: 170px;
    }

    .agy-ch-two-col { display: grid; grid-template-columns: 1.15fr 1fr; gap: 12px; min-width: 0; }
    .agy-ch-tabs { display: inline-flex; gap: 4px; padding: 3px; border-radius: 9px; background: var(--ch-subtle); border: 1px solid var(--ch-border); }
    .agy-ch-tab {
      border: 0; background: transparent; color: var(--ch-muted); padding: 4px 9px; border-radius: 6px;
      font: 500 11.5px system-ui, sans-serif; cursor: pointer; transition: all 0.14s ease;
    }
    .agy-ch-tab[aria-selected="true"] { background: var(--ch-accent); color: #FFFFFF; font-weight: 600; }

    .agy-ch-list { display: flex; flex-direction: column; gap: 6px; max-height: 205px; overflow-y: auto; padding-right: 2px; }
    .agy-ch-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 7px 10px; border-radius: 9px; border: 1px solid var(--ch-border); background: var(--ch-bg);
      font-size: 12px;
    }
    .agy-ch-row-main { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 1px; }
    .agy-ch-row-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; align-items: center; gap: 6px; }
    .agy-ch-row-path { font-size: 10.5px; color: var(--ch-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .agy-ch-row-val { font-size: 11.5px; font-weight: 600; text-align: right; flex-shrink: 0; white-space: nowrap; }

    .agy-ch-ignore-list { display: flex; flex-wrap: wrap; gap: 6px; max-height: 104px; overflow-y: auto; }
    .agy-ch-ignore-chip {
      display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 8px;
      border: 1px solid var(--ch-border); background: var(--ch-bg); font-size: 11px; cursor: pointer;
    }
    .agy-ch-ignore-chip input { margin: 0; accent-color: var(--ch-accent); cursor: pointer; }
    .agy-ch-code {
      margin: 0; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--ch-border);
      background: var(--ch-subtle); color: var(--ch-fg);
      font: 11px/1.45 ui-monospace, Consolas, monospace; max-height: 110px; overflow: auto;
      white-space: pre-wrap; word-break: break-word;
    }

    .agy-ch-recs { display: flex; flex-direction: column; gap: 7px; }
    .agy-ch-rec-item {
      padding: 9px 12px; border-radius: 10px; border: 1px solid var(--ch-border); background: var(--ch-bg);
      display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
    }
    .agy-ch-rec-title { font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
    .agy-ch-rec-detail { font-size: 11px; color: var(--ch-muted); margin-top: 3px; line-height: 1.45; }

    .agy-ch-btn {
      padding: 6px 11px; border-radius: 8px; border: 1px solid var(--ch-border);
      background: var(--ch-surface); color: var(--ch-fg);
      font: 500 11.5px/1.2 system-ui, sans-serif; cursor: pointer; white-space: nowrap; transition: all 0.14s ease;
    }
    .agy-ch-btn:hover:not(:disabled), .agy-ch-btn:focus-visible { border-color: var(--ch-accent); color: var(--ch-accent); outline: none; }
    .agy-ch-btn.primary { background: var(--ch-accent); border-color: var(--ch-accent); color: #FFFFFF; font-weight: 600; }
    .agy-ch-btn.primary:hover:not(:disabled) { opacity: 0.92; color: #FFFFFF; }
    .agy-ch-btn:disabled { opacity: 0.45; cursor: default; }

    .agy-ch-foot {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 11px 22px; border-top: 1px solid var(--ch-border); background: var(--ch-subtle); flex-shrink: 0;
    }
    .agy-ch-status { font-size: 11.5px; color: var(--ch-muted); }
    .agy-ch-status[data-error="true"] { color: var(--ch-crit); font-weight: 600; }
    .agy-ch-empty { padding: 18px 10px; text-align: center; font-size: 11.5px; color: var(--ch-muted); }

    #agy-context-health-toast {
      position: fixed; right: 20px; bottom: 26px; z-index: 10060;
      padding: 9px 14px; border-radius: 999px;
      background: #232220; color: #ECE9E2; border: 1px solid rgba(217, 119, 87, 0.45);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28); font: 500 12px system-ui, sans-serif;
    }

    @media (max-width: 1180px) {
      body button.agy-ch-pill[data-agy-context-health="true"] {
        flex: 0 1 auto !important;
        min-width: 0 !important;
        max-width: 108px !important;
        padding: 0 7px !important;
        gap: 4px !important;
      }
    }
    @media (max-width: 740px) {
      .agy-ch-two-col { grid-template-columns: 1fr; }
      .agy-ch-cache-kpis { grid-template-columns: 1fr; }
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  // ---------- 工具函数 ----------
  function formatCompact(n) {
    const num = Number(n) || 0;
    if (num >= 1e6) return `${(num / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
    if (num >= 1e4) return `${(num / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
    if (num >= 1e3) return `${(num / 1e3).toFixed(2).replace(/\.?0+$/, '')}K`;
    return String(Math.round(num));
  }

  function formatExact(n) {
    return (Number(n) || 0).toLocaleString(isCn() ? 'zh-CN' : 'en-US');
  }

  function formatBytes(b) {
    const num = Number(b) || 0;
    if (num >= 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
    if (num >= 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${num} B`;
  }

  function estimateTokensDom(str) {
    const s = String(str || '');
    if (!s) return 0;
    let cjk = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if ((c >= 0x4E00 && c <= 0x9FFF) || (c >= 0x3000 && c <= 0x30FF)) cjk++;
    }
    return Math.max(1, Math.round(cjk * 0.68 + (s.length - cjk) * 0.27));
  }

  function detectActiveConversationId() {
    if (location.pathname === '/' || !location.pathname) return 'home';
    const match = location.pathname.match(/\/c\/([^/?#]+)/);
    return match?.[1] || document.querySelector('[data-testid="conversation-view"][data-cascade-id]')?.getAttribute('data-cascade-id') || 'auto';
  }

  function currentModel(cid) {
    const api = window.__AGY_MODEL_SWITCHER;
    const state = api?.getState?.();
    const liveId = cid === 'home' ? api?.getActiveConversationId?.() : cid;
    if (state?.activeMode === 'custom' && state.bridge?.conversationId === liveId) {
      const active = state.models?.find(m => m.id === state.activeModelId);
      if (active) return { model: active.modelId, contextWindow: active.contextWindow };
    }
    // Native display names may be localized. Prefer transcript metadata.
    return {};
  }

  function activeContextKey() {
    const cid = detectActiveConversationId();
    return JSON.stringify([cid, currentModel(cid)]);
  }

  function estimateFallbackDomTokens() {
    const nodes = document.querySelectorAll('[data-testid="user-input-step"], [data-testid="planner-response-text"], [data-testid="agent-response"]');
    let chars = '';
    for (const el of nodes) {
      if (el.closest('#agy-context-health-backdrop, #agy-token-stats-backdrop, #agy-suite-backdrop')) continue;
      chars += (el.textContent || '') + '\n';
    }
    return chars.trim() ? estimateTokensDom(chars) : 0;
  }

  function buildOfflineFallbackReport() {
    const live = selectedConvId === 'auto';
    const convId = live ? detectActiveConversationId() : selectedConvId;
    const active = live ? currentModel(convId) : {};
    const estTokens = live && convId !== 'home' ? estimateFallbackDomTokens() : 0;
    const win = active.contextWindow || 200000;
    const pct = Math.round(Math.min(100, (estTokens / win) * 100) * 10) / 10;
    const defaultPatterns = [
      { pattern: 'node_modules/', reasonZh: '前端依赖目录', reasonEn: 'JS dependencies', detectedInWorkspace: false },
      { pattern: '.git/', reasonZh: 'Git 内部对象库', reasonEn: 'Git internal store', detectedInWorkspace: false },
      { pattern: 'dist/', reasonZh: '构建产物目录', reasonEn: 'Build output', detectedInWorkspace: false },
      { pattern: '.venv/', reasonZh: 'Python 虚拟环境', reasonEn: 'Python virtualenv', detectedInWorkspace: false },
      { pattern: '*.log', reasonZh: '运行日志', reasonEn: 'Log files', detectedInWorkspace: false },
      { pattern: '*.min.js', reasonZh: '压缩脚本', reasonEn: 'Minified JS', detectedInWorkspace: false },
      { pattern: '*.map', reasonZh: 'SourceMap 文件', reasonEn: 'SourceMaps', detectedInWorkspace: false }
    ];
    return {
      version: 1,
      generatedAt: Date.now(),
      offlineFallback: true,
      context: {
        convId,
        transcriptFound: false,
        model: active.model || text('本地估算', 'Local Estimate'),
        windowSource: active.contextWindow ? 'configured' : 'estimated',
        calibrated: false,
        usedTokens: estTokens,
        cachedTokens: 0,
        freshTokens: estTokens,
        lastOutputTokens: 0,
        contextWindow: win,
        remainingTokens: Math.max(0, win - estTokens),
        occupancyPct: pct,
        status: pct >= 80 ? 'critical' : pct >= 60 ? 'warning' : 'healthy'
      },
      cache: {
        status: 'unavailable',
        severity: 'info',
        calibrated: false,
        turnsWithUsage: 0,
        latestHitRate: null,
        warmAvgHitRate: null,
        totalCachedTokens: 0,
        totalFreshInputTokens: estTokens,
        cliffDrop: null,
        history: []
      },
      bloat: {
        rulesPoolLimitTokens: 20000,
        singleRuleLimitBytes: 24576,
        rules: { count: 0, totalBytes: 0, estimatedTokens: 0, poolPct: 0, oversizedCount: 0, items: [] },
        skills: { count: 0, alwaysOnTokens: 0, fullTokens: 0, items: [] },
        mcp: { totalCount: 0, enabledCount: 0, estimatedSchemaTokens: 0, items: [] },
        alwaysOnEstimatedTokens: 0
      },
      ignore: {
        workspaceDetected: false,
        workspaceName: '',
        exists: false,
        existingCount: 0,
        missingRecommended: defaultPatterns,
        templatePreview: '# Antigravity Enhancement Suite\n' + defaultPatterns.map(p => p.pattern).join('\n') + '\n'
      },
      recommendations: [],
      recentConversations: []
    };
  }

  function getReport() {
    return mockReportOverride || report || buildOfflineFallbackReport();
  }

  function showToast(msg) {
    document.getElementById('agy-context-health-toast')?.remove();
    clearTimeout(toastTimer);
    const el = document.createElement('div');
    el.id = 'agy-context-health-toast';
    el.setAttribute('role', 'status');
    el.setAttribute(SKIP_I18N_ATTR, 'true');
    el.textContent = msg;
    document.body.appendChild(el);
    toastTimer = setTimeout(() => el.remove(), 2500);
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

  function syncSelectedIgnorePatterns(rep) {
    const key = `${rep?.ignore?.workspaceName || ''}:${(rep?.ignore?.missingRecommended || []).map(x => x.pattern).join(',')}`;
    if (key === ignoreInitializedFor) return;
    ignoreInitializedFor = key;
    selectedIgnorePatterns = new Set((rep?.ignore?.missingRecommended || []).map(x => x.pattern));
  }

  function buildIgnorePreviewText() {
    const pats = [...selectedIgnorePatterns];
    if (!pats.length) return text('# 请至少勾选一项忽略规则', '# Select at least one pattern');
    return [
      '# Antigravity Suite — .antigravityignore',
      ...pats
    ].join('\n') + '\n';
  }

  // ---------- 后端 API 交互 ----------
  async function refresh(options = {}) {
    if (disposed) return getReport();
    if (mockReportOverride) {
      dataVersion++;
      syncSelectedIgnorePatterns(mockReportOverride);
      renderAllPills();
      if (isOpen()) renderModal();
      return mockReportOverride;
    }
    if (options.convId) selectedConvId = options.convId;
    if (typeof options.workspace === 'string') workspacePath = options.workspace.trim();

    const seq = ++refreshSeq;
    const live = selectedConvId === 'auto';
    const cid = live ? detectActiveConversationId() : selectedConvId;
    const est = live && cid !== 'home' ? estimateFallbackDomTokens() : 0;
    const qs = new URLSearchParams();
    if (live) {
      lastContextKey = activeContextKey();
      const active = currentModel(cid);
      if (active.model) qs.set('model', active.model);
      if (active.contextWindow) qs.set('contextWindow', String(active.contextWindow));
    }
    if (cid && cid !== 'auto') qs.set('convId', cid);
    if (workspacePath) qs.set('workspace', workspacePath);
    if (est > 0) qs.set('fallbackEst', String(est));

    try {
      const res = await fetch(`${API_BASE}?${qs.toString()}`, {
        method: 'GET',
        signal: AbortSignal.timeout(6000)
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.report) throw new Error(data.error || 'Context health unavailable');
      if (disposed || seq !== refreshSeq || (live && cid !== detectActiveConversationId())) return data.report;
      report = data.report;
      dataVersion++;
      syncSelectedIgnorePatterns(report);
      renderAllPills();
      if (isOpen()) renderModal();
      return report;
    } catch {
      if (disposed || seq !== refreshSeq) return getReport();
      const fb = buildOfflineFallbackReport();
      if (!report || report.context?.convId !== cid || live) report = fb;
      dataVersion++;
      syncSelectedIgnorePatterns(report);
      renderAllPills();
      if (isOpen()) renderModal();
      return report;
    }
  }

  async function applyIgnoreTemplate(patternsOverride = null) {
    const patterns = Array.isArray(patternsOverride) ? patternsOverride : [...selectedIgnorePatterns];
    if (!patterns.length) {
      setStatusNotice(text('请至少勾选 1 条推荐忽略规则', 'Select at least 1 ignore pattern'), true);
      return { ok: false };
    }
    if (!workspacePath) {
      setStatusNotice(text('请先在上方填写本地工作区路径，或先点击「复制模板」', 'Enter a local workspace path first, or click Copy Template'), true);
      return { ok: false };
    }
    try {
      const res = await fetch(API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'writeIgnore', workspace: workspacePath, patterns }),
        signal: AbortSignal.timeout(8000)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Write failed');
      setStatusNotice(
        data.addedCount > 0
          ? text(`✓ 已原子追加 ${data.addedCount} 条规则到 .antigravityignore`, `✓ Appended ${data.addedCount} pattern(s) to .antigravityignore`)
          : text('✓ 所选规则已存在于 .antigravityignore 中', '✓ Selected patterns already exist in .antigravityignore')
      );
      showToast(text('✓ .antigravityignore 已更新', '✓ .antigravityignore updated'));
      await refresh();
      return data;
    } catch (err) {
      setStatusNotice(`✗ ${err.message}`, true);
      return { ok: false, error: err.message };
    }
  }

  function insertCompactCommand() {
    const editor = document.querySelector('[data-testid="agent-input-box"] [data-lexical-editor="true"]');
    if (editor) {
      try {
        editor.focus();
        document.execCommand('selectAll', false);
        document.execCommand('insertText', false, '/compact');
        close();
        showToast(text('✓ 已将 /compact 填入输入框，按回车即可压缩上下文', '✓ Inserted /compact into composer — press Enter to run'));
        return true;
      } catch {}
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText('/compact').catch(() => {});
    }
    showToast(text('✓ 已复制 /compact，粘贴到输入框发送即可压缩', '✓ Copied /compact to clipboard'));
    return true;
  }

  // ---------- 原生 SVG KV Cache 命中率趋势图 ----------
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function hideCacheTooltip() {
    if (cacheTooltipEl) cacheTooltipEl.style.display = 'none';
  }

  function showCacheTooltip(wrap, item, xRatio) {
    if (!cacheTooltipEl || !wrap.contains(cacheTooltipEl)) {
      cacheTooltipEl = document.createElement('div');
      cacheTooltipEl.className = 'agy-ch-spark-tt';
      cacheTooltipEl.setAttribute(SKIP_I18N_ATTR, 'true');
      wrap.appendChild(cacheTooltipEl);
    }
    cacheTooltipEl.replaceChildren();
    const lines = [
      `${text('第', 'Turn #')}${item.order}${item.stepIndex !== null ? ` (Step ${item.stepIndex})` : ''}`,
      `${text('缓存命中率', 'Cache Hit')}: ${item.hitRate}%`,
      `${text('命中缓存', 'Cached')}: ${formatExact(item.cacheReadTokens)}`,
      `${text('新输入', 'Fresh')}: ${formatExact(item.freshInputTokens)}`,
      `${text('总上下文', 'Total')}: ${formatExact(item.totalPromptTokens)}`
    ];
    lines.forEach((line, i) => {
      const div = document.createElement('div');
      if (i === 0) { div.style.fontWeight = '700'; div.style.color = 'var(--ch-accent)'; }
      div.textContent = line;
      cacheTooltipEl.appendChild(div);
    });
    cacheTooltipEl.style.display = 'block';
    const wrapW = wrap.clientWidth || 680;
    const ttW = cacheTooltipEl.offsetWidth || 180;
    const left = Math.max(4, Math.min(xRatio * wrapW - ttW / 2, wrapW - ttW - 4));
    cacheTooltipEl.style.left = `${Math.round(left)}px`;
    cacheTooltipEl.style.top = '4px';
  }

  function buildCacheSparkline(history = []) {
    const wrap = document.createElement('div');
    wrap.className = 'agy-ch-spark-wrap';
    if (!history.length) {
      const empty = document.createElement('div');
      empty.className = 'agy-ch-empty';
      empty.textContent = text(
        '尚未读取到 transcript.jsonl 实测缓存记录（首轮对话或无本地会话记录时展示估算模式）。',
        'No transcript.jsonl usage records yet (showing estimate mode).'
      );
      wrap.appendChild(empty);
      return wrap;
    }

    const W = 740;
    const H = 98;
    const padL = 36;
    const padR = 12;
    const padT = 12;
    const padB = 20;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const svg = svgEl('svg', {
      class: 'agy-ch-spark-svg',
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': text('KV Cache 命中率变化趋势图', 'KV Cache hit rate trend chart')
    });

    // 0% / 50% / 100% 网格线
    for (const pct of [0, 50, 100]) {
      const y = padT + plotH * (1 - pct / 100);
      svg.appendChild(svgEl('line', {
        x1: padL, x2: W - padR, y1: y.toFixed(1), y2: y.toFixed(1),
        stroke: 'var(--ch-grid)', 'stroke-dasharray': pct === 0 ? 'none' : '3 3', 'stroke-width': '1'
      }));
      const lbl = svgEl('text', {
        x: padL - 6, y: (y + 3.5).toFixed(1), 'text-anchor': 'end',
        fill: 'var(--ch-muted)', 'font-size': '10'
      });
      lbl.textContent = `${pct}%`;
      svg.appendChild(lbl);
    }

    const n = history.length;
    const colW = plotW / Math.max(1, n);
    const barW = Math.max(8, Math.min(28, colW * 0.56));
    const polyPts = [];

    history.forEach((h, idx) => {
      const cx = padL + idx * colW + colW / 2;
      const barH = Math.max(2, (Math.min(100, h.hitRate) / 100) * plotH);
      const y = padT + plotH - barH;
      polyPts.push(`${cx.toFixed(1)},${y.toFixed(1)}`);

      const color = idx === 0 && h.hitRate === 0
        ? 'var(--ch-info)'
        : h.hitRate >= 70
          ? 'var(--ch-ok)'
          : h.hitRate >= 30
            ? 'var(--ch-warn)'
            : 'var(--ch-crit)';

      svg.appendChild(svgEl('rect', {
        x: (cx - barW / 2).toFixed(1), y: y.toFixed(1),
        width: barW.toFixed(1), height: barH.toFixed(1),
        rx: '3', fill: color, opacity: '0.82'
      }));

      if (n <= 12 || idx === 0 || idx === n - 1 || idx % 3 === 0) {
        const xl = svgEl('text', {
          x: cx.toFixed(1), y: H - 4, 'text-anchor': 'middle',
          fill: 'var(--ch-muted)', 'font-size': '9.5'
        });
        xl.textContent = `#${h.order}`;
        svg.appendChild(xl);
      }

      const hit = svgEl('rect', {
        x: (padL + idx * colW).toFixed(1), y: padT, width: colW.toFixed(1), height: plotH,
        fill: 'transparent', style: 'cursor:pointer', tabindex: '0'
      });
      const onAct = () => showCacheTooltip(wrap, h, cx / W);
      hit.addEventListener('mouseenter', onAct);
      hit.addEventListener('focus', onAct);
      hit.addEventListener('mouseleave', hideCacheTooltip);
      hit.addEventListener('blur', hideCacheTooltip);
      svg.appendChild(hit);
    });

    if (polyPts.length >= 2) {
      svg.appendChild(svgEl('polyline', {
        points: polyPts.join(' '),
        fill: 'none', stroke: 'var(--ch-fg)', 'stroke-width': '1.35', opacity: '0.45',
        'pointer-events': 'none'
      }));
    }

    wrap.appendChild(svg);
    return wrap;
  }

  // ---------- 渲染主抽屉弹窗 ----------
  function renderModal() {
    const backdrop = document.getElementById('agy-context-health-backdrop');
    if (!backdrop) return;
    let modal = document.getElementById('agy-context-health-modal');
    if (!modal) {
      modal = document.createElement('section');
      modal.id = 'agy-context-health-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'agy-ch-modal-title');
      modal.setAttribute(SKIP_I18N_ATTR, 'true');
      backdrop.appendChild(modal);
    }

    const rep = getReport();
    syncSelectedIgnorePatterns(rep);
    const ctx = rep.context;
    const cache = rep.cache;
    const bloat = rep.bloat;
    const ignore = rep.ignore;

    modal.replaceChildren();

    // 1. Header
    const head = document.createElement('div');
    head.className = 'agy-ch-head';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'agy-ch-title-wrap';
    const logo = document.createElement('div');
    logo.className = 'agy-ch-logo';
    logo.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>';
    const tBox = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.id = 'agy-ch-modal-title';
    h2.className = 'agy-ch-title';
    h2.textContent = text('上下文健康与 KV Cache 透视镜', 'Context Health & KV Cache Inspector');
    const sub = document.createElement('p');
    sub.className = 'agy-ch-sub';
    sub.textContent = text(
      '只读增量透视 transcript.jsonl 缓存命中与 Rules / MCP / Skills 瘦身诊断 · 绝不读取凭据',
      'Read-only incremental transcript.jsonl cache diagnostics & Rules / MCP / Skills slimming'
    );
    tBox.append(h2, sub);
    titleWrap.append(logo, tBox);

    const headRight = document.createElement('div');
    headRight.className = 'agy-ch-head-right';
    if (Array.isArray(rep.recentConversations) && rep.recentConversations.length > 0) {
      const convSel = document.createElement('select');
      convSel.className = 'agy-ch-select';
      convSel.id = 'agy-ch-conv-select';
      convSel.setAttribute('aria-label', text('选择会话', 'Select conversation'));
      const autoOpt = document.createElement('option');
      autoOpt.value = 'auto';
      autoOpt.textContent = text('当前/最近会话', 'Active / Latest');
      convSel.appendChild(autoOpt);
      for (const c of rep.recentConversations) {
        const opt = document.createElement('option');
        opt.value = c.convId;
        opt.textContent = `${c.convId.slice(0, 12)}… (${formatBytes(c.size)})`;
        convSel.appendChild(opt);
      }
      convSel.value = selectedConvId;
      convSel.onchange = () => refresh({ convId: convSel.value });
      headRight.appendChild(convSel);
    }

    const refBtn = document.createElement('button');
    refBtn.type = 'button';
    refBtn.id = 'agy-ch-refresh-btn';
    refBtn.className = 'agy-ch-icon-btn';
    refBtn.textContent = '↻';
    refBtn.title = text('重新扫描', 'Rescan');
    refBtn.setAttribute('aria-label', text('重新扫描', 'Rescan'));
    refBtn.onclick = () => refresh();

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'agy-ch-close-btn';
    closeBtn.className = 'agy-ch-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.title = text('关闭 (Esc)', 'Close (Esc)');
    closeBtn.setAttribute('aria-label', text('关闭', 'Close'));
    closeBtn.onclick = close;

    headRight.append(refBtn, closeBtn);
    head.append(titleWrap, headRight);

    // 2. Body
    const body = document.createElement('div');
    body.className = 'agy-ch-body';

    // Card 1: 上下文窗口占用水位条
    const ctxCard = document.createElement('div');
    ctxCard.className = 'agy-ch-card';
    ctxCard.dataset.section = 'context-meter';
    const ctxHead = document.createElement('div');
    ctxHead.className = 'agy-ch-card-head';
    const ctxTitle = document.createElement('h3');
    ctxTitle.className = 'agy-ch-card-title';
    ctxTitle.textContent = text('上下文窗口占用率', 'Context Window Occupancy');

    const statusBadge = document.createElement('span');
    statusBadge.className = 'agy-ch-badge';
    statusBadge.dataset.tone = ctx.status;
    statusBadge.textContent = ctx.status === 'critical'
      ? text('告急 >80%', 'Critical >80%')
      : ctx.status === 'warning'
        ? text('偏高 60-80%', 'Elevated 60-80%')
        : text('健康 <60%', 'Healthy <60%');
    ctxTitle.appendChild(statusBadge);

    const calBadge = document.createElement('span');
    calBadge.className = 'agy-ch-badge';
    calBadge.dataset.tone = ctx.calibrated ? 'healthy' : 'warning';
    calBadge.textContent = ctx.calibrated ? text('Transcript 实测', 'Verified Transcript') : text('前端估算', 'Estimated');
    ctxTitle.appendChild(calBadge);

    const compactBtn = document.createElement('button');
    compactBtn.type = 'button';
    compactBtn.id = 'agy-ch-compact-btn';
    compactBtn.className = 'agy-ch-btn' + (ctx.occupancyPct >= 60 ? ' primary' : '');
    compactBtn.textContent = text('🗜️ 填入 /compact 压缩', '🗜️ Insert /compact');
    compactBtn.onclick = insertCompactCommand;
    ctxHead.append(ctxTitle, compactBtn);

    const meterTop = document.createElement('div');
    meterTop.className = 'agy-ch-meter-top';
    const meterBig = document.createElement('div');
    meterBig.className = 'agy-ch-meter-big';
    meterBig.textContent = `${ctx.occupancyPct}%`;
    const meterMeta = document.createElement('div');
    meterMeta.className = 'agy-ch-meter-meta';
    const source = ctx.windowSource === 'configured' ? text('已配置窗口', 'Configured limit') : text('估算窗口', 'Estimated limit');
    meterMeta.textContent = `${formatCompact(ctx.usedTokens)} / ${formatCompact(ctx.contextWindow)} tok · ${ctx.model} · ${source}`;
    meterTop.append(meterBig, meterMeta);

    const progWrap = document.createElement('div');
    progWrap.className = 'agy-ch-progress-wrap';
    const cachedPct = ctx.contextWindow > 0 ? Math.min(100, (ctx.cachedTokens / ctx.contextWindow) * 100) : 0;
    const freshPct = ctx.contextWindow > 0 ? Math.min(100 - cachedPct, (ctx.freshTokens / ctx.contextWindow) * 100) : 0;
    const progCached = document.createElement('div');
    progCached.className = 'agy-ch-prog-cached';
    progCached.style.width = `${cachedPct.toFixed(2)}%`;
    const progFresh = document.createElement('div');
    progFresh.className = 'agy-ch-prog-fresh';
    progFresh.style.width = `${freshPct.toFixed(2)}%`;
    const tick60 = document.createElement('div');
    tick60.className = 'agy-ch-tick';
    tick60.style.left = '60%';
    const tick80 = document.createElement('div');
    tick80.className = 'agy-ch-tick';
    tick80.style.left = '80%';
    progWrap.append(progCached, progFresh, tick60, tick80);

    const meterLegend = document.createElement('div');
    meterLegend.className = 'agy-ch-meter-legend';
    const legGroup = document.createElement('div');
    legGroup.className = 'agy-ch-legend-group';
    const mkLeg = (col, str) => {
      const s = document.createElement('span');
      const sw = document.createElement('span');
      sw.className = 'agy-ch-swatch';
      sw.style.background = col;
      s.append(sw, document.createTextNode(str));
      return s;
    };
    legGroup.append(
      mkLeg('var(--ch-ok)', `${text('命中缓存', 'Cached')} ${formatCompact(ctx.cachedTokens)}`),
      mkLeg('var(--ch-accent)', `${text('新输入', 'Fresh')} ${formatCompact(ctx.freshTokens)}`),
      mkLeg('var(--ch-grid)', `${text('剩余预算', 'Remaining')} ${formatCompact(ctx.remainingTokens)}`)
    );
    const alwaysOnSpan = document.createElement('span');
    alwaysOnSpan.textContent = text(
      `常驻 Rules/MCP 估算 ~${formatCompact(bloat.alwaysOnEstimatedTokens)} tok`,
      `Always-on Rules/MCP ~${formatCompact(bloat.alwaysOnEstimatedTokens)} tok`
    );
    meterLegend.append(legGroup, alwaysOnSpan);
    ctxCard.append(ctxHead, meterTop, progWrap, meterLegend);
    body.appendChild(ctxCard);

    // Card 2: KV Prompt Cache 健康监控 + 异常告警 + Sparkline
    const cacheCard = document.createElement('div');
    cacheCard.className = 'agy-ch-card';
    cacheCard.dataset.section = 'kv-cache';
    const cHead = document.createElement('div');
    cHead.className = 'agy-ch-card-head';
    const cTitle = document.createElement('h3');
    cTitle.className = 'agy-ch-card-title';
    cTitle.textContent = text('KV Prompt Cache 命中健康度', 'KV Prompt Cache Health');
    const cBadge = document.createElement('span');
    cBadge.className = 'agy-ch-badge';
    cBadge.dataset.tone = cache.status === 'cliff_drop'
      ? 'critical'
      : (cache.status === 'low_cache' || cache.status === 'degraded')
        ? 'warning'
        : cache.status === 'healthy'
          ? 'healthy'
          : 'info';
    cBadge.textContent = cache.status === 'cliff_drop'
      ? text('⚠ 缓存断崖跌落', '⚠ Cache Cliff Drop')
      : cache.status === 'low_cache'
        ? text('命中率偏低', 'Low Hit Rate')
        : cache.status === 'degraded'
          ? text('命中率波动', 'Degraded')
          : cache.status === 'cold_start'
            ? text('首轮冷启动', 'Cold Start')
            : cache.status === 'healthy'
              ? text('缓存健康', 'Cache Healthy')
              : text('暂无实测样本', 'No Samples');
    cTitle.appendChild(cBadge);
    const cMeta = document.createElement('span');
    cMeta.className = 'agy-ch-meter-meta';
    cMeta.textContent = text(`已分析 ${cache.turnsWithUsage} 轮模型调用`, `${cache.turnsWithUsage} model turn(s) analyzed`);
    cHead.append(cTitle, cMeta);
    cacheCard.appendChild(cHead);

    if (cache.status === 'cliff_drop' && cache.cliffDrop) {
      const alert = document.createElement('div');
      alert.className = 'agy-ch-alert';
      alert.id = 'agy-ch-cache-alert';
      alert.dataset.tone = 'critical';
      const msg = document.createElement('div');
      msg.textContent = text(
        `⚠ 检测到 KV Cache 断崖跌落：从 ${cache.cliffDrop.previousHitRate}% 骤降至 ${cache.cliffDrop.currentHitRate}%（额外消耗约 ${formatExact(cache.cliffDrop.estimatedExtraFreshTokens)} 新输入 tokens）。建议检查前缀是否变动，或使用 /compact 接力止损配额。`,
        `⚠ KV Cache cliff drop detected: ${cache.cliffDrop.previousHitRate}% → ${cache.cliffDrop.currentHitRate}% (~${formatExact(cache.cliffDrop.estimatedExtraFreshTokens)} extra fresh tokens burned). Consider /compact or starting a fresh handoff.`
      );
      alert.appendChild(msg);
      cacheCard.appendChild(alert);
    } else if (cache.status === 'low_cache') {
      const alert = document.createElement('div');
      alert.className = 'agy-ch-alert';
      alert.dataset.tone = 'warning';
      alert.textContent = text(
        `热轮平均缓存命中率仅 ${cache.warmAvgHitRate}%，可能存在动态系统提示词或频繁切换模型/规则导致前缀失效。`,
        `Warm cache hit average is only ${cache.warmAvgHitRate}%. Check for dynamic rules or frequent model switching.`
      );
      cacheCard.appendChild(alert);
    }

    const kpis = document.createElement('div');
    kpis.className = 'agy-ch-cache-kpis';
    const mkMini = (k, v, col) => {
      const box = document.createElement('div');
      box.className = 'agy-ch-mini-kpi';
      const kEl = document.createElement('span');
      kEl.className = 'agy-ch-mini-k';
      kEl.textContent = k;
      const vEl = document.createElement('span');
      vEl.className = 'agy-ch-mini-v';
      if (col) vEl.style.color = col;
      vEl.textContent = v;
      box.append(kEl, vEl);
      return box;
    };
    kpis.append(
      mkMini(
        text('最新一轮命中率', 'Latest Hit Rate'),
        cache.latestHitRate !== null ? `${cache.latestHitRate}%` : '--',
        cache.status === 'cliff_drop' ? 'var(--ch-crit)' : 'var(--ch-ok)'
      ),
      mkMini(
        text('热轮平均命中率', 'Warm Avg Hit'),
        cache.warmAvgHitRate !== null ? `${cache.warmAvgHitRate}%` : '--',
        null
      ),
      mkMini(
        text('累计缓存复用 Token', 'Cumulative Cached'),
        formatCompact(cache.totalCachedTokens),
        'var(--ch-accent)'
      )
    );
    cacheCard.append(kpis, buildCacheSparkline(cache.history));
    body.appendChild(cacheCard);

    // Card 3 & 4: 两列（左 Rules/MCP/Skills 瘦身，右 .antigravityignore 体检与生成）
    const twoCol = document.createElement('div');
    twoCol.className = 'agy-ch-two-col';

    // 左列：Rules / MCP / Skills
    const bloatCard = document.createElement('div');
    bloatCard.className = 'agy-ch-card';
    bloatCard.dataset.section = 'bloat-audit';
    const bHead = document.createElement('div');
    bHead.className = 'agy-ch-card-head';
    const bTitle = document.createElement('h3');
    bTitle.className = 'agy-ch-card-title';
    bTitle.textContent = text('Rules / MCP / Skills 体积诊断', 'Rules / MCP / Skills Bloat');
    const tabs = document.createElement('div');
    tabs.className = 'agy-ch-tabs';
    tabs.setAttribute('role', 'tablist');
    for (const [id, cn, en, cnt] of [
      ['rules', 'Rules', 'Rules', bloat.rules.count],
      ['mcp', 'MCP', 'MCP', bloat.mcp.enabledCount],
      ['skills', 'Skills', 'Skills', bloat.skills.count]
    ]) {
      const tBtn = document.createElement('button');
      tBtn.type = 'button';
      tBtn.className = 'agy-ch-tab';
      tBtn.setAttribute('role', 'tab');
      tBtn.dataset.bloatTab = id;
      tBtn.setAttribute('aria-selected', String(activeBloatTab === id));
      tBtn.textContent = `${text(cn, en)} (${cnt})`;
      tBtn.onclick = () => { activeBloatTab = id; renderModal(); };
      tabs.appendChild(tBtn);
    }
    bHead.append(bTitle, tabs);
    bloatCard.appendChild(bHead);

    const bMetaLine = document.createElement('div');
    bMetaLine.className = 'agy-ch-meter-meta';
    bMetaLine.textContent = activeBloatTab === 'rules'
      ? text(
          `Rules 总估算 ${formatCompact(bloat.rules.estimatedTokens)} / 20K tok (${bloat.rules.poolPct}%) · 单文件上限 24KB`,
          `Rules ~${formatCompact(bloat.rules.estimatedTokens)} / 20K tok (${bloat.rules.poolPct}%) · 24KB single-file cap`
        )
      : activeBloatTab === 'mcp'
        ? text(
            `已启用 ${bloat.mcp.enabledCount}/${bloat.mcp.totalCount} 个 MCP · 估算工具 Schema 占 ~${formatCompact(bloat.mcp.estimatedSchemaTokens)} tok`,
            `${bloat.mcp.enabledCount}/${bloat.mcp.totalCount} MCP enabled · ~${formatCompact(bloat.mcp.estimatedSchemaTokens)} schema tok`
          )
        : text(
            `共 ${bloat.skills.count} 个 Skills · 常驻头 ~${formatCompact(bloat.skills.alwaysOnTokens)} tok（按需正文共 ${formatCompact(bloat.skills.fullTokens)} tok）`,
            `${bloat.skills.count} Skills · ~${formatCompact(bloat.skills.alwaysOnTokens)} always-on header tok`
          );
    bloatCard.appendChild(bMetaLine);

    const bList = document.createElement('div');
    bList.className = 'agy-ch-list';
    if (activeBloatTab === 'rules') {
      if (!bloat.rules.items.length) {
        const em = document.createElement('div');
        em.className = 'agy-ch-empty';
        em.textContent = text('未检测到常驻 Rules 文件（状态清爽）', 'No always-on Rules files detected');
        bList.appendChild(em);
      } else {
        for (const r of bloat.rules.items) {
          const row = document.createElement('div');
          row.className = 'agy-ch-row';
          const main = document.createElement('div');
          main.className = 'agy-ch-row-main';
          const nm = document.createElement('div');
          nm.className = 'agy-ch-row-name';
          nm.textContent = r.name;
          if (r.oversized) {
            const ov = document.createElement('span');
            ov.className = 'agy-ch-badge';
            ov.dataset.tone = 'critical';
            ov.textContent = text('>24KB 超标', '>24KB');
            nm.appendChild(ov);
          }
          const pt = document.createElement('div');
          pt.className = 'agy-ch-row-path';
          pt.textContent = `${r.scope === 'global' ? text('全局', 'Global') : text('项目', 'Workspace')} · ${r.relPath}`;
          main.append(nm, pt);
          const val = document.createElement('div');
          val.className = 'agy-ch-row-val';
          val.textContent = `~${formatCompact(r.estimatedTokens)} tok · ${formatBytes(r.bytes)}`;
          row.append(main, val);
          bList.appendChild(row);
        }
      }
    } else if (activeBloatTab === 'mcp') {
      if (!bloat.mcp.items.length) {
        const em = document.createElement('div');
        em.className = 'agy-ch-empty';
        em.textContent = text('未检测到 MCP 服务配置', 'No MCP servers detected');
        bList.appendChild(em);
      } else {
        for (const m of bloat.mcp.items) {
          const row = document.createElement('div');
          row.className = 'agy-ch-row';
          const main = document.createElement('div');
          main.className = 'agy-ch-row-main';
          const nm = document.createElement('div');
          nm.className = 'agy-ch-row-name';
          nm.textContent = m.name;
          const stTag = document.createElement('span');
          stTag.className = 'agy-ch-badge';
          stTag.dataset.tone = m.enabled ? 'info' : 'healthy';
          stTag.textContent = m.enabled ? text('已启用', 'Enabled') : text('已禁用', 'Disabled');
          nm.appendChild(stTag);
          const pt = document.createElement('div');
          pt.className = 'agy-ch-row-path';
          pt.textContent = `${m.scope === 'global' ? text('全局', 'Global') : text('项目', 'Workspace')} · ${m.relPath}`;
          main.append(nm, pt);
          const val = document.createElement('div');
          val.className = 'agy-ch-row-val';
          val.textContent = m.enabled ? `~${m.estimatedSchemaTokens} tok` : '0 tok';
          row.append(main, val);
          bList.appendChild(row);
        }
      }
    } else {
      if (!bloat.skills.items.length) {
        const em = document.createElement('div');
        em.className = 'agy-ch-empty';
        em.textContent = text('未检测到自定义 Skills', 'No custom Skills detected');
        bList.appendChild(em);
      } else {
        for (const sk of bloat.skills.items) {
          const row = document.createElement('div');
          row.className = 'agy-ch-row';
          const main = document.createElement('div');
          main.className = 'agy-ch-row-main';
          const nm = document.createElement('div');
          nm.className = 'agy-ch-row-name';
          nm.textContent = sk.name;
          const pt = document.createElement('div');
          pt.className = 'agy-ch-row-path';
          pt.textContent = `${sk.scope === 'global' ? text('全局', 'Global') : text('项目', 'Workspace')} · ${sk.relPath}`;
          main.append(nm, pt);
          const val = document.createElement('div');
          val.className = 'agy-ch-row-val';
          val.textContent = text(
            `头 ~${sk.alwaysOnTokens} / 全 ${formatCompact(sk.fullTokens)}`,
            `Hdr ~${sk.alwaysOnTokens} / Full ${formatCompact(sk.fullTokens)}`
          );
          row.append(main, val);
          bList.appendChild(row);
        }
      }
    }
    bloatCard.appendChild(bList);

    // 右列：.antigravityignore 推荐模板生成器
    const ignCard = document.createElement('div');
    ignCard.className = 'agy-ch-card';
    ignCard.dataset.section = 'ignore-helper';
    const iHead = document.createElement('div');
    iHead.className = 'agy-ch-card-head';
    const iTitle = document.createElement('h3');
    iTitle.className = 'agy-ch-card-title';
    iTitle.textContent = '.antigravityignore';
    const iBadge = document.createElement('span');
    iBadge.className = 'agy-ch-badge';
    iBadge.dataset.tone = ignore.missingRecommended.length === 0 ? 'healthy' : (ignore.exists ? 'info' : 'warning');
    iBadge.textContent = ignore.missingRecommended.length === 0
      ? text('已完备', 'Complete')
      : text(`可补 ${ignore.missingRecommended.length} 项`, `+${ignore.missingRecommended.length} suggested`);
    iTitle.appendChild(iBadge);
    iHead.appendChild(iTitle);
    ignCard.appendChild(iHead);

    // 可选工作区路径输入（用于定位项目 Rules 与一键写入 .antigravityignore）
    const wsRow = document.createElement('div');
    wsRow.style.cssText = 'display:flex;gap:6px;align-items:center;';
    const wsInput = document.createElement('input');
    wsInput.type = 'text';
    wsInput.id = 'agy-ch-workspace-input';
    wsInput.className = 'agy-ch-input';
    wsInput.style.flex = '1';
    wsInput.value = workspacePath;
    wsInput.placeholder = text('可选：输入项目目录路径以体检工作区 Rules/Ignore', 'Optional: local workspace path to scan Rules/Ignore');
    const wsScanBtn = document.createElement('button');
    wsScanBtn.type = 'button';
    wsScanBtn.className = 'agy-ch-btn';
    wsScanBtn.textContent = text('扫描', 'Scan');
    wsScanBtn.onclick = () => refresh({ workspace: wsInput.value });
    wsRow.append(wsInput, wsScanBtn);
    ignCard.appendChild(wsRow);

    if (ignore.missingRecommended.length > 0) {
      const chipBox = document.createElement('div');
      chipBox.className = 'agy-ch-ignore-list';
      for (const item of ignore.missingRecommended) {
        const lbl = document.createElement('label');
        lbl.className = 'agy-ch-ignore-chip';
        lbl.title = text(item.reasonZh, item.reasonEn);
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = selectedIgnorePatterns.has(item.pattern);
        cb.onchange = () => {
          if (cb.checked) selectedIgnorePatterns.add(item.pattern);
          else selectedIgnorePatterns.delete(item.pattern);
          const pre = modal.querySelector('#agy-ch-ignore-preview');
          if (pre) pre.textContent = buildIgnorePreviewText();
          const applyBtn = modal.querySelector('#agy-ch-write-ignore-btn');
          if (applyBtn) applyBtn.disabled = !workspacePath || selectedIgnorePatterns.size === 0;
        };
        const pat = document.createElement('span');
        pat.textContent = item.pattern;
        lbl.append(cb, pat);
        chipBox.appendChild(lbl);
      }
      ignCard.appendChild(chipBox);
    }

    const pre = document.createElement('pre');
    pre.id = 'agy-ch-ignore-preview';
    pre.className = 'agy-ch-code';
    pre.textContent = buildIgnorePreviewText();
    ignCard.appendChild(pre);

    const ignBtns = document.createElement('div');
    ignBtns.style.cssText = 'display:flex;gap:7px;flex-wrap:wrap;';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.id = 'agy-ch-copy-ignore-btn';
    copyBtn.className = 'agy-ch-btn';
    copyBtn.textContent = text('📋 复制模板', '📋 Copy Template');
    copyBtn.onclick = () => {
      const txt = buildIgnorePreviewText();
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).catch(() => {});
      setStatusNotice(text('✓ 已复制 .antigravityignore 推荐模板', '✓ Copied .antigravityignore template'));
      showToast(text('✓ 已复制 .antigravityignore 模板', '✓ Template copied'));
    };

    const writeBtn = document.createElement('button');
    writeBtn.type = 'button';
    writeBtn.id = 'agy-ch-write-ignore-btn';
    writeBtn.className = 'agy-ch-btn primary';
    writeBtn.textContent = text('✨ 一键补齐写入', '✨ Apply to Workspace');
    writeBtn.disabled = !workspacePath || selectedIgnorePatterns.size === 0;
    writeBtn.onclick = () => applyIgnoreTemplate();
    ignBtns.append(copyBtn, writeBtn);
    ignCard.appendChild(ignBtns);

    twoCol.append(bloatCard, ignCard);
    body.appendChild(twoCol);

    // Card 5: 瘦身与止损建议清单
    if (Array.isArray(rep.recommendations) && rep.recommendations.length > 0) {
      const recCard = document.createElement('div');
      recCard.className = 'agy-ch-card';
      const rHead = document.createElement('div');
      rHead.className = 'agy-ch-card-head';
      const rTitle = document.createElement('h3');
      rTitle.className = 'agy-ch-card-title';
      rTitle.textContent = text('诊断建议与瘦身操作', 'Actionable Recommendations');
      rHead.appendChild(rTitle);
      const rList = document.createElement('div');
      rList.className = 'agy-ch-recs';
      for (const rec of rep.recommendations) {
        const item = document.createElement('div');
        item.className = 'agy-ch-rec-item';
        const left = document.createElement('div');
        const rt = document.createElement('div');
        rt.className = 'agy-ch-rec-title';
        const sev = document.createElement('span');
        sev.className = 'agy-ch-badge';
        sev.dataset.tone = rec.severity === 'critical' ? 'critical' : rec.severity === 'warning' ? 'warning' : 'info';
        sev.textContent = rec.severity === 'critical'
          ? text('高危', 'Critical')
          : rec.severity === 'warning'
            ? text('建议', 'Warn')
            : text('提示', 'Info');
        rt.append(sev, document.createTextNode(text(rec.titleZh, rec.titleEn)));
        const rd = document.createElement('div');
        rd.className = 'agy-ch-rec-detail';
        rd.textContent = text(rec.detailZh, rec.detailEn);
        left.append(rt, rd);
        item.appendChild(left);
        if (rec.action === 'compact') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'agy-ch-btn';
          btn.textContent = '/compact';
          btn.onclick = insertCompactCommand;
          item.appendChild(btn);
        }
        rList.appendChild(item);
      }
      recCard.append(rHead, rList);
      body.appendChild(recCard);
    }

    // Footer
    const foot = document.createElement('div');
    foot.className = 'agy-ch-foot';
    const st = document.createElement('div');
    st.className = 'agy-ch-status';
    st.setAttribute('role', 'status');
    st.dataset.error = String(statusError);
    st.textContent = statusNotice || (
      rep.offlineFallback
        ? text('离线前端估算模式（仅展示 DOM 估算与离线模板）', 'Offline estimate mode (DOM estimate & template)')
        : text(
            `增量只读扫描完成 · 会话 ${ctx.convId ? ctx.convId.slice(0, 12) + '…' : '自动'} · Alt+H 随时呼出`,
            `Incremental scan ready · Session ${ctx.convId ? ctx.convId.slice(0, 12) + '…' : 'auto'} · Alt+H`
          )
    );
    const shortcutHint = document.createElement('span');
    shortcutHint.className = 'agy-ch-status';
    shortcutHint.textContent = 'Alt+H';
    foot.append(st, shortcutHint);

    modal.append(head, body, foot);
  }

  // ---------- 可选轻量化健康指示微胶囊（挂载于模型选择器/测速胶囊旁） ----------
  function resolvePillAnchor(triggerBtn, composer) {
    const tsPill = composer.querySelector('.agy-ts-pill[data-agy-token-speed="true"]');
    if (tsPill) return tsPill;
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

  function renderAllPills() {
    if (disposed) return;
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
    const enabled = window.__agySuiteSettings?.contextHealth !== false && window.__agySuiteSettings?.showContextPill !== false;
    if (!enabled) {
      document.querySelectorAll('.agy-ch-pill[data-agy-context-health="true"]').forEach(el => el.remove());
      window.__agyComposerBar?.scheduleSync?.();
      return;
    }

    const triggers = [...document.querySelectorAll('button[data-testid="model-selector-trigger"]')];
    const renderSig = `${dataVersion}:${isCn() ? 'cn' : 'en'}`;
    const targets = [];
    let needsSync = false;
    for (const triggerBtn of triggers) {
      if (triggerBtn.closest('#agy-suite-backdrop, #agy-command-palette-backdrop, #agy-context-health-backdrop, #agy-token-stats-backdrop')) continue;
      const composer = triggerBtn.closest('[data-testid="agent-input-box"]');
      if (!composer) continue;
      const anchor = resolvePillAnchor(triggerBtn, composer);
      const pill = composer.querySelector('.agy-ch-pill[data-agy-context-health="true"]');
      if (!pill || !pill.isConnected || anchor.nextElementSibling !== pill || pill.dataset.renderSig !== renderSig) {
        needsSync = true;
      }
      targets.push({ composer, anchor, pill });
    }
    // 流式高频 DOM 变更早退：所有胶囊均已在正确位置且数据版本与语言未变时直接返回，绝不扫描对话正文 DOM
    if (!needsSync) return;

    const rep = getReport();
    const ctx = rep.context;
    const cache = rep.cache;
    const isAlert = cache.status === 'cliff_drop' || ctx.status === 'critical';

    let label = text('上下文', 'Context');
    if (cache.status === 'cliff_drop') {
      label = text(`⚠ Cache ${cache.latestHitRate ?? 0}%`, `⚠ Cache ${cache.latestHitRate ?? 0}%`);
    } else if (ctx.usedTokens > 0) {
      const cachePart = cache.latestHitRate !== null ? ` · ${Math.round(cache.latestHitRate)}%C` : '';
      label = `${Math.round(ctx.occupancyPct)}%${cachePart}`;
    }

    const title = cache.status === 'cliff_drop'
      ? text('检测到 KV Prompt Cache 断崖跌落！点击打开上下文健康透视镜', 'KV Prompt Cache cliff drop detected! Click to inspect')
      : text(
          `上下文占用 ${ctx.occupancyPct}% (${formatCompact(ctx.usedTokens)} / ${formatCompact(ctx.contextWindow)}) · 点击打开透视镜 (Alt+H)`,
          `Context ${ctx.occupancyPct}% (${formatCompact(ctx.usedTokens)} / ${formatCompact(ctx.contextWindow)}) · Click to inspect (Alt+H)`
        );

    for (const item of targets) {
      let pill = item.pill;
      if (!pill) {
        pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'agy-ch-pill';
        pill.setAttribute('data-agy-context-health', 'true');
        pill.setAttribute(SKIP_I18N_ATTR, 'true');
        pill.setAttribute('aria-haspopup', 'dialog');
        pill.innerHTML = '<span class="agy-ch-dot" aria-hidden="true"></span><span class="agy-ch-pill-text"></span>';
        pill.onclick = e => { e.stopPropagation(); toggle(); };
      }
      if (item.anchor.nextElementSibling !== pill) {
        item.anchor.after(pill);
        window.__agyComposerBar?.scheduleSync?.();
      }
      pill.dataset.health = ctx.status;
      pill.dataset.alert = String(isAlert);
      pill.dataset.renderSig = renderSig;
      const txtEl = pill.querySelector('.agy-ch-pill-text');
      if (txtEl && txtEl.textContent !== label) txtEl.textContent = label;
      if (pill.title !== title) pill.title = title;
    }
  }

  function scheduleMountPills() {
    if (disposed || mountTimer) return;
    mountTimer = setTimeout(() => {
      mountTimer = null;
      if (!mockReportOverride && selectedConvId === 'auto' && lastContextKey !== activeContextKey()
          && window.__agySuiteSettings?.contextHealth !== false) {
        report = null;
        dataVersion++;
        refresh();
      }
      renderAllPills();
    }, 150);
  }

  function isOpen() {
    return Boolean(document.getElementById('agy-context-health-backdrop'));
  }

  function close() {
    hideCacheTooltip();
    cacheTooltipEl = null;
    document.getElementById('agy-context-health-backdrop')?.remove();
    returnFocus?.focus?.();
    returnFocus = null;
    if (!disposed && selectedConvId !== 'auto') {
      selectedConvId = 'auto';
      report = null;
      dataVersion++;
      refresh();
    }
  }

  function open(options = {}) {
    if (disposed) return;
    if (options.convId) selectedConvId = options.convId;
    if (typeof options.workspace === 'string') workspacePath = options.workspace.trim();
    if (!document.getElementById('agy-context-health-backdrop')) {
      returnFocus = document.activeElement;
      const backdrop = document.createElement('div');
      backdrop.id = 'agy-context-health-backdrop';
      backdrop.setAttribute(SKIP_I18N_ATTR, 'true');
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) close();
      });
      document.body.appendChild(backdrop);
    }
    renderModal();
    document.getElementById('agy-ch-close-btn')?.focus?.();
    refresh();
  }

  function toggle(options = {}) {
    if (isOpen()) close();
    else open(options);
  }

  function setMockReport(mock) {
    mockReportOverride = mock || null;
    dataVersion++;
    if (mockReportOverride) syncSelectedIgnorePatterns(mockReportOverride);
    renderAllPills();
    if (isOpen()) renderModal();
  }

  // ---------- 全局事件（仅在对话轮次完成时增量更新，0 定时轮询） ----------
  const HIGHER_OVERLAY_SELECTOR = [
    '#agy-command-palette-backdrop',
    '#agy-mermaid-lightbox',
    '.agy-ms-image-preview-overlay',
    '#agy-token-speed-popover',
    '#agy-account-menu',
    '#agy-network-doctor-backdrop',
    '#agy-notifier-backdrop',
    '#agy-history-backdrop',
    '#agy-pinboard-backdrop'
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
      close();
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'h' || e.code === 'KeyH')) {
      if (window.__agySuiteSettings?.contextHealth === false) return;
      e.preventDefault();
      toggle();
    }
  }

  function onSettingsUpdated() {
    if (disposed) return;
    dataVersion++;
    if (window.__agySuiteSettings?.contextHealth === false) close();
    renderAllPills();
    if (isOpen()) renderModal();
  }

  function onTurnComplete() {
    if (disposed || window.__agySuiteSettings?.contextHealth === false) return;
    refresh();
  }

  function onTokenStream(e) {
    if (disposed || e?.detail?.phase !== 'done') return;
    onTurnComplete();
  }

  const observer = new MutationObserver(mutations => {
    if (disposed) return;
    for (const m of mutations) {
      if (m.target?.closest?.('#agy-context-health-backdrop, .agy-ch-pill, #agy-context-health-toast')) continue;
      scheduleMountPills();
      break;
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('agy-suite-settings-updated', onSettingsUpdated);
  window.addEventListener('agy-token-turn-recorded', onTurnComplete);
  window.addEventListener('agy-token-stream', onTokenStream);
  window.addEventListener('resize', hideCacheTooltip);

  renderAllPills();
  scheduleMountPills();

  const api = {
    open,
    close,
    toggle,
    refresh,
    getReport,
    setMockReport,
    applyIgnoreTemplate,
    insertCompactCommand,
    isOpen
  };
  window.__agyContextHealth = api;

  window.__agyContextHealthCleanup = () => {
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
    window.removeEventListener('agy-token-turn-recorded', onTurnComplete);
    window.removeEventListener('agy-token-stream', onTokenStream);
    window.removeEventListener('resize', hideCacheTooltip);
    close();
    document.querySelectorAll('.agy-ch-pill[data-agy-context-health="true"], #agy-context-health-toast, #agy-context-health-backdrop').forEach(el => el.remove());
    style.remove();
    if (window.__agyContextHealth === api) delete window.__agyContextHealth;
  };
})();
