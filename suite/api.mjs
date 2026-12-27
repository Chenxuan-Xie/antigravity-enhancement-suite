import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import settings from './settings.cjs';
import suiteModules from './modules.cjs';

const run = promisify(execFile);
const requireCjs = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOOPBACK_RE = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(?:\/|$)/i;

const SUITE_ROUTES = new Set([
  '/api/suite/settings',
  '/api/suite/modules',
  '/api/suite/prompts',
  '/api/suite/pinboard',
  '/api/suite/file-preview',
  '/api/suite/reverse-proxy',
  '/api/suite/token-stats',
  '/api/suite/history',
  '/api/suite/context-health',
  '/api/suite/notify',
  '/api/suite/notifier',
  '/api/suite/network-doctor',
  '/api/suite/pet-assets',
  '/api/suite/pet-prefs',
  '/api/suite/pet-state',
  '/api/suite/pet-desktop-html',
]);

const PET_ASSET_MIME = Object.freeze({
  sprites: { ext: '.png', mime: 'image/png' },
  webm: { ext: '.webm', mime: 'video/webm' },
  sounds: { ext: '.wav', mime: 'audio/wav' },
});
const PET_ASSET_FILE_RE = /^[a-z0-9][a-z0-9_-]{0,63}\.(png|webm|wav)$/i;
const PET_ACTION_KEY_RE = /^[a-z0-9_]{1,40}$/;

function getPetPrefsFile() {
  return process.env.AGY_SUITE_PET_PREFS_FILE || path.join(path.dirname(settings.file), 'pet-prefs.json');
}

function sanitizePetPrefs(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out = {};
  const boolKeys = [
    'useWebm', 'showBubbles', 'soundEnabled', 'dndMode', 'quietMode',
    'autoReact', 'randomEnabled', 'randomAllAvailable', 'roamEnabled',
    'fixedMode', 'tucked', 'desktopFloat', 'desktopAlwaysOnTop',
  ];
  for (const k of boolKeys) {
    if (typeof input[k] === 'boolean') out[k] = input[k];
  }
  for (const k of ['desktopX', 'desktopY']) {
    if (input[k] === null) out[k] = null;
    else if (input[k] !== undefined && Number.isFinite(Number(input[k]))) {
      out[k] = Math.max(-16384, Math.min(32768, Math.round(Number(input[k]))));
    }
  }
  if (Number.isFinite(Number(input.sizePx))) {
    out.sizePx = Math.max(64, Math.min(320, Math.round(Number(input.sizePx))));
  }
  if (typeof input.scalePreset === 'string' && ['mini', 'compact', 'standard', 'large', 'xlarge', 'xxlarge', 'custom'].includes(input.scalePreset)) {
    out.scalePreset = input.scalePreset;
  }
  if (input.positionMode === 'composer' || input.positionMode === 'free') {
    out.positionMode = input.positionMode;
  }
  if (input.composerOffsetRight === null) {
    out.composerOffsetRight = null;
  } else if (input.composerOffsetRight !== undefined && Number.isFinite(Number(input.composerOffsetRight))) {
    out.composerOffsetRight = Math.max(-240, Math.min(2400, Math.round(Number(input.composerOffsetRight))));
  }
  for (const k of ['rx', 'ry']) {
    if (input[k] === null) out[k] = null;
    else if (input[k] !== undefined && Number.isFinite(Number(input[k]))) {
      out[k] = Math.max(0, Math.min(1, Number(input[k])));
    }
  }
  if (input.facing === 1 || input.facing === -1) out.facing = input.facing;
  if (Number.isFinite(Number(input.soundVolume))) {
    out.soundVolume = Math.max(0, Math.min(1, Number(input.soundVolume)));
  }
  if (Number.isFinite(Number(input.bubbleOpacity))) {
    out.bubbleOpacity = Math.max(0.2, Math.min(1, Number(input.bubbleOpacity)));
  }
  if (Number.isFinite(Number(input.randomIntervalSec))) {
    out.randomIntervalSec = Math.max(10, Math.min(600, Math.round(Number(input.randomIntervalSec))));
  }
  if (typeof input.festivalMode === 'string' && /^[a-z0-9_-]{1,32}$/i.test(input.festivalMode)) {
    out.festivalMode = input.festivalMode;
  }
  if (input.dockSide === 'left' || input.dockSide === 'right') out.dockSide = input.dockSide;
  for (const k of ['affinity', 'pats', 'feeds']) {
    if (Number.isFinite(Number(input[k])) && Number(input[k]) >= 0) {
      out[k] = Math.min(1000000, Math.floor(Number(input[k])));
    }
  }
  if (input.randomPool && typeof input.randomPool === 'object' && !Array.isArray(input.randomPool)) {
    const pool = {};
    let count = 0;
    for (const [k, v] of Object.entries(input.randomPool)) {
      if (count >= 200) break;
      if (PET_ACTION_KEY_RE.test(k) && typeof v === 'boolean') {
        pool[k] = v;
        count += 1;
      }
    }
    out.randomPool = pool;
  }
  if (Array.isArray(input.todos)) {
    out.todos = input.todos.slice(0, 12).map((item) => {
      if (!item || typeof item !== 'object') return null;
      const text = String(item.text || '').trim().slice(0, 120);
      if (!text) return null;
      return {
        id: String(item.id || '').slice(0, 48) || String(Date.now()),
        text,
        done: !!item.done,
        dueAt: Number.isFinite(Number(item.dueAt)) ? Number(item.dueAt) : null,
      };
    }).filter(Boolean);
  }
  return out;
}

function readPetPrefs() {
  const f = getPetPrefsFile();
  if (!fs.existsSync(f)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
    return sanitizePetPrefs(parsed);
  } catch {
    return {};
  }
}

function writePetPrefs(patch) {
  const f = getPetPrefsFile();
  const prev = readPetPrefs();
  const cleanPatch = sanitizePetPrefs(patch);
  const merged = {
    ...prev,
    ...cleanPatch,
    ...(prev.randomPool || cleanPatch.randomPool
      ? { randomPool: { ...(prev.randomPool || {}), ...(cleanPatch.randomPool || {}) } }
      : {}),
  };
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const temp = `${f}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(temp, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  fs.renameSync(temp, f);
  return merged;
}

const PET_WORK_STATES = new Set(['idle', 'work_think', 'work_tool', 'work_wait', 'work_success', 'work_error']);
const PET_CMD_TYPES = new Set(['playAction', 'pat', 'feed', 'roll', 'fireworks', 'rescan']);
const petRuntimeState = {
  workState: 'idle',
  command: null,
  commandSeq: 0,
  desktopHeartbeatAt: 0,
  hostHeartbeatAt: 0,
  hostPlatform: process.platform,
  prefsVersion: 1,
};

let macDesktopPetChild = null;
let winDesktopPetChild = null;
const webmAlphaCache = new Map();
const WEBM_ALPHA_CACHE_MAX = 14;

function getExtractedWebmAlpha(realFile, stat) {
  const cacheKey = `${realFile}:${stat.size}:${Math.round(stat.mtimeMs)}`;
  if (webmAlphaCache.has(cacheKey)) {
    const hit = webmAlphaCache.get(cacheKey);
    webmAlphaCache.delete(cacheKey);
    webmAlphaCache.set(cacheKey, hit);
    return hit;
  }
  const extractor = loadOptionalCjs('../antigravity-gemini-pet/core/webm-alpha-extract.cjs');
  if (!extractor || typeof extractor.extractWebmAlpha !== 'function') return null;
  const raw = fs.readFileSync(realFile);
  const res = extractor.extractWebmAlpha(raw);
  if (!res || !Buffer.isBuffer(res.buffer)) return null;
  webmAlphaCache.set(cacheKey, res.buffer);
  while (webmAlphaCache.size > WEBM_ALPHA_CACHE_MAX) {
    const oldest = webmAlphaCache.keys().next().value;
    webmAlphaCache.delete(oldest);
  }
  return res.buffer;
}

function stopMacDesktopPet() {
  if (macDesktopPetChild) {
    try { macDesktopPetChild.kill('SIGTERM'); } catch {}
    macDesktopPetChild = null;
  }
  petRuntimeState.desktopHeartbeatAt = 0;
}

function stopWinDesktopPet() {
  if (winDesktopPetChild) {
    try { winDesktopPetChild.kill('SIGTERM'); } catch {}
    winDesktopPetChild = null;
  }
  petRuntimeState.desktopHeartbeatAt = 0;
}

function isWinDesktopPetCapable() {
  if (process.platform !== 'win32') return false;
  const scriptPath = path.resolve(settings.root, 'antigravity-gemini-pet', 'core', 'windows-desktop-pet.ps1');
  if (!fs.existsSync(scriptPath)) return false;
  const wv2Dirs = [
    'C:\\Program Files (x86)\\Microsoft\\EdgeWebView\\Application',
    'C:\\Program Files\\Microsoft\\EdgeWebView\\Application',
  ];
  return wv2Dirs.some((d) => fs.existsSync(d));
}

function syncWinDesktopPet(prefs, curSettings) {
  if (process.platform !== 'win32' || process.env.AGY_SUITE_TEST || process.env.GITHUB_ACTIONS) return;
  const want = Boolean(curSettings?.geminiPet !== false && settings.isModuleInstalled('geminiPet', curSettings) && prefs?.desktopFloat === true);
  if (!want) {
    stopWinDesktopPet();
    return;
  }
  // 若旧版 Electron 主进程 hook 仍在正常运行，立即收回兜底窗口避免双弹窗
  if (petRuntimeState.hostHeartbeatAt > 0 && (Date.now() - petRuntimeState.hostHeartbeatAt) < 15000) {
    stopWinDesktopPet();
    return;
  }
  if (!isWinDesktopPetCapable()) return;
  if (winDesktopPetChild && !winDesktopPetChild.killed && winDesktopPetChild.exitCode === null) return;
  const scriptPath = path.resolve(settings.root, 'antigravity-gemini-pet', 'core', 'windows-desktop-pet.ps1');
  const sizePx = Math.max(64, Math.min(320, Math.round(Number(prefs.sizePx) || 96)));
  const showBubbles = prefs.showBubbles !== false;
  const wideWidth = Math.ceil(sizePx * 2.42) + 28;
  const wideHeight = Math.ceil(sizePx * 1.36);
  const width = showBubbles ? Math.max(280, sizePx + 160, wideWidth) : Math.max(160, wideWidth);
  const height = showBubbles ? Math.max(wideHeight, sizePx + 114) : Math.max(150, wideHeight);
  const onTop = prefs.desktopAlwaysOnTop !== false ? '1' : '0';
  const port = String(Number(process.env.AGY_SWITCHER_PORT || 19823));
  const xArg = Number.isFinite(Number(prefs.desktopX)) ? String(Math.round(Number(prefs.desktopX))) : 'auto';
  const yArg = Number.isFinite(Number(prefs.desktopY)) ? String(Math.round(Number(prefs.desktopY))) : 'auto';
  try {
    const child = spawn('powershell.exe', [
      '-NoProfile',
      '-STA',
      '-ExecutionPolicy', 'Bypass',
      '-File', scriptPath,
      '-Port', port,
      '-Width', String(width),
      '-Height', String(height),
      '-AlwaysOnTop', onTop,
      '-PosX', xArg,
      '-PosY', yArg,
    ], {
      detached: false,
      stdio: 'ignore',
      windowsHide: true,
    });
    winDesktopPetChild = child;
    child.once('exit', () => {
      if (winDesktopPetChild === child) {
        winDesktopPetChild = null;
        petRuntimeState.desktopHeartbeatAt = 0;
      }
    });
  } catch {}
}

export function syncDesktopPetRuntime() {
  try {
    const cur = settings.readSettings();
    const prefs = readPetPrefs();
    syncMacDesktopPet(prefs, cur);
    syncWinDesktopPet(prefs, cur);
  } catch {}
}

function syncMacDesktopPet(prefs, curSettings) {
  if (process.platform !== 'darwin' || process.env.AGY_SUITE_TEST || process.env.GITHUB_ACTIONS) return;
  const want = Boolean(curSettings?.geminiPet !== false && settings.isModuleInstalled('geminiPet', curSettings) && prefs?.desktopFloat === true);
  if (!want) {
    stopMacDesktopPet();
    return;
  }
  const scriptPath = path.resolve(settings.root, 'antigravity-gemini-pet', 'core', 'macos-desktop-pet.js');
  if (!fs.existsSync(scriptPath)) return;
  // 悬浮窗已存活时由页面经 WKScriptMessageHandler 热更新尺寸/置顶状态，绝不重启闪烁
  if (macDesktopPetChild && !macDesktopPetChild.killed && macDesktopPetChild.exitCode === null) return;
  const sizePx = Math.max(64, Math.min(320, Math.round(Number(prefs.sizePx) || 96)));
  const showBubbles = prefs.showBubbles !== false;
  const wideWidth = Math.ceil(sizePx * 2.42) + 28;
  const wideHeight = Math.ceil(sizePx * 1.36);
  const width = showBubbles ? Math.max(280, sizePx + 160, wideWidth) : Math.max(160, wideWidth);
  const height = showBubbles ? Math.max(wideHeight, sizePx + 114) : Math.max(150, wideHeight);
  const onTop = prefs.desktopAlwaysOnTop !== false ? '1' : '0';
  const port = String(Number(process.env.AGY_SWITCHER_PORT || 19823));
  const xArg = Number.isFinite(Number(prefs.desktopX)) ? String(Math.round(Number(prefs.desktopX))) : 'auto';
  const yArg = Number.isFinite(Number(prefs.desktopY)) ? String(Math.round(Number(prefs.desktopY))) : 'auto';
  try {
    const child = spawn('/usr/bin/osascript', ['-l', 'JavaScript', scriptPath, port, String(width), String(height), onTop, xArg, yArg], {
      detached: false,
      stdio: 'ignore',
    });
    macDesktopPetChild = child;
    child.once('exit', () => {
      if (macDesktopPetChild === child) {
        macDesktopPetChild = null;
        petRuntimeState.desktopHeartbeatAt = 0;
      }
    });
  } catch {}
}

process.once('exit', stopMacDesktopPet);
process.once('exit', stopWinDesktopPet);

const lazyCjsCache = new Map();
const lazyEsmCache = new Map();

function loadOptionalCjs(relPath) {
  const abs = path.resolve(__dirname, relPath);
  if (lazyCjsCache.has(abs)) return lazyCjsCache.get(abs);
  if (!fs.existsSync(abs)) return null;
  const mod = requireCjs(abs);
  lazyCjsCache.set(abs, mod);
  return mod;
}

async function loadOptionalEsm(relPath) {
  const abs = path.resolve(__dirname, relPath);
  if (lazyEsmCache.has(abs)) return lazyEsmCache.get(abs);
  if (!fs.existsSync(abs)) return null;
  const mod = await import(pathToFileURL(abs).href);
  lazyEsmCache.set(abs, mod);
  return mod;
}

async function readJsonBody(req, maxBytes = 65536, label = 'Request') {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      const err = new Error(`${label} body too large`);
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid request body');
  }
  return parsed;
}

function isCrossSiteRequest(req) {
  const origin = String(req?.headers?.origin || '').trim();
  if (origin && !LOOPBACK_RE.test(origin)) return true;
  const referer = String(req?.headers?.referer || '').trim();
  if (referer && !LOOPBACK_RE.test(referer)) return true;
  const secFetchSite = String(req?.headers?.['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'same-site' && secFetchSite !== 'none') {
    const hasLoopbackSource = (origin && LOOPBACK_RE.test(origin)) || (referer && LOOPBACK_RE.test(referer));
    if (!hasLoopbackSource) return true;
  }
  return false;
}

export async function handleSuiteApi(req, res, pathname) {
  const isPetAssetSubpath = typeof pathname === 'string' && pathname.startsWith('/api/suite/pet-assets/');
  if (!SUITE_ROUTES.has(pathname) && !isPetAssetSubpath) return false;

  const origin = String(req.headers?.origin || '').trim();
  if (isCrossSiteRequest(req)) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: 'Forbidden cross-site request' }));
    return true;
  }

  const corsOrigin = origin && LOOPBACK_RE.test(origin) ? origin : '*';
  const baseHeaders = {
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': corsOrigin,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
  };
  const send = (code, value) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...baseHeaders });
    res.end(JSON.stringify(value));
  };

  try {
    if (req.method === 'OPTIONS') {
      send(200, { ok: true });
      return true;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers?.host || '127.0.0.1'}`);

    // 1. 模块目录元数据
    if (pathname === '/api/suite/modules') {
      if (req.method !== 'GET') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      send(200, {
        ok: true,
        catalog: suiteModules.getModuleCatalog(),
        presets: suiteModules.PRESETS,
        settings: settings.readSettings(),
      });
      return true;
    }

    // 2. 侧边文件增强预览
    if (pathname === '/api/suite/file-preview') {
      const cur = settings.readSettings();
      const filePreview = settings.isModuleInstalled('sidePreview', cur) ? loadOptionalCjs('./file-preview.cjs') : null;
      if (!filePreview) {
        send(501, { ok: false, error: '侧边文件预览模块未安装', module: 'sidePreview' });
        return true;
      }
      if (!cur.sidePreview) {
        send(403, { ok: false, error: '侧边文件增强预览已在控制中心关闭', module: 'sidePreview' });
        return true;
      }
      if (req.method === 'GET') {
        const uri = reqUrl.searchParams.get('uri') || '';
        if (reqUrl.searchParams.get('raw') === '1') {
          filePreview.streamRawFile(uri, req, res, origin);
          return true;
        }
        const zipEntry = reqUrl.searchParams.get('zipEntry') || '';
        send(200, filePreview.inspectFilePreview(uri, { zipEntry }));
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 65536, 'Preview request');
      if (body.action === 'inspect') {
        send(200, filePreview.inspectFilePreview(body.uri, { zipEntry: body.zipEntry || '' }));
        return true;
      }
      if (body.action === 'reveal' || body.action === 'openExternal') {
        send(200, filePreview.openSystemFileAction(body.uri, body.action));
        return true;
      }
      throw new Error('Unknown file-preview action');
    }

    // 3. 跨会话上下文暂存匣
    if (pathname === '/api/suite/pinboard') {
      const cur = settings.readSettings();
      const pinboardStore = settings.isModuleInstalled('pinboard', cur) ? loadOptionalCjs('./pinboard.cjs') : null;
      if (!pinboardStore) {
        send(501, { ok: false, error: '跨会话暂存匣模块未安装', module: 'pinboard' });
        return true;
      }
      if (!cur.pinboard) {
        send(403, { ok: false, error: '跨会话暂存匣已在控制中心关闭', module: 'pinboard' });
        return true;
      }
      if (req.method === 'GET') {
        send(200, { ok: true, pins: pinboardStore.listPins() });
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 262144, 'Pinboard');
      if (body.action === 'upsert') return send(200, { ok: true, pins: pinboardStore.upsertPin(body.pin) }), true;
      if (body.action === 'toggle') return send(200, { ok: true, pins: pinboardStore.togglePin(body.id, body.enabled) }), true;
      if (body.action === 'delete') return send(200, { ok: true, pins: pinboardStore.deletePin(body.id) }), true;
      if (body.action === 'clear') return send(200, { ok: true, pins: pinboardStore.clearPins() }), true;
      throw new Error('Unknown pinboard action');
    }

    // 4. 本地 API 反代网关配置与开关
    if (pathname === '/api/suite/reverse-proxy') {
      const currentSettings = settings.readSettings();
      const proxyMod = settings.isModuleInstalled('reverseProxy', currentSettings)
        ? await loadOptionalEsm('../antigravity-reverse-proxy/core/proxy-server.mjs')
        : null;
      if (!proxyMod) {
        send(501, { ok: false, error: '本地 API 反代模块未安装', module: 'reverseProxy' });
        return true;
      }
      if (req.method === 'GET') {
        send(200, { ok: true, proxy: proxyMod.getReverseProxyStatus(currentSettings.reverseProxy) });
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 65536, 'Reverse proxy');
      let nextEnabled = currentSettings.reverseProxy;
      if (body.action === 'rotateKey') {
        proxyMod.rotateReverseProxyApiKey();
        send(200, { ok: true, proxy: proxyMod.getReverseProxyStatus(nextEnabled), settings: currentSettings });
        return true;
      }
      if (body.port !== undefined || body.strategy !== undefined || body.poolEmails !== undefined || body.apiKey !== undefined) {
        const cfgPatch = {};
        if (body.port !== undefined) cfgPatch.port = Number(body.port);
        if (body.strategy !== undefined) cfgPatch.strategy = body.strategy;
        if (body.poolEmails !== undefined) cfgPatch.poolEmails = body.poolEmails;
        if (body.apiKey !== undefined) cfgPatch.apiKey = body.apiKey;
        proxyMod.saveReverseProxyConfig(cfgPatch);
      }
      if (typeof body.enabled === 'boolean') {
        nextEnabled = body.enabled;
        settings.writeSettings({ reverseProxy: nextEnabled });
      }
      if (!process.env.AGY_SUITE_TEST || body.startServer === true || body.enabled === false) {
        try {
          const status = await proxyMod.syncReverseProxyState(nextEnabled);
          send(200, { ok: true, proxy: status, settings: settings.readSettings() });
          return true;
        } catch (error) {
          if (typeof body.enabled === 'boolean') settings.writeSettings({ reverseProxy: currentSettings.reverseProxy });
          throw error;
        }
      }
      send(200, { ok: true, proxy: proxyMod.getReverseProxyStatus(nextEnabled), settings: settings.readSettings() });
      return true;
    }

    // 5. 参数化提示词库
    if (pathname === '/api/suite/prompts') {
      const cur = settings.readSettings();
      const promptsStore = settings.isModuleInstalled('prompts', cur) ? loadOptionalCjs('./prompts.cjs') : null;
      if (!promptsStore) {
        send(501, { ok: false, error: '提示词库模块未安装', module: 'prompts' });
        return true;
      }
      if (!cur.prompts) {
        send(403, { ok: false, error: '提示词库已在控制中心关闭', module: 'prompts' });
        return true;
      }
      if (req.method === 'GET') {
        send(200, { ok: true, prompts: promptsStore.listPrompts() });
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 262144, 'Prompts');
      if (body.action === 'upsert') return send(200, { ok: true, prompts: promptsStore.upsertPrompt(body.prompt) }), true;
      if (body.action === 'delete') return send(200, { ok: true, prompts: promptsStore.deletePrompt(body.id) }), true;
      if (body.action === 'import') return send(200, { ok: true, prompts: promptsStore.importPrompts(body.prompts) }), true;
      throw new Error('Unknown prompts action');
    }

    // 6. 总体 Token 统计中心
    if (pathname === '/api/suite/token-stats') {
      const cur = settings.readSettings();
      const tokenStats = settings.isModuleInstalled('tokenStats', cur) ? loadOptionalCjs('./token-stats.cjs') : null;
      if (!tokenStats) {
        send(501, { ok: false, error: 'Token 统计模块未安装', module: 'tokenStats' });
        return true;
      }
      if (!cur.tokenStats) {
        send(403, { ok: false, error: 'Token 用量统计中心已在控制中心关闭', module: 'tokenStats' });
        return true;
      }
      if (req.method === 'GET') {
        const range = reqUrl.searchParams.get('range') || '30d';
        const source = reqUrl.searchParams.get('source') || 'all';
        const forceRescan = reqUrl.searchParams.get('refresh') === '1' || reqUrl.searchParams.get('refresh') === 'true';
        const exp = (reqUrl.searchParams.get('export') || '').toLowerCase();
        if (exp === 'csv') {
          const csv = tokenStats.exportCsv({ range, source, forceRescan });
          res.writeHead(200, {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="antigravity-token-stats.csv"',
            ...baseHeaders,
          });
          res.end(csv);
          return true;
        }
        if (exp === 'json') {
          send(200, { ok: true, export: tokenStats.exportJson({ range, source, forceRescan }) });
          return true;
        }
        send(200, { ok: true, stats: tokenStats.getSummary({ range, source, forceRescan }) });
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 1048576, 'Token stats');
      const range = body.range || '30d';
      const source = body.source || 'all';
      if (body.action === 'record') {
        const record = tokenStats.recordTurn(body.turn || body);
        send(200, { ok: true, record, stats: tokenStats.getSummary({ range, source }) });
        return true;
      }
      if (body.action === 'recordBatch') {
        const result = tokenStats.recordBatch(Array.isArray(body.turns) ? body.turns : []);
        send(200, { ok: true, ...result, stats: tokenStats.getSummary({ range, source }) });
        return true;
      }
      if (body.action === 'import') {
        const result = tokenStats.importData(body.data, { mode: body.mode === 'replace' ? 'replace' : 'merge' });
        const summary = tokenStats.getSummary({ range, source });
        send(200, { ok: true, ...result, summary, stats: summary });
        return true;
      }
      if (body.action === 'reset') {
        const result = tokenStats.resetStats({ source: body.source || 'all', range: body.resetRange || 'all' });
        send(200, { ok: true, ...result, stats: tokenStats.getSummary({ range, source }) });
        return true;
      }
      throw new Error('Unknown token-stats action');
    }

    // 7. 全局历史全文检索与 Brain 空间清理
    if (pathname === '/api/suite/history') {
      const cur = settings.readSettings();
      const historyBrain = settings.isModuleInstalled('historySearch', cur) ? loadOptionalCjs('./history-brain.cjs') : null;
      if (!historyBrain) {
        send(501, { ok: false, error: '全局历史检索模块未安装', module: 'historySearch' });
        return true;
      }
      if (!cur.historySearch) {
        send(403, { ok: false, error: '全局历史检索与清理已在控制中心关闭', module: 'historySearch' });
        return true;
      }
      if (req.method === 'GET') {
        const action = reqUrl.searchParams.get('action') || 'search';
        if (action === 'search') {
          const result = historyBrain.searchHistory({
            query: reqUrl.searchParams.get('q') || '',
            regex: reqUrl.searchParams.get('regex') === '1',
            caseSensitive: reqUrl.searchParams.get('case') === '1',
            scope: reqUrl.searchParams.get('scope') || 'all',
            includeThinking: reqUrl.searchParams.get('thinking') === '1',
            includeToolOutputs: reqUrl.searchParams.get('tools') === '1',
            limit: Number(reqUrl.searchParams.get('limit')) || 50,
            refresh: reqUrl.searchParams.get('refresh') === '1',
          });
          send(200, { ok: true, ...result });
          return true;
        }
        if (action === 'preview') {
          const convId = reqUrl.searchParams.get('convId') || '';
          const result = historyBrain.getConversationPreview(convId, {
            includeThinking: reqUrl.searchParams.get('thinking') === '1',
            refresh: reqUrl.searchParams.get('refresh') === '1',
          });
          send(200, { ok: true, ...result });
          return true;
        }
        if (action === 'storage') {
          const result = await historyBrain.scanBrainStorage({
            activeConvId: reqUrl.searchParams.get('activeConvId') || '',
            sortBy: reqUrl.searchParams.get('sortBy') || 'cleanable',
            refresh: reqUrl.searchParams.get('refresh') === '1',
          });
          send(200, { ok: true, ...result });
          return true;
        }
        throw new Error('Unknown history action');
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 131072, 'History');
      if (body.action === 'clean') {
        const result = await historyBrain.cleanBrainStorage({
          mode: body.mode,
          convIds: body.convIds,
          activeConvId: body.activeConvId,
          confirm: body.confirm === true,
        });
        send(200, { ok: true, ...result });
        return true;
      }
      throw new Error('Unknown history action');
    }

    // 8. 上下文健康与 KV Cache 透视镜
    if (pathname === '/api/suite/context-health') {
      const cur = settings.readSettings();
      const contextHealth = settings.isModuleInstalled('contextHealth', cur) ? loadOptionalCjs('./context-health.cjs') : null;
      if (!contextHealth) {
        send(501, { ok: false, error: '上下文健康透视模块未安装', module: 'contextHealth' });
        return true;
      }
      if (!cur.contextHealth) {
        send(403, { ok: false, error: '上下文健康透视镜已在控制中心关闭', module: 'contextHealth' });
        return true;
      }
      if (req.method === 'GET') {
        const report = contextHealth.diagnose({
          convId: reqUrl.searchParams.get('convId') || 'auto',
          workspace: reqUrl.searchParams.get('workspace') || '',
          model: reqUrl.searchParams.get('model') || '',
          contextWindow: Number(reqUrl.searchParams.get('contextWindow')) || undefined,
          fallbackEstimatedTokens: Number(reqUrl.searchParams.get('fallbackEst')) || 0,
        });
        send(200, { ok: true, report });
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 65536, 'Context health');
      if (body.action === 'writeIgnore') {
        const result = contextHealth.applyIgnoreRecommendations(body.workspace, body.patterns);
        send(200, { ok: true, ...result });
        return true;
      }
      throw new Error('Unknown context-health action');
    }

    // 9. 智能任务通知中心
    if (pathname === '/api/suite/notify' || pathname === '/api/suite/notifier') {
      const cur = settings.readSettings();
      const notifier = settings.isModuleInstalled('notifier', cur) ? loadOptionalCjs('./notifier.cjs') : null;
      if (!notifier) {
        send(501, { ok: false, error: '智能任务通知模块未安装', module: 'notifier' });
        return true;
      }
      if (!cur.notifier) {
        send(403, { ok: false, error: '智能任务通知中心已在控制中心关闭', module: 'notifier' });
        return true;
      }
      if (req.method === 'GET') {
        send(200, {
          ok: true,
          config: notifier.getPublicConfig(),
          history: notifier.getRecentHistory(),
        });
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 65536, 'Notifier');
      if (body.action === 'save') {
        notifier.saveConfig(body.config || {});
        send(200, { ok: true, config: notifier.getPublicConfig() });
        return true;
      }
      if (body.action === 'reset') {
        notifier.resetConfig();
        send(200, { ok: true, config: notifier.getPublicConfig() });
        return true;
      }
      if (body.action === 'send') {
        const result = await notifier.dispatchNotification(body.event || {});
        send(200, { ok: true, ...result });
        return true;
      }
      if (body.action === 'test') {
        const result = await notifier.sendTestNotification({
          channel: body.channel || 'all',
          eventType: body.eventType || 'test',
          lang: body.lang || 'zh',
        });
        send(200, { ok: true, ...result });
        return true;
      }
      throw new Error('Unknown notify action');
    }

    // 10. 6 维网络/代理与进程自检医生
    if (pathname === '/api/suite/network-doctor') {
      const cur = settings.readSettings();
      const networkDoctor = settings.isModuleInstalled('networkDoctor', cur) ? loadOptionalCjs('./network-doctor.cjs') : null;
      if (!networkDoctor) {
        send(501, { ok: false, error: '网络与代理诊断模块未安装', module: 'networkDoctor' });
        return true;
      }
      if (!cur.networkDoctor) {
        send(403, { ok: false, error: '网络与代理诊断医生已在控制中心关闭', module: 'networkDoctor' });
        return true;
      }
      if (req.method !== 'GET' && req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const report = await networkDoctor.runDiagnostics();
      send(200, { ok: true, report });
      return true;
    }

    // 10.6 Gemini 娘桌宠跨端口持久化偏好（避免 Antigravity 每次重启切换随机本地端口导致 localStorage 丢失）
    if (pathname === '/api/suite/pet-prefs') {
      const cur = settings.readSettings();
      if (!settings.isModuleInstalled('geminiPet', cur)) {
        send(501, { ok: false, error: 'Gemini 娘桌面宠物模块未安装', module: 'geminiPet' });
        return true;
      }
      if (!cur.geminiPet) {
        send(403, { ok: false, error: 'Gemini 娘桌面宠物已在控制中心关闭', module: 'geminiPet' });
        return true;
      }
      if (req.method === 'GET') {
        send(200, { ok: true, prefs: readPetPrefs() });
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 65536, 'Pet prefs');
      const saved = writePetPrefs(body.prefs && typeof body.prefs === 'object' ? body.prefs : body);
      petRuntimeState.prefsVersion += 1;
      syncMacDesktopPet(saved, cur);
      syncWinDesktopPet(saved, cur);
      send(200, { ok: true, prefs: saved });
      return true;
    }

    // 10.7 Gemini 娘桌面悬浮窗实时同步状态 / 心跳 / 指令桥接
    if (pathname === '/api/suite/pet-state') {
      const cur = settings.readSettings();
      if (!settings.isModuleInstalled('geminiPet', cur)) {
        send(501, { ok: false, error: 'Gemini 娘桌面宠物模块未安装', module: 'geminiPet' });
        return true;
      }
      if (!cur.geminiPet) {
        send(403, { ok: false, error: 'Gemini 娘桌面宠物已在控制中心关闭', module: 'geminiPet' });
        return true;
      }
      const now = Date.now();
      if (req.method === 'GET') {
        const curPrefs = readPetPrefs();
        const macHostReady = process.platform === 'darwin' && fs.existsSync(path.resolve(settings.root, 'antigravity-gemini-pet', 'core', 'macos-desktop-pet.js'));
        const winFallbackRunning = Boolean(winDesktopPetChild && !winDesktopPetChild.killed && winDesktopPetChild.exitCode === null);
        send(200, {
          ok: true,
          state: {
            workState: petRuntimeState.workState,
            command: petRuntimeState.command,
            desktopActive: petRuntimeState.desktopHeartbeatAt > 0 && (now - petRuntimeState.desktopHeartbeatAt) < 7000,
            hostReady: (petRuntimeState.hostHeartbeatAt > 0 && (now - petRuntimeState.hostHeartbeatAt) < 15000) || macHostReady || winFallbackRunning,
            hostPlatform: petRuntimeState.hostPlatform,
            prefsVersion: petRuntimeState.prefsVersion,
            prefs: curPrefs,
          },
        });
        return true;
      }
      if (req.method !== 'POST') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const body = await readJsonBody(req, 16384, 'Pet state');
      if (body.role === 'host') {
        if (body.hostReady !== false) petRuntimeState.hostHeartbeatAt = now;
        if (typeof body.platform === 'string' && body.platform.length <= 24) petRuntimeState.hostPlatform = body.platform;
      } else if (body.role === 'desktop') {
        petRuntimeState.desktopHeartbeatAt = body.desktopActive === false ? 0 : now;
      } else {
        if (typeof body.workState === 'string' && PET_WORK_STATES.has(body.workState)) {
          petRuntimeState.workState = body.workState;
        }
        if (body.command && typeof body.command === 'object' && PET_CMD_TYPES.has(body.command.type)) {
          petRuntimeState.commandSeq += 1;
          const payload = body.command.payload && typeof body.command.payload === 'object' ? {
            id: typeof body.command.payload.id === 'string' && PET_ACTION_KEY_RE.test(body.command.payload.id) ? body.command.payload.id : undefined,
            bubbleText: typeof body.command.payload.bubbleText === 'string' ? body.command.payload.bubbleText.slice(0, 140) : undefined,
            durationMs: Number.isFinite(Number(body.command.payload.durationMs)) ? Math.max(1000, Math.min(20000, Number(body.command.payload.durationMs))) : undefined,
          } : {};
          petRuntimeState.command = {
            seq: petRuntimeState.commandSeq,
            type: body.command.type,
            payload,
            at: now,
          };
        }
      }
      send(200, {
        ok: true,
        state: {
          workState: petRuntimeState.workState,
          command: petRuntimeState.command,
          desktopActive: petRuntimeState.desktopHeartbeatAt > 0 && (now - petRuntimeState.desktopHeartbeatAt) < 7000,
          hostReady: (petRuntimeState.hostHeartbeatAt > 0 && (now - petRuntimeState.hostHeartbeatAt) < 15000) || process.platform === 'darwin',
          prefsVersion: petRuntimeState.prefsVersion,
        },
      });
      return true;
    }

    // 10.8 Gemini 娘独立桌面悬浮窗 HTML 入口（同源加载 pet-assets / pet-prefs / pet-state）
    if (pathname === '/api/suite/pet-desktop-html') {
      const cur = settings.readSettings();
      const htmlPath = path.resolve(settings.root, 'antigravity-gemini-pet', 'core', 'desktop-pet.html');
      if (!settings.isModuleInstalled('geminiPet', cur) || !fs.existsSync(htmlPath)) {
        send(501, { ok: false, error: 'Gemini 娘桌面悬浮窗页面未安装', module: 'geminiPet' });
        return true;
      }
      if (!cur.geminiPet) {
        send(403, { ok: false, error: 'Gemini 娘桌面宠物已在控制中心关闭', module: 'geminiPet' });
        return true;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }
      const html = fs.readFileSync(htmlPath, 'utf8');
      res.writeHead(200, {
        ...baseHeaders,
        'Content-Type': 'text/html; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') res.end();
      else res.end(html);
      return true;
    }

    // 10.5 Gemini 娘桌宠静态素材服务（严格白名单 + 符号链接逃逸防护 + Range 断点续传）
    if (pathname === '/api/suite/pet-assets' || isPetAssetSubpath) {
      const cur = settings.readSettings();
      const petAssetsRoot = path.resolve(settings.root, 'antigravity-gemini-pet', 'assets');
      const petInstalled = settings.isModuleInstalled('geminiPet', cur) && fs.existsSync(petAssetsRoot);
      if (!petInstalled) {
        send(501, { ok: false, error: 'Gemini 娘桌面宠物模块或素材目录未安装', module: 'geminiPet' });
        return true;
      }
      if (!cur.geminiPet) {
        send(403, { ok: false, error: 'Gemini 娘桌面宠物已在控制中心关闭', module: 'geminiPet' });
        return true;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        send(405, { ok: false, error: 'Method not allowed' });
        return true;
      }

      const realAssetsRoot = fs.realpathSync(petAssetsRoot);

      // 列表清单接口：GET /api/suite/pet-assets
      let kind = reqUrl.searchParams.get('kind') || '';
      let file = reqUrl.searchParams.get('file') || '';
      if (isPetAssetSubpath) {
        const sub = pathname.slice('/api/suite/pet-assets/'.length).split('/');
        if (sub.length !== 2) {
          send(400, { ok: false, error: 'Invalid pet asset path' });
          return true;
        }
        kind = decodeURIComponent(sub[0] || '');
        file = decodeURIComponent(sub[1] || '');
      }

      if (!kind && !file) {
        const manifest = { sprites: {}, webm: {}, webmAlpha: {}, sounds: {} };
        for (const [k, spec] of Object.entries(PET_ASSET_MIME)) {
          const dir = path.join(realAssetsRoot, k);
          if (!fs.existsSync(dir)) continue;
          try {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
              if (!entry.isFile()) continue;
              const name = entry.name;
              if (!PET_ASSET_FILE_RE.test(name) || !name.toLowerCase().endsWith(spec.ext)) continue;
              const key = name.slice(0, -spec.ext.length);
              manifest[k][key] = `/api/suite/pet-assets/${k}/${encodeURIComponent(name)}`;
              if (k === 'webm') {
                manifest.webmAlpha[key] = `/api/suite/pet-assets/webm-alpha/${encodeURIComponent(name)}`;
              }
            }
          } catch {}
        }
        send(200, { ok: true, assets: manifest });
        return true;
      }

      const isWebmAlpha = kind === 'webm-alpha';
      const diskKind = isWebmAlpha ? 'webm' : kind;
      const spec = PET_ASSET_MIME[diskKind];
      if (!spec || !PET_ASSET_FILE_RE.test(file) || !file.toLowerCase().endsWith(spec.ext)) {
        send(400, { ok: false, error: 'Invalid pet asset type or filename' });
        return true;
      }
      const targetDir = path.resolve(realAssetsRoot, diskKind);
      const targetPath = path.resolve(targetDir, file);
      if (!targetPath.startsWith(targetDir + path.sep) || !fs.existsSync(targetPath)) {
        send(404, { ok: false, error: 'Pet asset not found' });
        return true;
      }
      let realFile;
      try {
        realFile = fs.realpathSync(targetPath);
      } catch {
        send(404, { ok: false, error: 'Pet asset not found' });
        return true;
      }
      const relCheck = path.relative(realAssetsRoot, realFile);
      if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
        send(403, { ok: false, error: 'Forbidden asset path' });
        return true;
      }

      const stat = fs.statSync(realFile);
      if (!stat.isFile()) {
        send(404, { ok: false, error: 'Pet asset not found' });
        return true;
      }

      const assetHeaders = {
        ...baseHeaders,
        'Content-Type': spec.mime,
        'Cache-Control': 'public, max-age=3600',
        'Accept-Ranges': 'bytes',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      };

      if (isWebmAlpha) {
        const alphaBuf = getExtractedWebmAlpha(realFile, stat);
        if (!alphaBuf) {
          send(404, { ok: false, error: 'WebM alpha track not available' });
          return true;
        }
        const rangeHeader = req.headers?.range;
        if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader) && alphaBuf.length > 0) {
          const [, rangeVal] = rangeHeader.split('=');
          const [startStr, endStr] = rangeVal.split('-');
          let start = startStr === '' ? Math.max(0, alphaBuf.length - parseInt(endStr, 10)) : parseInt(startStr, 10);
          let end = startStr === '' ? alphaBuf.length - 1 : (endStr === '' ? alphaBuf.length - 1 : parseInt(endStr, 10));
          if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= alphaBuf.length || end < start) {
            res.writeHead(416, { ...assetHeaders, 'Content-Range': `bytes */${alphaBuf.length}`, 'Content-Length': '0' });
            res.end();
            return true;
          }
          end = Math.min(end, alphaBuf.length - 1);
          const slice = alphaBuf.subarray(start, end + 1);
          res.writeHead(206, {
            ...assetHeaders,
            'Content-Range': `bytes ${start}-${end}/${alphaBuf.length}`,
            'Content-Length': String(slice.length),
          });
          if (req.method === 'HEAD') res.end();
          else res.end(slice);
          return true;
        }
        res.writeHead(200, { ...assetHeaders, 'Content-Length': String(alphaBuf.length) });
        if (req.method === 'HEAD') res.end();
        else res.end(alphaBuf);
        return true;
      }

      const rangeHeader = req.headers?.range;
      if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader) && stat.size > 0) {
        const [, rangeVal] = rangeHeader.split('=');
        const [startStr, endStr] = rangeVal.split('-');
        let start = startStr === '' ? Math.max(0, stat.size - parseInt(endStr, 10)) : parseInt(startStr, 10);
        let end = startStr === '' ? stat.size - 1 : (endStr === '' ? stat.size - 1 : parseInt(endStr, 10));
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= stat.size || end < start) {
          res.writeHead(416, { ...assetHeaders, 'Content-Range': `bytes */${stat.size}`, 'Content-Length': '0' });
          res.end();
          return true;
        }
        end = Math.min(end, stat.size - 1);
        res.writeHead(206, {
          ...assetHeaders,
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Content-Length': String(end - start + 1),
        });
        if (req.method === 'HEAD') {
          res.end();
          return true;
        }
        const stream = fs.createReadStream(realFile, { start, end });
        stream.on('error', () => {
          try { res.destroy(); } catch {}
        });
        stream.pipe(res);
        return true;
      }

      res.writeHead(200, { ...assetHeaders, 'Content-Length': String(stat.size) });
      if (req.method === 'HEAD') {
        res.end();
        return true;
      }
      const stream = fs.createReadStream(realFile);
      stream.on('error', () => {
        try { res.destroy(); } catch {}
      });
      stream.pipe(res);
      return true;
    }

    // 11. 套件主设置 /api/suite/settings
    if (req.method === 'GET') {
      send(200, { ok: true, settings: settings.readSettings() });
      return true;
    }
    if (req.method !== 'POST') {
      send(405, { ok: false, error: 'Method not allowed' });
      return true;
    }
    const patch = await readJsonBody(req, 16384, 'Settings');
    for (const key of Object.keys(patch)) {
      if (!(key in settings.defaults)) throw new Error('Unknown suite setting: ' + key);
    }
    const previous = settings.readSettings();
    settings.validate({ ...previous, ...patch });
    if (patch.api === false) {
      const modelApi = await loadOptionalEsm('../antigravity-model-switcher/core/api-handler.mjs');
      if (modelApi && modelApi.getActiveModelRequestCount() > 0) {
        throw new Error('请先完成或停止正在运行的 API 请求');
      }
    }
    if (patch.guardian !== undefined && !process.env.AGY_SUITE_TEST) {
      settings.writeSettings({ guardian: patch.guardian });
      try {
        if (process.platform === 'win32') {
          const script = path.join(settings.root, 'antigravity-claude-skin', 'tools', 'register-guardian.ps1');
          await run(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, ...(patch.guardian ? [] : ['-Disable'])],
            { windowsHide: true, timeout: 180000 }
          );
        } else {
          const platformUtils = loadOptionalCjs('../antigravity-claude-skin/tools/platform-utils.cjs');
          if (platformUtils) {
            platformUtils.registerGuardianService(settings.root, Boolean(patch.guardian));
          }
        }
      } catch (error) {
        settings.writeSettings({ guardian: previous.guardian });
        throw error;
      }
    }
    if (patch.reverseProxy !== undefined && !process.env.AGY_SUITE_TEST) {
      const proxyMod = await loadOptionalEsm('../antigravity-reverse-proxy/core/proxy-server.mjs');
      if (proxyMod) {
        try {
          await proxyMod.syncReverseProxyState(patch.reverseProxy);
        } catch (error) {
          settings.writeSettings({ reverseProxy: previous.reverseProxy });
          throw error;
        }
      }
    }
    const updated = settings.writeSettings(patch);
    if (patch.geminiPet === false) {
      stopMacDesktopPet();
      stopWinDesktopPet();
    } else if (patch.geminiPet === true) {
      syncDesktopPetRuntime();
    }
    send(200, { ok: true, settings: updated });
  } catch (error) {
    const code = Number.isInteger(error?.statusCode) ? error.statusCode : 400;
    send(code, { ok: false, error: error.message });
  }
  return true;
}
