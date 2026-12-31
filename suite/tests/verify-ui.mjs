import fs from 'node:fs';import {connectToAntigravity} from '../../antigravity-model-switcher/tools/cdp-utils.mjs';
const bundle=fs.readFileSync(new URL('../../antigravity-claude-skin/i18n/claude-cn-i18n.js',import.meta.url),'utf8');
const cdp=await connectToAntigravity();
try{
 const results=await cdp.evaluate(`(async()=>{
  const frame=document.createElement('iframe');frame.id='agy-suite-regression-fixture';frame.style.cssText='position:fixed;left:-10000px;width:1000px;height:900px;pointer-events:none';document.body.appendChild(frame);const w=frame.contentWindow,d=w.document;
  const storage=()=>{const values=new Map();return {getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),clear:()=>values.clear(),key:index=>[...values.keys()][index]||null,get length(){return values.size;}};};
  Object.defineProperty(w,'localStorage',{value:storage()});Object.defineProperty(w,'sessionStorage',{value:storage()});
  const results=[],assert=(value,message)=>{if(!value)throw Error(message);results.push(message);},pause=ms=>new Promise(r=>setTimeout(r,ms));
  let settings={version:1,skin:false,i18n:true,accounts:false,api:false,reverseProxy:false,guardian:false,outline:true,showOutlinePill:false,prompts:true,pinboard:true,secretShield:true,sidePreview:true,tokenSpeed:true,tokenStats:true,geminiPet:true,historySearch:true,contextHealth:true,notifier:true,networkDoctor:true,commandPalette:true,replyFont:'serif',replySize:'standard',readingWidth:'standard',showUsage:false,showQuota:true,quotaReminder:true};
  let proxyPoolEmails=[],proxyPort=19824,proxyStrategy='round-robin',proxyKey='sk-agy-local-fixturekey1234';
  let vaultPrompts=[{id:'tpl-1',title:'Audit Module',category:'Engineering',pinned:true,content:'Audit {{module}} with constraint {{limit:zero-regression}}.'}];
  let pinItems=[];
  let tokenStatEvents=[{turnId:'seed-1',ts:Date.now()-3600000,source:'official',calibrated:false,modelId:'gemini-4',modelName:'Gemini 4 Pro',inputTokens:12000,outputTokens:2400,cacheReadTokens:8000,thinkingTokens:600,totalTokens:14400,tokPerSec:82.5,peakTokPerSec:96.0}];
  let recordedTokenTurnIds=[];
  let notifierCfg={version:1,enabled:true,onlyWhenUnfocused:true,minDurationSec:15,debounceSec:10,sound:{enabled:true,preset:'chime',volume:0.45},toast:{enabled:true},quietHours:{enabled:false,start:'23:00',end:'08:00'},events:{completed:true,approval:true,error:true,quotaRecovered:true},webhook:{enabled:false,provider:'feishu',urlConfigured:false,urlMasked:'',hasSecret:false}};
  let petPrefsStore={},petPrefsPostCount=0,holdPetPrefsGet=false,releasePetPrefsGet=null;
  let petStateMock={workState:'idle',command:null,desktopActive:false,hostReady:true,prefsVersion:1},petStateGets=0,petStatePosts=[];
  let posts=0,quotaCalls=0,switches=0,imported,discoverCalls=0,quotaFailure=false,holdSettings=false,releaseSettings=null,failSettings=false,networkFailSettings=false,holdInitial=true,releaseInitial,usageExchanges=[],savedModels=[],activeMode='official',activeModelId=null;
  const account=(email,percent,isCurrent)=>({email,label:email,isCurrent,quotaSummary:{updatedAt:new Date().toISOString(),groups:[{displayName:'Gemini',buckets:[{displayName:'Gemini',remainingPercent:percent}]}]}});
  let accounts=[account('main@example.test',8,true),account('backup@example.test',100,false)];
  const providers=[{id:'fixture-provider',name:'Fixture',baseUrl:'https://fixture.test/v1',protocol:'openai',hasApiKey:true}];
  d.documentElement.setAttribute('style','--shell:#FAFAFA;--sidebar:#FAFAFA;--glass:#FFFFFF;--onyx-selected:#FFFFFF;');
  d.body.innerHTML='<div class="agy-inset-shell"><div class="contents" style="--color-sidebar: var(--shell-canvas); --sidebar: var(--shell-canvas);"><nav class="bg-sidebar"><a href="/" data-testid="new-conversation-button">New conversation</a><a href="/customizations">Customizations</a><button id="feedback-btn">Give Feedback</button></nav></div></div><div data-testid="settings-content"><h1>Settings</h1><div id="plan-title">Your Plan: Google AI Ultra</div><p id="plan-desc">You are subscribed to the best Google AI plan.</p><div id="account-row"><span>Email</span><span>main@example.test</span><button id="signout-btn">Sign out</button></div><h3 id="remote-data-h">Remote Agents Data</h3><div id="remote-data-del">Delete All Remote Agents Data</div></div><section id="onboarding-fixture"><h1 id="ob-title">One last thing before getting started...</h1><p id="ob-sub">A few things to know, and a couple settings to review.</p><h3 id="ob-opt">Optimized for you</h3><p id="ob-opt-p">Customize your experience across the agent, plugins, and product from the settings and marketplace. We won\\'t show you ads or let advertisers influence what Antigravity says.</p><h3 id="ob-safe">Built to help, not hurt</h3><p id="ob-safe-p">Automated safeguards help to protect your conversations from insecure or unsafe content. That being said, users should be aware of potential agentic risks, including data exfiltration.</p><h3 id="ob-ctrl">You are in control</h3><p id="ob-ctrl-p">Antigravity\\'s agents are powerful and will help you get a lot done better and faster than before, but still make sure to verify the actions taken by the agent.</p><label id="ob-improve"><span>Help us improve Antigravity.</span> Allow Google to collect and use your Interactions data, subject to the <a href="#tos">Google Antigravity Terms of Service</a> and <a href="#pp">Google Privacy Policy</a>. You can control this from your settings at any point.</label><div id="ob-news"><span>Stay up to date.</span><span>Sign up for newsletters, tips and tricks, and other notifications about Antigravity.</span></div></section><button id="translate-me">Settings</button><span id="effort-ex">Extra High</span><span id="new-badge">New</span><button id="voice-inline">Use Fola</button><button id="voice-split"><span>Use </span><span>Fola</span></button><p id="voice-prose">Use Fola</p><h2 id="native-welcome">Welcome back, 测试用户. Where should we pick up?</h2><button id="checkout-btn" aria-label="Turn 2 of 4">Local Checkout</button><button id="history-top" aria-label="No more older messages, showing 92 of 92"></button><main><div data-testid="user-input-step"><div data-quotable="true">Design a cache module</div><button id="undo-turn-btn" aria-label="Undo to this point"></button></div><div data-testid="planner-response-text"><h2>Architecture</h2><p>A <strong>fast</strong> LRU cache.</p><div class="rounded-xl bg-muted border"><div class="border-b">js</div><pre><code>const cap = 64;</code></pre></div></div><div data-testid="user-input-step"><div data-quotable="true">Add benchmark table</div></div><div data-testid="planner-response-text"><table><tr><th>Metric</th><th>Ops</th></tr><tr><td>Hit</td><td>1.2M</td></tr></table></div><div data-testid="agent-input-box"><div data-lexical-editor="true" contenteditable="true"></div><button data-testid="model-selector-trigger">Gemini</button><button data-testid="send-button">Send</button></div></main><div data-side-panel-body="true" style="width:420px;height:500px;position:relative"><div data-side-panel-focus-scope="true" style="width:100%;height:100%;position:relative"></div></div>';
  const nativeStyle=d.createElement('style');nativeStyle.textContent='body{background:#fafafa;color:#383a42;font-family:system-ui}';d.head.appendChild(nativeStyle);const nativeBackground=w.getComputedStyle(d.body).backgroundColor,nativeFont=w.getComputedStyle(d.querySelector('[data-testid="planner-response-text"]')).fontFamily;
  w.requestAnimationFrame=fn=>w.setTimeout(fn,0);
  const editor=d.querySelector('[data-lexical-editor]'),root={getWritable:()=>({clear:()=>{editor.textContent='';}})};
  editor.__lexicalEditor={update:fn=>fn(),getEditorState:()=>({_nodeMap:new Map([['root',root]])}),_commands:new Map()};
  w.fetch=async(url,options={})=>{
    const value=String(url),body=JSON.parse(options.body||'{}');let payload={ok:true};
    if(value.includes('/api/suite/settings')){if(networkFailSettings)throw new w.TypeError('Failed to fetch');if(options.method==='POST'){posts++;if(holdSettings)await new Promise(resolve=>{releaseSettings=resolve;});if(failSettings)return new w.Response(JSON.stringify({ok:false,error:'Fixture save failure'}),{status:400,headers:{'Content-Type':'application/json'}});settings={...settings,...body};}else if(holdInitial)await new Promise(resolve=>{releaseInitial=resolve;});payload.settings=settings;}
    else if(value.includes('/api/suite/reverse-proxy')){if(options.method==='POST'){if(body.action==='rotateKey')proxyKey='sk-agy-local-rotated9999';if(Array.isArray(body.poolEmails))proxyPoolEmails=body.poolEmails;if(body.port)proxyPort=Number(body.port);if(body.strategy)proxyStrategy=body.strategy;if(typeof body.enabled==='boolean')settings={...settings,reverseProxy:body.enabled};}payload={ok:true,settings,proxy:{enabled:Boolean(settings.reverseProxy),running:Boolean(settings.reverseProxy),port:proxyPort,activePort:proxyPort,apiKey:proxyKey,strategy:proxyStrategy,poolEmails:proxyPoolEmails,accounts:accounts.map(a=>({email:a.email,label:a.label,isCurrent:a.isCurrent,planTier:'AI Ultra',quotaPercent:a.quotaSummary?.groups?.[0]?.buckets?.[0]?.remainingPercent??null,inPool:proxyPoolEmails.includes(a.email.toLowerCase()),requests:0})),stats:{totalRequests:0,failoverCount:0}}};}
    else if(value.includes('/api/suite/prompts')){if(options.method==='POST'){if(body.action==='upsert'){const item={id:body.prompt.id||'tpl-new',...body.prompt};vaultPrompts=[item,...vaultPrompts.filter(p=>p.id!==item.id)];}else if(body.action==='import'){for(const raw of (body.prompts||[])){const item={id:raw.id||'tpl-imp',...raw};vaultPrompts=[item,...vaultPrompts.filter(p=>p.id!==item.id)];}}else if(body.action==='delete')vaultPrompts=vaultPrompts.filter(p=>p.id!==body.id);}payload.prompts=vaultPrompts;}
    else if(value.includes('/api/suite/pinboard')){if(options.method==='POST'){if(body.action==='upsert'){const p={id:body.pin.id||'pin-1',enabled:true,...body.pin};pinItems=[p,...pinItems.filter(x=>x.id!==p.id)];}else if(body.action==='toggle'){pinItems=pinItems.map(x=>x.id===body.id?{...x,enabled:Boolean(body.enabled)}:x);}else if(body.action==='delete'){pinItems=pinItems.filter(x=>x.id!==body.id);}else if(body.action==='clear'){pinItems=[];}}payload.pins=pinItems;}
    else if(value.includes('/api/suite/file-preview')){const u=new URL(value).searchParams.get('uri')||'';if(u.endsWith('.docx'))payload={ok:true,kind:'docx',fileName:'spec.docx',filePath:'D:/spec.docx',size:4096,blocks:[{type:'heading',level:1,text:'Design Doc'},{type:'table',rows:[['Key','Val'],['Mode','Zero-ASAR']]}]};else if(u.endsWith('.pdf'))payload={ok:true,kind:'pdf',fileName:'paper.pdf',filePath:'D:/paper.pdf',size:8192,pageCount:5,streamable:true};else if(u.endsWith('.csv'))payload={ok:true,kind:'table',fileName:'bench.csv',filePath:'D:/bench.csv',size:512,encoding:'UTF-16LE',rows:[['Model','TPS'],['Gemini 4','210']]};}
    else if(value.includes('/api/suite/token-stats')){
      if(options.method==='POST'&&body.action==='record'&&body.turn){const t=body.turn;recordedTokenTurnIds.push(String(t.turnId||''));const tot=(Number(t.inputTokens)||0)+(Number(t.outputTokens)||0);tokenStatEvents=[...tokenStatEvents.filter(e=>e.turnId!==t.turnId),{...t,totalTokens:Number(t.totalTokens)||tot}];}
      const totIn=tokenStatEvents.reduce((s,e)=>s+(e.inputTokens||0),0),totOut=tokenStatEvents.reduce((s,e)=>s+(e.outputTokens||0),0),totCache=tokenStatEvents.reduce((s,e)=>s+(e.cacheReadTokens||0),0),totAll=tokenStatEvents.reduce((s,e)=>s+(e.totalTokens||0),0);
      const todayKey=new Date().toISOString().slice(0,10);
      payload={ok:true,stats:{range:'7d',source:'all',totals:{turns:tokenStatEvents.length,calibratedTurns:tokenStatEvents.filter(e=>e.calibrated).length,estimatedTurns:tokenStatEvents.filter(e=>!e.calibrated).length,inputTokens:totIn,outputTokens:totOut,cacheReadTokens:totCache,thinkingTokens:600,totalTokens:totAll,avgTokPerSec:84.2,peakTokPerSec:96.0},bySource:{official:{turns:tokenStatEvents.length,inputTokens:totIn,outputTokens:totOut,cacheReadTokens:totCache,totalTokens:totAll},relay:{turns:0,inputTokens:0,outputTokens:0,cacheReadTokens:0,totalTokens:0},proxy:{turns:0,inputTokens:0,outputTokens:0,cacheReadTokens:0,totalTokens:0}},byModel:[{modelId:'gemini-4',modelName:'Gemini 4 Pro',source:'official',calibrated:false,turns:tokenStatEvents.length,inputTokens:totIn,outputTokens:totOut,cacheReadTokens:totCache,totalTokens:totAll,avgTokPerSec:84.2}],daily:[{date:todayKey,label:todayKey.slice(5),turns:tokenStatEvents.length,inputTokens:totIn,outputTokens:totOut,cacheReadTokens:totCache,totalTokens:totAll,official:totAll,relay:0,proxy:0}],hourly:[{hour:10,label:'10:00',turns:tokenStatEvents.length,totalTokens:totAll,official:totAll,relay:0,proxy:0}]}};
    }
    else if(value.includes('/api/suite/history')){
      const u=new URL(value),act=u.searchParams.get('action')||body.action||'search';
      if(act==='storage'){payload={ok:true,brainDir:'~/.gemini/antigravity/brain',activeConvId:'conv-active-1',conversationCount:2,totalBytes:52428800,totalCleanableBytes:41943040,durationMs:18,items:[{convId:'conv-old-1',title:'Legacy Architecture Audit',model:'gemini-4',updatedAt:new Date(Date.now()-10*86400000).toISOString(),updatedAtMs:Date.now()-10*86400000,ageDays:10,isActive:false,activeReason:'',hasProtectedFiles:false,totalBytes:46000000,cleanableBytes:41943040,breakdown:{mediaBytes:20971520,tempMediaBytes:20971520,browserBytes:0,fullLogBytes:0,stepsBytes:0,transcriptBytes:1048576,artifactBytes:102400,uploadedBytes:0,otherBytes:0}},{convId:'conv-active-1',title:'Current Active Session',model:'gemini-4',updatedAt:new Date().toISOString(),updatedAtMs:Date.now(),ageDays:0,isActive:true,activeReason:'current',hasProtectedFiles:false,totalBytes:6428800,cleanableBytes:1048576,breakdown:{mediaBytes:1048576,tempMediaBytes:0,browserBytes:0,fullLogBytes:0,stepsBytes:0,transcriptBytes:512000,artifactBytes:0,uploadedBytes:0,otherBytes:0}}]};}
      else if(act==='clean'){payload={ok:true,mode:body.mode||'cache',recycledTargets:2,cleanedConversations:1,freedBytes:41943040,results:[{convId:'conv-old-1',bytes:41943040}],skipped:[]};}
      else{const q=(u.searchParams.get('q')||'').trim();payload={ok:true,query:q,regex:false,caseSensitive:false,scope:'all',totalConversations:2,matchedConversations:1,totalHits:q?1:0,durationMs:9,results:[{convId:'conv-old-1',title:'Legacy Architecture Audit',model:'gemini-4',updatedAt:new Date(Date.now()-10*86400000).toISOString(),updatedAtMs:Date.now()-10*86400000,messageCount:12,artifactCount:1,artifacts:['walkthrough.md'],totalBytes:46000000,cleanableBytes:41943040,hitCount:q?1:0,matches:q?[{source:'assistant',label:'AI',stepIndex:2,createdAt:new Date().toISOString(),before:'Verified ',match:q,after:' in zero-asar design.'}]:[]}]};}
    }
    else if(value.includes('/api/suite/context-health')){
      payload={ok:true,report:{version:1,generatedAt:Date.now(),offlineFallback:false,context:{convId:'conv-speed-a',transcriptFound:true,model:'gemini-4-hydrogen-medium',calibrated:true,usedTokens:76000,cachedTokens:66880,freshTokens:9120,lastOutputTokens:620,contextWindow:200000,remainingTokens:124000,occupancyPct:38,status:'healthy'},cache:{status:'healthy',severity:'ok',calibrated:true,turnsWithUsage:4,latestHitRate:88,warmAvgHitRate:86,totalCachedTokens:210000,totalFreshInputTokens:34000,cliffDrop:null,history:[{turn:1,hitRate:0,cachedTokens:0,freshTokens:22000,totalPromptTokens:22000},{turn:2,hitRate:84,cachedTokens:32000,freshTokens:6000,totalPromptTokens:38000},{turn:3,hitRate:87,cachedTokens:50000,freshTokens:7500,totalPromptTokens:57500},{turn:4,hitRate:88,cachedTokens:66880,freshTokens:9120,totalPromptTokens:76000}]},bloat:{rulesPoolLimitTokens:20000,singleRuleLimitBytes:24576,rules:{count:1,totalBytes:2048,estimatedTokens:512,poolPct:3,oversizedCount:0,items:[{path:'~/GEMINI.md',bytes:2048,estimatedTokens:512,oversized:false}]},skills:{count:2,alwaysOnTokens:320,fullTokens:1800,items:[{name:'demo-skill',alwaysOnTokens:160,fullTokens:900}]},mcp:{totalCount:2,enabledCount:1,estimatedSchemaTokens:1200,items:[{name:'github',enabled:true,estimatedTokens:1200}]},alwaysOnEstimatedTokens:2032},ignore:{workspaceDetected:true,workspaceName:'demo-repo',exists:false,existingCount:0,missingRecommended:[{pattern:'node_modules/',reasonZh:'依赖目录',reasonEn:'Dependencies',detectedInWorkspace:true},{pattern:'dist/',reasonZh:'构建产物',reasonEn:'Build output',detectedInWorkspace:false}],templatePreview:'# .antigravityignore\\nnode_modules/\\ndist/\\n'},recommendations:[],recentConversations:[{convId:'conv-speed-a',title:'Demo Chat',updatedAtMs:Date.now()}]}};
    }
    else if(value.includes('/api/suite/notify')){
      if(options.method==='POST'&&body.action==='save'&&body.config)notifierCfg={...notifierCfg,...body.config};
      payload={ok:true,config:notifierCfg,delivered:true};
    }
    else if(value.includes('/api/suite/network-doctor')){
      const mkProbe=()=>({avgMs:18,minMs:14,maxMs:23,lossRate:0,successCount:3,samples:[{attempt:1,ok:true,latencyMs:14,protocol:'TLSv1.3'},{attempt:2,ok:true,latencyMs:17,protocol:'TLSv1.3'},{attempt:3,ok:true,latencyMs:23,protocol:'TLSv1.3'}]});
      payload={ok:true,report:{version:1,checkedAt:new Date().toISOString(),durationMs:320,score:98,grade:{zh:'极佳',en:'Excellent'},dimensions:[{id:'systemProxy',status:'healthy',score:20,maxScore:20,title:{zh:'系统代理配置',en:'System Proxy'},summary:{zh:'回环排除正常',en:'Loopback bypass ok'},metrics:{effectiveProxyUrl:'http://127.0.0.1:7897',source:'registry',loopbackBypassOk:true}},{id:'cloudcodeTls',status:'healthy',score:20,maxScore:20,title:{zh:'CloudCode TLS 探测',en:'CloudCode TLS'},summary:{zh:'代理握手 18ms',en:'Proxy TLS 18ms'},metrics:{host:'daily-cloudcode-pa.googleapis.com',activeRoute:'proxy',direct:mkProbe(),proxy:mkProbe()}},{id:'geminiTls',status:'healthy',score:20,maxScore:20,title:{zh:'Gemini API TLS 探测',en:'Gemini API TLS'},summary:{zh:'代理握手 18ms',en:'Proxy TLS 18ms'},metrics:{host:'generativelanguage.googleapis.com',activeRoute:'proxy',direct:mkProbe(),proxy:mkProbe()}},{id:'daemon19823',status:'healthy',score:15,maxScore:15,title:{zh:'本机套件守护',en:'Local Daemon'},summary:{zh:'127.0.0.1:19823 在线',en:'127.0.0.1:19823 online'},metrics:{port:19823,reachable:true,latencyMs:2,pid:1234,inproc:false,activeRequests:0}},{id:'reverseProxy19824',status:'standby',score:10,maxScore:10,title:{zh:'本地反代状态',en:'Reverse Proxy'},summary:{zh:'默认关闭',en:'Default off'},metrics:{port:19824,configuredEnabled:false,listening:false,selectedAccountsCount:0}},{id:'languageServer',status:'healthy',score:15,maxScore:15,title:{zh:'Language Server 进程',en:'Language Server'},summary:{zh:'内存正常 420 MB',en:'Healthy RAM 420 MB'},metrics:{processCount:1,totalMemoryMB:420,peakMemoryMB:420,proxyConnections:2,directHttpsConnections:0,totalConnections:2,antigravityProcessCount:4,antigravityTotalMemoryMB:680}}],recommendations:[{severity:'healthy',zh:'所有 6 项检测均正常通过。',en:'All 6 checks passed.'}],textReport:'Score: 98/100'}};
    }
    else if(value.includes('/api/suite/modules')){payload={ok:true,catalog:{categories:[],modules:[],presets:{}}};}
    else if(value.includes('/api/suite/pet-prefs')){if(options.method==='POST'){petPrefsPostCount++;const patch=body.prefs&&typeof body.prefs==='object'?body.prefs:body;petPrefsStore={...petPrefsStore,...patch,...(petPrefsStore.randomPool||patch.randomPool?{randomPool:{...(petPrefsStore.randomPool||{}),...(patch.randomPool||{})}}:{})};petStateMock.prefsVersion++;payload={ok:true,prefs:petPrefsStore};}else{if(holdPetPrefsGet)await new Promise(r=>{releasePetPrefsGet=r;});payload={ok:true,prefs:petPrefsStore};}}
    else if(value.includes('/api/suite/pet-state')){if(options.method==='POST'){petStatePosts.push(body);if(body.workState)petStateMock.workState=body.workState;if(body.command)petStateMock.command={seq:petStatePosts.length,...body.command};payload={ok:true,state:{...petStateMock,prefs:petPrefsStore}};}else{petStateGets++;payload={ok:true,state:{...petStateMock,prefs:petPrefsStore}};}}
    else if(value.includes('/api/models/discover')){discoverCalls++;payload.models=['model-a','model-b','model-c'];payload.endpointUrl='https://fixture.test/v1/models';}
    else if(value.includes('/api/models/import')){imported=body;savedModels=(body.modelIds||[]).map((id,idx)=>({id:'mdl-'+idx,name:idx===0?'Slow Node':'Fast Node',modelId:id,protocol:'openai',baseUrl:'https://fixture.test/v1',apiKeyMasked:'sk-***',lastTestOk:null,lastTestLatencyMs:null}));payload.models=savedModels;payload.state={models:savedModels,activeMode,activeModelId,providers};}
    else if(value.includes('/api/models/test')){const m=savedModels.find(x=>x.id===body.id);const ms=m?.modelId==='model-c'?125:680;if(m){m.lastTestOk=true;m.lastTestLatencyMs=ms;}payload.result={ok:true,latencyMs:ms,resolvedProtocol:'openai',endpointUrl:'https://fixture.test/v1/chat/completions',replyPreview:'OK'};}
    else if(value.includes('/api/models/select')){activeMode=body.mode||'official';activeModelId=body.modelId||null;payload.state={models:savedModels,activeMode,activeModelId,providers};}
    else if(value.includes('/api/models'))payload={ok:true,models:savedModels,providers,activeMode,activeModelId,bridge:{conversationId:new URL(value).searchParams.get('conversationId')||'auto',exchanges:usageExchanges,officialTurnCount:0,customExchangeCount:usageExchanges.length}};
    else if(value.endsWith('/api/switch')){switches++;accounts=accounts.map(a=>({...a,isCurrent:a.email===body.email}));payload.accounts=accounts;}
    else if(value.includes('/api/accounts')){if(value.includes('/quota')){quotaCalls++;if(quotaFailure)return new w.Response(JSON.stringify({ok:false,error:'Token refresh failed HTTP 401: unauthorized_client'}),{status:401,headers:{'Content-Type':'application/json'}});}payload.accounts=accounts;}
    return new w.Response(JSON.stringify(payload),{headers:{'Content-Type':'application/json'}});
  };
  try{
    w.__agySuiteInitialSettings={...settings};w.eval(${JSON.stringify(bundle)});
    assert(w.__agySuite?.getSettings().skin===false&&!d.querySelector('#agy-claude-skin')&&d.querySelector('#agy-suite-sidebar-button'),'saved official appearance and control center apply synchronously before backend settings are available');
    holdInitial=false;releaseInitial();await pause(160);
    assert(d.querySelector('#agy-suite-sidebar-button')&&!d.querySelector('#agy-suite-center'),'suite is accessible from the sidebar without adding content to native settings');
    d.querySelector('#agy-suite-sidebar-button').focus();d.querySelector('#agy-suite-sidebar-button').click();await pause(30);
    assert(d.querySelector('#agy-suite-center[role=dialog][aria-modal=true]'),'sidebar opens the independent suite dialog');
    assert(d.querySelectorAll('#agy-suite-center [role=switch]').length===23,'all 19 modular switches (including geminiPet, tokenStats, historySearch, contextHealth, notifier, networkDoctor, pinboard, secretShield, commandPalette & default-off reverseProxy/guardian) plus display/background switches are accessible');
    assert(d.querySelectorAll('.suite-feature').length===18&&d.querySelectorAll('#agy-suite-center h3').length===4&&d.querySelectorAll('#agy-suite-center .suite-quick-pill').length===10&&!!d.querySelector('.suite-feature-pet'),'control center groups 6 core/companion cards (2x2 + 2 full-width), 12 workbench/diagnostics cards (6x2), appearance and display/background sections with 10 quickbar pills');
    const transferRow=d.querySelector('.agy-suite-transfer-row'),transferInput=transferRow?.querySelector('input[type=file]');
    assert(transferRow&&transferRow.textContent.includes('配置迁移与备份')&&transferRow.querySelectorAll('button').length===2&&transferInput?.accept.includes('.json'),'settings transfer row exposes separate export/import actions and accepts JSON only');
    Object.defineProperty(transferInput,'files',{configurable:true,value:[{text:async()=>JSON.stringify({format:'antigravity-enhancement-suite-settings',schemaVersion:1,settings:{replySize:'large',showQuota:false,apiKey:'must-not-import'}})}]});
    transferInput.dispatchEvent(new w.Event('change',{bubbles:true}));await pause(100);
    assert(settings.replySize==='large'&&settings.showQuota===false&&!Object.prototype.hasOwnProperty.call(settings,'apiKey')&&d.querySelector('#agy-suite-center [role=status]')?.textContent.includes('导入'),'settings import applies allowlisted preferences and ignores credential-like unknown fields');
    await w.__agySuite.save({replySize:'standard',showQuota:true});await pause(60);
    assert(!d.querySelector('[data-setting=reverseProxy]').checked&&d.querySelector('#agy-suite-proxy-risk')?.textContent.includes('反代存在风险')&&d.querySelector('#agy-suite-proxy-risk')?.textContent.includes('封号')&&!d.querySelector('#agy-rp-sidebar-btn'),'standalone reverse proxy defaults off with explicit account-ban risk warning and hidden sidebar entry');
    d.querySelector('#agy-suite-open-proxy').click();await pause(40);
    assert(!!d.getElementById('agy-reverse-proxy-style')&&w.getComputedStyle(d.getElementById('agy-reverse-proxy-backdrop')).position==='fixed'&&d.querySelector('#agy-reverse-proxy-modal[role=dialog]')&&d.querySelector('#agy-proxy-risk-warning')?.textContent.includes('反代存在风险')&&d.querySelector('#agy-proxy-risk-warning')?.textContent.includes('封号')&&d.querySelector('#agy-reverse-proxy-modal')?.textContent.includes('sk-agy-local-'),'clicking pool config opens standalone reverse proxy modal with fixed overlay styling, API key, and prominent ban-risk warning');
    assert(d.querySelectorAll('#agy-proxy-pool-list input.suite-pool-check').length===2,'standalone reverse proxy modal lists all authorized accounts with individual checkboxes');
    d.querySelector('#agy-proxy-pool-list input[data-proxy-email="backup@example.test"]').click();await pause(30);
    assert(proxyPoolEmails.includes('backup@example.test')&&!proxyPoolEmails.includes('main@example.test'),'toggling an account checkbox adds only selected account to the reverse proxy pool');
    d.querySelector('#agy-proxy-select-all').click();await pause(30);
    assert(proxyPoolEmails.length===2,'select-all adds all authorized accounts to the reverse proxy pool');
    d.querySelector('#agy-proxy-select-none').click();await pause(30);
    assert(proxyPoolEmails.length===0,'clear empties the reverse proxy pool cleanly');
    d.querySelector('[data-proxy-master-toggle=true]').click();await pause(40);
    assert(settings.reverseProxy===true&&!!d.querySelector('#agy-rp-sidebar-btn'),'enabling reverse proxy mounts its dedicated sidebar shortcut');
    d.querySelector('[data-proxy-master-toggle=true]').click();await pause(40);
    assert(settings.reverseProxy===false&&!d.querySelector('#agy-rp-sidebar-btn'),'disabling reverse proxy removes its sidebar shortcut cleanly');
    d.querySelector('#agy-rp-close-btn').click();await pause(20);
    assert(!d.querySelector('#agy-reverse-proxy-modal'),'closing standalone reverse proxy modal cleans up dialog');
    d.querySelector('#agy-suite-sidebar-button').focus();d.querySelector('#agy-suite-sidebar-button').click();await pause(20);
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    assert(!d.querySelector('#agy-suite-center')&&d.activeElement.id==='agy-suite-sidebar-button','Escape closes the dialog and restores focus to the sidebar');
    d.querySelector('#agy-suite-sidebar-button').click();
    assert(d.querySelector('#translate-me').textContent==='设置'&&!d.querySelector('#agy-claude-skin')&&!w.__AGY_MODEL_SWITCHER&&!d.querySelector('#agy-account-badge'),'Chinese localization runs independently without skin or account/API modules');
    assert(d.querySelector('#native-welcome').textContent==='欢迎回来，测试用户。今天从哪里继续？'&&d.querySelector('#checkout-btn').textContent==='本地检出'&&d.querySelector('#checkout-btn').getAttribute('aria-label')==='第 2 / 4 轮'&&d.querySelector('#history-top').getAttribute('aria-label')==='没有更早的消息了（已显示 92 / 92）'&&d.querySelector('#undo-turn-btn').getAttribute('aria-label')==='回退到此处','dynamic welcome, history-end, turn and user-step action aria-labels localize cleanly without touching user prompt text');
    assert(d.querySelector('#plan-title').textContent==='当前套餐：Google AI Ultra'&&d.querySelector('#plan-desc').textContent==='您已订阅最高等级的 Google AI 套餐。'&&d.querySelector('#feedback-btn').textContent==='意见反馈'&&d.querySelector('#remote-data-h').textContent==='远程智能体数据'&&d.querySelector('#remote-data-del').textContent==='删除所有远程智能体数据','Account settings plan tier, feedback and remote agent data strings localize accurately');
    assert(d.querySelector('#effort-ex').textContent==='极高'&&d.querySelector('#new-badge').textContent==='新'&&d.querySelector('#voice-inline').textContent==='使用 Fola'&&d.querySelector('#voice-split').textContent==='使用 Fola'&&d.querySelector('#voice-prose').textContent==='Use Fola','model effort level, New badge, and button-scoped voice CTA localize without touching prose');
    assert(d.querySelector('#ob-title').textContent==='开始前还有最后几件事……'&&d.querySelector('#ob-sub').textContent==='有几件事需要了解，还有几项设置需要确认。'&&d.querySelector('#ob-opt').textContent==='为你量身定制'&&d.querySelector('#ob-safe').textContent==='旨在帮助，而非伤害'&&d.querySelector('#ob-ctrl').textContent==='由你掌控'&&d.querySelector('#ob-improve').textContent.includes('帮助我们改进 Antigravity。')&&d.querySelector('#ob-improve').textContent.includes('允许 Google 收集并使用你的互动数据，但须遵守')&&d.querySelector('#ob-improve').textContent.includes('。你可以随时在设置中控制这一项。')&&!d.querySelector('#ob-improve').textContent.includes('Allow Google')&&d.querySelector('#ob-news').textContent.includes('及时了解最新动态。')&&d.querySelector('#ob-news').textContent.includes('订阅新闻简报'),'first-run onboarding page headings, descriptions, and multi-link consent notice localize completely');
    await w.__agySuite.save({i18n:false,api:true});await pause(150);
    assert(d.querySelector('#agy-suite-sidebar-button').nextElementSibling?.matches('[data-agy-custom-api-nav="1"]'),'suite entry sits directly above the relay API entry');
    assert(d.querySelector('#translate-me').textContent==='Settings'&&d.querySelector('#ob-title').textContent==='One last thing before getting started...'&&d.querySelector('#ob-improve').textContent.includes('Allow Google to collect and use your Interactions data')&&d.querySelector('#effort-ex').textContent==='Extra High'&&d.querySelector('#new-badge').textContent==='New'&&d.querySelector('#voice-inline').textContent==='Use Fola'&&d.querySelector('#voice-split').textContent==='Use Fola'&&d.querySelector('#native-welcome').textContent==='Welcome back, 测试用户. Where should we pick up?'&&d.querySelector('#checkout-btn').getAttribute('aria-label')==='Turn 2 of 4'&&d.querySelector('#undo-turn-btn').getAttribute('aria-label')==='Undo to this point'&&!w.__agyCnI18nActive&&!!w.__AGY_MODEL_SWITCHER,'disabling localization restores static and dynamic English while API remains usable');
    holdSettings=true;const apiSwitch=d.querySelector('[data-setting=api]');apiSwitch.click();const noise=d.createElement('div');d.body.appendChild(noise);await pause(40);
    assert(!apiSwitch.checked&&apiSwitch.disabled&&d.querySelector('#agy-suite-center [role=status]').textContent==='Saving…'&&w.__AGY_MODEL_SWITCHER,'API switch immediately shows pending feedback without reverting or unloading before confirmation');
    holdSettings=false;releaseSettings();await pause(60);assert(!w.__AGY_MODEL_SWITCHER&&!apiSwitch.disabled&&d.querySelector('[data-setting=api]')===apiSwitch,'confirmed API save preserves the input node and applies once');
    await w.__agySuite.save({api:true});noise.remove();
    failSettings=true;await w.__agySuite.save({showUsage:true});failSettings=false;
    assert(!d.querySelector('[data-setting=showUsage]').checked&&!d.querySelector('[data-setting=showUsage]').disabled&&d.querySelector('#agy-suite-center [role=status]').textContent.includes('Fixture save failure'),'failed save restores committed checkbox state and reports the error');
    await w.__agySuite.save({skin:true,replyFont:'sans',replySize:'large',readingWidth:'wide'});await pause(60);
    assert(d.querySelector('#agy-claude-skin')&&w.getComputedStyle(d.querySelector('[data-testid="planner-response-text"]')).fontSize==='18px'&&w.getComputedStyle(d.body).getPropertyValue('--max-conversation-width').trim()==='68rem','skin, font, font size and reading width update without page reload');
    assert(!d.querySelector('#agy-outline-pill')&&w.__agyConvTools,'floating conversation outline pill is hidden by default to avoid split-pane clutter');
    await w.__agySuite.save({showOutlinePill:true});await pause(40);
    assert(d.querySelector('#agy-outline-pill .agy-op-count')?.textContent==='2'&&d.querySelector('#agy-outline-pill [data-hide-outline-pill="true"]'),'when enabled, floating conversation outline pill counts active turns and mounts a direct hide button');
    w.__agyConvTools.open();await pause(30);
    assert(d.querySelectorAll('#agy-outline-drawer .agy-od-item').length===2&&d.querySelector('#agy-outline-drawer .agy-od-heading-chip')?.textContent.includes('Architecture')&&d.querySelector('#agy-outline-drawer .agy-od-telemetry')?.textContent.includes('tokens')&&d.querySelector('#agy-outline-drawer .agy-od-tel-langs')?.textContent.includes('js ×1'),'conversation outline renders turn list, AI sub-headings, and context token telemetry');
    d.querySelector('#agy-outline-drawer [data-star-turn="2"]').click();
    assert(d.querySelector('#agy-outline-pill .agy-op-star-dot')&&w.__agyConvTools.exportMarkdown({onlyStarred:true}).includes('| Metric | Ops |')&&!w.__agyConvTools.exportMarkdown({onlyStarred:true}).includes('const cap = 64;'),'starring a turn persists and exports clean GFM table Markdown for starred turns only');
    d.querySelector('#agy-outline-pill [data-hide-outline-pill="true"]').click();await pause(40);
    assert(!d.querySelector('#agy-outline-pill')&&w.__agySuite.getSettings().showOutlinePill===false&&d.querySelector('#agy-outline-drawer'),'clicking the × hide button on outline pill hides the pill immediately while keeping outline tools active');
    const handoff=w.__agyConvTools.buildHandoffBrief();
    assert(handoff.includes('<SESSION_HANDOFF')&&handoff.includes('Design a cache module')&&handoff.includes('| Metric | Ops |'),'session handoff compiler packages initial goal, starred milestones, and latest progress');
    w.__agyConvTools.toggleZenMode();
    assert(d.body.classList.contains('agy-zen-focus-mode')&&w.getComputedStyle(d.querySelector('nav.bg-sidebar')).display==='none'&&d.querySelector('#agy-zen-exit-pill'),'Zen focus mode hides outer sidebar chrome and mounts exit pill');
    d.querySelector('#agy-zen-exit-pill').click();
    assert(!d.body.classList.contains('agy-zen-focus-mode')&&w.getComputedStyle(d.querySelector('nav.bg-sidebar')).display!=='none','clicking Zen exit pill restores sidebar chrome cleanly');
    assert(w.__agyConvTools.exportMarkdown().includes('\\x60\\x60\\x60js\\nconst cap = 64;\\n\\x60\\x60\\x60')&&w.__agyConvTools.exportMarkdown().includes('**fast**'),'full conversation export preserves fenced code language and inline formatting');
    const longPre=d.querySelector('[data-testid="planner-response-text"] pre code');longPre.textContent=Array.from({length:20},(_,i)=>'const line'+i+' = '+i+';').join('\\n');w.__agyConvTools.refresh();
    const foldBtn=d.querySelector('.agy-code-fold-btn');assert(foldBtn&&foldBtn.textContent.includes('20'),'long code blocks mount a non-destructive line-count fold button');
    foldBtn.click();assert(foldBtn.closest('.rounded-xl').getAttribute('data-agy-code-folded')==='true'&&w.__agyConvTools.exportMarkdown().includes('\\x60\\x60\\x60js\\nconst line0 = 0;'),'folding a long code block preserves full code and language tag on Markdown export');
    longPre.textContent='const cap = 64; // <script>alert(1)</script>';w.__agyConvTools.refresh();
    const bookishHtml=w.__agyConvTools.exportBookishHtml();
    assert(bookishHtml.includes('id="theme-toggle"')&&bookishHtml.includes('href="#turn-1"')&&bookishHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;')&&!bookishHtml.includes('<script>alert(1)</script>'),'bookish HTML export builds a dual-theme TOC report and escapes script payloads safely');
    const selRange=d.createRange();selRange.selectNodeContents(d.querySelector('[data-testid="planner-response-text"] p'));
    const sel=w.getSelection();sel.removeAllRanges();sel.addRange(selRange);w.__agyConvTools.updateSelectionPill();
    assert(d.querySelector('#agy-selection-pill [data-sel-action="quote"]'),'selecting AI response text mounts the floating quote/template pill');
    d.querySelector('#agy-selection-pill [data-sel-action="quote"]').click();
    assert(editor.textContent.includes('> A fast LRU cache.')&&!d.querySelector('#agy-selection-pill'),'quote action formats selected text as Markdown blockquote in composer');
    editor.textContent='';
    w.__agyPromptVault.openWithDraft({title:'LRU Snippet',content:'Verify {{cache}}'});
    assert(d.querySelector('#agy-pv-edit-title')?.value==='LRU Snippet'&&d.querySelector('#agy-pv-edit-content')?.value==='Verify {{cache}}','saving selection to vault opens template editor pre-filled with snippet');
    w.__agyPromptVault.close();
    const codeCard=d.querySelector('[data-testid="planner-response-text"] .rounded-xl'),codeHeader=codeCard.querySelector(':scope > .border-b');
    codeHeader.firstChild.nodeValue='svg';longPre.textContent='<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg>';w.__agyConvTools.refresh();
    const previewBtn=codeCard.querySelector('.agy-code-preview-btn');assert(previewBtn&&previewBtn.textContent.includes('SVG'),'SVG/HTML code cards mount an inline live preview trigger');
    previewBtn.click();const previewFrame=codeCard.querySelector('iframe.agy-live-preview-frame');
    assert(previewFrame&&previewFrame.getAttribute('sandbox')==='allow-scripts'&&!previewFrame.getAttribute('sandbox').includes('allow-same-origin')&&previewFrame.srcdoc.includes("connect-src 'none'"),'live preview renders inside an opaque sandboxed iframe without allow-same-origin or network exfiltration');
    codeCard.querySelector('[data-preview-act="viewport"]').click();assert(previewFrame.dataset.viewport==='mobile','live preview supports desktop and mobile viewport switching');
    assert(w.__agyConvTools.exportMarkdown().includes('\\x60\\x60\\x60svg\\n<svg viewBox="0 0 20 20">')&&!w.__agyConvTools.exportMarkdown().includes('Preview SVG'),'open live preview panel does not pollute Markdown export');
    previewBtn.click();codeHeader.firstChild.nodeValue='js';longPre.textContent='const cap = 64;\\nconst ttl = 30;';
    const v2Pre=d.createElement('pre');v2Pre.className='notranslate';v2Pre.innerHTML='<div class="rounded-xl bg-muted border"><div class="border-b"><div class="text-muted-foreground">js</div><div class="flex"><button>Preview</button><button>Raw</button></div></div><div class="p-3"><code class="whitespace-pre-wrap">const cap = 128;\\nconst ttl = 30;\\nconst maxAge = 500;</code></div></div>';
    d.querySelectorAll('[data-testid="planner-response-text"]')[1].appendChild(v2Pre);w.__agyConvTools.refresh();
    const diffBtn=v2Pre.querySelector('.agy-code-diff-btn');assert(diffBtn&&diffBtn.textContent.includes('+2/-1'),'Antigravity v2.22 pre.notranslate code blocks mount turn-to-turn diff badges accurately');
    diffBtn.click();assert(v2Pre.querySelectorAll('.agy-diff-row[data-diff="add"]').length===2&&v2Pre.querySelectorAll('.agy-diff-row[data-diff="del"]').length===1,'inline code diff viewer renders exact added and removed lines');
    assert(w.__agyConvTools.exportMarkdown().includes('\\x60\\x60\\x60js\\nconst cap = 128;')&&!w.__agyConvTools.exportMarkdown().includes('PreviewRaw'),'v2.22 pre.notranslate export strips header buttons and diff UI cleanly');
    v2Pre.remove();longPre.textContent='const cap = 64;';w.__agyConvTools.refresh();
    const fixtureTable=d.querySelector('[data-testid="planner-response-text"] table');
    assert(fixtureTable.querySelector('caption.agy-table-tools [data-table-act="tsv"]')&&w.__agyConvTools.tableToDelimited(fixtureTable,'\\t')==='Metric\\tOps\\nHit\\t1.2M','AI Markdown tables mount Excel TSV/CSV export tools and serialize exact rows');
    const csvProbe=d.createElement('table');csvProbe.innerHTML='<tr><td>A,B</td><td>Say "Hi"</td></tr>';
    assert(w.__agyConvTools.tableToDelimited(csvProbe,',')==='"A,B","Say ""Hi"""','table CSV serializer applies RFC 4180 quote and comma escaping');
    w.__agyConvTools.close();
    await w.__agySuite.save({outline:false});await pause(40);
    assert(!d.querySelector('#agy-outline-pill')&&!d.querySelector('#agy-outline-drawer')&&!w.__agyConvTools,'disabling outline immediately removes floating pill and drawer');
    await w.__agySuite.save({outline:true});await pause(40);
    assert(d.querySelector('#agy-prompt-vault-trigger'),'prompt vault quick trigger mounts on composer');
    d.querySelector('#agy-prompt-vault-trigger').click();await pause(50);
    const varInput=d.querySelector('#agy-prompt-vault [data-prompt-var="module"]');
    assert(varInput&&d.querySelector('#agy-pv-preview').textContent.includes('zero-regression'),'prompt vault renders {{variable}} inputs and applies default values in live preview');
    varInput.value='auth-router';varInput.dispatchEvent(new w.Event('input'));
    assert(d.querySelector('#agy-pv-preview').textContent==='Audit auth-router with constraint zero-regression.','typing a variable updates the composed prompt preview live');
    d.querySelector('#agy-pv-insert').click();
    assert(!d.querySelector('#agy-prompt-vault-backdrop')&&editor.textContent==='Audit auth-router with constraint zero-regression.','inserting a composed prompt fills the Lexical composer and closes the modal');
    editor.textContent='';
    const importedCount=await w.__agyPromptVault.importPromptsJson(JSON.stringify([{id:'tpl-team',title:'Team Spec',category:'Team',pinned:true,content:'Deliver {{milestone}}'}]));
    assert(importedCount===1&&w.__agyPromptVault.getPrompts().some(p=>p.id==='tpl-team'),'prompt vault imports JSON template packs cleanly');
    await w.__agyPinboard.addPin({title:'Server Invariant',content:'Never modify app.asar',source:'Arch Chat'});
    assert(w.__agyPinboard.getPins().length===1&&d.querySelector('#agy-pinboard-trigger')?.textContent.includes('1/1'),'cross-session pinboard stores snippets and mounts composer badge');
    w.__agyPinboard.open();await pause(30);d.querySelector('#agy-pb-inject').click();
    assert(!d.querySelector('#agy-pinboard-backdrop')&&editor.textContent.includes('<CONTEXT_PINBOARD>')&&editor.textContent.includes('Never modify app.asar'),'pinboard injects structured cross-session context into composer');
    await w.__agyPinboard.clearPins();editor.textContent='';
    w.__agyPromptVault.saveDraftSnapshot('Refactor distributed lock manager with exponential backoff');
    w.__agyPromptVault.open();await pause(20);
    assert([...d.querySelectorAll('#agy-prompt-vault .agy-pv-cat')].some(b=>b.textContent.includes('Drafts')),'unsent composer drafts appear inside Prompt Vault');
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,bubbles:true}));
    assert(!d.querySelector('#agy-prompt-vault-backdrop')&&editor.textContent.length>0,'Ctrl+Enter inside Prompt Vault inserts the active template and closes modal');
    const liveKey='sk-proj-'+'K9mPqR7vWxYz2468AcEgIkMoQsUwYzAbCdEfGhIj';
    editor.textContent='Debug key '+liveKey;d.querySelector('[data-testid="send-button"]').click();
    assert(d.querySelector('#agy-secret-shield-banner'),'secret leak shield intercepts live API keys before submission');
    d.querySelector('#agy-secret-redact-btn').click();
    assert(editor.textContent==='Debug key [REDACTED_SECRET]'&&!d.querySelector('#agy-secret-shield-banner'),'one-click secret redaction masks credentials in-place inside composer');
    editor.textContent='';
    await w.__agyPinboard.addPin({title:'Decouple Keep',content:'Survives prompts off'});
    await w.__agySuite.save({prompts:false});await pause(50);
    assert(!d.querySelector('#agy-prompt-vault-trigger')&&!!w.__agyPinboard,'disabling prompts hides prompt vault trigger while keeping independent pinboard runtime alive');
    w.__agyPinboard.open();await pause(30);
    assert(!!d.querySelector('#agy-pinboard'),'independent pinboard modal still opens and operates when prompts is disabled');
    w.__agyPinboard.close();
    editor.textContent='Leak check '+liveKey;d.querySelector('[data-testid="send-button"]').click();
    assert(!!d.querySelector('#agy-secret-shield-banner'),'independent secretShield continues intercepting live keys even when prompts is disabled');
    d.querySelector('#agy-secret-redact-btn').click();editor.textContent='';
    await w.__agySuite.save({secretShield:false});await pause(50);
    assert(!w.__agyPromptVault&&!d.querySelector('#agy-prompt-vault-trigger')&&!d.querySelector('#agy-secret-shield-banner')&&!!w.__agyPinboard,'disabling both prompts and secretShield unloads prompt-vault host cleanly while preserving pinboard');
    await w.__agySuite.save({pinboard:false});await pause(50);
    assert(!w.__agyPinboard&&!d.querySelector('#agy-pinboard-trigger')&&!d.querySelector('#agy-pinboard-backdrop'),'disabling pinboard removes pinboard runtime and trigger cleanly');
    await w.__agySuite.save({prompts:true,pinboard:true,secretShield:true});await pause(50);
    await w.__agyPinboard.clearPins();
    assert(!!w.__agyPromptVault&&!!d.querySelector('#agy-prompt-vault-trigger')&&!!w.__agyPinboard,'re-enabling prompts, pinboard and secretShield restores all three independent modules cleanly');
    const spScope=d.querySelector('[data-side-panel-focus-scope="true"]');
    spScope.innerHTML='<div data-testid="binary-file-no-preview" data-agy-file-uri="file:///D:/spec.docx"><span>Preview is not available for this file type.</span></div>';
    w.__agySidePreview.inspectSidePanels();await pause(60);
    assert(spScope.querySelector('.agy-sp-host .agy-sp-doc h1')?.textContent==='Design Doc'&&spScope.querySelector('.agy-sp-host .agy-sp-table')?.textContent.includes('Zero-ASAR')&&spScope.querySelector('[data-testid="binary-file-no-preview"]'),'side-panel preview automatically upgrades binary DOCX fallback without detaching React-owned fallback node');
    spScope.innerHTML='<div data-testid="artifact-pdf-fallback" data-agy-file-uri="file:///D:/paper.pdf"><span>Inline PDF preview is not available in this environment.</span></div>';
    w.__agySidePreview.inspectSidePanels();await pause(60);
    assert(spScope.querySelector('.agy-sp-host iframe.agy-sp-pdf-frame')?.src.includes('paper.pdf')&&spScope.querySelector('.agy-sp-badge')?.textContent.includes('5 pages'),'side-panel preview upgrades PDF fallback to native streaming PDF frame with page count');
    spScope.innerHTML='<div data-agy-file-uri="file:///D:/bench.csv"><pre>Model,TPS</pre></div>';
    w.__agySidePreview.inspectSidePanels();await pause(30);
    const richPill=spScope.querySelector('.agy-sp-float-pill');assert(richPill&&!spScope.querySelector('.agy-sp-host'),'raw CSV/SVG tabs mount a non-intrusive rich preview pill');
    richPill.click();await pause(60);
    assert(spScope.querySelector('.agy-sp-host .agy-sp-table')?.textContent.includes('210')&&spScope.querySelector('.agy-sp-badge')?.textContent.includes('UTF-16LE'),'clicking rich preview pill renders interactive table with encoding badge');
    spScope.querySelector('[data-sp-act="nativeView"]').click();await pause(280);
    assert(!spScope.querySelector('.agy-sp-host')&&spScope.querySelector('.agy-sp-float-pill'),'clicking Native button returns cleanly to raw source view');
    const modelBtn=d.querySelector('button[data-testid="model-selector-trigger"]');
    const tsPill=modelBtn?.nextElementSibling;
    assert(tsPill&&tsPill.classList.contains('agy-ts-pill')&&w.__agyTokenSpeed,'token output speed pill mounts directly beside model-selector-trigger');
    const mainPane=d.querySelector('main');mainPane.setAttribute('data-cascade-id','conv-speed-a');
    w.dispatchEvent(new w.CustomEvent('agy-token-stream',{detail:{phase:'start',conversationId:'conv-speed-a',modelName:'Gemini 4 Hydrogen Extra'}}));
    await pause(80);
    w.dispatchEvent(new w.CustomEvent('agy-token-stream',{detail:{phase:'delta',conversationId:'conv-speed-a',modelName:'Gemini 4 Hydrogen Extra',kind:'text',delta:'Streaming output speed test response chunk one '}}));
    await pause(220);
    w.dispatchEvent(new w.CustomEvent('agy-token-stream',{detail:{phase:'done',conversationId:'conv-speed-a',modelName:'Gemini 4 Hydrogen Extra',usage:{outputTokens:40},totalText:'Streaming output speed test response chunk one done'}}));
    await pause(40);
    assert(tsPill.textContent.includes('tok/s')&&!/--/.test(tsPill.textContent)&&w.__agyTokenSpeed.getConversationRecord('conv-speed-a')?.lastTurn?.calibrated===true,'token speed pill measures streaming tok/s and calibrates with reported usage');
    tsPill.click();await pause(20);
    assert(d.querySelector('#agy-token-speed-popover')?.textContent.includes('40 tok')&&d.querySelector('#agy-token-speed-popover')?.textContent.includes('Verified Usage')&&!d.querySelector('#agy-token-speed-popover .agy-ts-hist-row'),'clicking speed pill opens simplified current-speed popover without turn history');
    mainPane.setAttribute('data-cascade-id','conv-speed-b');w.__agyTokenSpeed.refresh();await pause(20);
    assert(tsPill.textContent.includes('-- tok/s'),'switching conversations isolates token speed metrics per conversation');
    mainPane.setAttribute('data-cascade-id','conv-speed-a');w.__agyTokenSpeed.refresh();
    await w.__agySuite.save({tokenSpeed:false});await pause(40);
    assert(!d.querySelector('.agy-ts-pill')&&!w.__agyTokenSpeed,'disabling tokenSpeed removes pill and runtime cleanly');
    await w.__agySuite.save({tokenSpeed:true});await pause(40);
    assert(modelBtn.nextElementSibling?.classList.contains('agy-ts-pill'),'re-enabling tokenSpeed restores speed pill beside model selector');
    mainPane.setAttribute('data-cascade-id','conv-official-dom');w.__agyTokenSpeed.refresh();
    const composerEl=d.querySelector('[data-testid="agent-input-box"]');
    const cancelBtn=d.createElement('button');cancelBtn.setAttribute('data-tooltip-id','input-send-button-cancel-tooltip');composerEl.appendChild(cancelBtn);
    const officialUser=d.createElement('div');officialUser.setAttribute('data-testid','user-input-step');officialUser.innerHTML='<div data-quotable="true">Test official speed</div>';mainPane.appendChild(officialUser);
    w.__agyTokenSpeed.refresh();
    const officialReply=d.createElement('div');officialReply.setAttribute('data-testid','planner-response-text');officialReply.textContent='First chunk of official streaming reply ';mainPane.appendChild(officialReply);
    w.__agyTokenSpeed.refresh();await pause(140);
    officialReply.textContent+='with a second longer paragraph of tokens arriving sequentially.';
    w.__agyTokenSpeed.refresh();await pause(120);
    cancelBtn.remove();w.__agyTokenSpeed.refresh();await pause(320);
    const domRec=w.__agyTokenSpeed.getConversationRecord('conv-official-dom');
    assert(domRec?.lastTurn?.source==='dom'&&domRec.lastTurn.calibrated===false&&domRec.lastTurn.tokPerSec>0,'official DOM streaming measures non-zero tok/s automatically after generation completes');
    officialUser.remove();officialReply.remove();
    // Simulate Antigravity v2.33+ block-wrapped model trigger inside a flex-row container & [data-testid="agent-response"] [data-markdown-root]
    const flexRow=d.createElement('div');flexRow.style.cssText='display:flex;flex-direction:row;align-items:center;gap:4px;';
    const blockWrap=d.createElement('div');blockWrap.style.display='block';
    modelBtn.replaceWith(flexRow);blockWrap.appendChild(modelBtn);flexRow.appendChild(blockWrap);
    w.__agyTokenSpeed.refresh();await pause(30);
    const rowPill=blockWrap.nextElementSibling;
    const btnRect=modelBtn.getBoundingClientRect(),pillRect=rowPill?.getBoundingClientRect();
    assert(rowPill?.classList.contains('agy-ts-pill')&&flexRow.contains(rowPill)&&Math.abs(pillRect.top-btnRect.top)<10&&pillRect.left>=btnRect.right-1,'token speed pill mounts on the horizontal flex-row right beside block-wrapped model selector instead of wrapping below');
    mainPane.setAttribute('data-cascade-id','conv-v233-dom');w.__agyTokenSpeed.refresh();
    const cancel233=d.createElement('button');cancel233.setAttribute('data-testid','input-cancel-button');composerEl.appendChild(cancel233);
    const user233=d.createElement('div');user233.setAttribute('data-testid','user-message');user233.textContent='Measure v2.33 speed';mainPane.appendChild(user233);
    w.__agyTokenSpeed.refresh();
    const agentResp=d.createElement('div');agentResp.setAttribute('data-testid','agent-response');
    agentResp.innerHTML='<h6 class="sr-only">Agent said</h6><button data-testid="worked-for-collapsible">Running 1m 20s</button><div data-markdown-root=""><p>First streaming v2.33 prose segment </p></div>';
    mainPane.appendChild(agentResp);w.__agyTokenSpeed.refresh();await pause(130);
    agentResp.querySelector('[data-markdown-root] p').textContent+='followed by additional generated markdown words for steady speed measurement.';
    w.__agyTokenSpeed.refresh();await pause(130);
    cancel233.remove();w.__agyTokenSpeed.refresh();await pause(320);
    const rec233=w.__agyTokenSpeed.getConversationRecord('conv-v233-dom');
    assert(rec233?.lastTurn?.tokPerSec>0&&!agentResp.querySelector('[data-testid="worked-for-collapsible"]').textContent.includes('undefined'),'Antigravity v2.33 agent-response markdown stream is measured accurately without counting collapsible timers');
    // Issue #8 regression: single-batch DOM burst + tool pause must NOT divide 500+ tokens by 0.2s floor
    mainPane.setAttribute('data-cascade-id','conv-tool-burst');w.__agyTokenSpeed.refresh();
    const cancelBurst=d.createElement('button');cancelBurst.setAttribute('data-testid','input-cancel-button');composerEl.appendChild(cancelBurst);
    const userBurst=d.createElement('div');userBurst.setAttribute('data-testid','user-message');userBurst.textContent='Trigger tool burst';mainPane.appendChild(userBurst);
    w.__agyTokenSpeed.refresh();
    const respBurst=d.createElement('div');respBurst.setAttribute('data-testid','agent-response');
    respBurst.innerHTML='<div data-markdown-root=""><p>'+'Batch rendered assistant text segment '.repeat(55)+'</p></div>';
    mainPane.appendChild(respBurst);w.__agyTokenSpeed.refresh();await pause(1650);
    w.__agyTokenSpeed.refresh();await pause(30);
    assert(rowPill.textContent.includes('Tool step')&&!/\\d+\\.\\d+\\s*tok\\/s/.test(rowPill.textContent),'tool-wait pause after single-batch DOM burst shows waiting status instead of fabricated 2000+ tok/s');
    rowPill.click();await pause(20);
    assert(d.querySelector('#agy-token-speed-popover')?.textContent.includes('Tool step')&&!d.querySelector('#agy-token-speed-popover')?.textContent.includes('0.2s'),'popover during tool wait stays consistent with pill and avoids fake 0.2s duration');
    w.__agyTokenSpeed.closePopover();
    cancelBurst.remove();w.__agyTokenSpeed.refresh();await pause(320);
    const burstRec=w.__agyTokenSpeed.getConversationRecord('conv-tool-burst');
    assert(burstRec?.lastTurn?.insufficient===true&&burstRec.lastTurn.tokPerSec===null&&burstRec.lastTurn.tokens>=400&&rowPill.textContent.includes('-- tok/s'),'single-batch DOM completion marks insufficient data instead of amplifying tokens over 0.2s floor');
    userBurst.remove();respBurst.remove();
    flexRow.replaceWith(modelBtn);composerEl.appendChild(rowPill);user233.remove();agentResp.remove();mainPane.removeAttribute('data-cascade-id');w.__agyTokenSpeed.refresh();
    await w.__agySuite.save({sidePreview:false});await pause(40);
    assert(!spScope.querySelector('.agy-sp-float-pill')&&!w.__agySidePreview,'disabling sidePreview immediately removes preview overlays and runtime');
    await w.__agySuite.save({sidePreview:true});await pause(40);spScope.innerHTML='';w.__agySidePreview.inspectSidePanels();
    assert(w.getComputedStyle(d.querySelector('.bg-sidebar')).backgroundColor==='rgb(240, 238, 230)','light mode inset sidebar uses warm parchment beige instead of white');
    assert(!d.querySelector('.agy-suite-greeting')&&!d.querySelector('[data-setting="greetingName"]'),'redundant suite greeting and greeting name input are removed');
    assert(w.getComputedStyle(d.querySelector('[data-testid="planner-response-text"]')).fontFamily.includes('system-ui'),'reply font follows the selected sans serif style');
    await w.__agySuite.save({replyFont:'default'});assert(w.getComputedStyle(d.querySelector('[data-testid="planner-response-text"]')).fontFamily.includes('ClaudeSerif'),'default reply font follows the skin serif font');
    w.__AGY_THEME_SWITCHER.setMode('dark');await pause(60);
    assert(w.__agySuite.getSettings().themeMode==='dark'&&d.body.classList.contains('theme-dark'),'theme mode persists through the shared settings API');
    assert(w.getComputedStyle(d.querySelector('.bg-sidebar')).backgroundColor==='rgb(22, 21, 20)'&&w.getComputedStyle(d.body).getPropertyValue('--glass').trim()==='#2B2A27','dark mode inset sidebar and glass surfaces use warm charcoal instead of white');
    await w.__agySuite.save({skin:false});await pause(40);
    assert(!w.__AGY_THEME_SWITCHER&&!d.body.classList.contains('theme-dark')&&!d.querySelector('#agy-settings-skin-switcher'),'disabling skin stops theme overrides and restores official theme classes');
    assert(!d.querySelector('#agy-claude-skin')&&w.__AGY_MODEL_SWITCHER,'disabling skin keeps the English API interface active');
    assert(w.getComputedStyle(d.body).backgroundColor===nativeBackground&&w.getComputedStyle(d.querySelector('[data-testid="planner-response-text"]')).fontFamily===nativeFont&&!d.querySelector('.agy-suite-greeting'),'skin off restores native background and reply font');
    const api=w.__AGY_MODEL_SWITCHER,get=api.getState;api.getState=()=>({...get(),isSendingCustomChat:true});const before=posts;
    await w.__agySuite.save({api:false});api.getState=get;
    assert(posts===before&&w.__AGY_MODEL_SWITCHER===api,'turning off API during generation is blocked before saving or cleanup');
    await w.__agySuite.save({showUsage:true});
    assert(d.querySelector('[data-agy-custom-api-nav="1"]').nextElementSibling?.id==='agy-ms-usage'&&d.querySelectorAll('#agy-ms-usage tbody tr').length===2,'token usage switch immediately shows a sidebar table below the relay API entry even for an empty chat');
    assert(d.querySelector('#agy-ms-usage').textContent.includes('No relay requests')&&[...d.querySelectorAll('#agy-ms-usage td')].every(cell=>cell.textContent==='—'),'empty chats show a truthful explanation and missing usage instead of fabricated zeros');
    usageExchanges=[{usage:{inputTokens:120,outputTokens:30,reportedRounds:1,totalRounds:1,complete:true}},{usage:{inputTokens:80,outputTokens:20,reportedRounds:1,totalRounds:1,complete:true}}];await api.refreshState();
    assert([...d.querySelectorAll('#agy-ms-usage tbody tr:first-child td')].map(cell=>cell.textContent).join(',')==='80,20,100'&&[...d.querySelectorAll('#agy-ms-usage tbody tr:last-child td')].map(cell=>cell.textContent).join(',')==='200,50,250','table reports the latest turn and all reported chat tokens with correct totals');
    usageExchanges.push({usage:{inputTokens:0,outputTokens:null,reportedRounds:1,totalRounds:1,complete:false}});await api.refreshState();
    assert([...d.querySelectorAll('#agy-ms-usage tbody tr:first-child td')].map(cell=>cell.textContent).join(',')==='0,—,—'&&d.querySelector('#agy-ms-usage p').textContent.includes('complete usage'),'zero token counts are preserved and incomplete provider data is clearly marked');
    const table=d.querySelector('#agy-ms-usage table');api.syncAllUI();assert(d.querySelector('#agy-ms-usage table')===table,'unchanged token statistics preserve table nodes without repeated rendering');
    api.getState().bridge.conversationId='other-chat';api.syncAllUI();assert([...d.querySelectorAll('#agy-ms-usage td')].every(cell=>cell.textContent==='—'),'stale history from another conversation cannot appear in the usage table');
    await api.refreshState();await w.__agySuite.save({showUsage:false});assert(!d.querySelector('#agy-ms-usage'),'token display hides immediately without disabling the relay');
    usageExchanges=[];
    api.openModal();await pause(30);
    assert(d.querySelectorAll('#agy-ms-provider-preset option').length===8,'native model dialog provides all seven service presets including OpenAI Responses API');
    const preset=d.querySelector('#agy-ms-provider-preset');preset.value='deepseek';preset.dispatchEvent(new w.Event('change'));
    assert(d.querySelector('#agy-ms-input-base-url').value==='https://api.deepseek.com'&&d.querySelector('#agy-ms-input-protocol').value==='openai','DeepSeek preset fills its URL and protocol');
    const provider=d.querySelector('#agy-ms-provider');provider.value='fixture-provider';provider.dispatchEvent(new w.Event('change'));
    d.querySelector('#agy-ms-discover-btn').click();await pause(40);
    const checks=d.querySelectorAll('#agy-ms-discovered-chips input[type=checkbox]');assert(checks.length===3&&discoverCalls===1,'saved provider discovers models without asking for the key again');
    const discFilter=d.querySelector('#agy-ms-discovered-filter');discFilter.value='model-b';discFilter.dispatchEvent(new w.Event('input'));
    assert([...d.querySelectorAll('#agy-ms-discovered-chips .agy-ms-preset-chip')].filter(el=>el.style.display!=='none').length===1,'discovery filter narrows visible model chips in real time');
    d.querySelector('#agy-ms-discover-select-visible').click();assert(checks[1].checked&&!checks[0].checked,'select-visible checks only filtered models');
    d.querySelector('#agy-ms-discover-clear').click();discFilter.value='';discFilter.dispatchEvent(new w.Event('input'));
    for(const input of [checks[0],checks[2]]){input.checked=true;input.dispatchEvent(new w.Event('change'));}
    d.querySelector('#agy-ms-import-btn').click();await pause(70);
    assert(imported.providerId==='fixture-provider'&&imported.modelIds.join(',')==='model-a,model-c'&&!imported.apiKey,'native bulk import submits only selected models using the shared provider');
    d.querySelector('#agy-ms-benchmark-all-btn').click();await pause(80);
    assert(d.querySelector('.agy-ms-tag.champion')&&d.querySelector('#agy-ms-pick-fastest-btn')?.textContent.includes('125ms'),'parallel relay benchmark measures all nodes and highlights the lowest-latency champion');
    d.querySelector('#agy-ms-pick-fastest-btn').click();await pause(60);
    assert(api.getState().activeMode==='custom'&&api.getState().activeModelId==='mdl-1','one-click fastest picker activates the lowest-latency healthy relay model');
    await api.selectModel('official');savedModels=[];await api.refreshState();
    d.querySelector('#agy-model-manager-backdrop')?.remove();
    await w.__agySuite.save({accounts:true});await pause(120);
    assert(d.querySelector('#agy-account-badge')?.textContent.includes('8%')&&quotaCalls===1,'account capsule shows matching quota and refreshes current account data');
    assert(d.querySelector('[role=status]')&&[...d.querySelectorAll('button')].some(b=>b.textContent==='Switch account'),'low quota offers a manual backup switch');
    const quotaCase=(weekly,fiveHour,order=false,resetTime='')=>({...accounts[0],quotaSummary:{updatedAt:new Date().toISOString(),groups:[{displayName:'Gemini Models',buckets:(order?[['5h',fiveHour],['weekly',weekly]]:[['weekly',weekly],['5h',fiveHour]]).map(([window,remainingPercent])=>({window,remainingPercent,resetTime,displayName:window==='5h'?'Five Hour Limit Remaining':'Weekly Limit Remaining'}))},{displayName:'Claude and GPT models',buckets:[{window:'weekly',displayName:'Weekly Limit Remaining',remainingPercent:4},{window:'5h',displayName:'Five Hour Limit Remaining',remainingPercent:70}]}]}});
    const quota=w.__agyQuotaBadge;
    const futureIso=new Date(Date.now()+7500000).toISOString();
    const fiveHour=quotaCase(80,20,false,futureIso);w.dispatchEvent(new w.CustomEvent('agy-accounts-updated',{detail:[fiveHour,accounts[1]]}));
    assert(quota.selection(fiveHour,'Gemini 3.8 Flash High').window==='5h'&&quota.percentage(fiveHour,'Gemini 3.8 Flash High')===20&&d.querySelector('#agy-account-badge').textContent.includes('5h 20%'),'real upstream group and period-only bucket labels select the lower 5h quota without using another model pool');
    d.querySelector('#agy-account-badge').click();assert(d.querySelector('.quota-percent').textContent==='5h 20%'&&d.querySelector('.quota-account-meta').textContent.includes('2h')&&d.querySelector('[data-smart-switch="true"]'),'switch menu identifies the selected quota period, reset countdown, and one-click highest-quota action');d.body.dispatchEvent(new w.PointerEvent('pointerdown',{bubbles:true}));
    const weekly=quotaCase(15,60);w.dispatchEvent(new w.CustomEvent('agy-accounts-updated',{detail:[weekly]}));
    assert(quota.selection(weekly,'Gemini').window==='weekly'&&d.querySelector('#agy-account-badge').textContent.includes('week 15%'),'capsule shows the weekly quota when it is lower');
    assert(quota.selection(quotaCase(50,50,true),'Gemini').window==='weekly','equal quotas prefer weekly even when 5h arrives first');
    assert(quota.selection(quotaCase(null,0),'Gemini').percent===0&&quota.selection(quotaCase(null,0),'Gemini').window==='5h'&&quota.selection(quotaCase(25,null),'Gemini').window==='weekly','missing periods are ignored and exhausted zero-percent quotas stay valid');
    assert(quota.percentage(fiveHour,'Claude Opus 4.6')===4&&quota.percentage(fiveHour,'GPT-OSS 120B')===4&&quota.percentage(fiveHour,'Unknown model')===4,'Claude and GPT share their pool while unknown models fall back to the lowest known quota');
    assert(quota.selection(quotaCase(null,null),'Gemini')===null,'matched model groups with no reported values cannot borrow another model pool');
    const splitGemAcc={email:'ultra@example.test',label:'Ultra',planTier:'Google AI Ultra',isCurrent:true,quotaSummary:{updatedAt:new Date().toISOString(),groups:[{displayName:'Claude and GPT models',buckets:[{window:'weekly',remainingPercent:95}]},{displayName:'Gemini models',buckets:[{displayName:'Gemini Pro/4',window:'5h',remainingPercent:62},{displayName:'Gemini Flash',window:'daily',remainingPercent:99}]}]}};
    assert(quota.percentage(splitGemAcc,'Gemini 4 Carbon High')===62&&quota.percentage(splitGemAcc,'Gemini 3 Flash')===99&&quota.selection(splitGemAcc,'Gemini 3 Flash').window==='daily','split Gemini Pro/4 and Flash tiers resolve per-tier quotas and daily windows accurately');
    accounts=[splitGemAcc,accounts[1]];w.localStorage.setItem('__agy_saved_accounts__',JSON.stringify(accounts));
    d.getElementById('agy-settings-account-switcher')?.remove();w.__agySuiteModules.accounts();await pause(60);
    const qItems=[...d.querySelectorAll('#agy-settings-account-switcher [data-card-email="ultra@example.test"] .agy-as-qitem')];
    assert(qItems.length===3&&qItems[0].dataset.quotaFamily==='gemini'&&qItems[0].classList.contains('gemini-primary')&&qItems[2].dataset.quotaFamily==='3p'&&d.querySelector('#agy-settings-account-switcher .agy-as-tier')?.textContent==='AI Ultra','Account switcher widget always orders and highlights Gemini quotas before Claude/GPT and displays plan tier');
    accounts=[account('main@example.test',8,true),account('backup@example.test',100,false)];
    w.dispatchEvent(new w.CustomEvent('agy-accounts-updated',{detail:accounts}));
    d.querySelector('#agy-account-badge').click();assert(d.querySelector('#agy-account-menu'),'account capsule opens a one-click switch menu');
    [...d.querySelectorAll('#agy-account-menu button')].find(b=>b.textContent.includes('backup@')).click();await pause(100);
    assert(switches===1&&d.querySelector('#agy-account-badge').textContent.includes('100%'),'choosing backup switches exactly once and refreshes the capsule');
    assert(d.querySelector('#agy-account-capsule')&&w.getComputedStyle(d.querySelector('#agy-account-badge')).width!=='1000px','quota badge uses a compact capsule instead of a full-width button');
    await w.__agyPinboard.addPin({title:'Capsule Persist',content:'Stay mounted across quota toggles'});
    await w.__agySuite.save({showQuota:false});await pause(40);
    assert(!d.querySelector('#agy-account-badge')&&!d.querySelector('#agy-account-menu')&&w.__agyQuotaBadge&&d.querySelector('#agy-prompt-vault-trigger')&&d.querySelector('#agy-pinboard-trigger'),'turning quota display off immediately hides the capsule while preserving prompt vault and pinboard triggers');
    await w.__agyPinboard.clearPins();
    await w.__agySuite.save({showQuota:true});await pause(40);d.querySelector('#agy-account-badge').click();
    quotaFailure=true;d.querySelector('[data-quota-refresh]').click();await pause(90);
    assert(d.querySelector('#agy-account-toast')?.textContent.includes('authorization expired')&&!d.querySelector('#agy-account-toast')?.textContent.includes('unauthorized_client'),'manual authorization failure displays a concise recovery message without raw JSON');
    assert(d.querySelector('#agy-account-menu').textContent.includes('Reauthorize')&&d.querySelector('#agy-account-badge').textContent.includes('100%'),'failed refresh keeps cached quota and marks the affected account for reauthorization');
    await pause(6100);assert(!d.querySelector('#agy-account-toast'),'authorization error automatically disappears after six seconds');quotaFailure=false;
    await w.__agySuite.save({accounts:false,api:false});await pause(60);
    assert(!d.querySelector('#agy-account-badge')&&!d.querySelector('#agy-account-menu')&&!w.__AGY_MODEL_SWITCHER,'module disable cleans badges, menus and API runtime');
    w.__agySuite.openCenter();await pause(30);
    d.querySelector('#agy-suite-open-palette').click();await pause(30);
    assert(d.querySelector('#agy-command-palette')&&!d.querySelector('#agy-suite-center'),'control center quickbar launches the unified command palette');
    const cpInput=d.querySelector('#agy-cp-input');cpInput.value='full';cpInput.dispatchEvent(new w.Event('input'));
    cpInput.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await pause(60);
    assert(!d.querySelector('#agy-command-palette-backdrop')&&w.__agySuite.getSettings().readingWidth==='full'&&w.__agySuite.getSettings().skin===true,'command palette filters and executes actions via keyboard');
    await w.__agySuite.save({skin:false,readingWidth:'standard'});w.__agySuite.openCenter();await pause(40);
    w.eval(${JSON.stringify(bundle)});await pause(40);
    assert(!w.__AGY_MODEL_SWITCHER&&d.querySelectorAll('#agy-suite-center').length===1,'identical bundle reinjection respects disabled modules and stays idempotent');
    delete w.__agyRendererBundleId;settings={...settings,reverseProxy:true};w.__agySuiteInitialSettings={...settings};
    w.eval(${JSON.stringify(bundle)});await pause(80);
    w.__agyReverseProxy.openModal();await pause(80);
    assert(!!d.getElementById('agy-reverse-proxy-style')&&w.getComputedStyle(d.getElementById('agy-reverse-proxy-backdrop')).position==='fixed'&&d.querySelectorAll('#agy-proxy-pool-list input.suite-pool-check').length===2&&d.querySelector('#agy-reverse-proxy-modal')?.textContent.includes('sk-agy-local-'),'updated bundle reinjection keeps reverse proxy stylesheet, fixed overlay layout, API key, and authorized account pool intact');
    w.__agyReverseProxy.closeModal();await pause(20);
    // ── Phase 3A: Full E2E Regression for All Newly Added Modules ──
    // (a) Studio Anime Gemini Pet v4 (geminiPet): compact 96px dock, 106 actions, 9 festivals, randomAllAvailable + custom randomPool, splash hide gate, menu side-avoidance, 0-residual cleanup
    assert(!!w.__agyGeminiPet&&!!d.getElementById('agy-gemini-pet-root')&&d.getElementById('agy-gemini-pet-root').getAttribute('data-ag-localization-skip')==='true','Gemini companion pet mounts docked above composer with localization-skip guard');
    assert(w.__agyGeminiPet.getState().sizePx===96&&w.__agyGeminiPet.getActions().length>=100&&w.__agyGeminiPet.getState().randomAllAvailable===true&&w.__agyGeminiPet.getFestivals().length>=9,'Gemini companion pet v4 defaults to compact 96px, exposes full 106-action catalog with randomAllAvailable enabled, and 9 seasonal festival modes');
    w.__agyGeminiPet.setRandomPool({play_cube:true,eat_token:false});
    const petPool=w.__agyGeminiPet.getRandomPool();
    assert(petPool.play_cube===true&&petPool.eat_token===false,'Gemini companion pet persists user-selected random action pool toggles');
    w.__agyGeminiPet.setRandomPool({play_cube:false,eat_token:true});
    w.__agyGeminiPet.setSizePx(72);await pause(15);
    assert(w.__agyGeminiPet.getState().sizePx===72,'Gemini companion pet supports live compact size adjustment');
    w.__agyGeminiPet.setSizePx(96);
    // Verify real-time composer rim tracking when pasted image grows the composer upward and shrinks back
    const compBox=d.querySelector('[data-testid="agent-input-box"]');
    compBox.style.cssText='position:fixed;left:180px;right:180px;bottom:40px;min-height:90px;display:flex;flex-direction:column;';
    w.__agyGeminiPet.dockToComposer(false);await pause(40);
    // Verify startup blurred splash-screen hide gate (false -> true while blurred -> false once cleared)
    assert(!d.getElementById('agy-gemini-pet-root').classList.contains('agp-awaiting-page'),'Gemini pet is visible when formal workspace composer is ready');
    const blurSplash=d.createElement('div');blurSplash.id='fixture-blur-splash';blurSplash.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;backdrop-filter:blur(12px);background:rgba(255,255,255,0.4);z-index:50;';
    d.body.appendChild(blurSplash);await pause(420);
    assert(d.getElementById('agy-gemini-pet-root').classList.contains('agp-awaiting-page'),'Gemini pet hides automatically during blurred startup splash overlay');
    blurSplash.remove();await pause(420);
    assert(!d.getElementById('agy-gemini-pet-root').classList.contains('agp-awaiting-page'),'Gemini pet fades back in automatically once formal workspace is visible');
    const yBeforeImg=d.getElementById('agy-gemini-pet-root').getBoundingClientRect().top;
    const pasteTray=d.createElement('div');pasteTray.id='fixture-pasted-image-tray';pasteTray.style.cssText='height:180px;width:100%;flex:none;';
    compBox.prepend(pasteTray);await pause(80);
    const yWithImg=d.getElementById('agy-gemini-pet-root').getBoundingClientRect().top;
    const boxTopWithImg=compBox.getBoundingClientRect().top;
    assert(yWithImg<yBeforeImg-140&&Math.abs((yWithImg+96*(490/512)-4)-boxTopWithImg)<=4,'Gemini companion pet automatically tracks composer top edge upward when pasted image expands the box');
    pasteTray.remove();await pause(80);
    const yAfterRemove=d.getElementById('agy-gemini-pet-root').getBoundingClientRect().top;
    assert(Math.abs(yAfterRemove-yBeforeImg)<=4,'Gemini companion pet automatically realigns downward when pasted image is cleared');
    compBox.style.cssText='';
    w.__agyGeminiPet.playAction('cheer');w.__agyGeminiPet.setFestival('spring');await pause(30);
    assert(w.__agyGeminiPet.getState().activeFestival==='spring','Gemini companion pet switches actions and seasonal festival themes smoothly');
    // Verify Zero-Bubble Pure-Action Mode + adaptive right-edge docking:
    // - Bubbles ON: stays safely right without clipping the speech bubble
    // - Bubbles OFF: hides all text bubbles while tool actions + props render, and hugs further right automatically
    compBox.style.cssText='position:fixed;left:180px;right:180px;bottom:40px;min-height:90px;display:flex;flex-direction:column;';
    w.__agyGeminiPet.setBubblesEnabled(true);w.__agyGeminiPet.dockToComposer(false);await pause(25);
    const xBubblesOn=w.__agyGeminiPet.getState().x;
    w.__agyGeminiPet.showBubble('这是一条用来校验右边界防裁切的星辰对话气泡提示文字！',3000);await pause(25);
    const bubbleRect=d.getElementById('agy-gemini-pet-root').querySelector('.agp-bubble').getBoundingClientRect();
    const safeRightLimit=Math.min(w.innerWidth,compBox.getBoundingClientRect().right+14);
    assert(bubbleRect.width>80&&bubbleRect.right<=safeRightLimit+1,'speech bubble clamps safely within composer and viewport right bounds without clipping text');
    w.__agyGeminiPet.setBubblesEnabled(false);
    w.__agyGeminiPet.playAction('tool');await pause(30);
    const petRootEl=d.getElementById('agy-gemini-pet-root');
    const xBubblesOff=w.__agyGeminiPet.getState().x;
    assert(xBubblesOff>xBubblesOn+18,'disabling text bubbles automatically shifts Gemini pet further right toward the composer corner');
    assert(w.__agyGeminiPet.getState().showBubbles===false&&petRootEl.classList.contains('bubbles-off')&&w.getComputedStyle(petRootEl.querySelector('.agp-bubble')).display==='none'&&!!petRootEl.querySelector('.agp-work-overlay .agp-work-svg'),'zero-bubble mode hides all text bubbles while tool actions and animated toolkit props still render');
    // Verify live Antigravity DOM work-state sensing (tool call -> tool props, then completion)
    const liveCancelBtn=d.createElement('button');liveCancelBtn.setAttribute('data-testid','input-cancel-button');compBox.appendChild(liveCancelBtn);
    const liveAgentStep=d.createElement('div');liveAgentStep.setAttribute('data-testid','agent-response');
    liveAgentStep.innerHTML='<h6 class="sr-only">智能体运行中</h6><div>运行命令 run_command build</div>';
    mainPane.appendChild(liveAgentStep);
    await pause(450);
    assert(w.__agyGeminiPet.getState().workState==='tool'&&!!petRootEl.querySelector('.agp-work-overlay .agp-work-svg'),'live Antigravity running tool DOM automatically triggers Gemini pet toolkit state');
    liveCancelBtn.remove();liveAgentStep.remove();await pause(450);
    assert(w.__agyGeminiPet.getState().workState==='idle','Gemini pet returns to idle automatically once Antigravity finishes running');
    w.__agyGeminiPet.setBubblesEnabled(true);
    compBox.style.cssText='';
    w.__agyGeminiPet.setFestival('dragonboat');await pause(20);
    assert(w.__agyGeminiPet.getState().activeFestival==='dragonboat','Gemini companion pet switches to extended dragonboat theme cleanly');
    w.__agyGeminiPet.setFestival('christmas');await pause(20);
    assert(w.__agyGeminiPet.getState().activeFestival==='christmas','Gemini companion pet switches to christmas theme cleanly');
    assert(!d.querySelector('#agy-gemini-pet-root .agp-quickbar'),'Gemini pet keeps chat uncluttered with no bottom hover quickbar below her feet');
    // Verify all adjustments live cleanly inside Control Center via embedded pet settings drawer
    w.__agySuite.openCenter();await pause(30);
    d.querySelector('#agy-suite-open-pet').click();await pause(30);
    const petDrawer=d.querySelector('#agy-suite-center #agy-suite-pet-drawer');
    assert(!!petDrawer&&!!d.querySelector('#agy-suite-center')&&!d.querySelector('#agy-gemini-pet-menu.open'),'clicking Pet Settings in Control Center opens embedded pet settings drawer inside Control Center without cluttering chat');
    const drawerBubblesCb=petDrawer.querySelector('[data-agp-opt="bubbles"]');
    assert(!!drawerBubblesCb&&drawerBubblesCb.checked===true,'embedded Control Center pet drawer exposes live text-bubble toggle');
    drawerBubblesCb.click();await pause(20);
    assert(w.__agyGeminiPet.getState().showBubbles===false,'toggling text bubbles inside Control Center pet drawer updates pet live');
    petDrawer.querySelector('[data-agp-opt="bubbles"]').click();await pause(20);
    assert(w.__agyGeminiPet.getState().showBubbles===true,'re-enabling text bubbles inside Control Center pet drawer restores bubbles live');
    // Verify opt-in Desktop Free-Float toggle inside 桌宠设置 (strictly OFF by default, zero polling while off)
    const floatCb=petDrawer.querySelector('[data-agp-opt="desktop-float"]');
    assert(!!floatCb&&floatCb.checked===false&&w.__agyGeminiPet.getState().desktopFloat===false&&!d.getElementById('agy-gemini-pet-root').classList.contains('desktop-floating')&&petStateGets===0,'desktop free-float defaults strictly off with zero state polling and pet staying inside app');
    floatCb.click();await pause(60);
    assert(w.__agyGeminiPet.getState().desktopFloat===true&&petPrefsStore.desktopFloat===true&&!!petDrawer.querySelector('[data-agp-opt="desktop-ontop"]')&&!!petDrawer.querySelector('[data-agp-opt="desktop-return"]')&&!d.getElementById('agy-gemini-pet-root').classList.contains('desktop-floating'),'enabling desktop free-float persists desktopFloat=true, reveals Always-on-Top & Return controls, and keeps in-app pet visible until desktop window heartbeat arrives');
    petStateMock.desktopActive=true;
    w.__agyGeminiPet.setDesktopFloat(true);await pause(60);
    assert(w.__agyGeminiPet.getState().desktopActive===true&&d.getElementById('agy-gemini-pet-root').classList.contains('desktop-floating'),'once desktop floating window reports active heartbeat, in-app pet hides cleanly to avoid duplicate characters');
    const cmdCountBefore=petStatePosts.length;
    w.__agyGeminiPet.playAction('fireworks');await pause(30);
    assert(petStatePosts.length>cmdCountBefore&&petStatePosts.some(p=>p.command?.type==='playAction'&&p.command?.payload?.id==='fireworks'),'in-app action commands forward cleanly to the desktop floating pet via /api/suite/pet-state');
    petDrawer.querySelector('[data-agp-opt="desktop-return"]').click();await pause(40);
    petStateMock.desktopActive=false;
    assert(w.__agyGeminiPet.getState().desktopFloat===false&&petPrefsStore.desktopFloat===false&&!d.getElementById('agy-gemini-pet-root').classList.contains('desktop-floating'),'clicking Return Inside App disables desktop free-float and restores in-app pet immediately');
    petDrawer.querySelector('[data-etab="random"]').click();await pause(20);
    assert(petDrawer.querySelectorAll('input[data-pool-id]').length>=9,'embedded Control Center pet drawer renders customizable random action pool');
    w.__agySuite.closeCenter();await pause(20);
    // Verify right-click context menu on Gemini pet is still preserved
    d.getElementById('agy-gemini-pet-root').dispatchEvent(new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true}));await pause(30);
    const petEl=d.getElementById('agy-gemini-pet-root'),petMenu=d.getElementById('agy-gemini-pet-menu');
    const petRect=petEl?.getBoundingClientRect(),menuRect=petMenu?.getBoundingClientRect();
    assert(!!petMenu&&petMenu.classList.contains('open')&&menuRect.width>0&&(menuRect.right<=petRect.left+6||menuRect.left>=petRect.right-6||menuRect.bottom<=petRect.top+6),'right-clicking Gemini pet still opens context menu without occluding the character');
    w.__agyGeminiPet.closeMenu();
    await w.__agySuite.save({geminiPet:false});await pause(40);
    assert(!w.__agyGeminiPet&&!d.getElementById('agy-gemini-pet-root')&&!d.getElementById('agy-gemini-pet-fx')&&!d.getElementById('agy-gemini-pet-style'),'disabling geminiPet leaves zero residual DOM, FX canvas, style, or global state');
    // Simulate Antigravity restarting on a brand-new localhost port (empty localStorage) with delayed remote prefs:
    // mount() must NOT fire a premature POST overwriting saved prefs with defaults, and must restore size/bubbles/dnd/roam/pool!
    w.localStorage.removeItem('__agy_gemini_pet_v3__');
    petPrefsStore={sizePx:144,showBubbles:false,dndMode:true,roamEnabled:false,fixedMode:true,randomAllAvailable:false,randomPool:{play_cube:true,eat_token:false},positionMode:'composer',composerOffsetRight:48};
    petPrefsPostCount=0;holdPetPrefsGet=true;
    await w.__agySuite.save({geminiPet:true});await pause(280);
    assert(petPrefsPostCount===0,'fresh port mount does not overwrite persisted backend pet-prefs before remote hydration completes');
    holdPetPrefsGet=false;releasePetPrefsGet?.();await pause(60);
    const restoredPet=w.__agyGeminiPet.getState(),restoredRoot=d.getElementById('agy-gemini-pet-root');
    assert(restoredPet.sizePx===144&&restoredRoot.style.width==='144px'&&restoredPet.showBubbles===false&&restoredPet.dndMode===true&&restoredRoot.classList.contains('dnd-mode')&&restoredPet.roamEnabled===false&&restoredPet.randomAllAvailable===false&&w.__agyGeminiPet.getRandomPool().eat_token===false,'cross-restart hydration restores sizePx, DOM width, zero-bubble, DND class, roam toggle, and random pool from backend pet-prefs');
    petPrefsStore={};
    assert(!!w.__agyGeminiPet&&!!d.getElementById('agy-gemini-pet-root'),'re-enabling geminiPet restores companion cleanly');

    // (b) Token Usage Analytics Hub (tokenStats): Alt+T dashboard, cache-aware KPIs, SVG chart, model rank, live event update, 0-residual cleanup
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'t',altKey:true,bubbles:true}));await pause(60);
    assert(!!d.getElementById('agy-token-stats-modal')&&d.querySelectorAll('#agy-token-stats-modal .agy-tstats-kpi').length===5&&!!d.querySelector('#agy-token-stats-modal [data-kpi="cache"]')&&!!d.querySelector('#agy-token-stats-modal svg')&&d.getElementById('agy-token-stats-modal').textContent.includes('Gemini 4 Pro'),'Alt+T opens Token Usage Analytics dashboard with cache-aware KPI cards, SVG trend chart, and model rankings');
    const prevTurns=tokenStatEvents.length;
    w.dispatchEvent(new w.CustomEvent('agy-token-turn-recorded',{detail:{turnId:'live-e2e-1',source:'official',calibrated:false,modelName:'Gemini 4 Pro',conversationId:'conv-speed-a',outputTokens:500,inputTokens:1500,tokPerSec:91.0,peakTokPerSec:102.0,ttftMs:180,activeMs:5500,wallMs:5800}}));
    await pause(80);
    assert(tokenStatEvents.length===prevTurns+1,'agy-token-turn-recorded event reports live turn metrics into Token Analytics backend');
    w.__agyTokenStats.close();
    await w.__agySuite.save({tokenStats:false});await pause(40);
    assert(!w.__agyTokenStats&&!d.getElementById('agy-token-stats-backdrop')&&!d.getElementById('agy-tstats-sidebar-btn')&&!d.getElementById('agy-token-stats-style'),'disabling tokenStats cleans dashboard, sidebar entry, style, and global API with zero residual');
    await w.__agySuite.save({tokenStats:true});await pause(40);
    assert(!!w.__agyTokenStats,'re-enabling tokenStats restores analytics module cleanly');

    // (c) Global History Search & Brain Cleaner (historySearch): Alt+F, highlight <mark>, cleaner tab & confirm bar, 0-residual cleanup
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'f',altKey:true,bubbles:true}));await pause(60);
    assert(!!d.getElementById('agy-history-modal'),'Alt+F opens Global History Search & Brain Cleaner modal');
    const hsInput=d.getElementById('agy-hs-query');hsInput.value='Quantum';hsInput.dispatchEvent(new w.Event('input'));
    hsInput.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await pause(60);
    assert(d.querySelector('#agy-history-modal mark.agy-hs-mark')?.textContent==='Quantum','History search highlights matching transcript snippets safely with mark nodes');
    const cleanerTab=[...d.querySelectorAll('#agy-history-modal .agy-hs-tab')][1];cleanerTab.click();await pause(60);
    assert(d.querySelectorAll('#agy-history-modal .agy-hs-kpi').length===3&&d.querySelectorAll('#agy-history-modal .agy-hs-storage-row').length===2,'Brain Cleaner tab renders 3 KPI summary cards and per-session storage rows');
    const oldCb=d.querySelector('#agy-history-modal .agy-hs-storage-row input[type="checkbox"]:not(:disabled)');oldCb.click();await pause(20);
    d.querySelector('#agy-hs-foot button.primary').click();await pause(20);
    assert(!!d.querySelector('#agy-hs-foot .agy-hs-confirm-bar'),'Brain Cleaner requires explicit second-step Recycle Bin confirmation bar before cleanup');
    w.__agyHistorySearch.close();
    await w.__agySuite.save({historySearch:false});await pause(40);
    assert(!w.__agyHistorySearch&&!d.getElementById('agy-history-backdrop')&&!d.getElementById('agy-history-style'),'disabling historySearch removes modal, style, and global runtime with zero residual');
    await w.__agySuite.save({historySearch:true});await pause(40);

    // (d) Context Health & KV Cache Monitor (contextHealth): horizontal pill beside token-speed, Alt+H modal + SVG chart, 0-residual cleanup
    await w.__agyContextHealth.refresh();await pause(40);
    const chPill=d.querySelector('.agy-ch-pill'),tsPillNow=d.querySelector('.agy-ts-pill');
    assert(!!chPill&&!!tsPillNow&&tsPillNow.nextElementSibling===chPill,'contextHealth micro-pill mounts horizontally right beside token-speed pill without disrupting order');
    // Verify 3-tier unified inline composer bar (full -> compact -> overflow ··· menu -> restore)
    await w.__agySuite.save({accounts:true,showQuota:true,prompts:true});await pause(80);
    const barSlot=d.createElement('div');barSlot.style.cssText='display:flex;flex-direction:row;align-items:center;width:760px;min-width:0;';
    const barRow=d.createElement('div');barRow.style.cssText='display:flex;flex-direction:row;align-items:center;gap:4px;min-width:0;';
    modelBtn.replaceWith(barSlot);barSlot.appendChild(barRow);barRow.appendChild(modelBtn);
    w.__agyTokenSpeed.refresh();await w.__agyContextHealth.refresh();w.__agyQuotaBadge.refresh();await pause(80);
    w.__agyComposerBar.sync();await pause(30);
    const inlineCap=d.getElementById('agy-account-capsule');
    const inlineTsRect=d.querySelector('.agy-ts-pill').getBoundingClientRect();
    const inlineAccRect=d.getElementById('agy-account-badge').getBoundingClientRect();
    assert(inlineCap?.dataset.agyInlineBar==='true'&&inlineCap.parentElement===barRow&&Math.abs(inlineAccRect.top-inlineTsRect.top)<10&&w.__agyComposerBar.getState().mode==='full'&&!d.getElementById('agy-composer-overflow-btn'),'Prompt Vault and Account Quota pills mount inline right beside Context Health on the same horizontal row in wide windows');
    barSlot.style.width='370px';w.__agyComposerBar.sync();await pause(20);
    assert(w.__agyComposerBar.getState().mode==='compact'&&barRow.classList.contains('agy-cb-compact')&&!d.getElementById('agy-composer-overflow-btn')&&w.getComputedStyle(d.querySelector('#agy-prompt-vault-trigger .agy-pv-label')).display==='none'&&w.getComputedStyle(d.querySelector('#agy-account-badge .quota-name')).display==='none','medium-narrow composer automatically compacts labels to keep all 4 pills on one row');
    barSlot.style.width='260px';w.__agyComposerBar.sync();await pause(20);
    const ovBtn=d.getElementById('agy-composer-overflow-btn');
    assert(w.__agyComposerBar.getState().mode==='overflow'&&w.__agyComposerBar.getState().overflowCount>=1&&!!ovBtn&&d.getElementById('agy-prompt-vault-trigger')?.dataset.agyOverflowHidden==='true','ultra-narrow composer folds lower-priority pills into a single overflow button');
    ovBtn.click();await pause(20);
    const ovMenu=d.getElementById('agy-composer-overflow-menu');
    const ovPvRow=ovMenu?.querySelector('button[data-ov-kind="pv"]');
    assert(!!ovMenu&&!!ovPvRow,'clicking composer overflow button opens menu listing folded tools');
    ovPvRow.click();await pause(40);
    assert(!!d.getElementById('agy-prompt-vault')&&!d.getElementById('agy-composer-overflow-menu'),'clicking a folded tool inside overflow menu opens its original modal cleanly');
    w.__agyPromptVault.close();
    barSlot.style.width='760px';w.__agyComposerBar.sync();await pause(20);
    assert(w.__agyComposerBar.getState().mode==='full'&&!d.getElementById('agy-composer-overflow-btn')&&!d.getElementById('agy-prompt-vault-trigger')?.dataset.agyOverflowHidden,'widening composer automatically unfolds all 4 pills back to full single-row display');
    barSlot.replaceWith(modelBtn);w.__agyTokenSpeed.refresh();await w.__agyContextHealth.refresh();await w.__agySuite.save({accounts:false});await pause(50);
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'h',altKey:true,bubbles:true}));await pause(60);
    assert(!!d.getElementById('agy-context-health-modal')&&d.getElementById('agy-context-health-modal').textContent.includes('38%')&&!!d.querySelector('#agy-context-health-modal svg'),'Alt+H opens Context Health & KV Cache monitor showing occupancy percentage and KV cache SVG chart');
    w.__agyContextHealth.close();
    await w.__agySuite.save({contextHealth:false});await pause(40);
    assert(!w.__agyContextHealth&&!d.querySelector('.agy-ch-pill')&&!d.getElementById('agy-context-health-backdrop')&&!d.getElementById('agy-context-health-style'),'disabling contextHealth leaves zero residual pill, modal, style, or global state');
    await w.__agySuite.save({contextHealth:true});await pause(40);

    // (e) Smart Task Notifier & 6-Point Network Doctor (notifier & networkDoctor): modal render + 0-residual cleanup
    w.__agyNotifier.open();await pause(50);
    assert(!!d.getElementById('agy-notifier-modal')&&d.getElementById('agy-notifier-modal').getAttribute('data-ag-localization-skip')==='true','Smart Task Notifier config dialog opens with localization-skip guard');
    w.__agyNotifier.close();
    await w.__agySuite.save({notifier:false});await pause(40);
    assert(!w.__agyNotifier&&!d.getElementById('agy-notifier-backdrop')&&!d.getElementById('agy-notifier-style'),'disabling notifier leaves zero residual DOM, style, or global runtime');
    await w.__agySuite.save({notifier:true});await pause(40);

    w.__agyNetworkDoctor.open();await pause(80);
    assert(!!d.getElementById('agy-network-doctor')&&d.getElementById('agy-network-doctor').textContent.includes('98')&&d.querySelectorAll('#agy-network-doctor .agy-nd-card').length===6,'6-Point Network & Proxy Doctor modal displays health score and all 6 diagnostic dimension cards');
    w.__agyNetworkDoctor.close();
    await w.__agySuite.save({networkDoctor:false});await pause(40);
    assert(!w.__agyNetworkDoctor&&!d.getElementById('agy-network-doctor-backdrop')&&!d.getElementById('agy-network-doctor-style'),'disabling networkDoctor leaves zero residual DOM, style, or global runtime');
    await w.__agySuite.save({networkDoctor:true});await pause(40);

    // (f) Reading Workbench Enhancements (conversation-tools.js): Mermaid scoped-#id lightbox + Alt+C tool block fold without export pollution
    const respSlot=d.querySelector('[data-testid="planner-response-text"]');
    const mermaidWrap=d.createElement('div');mermaidWrap.className='mermaid-container';
    mermaidWrap.innerHTML='<svg id="mermaid-arch-01" width="240" height="80" viewBox="0 0 240 80"><style>#mermaid-arch-01 .node rect { fill: #F6EFE6; stroke: #D97757; }</style><g class="node"><rect x="10" y="10" width="100" height="40"/></g></svg>';
    respSlot.appendChild(mermaidWrap);
    const workedBtn=d.createElement('button');workedBtn.setAttribute('data-testid','worked-for-collapsible');workedBtn.setAttribute('aria-expanded','true');workedBtn.textContent='Thought for 3s';
    workedBtn.onclick=()=>workedBtn.setAttribute('aria-expanded',workedBtn.getAttribute('aria-expanded')==='true'?'false':'true');
    const toolStepDiv=d.createElement('div');toolStepDiv.setAttribute('data-testid','tool-call-step');toolStepDiv.textContent='tool-call-output';
    respSlot.before(workedBtn,toolStepDiv);
    w.__agyConvTools.refresh();await pause(30);
    const mZoomBtn=mermaidWrap.querySelector('.agy-mermaid-toolbar button');
    assert(!!mZoomBtn,'Mermaid v10/v11 diagram mounts interactive zoom/export hover toolbar');
    mZoomBtn.click();await pause(40);
    const lbSvg=d.querySelector('#agy-mermaid-lightbox svg');
    const lbRectFill=lbSvg?w.getComputedStyle(lbSvg.querySelector('.node rect')).fill:'';
    assert(!!lbSvg&&lbSvg.id==='mermaid-arch-01-agy-lb'&&lbRectFill==='rgb(246, 239, 230)','Mermaid lightbox rewrites scoped #id styles cleanly and preserves node fill color instead of black blocks');
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await pause(20);
    assert(!d.getElementById('agy-mermaid-lightbox'),'Escape closes Mermaid lightbox cleanly');
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'c',altKey:true,bubbles:true}));await pause(20);
    assert(w.__agyConvTools.isToolBlocksCollapsed()===true&&workedBtn.getAttribute('aria-expanded')==='false'&&toolStepDiv.getAttribute('data-agy-tool-collapsed')==='true'&&!w.__agyConvTools.exportMarkdown().includes('Thought for 3s')&&!w.__agyConvTools.exportMarkdown().includes('tool-call-output'),'Alt+C collapses long-chat tool blocks cleanly without polluting Markdown export');
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'c',altKey:true,bubbles:true}));await pause(20);
    assert(w.__agyConvTools.isToolBlocksCollapsed()===false&&workedBtn.getAttribute('aria-expanded')==='true'&&toolStepDiv.getAttribute('data-agy-tool-collapsed')!=='true','pressing Alt+C again expands collapsed tool blocks cleanly');
    mermaidWrap.remove();workedBtn.remove();toolStepDiv.remove();

    // ── Phase 3B (#82): Cross-Module Hardening Regression Checks ──
    // (g) Sidebar stability with api + showUsage + reverseProxy + tokenStats all enabled (zero infinite DOM ping-pong)
    await w.__agySuite.save({api:true,showUsage:true,reverseProxy:true});await pause(120);
    let sidebarMutations=0;
    const navBar=d.querySelector('nav.bg-sidebar');
    const sbObs=new w.MutationObserver(ms=>{sidebarMutations+=ms.length;});
    sbObs.observe(navBar,{childList:true,subtree:true});
    await pause(1000);
    sbObs.disconnect();
    assert(sidebarMutations<20&&!!d.querySelector('#agy-suite-sidebar-button')&&!!d.querySelector('[data-agy-custom-api-nav="1"]')&&!!d.querySelector('#agy-ms-usage')&&!!d.querySelector('#agy-rp-sidebar-btn')&&!!d.querySelector('#agy-tstats-sidebar-btn'),'enabling api + showUsage + reverseProxy + tokenStats simultaneously causes zero infinite sidebar DOM ping-pong');
    // Verify newer Antigravity horizontal plugin-row wrapper does not squish/overflow injected sidebar buttons horizontally
    const custLink=d.querySelector('a[href="/customizations"]');
    const colWrap=d.createElement('div');colWrap.style.cssText='display:flex;flex-direction:column;gap:4px;width:240px;';
    const rowWrap=d.createElement('div');rowWrap.className='group/plugin-row';rowWrap.style.cssText='display:flex;flex-direction:row;align-items:center;width:100%;';
    custLink.style.cssText='display:flex;width:100%;height:32px;align-items:center;';
    custLink.before(colWrap);colWrap.appendChild(rowWrap);rowWrap.appendChild(custLink);
    await pause(320);
    const sbSuite=d.getElementById('agy-suite-sidebar-button'),sbApi=d.querySelector('[data-agy-custom-api-nav="1"]'),sbRp=d.getElementById('agy-rp-sidebar-btn'),sbTs=d.getElementById('agy-tstats-sidebar-btn');
    assert(rowWrap.children.length===1&&sbSuite?.parentElement===colWrap&&sbApi?.parentElement===colWrap&&sbRp?.parentElement===colWrap&&sbTs?.parentElement===colWrap,'sidebar injectors climb out of horizontal flex-row plugin wrapper into vertical flex-col container');
    const rCust=custLink.getBoundingClientRect(),rSuite=sbSuite.getBoundingClientRect(),rTs=sbTs.getBoundingClientRect();
    assert(rCust.width>=200&&rSuite.top>=rCust.bottom-1&&rTs.top>rSuite.bottom-1&&rTs.right<=colWrap.getBoundingClientRect().right+2,'sidebar entries stack vertically at full width below Plugins row without horizontal squishing or right-edge clipping');
    colWrap.before(custLink);colWrap.remove();custLink.style.cssText='';
    const modern=d.createElement('div');
    modern.dataset.testid='sidebar-navigation-items';
    modern.appendChild(d.querySelector('[data-testid="new-conversation-button"]'));
    custLink.replaceWith(modern);
    await pause(520);
    const group=modern.querySelector('#agy-suite-sidebar-tools');
    assert(group?.firstElementChild?.id==='agy-suite-sidebar-button'&&group.children[1]?.id==='agy-sidebar-custom-api-btn'&&group.querySelector('#agy-tstats-sidebar-btn'),'2.43 navigation without Customizations recovers suite, relay and stats');
    group.firstElementChild.click();await pause(40);
    assert(!!d.getElementById('agy-suite-center'),'restored sidebar button opens Control Center');
    w.__agySuite.closeCenter();
    modern.replaceChildren(modern.firstElementChild);
    await pause(420);
    assert(d.querySelectorAll('#agy-suite-sidebar-button').length===1&&modern.querySelector('#agy-sidebar-custom-api-btn'),'React sidebar remount restores a single set of entries');
    modern.remove();
    d.dispatchEvent(new w.KeyboardEvent('keydown',{altKey:true,code:'Comma',key:',',bubbles:true,cancelable:true}));
    assert(!!d.getElementById('agy-suite-center'),'Alt+Comma opens Control Center with the sidebar removed');
    w.__agySuite.closeCenter();
    navBar.prepend(modern.firstElementChild,custLink);
    await w.__agySuite.save({api:false,showUsage:false,reverseProxy:false});await pause(60);

    // (h) Unified Z-Index layering & single-layer Escape (closing top overlay must never cascade-close lower modals)
    w.__agySuite.openCenter();await pause(30);
    const ccZ=Number(w.getComputedStyle(d.getElementById('agy-suite-backdrop')).zIndex)||0;
    w.__agyHistorySearch.open();await pause(50);
    const hsZ=Number(w.getComputedStyle(d.getElementById('agy-history-backdrop')).zIndex)||0;
    w.__agyCommandPalette.open();await pause(40);
    const cpZ=Number(w.getComputedStyle(d.getElementById('agy-command-palette-backdrop')).zIndex)||0;
    assert(ccZ===10010&&hsZ===10032&&cpZ===10050&&ccZ<hsZ&&hsZ<cpZ,'unified z-index layering keeps control center (10010) < history search (10032) < command palette (10050)');
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await pause(30);
    assert(!d.getElementById('agy-command-palette-backdrop')&&!!d.getElementById('agy-history-backdrop')&&!!d.getElementById('agy-suite-backdrop'),'pressing Escape with command palette stacked over sub-modal closes only command palette');
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await pause(30);
    assert(!d.getElementById('agy-history-backdrop')&&!!d.getElementById('agy-suite-backdrop'),'second Escape closes only history search while keeping underlying control center open');
    d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await pause(30);
    assert(!d.getElementById('agy-suite-backdrop'),'third Escape closes the bottom control center cleanly');

    // (i) Relay agy-token-stream carrying exchangeId merges speed into existing turnId without 2x double counting in tokenStats
    const dedupId='ex-relay-dedup-1';
    tokenStatEvents.push({turnId:dedupId,ts:Date.now(),source:'relay',calibrated:true,modelId:'relay-fast',modelName:'Relay Fast',inputTokens:1200,outputTokens:48,cacheReadTokens:0,thinkingTokens:0,totalTokens:1248,tokPerSec:null,peakTokPerSec:null});
    recordedTokenTurnIds=[];
    w.dispatchEvent(new w.CustomEvent('agy-token-stream',{detail:{phase:'start',conversationId:'conv-dedup',exchangeId:dedupId,modelName:'Relay Fast'}}));
    await pause(80);
    w.dispatchEvent(new w.CustomEvent('agy-token-stream',{detail:{phase:'delta',conversationId:'conv-dedup',exchangeId:dedupId,modelName:'Relay Fast',kind:'text',delta:'Deduplicated relay turn verification response chunk '}}));
    await pause(280);
    w.dispatchEvent(new w.CustomEvent('agy-token-stream',{detail:{phase:'done',conversationId:'conv-dedup',exchangeId:dedupId,modelName:'Relay Fast',usage:{outputTokens:48},totalText:'Deduplicated relay turn verification response chunk done'}}));
    await pause(120);
    const matchingDedup=tokenStatEvents.filter(e=>e.turnId===dedupId);
    assert(recordedTokenTurnIds.includes(dedupId)&&matchingDedup.length===1&&Number(matchingDedup[0].tokPerSec)>0,'relay agy-token-stream with exchangeId merges speed into the existing turnId without 2x double counting in tokenStats');

    // (j) Issue #17: Offline theme-mode switching stays dark through MutationObserver ticks and auto-syncs once 19823 reconnects
    await w.__agySuite.save({skin:true,themeMode:'light'});await pause(40);
    w.__agySuite.openCenter();await pause(30);
    assert(!d.documentElement.classList.contains('dark')&&d.querySelector('#agy-suite-center select[data-setting="themeMode"]')?.value==='light','skin starts cleanly in light mode before offline disconnect test');
    networkFailSettings=true;
    await w.__agySuite.save({themeMode:'dark'});await pause(40);
    const offlineSelectVal=d.querySelector('#agy-suite-center select[data-setting="themeMode"]')?.value;
    const offlineStatusText=d.querySelector('#agy-suite-center [role=status]')?.textContent||'';
    const mutPulse=d.createElement('span');d.body.appendChild(mutPulse);
    await pause(220);
    mutPulse.remove();
    assert(d.documentElement.classList.contains('dark')&&offlineSelectVal==='dark'&&offlineStatusText.length>0,'switching to dark mode while 19823 is offline applies dark theme locally without dropdown rollback or 120ms MutationObserver reversion');
    w.__AGY_THEME_SWITCHER.setMode('light');await pause(30);
    w.__AGY_THEME_SWITCHER.setMode('dark');
    const mutPulse2=d.createElement('span');d.body.appendChild(mutPulse2);
    await pause(220);
    mutPulse2.remove();
    assert(d.documentElement.classList.contains('dark')&&w.__AGY_THEME_SWITCHER.getMode()==='dark','native settings theme-switcher dark click persists across MutationObserver ticks while 19823 is offline');
    networkFailSettings=false;
    await w.__agySuite.refresh();await pause(50);
    assert(settings.themeMode==='dark'&&d.documentElement.classList.contains('dark')&&d.querySelector('#agy-suite-center [role=status]')?.getAttribute('data-error')!=='true','reconnecting 19823 automatically flushes queued offline appearance changes and clears network error state');
    w.__agySuite.closeCenter();

    return results;
  }finally{w.__agySuiteCleanup?.();w.__agyAccountSwitcherCleanup?.();w.__AGY_MODEL_SWITCHER_CLEANUP?.();w.__agyThemeSwitcherCleanup?.();w.__agyTokenSpeedCleanup?.();w.__agyTokenStatsCleanup?.();w.__agyGeminiPetCleanup?.();w.__agyHistorySearchCleanup?.();w.__agyContextHealthCleanup?.();w.__agyNotifierCleanup?.();w.__agyNetworkDoctorCleanup?.();w.__agyCnRestore?.();frame.remove();}
 })()`,45000);
 for(const result of results)console.log('PASS '+result);console.log(results.length+' suite browser checks passed.');
}finally{cdp.close();}
