/**
 * Antigravity Settings -> Account Native Multi-Account Switcher Widget
 * Automatically mounts inside the "设置 -> 账户 (Settings -> Account)" page
 * and talks to the local Account Switcher service on http://127.0.0.1:19823
 */
(() => {
  const API_BASE = "http://127.0.0.1:19823";
  const WIDGET_ID = "agy-settings-account-switcher";
  const STYLE_ID = "agy-settings-account-switcher-style";
  const t = (cn, en) => (window.__agySuiteSettings?.i18n === false ? en : cn);

  if (window.__agySettingsInjectorCleanup) {
    try {
      window.__agySettingsInjectorCleanup();
    } catch (_) {}
  }

  const css = `
    #${WIDGET_ID} {
      margin: 16px 0 20px 0;
      padding: 16px 18px;
      border-radius: 12px;
      border: 1px solid var(--agy-border-default, rgba(20, 20, 19, 0.12));
      background: var(--agy-bg-secondary, rgba(255, 255, 255, 0.75));
      color: var(--agy-text-primary, #141413);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
    }
    .dark #${WIDGET_ID}, [data-theme="dark"] #${WIDGET_ID}, .theme-dark #${WIDGET_ID} {
      background: rgba(40, 39, 37, 0.85);
      border-color: rgba(236, 233, 226, 0.14);
      color: #ECE9E2;
    }
    #${WIDGET_ID} * {
      box-sizing: border-box;
    }
    .agy-as-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .agy-as-title-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .agy-as-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 600;
      margin: 0;
    }
    .agy-as-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #D97757;
      box-shadow: 0 0 0 3px rgba(217, 119, 87, 0.18);
    }
    .agy-as-sub {
      font-size: 12px;
      opacity: 0.68;
      margin: 0;
    }
    .agy-as-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .agy-as-btn {
      padding: 5px 11px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      border: 1px solid rgba(20, 20, 19, 0.15);
      background: transparent;
      color: inherit;
      transition: all 0.15s ease;
    }
    .agy-as-btn:hover:not(:disabled) {
      border-color: #D97757;
      color: #D97757;
    }
    .agy-as-btn-primary {
      background: #D97757;
      color: #FFFFFF !important;
      border-color: #D97757;
      font-weight: 600;
    }
    .agy-as-btn-primary:hover:not(:disabled) {
      background: #C46344;
      border-color: #C46344;
    }
    .agy-as-status {
      margin-bottom: 10px;
      padding: 9px 12px;
      border-radius: 8px;
      font-size: 12.5px;
      font-weight: 500;
      background: rgba(217, 119, 87, 0.12);
      border: 1px solid rgba(217, 119, 87, 0.35);
      display: none;
    }
    .agy-as-status.show {
      display: block;
    }
    .agy-as-drawer {
      margin-bottom: 12px;
      padding: 12px;
      border-radius: 10px;
      border: 1px dashed rgba(217, 119, 87, 0.45);
      background: rgba(217, 119, 87, 0.04);
      display: none;
      flex-direction: column;
      gap: 9px;
    }
    .agy-as-drawer.show {
      display: flex;
    }
    .agy-as-input-row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .agy-as-input {
      flex: 1;
      min-width: 180px;
      padding: 6px 10px;
      border-radius: 7px;
      border: 1px solid rgba(20, 20, 19, 0.18);
      background: rgba(255, 255, 255, 0.8);
      color: #141413;
      font-size: 12.5px;
      outline: none;
    }
    .agy-as-input:focus {
      border-color: #D97757;
    }
    .dark .agy-as-input, [data-theme="dark"] .agy-as-input, .theme-dark .agy-as-input {
      background: #1B1A18;
      color: #ECE9E2;
      border-color: rgba(236, 233, 226, 0.2);
    }
    .dark .agy-as-tag, [data-theme="dark"] .agy-as-tag, .theme-dark .agy-as-tag {
      background: rgba(236, 233, 226, 0.11);
    }
    .dark .agy-as-btn, [data-theme="dark"] .agy-as-btn, .theme-dark .agy-as-btn {
      border-color: rgba(236, 233, 226, 0.18);
    }
    .agy-as-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .agy-as-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 11px 13px;
      border-radius: 10px;
      border: 1.5px solid rgba(20, 20, 19, 0.10);
      background: rgba(255, 255, 255, 0.55);
      transition: all 0.15s ease;
    }
    .dark .agy-as-card, [data-theme="dark"] .agy-as-card, .theme-dark .agy-as-card {
      background: rgba(255, 255, 255, 0.04);
      border-color: rgba(255, 255, 255, 0.10);
    }
    .agy-as-card.switchable {
      cursor: pointer;
    }
    .agy-as-card.switchable:hover {
      border-color: #D97757;
      box-shadow: 0 3px 12px rgba(217, 119, 87, 0.10);
      transform: translateY(-1px);
    }
    .agy-as-card.current {
      border-color: #2E7D47;
      background: rgba(46, 125, 71, 0.05);
    }
    .agy-as-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .agy-as-user {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1;
    }
    .agy-as-avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: rgba(217, 119, 87, 0.15);
      color: #D97757;
      font-weight: 700;
      font-size: 13px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      flex-shrink: 0;
    }
    .agy-as-avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .agy-as-meta {
      min-width: 0;
      flex: 1;
    }
    .agy-as-name-line {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .agy-as-name {
      font-weight: 600;
      font-size: 13px;
    }
    .agy-as-tag {
      font-size: 11px;
      padding: 1px 7px;
      border-radius: 99px;
      background: rgba(20, 20, 19, 0.06);
      opacity: 0.85;
      cursor: pointer;
    }
    .agy-as-tag:hover {
      color: #D97757;
      opacity: 1;
    }
    .agy-as-inline-edit {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .agy-as-inline-input {
      width: 132px;
      padding: 2px 7px;
      border-radius: 6px;
      border: 1px solid #D97757;
      background: rgba(255, 255, 255, 0.92);
      color: #141413;
      font-size: 11.5px;
      outline: none;
    }
    .dark .agy-as-inline-input, [data-theme="dark"] .agy-as-inline-input, .theme-dark .agy-as-inline-input {
      background: #1B1A18;
      color: #ECE9E2;
    }
    .agy-as-inline-btn {
      padding: 1px 6px;
      border-radius: 5px;
      font-size: 11px;
      line-height: 1.4;
      cursor: pointer;
      border: 1px solid rgba(20, 20, 19, 0.18);
      background: transparent;
      color: inherit;
    }
    .agy-as-inline-btn.save {
      background: #D97757;
      border-color: #D97757;
      color: #FFFFFF;
    }
    .agy-as-btn-danger-confirm {
      border-color: #C94A4A !important;
      color: #C94A4A !important;
      background: rgba(201, 74, 74, 0.10) !important;
      font-weight: 600;
    }
    .agy-as-email {
      font-size: 12px;
      opacity: 0.72;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .agy-as-badge-active {
      font-size: 11.5px;
      font-weight: 600;
      color: #2E7D47;
      background: rgba(46, 125, 71, 0.12);
      padding: 3px 10px;
      border-radius: 99px;
      white-space: nowrap;
    }
    .agy-as-quotas {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
      padding-top: 7px;
      border-top: 1px solid rgba(20, 20, 19, 0.07);
    }
    @media (max-width: 480px) {
      .agy-as-quotas {
        grid-template-columns: 1fr;
      }
    }
    .dark .agy-as-quotas, [data-theme="dark"] .agy-as-quotas, .theme-dark .agy-as-quotas {
      border-top-color: rgba(236, 233, 226, 0.09);
    }
    .agy-as-qitem {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 11px;
      opacity: 0.88;
      padding: 5px 8px;
      border-radius: 7px;
      background: rgba(20, 20, 19, 0.025);
    }
    .dark .agy-as-qitem, [data-theme="dark"] .agy-as-qitem, .theme-dark .agy-as-qitem {
      background: rgba(255, 255, 255, 0.03);
    }
    .agy-as-qitem.gemini-primary {
      opacity: 1;
      background: rgba(217, 119, 87, 0.08);
      border: 1px solid rgba(217, 119, 87, 0.22);
    }
    .dark .agy-as-qitem.gemini-primary, [data-theme="dark"] .agy-as-qitem.gemini-primary, .theme-dark .agy-as-qitem.gemini-primary {
      background: rgba(217, 119, 87, 0.13);
      border-color: rgba(217, 119, 87, 0.30);
    }
    .agy-as-qrow {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 6px;
    }
    .agy-as-qlabel {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-weight: 500;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .agy-as-qitem.gemini-primary .agy-as-qlabel {
      font-weight: 600;
      color: #B85A3A;
    }
    .dark .agy-as-qitem.gemini-primary .agy-as-qlabel, [data-theme="dark"] .agy-as-qitem.gemini-primary .agy-as-qlabel, .theme-dark .agy-as-qitem.gemini-primary .agy-as-qlabel {
      color: #F09B7E;
    }
    .agy-as-qreset {
      font-size: 10px;
      opacity: 0.68;
      font-weight: 400;
    }
    .agy-as-tier {
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 7px;
      border-radius: 99px;
      background: rgba(217, 119, 87, 0.13);
      color: #C46344;
    }
    .dark .agy-as-tier, [data-theme="dark"] .agy-as-tier, .theme-dark .agy-as-tier {
      background: rgba(217, 119, 87, 0.2);
      color: #F09B7E;
    }
    .agy-as-qbar {
      height: 4px;
      border-radius: 99px;
      background: rgba(20, 20, 19, 0.10);
      overflow: hidden;
    }
    .dark .agy-as-qbar, [data-theme="dark"] .agy-as-qbar, .theme-dark .agy-as-qbar {
      background: rgba(255, 255, 255, 0.12);
    }
    .agy-as-qfill {
      height: 100%;
      background: #D97757;
      border-radius: 99px;
    }
    .agy-as-qfill.high {
      background: #2E7D47;
    }
    .agy-as-qfill.low {
      background: #C94A4A;
    }
  `;

  function ensureStyle() {
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      el.setAttribute("data-ag-localization-skip", "true");
      (document.head || document.documentElement).appendChild(el);
    }
    if (el.textContent !== css) el.textContent = css;
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let oauthPollTimer = null;
  let initialFetchTimer = null;
  let statusHideTimer = null;
  let mountScheduleTimer = null;
  let disposed = false;
  let latestAccounts = null;
  let activeRefreshCopy = null;

  function findAccountSettingsAnchor() {
    // Only scan when the Settings container or /settings route is active to avoid full-DOM button scans
    const settingsRoot = document.querySelector('[data-testid="settings-content"]');
    const onSettingsRoute = /\/settings(?:\/|$)/i.test(window.location.pathname || "");
    if (!settingsRoot && !onSettingsRoute) return null;
    const scope = settingsRoot || document;
    const buttons = Array.from(scope.querySelectorAll("button"));
    const signOutBtn = buttons.find((b) => {
      const text = (b.textContent || "").trim();
      return text === "退出登录" || text === "Sign out" || text === "Sign Out" || text === "Log out";
    });
    if (!signOutBtn) return null;

    // Walk up to find the row/card container that holds the email + sign out button
    let curr = signOutBtn.parentElement;
    while (curr && curr !== document.body) {
      const text = curr.textContent || "";
      if (
        (text.includes("@") || text.includes("电子邮箱") || text.includes("Email")) &&
        curr.parentElement
      ) {
        return curr;
      }
      curr = curr.parentElement;
    }
    return signOutBtn.parentElement;
  }

  function buildWidgetElement() {
    const root = document.createElement("div");
    root.id = WIDGET_ID;
    root.setAttribute("data-ag-localization-skip", "true");
    root.innerHTML = `
      <div class="agy-as-header">
        <div class="agy-as-title-wrap">
          <div class="agy-as-title">
            <span class="agy-as-dot"></span>
            <span data-as-i18n="title"></span>
          </div>
          <p class="agy-as-sub" data-as-i18n="sub"></p>
        </div>
        <div class="agy-as-actions">
          <button type="button" class="agy-as-btn" data-as-action="refresh"></button>
          <button type="button" class="agy-as-btn agy-as-btn-primary" data-as-action="toggle-add"></button>
        </div>
      </div>

      <div class="agy-as-status" data-as-role="status"></div>

      <div class="agy-as-drawer" data-as-role="drawer">
        <div style="font-size:12.5px;font-weight:600;" data-as-i18n="drawer-title"></div>
        <div class="agy-as-input-row">
          <input type="text" class="agy-as-input" data-as-role="label-input" />
          <button type="button" class="agy-as-btn agy-as-btn-primary" data-as-action="oauth-open"></button>
          <button type="button" class="agy-as-btn" data-as-action="oauth-copy"></button>
        </div>
        <div class="agy-as-input-row" data-as-role="manual-row" style="display:none;">
          <input type="text" class="agy-as-input" data-as-role="manual-input" />
          <button type="button" class="agy-as-btn" data-as-action="oauth-manual"></button>
        </div>
      </div>

      <div class="agy-as-list" data-as-role="list">
        <div style="font-size:12px;opacity:0.7;" data-as-i18n="loading"></div>
      </div>
    `;

    const statusEl = root.querySelector('[data-as-role="status"]');
    const drawerEl = root.querySelector('[data-as-role="drawer"]');
    const listEl = root.querySelector('[data-as-role="list"]');
    const labelInput = root.querySelector('[data-as-role="label-input"]');
    const manualRow = root.querySelector('[data-as-role="manual-row"]');
    const manualInput = root.querySelector('[data-as-role="manual-input"]');

    function applyStaticCopy() {
      const setTxt = (sel, val) => {
        const el = root.querySelector(sel);
        if (el) el.textContent = val;
      };
      setTxt('[data-as-i18n="title"]', t("多账号快速切换", "Multi-Account Quick Switcher"));
      setTxt(
        '[data-as-i18n="sub"]',
        t(
          "点击下方任意非当前账号即可无感切换（免退回登录页，约 2 秒自动生效）",
          "Click any saved account below to hot-switch seamlessly without signing out (~2s)"
        )
      );
      setTxt('[data-as-action="refresh"]', t("刷新额度", "Refresh quotas"));
      setTxt('[data-as-action="toggle-add"]', t("+ 添加一个新的账号", "+ Add account"));
      setTxt(
        '[data-as-i18n="drawer-title"]',
        t("添加新 Google 账号（无需退出当前账号）", "Add a Google account (no sign-out required)")
      );
      labelInput.placeholder = t(
        "账号备注（可选，如：备用账号 / 工作号）",
        "Account label (optional, e.g. Backup / Work)"
      );
      setTxt('[data-as-action="oauth-open"]', t("在浏览器中选择账号授权", "Authorize in browser"));
      const copyBtn = root.querySelector('[data-as-action="oauth-copy"]');
      if (copyBtn) {
        copyBtn.textContent = t("复制授权链接", "Copy auth link");
        copyBtn.title = t(
          "可粘贴到无痕窗口或其他浏览器分身登录新账号",
          "Paste into an incognito window or another browser profile"
        );
      }
      manualInput.placeholder = t(
        "正在等待浏览器授权完成… 若浏览器未自动回调，可在此粘贴回调 URL",
        "Waiting for browser OAuth… Paste callback URL here if redirect fails"
      );
      setTxt('[data-as-action="oauth-manual"]', t("手动提交", "Submit"));
      setTxt('[data-as-i18n="loading"]', t("正在加载已保存的账户列表…", "Loading saved accounts…"));
    }
    applyStaticCopy();

    async function apiRequest(endpoint, bodyObj = null, maxRetries = 3) {
      if (bodyObj !== null) maxRetries = 0;
      let lastErr = null;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const opts = bodyObj !== null
            ? { method: "POST", body: JSON.stringify(bodyObj) }
            : { method: "GET" };
          opts.signal = AbortSignal.timeout(30000);
          const r = await fetch(`${API_BASE}${endpoint}`, opts);
          const d = await r.json();
          if (d && Array.isArray(d.accounts)) {
            window.dispatchEvent(new CustomEvent('agy-accounts-updated',{detail:d.accounts}));
            try {
              localStorage.setItem("__agy_saved_accounts__", JSON.stringify(d.accounts));
            } catch (_) {}
          }
          return d;
        } catch (err) {
          lastErr = err;
          if (window.agyAccountSwitcher && typeof window.agyAccountSwitcher.wake === "function") {
            try {
              window.agyAccountSwitcher.wake();
            } catch (_) {}
          }
          if (attempt < maxRetries) {
            await new Promise((res) => setTimeout(res, 500));
          }
        }
      }
      throw lastErr || new Error(t("连接本地服务失败", "Failed to reach local account service"));
    }

    function setStatus(msg, autoHide = 0) {
      if (statusHideTimer) {
        clearTimeout(statusHideTimer);
        statusHideTimer = null;
      }
      if (!msg) {
        statusEl.classList.remove("show");
        return;
      }
      statusEl.textContent = msg;
      statusEl.classList.add("show");
      if (autoHide > 0) {
        statusHideTimer = setTimeout(() => {
          statusHideTimer = null;
          statusEl.classList.remove("show");
        }, autoHide);
      }
    }

    let autoQuotaSyncAt = 0;

    function formatShortReset(iso) {
      const ms = Date.parse(iso || "");
      if (!Number.isFinite(ms)) return "";
      const diff = ms - Date.now();
      if (diff <= 0) return "";
      if (diff < 60_000) return "<1m";
      if (diff < 3_600_000) return `${Math.ceil(diff / 60_000)}m`;
      if (diff < 86_400_000) {
        const h = Math.floor(diff / 3_600_000);
        const m = Math.floor((diff % 3_600_000) / 60_000);
        return m > 0 ? `${h}h${m}m` : `${h}h`;
      }
      const d = Math.floor(diff / 86_400_000);
      const h = Math.floor((diff % 86_400_000) / 3_600_000);
      return h > 0 ? `${d}d${h}h` : `${d}d`;
    }

    function renderQuotas(qs) {
      if (!qs || !Array.isArray(qs.groups)) return "";
      const orderedGroups = [...qs.groups].sort((a, b) => {
        const aGem = /gemini/i.test(a.displayName) ? 0 : 1;
        const bGem = /gemini/i.test(b.displayName) ? 0 : 1;
        return aGem - bGem;
      });
      const windowRank = (w) => (w === "weekly" ? 0 : w === "daily" ? 1 : w === "5h" ? 2 : 3);
      const cells = [];
      for (const g of orderedGroups) {
        const isGemini = /gemini/i.test(g.displayName);
        const orderedBuckets = [...(g.buckets || [])].sort(
          (a, b) => windowRank(a.window) - windowRank(b.window)
        );
        for (const b of orderedBuckets) {
          if (typeof b.remainingPercent !== "number") continue;
          const baseName = isGemini
            ? /^gemini\s+(pro|flash)/i.test(b.displayName || "")
              ? b.displayName
              : "Gemini"
            : "Claude/GPT";
          const win =
            b.window === "5h"
              ? "5h"
              : b.window === "daily"
              ? t("日", "day")
              : t("周", "wk");
          const resetHint = formatShortReset(b.resetTime);
          const pct = b.remainingPercent;
          const cls = pct >= 50 ? "high" : pct <= 15 ? "low" : "";
          cells.push(`
            <div class="agy-as-qitem ${isGemini ? "gemini-primary" : ""}" data-quota-family="${isGemini ? "gemini" : "3p"}">
              <div class="agy-as-qrow">
                <span class="agy-as-qlabel">
                  <span>${escapeHtml(baseName)} (${win})</span>
                  ${resetHint ? `<span class="agy-as-qreset">· ${escapeHtml(resetHint)}</span>` : ""}
                </span>
                <strong>${pct}%</strong>
              </div>
              <div class="agy-as-qbar">
                <div class="agy-as-qfill ${cls}" style="width:${Math.max(0, Math.min(100, pct))}%"></div>
              </div>
            </div>
          `);
        }
      }
      return cells.length ? `<div class="agy-as-quotas">${cells.join("")}</div>` : "";
    }

    function openInlineLabelEditor(tag, email, initialLabel) {
      if (!tag || !tag.parentElement) return;
      const parent = tag.parentElement;
      const wrap = document.createElement("span");
      wrap.className = "agy-as-inline-edit";
      wrap.addEventListener("click", (ev) => ev.stopPropagation());

      const input = document.createElement("input");
      input.type = "text";
      input.className = "agy-as-inline-input";
      input.value = initialLabel === t("备注", "Label") ? "" : initialLabel;
      input.placeholder = t("输入账号备注", "Account label");
      input.setAttribute("aria-label", t(`修改账号 ${email} 的备注名称`, `Edit label for ${email}`));

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "agy-as-inline-btn save";
      saveBtn.textContent = "✓";
      saveBtn.title = t("保存 (Enter)", "Save (Enter)");

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "agy-as-inline-btn";
      cancelBtn.textContent = "✕";
      cancelBtn.title = t("取消 (Esc)", "Cancel (Esc)");

      let closed = false;
      const cancel = () => {
        if (closed) return;
        closed = true;
        if (wrap.parentElement) wrap.replaceWith(tag);
      };
      const commit = async () => {
        if (closed) return;
        closed = true;
        const next = input.value.trim();
        saveBtn.disabled = true;
        input.disabled = true;
        try {
          const d = await apiRequest("/api/accounts/meta", { email, label: next });
          if (d.ok) {
            renderList(d.accounts);
            return;
          }
        } catch (err) {
          setStatus(t(`修改备注失败: ${err.message}`, `Failed to update label: ${err.message}`), 4000);
        }
        if (wrap.parentElement) wrap.replaceWith(tag);
      };

      saveBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        commit();
      });
      cancelBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        cancel();
      });
      input.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "Enter") {
          ev.preventDefault();
          commit();
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          cancel();
        }
      });

      wrap.append(input, saveBtn, cancelBtn);
      parent.replaceChild(wrap, tag);
      input.focus();
      input.select();
    }

    function renderList(accounts) {
      latestAccounts = Array.isArray(accounts) ? accounts : [];
      if (!Array.isArray(accounts) || accounts.length === 0) {
        listEl.innerHTML = `<div style="font-size:12px;opacity:0.75;">${escapeHtml(
          t(
            "暂无已保存账号，请点击右上角「+ 添加一个新的账号」。",
            'No saved accounts yet. Click "+ Add account" above to get started.'
          )
        )}</div>`;
        return;
      }

      let anchorEmail = "";
      if (accounts.every((a) => !a.isCurrent)) {
        const anchorText = findAccountSettingsAnchor()?.textContent || "";
        const m = anchorText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
        if (m) anchorEmail = m[0].toLowerCase();
      }

      listEl.innerHTML = accounts
        .map((acc) => {
          const isCurrent = Boolean(acc.isCurrent) || (Boolean(anchorEmail) && String(acc.email || "").toLowerCase() === anchorEmail);
          const init = (acc.name || acc.email || "U").trim().charAt(0).toUpperCase();
          const avatar = acc.picture
            ? `<img src="${escapeHtml(acc.picture)}" alt="" referrerpolicy="no-referrer" />`
            : `<span>${escapeHtml(init)}</span>`;

          const formattedTier = String(acc.planTier || "")
            .replace(/^Google\s+AI\s+/i, "AI ")
            .replace(/^Antigravity\s+Starter\s+Quota$/i, t("免费套餐", "Starter Quota"))
            .trim();
          const tierBadge = formattedTier && !/^antigravity$/i.test(formattedTier)
            ? `<span class="agy-as-tier">${escapeHtml(formattedTier)}</span>`
            : "";

          const right = isCurrent
            ? `<span class="agy-as-badge-active">${escapeHtml(t("● 当前使用中", "● Active"))}</span>`
            : `<button type="button" class="agy-as-btn agy-as-btn-primary" data-switch="${escapeHtml(acc.email)}">${escapeHtml(t("点击切换", "Switch"))}</button>
               <button type="button" class="agy-as-btn" data-remove="${escapeHtml(acc.email)}" title="${escapeHtml(t("从列表移除", "Remove from list"))}">✕</button>`;

          return `
            <div class="agy-as-card ${isCurrent ? "current" : "switchable"}" data-card-email="${escapeHtml(acc.email)}" data-current="${isCurrent}">
              <div class="agy-as-card-top">
                <div class="agy-as-user">
                  <div class="agy-as-avatar">${avatar}</div>
                  <div class="agy-as-meta">
                    <div class="agy-as-name-line">
                      <span class="agy-as-name">${escapeHtml(acc.name || acc.email)}</span>
                      ${tierBadge}
                      <span class="agy-as-tag" data-edit-tag="${escapeHtml(acc.email)}" title="${escapeHtml(t("点击修改备注", "Click to edit label"))}">${escapeHtml(acc.label || t("备注", "Label"))} ✎</span>
                    </div>
                    <div class="agy-as-email">${escapeHtml(acc.email)}</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  ${right}
                </div>
              </div>
              ${renderQuotas(acc.quotaSummary)}
            </div>
          `;
        })
        .join("");

      listEl.querySelectorAll("[data-edit-tag]").forEach((tag) => {
        tag.addEventListener("click", (e) => {
          e.stopPropagation();
          const email = tag.getAttribute("data-edit-tag");
          const cur = tag.textContent.replace(/\s*✎$/, "").trim();
          openInlineLabelEditor(tag, email, cur);
        });
      });

      listEl.querySelectorAll("[data-remove]").forEach((btn) => {
        let resetTimer = null;
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const email = btn.getAttribute("data-remove");
          if (btn.dataset.confirmPending !== "1") {
            btn.dataset.confirmPending = "1";
            btn.classList.add("agy-as-btn-danger-confirm");
            btn.textContent = t("确认移除?", "Confirm?");
            resetTimer = setTimeout(() => {
              if (!btn.isConnected) return;
              delete btn.dataset.confirmPending;
              btn.classList.remove("agy-as-btn-danger-confirm");
              btn.textContent = "✕";
            }, 4000);
            return;
          }
          if (resetTimer) clearTimeout(resetTimer);
          btn.disabled = true;
          try {
            const d = await apiRequest("/api/accounts/delete", { email });
            if (d.ok) renderList(d.accounts);
          } catch (err) {
            setStatus(t(`移除失败: ${err.message}`, `Failed to remove: ${err.message}`), 4000);
          }
        });
      });

      listEl.querySelectorAll(".agy-as-card.switchable").forEach((card) => {
        card.addEventListener("click", async () => {
          const email = card.getAttribute("data-card-email");
          if (!email) return;
          setStatus(
            t(
              `⚡ 正在为您无缝切换至 ${email}（自动续期凭证并热重载服务，约 2 秒后自动刷新窗口）…`,
              `⚡ Switching seamlessly to ${email} (refreshing token & hot-reloading, ~2s)…`
            )
          );
          try {
            const d = await apiRequest("/api/switch", { email });
            if (!d.ok) throw new Error(d.error || t("切换失败", "Switch failed"));
            setStatus(d.message || t(`正在切换至 ${email}…`, `Switching to ${email}…`));
          } catch (err) {
            setStatus(t(`切换失败: ${err.message}`, `Switch failed: ${err.message}`), 5000);
          }
        });
      });
    }

    activeRefreshCopy = () => {
      if (!root.isConnected) return;
      applyStaticCopy();
      if (latestAccounts) renderList(latestAccounts);
    };

    async function fetchAccounts() {
      if (disposed) return;
      try {
        const cached = JSON.parse(localStorage.getItem("__agy_saved_accounts__") || "null");
        if (Array.isArray(cached) && cached.length > 0) {
          renderList(cached);
        }
      } catch (_) {}
      try {
        const d = await apiRequest("/api/accounts", null, 5);
        if (disposed) return;
        if (d.ok && Array.isArray(d.accounts)) {
          renderList(d.accounts);
          const missingGemini = d.accounts.some((a) => {
            if (!a.hasRefreshToken) return false;
            const groups = a.quotaSummary?.groups || [];
            const gemGroup = groups.find((g) => /gemini/i.test(g.displayName));
            if (!gemGroup) return true;
            return (gemGroup.buckets || []).some((b) => b.bucketId === "gemini-primary");
          });
          if (missingGemini && Date.now() - autoQuotaSyncAt > 60_000) {
            autoQuotaSyncAt = Date.now();
            apiRequest("/api/accounts/quota", {})
              .then((q) => {
                if (!disposed && q && q.ok && Array.isArray(q.accounts)) renderList(q.accounts);
              })
              .catch(() => {});
          }
        }
      } catch (_) {
        if (disposed) return;
        const hasCached = Boolean(listEl.querySelector(".agy-as-card"));
        if (!hasCached) {
          listEl.innerHTML = `<div style="font-size:12px;color:#C94A4A;display:flex;align-items:center;gap:8px;">
            <span>${escapeHtml(t("本地切换服务未响应", "Local account service is not responding"))}</span>
            <button type="button" class="agy-as-btn" id="agy-as-retry-wake">${escapeHtml(t("点击一键唤醒", "Wake service"))}</button>
          </div>`;
          const retryBtn = listEl.querySelector("#agy-as-retry-wake");
          if (retryBtn) {
            retryBtn.addEventListener("click", () => {
              if (window.agyAccountSwitcher && typeof window.agyAccountSwitcher.wake === "function") {
                try { window.agyAccountSwitcher.wake(); } catch (_) {}
              }
              fetchAccounts();
            });
          }
        }
      }
    }

    function startPollingOAuth() {
      if (oauthPollTimer) clearInterval(oauthPollTimer);
      oauthPollTimer = setInterval(async () => {
        if (disposed) {
          clearInterval(oauthPollTimer);
          oauthPollTimer = null;
          return;
        }
        try {
          const d = await apiRequest("/api/oauth/status", null, 1);
          if (d.status === "completed" && d.account) {
            clearInterval(oauthPollTimer);
            oauthPollTimer = null;
            manualRow.style.display = "none";
            drawerEl.classList.remove("show");
            setStatus(
              t(
                `🎉 已成功添加账号 ${d.account.email}！直接点击该账号即可一键切换。`,
                `🎉 Added ${d.account.email}! Click the card to switch anytime.`
              ),
              6000
            );
            await fetchAccounts();
            setTimeout(fetchAccounts, 2000);
          } else if (d.status === "error") {
            clearInterval(oauthPollTimer);
            oauthPollTimer = null;
            setStatus(t(`授权未完成: ${d.error}`, `Authorization failed: ${d.error}`), 5000);
          }
        } catch (_) {}
      }, 1200);
    }

    root.querySelector('[data-as-action="toggle-add"]').addEventListener("click", () => {
      drawerEl.classList.toggle("show");
    });

    root.querySelector('[data-as-action="refresh"]').addEventListener("click", async () => {
      setStatus(t("正在刷新所有账号的最新模型配额…", "Refreshing model quotas for all accounts…"));
      try {
        const d = await apiRequest("/api/accounts/quota", {});
        if (d.ok) {
          renderList(d.accounts);
          setStatus(t("模型配额已更新", "Model quotas updated"), 2500);
        }
      } catch (err) {
        setStatus(t(`刷新失败: ${err.message}`, `Refresh failed: ${err.message}`), 4000);
      }
    });

    root.querySelector('[data-as-action="oauth-open"]').addEventListener("click", async () => {
      try {
        const label = labelInput.value.trim();
        const d = await apiRequest("/api/oauth/start", { openBrowser: true, label });
        if (!d.ok) throw new Error(d.error || t("启动失败", "Failed to start"));
        manualRow.style.display = "flex";
        setStatus(
          t(
            "已在浏览器中打开 Google 账号授权页，请选择您要添加的新账号并完成授权…",
            "Opened Google sign-in in your browser. Choose the account to authorize…"
          )
        );
        startPollingOAuth();
      } catch (err) {
        setStatus(t(`启动授权失败: ${err.message}`, `Failed to start OAuth: ${err.message}`), 4000);
      }
    });

    root.querySelector('[data-as-action="oauth-copy"]').addEventListener("click", async () => {
      try {
        const label = labelInput.value.trim();
        const d = await apiRequest("/api/oauth/start", { openBrowser: false, label });
        if (!d.ok) throw new Error(d.error || t("生成失败", "Failed to generate link"));
        if (!navigator.clipboard?.writeText) throw new Error(t("剪贴板不可用", "Clipboard unavailable"));
        await navigator.clipboard.writeText(d.authUrl);
        manualRow.style.display = "flex";
        setStatus(
          t(
            "已复制授权链接！请粘贴到任意浏览器或无痕窗口登录您要添加的新 Google 账号。",
            "Auth link copied! Paste it into any browser or incognito window to sign in."
          ),
          6000
        );
        startPollingOAuth();
      } catch (err) {
        setStatus(t(`复制链接失败: ${err.message}`, `Failed to copy link: ${err.message}`), 4000);
      }
    });

    root.querySelector('[data-as-action="oauth-manual"]').addEventListener("click", async () => {
      const codeOrUrl = manualInput.value.trim();
      if (!codeOrUrl) return;
      try {
        const label = labelInput.value.trim();
        const d = await apiRequest("/api/oauth/manual", { codeOrUrl, label });
        if (!d.ok) throw new Error(d.error || t("提交失败", "Submit failed"));
        if (oauthPollTimer) {
          clearInterval(oauthPollTimer);
          oauthPollTimer = null;
        }
        manualRow.style.display = "none";
        drawerEl.classList.remove("show");
        manualInput.value = "";
        renderList(d.accounts);
        setStatus(
          t(`🎉 成功添加账号 ${d.account.email}！`, `🎉 Added account ${d.account.email}!`),
          5000
        );
      } catch (err) {
        setStatus(t(`手动提交失败: ${err.message}`, `Manual submit failed: ${err.message}`), 4000);
      }
    });

    fetchAccounts();
    if (initialFetchTimer) clearTimeout(initialFetchTimer);
    initialFetchTimer = setTimeout(() => {
      initialFetchTimer = null;
      fetchAccounts();
    }, 2200);
    return root;
  }

  function checkAndMount() {
    if (disposed) return;
    const anchor = findAccountSettingsAnchor();
    if (!anchor || !anchor.parentElement) return;
    ensureStyle();

    const existing = document.getElementById(WIDGET_ID);
    if (existing && document.body.contains(existing)) return;

    const widget = buildWidgetElement();
    if (anchor.nextSibling) {
      anchor.parentElement.insertBefore(widget, anchor.nextSibling);
    } else {
      anchor.parentElement.appendChild(widget);
    }
  }

  function scheduleCheckAndMount() {
    if (disposed || mountScheduleTimer) return;
    mountScheduleTimer = setTimeout(() => {
      mountScheduleTimer = null;
      checkAndMount();
    }, 120);
  }

  const onSettingsUpdated = () => {
    activeRefreshCopy?.();
  };
  window.addEventListener("agy-suite-settings-updated", onSettingsUpdated);

  checkAndMount();

  const obs = new MutationObserver(() => {
    scheduleCheckAndMount();
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });

  window.__agySettingsInjectorCleanup = () => {
    disposed = true;
    try {
      obs.disconnect();
    } catch (_) {}
    if (mountScheduleTimer) {
      clearTimeout(mountScheduleTimer);
      mountScheduleTimer = null;
    }
    if (oauthPollTimer) {
      clearInterval(oauthPollTimer);
      oauthPollTimer = null;
    }
    if (initialFetchTimer) {
      clearTimeout(initialFetchTimer);
      initialFetchTimer = null;
    }
    if (statusHideTimer) {
      clearTimeout(statusHideTimer);
      statusHideTimer = null;
    }
    window.removeEventListener("agy-suite-settings-updated", onSettingsUpdated);
    activeRefreshCopy = null;
    const el = document.getElementById(WIDGET_ID);
    if (el) el.remove();
    const styleEl = document.getElementById(STYLE_ID);
    if (styleEl) styleEl.remove();
  };

  window.__agyAccountSwitcherCleanup = () => {
    window.__agySettingsInjectorCleanup?.();
    window.__agyQuotaBadgeCleanup?.();
  };
})();
