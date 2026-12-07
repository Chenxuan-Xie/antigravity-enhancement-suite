(() => {
  window.__agyCommandPaletteCleanup?.();
  let disposed = false;
  let query = '';
  let activeIndex = 0;
  let items = [];
  let returnFocus = null;
  let noticeTimer = null;

  const text = (cn, en) => window.__agySuiteSettings?.i18n === false ? en : cn;

  const style = document.createElement('style');
  style.id = 'agy-command-palette-style';
  style.setAttribute('data-ag-localization-skip', 'true');
  style.textContent = `
    #agy-command-palette-backdrop {
      position: fixed; inset: 0; z-index: 10050;
      background: var(--scrim, rgba(15, 14, 13, 0.42));
      backdrop-filter: blur(3px);
      display: flex; align-items: flex-start; justify-content: center;
      padding: 12vh 16px 24px;
    }
    #agy-command-palette {
      width: min(580px, 100%);
      max-height: min(480px, 72vh);
      display: flex; flex-direction: column;
      border-radius: 18px;
      border: 1px solid var(--border, rgba(20, 20, 19, 0.13));
      background: var(--background, #FAF9F5);
      color: var(--foreground, #141413);
      box-shadow: 0 28px 90px rgba(0, 0, 0, 0.26);
      font: 13px/1.45 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      overflow: hidden;
      animation: agyCpDrop 0.15s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) #agy-command-palette {
      background: #232220;
      color: #ECE9E2;
      border-color: rgba(236, 233, 226, 0.13);
      box-shadow: 0 32px 96px rgba(0, 0, 0, 0.65);
      color-scheme: dark;
    }
    @keyframes agyCpDrop {
      from { opacity: 0; transform: translateY(-8px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .agy-cp-head {
      display: flex; align-items: center; gap: 10px;
      padding: 13px 16px;
      border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.16));
    }
    .agy-cp-icon { color: #D97757; flex-shrink: 0; display: flex; }
    #agy-cp-input {
      flex: 1; border: 0; background: transparent; color: inherit;
      font: 14.5px/1.4 system-ui, sans-serif; outline: none; min-width: 0;
    }
    .agy-cp-kbd {
      font: 500 10.5px/1.4 system-ui, monospace; padding: 2px 6px; border-radius: 5px;
      border: 1px solid var(--border, rgba(128, 128, 128, 0.25)); opacity: 0.6;
    }
    .agy-cp-list {
      flex: 1; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 2px;
      scrollbar-width: thin;
      scrollbar-color: rgba(128, 128, 128, 0.28) transparent;
    }
    .agy-cp-list::-webkit-scrollbar { width: 6px; height: 6px; }
    .agy-cp-list::-webkit-scrollbar-track { background: transparent; }
    .agy-cp-list::-webkit-scrollbar-thumb { background: rgba(20, 20, 19, 0.18); border-radius: 999px; }
    .agy-cp-list::-webkit-scrollbar-thumb:hover { background: rgba(20, 20, 19, 0.32); }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-cp-list {
      scrollbar-color: rgba(236, 233, 226, 0.24) transparent;
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-cp-list::-webkit-scrollbar-thumb {
      background: rgba(236, 233, 226, 0.22);
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-cp-list::-webkit-scrollbar-thumb:hover {
      background: rgba(236, 233, 226, 0.36);
    }
    .agy-cp-group {
      padding: 7px 10px 3px; font-size: 10.5px; font-weight: 600; letter-spacing: 0.06em;
      opacity: 0.5; text-transform: uppercase;
    }
    .agy-cp-item {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      width: 100%; padding: 9px 11px; border: 0; border-radius: 10px;
      background: transparent; color: inherit; text-align: left; cursor: pointer;
      font: inherit; transition: background 0.1s;
    }
    .agy-cp-item[data-active="true"] {
      background: rgba(217, 119, 87, 0.13);
    }
    :is(body.theme-dark, html.dark, html.theme-dark, body.dark) .agy-cp-item[data-active="true"] {
      background: rgba(217, 119, 87, 0.22);
    }
    .agy-cp-item-main { display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1; }
    .agy-cp-item-title { font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .agy-cp-item-badge {
      font-size: 11px; opacity: 0.62; white-space: nowrap; flex-shrink: 0;
      font-variant-numeric: tabular-nums;
    }
    .agy-cp-empty { padding: 28px 14px; text-align: center; opacity: 0.55; font-size: 12.5px; }
    .agy-cp-foot {
      display: flex; align-items: center; justify-content: space-between;
      padding: 8px 14px; font-size: 11px; opacity: 0.55;
      border-top: 1px solid var(--border, rgba(128, 128, 128, 0.13));
    }
    #agy-command-palette-toast {
      position: fixed; right: 20px; bottom: 26px; z-index: 10060;
      padding: 9px 15px; border-radius: 999px;
      background: #232220; color: #ECE9E2;
      border: 1px solid rgba(217, 119, 87, 0.5);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
      font: 500 12px/1.4 system-ui, -apple-system, sans-serif;
      max-width: min(420px, calc(100vw - 32px));
    }
    #agy-command-palette-toast[data-error="true"] {
      border-color: rgba(217, 83, 79, 0.65);
      color: #F6C5C1;
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  function showNotice(msg, isError = false) {
    if (disposed || !msg) return;
    document.getElementById('agy-command-palette-toast')?.remove();
    clearTimeout(noticeTimer);
    const el = document.createElement('div');
    el.id = 'agy-command-palette-toast';
    el.setAttribute('data-ag-localization-skip', 'true');
    el.setAttribute('role', 'status');
    el.dataset.error = String(Boolean(isError));
    el.textContent = String(msg);
    document.body.appendChild(el);
    noticeTimer = setTimeout(() => el.remove(), 3400);
  }

  function hasLightboxOpen() {
    return Boolean(document.querySelector('#agy-mermaid-lightbox, .agy-ms-image-preview-overlay'));
  }

  function isInstalled(key, s) {
    return !Array.isArray(s?.installedModules) || s.installedModules.includes(key);
  }

  function buildActions() {
    const s = window.__agySuite?.getSettings?.() || window.__agySuiteSettings || {};
    const list = [];

    // 1. Theme & Reading
    const appearanceGroup = text('外观与排版', 'APPEARANCE & READING');
    if (isInstalled('skin', s)) {
      list.push({
        id: 'theme-light',
        group: appearanceGroup,
        title: text('☀️ 切换为白天模式（羊皮纸浅色）', '☀️ Switch to Light Theme (Warm Parchment)'),
        badge: s.skin && s.themeMode === 'light' ? text('当前', 'Active') : '',
        keywords: 'light theme warm parchment 白天 浅色 羊皮纸 皮肤',
        run: () => window.__agySuite?.save({ skin: true, themeMode: 'light' })
      });
      list.push({
        id: 'theme-dark',
        group: appearanceGroup,
        title: text('🌙 切换为黑夜模式（暖炭黑深色）', '🌙 Switch to Dark Theme (Warm Charcoal)'),
        badge: s.skin && s.themeMode === 'dark' ? text('当前', 'Active') : '',
        keywords: 'dark theme night charcoal 黑夜 深色 暗黑 炭黑 皮肤',
        run: () => window.__agySuite?.save({ skin: true, themeMode: 'dark' })
      });
      list.push({
        id: 'theme-system',
        group: appearanceGroup,
        title: text('💻 皮肤跟随系统深浅色', '💻 Follow System Appearance'),
        badge: s.skin && s.themeMode === 'system' ? text('当前', 'Active') : '',
        keywords: 'system auto theme 跟随系统 自动',
        run: () => window.__agySuite?.save({ skin: true, themeMode: 'system' })
      });
      for (const [val, zh, en] of [
        ['standard', '📖 阅读宽度：标准书卷 (51rem)', '📖 Reading Width: Standard (51rem)'],
        ['wide', '🖥️ 阅读宽度：宽屏代码 (68rem)', '🖥️ Reading Width: Wide (68rem)'],
        ['full', '↔️ 阅读宽度：全宽画布 (92%)', '↔️ Reading Width: Full (92%)']
      ]) {
        list.push({
          id: 'width-' + val,
          group: appearanceGroup,
          title: text(zh, en),
          badge: (s.readingWidth || 'standard') === val ? text('当前', 'Active') : '',
          keywords: `width reading layout 宽度 宽屏 ${val}`,
          run: () => window.__agySuite?.save({ skin: true, readingWidth: val })
        });
      }
    }

    // 2. Conversation Tools
    const outlineAvailable = isInstalled('outline', s) && s.outline !== false && Boolean(window.__agyConvTools);
    const turns = outlineAvailable ? (window.__agyConvTools?.getTurns?.() || []) : [];
    if (outlineAvailable && turns.length > 0) {
      const convGroup = text('当前对话增强', 'CONVERSATION');
      list.push({
        id: 'conv-outline',
        group: convGroup,
        title: text(`📑 打开对话目录与小标题导航（${turns.length} 轮）`, `📑 Open Conversation Outline (${turns.length} turns)`),
        badge: 'Alt+O',
        keywords: 'outline toc jump turns 目录 大纲 导航 跳转',
        run: () => window.__agyConvTools?.open()
      });
      list.push({
        id: 'conv-copy-md',
        group: convGroup,
        title: text('📋 复制当前对话全文为纯净 Markdown', '📋 Copy Full Conversation as Markdown'),
        badge: `${turns.length} ${text('轮', 'turns')}`,
        keywords: 'copy markdown export 复制 导出 对话 md',
        run: () => window.__agyConvTools?.copyMarkdown({ onlyStarred: false })
      });
      list.push({
        id: 'conv-copy-starred',
        group: convGroup,
        title: text('★ 仅复制星标重点轮次为 Markdown', '★ Copy Starred Turns as Markdown'),
        badge: 'Markdown',
        keywords: 'star bookmark copy markdown 星标 收藏 重点 导出',
        run: () => window.__agyConvTools?.copyMarkdown({ onlyStarred: true })
      });
      list.push({
        id: 'conv-export-html',
        group: convGroup,
        title: text('📄 导出当前对话为 Claude 书卷排版 HTML 离线报告', '📄 Export Conversation as Bookish HTML Report'),
        badge: 'HTML',
        keywords: 'html export report bookish archive 书卷 报告 网页 归档 导出',
        run: () => window.__agyConvTools?.downloadBookishHtml({ onlyStarred: false })
      });
      list.push({
        id: 'conv-handoff',
        group: convGroup,
        title: text('🚀 生成长对话精简接力包并钉入跨会话暂存匣', '🚀 Generate Session Handoff Brief & Pin to Pinboard'),
        badge: 'Handoff',
        keywords: 'handoff summary compact context 接力 精简 压缩 新会话 摘要',
        run: () => window.__agyConvTools?.createAndPinHandoff?.()
      });
      list.push({
        id: 'conv-toggle-pill',
        group: convGroup,
        title: s.showOutlinePill
          ? text('⊘ 隐藏对话右侧目录悬浮球', '⊘ Hide Floating Conversation Outline Pill')
          : text('◉ 显示对话右侧目录悬浮球', '◉ Show Floating Conversation Outline Pill'),
        badge: s.showOutlinePill ? text('已显示', 'Shown') : text('已隐藏', 'Hidden'),
        keywords: 'outline pill floating hide show 目录 悬浮球 隐藏 按钮',
        run: () => window.__agySuite?.save({ showOutlinePill: !s.showOutlinePill })
      });
    }
    if (outlineAvailable && window.__agyConvTools?.toggleToolBlocks) {
      list.push({
        id: 'conv-toggle-tools',
        group: text('当前对话增强', 'CONVERSATION'),
        title: text('🗜️ 折叠/展开长对话历史工具块', '🗜️ Collapse / Expand Long-Chat Tool Blocks'),
        badge: 'Alt+C',
        keywords: 'collapse expand tool blocks fold history 折叠 展开 工具块 长对话 提速',
        run: () => window.__agyConvTools?.toggleToolBlocks?.()
      });
    }
    if (outlineAvailable && window.__agyConvTools?.toggleZenMode) {
      list.push({
        id: 'zen-focus',
        group: appearanceGroup,
        title: window.__agyConvTools.isZenMode?.()
          ? text('🧘 退出沉浸专注阅读模式', '🧘 Exit Zen Focus Reading Mode')
          : text('🧘 开启沉浸专注阅读模式（隐藏侧栏干扰）', '🧘 Enter Zen Focus Reading Mode'),
        badge: 'Alt+Z',
        keywords: 'zen focus distraction free reading 沉浸 专注 阅读 禅意 全屏',
        run: () => window.__agyConvTools?.toggleZenMode?.()
      });
    }

    // 2.5 Workbench, Analytics, Diagnostics & Companion
    const diagGroup = text('工作台与诊断分析', 'WORKBENCH & DIAGNOSTICS');
    if (isInstalled('tokenStats', s) && window.__agyTokenStats) {
      list.push({
        id: 'token-stats-open',
        group: diagGroup,
        title: text('📊 打开总体 Token 用量统计中心', '📊 Open Token Usage Analytics Hub'),
        badge: 'Alt+T',
        keywords: 'token stats analytics usage chart cost csv 统计 用量 趋势 图表 排行',
        run: () => window.__agyTokenStats?.open?.()
      });
    }
    if (isInstalled('historySearch', s) && window.__agyHistorySearch) {
      list.push({
        id: 'history-search-open',
        group: diagGroup,
        title: text('🔍 全局全文检索历史对话', '🔍 Global Full-Text History Search'),
        badge: 'Alt+F',
        keywords: 'history search transcript regex recover find 历史 全文 检索 搜索 找回',
        run: () => window.__agyHistorySearch?.open?.()
      });
      list.push({
        id: 'history-cleaner-open',
        group: diagGroup,
        title: text('🧹 扫描并清理 Brain 空间缓存', '🧹 Scan & Clean Brain Storage Cache'),
        badge: 'Brain',
        keywords: 'brain storage disk cache clean recycle 清理 空间 磁盘 缓存 回收站',
        run: () => window.__agyHistorySearch?.openCleaner?.()
      });
    }
    if (isInstalled('contextHealth', s) && window.__agyContextHealth) {
      list.push({
        id: 'context-health-open',
        group: diagGroup,
        title: text('🧠 打开上下文健康与 KV Cache 透视镜', '🧠 Open Context Health & KV Cache Monitor'),
        badge: 'Alt+H',
        keywords: 'context health kv cache prompt bloat rules mcp ignore 上下文 健康 缓存 瘦身',
        run: () => window.__agyContextHealth?.open?.()
      });
    }
    if (isInstalled('networkDoctor', s) && window.__agyNetworkDoctor) {
      list.push({
        id: 'network-doctor-open',
        group: diagGroup,
        title: text('🩺 一键运行 6 维网络与代理诊断医生', '🩺 Run 6-Point Network & Proxy Doctor'),
        badge: 'Doctor',
        keywords: 'network proxy tls doctor ping latency ls 诊断 网络 代理 延迟 体检 医生',
        run: () => window.__agyNetworkDoctor?.open?.()
      });
    }
    if (isInstalled('notifier', s) && window.__agyNotifier) {
      list.push({
        id: 'notifier-open',
        group: diagGroup,
        title: text('🔔 打开智能任务通知中心配置', '🔔 Open Smart Task Notifier Settings'),
        badge: 'Notify',
        keywords: 'notifier toast sound webhook feishu dingtalk bark 通知 提醒 声音 飞书 钉钉',
        run: () => window.__agyNotifier?.open?.()
      });
    }
    if (isInstalled('geminiPet', s)) {
      if (window.__agyGeminiPet) {
        list.push({
          id: 'gemini-pet-menu',
          group: appearanceGroup,
          title: text('🐾 呼出 Gemini 娘动作与节日装扮菜单', '🐾 Open Gemini Companion Actions & Festivals Menu'),
          badge: 'Pet',
          keywords: 'gemini pet catgirl festival action dress 宠物 猫娘 动作 节日 装扮 菜单',
          run: () => window.__agyGeminiPet?.openMenu?.()
        });
      }
      list.push({
        id: 'gemini-pet-toggle',
        group: appearanceGroup,
        title: s.geminiPet === false
          ? text('🐾 显示 Gemini 娘桌面宠物', '🐾 Show Gemini Companion Pet')
          : text('🐾 隐藏 Gemini 娘桌面宠物', '🐾 Hide Gemini Companion Pet'),
        badge: s.geminiPet === false ? text('已隐藏', 'Hidden') : text('已显示', 'Shown'),
        keywords: 'gemini pet toggle show hide 宠物 猫娘 切换 显示 隐藏',
        run: () => window.__agySuite?.save({ geminiPet: s.geminiPet === false })
      });
    }

    if (window.__agyTokenSpeed) {
      const rec = window.__agyTokenSpeed.getConversationRecord?.();
      list.push({
        id: 'token-speed-details',
        group: appearanceGroup,
        title: text('⚡ 查看当前对话 Token 输出速度详情', '⚡ Inspect Current Conversation Output Speed'),
        badge: Number.isFinite(rec?.lastTurn?.tokPerSec) ? `${rec.lastTurn.tokPerSec.toFixed(1)} tok/s` : 'tok/s',
        keywords: 'token speed rate tps ttft 速度 测速 速率 首字',
        run: () => window.__agyTokenSpeed?.openPopover?.()
      });
    }
    if (isInstalled('tokenSpeed', s)) {
      list.push({
        id: 'token-speed-toggle',
        group: appearanceGroup,
        title: s.tokenSpeed === false
          ? text('⚡ 显示模型选择旁对话输出测速胶囊 (tok/s)', '⚡ Show Token Output Speed Pill Beside Model Selector')
          : text('⊘ 隐藏模型选择旁对话输出测速胶囊', '⊘ Hide Token Output Speed Pill'),
        badge: s.tokenSpeed === false ? text('已隐藏', 'Hidden') : text('已开启', 'On'),
        keywords: 'token speed hide show pill 速度 测速 隐藏 显示',
        run: () => window.__agySuite?.save({ tokenSpeed: s.tokenSpeed === false })
      });
    }

    if (isInstalled('reverseProxy', s) && window.__agyReverseProxy) {
      list.push({
        id: 'reverse-proxy-open',
        group: appearanceGroup,
        title: s.reverseProxy
          ? text('🌐 管理本地 API 反代网关（运行中 · 存在封号风险）', '🌐 Manage Local API Reverse Proxy (Running · Risk Warning)')
          : text('🌐 配置本地 API 反代网关（默认关闭 · 按需选池）', '🌐 Configure Local API Reverse Proxy (Default Off)'),
        badge: s.reverseProxy ? text('已开启', 'On') : text('默认关闭', 'Off'),
        keywords: 'reverse proxy api gateway pool openai anthropic 反代 代理 账号池 网关',
        run: () => {
          window.__agyReverseProxy?.openModal?.();
        }
      });
    }

    // 3. Prompt Vault & Cross-Session Pinboard
    const pvGroup = text('提示词与跨会话暂存', 'PROMPTS & PINBOARD');
    if (isInstalled('prompts', s) && s.prompts !== false && window.__agyPromptVault) {
      list.push({
        id: 'pv-open',
        group: pvGroup,
        title: text('✦ 打开提示词灵感库与参数模板', '✦ Open Prompt Vault & Variable Templates'),
        badge: 'Alt+P',
        keywords: 'prompt template vault variable 提示词 模板 灵感库 参数',
        run: () => window.__agyPromptVault.open()
      });
      const drafts = window.__agyPromptVault.getDrafts?.() || [];
      if (drafts.length > 0) {
        list.push({
          id: 'pv-restore-draft',
          group: pvGroup,
          title: text(`🕒 恢复最近未发送草稿：${drafts[0].title.replace(/^🕒\s*/, '')}`, `🕒 Restore Latest Unsent Draft: ${drafts[0].title.replace(/^🕒\s*/, '')}`),
          badge: text('草稿', 'Draft'),
          keywords: 'draft restore unsent 草稿 恢复 找回',
          run: () => window.__agyPromptVault.insertIntoComposer(drafts[0].content, { append: false })
        });
      }
      for (const tpl of (window.__agyPromptVault.getPrompts?.() || []).filter(p => p.pinned).slice(0, 4)) {
        list.push({
          id: 'pv-tpl-' + tpl.id,
          group: pvGroup,
          title: `${tpl.title}`,
          badge: tpl.category || '',
          keywords: `prompt template 模板 ${tpl.title} ${tpl.category || ''}`,
          run: () => {
            const vars = window.__agyPromptVault.parseVariables(tpl.content);
            if (!vars.length) window.__agyPromptVault.insertIntoComposer(tpl.content);
            else window.__agyPromptVault.open();
          }
        });
      }
    }
    if (isInstalled('pinboard', s) && s.pinboard !== false && window.__agyPinboard) {
      const pins = window.__agyPinboard.getPins?.() || [];
      const activePins = pins.filter(p => p.enabled !== false).length;
      list.push({
        id: 'pb-open',
        group: pvGroup,
        title: text(`📌 打开跨会话上下文暂存匣${pins.length ? `（${pins.length} 条）` : ''}`, `📌 Open Cross-Session Context Pinboard${pins.length ? ` (${pins.length})` : ''}`),
        badge: 'Alt+B',
        keywords: 'pinboard context scratchpad memory 暂存 跨会话 记忆 上下文',
        run: () => window.__agyPinboard.open()
      });
      if (activePins > 0) {
        list.push({
          id: 'pb-inject',
          group: pvGroup,
          title: text(`⚡ 将暂存匣已勾选的 ${activePins} 条上下文注入当前输入框`, `⚡ Inject ${activePins} Active Pinboard Items into Composer`),
          badge: 'Pinboard',
          keywords: 'inject pinboard context 注入 暂存 上下文',
          run: () => window.__agyPinboard.injectActivePins({ append: true })
        });
      }
    }

    // 4. Multi-Account Hot Switch
    if (isInstalled('accounts', s) && s.accounts && window.__agyQuotaBadge) {
      const accGroup = text('Google 账号热切换', 'ACCOUNTS');
      const accs = window.__agyQuotaBadge.getAccounts?.() || [];
      for (const acc of accs) {
        const gemPct = window.__agyQuotaBadge.percentage?.(acc, 'Gemini');
        const pct = gemPct ?? window.__agyQuotaBadge.percentage?.(acc, '') ?? null;
        list.push({
          id: 'acc-' + acc.email,
          group: accGroup,
          title: (acc.isCurrent ? '✓ ' : '⇄ ') + (acc.label || acc.email),
          badge: pct !== null ? `${gemPct !== null && gemPct !== undefined ? 'Gemini ' : ''}${pct}%` : (acc.isCurrent ? text('当前', 'Current') : ''),
          keywords: `account switch google gemini 账号 切换 配额 ${acc.email} ${acc.label || ''}`,
          run: async () => {
            if (!acc.isCurrent) {
              try {
                const res = await fetch('http://127.0.0.1:19823/api/switch', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ email: acc.email }),
                  signal: AbortSignal.timeout(15000)
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || data.ok === false) {
                  throw new Error(data.error || `HTTP ${res.status}`);
                }
                window.__agyQuotaBadge?.refresh?.({ notify: true });
              } catch (err) {
                showNotice(
                  text('账号切换失败：', 'Account switch failed: ') + (err?.message || text('本机守护进程不可用', 'local daemon unavailable')),
                  true
                );
              }
            }
          }
        });
      }
      list.push({
        id: 'acc-refresh',
        group: accGroup,
        title: text('↻ 刷新当前账号模型配额', '↻ Refresh Current Account Quota'),
        badge: '',
        keywords: 'quota refresh 刷新 额度 配额',
        run: () => window.__agyQuotaBadge?.refresh?.({ notify: true })
      });
    }

    // 5. Relay API Models
    if (isInstalled('api', s) && s.api && window.__AGY_MODEL_SWITCHER) {
      const apiGroup = text('模型与中转 API', 'MODELS & RELAY API');
      const st = window.__AGY_MODEL_SWITCHER.getState?.() || {};
      list.push({
        id: 'mdl-official',
        group: apiGroup,
        title: text('🏛️ 使用 Google 官方原生模型', '🏛️ Use Official Native Model'),
        badge: st.activeMode === 'official' ? text('当前', 'Active') : '',
        keywords: 'official native model 官方 原生 模型',
        run: () => window.__AGY_MODEL_SWITCHER.selectModel?.('official')
      });
      const enabledModels = (st.models || []).filter(x => x.enabled !== false);
      if (enabledModels.length > 0) {
        list.push({
          id: 'mdl-race-fastest',
          group: apiGroup,
          title: text('🏁 并发测速全部中转模型并优选最快节点', '🏁 Benchmark All Relay Models & Pick Fastest'),
          badge: `${enabledModels.length} ${text('个节点', 'nodes')}`,
          keywords: 'benchmark latency race fastest speed 并发 测速 赛马 最快 延迟 节点',
          run: () => window.__AGY_MODEL_SWITCHER.benchmarkModels?.({ autoSelectFastest: true })
        });
      }
      for (const m of enabledModels) {
        const latencyHint = m.lastTestOk === true && Number.isFinite(m.lastTestLatencyMs) ? `${m.lastTestLatencyMs}ms` : (m.protocol || '');
        list.push({
          id: 'mdl-' + m.id,
          group: apiGroup,
          title: `⚡ ${m.name || m.modelId}`,
          badge: st.activeMode === 'custom' && st.activeModelId === m.id ? text('当前', 'Active') : latencyHint,
          keywords: `relay api custom model 中转 模型 ${m.name || ''} ${m.modelId || ''}`,
          run: () => window.__AGY_MODEL_SWITCHER.selectModel?.('custom', m.id)
        });
      }
      list.push({
        id: 'mdl-manage',
        group: apiGroup,
        title: text('⚙️ 打开中转 API 服务商与模型管理', '⚙️ Open Relay API Model Manager'),
        badge: '',
        keywords: 'api provider key import 中转 服务商 密钥 批量导入',
        run: () => window.__AGY_MODEL_SWITCHER.openModal?.()
      });
    }

    // 6. Suite Control & Toggles
    const suiteGroup = text('套件控制中心', 'SUITE CONTROLS');
    list.push({
      id: 'suite-center',
      group: suiteGroup,
      title: text('🎛️ 打开增强套件控制中心', '🎛️ Open Enhancement Suite Control Center'),
      badge: '',
      keywords: 'suite control center settings 控制中心 设置 开关',
      run: () => window.__agySuite?.openCenter?.()
    });
    if (isInstalled('i18n', s)) {
      list.push({
        id: 'toggle-i18n',
        group: suiteGroup,
        title: s.i18n ? text('🌐 切换为英文原版界面（关闭汉化）', '🌐 Switch to English UI') : text('🇨🇳 开启简体中文界面汉化', '🇨🇳 Enable Chinese Localization'),
        badge: s.i18n ? 'ON' : 'OFF',
        keywords: 'i18n chinese english language 汉化 中文 英文 语言',
        run: () => window.__agySuite?.save({ i18n: !s.i18n })
      });
    }
    if (isInstalled('skin', s)) {
      list.push({
        id: 'toggle-skin',
        group: suiteGroup,
        title: s.skin ? text('🎨 恢复官方默认配色（关闭 Claude 皮肤）', '🎨 Restore Official Appearance') : text('🎨 启用 Claude 羊皮纸书卷皮肤', '🎨 Enable Claude Skin'),
        badge: s.skin ? 'ON' : 'OFF',
        keywords: 'skin claude official appearance 皮肤 主题 官方配色',
        run: () => window.__agySuite?.save({ skin: !s.skin })
      });
    }

    return list;
  }

  function filterItems(all, q) {
    const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return all;
    return all.filter(item => {
      const hay = `${item.title} ${item.group} ${item.keywords || ''} ${item.badge || ''}`.toLowerCase();
      return tokens.every(tok => hay.includes(tok));
    });
  }

  function close() {
    document.getElementById('agy-command-palette-backdrop')?.remove();
    returnFocus?.focus?.();
    returnFocus = null;
  }

  function executeIndex(idx) {
    const chosen = items[idx];
    if (!chosen) return;
    returnFocus = null;
    document.getElementById('agy-command-palette-backdrop')?.remove();
    Promise.resolve()
      .then(() => chosen.run?.())
      .catch(err => {
        showNotice(text('命令执行失败：', 'Command failed: ') + (err?.message || text('未知错误', 'unknown error')), true);
      });
  }

  function renderListOnly() {
    const listEl = document.querySelector('#agy-command-palette .agy-cp-list');
    if (!listEl) return;
    listEl.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'agy-cp-empty';
      empty.textContent = text('未找到匹配的命令', 'No matching commands');
      listEl.appendChild(empty);
      return;
    }
    let lastGroup = '';
    items.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        const g = document.createElement('div');
        g.className = 'agy-cp-group';
        g.textContent = item.group;
        listEl.appendChild(g);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'agy-cp-item';
      btn.dataset.commandId = item.id;
      btn.dataset.active = String(idx === activeIndex);
      const main = document.createElement('span');
      main.className = 'agy-cp-item-main';
      const title = document.createElement('span');
      title.className = 'agy-cp-item-title';
      title.textContent = item.title;
      main.appendChild(title);
      btn.appendChild(main);
      if (item.badge) {
        const badge = document.createElement('span');
        badge.className = 'agy-cp-item-badge';
        badge.textContent = item.badge;
        btn.appendChild(badge);
      }
      btn.onmouseenter = () => {
        if (activeIndex === idx) return;
        activeIndex = idx;
        for (const [i, node] of [...listEl.querySelectorAll('.agy-cp-item')].entries()) {
          node.dataset.active = String(i === activeIndex);
        }
      };
      btn.onclick = () => executeIndex(idx);
      listEl.appendChild(btn);
    });
    listEl.querySelector('.agy-cp-item[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  function open() {
    if (disposed) return;
    if (document.getElementById('agy-command-palette-backdrop')) {
      document.getElementById('agy-cp-input')?.focus();
      return;
    }
    returnFocus = document.activeElement;
    query = '';
    activeIndex = 0;
    const allActions = buildActions();
    items = filterItems(allActions, '');

    const backdrop = document.createElement('div');
    backdrop.id = 'agy-command-palette-backdrop';
    backdrop.setAttribute('data-ag-localization-skip', 'true');
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) close();
    });

    const dialog = document.createElement('section');
    dialog.id = 'agy-command-palette';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', text('全能命令面板', 'Suite Command Palette'));

    const head = document.createElement('div');
    head.className = 'agy-cp-head';
    head.innerHTML = '<span class="agy-cp-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></span>';
    const input = document.createElement('input');
    input.id = 'agy-cp-input';
    input.type = 'text';
    input.placeholder = text('输入命令：切号、换肤、切换模型、导出 Markdown、调出提示词…', 'Type a command: switch theme, account, model, export Markdown…');
    const esc = document.createElement('span');
    esc.className = 'agy-cp-kbd';
    esc.textContent = 'ESC';
    head.append(input, esc);

    const listEl = document.createElement('div');
    listEl.className = 'agy-cp-list';

    const foot = document.createElement('div');
    foot.className = 'agy-cp-foot';
    foot.innerHTML = `<span>${text('↑↓ 选择 · Enter 执行', '↑↓ Navigate · Enter Run')}</span><span>Alt+K</span>`;

    dialog.append(head, listEl, foot);
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);

    input.oninput = () => {
      query = input.value;
      activeIndex = 0;
      items = filterItems(allActions, query);
      renderListOnly();
    };
    input.onkeydown = e => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (items.length) activeIndex = (activeIndex + 1) % items.length;
        renderListOnly();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (items.length) activeIndex = (activeIndex - 1 + items.length) % items.length;
        renderListOnly();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executeIndex(activeIndex);
      } else if (e.key === 'Escape') {
        if (e.defaultPrevented || hasLightboxOpen()) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        close();
      }
    };

    renderListOnly();
    input.focus();
  }

  function onGlobalKeyDown(e) {
    if (disposed || e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && document.getElementById('agy-command-palette-backdrop')) {
      if (e.defaultPrevented || hasLightboxOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      close();
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (String(e.key || '').toLowerCase() === 'k' || e.code === 'KeyK')) {
      if (window.__agySuiteSettings?.commandPalette === false) return;
      e.preventDefault();
      e.stopPropagation();
      if (document.getElementById('agy-command-palette-backdrop')) close();
      else open();
    }
  }

  document.addEventListener('keydown', onGlobalKeyDown, true);

  window.__agyCommandPalette = { open, close, isOpen: () => !!document.getElementById('agy-command-palette-backdrop') };
  window.__agyCommandPaletteCleanup = () => {
    disposed = true;
    items = [];
    returnFocus = null;
    clearTimeout(noticeTimer);
    document.removeEventListener('keydown', onGlobalKeyDown, true);
    document.getElementById('agy-command-palette-backdrop')?.remove();
    document.getElementById('agy-command-palette-toast')?.remove();
    style.remove();
    delete window.__agyCommandPalette;
  };
})();
