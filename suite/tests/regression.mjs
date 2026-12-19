import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import http from 'node:http';import zlib from 'node:zlib';
import {execFileSync,spawn} from 'node:child_process';import {createRequire} from 'node:module';import {fileURLToPath,pathToFileURL} from 'node:url';import os from 'node:os';
const require=createRequire(import.meta.url),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const scratch=path.join(root,'artifacts');fs.mkdirSync(scratch,{recursive:true});const fixture=fs.mkdtempSync(path.join(scratch,'suite-regression-'));
process.env.AGY_SUITE_SETTINGS_FILE=path.join(fixture,'suite.json');process.env.AGY_SUITE_PROMPTS_FILE=path.join(fixture,'prompts.json');process.env.AGY_SUITE_PINBOARD_FILE=path.join(fixture,'pinboard.json');process.env.AGY_REVERSE_PROXY_CONFIG_FILE=path.join(fixture,'reverse-proxy.json');process.env.AGY_TOKEN_STATS_FILE=path.join(fixture,'token-stats.json');process.env.AGY_NOTIFIER_CONFIG_FILE=path.join(fixture,'notifier.json');process.env.AGY_BRAIN_DIR=path.join(fixture,'brain');process.env.AGY_SUITE_TEST='1';process.env.AGY_MODEL_DATA_DIR=path.join(fixture,'models');
const settings=require('../settings.cjs'),store=await import('../../antigravity-model-switcher/core/model-store.mjs');
const reverseProxy=await import('../reverse-proxy.mjs');
const accountManager=await import('../../antigravity-account-switcher/core/account-manager.mjs');
const {createUsageAccumulator,normalizeUsage}=await import('../../antigravity-model-switcher/core/usage.mjs');
const {handleSuiteApi}=await import('../api.mjs');const {handleModelApiRequest}=await import('../../antigravity-model-switcher/core/api-handler.mjs');
let checks=0;const check=(condition,message)=>{assert(condition,message);checks++;console.log('PASS '+message);};
const api=http.createServer(async(req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;if(await handleSuiteApi(req,res,pathname))return;if(await handleModelApiRequest(req,res,pathname))return;res.writeHead(404);res.end();});
await new Promise(resolve=>api.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+api.address().port;
const call=async(route,body,origin)=>{const res=await fetch(base+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(origin?{Origin:origin}:{})},body:body?JSON.stringify(body):undefined});return {status:res.status,data:await res.json().catch(()=>null)};};
try{
  check((await call('/api/suite/settings')).data.settings.guardian===false,'update guardian is opt-in');
  check((await call('/api/suite/settings')).data.settings.reverseProxy===false,'API reverse proxy is opt-in and disabled by default');
  check((await call('/api/suite/reverse-proxy',null,'https://evil.example')).status===403,'unrelated websites cannot inspect or mutate reverse proxy config');
  const proxyInit=(await call('/api/suite/reverse-proxy')).data;
  check(proxyInit.ok&&proxyInit.proxy.enabled===false&&proxyInit.proxy.running===false&&proxyInit.proxy.riskNotice.zh.includes('反代存在风险')&&proxyInit.proxy.riskNotice.zh.includes('封号'),'reverse proxy status defaults off and exposes explicit risk notice');
  check((await call('/api/suite/reverse-proxy',{port:19823})).status===400,'reverse proxy rejects port collision with 19823 daemon');
  const prevProxyKey=proxyInit.proxy.apiKey;
  const rotatedProxy=(await call('/api/suite/reverse-proxy',{action:'rotateKey'})).data;
  check(rotatedProxy.ok&&rotatedProxy.proxy.apiKey!==prevProxyKey&&rotatedProxy.proxy.apiKey.startsWith('sk-agy-local-'),'reverse proxy key rotation generates a fresh local key');
  check(reverseProxy.normalizeTargetModel('anthropic/claude-opus-4.6[1m]')==='claude-opus-4-6-thinking'&&reverseProxy.normalizeTargetModel('models/gemini-2.5-pro')==='gemini-2.5-pro','reverse proxy canonicalizes Claude and Gemini client model IDs');
  // Isolated loopback gateway E2E test with mocked upstream transport (zero live network calls)
  {
    const {Readable}=await import('node:stream');
    const origAccountsPath=path.join(root,'antigravity-account-switcher','data','accounts.json');
    const hadOrigAccounts=fs.existsSync(origAccountsPath);
    const origAccountsBackup=hadOrigAccounts?fs.readFileSync(origAccountsPath,'utf8'):null;
    try{
      fs.mkdirSync(path.dirname(origAccountsPath),{recursive:true});
      fs.writeFileSync(origAccountsPath,JSON.stringify({accounts:[
        {id:'acc-a',email:'alpha@example.test',name:'Alpha',label:'主号',access_token:'tok-a',refresh_token:'1//ref-a',expiry:new Date(Date.now()+3600_000).toISOString(),cloudCodeProject:'proj-a'},
        {id:'acc-b',email:'beta@example.test',name:'Beta',label:'备用',access_token:'tok-b',refresh_token:'1//ref-b',expiry:new Date(Date.now()+3600_000).toISOString(),cloudCodeProject:'proj-b'},
        {id:'acc-c',email:'excluded@example.test',name:'Excluded',label:'未入池',access_token:'tok-c',refresh_token:'1//ref-c',expiry:new Date(Date.now()+3600_000).toISOString(),cloudCodeProject:'proj-c'}
      ],updatedAt:new Date().toISOString()}));
      reverseProxy.resetProxyRuntimeStateForTests();
      const proxyCalls=[];
      reverseProxy.setUpstreamTransportForTests(async({account,stream,model})=>{
        proxyCalls.push({email:account.email,stream,model});
        if(account.email==='alpha@example.test'){
          return {status:429,headers:{'retry-after':'60'},text:'RESOURCE_EXHAUSTED'};
        }
        if(stream){
          const sse=[
            'data: '+JSON.stringify({response:{candidates:[{content:{parts:[{text:'thinking step',thought:true}]}}]}}),
            'data: '+JSON.stringify({response:{candidates:[{content:{parts:[{text:'Hello proxy'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:12,candidatesTokenCount:5,totalTokenCount:17}}})
          ].join('\n\n')+'\n\n';
          return {status:200,headers:{},stream:Readable.from([sse])};
        }
        return {status:200,headers:{},json:{response:{candidates:[{content:{parts:[{text:'plan',thought:true},{text:'Proxy OK'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:10,candidatesTokenCount:4,totalTokenCount:14}}}};
      });
      reverseProxy.saveReverseProxyConfig({poolEmails:[],strategy:'round-robin'});
      const started=await reverseProxy.startReverseProxyServer(0);
      const pBase=`http://127.0.0.1:${started.activePort}`,pKey=started.apiKey;
      check((await fetch(pBase+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'gemini-2.5-pro',messages:[{role:'user',content:'hi'}]})})).status===401,'reverse proxy rejects requests missing valid local API key');
      check((await fetch(pBase+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+pKey},body:JSON.stringify({model:'gemini-2.5-pro',messages:[{role:'user',content:'hi'}]})})).status===503,'reverse proxy returns 503 when user has not selected any accounts into the pool');
      reverseProxy.saveReverseProxyConfig({poolEmails:['alpha@example.test','beta@example.test'],strategy:'round-robin'});
      const oaiRes=await fetch(pBase+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+pKey},body:JSON.stringify({model:'gemini-2.5-pro',messages:[{role:'user',content:'hi'}]})});
      const oaiJson=await oaiRes.json();
      check(oaiRes.status===200&&oaiRes.headers.get('x-agy-proxy-account')==='beta@example.test'&&oaiJson.choices[0].message.content==='Proxy OK'&&oaiJson.choices[0].message.reasoning_content==='plan'&&!proxyCalls.some(c=>c.email==='excluded@example.test'),'reverse proxy rotates around 429 cooldown to next selected pool account while excluding unselected accounts');
      const oaiStreamText=await (await fetch(pBase+'/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+pKey},body:JSON.stringify({model:'gemini-2.5-pro',stream:true,messages:[{role:'user',content:'hi'}]})})).text();
      check(oaiStreamText.includes('reasoning_content')&&oaiStreamText.includes('Hello proxy')&&oaiStreamText.includes('[DONE]'),'reverse proxy translates streaming OpenAI SSE with reasoning_content');
      const antRes=await (await fetch(pBase+'/v1/messages',{method:'POST',headers:{'Content-Type':'application/json','x-api-key':pKey},body:JSON.stringify({model:'claude-sonnet-4.6',max_tokens:128,messages:[{role:'user',content:'hi'}]})})).json();
      check(antRes.type==='message'&&antRes.content.some(b=>b.type==='thinking')&&antRes.content.some(b=>b.type==='text'&&b.text==='Proxy OK'),'reverse proxy translates Anthropic /v1/messages responses cleanly');
      const antStreamText=await (await fetch(pBase+'/v1/messages',{method:'POST',headers:{'Content-Type':'application/json','x-api-key':pKey},body:JSON.stringify({model:'claude-sonnet-4.6',stream:true,max_tokens:128,messages:[{role:'user',content:'hi'}]})})).text();
      check(antStreamText.includes('event: message_start')&&antStreamText.includes('thinking_delta')&&antStreamText.includes('text_delta')&&antStreamText.includes('event: message_stop'),'reverse proxy translates Anthropic SSE streaming events');
      const gemRes=await (await fetch(pBase+'/v1beta/models/gemini-2.5-pro:generateContent?key='+encodeURIComponent(pKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts:[{text:'hi'}]}]})})).json();
      check(gemRes.candidates?.[0]?.content?.parts?.some(p=>p.text==='Proxy OK'),'reverse proxy serves native Gemini v1beta endpoints');
      await reverseProxy.stopReverseProxyServer();
    }finally{
      reverseProxy.setUpstreamTransportForTests(null);
      await reverseProxy.stopReverseProxyServer();
      if(hadOrigAccounts)fs.writeFileSync(origAccountsPath,origAccountsBackup,'utf8');
      else fs.rmSync(origAccountsPath,{force:true});
    }
  }
  const themeCss=fs.readFileSync(path.join(root,'antigravity-claude-skin','src','claude-core.css'),'utf8');
  check(/\.surface-composer\.rounded-2xl\.bg-card-border\s*\{[^}]*overflow:\s*visible/.test(themeCss),'composer allows native / and @ menus to overflow');
  check(/--shell-canvas:\s*#F0EEE6\s*!important/.test(themeCss)&&/--shell-canvas:\s*#161514\s*!important/.test(themeCss)&&/--glass:\s*#2B2A27\s*!important/.test(themeCss),'inset shell sidebar and glass surfaces define light parchment and dark charcoal tokens');
  const readmeZh=fs.readFileSync(path.join(root,'README.md'),'utf8');
  const readmeEn=fs.readFileSync(path.join(root,'docs','readme','README_en.md'),'utf8');
  check(/\[English\]\(docs\/readme\/README_en\.md\)/.test(readmeZh)&&/\[简体中文\]\(\.\.\/\.\.\/README\.md\)/.test(readmeEn),'README language bar links to translated page');
  const readmeZhAssets=[...readmeZh.matchAll(/src="\.\/assets\/([^"]+)"/g)].map(m=>m[1]);
  const readmeEnAssets=[...readmeEn.matchAll(/src="\.\.\/\.\.\/assets\/([^"]+)"/g)].map(m=>m[1]);
  check(!readmeZh.includes('../../assets/')&&!readmeZh.includes('.replace(/')&&readmeZhAssets.length>=10&&readmeZhAssets.every(f=>fs.existsSync(path.join(root,'assets',f))),'root README resolves all relative asset links without broken parent paths');
  check(readmeEnAssets.length>=10&&readmeEnAssets.every(f=>fs.existsSync(path.join(root,'assets',f)))&&readmeZh.includes('Alt+B')&&readmeZh.includes('Alt+Z')&&/v2\.3[3-9]/.test(readmeZh)&&readmeEn.includes('Alt+B')&&/v2\.3[3-9]/.test(readmeEn),'English README assets resolve cleanly and both READMEs cover latest shortcuts and v2.33+ support');
  await call('/api/suite/settings',{skin:false,i18n:true,accounts:false,api:false});
  check(settings.readSettings().i18n&&!settings.readSettings().skin,'Chinese-only settings persist independently');
  check((await call('/api/models')).status===403,'disabled API is rejected in standalone and sidecar routes');
  check((await call('/api/suite/settings',{i18n:false},'https://evil.example')).status===403,'unrelated websites cannot change module settings');
  check((await call('/api/suite/settings',{guardian:'false'})).status===400,'invalid toggle values do not overwrite preferences');
  check((await call('/api/suite/settings',{unknown:true})).status===400,'unknown settings are rejected');
  await call('/api/suite/settings',{api:true,replyFont:'sans',replySize:'large',readingWidth:'wide',outline:false,tokenSpeed:false});
  check(settings.readSettings().replySize==='large'&&settings.readSettings().readingWidth==='wide'&&settings.readSettings().outline===false&&settings.readSettings().tokenSpeed===false,'appearance, reading width, outline and tokenSpeed settings persist');
  await call('/api/suite/settings',{tokenSpeed:true});
  const builtBundle=fs.readFileSync(path.join(root,'antigravity-claude-skin','i18n','claude-cn-i18n.js'),'utf8');
  check(builtBundle.includes('window.__agySuiteModules.tokenSpeed')&&builtBundle.includes('agy-token-stream')&&builtBundle.includes('.agy-ts-pill'),'built renderer bundle mounts tokenSpeed module and relay speed events');
  check((await call('/api/suite/settings',{tokenSpeed:'yes'})).status===400,'invalid tokenSpeed toggle is rejected');
  check((await call('/api/suite/settings',{readingWidth:'invalid'})).status===400,'invalid reading width is rejected');
  check((await call('/api/suite/prompts',null,'https://evil.example')).status===403,'unrelated websites cannot read or mutate prompt vault');
  const initialPrompts=(await call('/api/suite/prompts')).data.prompts;
  check(initialPrompts.length===6&&initialPrompts.some(p=>p.id==='builtin-root-cause'),'prompt vault seeds curated parameterized templates');
  const savedPrompts=(await call('/api/suite/prompts',{action:'upsert',prompt:{title:'Custom Benchmark',category:'优化',pinned:true,content:'Check {{target}} under {{budget:10ms}}'}})).data.prompts;
  check(savedPrompts.some(p=>p.title==='Custom Benchmark'),'custom parameterized prompt persists to disk');
  const afterDelete=(await call('/api/suite/prompts',{action:'delete',id:'builtin-root-cause'})).data.prompts;
  check(!afterDelete.some(p=>p.id==='builtin-root-cause')&&!(await call('/api/suite/prompts')).data.prompts.some(p=>p.id==='builtin-root-cause'),'deleted built-in prompt stays deleted across reads');
  check((await call('/api/suite/pinboard',null,'https://evil.example')).status===403,'unrelated websites cannot access cross-session pinboard');
  const pinnedList=(await call('/api/suite/pinboard',{action:'upsert',pin:{id:'pin-arch',title:'Invariant',content:'Keep app.asar untouched',source:'Audit'}})).data.pins;
  check(pinnedList.length===1&&pinnedList[0].enabled===true,'pinboard persists cross-session context items to disk');
  const toggledPins=(await call('/api/suite/pinboard',{action:'toggle',id:'pin-arch',enabled:false})).data.pins;
  check(toggledPins[0].enabled===false&&(await call('/api/suite/pinboard',{action:'delete',id:'pin-arch'})).data.pins.length===0,'pinboard supports toggling and deleting items');
  const buildZip=(files)=>{
    const localParts=[],cdParts=[];let offset=0;
    for(const [name,raw] of Object.entries(files)){
      const nameBuf=Buffer.from(name,'utf8'),srcBuf=Buffer.isBuffer(raw)?raw:Buffer.from(String(raw),'utf8');
      const comp=zlib.deflateRawSync(srcBuf);
      const lh=Buffer.alloc(30);lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(0x0800,6);lh.writeUInt16LE(8,8);
      lh.writeUInt32LE(comp.length,18);lh.writeUInt32LE(srcBuf.length,22);lh.writeUInt16LE(nameBuf.length,26);
      localParts.push(lh,nameBuf,comp);
      const cd=Buffer.alloc(46);cd.writeUInt32LE(0x02014b50,0);cd.writeUInt16LE(20,4);cd.writeUInt16LE(20,6);cd.writeUInt16LE(0x0800,8);cd.writeUInt16LE(8,10);
      cd.writeUInt32LE(comp.length,20);cd.writeUInt32LE(srcBuf.length,24);cd.writeUInt16LE(nameBuf.length,28);cd.writeUInt32LE(offset,42);
      cdParts.push(cd,nameBuf);offset+=30+nameBuf.length+comp.length;
    }
    const cdBuf=Buffer.concat(cdParts),eocd=Buffer.alloc(22);const count=Object.keys(files).length;
    eocd.writeUInt32LE(0x06054b50,0);eocd.writeUInt16LE(count,8);eocd.writeUInt16LE(count,10);eocd.writeUInt32LE(cdBuf.length,12);eocd.writeUInt32LE(offset,16);
    return Buffer.concat([...localParts,cdBuf,eocd]);
  };
  check((await call('/api/suite/file-preview?uri='+encodeURIComponent(path.join(fixture,'x.txt')),null,'https://evil.example')).status===403,'unrelated websites cannot read local file previews');
  const secretEnv=path.join(fixture,'.env.production');fs.writeFileSync(secretEnv,'API_SECRET=123');
  check((await call('/api/suite/file-preview?uri='+encodeURIComponent(secretEnv))).status===400,'sensitive credential and .env files are blocked from preview');
  const utf16File=path.join(fixture,'中文日志-utf16.log');fs.writeFileSync(utf16File,'\uFEFF第一行：服务启动正常\nLine 2: UTF-16LE decoded','utf16le');
  const utf16Res=(await call('/api/suite/file-preview?uri='+encodeURIComponent(pathToFileURL(utf16File).href+'#L2'))).data;
  check(utf16Res.ok&&utf16Res.kind==='text'&&utf16Res.encoding==='UTF-16LE'&&utf16Res.content.includes('第一行：服务启动正常')&&utf16Res.lineRange?.start===2,'UTF-16LE files with NUL bytes decode cleanly instead of failing as binary');
  const docxFile=path.join(fixture,'spec.docx');
  fs.writeFileSync(docxFile,buildZip({'word/document.xml':'<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>架构总览</w:t></w:r></w:p><w:p><w:r><w:t>零侵入设计说明</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>模块</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>状态</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'}));
  const docxRes=(await call('/api/suite/file-preview?uri='+encodeURIComponent(docxFile))).data;
  check(docxRes.ok&&docxRes.kind==='docx'&&docxRes.blocks[0].type==='heading'&&docxRes.blocks[0].text==='架构总览'&&docxRes.blocks[2].type==='table'&&docxRes.blocks[2].rows[0][0]==='模块','DOCX parser extracts Word headings, paragraphs and tables without external dependencies');
  const xlsxFile=path.join(fixture,'metrics.xlsx');
  fs.writeFileSync(xlsxFile,buildZip({'xl/workbook.xml':'<workbook><sheets><sheet name="Latency" sheetId="1" r:id="rId1"/></sheets></workbook>','xl/sharedStrings.xml':'<sst><si><t>Node</t></si><si><t>Tokyo</t></si></sst>','xl/worksheets/sheet1.xml':'<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>P95</t></is></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><v>128</v></c></row></sheetData></worksheet>'}));
  const xlsxRes=(await call('/api/suite/file-preview?uri='+encodeURIComponent(xlsxFile))).data;
  check(xlsxRes.ok&&xlsxRes.kind==='xlsx'&&xlsxRes.sheets[0].name==='Latency'&&xlsxRes.sheets[0].rows[1][0]==='Tokyo'&&xlsxRes.sheets[0].rows[1][1]===''&&xlsxRes.sheets[0].rows[1][2]==='128','XLSX parser resolves shared strings and preserves sparse column alignment');
  const zipFile=path.join(fixture,'bundle.zip');fs.writeFileSync(zipFile,buildZip({'src/hello.txt':'Hello from archive'}));
  const zipList=(await call('/api/suite/file-preview?uri='+encodeURIComponent(zipFile))).data;
  const zipEntry=(await call('/api/suite/file-preview?uri='+encodeURIComponent(zipFile)+'&zipEntry='+encodeURIComponent('src/hello.txt'))).data;
  check(zipList.kind==='archive'&&zipList.entries[0].name==='src/hello.txt'&&zipEntry.kind==='zip-entry'&&zipEntry.content==='Hello from archive','ZIP inspector lists entries and previews inner text files on demand');
  const pdfFile=path.join(fixture,'sample.pdf');fs.writeFileSync(pdfFile,'%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF');
  const pdfInspect=(await call('/api/suite/file-preview?uri='+encodeURIComponent(pdfFile))).data;
  const pdfStream=await fetch(base+'/api/suite/file-preview?uri='+encodeURIComponent(pdfFile)+'&raw=1',{headers:{Range:'bytes=0-7'}});
  check(pdfInspect.kind==='pdf'&&pdfInspect.pageCount===1&&pdfStream.status===206&&pdfStream.headers.get('content-type')==='application/pdf'&&(await pdfStream.text())==='%PDF-1.4','PDF preview endpoint reports page count and serves HTTP 206 byte-range streams');
  const nbFile=path.join(fixture,'demo.ipynb');fs.writeFileSync(nbFile,JSON.stringify({metadata:{kernelspec:{language:'python'}},cells:[{cell_type:'markdown',source:['# Analysis']},{cell_type:'code',execution_count:1,source:['print(42)'],outputs:[{output_type:'stream',text:['42\n']}]}]}));
  const nbRes=(await call('/api/suite/file-preview?uri='+encodeURIComponent(nbFile))).data;
  check(nbRes.kind==='ipynb'&&nbRes.cells.length===2&&nbRes.cells[1].outputs[0].text.trim()==='42','Jupyter notebook parser extracts markdown, code cells and execution outputs');
  await call('/api/suite/settings',{showQuota:false});
  check(!settings.readSettings().showQuota&&settings.readSettings().quotaReminder,'quota display can be disabled independently of low quota reminders');
  check((await call('/api/suite/settings',{showQuota:'false'})).status===400,'quota display requires a boolean value');
  const input={baseUrl:'https://relay.example/v1',apiKey:'fixture-key',protocol:'auto',modelIds:['claude-test','gpt-test','gpt-test','deepseek-test']};
  const imported=(await call('/api/models/import',input)).data;
  check(imported.ok&&imported.models.length===3,'batch import deduplicates model IDs');
  const providerId=imported.models[0].providerId;
  check(imported.models.every(m=>m.providerId===providerId),'imported models share one provider');
  const disk=JSON.parse(fs.readFileSync(store.MODELS_FILE,'utf8'));
  check(disk.providers.length===1&&disk.models.every(m=>m.apiKey===undefined&&m.baseUrl===undefined),'credentials are stored once per provider');
  check(!JSON.stringify(imported).includes('fixture-key'),'batch responses contain no raw API keys');
  await call('/api/models/provider',{id:providerId,apiKey:'new-fixture-key',baseUrl:'https://new.example/v1',protocol:'openai'});
  check(store.loadModelStore().models.every(m=>m.apiKey==='new-fixture-key'&&m.baseUrl==='https://new.example/v1'),'one provider edit updates all linked models');
  check((await call('/api/models/import',{providerId,modelIds:['claude-test','extra-model']})).data.models.length===2&&store.loadModelStore().models.length===4,'reimport is idempotent and can reuse a saved key');
  const before=fs.readFileSync(store.MODELS_FILE,'utf8');
  check((await call('/api/models/import',{...input,modelIds:['valid','']})).status===400&&fs.readFileSync(store.MODELS_FILE,'utf8')===before,'invalid batch leaves all saved models unchanged');
  check(store.getSanitizedState().providerPresets.length===7&&store.getSanitizedState().providerPresets.some(p=>p.id==='openai-responses'),'all seven provider presets including OpenAI Responses API are available');
  const a=createUsageAccumulator();a.add({prompt_tokens:10,completion_tokens:5});a.add({input_tokens:8,output_tokens:4,cache_read_input_tokens:2});
  check(a.value().inputTokens===20&&a.value().outputTokens===9&&a.value().complete,'usage aggregates all tool/model rounds and cache inputs');
  a.add(null);check(!a.value().complete&&a.value().reportedRounds===2,'missing usage is marked partial instead of inventing token counts');
  check(normalizeUsage({input_tokens:0,output_tokens:0}).inputTokens===0,'reported zero tokens remain valid');
  fs.writeFileSync(store.MODELS_FILE,JSON.stringify({version:1,models:[{id:'legacy-1',modelId:'a',baseUrl:'https://legacy.example/v1',protocol:'openai',apiKey:'legacy-key'},{id:'legacy-2',modelId:'b',baseUrl:'https://legacy.example/v1',protocol:'openai',apiKey:'legacy-key'},{id:'legacy-3',modelId:'c',baseUrl:'https://legacy.example/v1',protocol:'openai',apiKey:'different-key'}]}));
  const migrated=store.loadModelStore();check(migrated.providers.length===2&&migrated.models[0].providerId===migrated.models[1].providerId,'legacy migration groups matching credentials and separates different keys');
  check(store.loadModelStore().models[0].providerId===migrated.models[0].providerId,'migration persists stable provider UUIDs');
  // Modular suite routes: catalog, token-stats, history, context-health, notify, network-doctor
  {
    const modsRes=await call('/api/suite/modules');
    check(modsRes.status===200&&modsRes.data.ok&&Array.isArray(modsRes.data.catalog.modules)&&modsRes.data.catalog.modules.length>=19&&Boolean(modsRes.data.presets.minimal)&&Boolean(modsRes.data.presets.recommended)&&Boolean(modsRes.data.presets.full),'GET /api/suite/modules exposes full modular catalog and presets');
    check((await call('/api/suite/token-stats',null,'https://evil.example')).status===403,'unrelated websites cannot access /api/suite/token-stats');
    const proxyAutoStats=await call('/api/suite/token-stats?range=all&source=proxy');
    check(proxyAutoStats.status===200&&proxyAutoStats.data.ok&&proxyAutoStats.data.stats.totals.turns>=4&&proxyAutoStats.data.stats.totals.outputTokens>0,'reverse proxy automatically reports OpenAI/Anthropic/Gemini token usage into token-stats');
    const tsRec=await call('/api/suite/token-stats',{action:'record',turn:{turnId:'reg-turn-1',source:'official',modelName:'Gemini 3 Flash',inputTokens:120,outputTokens:45,calibrated:false}});
    check(tsRec.status===200&&tsRec.data.ok&&tsRec.data.stats.totals.outputTokens>=45,'/api/suite/token-stats records turns and aggregates summary');
    const tsCsv=await fetch(base+'/api/suite/token-stats?export=csv&range=all&source=all');
    check(tsCsv.status===200&&(tsCsv.headers.get('content-type')||'').includes('text/csv')&&(await tsCsv.text()).includes('Gemini 3 Flash'),'/api/suite/token-stats?export=csv serves UTF-8 CSV report');
    const tsJson=await call('/api/suite/token-stats?export=json&range=all&source=all');
    check(tsJson.status===200&&tsJson.data.ok&&Array.isArray(tsJson.data.export?.events),'/api/suite/token-stats?export=json returns structured export');
    const tsReset=await call('/api/suite/token-stats',{action:'reset',source:'all'});
    check(tsReset.status===200&&tsReset.data.ok&&tsReset.data.stats.totals.turns===0,'/api/suite/token-stats reset clears records cleanly');
    check((await call('/api/suite/history?action=search&q=hello',null,'https://evil.example')).status===403,'unrelated websites cannot access /api/suite/history');
    fs.mkdirSync(path.join(fixture,'brain','conv-reg-1','.system_generated','logs'),{recursive:true});
    fs.writeFileSync(path.join(fixture,'brain','conv-reg-1','.system_generated','logs','transcript.jsonl'),JSON.stringify({type:'USER_INPUT',step_index:0,content:'modular suite search keyword'})+'\n');
    const histSearch=await call('/api/suite/history?action=search&q=modular&refresh=1');
    check(histSearch.status===200&&histSearch.data.ok&&histSearch.data.results.some(r=>r.convId==='conv-reg-1'),'/api/suite/history searches local brain transcripts');
    const histStore=await call('/api/suite/history?action=storage&refresh=1');
    check(histStore.status===200&&histStore.data.ok&&Array.isArray(histStore.data.items),'/api/suite/history?action=storage scans brain storage');
    check((await call('/api/suite/context-health',null,'https://evil.example')).status===403,'unrelated websites cannot access /api/suite/context-health');
    const chRes=await call('/api/suite/context-health?convId=conv-reg-1');
    check(chRes.status===200&&chRes.data.ok&&Boolean(chRes.data.report?.context)&&Boolean(chRes.data.report?.cache)&&Boolean(chRes.data.report?.bloat),'/api/suite/context-health returns structured diagnosis');
    check((await call('/api/suite/notify',null,'https://evil.example')).status===403,'unrelated websites cannot access /api/suite/notify');
    const ntGet=await call('/api/suite/notify');
    check(ntGet.status===200&&ntGet.data.ok&&typeof ntGet.data.config?.enabled==='boolean','/api/suite/notify returns sanitized notifier config');
    const ntSave=await call('/api/suite/notify',{action:'save',config:{minDurationSec:25}});
    check(ntSave.status===200&&ntSave.data.ok&&ntSave.data.config.minDurationSec===25,'/api/suite/notify persists config updates');
    check((await call('/api/suite/network-doctor',null,'https://evil.example')).status===403,'unrelated websites cannot access /api/suite/network-doctor');
    await call('/api/suite/settings',{networkDoctor:false});
    check((await call('/api/suite/network-doctor')).status===403,'disabled networkDoctor module rejects /api/suite/network-doctor with 403');
    await call('/api/suite/settings',{installedModules:['i18n'],networkDoctor:false,reverseProxy:false,api:false,accounts:false});
    check((await call('/api/suite/network-doctor')).status===501&&(await call('/api/suite/reverse-proxy')).status===501&&(await call('/api/suite/token-stats')).status===501,'uninstalled modules return 501 before enabled-switch 403 check');
    const {handleAccountApiRequest}=await import('../../antigravity-account-switcher/core/api-handler.mjs');
    const invokeAcct=async(p)=>{let code=0;const fakeRes={writeHead(s){code=s;},end(){}};await handleAccountApiRequest({method:'GET',url:p,headers:{host:'127.0.0.1'}},fakeRes,p);return code;};
    check((await invokeAcct('/api/models'))===501&&(await invokeAcct('/api/accounts'))===501,'account/model daemon routes return 501 when uninstalled before 403 switch check');
    await call('/api/suite/settings',{installedModules:['i18n','api','accounts'],api:false,accounts:false});
    check((await invokeAcct('/api/models'))===403&&(await invokeAcct('/api/accounts'))===403,'installed but disabled account/model daemon routes return 403');
    await call('/api/suite/settings',{installedModules:null,networkDoctor:true,api:true,accounts:true});
  }
  const download=path.join(fixture,'下载目录'),runtime=path.join(fixture,'fixed-runtime'),app=path.join(fixture,'app'),configDir=path.join(fixture,'config');
  fs.mkdirSync(download,{recursive:true});require('../install.cjs').copyRuntime(root,download);
  for(const name of ['install-all.ps1','uninstall-all.ps1','live-reload.ps1'])fs.copyFileSync(path.join(root,name),path.join(download,name));
  fs.mkdirSync(path.join(app,'resources'),{recursive:true});fs.mkdirSync(configDir,{recursive:true});
  fs.writeFileSync(path.join(configDir,'config.json'),JSON.stringify({unrelated:{keep:true},plugins:{'third-party':{enabled:true}}}));
  const pkg=Buffer.from(JSON.stringify({name:'antigravity',version:'fixture-1',main:'dist/main.js'})),header=Buffer.from(JSON.stringify({files:{'package.json':{offset:'0',size:pkg.length}}})),prefix=Buffer.alloc(16);prefix.writeUInt32LE(header.length+8,4);prefix.writeUInt32LE(header.length,12);
  const archive=Buffer.concat([prefix,header,pkg]);fs.writeFileSync(path.join(app,'resources','app.asar'),archive);
  const env={...process.env};delete env.AGY_SUITE_SETTINGS_FILE;delete env.AGY_TOKEN_STATS_FILE;delete env.AGY_NOTIFIER_CONFIG_FILE;delete env.AGY_BRAIN_DIR;
  const installArgs=[path.join(download,'suite','install.cjs'),'--runtime',runtime,'--config',configDir,'--app',app,'--modules','i18n','--guardian','false','--test','true'];
  execFileSync(process.execPath,installArgs,{env,windowsHide:true,stdio:'inherit'});
  const installed=JSON.parse(fs.readFileSync(path.join(runtime,'data','suite-settings.json'),'utf8'));
  check(installed.i18n&&!installed.skin&&!installed.accounts&&!installed.api&&!installed.reverseProxy&&!installed.guardian&&!installed.geminiPet&&!installed.tokenStats,'install can select localization alone without background tasks, reverse proxy or unselected modules');
  check(!fs.existsSync(path.join(runtime,'antigravity-reverse-proxy'))&&!fs.existsSync(path.join(runtime,'antigravity-gemini-pet'))&&!fs.existsSync(path.join(configDir,'plugins','account-switcher'))&&!fs.existsSync(path.join(configDir,'plugins','api-model-switcher')),'zero-bundling install omits unselected reverse-proxy, pet and sidecar plugins');
  if(process.platform==='darwin'){
    check(!fs.existsSync(path.join(app,'resources','app','index.js')),'macOS install leaves app bundle untouched to preserve code signature');
  }else{
    const hook=fs.readFileSync(path.join(app,'resources','app','index.js'),'utf8');
    check(hook.includes(JSON.stringify(path.join(runtime,'antigravity-claude-skin','tools','native-bootstrap.cjs')))&&!hook.includes(download),'bootstrap references only the fixed installed runtime');
  }
  check(fs.readFileSync(path.join(app,'resources','app.asar')).equals(archive),'installation leaves the official ASAR byte-identical');
  check(JSON.parse(fs.readFileSync(path.join(configDir,'config.json'),'utf8')).unrelated.keep,'installer preserves unrelated app/plugin configuration');
  // Now verify explicit modular install selecting api + reverseProxy + geminiPet (reverseProxy auto-adds accounts dependency)
  const fullSelectArgs=[path.join(download,'suite','install.cjs'),'--runtime',runtime,'--config',configDir,'--app',app,'--modules','i18n,api,reverseProxy,geminiPet','--guardian','false','--test','true'];
  execFileSync(process.execPath,fullSelectArgs,{env,windowsHide:true,stdio:'inherit'});
  const installedWithRisk=JSON.parse(fs.readFileSync(path.join(runtime,'data','suite-settings.json'),'utf8'));
  check(installedWithRisk.reverseProxy===false&&Array.isArray(installedWithRisk.installedModules)&&installedWithRisk.installedModules.includes('reverseProxy')&&installedWithRisk.api===true&&installedWithRisk.geminiPet===true,'selecting reverseProxy installs module files cleanly while keeping runtime switch off by default (keepRiskOff)');
  check(fs.existsSync(path.join(runtime,'antigravity-reverse-proxy','core','proxy-server.mjs'))&&fs.existsSync(path.join(runtime,'antigravity-reverse-proxy','core','proxy-panel.js'))&&fs.existsSync(path.join(runtime,'antigravity-gemini-pet','core','pet-widget.js')),'selected reverse-proxy and gemini-pet module files copy cleanly into installed runtime');
  const panel=fs.readFileSync(path.join(configDir,'plugins','api-model-switcher','sidecars','panel','main.mjs'),'utf8');
  check(!panel.includes('../../../core/api-handler.mjs')&&!panel.includes(download)&&fs.existsSync(path.join(configDir,'plugins','account-switcher','sidecars','panel','main.mjs')),'installed panels import fixed runtime APIs and auto-resolve reverseProxy -> accounts dependency');
  const userData=path.join(runtime,'antigravity-model-switcher','data','keep.json');fs.mkdirSync(path.dirname(userData),{recursive:true});fs.writeFileSync(userData,'{"keep":true}');
  // Toggle geminiPet & accounts off while keeping reverseProxy off, then run update-runtime.cjs in-place upgrade
  const settingsBeforeUpgrade=JSON.parse(fs.readFileSync(path.join(runtime,'data','suite-settings.json'),'utf8'));
  settingsBeforeUpgrade.geminiPet=false;settingsBeforeUpgrade.accounts=false;settingsBeforeUpgrade.reverseProxy=false;
  fs.writeFileSync(path.join(runtime,'data','suite-settings.json'),JSON.stringify(settingsBeforeUpgrade,null,2)+'\n');
  execFileSync(process.execPath,[path.join(download,'suite','update-runtime.cjs'),runtime,'--test'],{env,windowsHide:true,stdio:'inherit'});
  const upgradedSettings=JSON.parse(fs.readFileSync(path.join(runtime,'data','suite-settings.json'),'utf8'));
  check(upgradedSettings.reverseProxy===false&&upgradedSettings.geminiPet===false&&upgradedSettings.accounts===false&&upgradedSettings.api===true&&upgradedSettings.i18n===true&&upgradedSettings.installedModules.includes('reverseProxy')&&upgradedSettings.installedModules.includes('geminiPet')&&fs.existsSync(path.join(configDir,'plugins','account-switcher','sidecars','panel','main.mjs')),'update-runtime in-place upgrade preserves disabled reverseProxy/module switches and keeps installed plugins intact');
  check(fs.readFileSync(userData,'utf8')==='{"keep":true}','reinstallation preserves personal data');
  assert(path.resolve(download).startsWith(path.resolve(fixture)+path.sep));fs.rmSync(download,{recursive:true});
  check(fs.existsSync(path.join(runtime,'suite','install.cjs'))&&!fs.existsSync(download),'source download folder can be removed after install');
  execFileSync(process.execPath,[path.join(runtime,'suite','install.cjs'),'--runtime',runtime,'--uninstall','true','--test','true'],{env,windowsHide:true,stdio:'inherit'});
  check(!fs.existsSync(path.join(app,'resources','app','index.js'))&&!fs.existsSync(path.join(configDir,'plugins','api-model-switcher'))&&!fs.existsSync(path.join(configDir,'plugins','account-switcher'))&&fs.existsSync(userData),'uninstall runs from installed runtime, removes plugin folders and preserves data');
  const restored=JSON.parse(fs.readFileSync(path.join(configDir,'config.json'),'utf8'));
  check(restored.unrelated.keep&&restored.plugins['third-party'].enabled&&!restored.plugins['api-model-switcher'],'uninstall restores only suite plugin entries');
  const psProcessFiles=[
    path.join(root,'antigravity-claude-skin','tools','register-guardian.ps1'),
    path.join(root,'antigravity-claude-skin','tools','guardian-runtime.cjs'),
    path.join(root,'antigravity-model-switcher','tools','reload-runtime.mjs'),
    path.join(root,'suite','install.cjs')
  ];
  const unguardedCmdLine=psProcessFiles.flatMap(file=>fs.readFileSync(file,'utf8').split(/\r?\n/).filter(line=>line.includes('.CommandLine.Contains(')&&!/(?:CommandLine\s+-and\b|-not\s+\$\w*\.CommandLine\b)/.test(line)).map(line=>`${path.basename(file)}: ${line.trim()}`));
  const launchSrc=fs.readFileSync(path.join(root,'suite','launch.cjs'),'utf8');
  const unguardedLinkArgs=launchSrc.split(/\r?\n/).filter(line=>line.includes('$link.Arguments.Contains(')&&!/\$link\.Arguments\s+-and\b/.test(line));
  check(unguardedCmdLine.length===0&&unguardedLinkArgs.length===0,'PowerShell process CommandLine and shortcut Arguments checks guard null values before calling .Contains()');
  const collectPs1=(dir,out=[])=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(entry.name==='.git'||entry.name==='node_modules'||entry.name==='artifacts')continue;const full=path.join(dir,entry.name);if(entry.isDirectory())collectPs1(full,out);else if(entry.name.toLowerCase().endsWith('.ps1'))out.push(full);}return out;};
  const allPs1=collectPs1(root);
  const missingBomPs1=allPs1.filter(file=>{const buf=fs.readFileSync(file);const hasNonAscii=buf.some(b=>b>=0x80);const hasBom=buf.length>=3&&buf[0]===0xef&&buf[1]===0xbb&&buf[2]===0xbf;return hasNonAscii&&!hasBom;});
  check(allPs1.length>0&&missingBomPs1.length===0,'all non-ASCII PowerShell scripts carry UTF-8 BOM for Windows PowerShell 5.1');
  const {checkBackendOwnership}=require(path.join(root,'suite','install.cjs'));
  const allowedDirs=[path.join(fixture,'fixed-runtime'),path.join(fixture,'legacy-runtime')];
  check(checkBackendOwnership({runtimeRoot:path.join(fixture,'other')},allowedDirs,'owned')==='owned','owned backend process passes verification directly');
  check(checkBackendOwnership({runtimeRoot:path.join(fixture,'FIXED-RUNTIME')+path.sep},allowedDirs,'unknown')==='unknown','unreadable CommandLine falls back to case-insensitive runtimeRoot match');
  let rejectedMismatch=false;try{checkBackendOwnership({runtimeRoot:path.join(fixture,'other-install')},allowedDirs,'unknown');}catch{rejectedMismatch=true;}
  let rejectedMissing=false;try{checkBackendOwnership({},allowedDirs,'unknown');}catch{rejectedMissing=true;}
  let rejectedForeign=false;try{checkBackendOwnership({runtimeRoot:allowedDirs[0]},allowedDirs,'');}catch{rejectedForeign=true;}
  check(rejectedMismatch&&rejectedMissing&&rejectedForeign,'backend ownership check rejects mismatched/missing runtimeRoot and non-owned readable processes');
  if(process.platform==='win32'){
    const psOut=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; @([pscustomobject]@{ProcessId=1;CommandLine=$null},[pscustomobject]@{ProcessId=2;CommandLine='node.exe C:\\x\\auto-heal-daemon.js'}) | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('auto-heal-daemon.js') } | Select-Object -ExpandProperty ProcessId"],{windowsHide:true,encoding:'utf8'}).trim();
    check(psOut==='2','PowerShell 5.1 safely skips null CommandLine entries under ErrorActionPreference Stop');
    const probeStates=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; $scripts=@('C:\\suite\\daemon.mjs'); $cases=@([pscustomobject]@{Name='node.exe';CommandLine=$null},[pscustomobject]@{Name='node.exe';CommandLine='node.exe C:\\suite\\daemon.mjs'},[pscustomobject]@{Name='node.exe';CommandLine='node.exe C:\\other\\daemon.mjs'},[pscustomobject]@{Name='other.exe';CommandLine=$null}); ($cases | ForEach-Object { $p=$_; if($p -and $p.Name -eq 'node.exe'){ if(-not $p.CommandLine){ 'unknown' } elseif($scripts | Where-Object { $p.CommandLine.Contains($_) }){ 'owned' } else { '' } } else { '' } }) -join ','"],{windowsHide:true,encoding:'utf8'}).trim();
    check(probeStates==='unknown,owned,,','PowerShell 5.1 three-state backend probe distinguishes unknown, owned, foreign, and non-node processes');
    const parseErrs=allPs1.filter(file=>{const out=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',`$t=$null;$e=$null;[void][System.Management.Automation.Language.Parser]::ParseFile($env:AGY_PS1_FILE,[ref]$t,[ref]$e);$e.Count`],{env:{...process.env,AGY_PS1_FILE:file},windowsHide:true,encoding:'utf8'}).trim();return out!=='0';});
    check(parseErrs.length===0,'all repository .ps1 scripts parse cleanly under Windows PowerShell 5.1 Parser::ParseFile');
  }
  if(fs.existsSync(path.join(os.homedir(),'.gemini','config','node_modules','sidecar_sdk','package.json'))){
    settings.writeSettings({accounts:false});
    const reservation=http.createServer();await new Promise(r=>reservation.listen(0,'127.0.0.1',r));const port=reservation.address().port;await new Promise(r=>reservation.close(r));
    const child=spawn(process.execPath,[path.join(root,'antigravity-account-switcher','plugin','sidecars','panel','main.mjs')],{env:{...process.env,ANTIGRAVITY_SIDECAR_WEB_PORT:String(port),ANTIGRAVITY_LS_ADDRESS:'http://127.0.0.1:1',ANTIGRAVITY_SIDECAR_UI_TOKEN:'suite-fixture-token',ANTIGRAVITY_CSRF_TOKEN:'fixture-csrf'},windowsHide:true,stdio:['ignore','pipe','pipe']});
    try{
      await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Account SDK did not start')),5000);child.stdout.on('data',data=>{if(String(data).includes('[sidecar] listening')){clearTimeout(timer);resolve();}});child.stderr.on('data',data=>{clearTimeout(timer);reject(Error(String(data)));});child.once('error',reject);});
      const base='http://127.0.0.1:'+port;
      check((await fetch(base+'/preload.js')).status===200,'account panel starts with the installed SidecarApp SDK');
      check((await fetch(base+'/api/switch',{method:'POST',body:'{}'})).status===401,'account SDK protects mutation routes with its UI token');
      check((await fetch(base+'/api/switch',{method:'POST',headers:{'X-Sidecar-Token':'suite-fixture-token'},body:'{}'})).status===403,'account sidecar respects the disabled-module setting without reading credentials');
    }finally{child.kill();}
  }
  console.log(`${checks} suite regression checks passed.`);
}finally{api.closeAllConnections();await new Promise(resolve=>api.close(resolve));assert(path.resolve(fixture).startsWith(path.resolve(scratch)+path.sep));fs.rmSync(fixture,{recursive:true,force:true});}
