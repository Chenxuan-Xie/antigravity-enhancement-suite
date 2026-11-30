(() => {
  const API='http://127.0.0.1:19823';
  window.__agySuiteCleanup?.();
  let disposed=false,settings=null,saving=false,queued={},pending={},saveTask=null,statusMessage='',statusError=false,poll,scheduled=false,returnFocus=null;
  let proxyState=null,proxyLoading=false,proxySaving=false,proxyNotice='';
  const active={};
  const labels={skin:['Claude 皮肤','Claude theme'],i18n:['中文汉化','Chinese localization'],accounts:['多账号切换','Account switcher'],api:['API 中转切换','API model switcher'],outline:['对话目录与导出','Conversation outline & export'],showOutlinePill:['显示对话目录悬浮球','Show floating outline pill'],prompts:['提示词灵感库','Prompt vault & variables'],sidePreview:['侧边万能文件预览','Universal side-panel preview'],tokenSpeed:['对话输出测速 (tok/s)','Token output speed (tok/s)'],guardian:['更新自愈守护（计划任务）','Update recovery (scheduled task)'],showQuota:['显示账号额度','Show account quota'],showUsage:['中转 API Token 消耗','Relay API token usage'],quotaReminder:['配额低水位提醒','Low quota reminders']};
  const text=(cn,en)=>settings?.i18n?cn:en;
  const style=document.createElement('style');style.id='agy-suite-style';
  document.querySelectorAll('.agy-suite-greeting,.agy-claude-hero-greeting,.agy-claude-starter-pills').forEach(el=>el.remove());
  style.textContent=`#agy-suite-center{border:1px solid var(--border,#8885);border-radius:12px;padding:18px;margin:16px 0;color:var(--foreground,inherit);background:var(--background,inherit);font:13px system-ui}#agy-suite-center h2{font-size:16px;margin:0 0 12px}#agy-suite-center .suite-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 0}#agy-suite-center input[type=checkbox][role=switch]{appearance:none;width:36px;height:20px;border-radius:12px;background:#8887;cursor:pointer;position:relative;flex-shrink:0}#agy-suite-center input[type=checkbox][role=switch]:after{content:'';position:absolute;width:14px;height:14px;left:3px;top:3px;background:white;border-radius:50%}#agy-suite-center input[type=checkbox][role=switch]:checked{background:#bd684b}#agy-suite-center input[type=checkbox][role=switch]:checked:after{left:19px}#agy-suite-center select,#agy-suite-center input[type=text],#agy-suite-center input[type=number]{border:1px solid var(--border,#8885);border-radius:6px;padding:5px;background:var(--background,inherit);color:inherit;max-width:210px}#agy-suite-center input:focus-visible,#agy-suite-center select:focus-visible{outline:2px solid #bd684b;outline-offset:2px}`;
  document.head.appendChild(style);
  style.textContent+=`#agy-suite-backdrop{position:fixed;inset:0;z-index:10000;background:#0005;display:flex;align-items:center;justify-content:center;padding:24px}#agy-suite-center{position:relative;width:min(580px,100%);max-height:calc(100vh - 48px);overflow:auto;margin:0;background:var(--agy-bg-primary,var(--background,#fff));color:var(--agy-text-primary,var(--foreground,#222));box-sizing:border-box;box-shadow:0 16px 60px #0003}#agy-suite-close{position:absolute;right:12px;top:10px;border:0;background:transparent;color:inherit;border-radius:6px;padding:4px 8px;cursor:pointer}#agy-suite-close:hover,#agy-suite-close:focus-visible{background:#8882}#agy-suite-sidebar-button{display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:4px 8px;border:0;border-radius:8px;background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit}#agy-suite-sidebar-button:hover,#agy-suite-sidebar-button:focus-visible{background:var(--sidebar-muted,#8882);outline:none}#agy-suite-sidebar-button svg{flex-shrink:0}#agy-suite-sidebar-button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}`;
  style.textContent+=`#agy-suite-center{width:min(680px,100%);padding:26px;border-radius:20px;font:13px/1.5 system-ui;box-shadow:0 24px 90px #0003}#agy-suite-center h2{font-size:20px;font-weight:600;margin:0;letter-spacing:-.02em}#agy-suite-center .suite-subtitle{margin:5px 0 14px;opacity:.58;font-size:12px}#agy-suite-center .suite-quickbar{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}#agy-suite-center .suite-quick-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;border:1px solid #8883;background:transparent;color:inherit;font:500 11.5px system-ui;cursor:pointer;transition:all .15s}#agy-suite-center .suite-quick-pill:hover,#agy-suite-center .suite-quick-pill:focus-visible{border-color:#D97757;color:#D97757;background:rgba(217,119,87,.07);outline:none}#agy-suite-center .suite-quick-kbd{font:500 10px monospace;opacity:.6;padding:1px 5px;border-radius:4px;background:#8882}#agy-suite-center h3{font-size:11px;font-weight:600;letter-spacing:.08em;opacity:.55;margin:20px 0 10px}#agy-suite-center .suite-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}#agy-suite-center .suite-feature{padding:13px 14px;border:1px solid #8882;border-radius:13px;background:#88805;align-items:center;gap:12px;cursor:pointer;transition:border-color .15s,background .15s,box-shadow .15s}#agy-suite-center .suite-feature:hover{background:#8881;border-color:#8884}#agy-suite-center .suite-feature:has(input:checked){border-color:rgba(217,119,87,.38);background:rgba(217,119,87,.045)}#agy-suite-center .suite-description{display:block;margin-top:3px;font-size:11px;line-height:1.4;opacity:.58}#agy-suite-center .suite-form{padding:4px 14px;border:1px solid #8882;border-radius:13px}#agy-suite-center .suite-form .suite-row{padding:11px 0}#agy-suite-center .suite-form .suite-row+.suite-row{border-top:1px solid #8881}#agy-suite-center .suite-row{font-size:13px}#agy-suite-center input[type=checkbox][role=switch]{height:22px;width:38px;transition:background .15s}#agy-suite-center input[type=checkbox][role=switch]:after{width:16px;height:16px;transition:left .15s}#agy-suite-center input[type=checkbox][role=switch]:checked:after{left:19px}#agy-suite-center input[data-pending=true]{opacity:.65;cursor:wait}#agy-suite-center input:disabled,#agy-suite-center select:disabled{opacity:.5;cursor:default}#agy-suite-center select,#agy-suite-center input[type=text],#agy-suite-center input[type=number]{font:12px system-ui;padding:7px 9px;max-width:230px;background:var(--card,transparent);border-color:#8883;border-radius:8px}#agy-suite-center select option{background:var(--background,#FAF9F5);color:var(--foreground,#141413)}body.theme-dark #agy-suite-center select option,html.dark #agy-suite-center select option{background:#232220;color:#ECE9E2}#agy-suite-center [role=status]{margin:18px 0 0;padding-top:13px;border-top:1px solid #8882;font-size:11px;opacity:.65;min-height:18px}#agy-suite-center [role=status][data-error=true]{color:#c55745;opacity:1}#agy-suite-close{right:20px;top:20px;font-size:20px;line-height:24px;width:32px;height:32px;padding:2px}`;
  style.textContent+=`
    #agy-suite-proxy-section{padding:14px;border:1px solid #8882;border-radius:13px;display:flex;flex-direction:column;gap:11px}
    .suite-risk-banner{padding:9px 11px;border-radius:9px;border:1px solid rgba(197,87,69,.34);background:rgba(197,87,69,.08);color:#9f3526;font-size:11.5px;line-height:1.5;font-weight:500}
    body.theme-dark .suite-risk-banner,html.dark .suite-risk-banner{background:rgba(217,119,87,.14);border-color:rgba(242,150,130,.36);color:#f3b1a3}
    .suite-proxy-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .suite-proxy-badge{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid #8883;opacity:.8}
    .suite-proxy-badge[data-running=true]{border-color:rgba(46,125,71,.4);background:rgba(46,125,71,.12);color:#2e7d47;opacity:1}
    body.theme-dark .suite-proxy-badge[data-running=true],html.dark .suite-proxy-badge[data-running=true]{color:#82d49a}
    .suite-proxy-controls{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;padding-top:6px;border-top:1px solid #8881}
    .suite-proxy-field{display:flex;flex-direction:column;gap:4px;font-size:11.5px}
    .suite-proxy-field>span{opacity:.68;font-weight:500}
    .suite-proxy-inline{display:flex;align-items:center;gap:6px;min-width:0}
    .suite-proxy-code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:11.5px ui-monospace,Consolas,monospace;padding:6px 8px;border-radius:7px;border:1px solid #8883;background:#88808}
    .suite-mini-btn{padding:5px 9px;border-radius:7px;border:1px solid #8883;background:transparent;color:inherit;font:500 11px system-ui;cursor:pointer;white-space:nowrap;transition:all .15s}
    .suite-mini-btn:hover:not(:disabled){border-color:#D97757;color:#D97757;background:rgba(217,119,87,.07)}
    .suite-mini-btn:disabled{opacity:.45;cursor:default}
    .suite-pool-header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid #8881;font-size:11.5px}
    .suite-pool-actions{display:flex;gap:6px;align-items:center}
    .suite-pool-list{display:flex;flex-direction:column;gap:6px;max-height:175px;overflow-y:auto;padding-right:2px}
    .suite-pool-item{display:flex;align-items:center;gap:9px;padding:7px 10px;border-radius:9px;border:1px solid #8882;cursor:pointer;transition:border-color .15s,background .15s}
    .suite-pool-item:hover{border-color:#8884;background:#88808}
    .suite-pool-item[data-selected=true]{border-color:rgba(217,119,87,.42);background:rgba(217,119,87,.055)}
    .suite-pool-check{width:15px;height:15px;accent-color:#D97757;cursor:pointer;flex-shrink:0;margin:0}
    .suite-pool-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
    .suite-pool-name{font-size:12px;font-weight:600;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .suite-pool-email{font-size:11px;opacity:.66;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .suite-pool-pill{font-size:10px;padding:1px 6px;border-radius:999px;background:#88818;font-weight:500}
    .suite-pool-pill[data-tone=warn]{background:rgba(197,87,69,.15);color:#b54534}
    .suite-pool-pill[data-tone=ok]{background:rgba(46,125,71,.14);color:#2e7d47}
    .suite-pool-empty{font-size:11.5px;opacity:.62;padding:8px 4px}
    .suite-proxy-note{font-size:11px;opacity:.7;line-height:1.45}
    @media(max-width:560px){#agy-suite-center{padding:20px}#agy-suite-center .suite-grid,.suite-proxy-controls{grid-template-columns:1fr}#agy-suite-center select,#agy-suite-center input[type=text]{max-width:180px}}
  `;
  async function request(patch){const res=await fetch(API+'/api/suite/settings',{method:patch?'POST':'GET',headers:{'Content-Type':'application/json'},body:patch?JSON.stringify(patch):undefined,signal:AbortSignal.timeout(25000)});const data=await res.json();if(!res.ok||!data.ok)throw Error(data.error||'Suite service unavailable');return data.settings;}
  async function requestProxy(patch){
    const res=await fetch(API+'/api/suite/reverse-proxy',{method:patch?'POST':'GET',headers:{'Content-Type':'application/json'},body:patch?JSON.stringify(patch):undefined,signal:AbortSignal.timeout(15000)});
    const data=await res.json();
    if(!res.ok||!data.ok)throw Error(data.error||'Reverse proxy service unavailable');
    if(data.settings)apply(data.settings);
    return data.proxy;
  }
  async function loadProxyState(){
    if(disposed||proxyLoading)return;
    proxyLoading=true;
    try{
      proxyState=await requestProxy();
      proxyNotice='';
    }catch(error){
      proxyNotice=error.message;
    }finally{
      proxyLoading=false;
      if(!disposed)renderProxySection();
    }
  }
  async function mutateProxy(patch,successText=''){
    if(proxySaving)return;
    proxySaving=true;
    statusError=false;
    statusMessage=text('正在更新反代配置…','Updating reverse proxy…');
    renderCenter(false);
    try{
      proxyState=await requestProxy(patch);
      proxyNotice=successText||'';
      statusMessage=successText||text('反代配置已保存','Reverse proxy saved');
    }catch(error){
      statusError=true;
      statusMessage=error.message;
      proxyNotice=error.message;
    }finally{
      proxySaving=false;
      if(!disposed){renderProxySection();renderCenter(false);}
    }
  }
  function copyText(val,okLabel){
    try{navigator.clipboard?.writeText(val);}catch{}
    statusError=false;
    statusMessage=okLabel;
    renderCenter(false);
  }
  function apply(next){
    if(settings&&JSON.stringify(settings)===JSON.stringify(next))return;
    const previous=settings;
    settings=next;window.__agySuiteSettings=settings;
    for(const key of ['i18n','accounts','api','skin','outline','prompts','sidePreview','tokenSpeed']){
      const enabled=(key==='outline'||key==='prompts'||key==='sidePreview'||key==='tokenSpeed')?next[key]!==false:Boolean(next[key]);
      if(active[key]===enabled)continue;
      if(key==='api'&&!enabled&&window.__AGY_MODEL_SWITCHER?.getState().isSendingCustomChat)continue;
      if(enabled)window.__agySuiteModules[key]?.();
      else if(key==='i18n')window.__agyCnRestore?.();
      else if(key==='accounts')window.__agyAccountSwitcherCleanup?.();
      else if(key==='skin') {window.__agyThemeSwitcherCleanup?.();delete window.__AGY_THEME_SWITCHER;}
      else if(key==='outline') window.__agyConvToolsCleanup?.();
      else if(key==='prompts') window.__agyPromptVaultCleanup?.();
      else if(key==='sidePreview') window.__agySidePreviewCleanup?.();
      else if(key==='tokenSpeed') window.__agyTokenSpeedCleanup?.();
      else {window.__AGY_MODEL_SWITCHER_CLEANUP?.();delete window.__AGY_MODEL_SWITCHER;}
      active[key]=enabled;
    }
    let skin=document.getElementById('agy-claude-skin');
    if(next.skin){if(!skin){skin=document.createElement('style');skin.id='agy-claude-skin';document.head.appendChild(skin);}if(skin.textContent!==window.__agySuiteTheme)skin.textContent=window.__agySuiteTheme;}
    else {skin?.remove();window.__agyClaudeObserver?.disconnect();delete window.__agyClaudeObserver;document.querySelectorAll('.agy-claude-hero-greeting,.agy-claude-starter-pills').forEach(el=>el.remove());}
    if(next.skin&&next.themeMode&&(!previous?.skin||previous.themeMode!==next.themeMode))window.__AGY_THEME_SWITCHER?.setMode(next.themeMode,{fromSuite:true});
    let typography=document.getElementById('agy-suite-typography');
    if(!typography){typography=document.createElement('style');typography.id='agy-suite-typography';document.head.appendChild(typography);}
    if(document.head.lastElementChild!==typography)document.head.appendChild(typography);
    document.getElementById('agy-suite-fonts')?.remove();
    const font=next.replyFont==='default'?(next.skin?'var(--claude-font-serif)':'inherit'):next.replyFont==='sans'?'system-ui, sans-serif':`'ClaudeSerif', 'Noto Serif SC', 'SimSun', serif`;
    const size={small:14,standard:15.5,large:18}[next.replySize]||15.5;
    const width={standard:'51rem',wide:'68rem',full:'min(92vw, 96rem)'}[next.readingWidth||'standard']||'51rem';
    const typographyCss=next.skin?`:root,html,body{--max-conversation-width:${width}!important}[data-testid="planner-response-text"],.md-divider-spacing{font-family:${font}!important;font-size:${size}px!important}`:'';
    if(typography.textContent!==typographyCss)typography.textContent=typographyCss;
    renderCenter(false);mountSidebar();window.dispatchEvent(new CustomEvent('agy-suite-settings-updated'));
  }
  function save(patch){
    if(patch.api===false&&window.__AGY_MODEL_SWITCHER?.getState().isSendingCustomChat){statusError=true;statusMessage=text('请先等待或停止正在运行的 API 请求','Finish or stop the active API request first');renderCenter(false);return Promise.resolve();}
    Object.assign(queued,patch);Object.assign(pending,patch);statusError=false;statusMessage=text('正在保存…','Saving…');renderCenter(false);
    if(saveTask)return saveTask;
    saving=true;
    saveTask=(async()=>{
      try{while(Object.keys(queued).length){const update=queued;queued={};const next=await request(update);if(disposed)return;for(const key of Object.keys(update))if(!(key in queued))delete pending[key];apply(next);if('reverseProxy' in update)loadProxyState();renderCenter(false);}statusMessage=text('已保存','Saved');}
      catch(error){queued={};pending={};statusError=true;statusMessage=error.message;}
      finally{saving=false;saveTask=null;if(!disposed)renderCenter(false);}
    })();return saveTask;
  }
  function mountSidebar(){
    const api=document.querySelector('[data-agy-custom-api-nav="1"]'),custom=document.querySelector('a[href="/customizations"]');
    const anchor=api||custom;if(!anchor?.parentElement)return;
    let button=document.getElementById('agy-suite-sidebar-button');
    if(!button){button=document.createElement('button');button.id='agy-suite-sidebar-button';button.type='button';button.setAttribute('data-ag-localization-skip','true');button.setAttribute('aria-haspopup','dialog');button.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--agy-bg-primary,var(--background,#fff))"/><circle cx="15" cy="17" r="3" fill="var(--agy-bg-primary,var(--background,#fff))"/></svg><span></span>';button.onclick=openCenter;}
    const name=text('增强套件控制中心','Enhancement Suite');if(button.lastElementChild.textContent!==name)button.lastElementChild.textContent=name;
    if(api){if(button.nextElementSibling!==api)api.before(button);}
    else if(custom.nextElementSibling!==button)custom.after(button);
  }
  function closeCenter(){document.getElementById('agy-suite-backdrop')?.remove();returnFocus?.focus();returnFocus=null;}
  function openCenter(){
    if(document.getElementById('agy-suite-backdrop'))return;
    returnFocus=document.activeElement;const backdrop=document.createElement('div');backdrop.id='agy-suite-backdrop';backdrop.setAttribute('data-ag-localization-skip','true');backdrop.addEventListener('click',event=>{if(event.target===backdrop)closeCenter();});document.body.appendChild(backdrop);renderCenter();loadProxyState();document.getElementById('agy-suite-close')?.focus();
  }
  function onKey(event){
    const center=document.getElementById('agy-suite-center');if(!center)return;
    if(event.key==='Escape'){event.preventDefault();closeCenter();}
    else if(event.key==='Tab'){const focus=[...center.querySelectorAll('button,input,select')].filter(el=>!el.disabled);const first=focus[0],last=focus.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
  }
  function renderProxySection(){
    const host=document.getElementById('agy-suite-proxy-section');
    if(!host||!settings)return;
    const isEnabled='reverseProxy' in pending?Boolean(pending.reverseProxy):Boolean(settings.reverseProxy);
    const p=proxyState;
    const accounts=Array.isArray(p?.accounts)?p.accounts:[];
    const selectedEmails=Array.isArray(p?.poolEmails)?p.poolEmails:[];
    const selectedSet=new Set(selectedEmails.map(e=>e.toLowerCase()));
    const port=p?.port||19824;
    const strategy=p?.strategy||'round-robin';
    const apiKey=p?.apiKey||'';
    const running=Boolean(p?.running&&isEnabled);

    host.replaceChildren();
    const risk=document.createElement('div');
    risk.className='suite-risk-banner';
    risk.id='agy-proxy-risk-warning';
    risk.textContent=text(
      '⚠️ 风险提示：反代存在风险，可能导致账号 Antigravity 功能被封禁或封号。本功能默认关闭，仅限本机回环 (127.0.0.1) 使用，请充分知晓风险后按需谨慎启用。',
      '⚠️ Risk Warning: Reverse-proxying carries risk and may lead to Antigravity feature suspension or Google account bans. Disabled by default (127.0.0.1 loopback only); enable with caution.'
    );
    host.appendChild(risk);

    const headRow=document.createElement('label');
    headRow.className='suite-row';
    headRow.style.padding='2px 0';
    const headLeft=document.createElement('span');
    const titleWrap=document.createElement('span');
    titleWrap.style.cssText='display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;font-weight:600';
    titleWrap.textContent=text('启用本机 API 反代网关','Enable Local API Reverse Proxy');
    const badge=document.createElement('span');
    badge.className='suite-proxy-badge';
    badge.dataset.running=String(running);
    badge.textContent=running
      ? text(`● 运行中 · :${p?.activePort||port}`,`● Running · :${p?.activePort||port}`)
      : isEnabled
      ? text('● 已启用','● Enabled')
      : text('默认关闭','Default Off');
    titleWrap.appendChild(badge);
    const desc=document.createElement('small');
    desc.className='suite-description';
    desc.textContent=text(
      '将所选已授权账号以 OpenAI (/v1) / Anthropic (/v1/messages) / Gemini (/v1beta) 协议反代供本机工具调用，支持多号轮询与 429 自动故障转移',
      'Expose selected authorized accounts as a local OpenAI / Anthropic / Gemini gateway with multi-account rotation & 429 failover'
    );
    headLeft.append(titleWrap,desc);
    const sw=document.createElement('input');
    sw.type='checkbox';
    sw.setAttribute('role','switch');
    sw.setAttribute('aria-label',text('本地 API 反代网关','Local API reverse proxy'));
    sw.dataset.setting='reverseProxy';
    sw.checked=isEnabled;
    sw.disabled='reverseProxy' in pending||proxySaving;
    sw.onchange=()=>save({reverseProxy:sw.checked});
    headRow.append(headLeft,sw);
    host.appendChild(headRow);

    // Account pool picker
    const poolHead=document.createElement('div');
    poolHead.className='suite-pool-header';
    const poolTitle=document.createElement('span');
    poolTitle.style.fontWeight='600';
    poolTitle.textContent=text(
      `反代账号池（已选 ${accounts.filter(a=>selectedSet.has(a.email.toLowerCase())).length} / ${accounts.length} 个已授权账号）`,
      `Reverse Proxy Account Pool (${accounts.filter(a=>selectedSet.has(a.email.toLowerCase())).length} / ${accounts.length} authorized)`
    );
    const poolActions=document.createElement('div');
    poolActions.className='suite-pool-actions';
    const btnAll=document.createElement('button');btnAll.type='button';btnAll.id='agy-proxy-select-all';btnAll.className='suite-mini-btn';btnAll.textContent=text('全选','Select all');btnAll.disabled=proxySaving||!accounts.length;
    btnAll.onclick=()=>mutateProxy({poolEmails:accounts.map(a=>a.email)},text('已将全部已授权账号加入反代池','Added all authorized accounts to proxy pool'));
    const btnNone=document.createElement('button');btnNone.type='button';btnNone.id='agy-proxy-select-none';btnNone.className='suite-mini-btn';btnNone.textContent=text('清空','Clear');btnNone.disabled=proxySaving||!selectedEmails.length;
    btnNone.onclick=()=>mutateProxy({poolEmails:[]},text('已清空反代账号池','Cleared proxy account pool'));
    const btnRef=document.createElement('button');btnRef.type='button';btnRef.id='agy-proxy-refresh';btnRef.className='suite-mini-btn';btnRef.textContent='↻';btnRef.title=text('刷新已授权账号列表','Refresh authorized accounts');btnRef.disabled=proxyLoading;
    btnRef.onclick=()=>loadProxyState();
    poolActions.append(btnAll,btnNone,btnRef);
    poolHead.append(poolTitle,poolActions);
    host.appendChild(poolHead);

    const poolList=document.createElement('div');
    poolList.className='suite-pool-list';
    poolList.id='agy-proxy-pool-list';
    if(!p&&proxyLoading){
      const empty=document.createElement('div');empty.className='suite-pool-empty';empty.textContent=text('正在读取已授权账号列表…','Loading authorized accounts…');poolList.appendChild(empty);
    }else if(!accounts.length){
      const empty=document.createElement('div');empty.className='suite-pool-empty';empty.textContent=text('暂未检测到已授权账号，请先在「设置 → 账户」添加或登录 Google 账号。','No authorized accounts found yet. Add Google accounts in Settings → Account first.');poolList.appendChild(empty);
    }else{
      for(const acc of accounts){
        const emailLower=acc.email.toLowerCase();
        const checked=selectedSet.has(emailLower);
        const item=document.createElement('label');
        item.className='suite-pool-item';
        item.dataset.selected=String(checked);
        const cb=document.createElement('input');
        cb.type='checkbox';
        cb.className='suite-pool-check';
        cb.dataset.proxyEmail=acc.email;
        cb.checked=checked;
        cb.disabled=proxySaving;
        cb.onchange=()=>{
          const nextSet=new Set(selectedEmails.map(e=>e.toLowerCase()));
          if(cb.checked)nextSet.add(emailLower);else nextSet.delete(emailLower);
          mutateProxy({poolEmails:[...nextSet]});
        };
        const info=document.createElement('span');
        info.className='suite-pool-info';
        const nameLine=document.createElement('span');
        nameLine.className='suite-pool-name';
        nameLine.textContent=acc.label||acc.name||acc.email;
        if(acc.isCurrent){const cur=document.createElement('span');cur.className='suite-pool-pill';cur.dataset.tone='ok';cur.textContent=text('当前账号','Active');nameLine.appendChild(cur);}
        if(acc.planTier){const tier=document.createElement('span');tier.className='suite-pool-pill';tier.textContent=acc.planTier;nameLine.appendChild(tier);}
        if(typeof acc.quotaPercent==='number'){const qp=document.createElement('span');qp.className='suite-pool-pill';qp.textContent=`Gemini ${acc.quotaPercent}%`;nameLine.appendChild(qp);}
        if(acc.cooldownUntil&&acc.cooldownUntil>Date.now()){const cd=document.createElement('span');cd.className='suite-pool-pill';cd.dataset.tone='warn';cd.textContent=text(`冷却 ${Math.ceil((acc.cooldownUntil-Date.now())/1000)}s`,`Cooldown ${Math.ceil((acc.cooldownUntil-Date.now())/1000)}s`);nameLine.appendChild(cd);}
        else if(acc.authError){const ae=document.createElement('span');ae.className='suite-pool-pill';ae.dataset.tone='warn';ae.textContent=text('需重授','Reauth');nameLine.appendChild(ae);}
        const emailLine=document.createElement('span');
        emailLine.className='suite-pool-email';
        emailLine.textContent=acc.email+(acc.requests?` · ${text(`已代理 ${acc.requests} 次`,`${acc.requests} reqs`)}`:'');
        info.append(nameLine,emailLine);
        item.append(cb,info);
        poolList.appendChild(item);
      }
    }
    host.appendChild(poolList);

    // Gateway parameters (port, strategy, endpoint, local API key)
    const grid=document.createElement('div');
    grid.className='suite-proxy-controls';

    const portField=document.createElement('label');
    portField.className='suite-proxy-field';
    const portLbl=document.createElement('span');portLbl.textContent=text('本机监听端口 (127.0.0.1)','Loopback Port (127.0.0.1)');
    const portInput=document.createElement('input');portInput.type='number';portInput.id='agy-proxy-port';portInput.min='1024';portInput.max='65535';portInput.value=String(port);portInput.disabled=proxySaving;
    portInput.onchange=()=>{const nextPort=Number(portInput.value);if(Number.isInteger(nextPort)&&nextPort!==port)mutateProxy({port:nextPort});};
    portField.append(portLbl,portInput);

    const stratField=document.createElement('label');
    stratField.className='suite-proxy-field';
    const stratLbl=document.createElement('span');stratLbl.textContent=text('账号池调度策略','Pool Routing Strategy');
    const stratSel=document.createElement('select');stratSel.id='agy-proxy-strategy';stratSel.disabled=proxySaving;
    for(const [val,zh,en] of [['round-robin','轮询均衡（推荐）','Round-robin (Recommended)'],['highest-quota','优先高余量账号','Highest quota first'],['sticky','同会话粘性复用','Sticky per session']]){
      const opt=document.createElement('option');opt.value=val;opt.textContent=text(zh,en);stratSel.appendChild(opt);
    }
    stratSel.value=strategy;
    stratSel.onchange=()=>mutateProxy({strategy:stratSel.value});
    stratField.append(stratLbl,stratSel);

    const epField=document.createElement('div');
    epField.className='suite-proxy-field';
    const epLbl=document.createElement('span');epLbl.textContent=text('OpenAI / Anthropic 接入地址','OpenAI / Anthropic Endpoint');
    const epRow=document.createElement('div');epRow.className='suite-proxy-inline';
    const epCode=document.createElement('span');epCode.className='suite-proxy-code';epCode.textContent=`http://127.0.0.1:${p?.activePort||port}/v1`;epCode.title=epCode.textContent;
    const epCopy=document.createElement('button');epCopy.type='button';epCopy.className='suite-mini-btn';epCopy.textContent=text('复制','Copy');
    epCopy.onclick=()=>copyText(`http://127.0.0.1:${p?.activePort||port}/v1`,text('已复制 OpenAI 反代地址','Copied OpenAI proxy URL'));
    epRow.append(epCode,epCopy);
    epField.append(epLbl,epRow);

    const keyField=document.createElement('div');
    keyField.className='suite-proxy-field';
    const keyLbl=document.createElement('span');keyLbl.textContent=text('本机鉴权 API Key','Local Proxy API Key');
    const keyRow=document.createElement('div');keyRow.className='suite-proxy-inline';
    const keyCode=document.createElement('span');keyCode.className='suite-proxy-code';keyCode.textContent=apiKey?`${apiKey.slice(0,15)}••••${apiKey.slice(-4)}`:'—';
    const keyCopy=document.createElement('button');keyCopy.type='button';keyCopy.className='suite-mini-btn';keyCopy.textContent=text('复制','Copy');keyCopy.disabled=!apiKey;
    keyCopy.onclick=()=>copyText(apiKey,text('已复制反代 API Key','Copied proxy API key'));
    const keyRot=document.createElement('button');keyRot.type='button';keyRot.className='suite-mini-btn';keyRot.textContent=text('重置','Rotate');keyRot.disabled=proxySaving;
    keyRot.onclick=()=>mutateProxy({action:'rotateKey'},text('已重新生成反代 API Key','Rotated proxy API key'));
    keyRow.append(keyCode,keyCopy,keyRot);
    keyField.append(keyLbl,keyRow);

    grid.append(portField,stratField,epField,keyField);
    host.appendChild(grid);

    const note=document.createElement('div');
    note.className='suite-proxy-note';
    note.textContent=proxyNotice||(p?.lastError?`⚠️ ${p.lastError}`:text(
      `支持路径：OpenAI /v1/chat/completions · Anthropic /v1/messages · Gemini /v1beta/models/{model}:streamGenerateContent${p?.stats?.totalRequests?`（本次已转发 ${p.stats.totalRequests} 次，故障转移 ${p.stats.failoverCount} 次）`:''}`,
      `Endpoints: OpenAI /v1/chat/completions · Anthropic /v1/messages · Gemini /v1beta/models/{model}:streamGenerateContent${p?.stats?.totalRequests?` (${p.stats.totalRequests} reqs, ${p.stats.failoverCount} failovers)`:''}`
    ));
    host.appendChild(note);
  }
  function renderCenter(rebuild=true){
    if(!settings)return;
    const anchor=document.getElementById('agy-suite-backdrop');
    let center=document.getElementById('agy-suite-center');if(!anchor)return;
    if(!center){center=document.createElement('section');center.id='agy-suite-center';center.setAttribute('data-ag-localization-skip','true');center.setAttribute('role','dialog');center.setAttribute('aria-modal','true');center.setAttribute('aria-labelledby','agy-suite-heading');anchor.prepend(center);rebuild=true;}
    else if(center.parentElement!==anchor)anchor.prepend(center);
    if(!rebuild&&center.dataset.locale===String(settings.i18n)){
      for(const input of center.querySelectorAll('[data-setting]')){const key=input.dataset.setting,value=key in pending?pending[key]:settings[key];if(input.type==='checkbox')input.checked=(key==='outline'||key==='prompts'||key==='sidePreview'||key==='tokenSpeed')?value!==false:Boolean(value);else if(document.activeElement!==input)input.value=value??'';input.disabled=key in pending||(['themeMode','replyFont','replySize','readingWidth'].includes(key)&&!settings.skin);const waiting=String(key in pending);if(input.dataset.pending!==waiting)input.dataset.pending=waiting;}
      const status=center.querySelector('[role=status]'),message=statusMessage||text('设置自动保存到本机','Settings save automatically on this device');if(status.textContent!==message)status.textContent=message;status.dataset.error=String(statusError);return;
    }
    const focused=center.contains(document.activeElement)?document.activeElement.dataset.setting:null;
    if(focused&&(document.activeElement.type==='text'||document.activeElement.type==='number'||document.activeElement.tagName==='SELECT'))return;
    center.dataset.locale=String(settings.i18n);
    center.replaceChildren();const heading=document.createElement('h2');heading.id='agy-suite-heading';heading.textContent=text('增强套件控制中心','Enhancement Suite');center.appendChild(heading);
    const subtitle=document.createElement('p');subtitle.className='suite-subtitle';subtitle.textContent=text('按需启用，让工作空间更顺手','Make this workspace yours, one feature at a time');center.appendChild(subtitle);
    const quickbar=document.createElement('div');quickbar.className='suite-quickbar';
    for(const [id,zh,en,kbd,fn] of [['agy-suite-open-palette','⌘ 全能命令面板','⌘ Command Palette','Alt+K',()=>{closeCenter();window.__agyCommandPalette?.open();}],['agy-suite-open-prompts','✦ 提示词灵感库','✦ Prompt Vault','Alt+P',()=>{closeCenter();window.__agyPromptVault?.open();}],['agy-suite-open-pinboard','📌 跨会话暂存匣','📌 Context Pinboard','Alt+B',()=>{closeCenter();window.__agyPinboard?.open();}],['agy-suite-open-outline','📑 对话目录与导出','📑 Conversation Outline','Alt+O',()=>{closeCenter();window.__agyConvTools?.open();}],['agy-suite-open-zen','🧘 沉浸阅读','🧘 Zen Focus','Alt+Z',()=>{closeCenter();window.__agyConvTools?.toggleZenMode?.();}]] ){
      const pill=document.createElement('button');pill.type='button';pill.id=id;pill.className='suite-quick-pill';pill.onclick=fn;
      const lbl=document.createElement('span');lbl.textContent=text(zh,en);const keyEl=document.createElement('span');keyEl.className='suite-quick-kbd';keyEl.textContent=kbd;
      pill.append(lbl,keyEl);quickbar.appendChild(pill);
    }
    center.appendChild(quickbar);
    const close=document.createElement('button');close.id='agy-suite-close';close.type='button';close.textContent='×';close.setAttribute('aria-label',text('关闭','Close'));close.onclick=closeCenter;center.appendChild(close);
    const section=(title,classes,id)=>{const h=document.createElement('h3');h.textContent=title;const content=document.createElement('div');content.className=classes;if(id)content.id=id;center.append(h,content);return content;};
    const modules=section(text('功能模块','FEATURES'),'suite-grid'),appearance=section(text('外观设置','APPEARANCE'),'suite-form'),options=section(text('显示与后台','DISPLAY & BACKGROUND'),'suite-form');
    section(text('本地 API 反代（默认关闭 · 谨慎使用）','LOCAL API REVERSE PROXY (DEFAULT OFF)'),'','agy-suite-proxy-section');
    const descriptions={skin:['暖白与深色主题，自定义字体','Warm light and dark themes, custom typography'],i18n:['中文菜单与界面文案','Chinese menus and interface'],accounts:['切换账号，查看剩余额度','Switch accounts and view quota'],api:['接入自己的服务商与模型','Connect your providers and models'],outline:['按 Alt+O 调出对话轮次目录、重点星标与 Markdown/HTML 导出','Press Alt+O for turn outline, bookmarks & Markdown/HTML export'],showOutlinePill:['在对话侧边常驻显示轮次悬浮按钮（悬浮球右上角 × 可随时一键隐藏）','Floating turn badge on conversation edge (click × on badge to hide anytime)'],prompts:['输入框快捷调出 {{参数}} 提示词模板与实时填空（Alt+P）','Parameterized {{variable}} prompt templates & live fill-in (Alt+P)'],sidePreview:['侧边栏直接预览 PDF、Word/Excel/PPT、UTF-16、压缩包与 SQLite','Preview PDF, Word/Excel/PPT, UTF-16, ZIP & SQLite right in side panel'],tokenSpeed:['在模型选择旁实时显示当前对话的 tok/s 输出速度','Show current conversation tok/s output speed beside the model selector'],guardian:['官方更新后自动恢复套件','Recover the suite after app updates'],showUsage:['仅统计中转 API，官方模型不计入','Relay API only; excludes official models']};
    for(const key of Object.keys(labels)){
      const row=document.createElement('label');row.className='suite-row';const label=document.createElement('span');label.textContent=labels[key][settings.i18n?0:1];
      if(descriptions[key]){const desc=document.createElement('small');desc.className='suite-description';desc.textContent=descriptions[key][settings.i18n?0:1];label.appendChild(desc);}
      const input=document.createElement('input');input.type='checkbox';input.setAttribute('role','switch');input.setAttribute('aria-label',labels[key][settings.i18n?0:1]);input.dataset.setting=key;input.checked=(key==='outline'||key==='prompts'||key==='sidePreview'||key==='tokenSpeed')?settings[key]!==false:Boolean(settings[key]);input.onchange=()=>save({[key]:input.checked});row.append(label,input);if(['skin','i18n','accounts','api'].includes(key)){row.classList.add('suite-feature');modules.appendChild(row);}else options.appendChild(row);
    }
    for(const [key,cn,en,options] of [['themeMode','切换皮肤（白天/黑夜/跟随系统）','Skin theme mode',[['light','☀️ 白天（羊皮纸浅色）','☀️ Light (Warm Parchment)'],['dark','🌙 黑夜（暖炭黑深色）','🌙 Dark (Warm Charcoal)'],['system','💻 跟随系统','💻 Follow System']]],['replyFont','AI 回复字体','Reply font',[['default','跟随主题','Follow theme'],['serif','书卷衬线体','Serif'],['sans','现代无衬线体','Sans serif']]],['replySize','字号','Reply size',[['small','小','Small'],['standard','标准','Standard'],['large','大','Large']]],['readingWidth','对话阅读宽度','Reading width',[['standard','标准书卷（51rem）','Standard (51rem)'],['wide','宽屏代码（68rem）','Wide (68rem)'],['full','全宽画布（92%）','Full width (92%)']]]]){
      const row=document.createElement('label');row.className='suite-row';row.appendChild(document.createTextNode(text(cn,en)));
      const input=document.createElement(options?'select':'input');if(!options){input.type='text';input.maxLength=60;}
      else for(const [value,zh,english] of options){const option=document.createElement('option');option.value=value;option.textContent=text(zh,english);input.appendChild(option);}
      input.dataset.setting=key;input.value=settings[key]||(key==='themeMode'?'light':key==='readingWidth'?'standard':'');input.onchange=()=>save({[key]:input.value});if(!options)input.oninput=()=>{clearTimeout(input.debounce);input.debounce=setTimeout(()=>save({[key]:input.value}),400);};row.appendChild(input);appearance.appendChild(row);
    }
    renderProxySection();
    const status=document.createElement('p');status.setAttribute('role','status');center.appendChild(status);renderCenter(false);
    if(focused)center.querySelector('[data-setting="'+focused+'"]')?.focus();
  }
  function refreshUI(){if(disposed||scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;if(settings){renderCenter(false);mountSidebar();}});}
  const observer=new MutationObserver(refreshUI);observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class','hidden']});
  async function refresh(){try{if(!disposed&&!saving)apply(await request());}catch(error){if(!settings)console.warn('[Suite]',error.message);}}
  if(window.__agySuiteInitialSettings){const initial=window.__agySuiteInitialSettings;delete window.__agySuiteInitialSettings;apply(initial);}
  poll=setInterval(refresh,5000);refresh();
  document.addEventListener('keydown',onKey);
  window.__agySuite={apply,save,getSettings:()=>settings,refresh,openCenter,closeCenter,isSaving:()=>saving,refreshProxy:loadProxyState};
  window.__agySuiteCleanup=()=>{disposed=true;observer.disconnect();clearInterval(poll);document.removeEventListener('keydown',onKey);window.__agyConvToolsCleanup?.();window.__agyPromptVaultCleanup?.();window.__agyPinboardCleanup?.();window.__agySidePreviewCleanup?.();window.__agyTokenSpeedCleanup?.();window.__agyCommandPaletteCleanup?.();style.remove();document.getElementById('agy-suite-center')?.remove();document.getElementById('agy-suite-backdrop')?.remove();document.getElementById('agy-suite-sidebar-button')?.remove();};
})();
