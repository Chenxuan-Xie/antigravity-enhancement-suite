(() => {
  window.__agyNetworkDoctorCleanup?.();

  const API = 'http://127.0.0.1:19823/api/suite/network-doctor';
  const SKIP_I18N_ATTR = 'data-ag-localization-skip';

  let disposed = false;
  let modalOpen = false;
  let loading = false;
  let lastReport = null;
  let lastError = '';
  let activeController = null;
  let returnFocus = null;
  let toastTimer = null;

  const text = (cn, en) => (window.__agySuiteSettings?.i18n === false ? en : cn);
  const currentLang = () => (window.__agySuiteSettings?.i18n === false ? 'en' : 'zh');

  const style = document.createElement('style');
  style.id = 'agy-network-doctor-style';
  style.setAttribute(SKIP_I18N_ATTR, 'true');
  style.textContent = `
    #agy-network-doctor-backdrop {
      position: fixed; inset: 0; z-index: 10030;
      background: var(--scrim, rgba(15, 14, 13, 0.46));
      backdrop-filter: blur(3px);
      display: flex; align-items: center; justify-content: center;
      padding: 18px;
    }
    #agy-network-doctor {
      width: min(880px, calc(100vw - 28px));
      max-height: min(856px, calc(100vh - 28px));
      display: flex; flex-direction: column;
      border-radius: 20px;
      border: 1px solid var(--border, rgba(20, 20, 19, 0.13));
      background: var(--agy-bg-primary, var(--background, #FAF9F5));
      color: var(--agy-text-primary, var(--foreground, #141413));
      color-scheme: light;
      box-shadow: 0 28px 92px rgba(0, 0, 0, 0.26);
      font: 13px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-variant-numeric: tabular-nums;
      overflow: hidden;
      animation: agyNdPop 0.17s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    body.theme-dark #agy-network-doctor,
    html.dark #agy-network-doctor,
    html.theme-dark #agy-network-doctor,
    body.dark #agy-network-doctor {
      background: #22211F;
      color: #ECE9E2;
      color-scheme: dark;
      border-color: rgba(236, 233, 226, 0.13);
      box-shadow: 0 32px 104px rgba(0, 0, 0, 0.66);
    }
    @keyframes agyNdPop {
      from { opacity: 0; transform: translateY(7px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .agy-nd-head {
      padding: 16px 22px 13px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
      border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.15));
    }
    .agy-nd-title-wrap { min-width: 0; flex: 1; }
    .agy-nd-title { margin: 0; font-size: 17px; font-weight: 650; display: flex; align-items: center; gap: 8px; letter-spacing: -0.015em; }
    .agy-nd-sub { margin: 3px 0 0; font-size: 11.5px; opacity: 0.62; }
    .agy-nd-actions { display: flex; align-items: center; gap: 7px; flex-shrink: 0; }
    .agy-nd-btn {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 6px 11px; border-radius: 9px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.25));
      background: transparent; color: inherit;
      font: 500 12px system-ui, sans-serif; cursor: pointer;
      transition: all 0.14s ease; white-space: nowrap;
    }
    .agy-nd-btn:hover:not(:disabled), .agy-nd-btn:focus-visible {
      border-color: #D97757; color: #D97757; background: rgba(217, 119, 87, 0.08); outline: none;
    }
    .agy-nd-btn:disabled { opacity: 0.52; cursor: not-allowed; }
    .agy-nd-btn.primary {
      background: #D97757; border-color: #D97757; color: #FFFFFF; font-weight: 600;
    }
    .agy-nd-btn.primary:hover:not(:disabled) {
      background: #C46344; border-color: #C46344; color: #FFFFFF;
    }
    .agy-nd-close {
      border: 0; background: transparent; color: inherit; width: 30px; height: 30px;
      border-radius: 8px; font-size: 20px; line-height: 1; cursor: pointer;
    }
    .agy-nd-close:hover, .agy-nd-close:focus-visible { background: rgba(128, 128, 128, 0.16); outline: none; }
    .agy-nd-body {
      flex: 1 1 auto; min-height: 0; overflow-y: auto;
      padding: 16px 22px 18px; display: flex; flex-direction: column; gap: 14px;
      scrollbar-width: thin;
      scrollbar-color: rgba(128, 128, 128, 0.34) transparent;
    }
    .agy-nd-body::-webkit-scrollbar { width: 7px; }
    .agy-nd-body::-webkit-scrollbar-track { background: transparent; }
    .agy-nd-body::-webkit-scrollbar-thumb { background: rgba(128, 128, 128, 0.32); border-radius: 999px; }
    .agy-nd-body::-webkit-scrollbar-thumb:hover { background: rgba(128, 128, 128, 0.48); }
    body.theme-dark .agy-nd-body, html.dark .agy-nd-body,
    html.theme-dark .agy-nd-body, body.dark .agy-nd-body {
      scrollbar-color: rgba(236, 233, 226, 0.22) transparent;
    }
    body.theme-dark .agy-nd-body::-webkit-scrollbar-thumb,
    html.dark .agy-nd-body::-webkit-scrollbar-thumb,
    html.theme-dark .agy-nd-body::-webkit-scrollbar-thumb,
    body.dark .agy-nd-body::-webkit-scrollbar-thumb {
      background: rgba(236, 233, 226, 0.2);
    }
    body.theme-dark .agy-nd-body::-webkit-scrollbar-thumb:hover,
    html.dark .agy-nd-body::-webkit-scrollbar-thumb:hover,
    html.theme-dark .agy-nd-body::-webkit-scrollbar-thumb:hover,
    body.dark .agy-nd-body::-webkit-scrollbar-thumb:hover {
      background: rgba(236, 233, 226, 0.34);
    }
    .agy-nd-hero {
      display: flex; align-items: center; gap: 18px; flex-wrap: wrap;
      padding: 14px 18px; border-radius: 16px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.15));
      background: var(--card, #FFFFFF);
    }
    body.theme-dark .agy-nd-hero, html.dark .agy-nd-hero {
      background: #2A2926; border-color: rgba(236, 233, 226, 0.1);
    }
    .agy-nd-gauge { position: relative; width: 76px; height: 76px; flex-shrink: 0; }
    .agy-nd-gauge svg { width: 76px; height: 76px; transform: rotate(-90deg); }
    .agy-nd-gauge-bg { fill: none; stroke: rgba(128, 128, 128, 0.18); stroke-width: 7; }
    .agy-nd-gauge-fg { fill: none; stroke-width: 7; stroke-linecap: round; transition: stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1); }
    .agy-nd-gauge-val {
      position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
      font-size: 20px; font-weight: 750; line-height: 1;
    }
    .agy-nd-gauge-val small { font-size: 9.5px; font-weight: 500; opacity: 0.58; margin-top: 2px; }
    .agy-nd-hero-meta { flex: 1; min-width: 220px; display: flex; flex-direction: column; gap: 6px; }
    .agy-nd-hero-top { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
    .agy-nd-grade-pill {
      padding: 2px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 650;
    }
    .agy-nd-grade-pill[data-tone="healthy"] { background: rgba(62, 142, 90, 0.14); color: #2F7A4A; }
    .agy-nd-grade-pill[data-tone="warning"] { background: rgba(198, 138, 53, 0.16); color: #9A6619; }
    .agy-nd-grade-pill[data-tone="error"] { background: rgba(201, 86, 60, 0.16); color: #B33F26; }
    body.theme-dark .agy-nd-grade-pill[data-tone="healthy"], html.dark .agy-nd-grade-pill[data-tone="healthy"] { color: #7AD698; }
    body.theme-dark .agy-nd-grade-pill[data-tone="warning"], html.dark .agy-nd-grade-pill[data-tone="warning"] { color: #F0BC6B; }
    body.theme-dark .agy-nd-grade-pill[data-tone="error"], html.dark .agy-nd-grade-pill[data-tone="error"] { color: #F2937E; }
    .agy-nd-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .agy-nd-chip {
      font-size: 11px; padding: 3px 8px; border-radius: 7px;
      background: rgba(128, 128, 128, 0.09); opacity: 0.85;
    }
    .agy-nd-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px;
    }
    .agy-nd-card {
      border-radius: 14px; padding: 13px 14px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.16));
      background: var(--card, #FFFFFF);
      display: flex; flex-direction: column; gap: 8px;
    }
    body.theme-dark .agy-nd-card, html.dark .agy-nd-card {
      background: #2A2926; border-color: rgba(236, 233, 226, 0.1);
    }
    .agy-nd-card[data-status="error"] { border-color: rgba(201, 86, 60, 0.42); }
    .agy-nd-card[data-status="warning"] { border-color: rgba(198, 138, 53, 0.42); }
    .agy-nd-card-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .agy-nd-card-title {
      font-size: 13px; font-weight: 650; display: flex; align-items: center; gap: 7px; min-width: 0;
    }
    .agy-nd-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
    .agy-nd-dot[data-status="healthy"] { background: #3E8E5A; }
    .agy-nd-dot[data-status="standby"] { background: #7D8590; }
    .agy-nd-dot[data-status="warning"] { background: #C68A35; }
    .agy-nd-dot[data-status="error"] { background: #C9563C; }
    .agy-nd-badge {
      font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: 999px;
      background: rgba(128, 128, 128, 0.11); white-space: nowrap;
    }
    .agy-nd-badge[data-status="healthy"] { background: rgba(62, 142, 90, 0.13); color: #2E7A49; }
    .agy-nd-badge[data-status="warning"] { background: rgba(198, 138, 53, 0.15); color: #9A6619; }
    .agy-nd-badge[data-status="error"] { background: rgba(201, 86, 60, 0.15); color: #B33F26; }
    body.theme-dark .agy-nd-badge[data-status="healthy"], html.dark .agy-nd-badge[data-status="healthy"] { color: #7AD698; }
    body.theme-dark .agy-nd-badge[data-status="warning"], html.dark .agy-nd-badge[data-status="warning"] { color: #F0BC6B; }
    body.theme-dark .agy-nd-badge[data-status="error"], html.dark .agy-nd-badge[data-status="error"] { color: #F2937E; }
    .agy-nd-card-sum { font-size: 12px; opacity: 0.78; }
    .agy-nd-kv-list { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; }
    .agy-nd-kv { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .agy-nd-kv span:first-child { opacity: 0.62; }
    .agy-nd-kv code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px; padding: 1px 5px; border-radius: 5px;
      background: rgba(128, 128, 128, 0.1); max-width: 210px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .agy-nd-tls-box { display: flex; flex-direction: column; gap: 7px; margin-top: 2px; }
    .agy-nd-tls-row { display: flex; flex-direction: column; gap: 3px; }
    .agy-nd-tls-meta {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px;
    }
    .agy-nd-tls-route { font-weight: 600; display: flex; align-items: center; gap: 5px; }
    .agy-nd-probes { display: inline-flex; align-items: center; gap: 3px; }
    .agy-nd-probe-dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }
    .agy-nd-probe-dot.ok { background: #3E8E5A; }
    .agy-nd-probe-dot.fail { background: #C9563C; }
    .agy-nd-bar-track {
      height: 6px; border-radius: 999px; background: rgba(128, 128, 128, 0.14); overflow: hidden;
    }
    .agy-nd-bar-fill {
      height: 100%; border-radius: 999px; transition: width 0.4s ease;
    }
    .agy-nd-bar-fill.fast { background: #3E8E5A; }
    .agy-nd-bar-fill.medium { background: #D97757; }
    .agy-nd-bar-fill.slow { background: #C68A35; }
    .agy-nd-bar-fill.fail { background: #C9563C; }
    .agy-nd-recs {
      border-radius: 14px; padding: 13px 15px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.16));
      background: var(--card, #FFFFFF);
      display: flex; flex-direction: column; gap: 8px;
    }
    body.theme-dark .agy-nd-recs, html.dark .agy-nd-recs {
      background: #2A2926; border-color: rgba(236, 233, 226, 0.1);
    }
    .agy-nd-recs-title { font-size: 11.5px; font-weight: 650; letter-spacing: 0.05em; text-transform: uppercase; opacity: 0.62; }
    .agy-nd-rec-item {
      display: flex; align-items: flex-start; gap: 9px; padding: 8px 10px; border-radius: 10px;
      font-size: 12.2px; line-height: 1.5; background: rgba(128, 128, 128, 0.06);
    }
    .agy-nd-rec-item[data-sev="error"] { background: rgba(201, 86, 60, 0.1); }
    .agy-nd-rec-item[data-sev="warning"] { background: rgba(198, 138, 53, 0.11); }
    .agy-nd-rec-item[data-sev="healthy"] { background: rgba(62, 142, 90, 0.1); }
    .agy-nd-rec-icon { flex-shrink: 0; font-size: 13px; margin-top: 1px; }
    .agy-nd-loading {
      padding: 36px 20px; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center;
    }
    .agy-nd-spinner {
      width: 34px; height: 34px; border-radius: 50%;
      border: 3px solid rgba(217, 119, 87, 0.2); border-top-color: #D97757;
      animation: agyNdSpin 0.8s linear infinite;
    }
    @keyframes agyNdSpin { to { transform: rotate(360deg); } }
    .agy-nd-foot {
      padding: 10px 22px;
      border-top: 1px solid var(--border, rgba(128, 128, 128, 0.14));
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      font-size: 11px; opacity: 0.66;
    }
    #agy-network-doctor-toast {
      position: fixed; right: 20px; bottom: 26px; z-index: 10060;
      padding: 9px 14px; border-radius: 999px;
      background: #232220; color: #ECE9E2;
      border: 1px solid rgba(217, 119, 87, 0.48);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
      font: 500 12px system-ui, sans-serif;
    }
    @media (max-width: 680px) {
      .agy-nd-grid { grid-template-columns: 1fr; }
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  function showToast(msg) {
    if (disposed) return;
    document.getElementById('agy-network-doctor-toast')?.remove();
    clearTimeout(toastTimer);
    const el = document.createElement('div');
    el.id = 'agy-network-doctor-toast';
    el.setAttribute('role', 'status');
    el.setAttribute(SKIP_I18N_ATTR, 'true');
    el.textContent = msg;
    document.body.appendChild(el);
    toastTimer = setTimeout(() => el.remove(), 2600);
  }

  function latencyClass(stats) {
    if (!stats || stats.successCount === 0) return 'fail';
    if (stats.lossRate > 0 || (stats.avgMs !== null && stats.avgMs > 650)) return 'slow';
    if (stats.avgMs !== null && stats.avgMs > 220) return 'medium';
    return 'fast';
  }

  function latencyBarWidth(stats) {
    if (!stats) return 0;
    if (stats.successCount === 0) return 100;
    const avg = Math.max(10, Number(stats.avgMs) || 10);
    return Math.max(8, Math.min(100, Math.round((avg / 1000) * 100)));
  }

  function scoreColor(score) {
    if (score >= 80) return '#3E8E5A';
    if (score >= 55) return '#D97757';
    return '#C9563C';
  }

  function gradeTone(score) {
    if (score >= 80) return 'healthy';
    if (score >= 55) return 'warning';
    return 'error';
  }

  function statusLabel(status) {
    if (status === 'healthy') return text('正常', 'Healthy');
    if (status === 'standby') return text('默认关闭', 'Standby');
    if (status === 'warning') return text('需关注', 'Warning');
    return text('异常', 'Error');
  }

  function buildFallbackTextReport(report) {
    if (!report) return '';
    const lang = currentLang();
    if (report.plainText?.[lang]) return report.plainText[lang];
    const lines = [
      text('=== Antigravity 网络与代理体检报告（已自动脱敏） ===', '=== Antigravity Network & Proxy Doctor Report (Redacted) ==='),
      `${text('评分', 'Score')}: ${report.score}/100 | ${text('时间', 'Checked')}: ${report.checkedAt || ''}`,
      '',
    ];
    for (const d of report.dimensions || []) {
      lines.push(`[${String(d.status || '').toUpperCase()}] ${lang === 'en' ? d.title?.en : d.title?.zh}: ${lang === 'en' ? d.summary?.en : d.summary?.zh}`);
    }
    lines.push('');
    for (const r of report.recommendations || []) {
      lines.push(`- ${lang === 'en' ? r.en : r.zh}`);
    }
    return lines.join('\n');
  }

  async function copyReport() {
    if (!lastReport) return false;
    const content = buildFallbackTextReport(lastReport);
    try {
      await navigator.clipboard.writeText(content);
      showToast(text('📋 已复制脱敏诊断报告（无邮箱/密钥）', '📋 Copied redacted diagnostic report'));
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = content;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        ta.setAttribute(SKIP_I18N_ATTR, 'true');
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        showToast(text('📋 已复制脱敏诊断报告（无邮箱/密钥）', '📋 Copied redacted diagnostic report'));
        return true;
      } catch {
        showToast(text('复制失败，请检查剪贴板权限', 'Copy failed'));
        return false;
      }
    }
  }

  async function runCheck() {
    if (disposed) return null;
    if (activeController) {
      try { activeController.abort(); } catch {}
    }
    const ctrl = new AbortController();
    activeController = ctrl;
    loading = true;
    lastError = '';
    if (modalOpen) renderModal();

    const timeoutId = setTimeout(() => ctrl.abort(), 22000);
    try {
      const res = await fetch(`${API}?t=${Date.now()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: ctrl.signal,
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.report) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (disposed || activeController !== ctrl) return null;
      lastReport = data.report;
      lastError = '';
      return lastReport;
    } catch (err) {
      if (disposed || activeController !== ctrl) return null;
      lastError = err?.message || text('无法连接本机 19823 守护进程', 'Cannot reach local :19823 daemon');
      return null;
    } finally {
      clearTimeout(timeoutId);
      if (activeController === ctrl) {
        activeController = null;
        loading = false;
        if (modalOpen && !disposed) renderModal();
      }
    }
  }

  function renderTlsRouteRow(label, stats, isActive) {
    const row = document.createElement('div');
    row.className = 'agy-nd-tls-row';

    const meta = document.createElement('div');
    meta.className = 'agy-nd-tls-meta';

    const left = document.createElement('span');
    left.className = 'agy-nd-tls-route';
    left.textContent = label + (isActive ? ' ★' : '');

    const dots = document.createElement('span');
    dots.className = 'agy-nd-probes';
    for (const s of stats.samples || []) {
      const d = document.createElement('span');
      d.className = `agy-nd-probe-dot ${s.ok ? 'ok' : 'fail'}`;
      d.title = s.ok
        ? `#${s.attempt}: ${s.latencyMs}ms${s.protocol ? ` (${s.protocol})` : ''}`
        : `#${s.attempt}: ${s.errorCode || 'FAIL'}`;
      dots.appendChild(d);
    }
    left.appendChild(dots);

    const right = document.createElement('span');
    right.style.opacity = '0.82';
    if (stats.successCount > 0) {
      right.textContent = `${stats.avgMs}ms (${stats.minMs}–${stats.maxMs}) · ${text('丢包', 'loss')} ${stats.lossRate}%`;
    } else {
      right.textContent = `${text('失败', 'FAIL')} · 100% ${text('丢包', 'loss')} (${stats.lastError || 'timeout'})`;
    }
    meta.append(left, right);

    const track = document.createElement('div');
    track.className = 'agy-nd-bar-track';
    const fill = document.createElement('div');
    fill.className = `agy-nd-bar-fill ${latencyClass(stats)}`;
    fill.style.width = `${latencyBarWidth(stats)}%`;
    track.appendChild(fill);

    row.append(meta, track);
    return row;
  }

  function renderDimensionCard(dim) {
    const lang = currentLang();
    const card = document.createElement('div');
    card.className = 'agy-nd-card';
    card.dataset.status = dim.status || 'healthy';

    const head = document.createElement('div');
    head.className = 'agy-nd-card-head';
    const title = document.createElement('div');
    title.className = 'agy-nd-card-title';
    const dot = document.createElement('span');
    dot.className = 'agy-nd-dot';
    dot.dataset.status = dim.status || 'healthy';
    const titleTxt = document.createElement('span');
    titleTxt.textContent = lang === 'en' ? dim.title.en : dim.title.zh;
    title.append(dot, titleTxt);

    const badge = document.createElement('span');
    badge.className = 'agy-nd-badge';
    badge.dataset.status = dim.status || 'healthy';
    badge.textContent = `${statusLabel(dim.status)} · ${dim.score}/${dim.maxScore}`;
    head.append(title, badge);

    const sum = document.createElement('div');
    sum.className = 'agy-nd-card-sum';
    sum.textContent = lang === 'en' ? dim.summary.en : dim.summary.zh;

    card.append(head, sum);

    const m = dim.metrics || {};
    if (dim.id === 'cloudcodeTls' || dim.id === 'geminiTls') {
      const box = document.createElement('div');
      box.className = 'agy-nd-tls-box';
      if (m.direct) {
        box.appendChild(renderTlsRouteRow(text('直连', 'Direct'), m.direct, m.activeRoute === 'direct'));
      }
      if (m.proxy) {
        box.appendChild(renderTlsRouteRow(text('系统代理', 'System Proxy'), m.proxy, m.activeRoute === 'proxy'));
      } else {
        const note = document.createElement('div');
        note.style.cssText = 'font-size:11px;opacity:.55;';
        note.textContent = text('未启用系统代理，已仅探测直连 TLS 握手', 'No system proxy active; direct TLS probed only');
        box.appendChild(note);
      }
      card.appendChild(box);
    } else if (dim.id === 'systemProxy') {
      const list = document.createElement('div');
      list.className = 'agy-nd-kv-list';
      const rows = [
        [text('代理地址', 'Proxy Server'), m.effectiveProxyUrl || text('直连（无代理）', 'Direct (none)')],
        [text('配置来源', 'Source'), m.source === 'env' ? text('环境变量', 'Env Var') : m.source === 'registry' ? text('Windows 注册表', 'Win Registry') : m.source === 'pac' ? 'PAC' : text('无', 'None')],
        [text('回环排除', 'Loopback Bypass'), m.loopbackBypassOk ? text('✓ 正常 (含 127.0.0.1)', '✓ OK (127.0.0.1)') : text('⚠ 缺失回环排除', '⚠ Missing bypass')],
      ];
      for (const [k, v] of rows) {
        const kv = document.createElement('div');
        kv.className = 'agy-nd-kv';
        const kEl = document.createElement('span');
        kEl.textContent = k;
        const vEl = document.createElement('code');
        vEl.textContent = String(v);
        kv.append(kEl, vEl);
        list.appendChild(kv);
      }
      card.appendChild(list);
    } else if (dim.id === 'daemon19823') {
      const list = document.createElement('div');
      list.className = 'agy-nd-kv-list';
      const rows = [
        [text('监听端点', 'Endpoint'), `127.0.0.1:${m.port || 19823}`],
        [text('响应延迟 / PID', 'Latency / PID'), m.reachable ? `${m.latencyMs}ms · PID ${m.pid || '-'}` : (m.errorCode || 'OFFLINE')],
        [text('运行模式 / 活跃请求', 'Mode / Active'), m.reachable ? `${m.inproc ? 'In-Proc' : 'Daemon'} · ${m.activeRequests || 0}` : '—'],
      ];
      for (const [k, v] of rows) {
        const kv = document.createElement('div');
        kv.className = 'agy-nd-kv';
        const kEl = document.createElement('span');
        kEl.textContent = k;
        const vEl = document.createElement('code');
        vEl.textContent = String(v);
        kv.append(kEl, vEl);
        list.appendChild(kv);
      }
      card.appendChild(list);
    } else if (dim.id === 'reverseProxy19824') {
      const list = document.createElement('div');
      list.className = 'agy-nd-kv-list';
      const rows = [
        [text('目标端口', 'Port'), `127.0.0.1:${m.port || 19824}`],
        [text('开关配置', 'Setting'), m.configuredEnabled ? text('已开启', 'Enabled') : text('默认关闭', 'Off (Default)')],
        [text('运行状态', 'Runtime'), m.listening ? text(`监听中 · 池内 ${m.selectedAccountsCount || 0} 账号`, `Listening · ${m.selectedAccountsCount || 0} pooled`) : text('未监听', 'Not listening')],
      ];
      for (const [k, v] of rows) {
        const kv = document.createElement('div');
        kv.className = 'agy-nd-kv';
        const kEl = document.createElement('span');
        kEl.textContent = k;
        const vEl = document.createElement('code');
        vEl.textContent = String(v);
        kv.append(kEl, vEl);
        list.appendChild(kv);
      }
      card.appendChild(list);
    } else if (dim.id === 'languageServer') {
      const list = document.createElement('div');
      list.className = 'agy-nd-kv-list';
      const rows = [
        [text('LS 进程数 / 内存', 'LS Count / RAM'), `${m.processCount || 0} · ${m.totalMemoryMB || 0} MB`],
        [text('代理连接 / 直连 443', 'Proxy / Direct 443'), `${m.proxyConnections || 0} / ${m.directHttpsConnections || 0} (${text('总连接', 'total')} ${m.totalConnections || 0})`],
        [text('Antigravity 主体', 'Antigravity App'), `${m.antigravityProcessCount || 0} ${text('进程', 'procs')} · ${m.antigravityTotalMemoryMB || 0} MB`],
      ];
      for (const [k, v] of rows) {
        const kv = document.createElement('div');
        kv.className = 'agy-nd-kv';
        const kEl = document.createElement('span');
        kEl.textContent = k;
        const vEl = document.createElement('code');
        vEl.textContent = String(v);
        kv.append(kEl, vEl);
        list.appendChild(kv);
      }
      // 内存占用条（以 4096MB 作为警戒满格）
      const memPct = Math.min(100, Math.round(((Number(m.peakMemoryMB) || 0) / 4096) * 100));
      const barTrack = document.createElement('div');
      barTrack.className = 'agy-nd-bar-track';
      const barFill = document.createElement('div');
      barFill.className = `agy-nd-bar-fill ${(m.peakMemoryMB || 0) >= 4096 ? 'fail' : (m.peakMemoryMB || 0) >= 2048 ? 'slow' : 'fast'}`;
      barFill.style.width = `${Math.max(m.processCount ? 6 : 0, memPct)}%`;
      barTrack.appendChild(barFill);
      card.append(list, barTrack);
    }

    return card;
  }

  function renderModal() {
    const backdrop = document.getElementById('agy-network-doctor-backdrop');
    if (!backdrop || disposed) return;

    let modal = document.getElementById('agy-network-doctor');
    if (!modal) {
      modal = document.createElement('section');
      modal.id = 'agy-network-doctor';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'agy-nd-heading');
      modal.setAttribute(SKIP_I18N_ATTR, 'true');
      backdrop.appendChild(modal);
    }
    modal.replaceChildren();

    // Header
    const head = document.createElement('div');
    head.className = 'agy-nd-head';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'agy-nd-title-wrap';
    const h2 = document.createElement('h2');
    h2.id = 'agy-nd-heading';
    h2.className = 'agy-nd-title';
    h2.textContent = text('🩺 网络与代理一键体检医生', '🩺 Network & Proxy Doctor');
    const sub = document.createElement('p');
    sub.className = 'agy-nd-sub';
    sub.textContent = text(
      '6 维实时检测：系统代理注册表 · 双核心端点 3 次真实 TLS 握手 · 19823/19824 端口 · language_server 体检',
      '6-dimension probe: System proxy · 3× real TLS handshakes · :19823/:19824 services · language_server health'
    );
    titleWrap.append(h2, sub);

    const actions = document.createElement('div');
    actions.className = 'agy-nd-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'agy-nd-btn';
    copyBtn.disabled = !lastReport || loading;
    copyBtn.textContent = text('📋 复制脱敏报告', '📋 Copy Report');
    copyBtn.onclick = copyReport;

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'agy-nd-btn primary';
    retryBtn.disabled = loading;
    retryBtn.textContent = loading ? text('检测中…', 'Scanning…') : text('↻ 重新检测', '↻ Retest');
    retryBtn.onclick = runCheck;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'agy-nd-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', text('关闭', 'Close'));
    closeBtn.onclick = close;

    actions.append(copyBtn, retryBtn, closeBtn);
    head.append(titleWrap, actions);

    const body = document.createElement('div');
    body.className = 'agy-nd-body';

    if (loading) {
      const wrap = document.createElement('div');
      wrap.className = 'agy-nd-loading';
      const spin = document.createElement('div');
      spin.className = 'agy-nd-spinner';
      const msg = document.createElement('div');
      msg.style.fontWeight = '600';
      msg.textContent = text('正在执行 6 维网络、TLS 握手与进程体检…', 'Running 6-dimension network, TLS, and process diagnostics…');
      const hint = document.createElement('div');
      hint.style.cssText = 'font-size:12px;opacity:.62;max-width:460px;';
      hint.textContent = text(
        '正在并发探测系统代理、daily-cloudcode-pa / generativelanguage 直连与代理 3 次 TLS 延迟、本机端口与 language_server.exe 状态',
        'Probing system proxy, 3× direct vs proxy TLS to CloudCode & Gemini endpoints, local ports, and language_server.exe'
      );
      wrap.append(spin, msg, hint);
      body.appendChild(wrap);
    } else if (lastError && !lastReport) {
      const errBox = document.createElement('div');
      errBox.className = 'agy-nd-recs';
      const item = document.createElement('div');
      item.className = 'agy-nd-rec-item';
      item.dataset.sev = 'error';
      item.innerHTML = `<span class="agy-nd-rec-icon">✕</span><div><strong>${text('无法完成远程诊断调用', 'Diagnostic request failed')}</strong><br><span style="opacity:.82"></span></div>`;
      item.querySelector('span:last-child').textContent = `${lastError} · ${text('请确认本机 127.0.0.1:19823 守护进程正在运行且代理未拦截本机回环。', 'Ensure local daemon 127.0.0.1:19823 is running and loopback is bypassed.')}`;
      errBox.appendChild(item);
      body.appendChild(errBox);
    } else if (lastReport) {
      const lang = currentLang();
      const score = Number(lastReport.score) || 0;
      const radius = 31;
      const circumference = 2 * Math.PI * radius;
      const dashOffset = circumference * (1 - Math.max(0, Math.min(100, score)) / 100);

      // Hero Banner
      const hero = document.createElement('div');
      hero.className = 'agy-nd-hero';

      const gauge = document.createElement('div');
      gauge.className = 'agy-nd-gauge';
      gauge.innerHTML = `<svg viewBox="0 0 76 76" aria-hidden="true"><circle class="agy-nd-gauge-bg" cx="38" cy="38" r="${radius}"></circle><circle class="agy-nd-gauge-fg" cx="38" cy="38" r="${radius}" stroke="${scoreColor(score)}" stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"></circle></svg><div class="agy-nd-gauge-val"><span>${score}</span><small>/ 100</small></div>`;

      const heroMeta = document.createElement('div');
      heroMeta.className = 'agy-nd-hero-meta';

      const heroTop = document.createElement('div');
      heroTop.className = 'agy-nd-hero-top';
      const gradePill = document.createElement('span');
      gradePill.className = 'agy-nd-grade-pill';
      gradePill.dataset.tone = gradeTone(score);
      gradePill.textContent = `${text('健康评级：', 'Health: ')}${lang === 'en' ? lastReport.grade?.en : lastReport.grade?.zh}`;
      const timeMeta = document.createElement('span');
      timeMeta.style.cssText = 'font-size:11.5px;opacity:.62;';
      const checkedLocal = lastReport.checkedAt ? new Date(lastReport.checkedAt).toLocaleTimeString() : '';
      timeMeta.textContent = `${text('完成于', 'Checked at')} ${checkedLocal} · ${lastReport.durationMs || 0}ms`;
      heroTop.append(gradePill, timeMeta);

      const chips = document.createElement('div');
      chips.className = 'agy-nd-chips';
      const dims = lastReport.dimensions || [];
      const okCount = dims.filter((d) => d.status === 'healthy' || d.status === 'standby').length;
      const warnCount = dims.filter((d) => d.status === 'warning').length;
      const errCount = dims.filter((d) => d.status === 'error').length;
      for (const label of [
        `✓ ${okCount} ${text('项正常', 'OK')}`,
        ...(warnCount ? [`⚠ ${warnCount} ${text('项关注', 'Warn')}`] : []),
        ...(errCount ? [`✕ ${errCount} ${text('项异常', 'Error')}`] : []),
      ]) {
        const chip = document.createElement('span');
        chip.className = 'agy-nd-chip';
        chip.textContent = label;
        chips.appendChild(chip);
      }

      heroMeta.append(heroTop, chips);
      hero.append(gauge, heroMeta);
      body.appendChild(hero);

      // 6-Dimension Health Grid
      const grid = document.createElement('div');
      grid.className = 'agy-nd-grid';
      for (const dim of dims) {
        grid.appendChild(renderDimensionCard(dim));
      }
      body.appendChild(grid);

      // Recommendations Panel
      const recsWrap = document.createElement('div');
      recsWrap.className = 'agy-nd-recs';
      const recsTitle = document.createElement('div');
      recsTitle.className = 'agy-nd-recs-title';
      recsTitle.textContent = text('精准排查建议', 'ACTIONABLE RECOMMENDATIONS');
      recsWrap.appendChild(recsTitle);

      const iconMap = { error: '✕', warning: '⚠', info: 'ℹ', healthy: '✓' };
      for (const rec of lastReport.recommendations || []) {
        const item = document.createElement('div');
        item.className = 'agy-nd-rec-item';
        item.dataset.sev = rec.severity || 'info';
        const ic = document.createElement('span');
        ic.className = 'agy-nd-rec-icon';
        ic.textContent = iconMap[rec.severity] || '•';
        const txt = document.createElement('span');
        txt.textContent = lang === 'en' ? rec.en : rec.zh;
        item.append(ic, txt);
        recsWrap.appendChild(item);
      }
      body.appendChild(recsWrap);
    }

    // Privacy Footer
    const foot = document.createElement('div');
    foot.className = 'agy-nd-foot';
    const leftFoot = document.createElement('span');
    leftFoot.textContent = text(
      '🔒 隐私安全：仅做只读连通与进程体检，自动脱敏且绝不输出任何账号邮箱、OAuth 凭据或 API Key',
      '🔒 Privacy-safe: Read-only diagnostics; automatically redacted — zero emails, tokens, or API keys'
    );
    const rightFoot = document.createElement('span');
    rightFoot.textContent = 'Esc ' + text('关闭', 'to close');
    foot.append(leftFoot, rightFoot);

    modal.append(head, body, foot);
  }

  function close() {
    modalOpen = false;
    loading = false;
    if (activeController) {
      try { activeController.abort(); } catch {}
      activeController = null;
    }
    document.getElementById('agy-network-doctor-backdrop')?.remove();
    returnFocus?.focus?.();
    returnFocus = null;
  }

  function open({ autoRun = true } = {}) {
    if (disposed) return;
    if (document.getElementById('agy-network-doctor-backdrop')) return;
    returnFocus = document.activeElement;
    modalOpen = true;

    const backdrop = document.createElement('div');
    backdrop.id = 'agy-network-doctor-backdrop';
    backdrop.setAttribute(SKIP_I18N_ATTR, 'true');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    document.body.appendChild(backdrop);
    renderModal();
    if (autoRun) {
      runCheck();
    }
  }

  function hasHigherOverlay() {
    return Boolean(document.querySelector('#agy-command-palette-backdrop, .agy-mermaid-lightbox, #agy-mermaid-lightbox, #agy-account-menu'));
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

  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('agy-suite-settings-updated', onSuiteSettingsUpdated);

  window.__agyNetworkDoctor = {
    open,
    close,
    isOpen: () => modalOpen,
    runCheck,
    getLastReport: () => lastReport,
    copyReport,
  };

  window.__agyNetworkDoctorCleanup = () => {
    disposed = true;
    close();
    clearTimeout(toastTimer);
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('agy-suite-settings-updated', onSuiteSettingsUpdated);
    document.getElementById('agy-network-doctor-toast')?.remove();
    style.remove();
    lastReport = null;
    delete window.__agyNetworkDoctor;
  };
})();
