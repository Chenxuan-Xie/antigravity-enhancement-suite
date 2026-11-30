import settings from './settings.cjs';
import promptsStore from './prompts.cjs';
import pinboardStore from './pinboard.cjs';
import filePreview from './file-preview.cjs';
import {
  getReverseProxyStatus,
  saveReverseProxyConfig,
  rotateReverseProxyApiKey,
  syncReverseProxyState,
} from '../antigravity-reverse-proxy/core/proxy-server.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
const run = promisify(execFile);
export async function handleSuiteApi(req,res,pathname) {
  if (pathname !== '/api/suite/settings' && pathname !== '/api/suite/prompts' && pathname !== '/api/suite/pinboard' && pathname !== '/api/suite/file-preview' && pathname !== '/api/suite/reverse-proxy') return false;
  const origin = req.headers?.origin || '';
  if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin)) {
    res.writeHead(403);res.end();return true;
  }
  const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
    'Access-Control-Allow-Origin':origin || '*','Vary':'Origin','Access-Control-Allow-Methods':'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Private-Network':'true'});res.end(JSON.stringify(value));};
  try {
    if(req.method==='OPTIONS'){send(200,{ok:true});return true;}
    if(pathname==='/api/suite/file-preview'){
      const reqUrl=new URL(req.url||'/',`http://${req.headers?.host||'127.0.0.1'}`);
      if(req.method==='GET'){
        const uri=reqUrl.searchParams.get('uri')||'';
        if(reqUrl.searchParams.get('raw')==='1'){
          filePreview.streamRawFile(uri,req,res,origin);
          return true;
        }
        const zipEntry=reqUrl.searchParams.get('zipEntry')||'';
        send(200,filePreview.inspectFilePreview(uri,{zipEntry}));
        return true;
      }
      if(req.method!=='POST'){send(405,{ok:false,error:'Method not allowed'});return true;}
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>65536)throw Error('Preview request body too large');chunks.push(chunk);}
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid request body');
      if(body.action==='inspect')return send(200,filePreview.inspectFilePreview(body.uri,{zipEntry:body.zipEntry||''})),true;
      if(body.action==='reveal'||body.action==='openExternal')return send(200,filePreview.openSystemFileAction(body.uri,body.action)),true;
      throw Error('Unknown file-preview action');
    }
    if(pathname==='/api/suite/pinboard'){
      if(req.method==='GET'){send(200,{ok:true,pins:pinboardStore.listPins()});return true;}
      if(req.method!=='POST'){send(405,{ok:false,error:'Method not allowed'});return true;}
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>262144)throw Error('Pinboard body too large');chunks.push(chunk);}
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid request body');
      if(body.action==='upsert')return send(200,{ok:true,pins:pinboardStore.upsertPin(body.pin)}),true;
      if(body.action==='toggle')return send(200,{ok:true,pins:pinboardStore.togglePin(body.id,body.enabled)}),true;
      if(body.action==='delete')return send(200,{ok:true,pins:pinboardStore.deletePin(body.id)}),true;
      if(body.action==='clear')return send(200,{ok:true,pins:pinboardStore.clearPins()}),true;
      throw Error('Unknown pinboard action');
    }
    if(pathname==='/api/suite/reverse-proxy'){
      const currentSettings=settings.readSettings();
      if(req.method==='GET'){send(200,{ok:true,proxy:getReverseProxyStatus(currentSettings.reverseProxy)});return true;}
      if(req.method!=='POST'){send(405,{ok:false,error:'Method not allowed'});return true;}
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>65536)throw Error('Reverse proxy body too large');chunks.push(chunk);}
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid request body');
      let nextEnabled=currentSettings.reverseProxy;
      if(body.action==='rotateKey'){
        rotateReverseProxyApiKey();
        send(200,{ok:true,proxy:getReverseProxyStatus(nextEnabled),settings:currentSettings});
        return true;
      }
      if(body.port!==undefined||body.strategy!==undefined||body.poolEmails!==undefined||body.apiKey!==undefined){
        const cfgPatch={};
        if(body.port!==undefined)cfgPatch.port=Number(body.port);
        if(body.strategy!==undefined)cfgPatch.strategy=body.strategy;
        if(body.poolEmails!==undefined)cfgPatch.poolEmails=body.poolEmails;
        if(body.apiKey!==undefined)cfgPatch.apiKey=body.apiKey;
        saveReverseProxyConfig(cfgPatch);
      }
      if(typeof body.enabled==='boolean'){
        nextEnabled=body.enabled;
        settings.writeSettings({reverseProxy:nextEnabled});
      }
      if(!process.env.AGY_SUITE_TEST||body.startServer===true||body.enabled===false){
        try{
          const status=await syncReverseProxyState(nextEnabled);
          send(200,{ok:true,proxy:status,settings:settings.readSettings()});
          return true;
        }catch(error){
          if(typeof body.enabled==='boolean')settings.writeSettings({reverseProxy:currentSettings.reverseProxy});
          throw error;
        }
      }
      send(200,{ok:true,proxy:getReverseProxyStatus(nextEnabled),settings:settings.readSettings()});
      return true;
    }
    if(pathname==='/api/suite/prompts'){
      if(req.method==='GET'){send(200,{ok:true,prompts:promptsStore.listPrompts()});return true;}
      if(req.method!=='POST'){send(405,{ok:false,error:'Method not allowed'});return true;}
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>262144)throw Error('Prompts body too large');chunks.push(chunk);}
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid request body');
      if(body.action==='upsert')return send(200,{ok:true,prompts:promptsStore.upsertPrompt(body.prompt)}),true;
      if(body.action==='delete')return send(200,{ok:true,prompts:promptsStore.deletePrompt(body.id)}),true;
      if(body.action==='import')return send(200,{ok:true,prompts:promptsStore.importPrompts(body.prompts)}),true;
      throw Error('Unknown prompts action');
    }
    if(req.method==='GET'){send(200,{ok:true,settings:settings.readSettings()});return true;}
    if(req.method!=='POST'){send(405,{ok:false,error:'Method not allowed'});return true;}
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>16384)throw Error('Settings body too large');chunks.push(chunk);}
    const patch=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Settings must be an object');
    for(const key of Object.keys(patch))if(!(key in settings.defaults))throw Error('Unknown suite setting: '+key);
    const previous=settings.readSettings();settings.validate({...previous,...patch});
    if(patch.api===false&&(await import('../antigravity-model-switcher/core/api-handler.mjs')).getActiveModelRequestCount()>0)throw Error('请先完成或停止正在运行的 API 请求');
    if(patch.guardian!==undefined && !process.env.AGY_SUITE_TEST) {
      const script=path.join(settings.root,'antigravity-claude-skin','tools','register-guardian.ps1');
      // A newly launched guardian reads this flag immediately. Persist first,
      // then roll back on failure instead of starting it against an old flag.
      settings.writeSettings({guardian:patch.guardian});
      // Enabling the guardian can raise a UAC prompt on systems where the
      // default task folder denies task creation to a filtered admin token.
      try{await run('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script,
        ...(patch.guardian?[]:['-Disable'])],{windowsHide:true,timeout:180000});}
      catch(error){settings.writeSettings({guardian:previous.guardian});throw error;}
    }
    if(patch.reverseProxy!==undefined && !process.env.AGY_SUITE_TEST) {
      try{await syncReverseProxyState(patch.reverseProxy);}
      catch(error){settings.writeSettings({reverseProxy:previous.reverseProxy});throw error;}
    }
    send(200,{ok:true,settings:settings.writeSettings(patch)});
  }catch(error){send(400,{ok:false,error:error.message});}
  return true;
}
