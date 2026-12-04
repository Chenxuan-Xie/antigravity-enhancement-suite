/**
 * Antigravity Reverse Proxy — Standalone Configuration Panel & Optional Sidebar Entry
 * Independent component under antigravity-reverse-proxy/ (Default OFF, loopback 127.0.0.1 only)
 */
(() => {
  const API = 'http://127.0.0.1:19823';
  window.__agyReverseProxyCleanup?.();

  let disposed = false;
  let proxyState = null;
  let loading = false;
  let saving = false;
  let noticeText = '';
  let noticeError = false;
  let returnFocus = null;

  const isCn = () => window.__agySuiteSettings?.i18n !== false;
  const text = (cn, en) => (isCn() ? cn : en);

  document.querySelectorAll('#agy-reverse-proxy-style').forEach((el) => el.remove());
  const style = document.createElement('style');
  style.id = 'agy-reverse-proxy-style';
  style.setAttribute('data-ag-localization-skip', 'true');
  style.textContent = `
    #agy-rp-sidebar-btn {
      display: flex; align-items: center; gap: 8px; width: 100%; height: 32px;
      padding: 4px 8px; border: 0; border-radius: 8px; background: transparent;
      color: inherit; text-align: left; cursor: pointer; font: inherit;
    }
    #agy-rp-sidebar-btn:hover, #agy-rp-sidebar-btn:focus-visible {
      background: var(--sidebar-muted, rgba(136,136,136,.14)); outline: none;
    }
    #agy-rp-sidebar-btn svg { flex-shrink: 0; color: #D97757; }
    #agy-rp-sidebar-btn span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
    #agy-rp-sidebar-dot {
      width: 6px; height: 6px; border-radius: 50%; background: #2E7D47;
      margin-left: auto; flex-shrink: 0; box-shadow: 0 0 0 3px rgba(46,125,71,.18);
    }
    #agy-reverse-proxy-backdrop {
      position: fixed !important; inset: 0 !important; z-index: 10018 !important;
      background: rgba(0,0,0,.42) !important; backdrop-filter: blur(4px);
      display: flex !important; align-items: center !important; justify-content: center !important;
      padding: 24px !important; box-sizing: border-box !important;
    }
    #agy-reverse-proxy-modal {
      position: relative !important; width: min(680px, 100%) !important; max-height: calc(100vh - 48px) !important;
      overflow-y: auto !important; padding: 24px 26px !important; border-radius: 20px !important;
      border: 1px solid var(--border, rgba(20,20,19,.12));
      background: var(--agy-bg-primary, var(--background, #FAF9F5));
      color: var(--agy-text-primary, var(--foreground, #141413));
      box-shadow: 0 24px 90px rgba(0,0,0,.22); font: 13px/1.5 system-ui;
      box-sizing: border-box !important; display: flex !important; flex-direction: column !important; gap: 14px;
    }
    body.theme-dark #agy-reverse-proxy-modal, html.dark #agy-reverse-proxy-modal {
      background: #22211F; color: #ECE9E2; border-color: rgba(236,233,226,.14);
      box-shadow: 0 28px 96px rgba(0,0,0,.6);
    }
    #agy-reverse-proxy-modal * { box-sizing: border-box; }
    .agy-rp-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .agy-rp-title-row { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
    .agy-rp-title { margin: 0; font-size: 19px; font-weight: 700; letter-spacing: -.02em; }
    .agy-rp-sub { margin: 4px 0 0; font-size: 12px; opacity: .64; }
    .agy-rp-close {
      border: 0; background: transparent; color: inherit; border-radius: 8px;
      width: 32px; height: 32px; font-size: 20px; line-height: 24px; cursor: pointer; flex-shrink: 0;
    }
    .agy-rp-close:hover { background: rgba(136,136,136,.16); }
    .agy-rp-badge {
      display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px;
      border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid rgba(136,136,136,.28); opacity: .82;
    }
    .agy-rp-badge[data-running="true"] {
      border-color: rgba(46,125,71,.42); background: rgba(46,125,71,.12); color: #2E7D47; opacity: 1;
    }
    body.theme-dark .agy-rp-badge[data-running="true"], html.dark .agy-rp-badge[data-running="true"] { color: #82D49A; }
    #agy-proxy-risk-warning {
      padding: 10px 13px; border-radius: 11px;
      border: 1px solid rgba(197,87,69,.38); background: rgba(197,87,69,.09);
      color: #9F3526; font-size: 12px; line-height: 1.55; font-weight: 500;
    }
    body.theme-dark #agy-proxy-risk-warning, html.dark #agy-proxy-risk-warning {
      background: rgba(217,119,87,.15); border-color: rgba(242,150,130,.38); color: #F4B3A4;
    }
    .agy-rp-card {
      padding: 13px 15px; border-radius: 13px; border: 1px solid rgba(136,136,136,.18);
      background: rgba(136,136,136,.04); display: flex; flex-direction: column; gap: 10px;
    }
    .agy-rp-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
    .agy-rp-switch {
      appearance: none; width: 40px; height: 22px; border-radius: 12px;
      background: rgba(136,136,136,.46); cursor: pointer; position: relative; flex-shrink: 0; transition: background .15s;
    }
    .agy-rp-switch:after {
      content: ''; position: absolute; width: 16px; height: 16px; left: 3px; top: 3px;
      background: #FFF; border-radius: 50%; transition: left .15s;
    }
    .agy-rp-switch:checked { background: #D97757; }
    .agy-rp-switch:checked:after { left: 21px; }
    .agy-rp-switch:disabled { opacity: .55; cursor: wait; }
    .agy-rp-pool-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .agy-rp-pool-actions { display: flex; gap: 6px; align-items: center; }
    .agy-rp-btn {
      padding: 5px 10px; border-radius: 8px; border: 1px solid rgba(136,136,136,.28);
      background: transparent; color: inherit; font: 500 11.5px system-ui;
      cursor: pointer; white-space: nowrap; transition: all .15s;
    }
    .agy-rp-btn:hover:not(:disabled) { border-color: #D97757; color: #D97757; background: rgba(217,119,87,.08); }
    .agy-rp-btn:disabled { opacity: .45; cursor: default; }
    #agy-proxy-pool-list {
      display: flex; flex-direction: column; gap: 7px; max-height: 210px;
      overflow-y: auto; padding-right: 2px;
    }
    .agy-rp-pool-item {
      display: flex; align-items: center; gap: 10px; padding: 8px 11px;
      border-radius: 10px; border: 1px solid rgba(136,136,136,.18); cursor: pointer; transition: all .15s;
    }
    .agy-rp-pool-item:hover { border-color: rgba(136,136,136,.32); background: rgba(136,136,136,.07); }
    .agy-rp-pool-item[data-selected="true"] {
      border-color: rgba(217,119,87,.45); background: rgba(217,119,87,.06);
    }
    .suite-pool-check { width: 15px; height: 15px; accent-color: #D97757; cursor: pointer; flex-shrink: 0; margin: 0; }
    .agy-rp-acc-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .agy-rp-acc-name { font-size: 12.5px; font-weight: 600; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .agy-rp-acc-email { font-size: 11px; opacity: .66; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .agy-rp-pill { font-size: 10px; padding: 1px 6px; border-radius: 999px; background: rgba(136,136,136,.14); font-weight: 500; }
    .agy-rp-pill[data-tone="ok"] { background: rgba(46,125,71,.14); color: #2E7D47; }
    .agy-rp-pill[data-tone="warn"] { background: rgba(197,87,69,.15); color: #B54534; }
    .agy-rp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; }
    .agy-rp-field { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; }
    .agy-rp-field > span { opacity: .7; font-weight: 500; }
    .agy-rp-field input, .agy-rp-field select {
      border: 1px solid rgba(136,136,136,.28); border-radius: 8px; padding: 7px 9px;
      background: var(--card, transparent); color: inherit; font: 12px system-ui; width: 100%;
    }
    .agy-rp-field select option { background: var(--background, #FAF9F5); color: var(--foreground, #141413); }
    body.theme-dark .agy-rp-field select option, html.dark .agy-rp-field select option { background: #232220; color: #ECE9E2; }
    .agy-rp-inline { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .agy-rp-code {
      flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      font: 11.5px ui-monospace, Consolas, monospace; padding: 6px 9px;
      border-radius: 8px; border: 1px solid rgba(136,136,136,.28); background: rgba(136,136,136,.07);
    }
    .agy-rp-endpoints { display: flex; flex-direction: column; gap: 6px; }
    .agy-rp-ep-row { display: flex; align-items: center; gap: 8px; font-size: 11.5px; }
    .agy-rp-ep-tag { width: 72px; font-weight: 600; opacity: .75; flex-shrink: 0; }
    .agy-rp-status { font-size: 11.5px; opacity: .72; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .agy-rp-status[data-error="true"] { color: #C55745; opacity: 1; }
    @media (max-width: 580px) { .agy-rp-grid { grid-template-columns: 1fr; } }
  `;
  function ensureStyle() {
    if (disposed) return;
    if (!style.isConnected) document.head.appendChild(style);
  }
  ensureStyle();

  async function requestProxy(patch) {
    const res = await fetch(API + '/api/suite/reverse-proxy', {
      method: patch ? 'POST' : 'GET',
      headers: patch ? { 'Content-Type': 'application/json' } : undefined,
      body: patch ? JSON.stringify(patch) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Reverse proxy API unavailable');
    if (data.settings && window.__agySuite?.apply) window.__agySuite.apply(data.settings);
    return data.proxy;
  }

  async function refresh() {
    if (disposed || loading) return;
    loading = true;
    if (!proxyState) renderModal();
    try {
      proxyState = await requestProxy();
      noticeError = false;
    } catch (err) {
      noticeError = true;
      noticeText = err.message;
    } finally {
      loading = false;
      if (!disposed) {
        renderModal();
        mountSidebarEntry();
      }
    }
  }

  async function mutate(patch, okMsg = '') {
    if (saving) return;
    saving = true;
    noticeError = false;
    noticeText = text('正在保存反代配置…', 'Saving reverse proxy config…');
    renderModal();
    try {
      proxyState = await requestProxy(patch);
      noticeError = false;
      noticeText = okMsg || text('反代配置已更新', 'Reverse proxy updated');
    } catch (err) {
      noticeError = true;
      noticeText = err.message;
    } finally {
      saving = false;
      if (!disposed) {
        renderModal();
        mountSidebarEntry();
      }
    }
  }

  function copyValue(val, label) {
    try {
      const p = navigator.clipboard?.writeText?.(val);
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
    noticeError = false;
    noticeText = label;
    renderModal();
  }

  function closeModal() {
    document.querySelectorAll('#agy-reverse-proxy-backdrop').forEach((el) => el.remove());
    returnFocus?.focus?.();
    returnFocus = null;
  }

  function openModal() {
    if (disposed) return;
    ensureStyle();
    if (document.getElementById('agy-reverse-proxy-backdrop')) {
      renderModal();
      refresh();
      return;
    }
    returnFocus = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.id = 'agy-reverse-proxy-backdrop';
    backdrop.setAttribute('data-ag-localization-skip', 'true');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.body.appendChild(backdrop);
    refresh();
    renderModal();
    document.getElementById('agy-rp-close-btn')?.focus();
  }

  const HIGHER_OVERLAY_SEL = '#agy-mermaid-lightbox, .agy-ms-image-preview-overlay, #agy-command-palette-backdrop, #agy-account-menu, #agy-network-doctor-backdrop, #agy-notifier-backdrop, #agy-history-search-backdrop, #agy-pinboard-backdrop, #agy-context-health-backdrop, #agy-prompt-vault-backdrop, .agy-ms-modal-backdrop, #agy-model-manager-backdrop, #agy-token-stats-backdrop';

  function onKeyDown(e) {
    if (e.key === 'Escape' && document.getElementById('agy-reverse-proxy-backdrop')) {
      if (document.querySelector(HIGHER_OVERLAY_SEL)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      closeModal();
    }
  }

  function renderModal() {
    const backdrop = document.getElementById('agy-reverse-proxy-backdrop');
    if (!backdrop) return;
    let modal = document.getElementById('agy-reverse-proxy-modal');
    if (!modal) {
      modal = document.createElement('section');
      modal.id = 'agy-reverse-proxy-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'agy-rp-heading');
      modal.setAttribute('data-ag-localization-skip', 'true');
      backdrop.appendChild(modal);
    }

    const p = proxyState;
    const enabled = Boolean(p?.enabled ?? window.__agySuiteSettings?.reverseProxy);
    const running = Boolean(p?.running && enabled);
    const port = p?.port || 19824;
    const activePort = p?.activePort || port;
    const strategy = p?.strategy || 'round-robin';
    const apiKey = p?.apiKey || '';
    const accounts = Array.isArray(p?.accounts) ? p.accounts : [];
    const selectedEmails = Array.isArray(p?.poolEmails) ? p.poolEmails : [];
    const selectedSet = new Set(selectedEmails.map((e) => e.toLowerCase()));
    const selectedVisibleCount = accounts.filter((a) => selectedSet.has(a.email.toLowerCase())).length;

    modal.replaceChildren();

    // Header
    const head = document.createElement('div');
    head.className = 'agy-rp-header';
    const titleBox = document.createElement('div');
    const titleRow = document.createElement('div');
    titleRow.className = 'agy-rp-title-row';
    const h2 = document.createElement('h2');
    h2.id = 'agy-rp-heading';
    h2.className = 'agy-rp-title';
    h2.textContent = text('🌐 本地 API 反代网关', '🌐 Local API Reverse Proxy');
    const badge = document.createElement('span');
    badge.className = 'agy-rp-badge';
    badge.dataset.running = String(running);
    badge.textContent = running
      ? text(`● 运行中 · 127.0.0.1:${activePort}`, `● Running · 127.0.0.1:${activePort}`)
      : enabled
      ? text('● 已启用', '● Enabled')
      : text('默认关闭', 'Default Off');
    titleRow.append(h2, badge);
    const sub = document.createElement('p');
    sub.className = 'agy-rp-sub';
    sub.textContent = text(
      '独立功能组件 (antigravity-reverse-proxy) · 自由勾选已授权账号组成反代池',
      'Standalone module (antigravity-reverse-proxy) · Select authorized accounts into the pool'
    );
    titleBox.append(titleRow, sub);
    const closeBtn = document.createElement('button');
    closeBtn.id = 'agy-rp-close-btn';
    closeBtn.type = 'button';
    closeBtn.className = 'agy-rp-close';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', text('关闭', 'Close'));
    closeBtn.onclick = closeModal;
    head.append(titleBox, closeBtn);
    modal.appendChild(head);

    // Explicit Ban-Risk Notice Banner
    const risk = document.createElement('div');
    risk.id = 'agy-proxy-risk-warning';
    risk.textContent = text(
      '⚠️ 风险提示：反代存在风险，可能导致账号 Antigravity 功能被封禁或封号。本功能默认关闭，仅监听本机回环地址 (127.0.0.1)，请充分知晓并自愿承担风险后谨慎开启。',
      '⚠️ Risk Warning: Reverse-proxying carries risk and may lead to Antigravity feature suspension or Google account bans. Disabled by default and loopback-only (127.0.0.1); enable at your own risk.'
    );
    modal.appendChild(risk);

    // Master Enable/Disable Switch Card
    const switchCard = document.createElement('div');
    switchCard.className = 'agy-rp-card';
    const swRow = document.createElement('label');
    swRow.className = 'agy-rp-row';
    swRow.style.cursor = 'pointer';
    const swLeft = document.createElement('div');
    const swTitle = document.createElement('div');
    swTitle.style.fontWeight = '600';
    swTitle.textContent = text('启用本地 API 反代服务', 'Enable Local API Reverse Proxy Server');
    const swDesc = document.createElement('div');
    swDesc.style.cssText = 'font-size:11.5px;opacity:.65;margin-top:2px';
    swDesc.textContent = text(
      '支持 OpenAI (/v1) · Anthropic (/v1/messages) · Gemini (/v1beta) 三协议，遇到 429 自动冷却并切换池内下一个账号',
      'Serves OpenAI (/v1), Anthropic (/v1/messages), and Gemini (/v1beta) with automatic 429 cooldown failover'
    );
    swLeft.append(swTitle, swDesc);
    const swInput = document.createElement('input');
    swInput.type = 'checkbox';
    swInput.className = 'agy-rp-switch';
    swInput.setAttribute('role', 'switch');
    swInput.dataset.proxyMasterToggle = 'true';
    swInput.checked = enabled;
    swInput.disabled = saving;
    swInput.onchange = () =>
      mutate(
        { enabled: swInput.checked },
        swInput.checked
          ? text(`本地 API 反代已启动 (127.0.0.1:${port})`, `Reverse proxy started on 127.0.0.1:${port}`)
          : text('本地 API 反代已关闭', 'Reverse proxy stopped')
      );
    swRow.append(swLeft, swInput);
    switchCard.appendChild(swRow);
    modal.appendChild(switchCard);

    // Account Pool Picker Card
    const poolCard = document.createElement('div');
    poolCard.className = 'agy-rp-card';
    const poolHead = document.createElement('div');
    poolHead.className = 'agy-rp-pool-head';
    const poolTitle = document.createElement('span');
    poolTitle.style.fontWeight = '600';
    poolTitle.textContent = text(
      `反代账号池（已选 ${selectedVisibleCount} / ${accounts.length} 个已授权账号）`,
      `Reverse Proxy Account Pool (${selectedVisibleCount} / ${accounts.length} authorized)`
    );
    const poolActions = document.createElement('div');
    poolActions.className = 'agy-rp-pool-actions';
    const btnAll = document.createElement('button');
    btnAll.type = 'button';
    btnAll.id = 'agy-proxy-select-all';
    btnAll.className = 'agy-rp-btn';
    btnAll.textContent = text('全选', 'Select all');
    btnAll.disabled = saving || !accounts.length;
    btnAll.onclick = () =>
      mutate({ poolEmails: accounts.map((a) => a.email) }, text('已将全部已授权账号加入反代池', 'Added all authorized accounts to pool'));
    const btnNone = document.createElement('button');
    btnNone.type = 'button';
    btnNone.id = 'agy-proxy-select-none';
    btnNone.className = 'agy-rp-btn';
    btnNone.textContent = text('清空', 'Clear');
    btnNone.disabled = saving || !selectedEmails.length;
    btnNone.onclick = () => mutate({ poolEmails: [] }, text('已清空反代账号池', 'Cleared proxy pool'));
    const btnRef = document.createElement('button');
    btnRef.type = 'button';
    btnRef.id = 'agy-proxy-refresh';
    btnRef.className = 'agy-rp-btn';
    btnRef.textContent = '↻';
    btnRef.title = text('刷新已授权账号列表', 'Refresh authorized accounts');
    btnRef.disabled = loading;
    btnRef.onclick = () => refresh();
    poolActions.append(btnAll, btnNone, btnRef);
    poolHead.append(poolTitle, poolActions);
    poolCard.appendChild(poolHead);

    const poolList = document.createElement('div');
    poolList.id = 'agy-proxy-pool-list';
    if (!p && loading) {
      const msg = document.createElement('div');
      msg.style.cssText = 'font-size:12px;opacity:.65;padding:8px 2px';
      msg.textContent = text('正在加载已授权账号…', 'Loading authorized accounts…');
      poolList.appendChild(msg);
    } else if (!accounts.length) {
      const msg = document.createElement('div');
      msg.style.cssText = 'font-size:12px;opacity:.65;padding:8px 2px';
      msg.textContent = text(
        '暂未检测到已授权账号，请先在「设置 → 账户」登录或添加 Google 账号。',
        'No authorized accounts found yet. Add Google accounts in Settings → Account first.'
      );
      poolList.appendChild(msg);
    } else {
      for (const acc of accounts) {
        const lower = acc.email.toLowerCase();
        const checked = selectedSet.has(lower);
        const item = document.createElement('label');
        item.className = 'agy-rp-pool-item';
        item.dataset.selected = String(checked);
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'suite-pool-check';
        cb.dataset.proxyEmail = acc.email;
        cb.checked = checked;
        cb.disabled = saving;
        cb.onchange = () => {
          const next = new Set(selectedEmails.map((e) => e.toLowerCase()));
          if (cb.checked) next.add(lower);
          else next.delete(lower);
          mutate({ poolEmails: [...next] });
        };
        const info = document.createElement('span');
        info.className = 'agy-rp-acc-info';
        const nameLine = document.createElement('span');
        nameLine.className = 'agy-rp-acc-name';
        nameLine.textContent = acc.label || acc.name || acc.email;
        if (acc.isCurrent) {
          const cur = document.createElement('span');
          cur.className = 'agy-rp-pill';
          cur.dataset.tone = 'ok';
          cur.textContent = text('当前账号', 'Active');
          nameLine.appendChild(cur);
        }
        if (acc.planTier) {
          const tier = document.createElement('span');
          tier.className = 'agy-rp-pill';
          tier.textContent = acc.planTier;
          nameLine.appendChild(tier);
        }
        if (typeof acc.quotaPercent === 'number') {
          const q = document.createElement('span');
          q.className = 'agy-rp-pill';
          q.textContent = `Gemini ${acc.quotaPercent}%`;
          nameLine.appendChild(q);
        }
        if (acc.cooldownUntil && acc.cooldownUntil > Date.now()) {
          const cd = document.createElement('span');
          cd.className = 'agy-rp-pill';
          cd.dataset.tone = 'warn';
          cd.textContent = text(
            `冷却 ${Math.ceil((acc.cooldownUntil - Date.now()) / 1000)}s`,
            `Cooldown ${Math.ceil((acc.cooldownUntil - Date.now()) / 1000)}s`
          );
          nameLine.appendChild(cd);
        } else if (acc.authError) {
          const ae = document.createElement('span');
          ae.className = 'agy-rp-pill';
          ae.dataset.tone = 'warn';
          ae.textContent = text('需重授', 'Reauth');
          nameLine.appendChild(ae);
        }
        const emailLine = document.createElement('span');
        emailLine.className = 'agy-rp-acc-email';
        emailLine.textContent =
          acc.email + (acc.requests ? ` · ${text(`已代理 ${acc.requests} 次`, `${acc.requests} reqs`)}` : '');
        info.append(nameLine, emailLine);
        item.append(cb, info);
        poolList.appendChild(item);
      }
    }
    poolCard.appendChild(poolList);
    modal.appendChild(poolCard);

    // Gateway Settings & Endpoints Card
    const cfgCard = document.createElement('div');
    cfgCard.className = 'agy-rp-card';
    const grid = document.createElement('div');
    grid.className = 'agy-rp-grid';

    const portField = document.createElement('label');
    portField.className = 'agy-rp-field';
    const portLbl = document.createElement('span');
    portLbl.textContent = text('本机监听端口 (127.0.0.1)', 'Loopback Port (127.0.0.1)');
    const portInput = document.createElement('input');
    portInput.type = 'number';
    portInput.id = 'agy-proxy-port';
    portInput.min = '1024';
    portInput.max = '65535';
    portInput.value = String(port);
    portInput.disabled = saving;
    portInput.onchange = () => {
      const nextPort = Number(portInput.value);
      if (Number.isInteger(nextPort) && nextPort !== port) mutate({ port: nextPort });
    };
    portField.append(portLbl, portInput);

    const stratField = document.createElement('label');
    stratField.className = 'agy-rp-field';
    const stratLbl = document.createElement('span');
    stratLbl.textContent = text('账号池调度策略', 'Pool Routing Strategy');
    const stratSel = document.createElement('select');
    stratSel.id = 'agy-proxy-strategy';
    stratSel.disabled = saving;
    for (const [val, zh, en] of [
      ['round-robin', '轮询均衡（推荐）', 'Round-robin (Recommended)'],
      ['highest-quota', '优先高余量账号', 'Highest quota first'],
      ['sticky', '同会话粘性复用', 'Sticky per session'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text(zh, en);
      stratSel.appendChild(opt);
    }
    stratSel.value = strategy;
    stratSel.onchange = () => mutate({ strategy: stratSel.value });
    stratField.append(stratLbl, stratSel);
    grid.append(portField, stratField);
    cfgCard.appendChild(grid);

    // Local API Key row
    const keyField = document.createElement('div');
    keyField.className = 'agy-rp-field';
    const keyLbl = document.createElement('span');
    keyLbl.textContent = text('本机鉴权 API Key（用于外部客户端 Authorization / x-api-key）', 'Local Proxy API Key');
    const keyInline = document.createElement('div');
    keyInline.className = 'agy-rp-inline';
    const keyCode = document.createElement('span');
    keyCode.className = 'agy-rp-code';
    keyCode.textContent = apiKey ? `${apiKey.slice(0, 16)}••••${apiKey.slice(-4)}` : '—';
    const keyCopy = document.createElement('button');
    keyCopy.type = 'button';
    keyCopy.className = 'agy-rp-btn';
    keyCopy.textContent = text('复制 Key', 'Copy Key');
    keyCopy.disabled = !apiKey;
    keyCopy.onclick = () => copyValue(apiKey, text('已复制本机反代 API Key', 'Copied local proxy API key'));
    const keyRot = document.createElement('button');
    keyRot.type = 'button';
    keyRot.className = 'agy-rp-btn';
    keyRot.textContent = text('重置 Key', 'Rotate Key');
    keyRot.disabled = saving;
    keyRot.onclick = () => mutate({ action: 'rotateKey' }, text('已生成新的本机反代 API Key', 'Generated new local proxy API key'));
    keyInline.append(keyCode, keyCopy, keyRot);
    keyField.append(keyLbl, keyInline);
    cfgCard.appendChild(keyField);

    // Protocol endpoints
    const eps = document.createElement('div');
    eps.className = 'agy-rp-endpoints';
    for (const [tag, url] of [
      ['OpenAI', `http://127.0.0.1:${activePort}/v1`],
      ['Anthropic', `http://127.0.0.1:${activePort}`],
      ['Gemini', `http://127.0.0.1:${activePort}/v1beta`],
    ]) {
      const row = document.createElement('div');
      row.className = 'agy-rp-ep-row';
      const t = document.createElement('span');
      t.className = 'agy-rp-ep-tag';
      t.textContent = tag;
      const code = document.createElement('span');
      code.className = 'agy-rp-code';
      code.textContent = url;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'agy-rp-btn';
      btn.textContent = text('复制', 'Copy');
      btn.onclick = () => copyValue(url, text(`已复制 ${tag} 接入地址`, `Copied ${tag} endpoint`));
      row.append(t, code, btn);
      eps.appendChild(row);
    }
    cfgCard.appendChild(eps);
    modal.appendChild(cfgCard);

    // Footer status & live telemetry
    const footer = document.createElement('div');
    footer.className = 'agy-rp-status';
    footer.dataset.error = String(noticeError);
    const leftStat = document.createElement('span');
    leftStat.textContent =
      noticeText ||
      (p?.lastError
        ? `⚠️ ${p.lastError}`
        : text('配置保存在 antigravity-reverse-proxy/data/reverse-proxy.json', 'Saved in antigravity-reverse-proxy/data/reverse-proxy.json'));
    const rightStat = document.createElement('span');
    rightStat.textContent = p?.stats?.totalRequests
      ? text(
          `转发 ${p.stats.totalRequests} 次 · 成功 ${p.stats.successCount} · 故障转移 ${p.stats.failoverCount}`,
          `${p.stats.totalRequests} reqs · ${p.stats.successCount} ok · ${p.stats.failoverCount} failovers`
        )
      : text('仅本机回环可见 (127.0.0.1)', 'Loopback only (127.0.0.1)');
    footer.append(leftStat, rightStat);
    modal.appendChild(footer);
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

  function mountSidebarEntry() {
    if (disposed) return;
    ensureStyle();
    const enabled = Boolean(window.__agySuiteSettings?.reverseProxy);
    const existing = document.getElementById('agy-rp-sidebar-btn');
    if (!enabled) {
      existing?.remove();
      return;
    }
    const rawAnchor =
      document.getElementById('agy-ms-usage') ||
      document.querySelector('[data-agy-custom-api-nav="1"]') ||
      document.getElementById('agy-suite-sidebar-button') ||
      document.querySelector('a[href="/customizations"]');
    const anchor = rawAnchor ? resolveSidebarAnchorRow(rawAnchor) : null;
    if (!anchor?.parentElement) return;
    let btn = existing;
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'agy-rp-sidebar-btn';
      btn.type = 'button';
      btn.setAttribute('data-ag-localization-skip', 'true');
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.innerHTML =
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><span></span><i id="agy-rp-sidebar-dot" aria-hidden="true"></i>';
      btn.onclick = openModal;
    }
    const label = text('本地 API 反代', 'Local API Proxy');
    const span = btn.querySelector('span');
    if (span && span.textContent !== label) span.textContent = label;
    if (anchor.nextElementSibling !== btn) anchor.after(btn);
  }

  let mountTimer = null;
  let mountRaf = 0;
  function scheduleMount() {
    if (disposed || mountTimer || mountRaf) return;
    mountTimer = setTimeout(() => {
      mountTimer = null;
      if (disposed) return;
      mountRaf = requestAnimationFrame(() => {
        mountRaf = 0;
        if (!disposed) mountSidebarEntry();
      });
    }, 120);
  }

  const onSettingsUpdated = () => {
    mountSidebarEntry();
    if (document.getElementById('agy-reverse-proxy-backdrop')) renderModal();
  };

  window.addEventListener('agy-suite-settings-updated', onSettingsUpdated);
  document.addEventListener('keydown', onKeyDown);
  const observer = new MutationObserver((mutations) => {
    if (disposed) return;
    for (const m of mutations) {
      if (m.target instanceof Element && m.target.closest('#agy-rp-sidebar-btn, #agy-reverse-proxy-backdrop')) continue;
      scheduleMount();
      break;
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  mountSidebarEntry();

  const apiObj = { openModal, closeModal, refresh };
  window.__agyReverseProxy = apiObj;
  window.__agyReverseProxyCleanup = () => {
    disposed = true;
    observer.disconnect();
    if (mountTimer) { clearTimeout(mountTimer); mountTimer = null; }
    if (mountRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(mountRaf); mountRaf = 0; }
    window.removeEventListener('agy-suite-settings-updated', onSettingsUpdated);
    document.removeEventListener('keydown', onKeyDown);
    closeModal();
    document.querySelectorAll('#agy-rp-sidebar-btn').forEach((el) => el.remove());
    style.remove();
    if (window.__agyReverseProxy === apiObj) delete window.__agyReverseProxy;
  };
})();
