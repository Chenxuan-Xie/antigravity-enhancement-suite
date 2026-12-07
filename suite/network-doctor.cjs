'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const tls = require('node:tls');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);
const { parseMacProxyOutput } = require('../antigravity-claude-skin/tools/native-proxy.cjs');

const ROOT_DIR = path.resolve(__dirname, '..');
const PROBE_TARGETS = Object.freeze([
  {
    id: 'cloudcodeTls',
    host: 'daily-cloudcode-pa.googleapis.com',
    port: 443,
    titleZh: 'CloudCode 核心 API 连通性',
    titleEn: 'CloudCode Core API TLS',
  },
  {
    id: 'geminiTls',
    host: 'generativelanguage.googleapis.com',
    port: 443,
    titleZh: 'Gemini API 连通性',
    titleEn: 'Gemini API TLS',
  },
]);

const DEFAULT_ATTEMPTS = 3;
const DEFAULT_TLS_TIMEOUT_MS = 2500;
const DEFAULT_LOCAL_HTTP_TIMEOUT_MS = 2200;
const DEFAULT_PROCESS_TIMEOUT_MS = 6000;

// Static PowerShell script for read-only inspection of language_server.exe & Antigravity.exe
// Security: ZERO CommandLine reading (never touches tokens/emails/proxy passwords in args),
// ZERO string interpolation (proxy host/port passed strictly via environment variables).
const STATIC_LS_INSPECT_PS = [
  "$ErrorActionPreference = 'SilentlyContinue';",
  '$lsList = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -like "language_server*.exe" });',
  '$agyList = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -ieq "Antigravity.exe" });',
  '$lsPids = @($lsList | ForEach-Object { [int]$_.ProcessId });',
  '$proxyHost = [string]$env:AGY_DOC_PROXY_HOST;',
  '$proxyPort = 0;',
  'if ($env:AGY_DOC_PROXY_PORT) { [int]::TryParse($env:AGY_DOC_PROXY_PORT, [ref]$proxyPort) | Out-Null; }',
  '$conns = @();',
  'if ($lsPids.Count -gt 0) {',
  '  $conns = @(Get-NetTCPConnection -OwningProcess $lsPids 2>$null);',
  '}',
  '$procItems = @();',
  'foreach ($p in $lsList) {',
  '  $pidInt = [int]$p.ProcessId;',
  '  $pConns = @($conns | Where-Object { [int]$_.OwningProcess -eq $pidInt });',
  '  $estab = @($pConns | Where-Object { $_.State -eq "Established" });',
  '  $proxyCount = 0;',
  '  $directHttpsCount = 0;',
  '  foreach ($c in $pConns) {',
  '    $rAddr = [string]$c.RemoteAddress;',
  '    $isLoop = ($rAddr -eq "127.0.0.1" -or $rAddr -eq "::1" -or $rAddr -eq "::ffff:127.0.0.1");',
  '    if ($proxyPort -gt 0 -and [int]$c.RemotePort -eq $proxyPort -and ($isLoop -or ($proxyHost -and $rAddr -eq $proxyHost))) {',
  '      $proxyCount++;',
  '    } elseif ([int]$c.RemotePort -eq 443 -and -not $isLoop -and $rAddr -ne "0.0.0.0" -and $rAddr -ne "::") {',
  '      $directHttpsCount++;',
  '    }',
  '  }',
  '  $wsMB = [math]::Round(([double]$p.WorkingSetSize) / 1MB, 1);',
  '  $privMB = [math]::Round(([double]$p.PrivatePageCount) / 1MB, 1);',
  '  $procItems += [pscustomobject]@{',
  '    pid = $pidInt;',
  '    name = [string]$p.Name;',
  '    memoryMB = $wsMB;',
  '    privateMemoryMB = $privMB;',
  '    threads = [int]$p.ThreadCount;',
  '    totalConnections = $pConns.Count;',
  '    establishedConnections = $estab.Count;',
  '    proxyConnections = $proxyCount;',
  '    directHttpsConnections = $directHttpsCount;',
  '  };',
  '}',
  '$agyMemMB = 0;',
  'foreach ($a in $agyList) { $agyMemMB += ([double]$a.WorkingSetSize) / 1MB; }',
  '$result = [pscustomobject]@{',
  '  languageServers = $procItems;',
  '  antigravityProcessCount = $agyList.Count;',
  '  antigravityTotalMemoryMB = [math]::Round($agyMemMB, 1);',
  '};',
  '$result | ConvertTo-Json -Depth 4 -Compress;',
].join('\n');

function redactSensitiveString(input) {
  if (typeof input !== 'string') return input;
  return input
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[jwt]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|GOCSPX-[A-Za-z0-9_-]{12,}|ya29\.[A-Za-z0-9._-]{12,}|gh[pousr]_[A-Za-z0-9]{16,})\b/g, '[key]')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [redacted]')
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|passwd|token)\s*[:=]\s*)[^\s,;'"&]+/gi, '$1[redacted]')
    .replace(/(https?:\/\/|socks5h?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi, '$1[redacted]@')
    .replace(/([A-Za-z]:\\Users\\)[^\\/\r\n"':*?<>|]{1,64}?(?=[\\/])/gi, '$1[user]')
    .replace(/([A-Za-z]:\\Users\\)(?!\[user\])[^\\/\s"']+/gi, '$1[user]')
    .replace(/(\/Users\/|\/home\/)[^/\r\n"':*?<>|]{1,64}?(?=\/)/g, '$1[user]')
    .replace(/(\/Users\/|\/home\/)(?!\[user\])[^/\s"']+/g, '$1[user]');
}

function deepRedact(value) {
  if (typeof value === 'string') return redactSensitiveString(value);
  if (Array.isArray(value)) return value.map(deepRedact);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (/email|apikey|api_key|secret|password|token|credential|authorization/i.test(k)) continue;
      out[k] = deepRedact(v);
    }
    return out;
  }
  return value;
}

function sanitizeProxyUrl(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  try {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(str) ? str : `http://${str}`;
    const u = new URL(withScheme);
    if (!['http:', 'https:', 'socks5:', 'socks5h:'].includes(u.protocol) || !u.hostname) {
      return '';
    }
    const portPart = u.port ? `:${u.port}` : '';
    const hostPart = u.hostname.includes(':') && !u.hostname.startsWith('[') ? `[${u.hostname}]` : u.hostname;
    return `${u.protocol}//${hostPart}${portPart}`;
  } catch {
    return '';
  }
}

function parseWindowsProxyRegistry(registryOutput = '') {
  const out = String(registryOutput || '');
  const enableMatch = /ProxyEnable\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i.exec(out);
  const serverMatch = /ProxyServer\s+REG_SZ\s+([^\r\n]+)/i.exec(out);
  const overrideMatch = /ProxyOverride\s+REG_SZ\s+([^\r\n]+)/i.exec(out);
  const pacMatch = /AutoConfigURL\s+REG_SZ\s+([^\r\n]+)/i.exec(out);

  const enabled = enableMatch ? parseInt(enableMatch[1], 16) === 1 : false;
  const rawServer = serverMatch ? serverMatch[1].trim() : '';
  const rawOverride = overrideMatch ? overrideMatch[1].trim() : '';
  const pacUrl = pacMatch ? sanitizeProxyUrl(pacMatch[1].trim()) : '';

  let selectedServer = '';
  const protocolMap = {};
  if (rawServer) {
    if (rawServer.includes('=')) {
      for (const part of rawServer.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0) continue;
        const proto = part.slice(0, idx).trim().toLowerCase();
        const val = part.slice(idx + 1).trim();
        if (!val) continue;
        const normalized = sanitizeProxyUrl(proto === 'socks' ? `socks5://${val}` : val);
        if (normalized) protocolMap[proto] = normalized;
      }
      selectedServer = protocolMap.https || protocolMap.http || protocolMap.socks || '';
    } else {
      selectedServer = sanitizeProxyUrl(rawServer);
    }
  }

  const overrideEntries = rawOverride
    ? rawOverride.split(';').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : [];
  const hasLoopbackBypass = overrideEntries.some((entry) =>
    entry === '<local>' || entry === 'localhost' || entry === '127.0.0.1' || entry === '127.*'
  );

  return {
    enabled,
    server: enabled ? selectedServer : '',
    configuredServer: selectedServer,
    protocolMap,
    overrideList: overrideEntries.slice(0, 20),
    hasLoopbackBypass,
    pacUrl,
  };
}

function checkTcpPort(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    let settled = false;
    const sock = net.createConnection({ host, port });
    const done = (ok, errorCode = '') => {
      if (settled) return;
      settled = true;
      try { sock.destroy(); } catch {}
      const latencyMs = Math.round(Number(process.hrtime.bigint() - start) / 1e6);
      resolve({ ok, latencyMs, errorCode });
    };
    sock.setTimeout(timeoutMs, () => done(false, 'ETIMEDOUT'));
    sock.once('connect', () => done(true, ''));
    sock.once('error', (err) => done(false, err?.code || 'ECONNERROR'));
  });
}

async function inspectSystemProxy(options = {}) {
  const env = options.env || process.env;
  let registryText = '';
  let registryQueried = false;

  let reg;
  if (typeof options.scutilOutput === 'string') {
    const mac = parseMacProxyOutput(options.scutilOutput);
    reg = {
      enabled: mac.enabled,
      server: sanitizeProxyUrl(mac.server),
      pacUrl: mac.pacUrl ? redactSensitiveString(mac.pacUrl) : '',
      override: mac.exceptions.join(';'),
      hasLoopbackBypass: mac.hasLoopbackBypass,
    };
    registryQueried = true;
  } else if (typeof options.registryOutput === 'string') {
    registryText = options.registryOutput;
    registryQueried = true;
    reg = parseWindowsProxyRegistry(registryText);
  } else if (process.platform === 'win32') {
    const runner = typeof options.execFileRunner === 'function' ? options.execFileRunner : execFileAsync;
    try {
      const res = await runner(
        'reg.exe',
        ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
        { windowsHide: true, encoding: 'utf8', timeout: 3000 }
      );
      registryText = typeof res === 'string' ? res : String(res?.stdout || '');
      registryQueried = true;
    } catch {
      registryQueried = false;
    }
    reg = parseWindowsProxyRegistry(registryText);
  } else if (process.platform === 'darwin') {
    const runner = typeof options.execFileRunner === 'function' ? options.execFileRunner : execFileAsync;
    let scutilText = '';
    try {
      const res = await runner('scutil', ['--proxy'], { encoding: 'utf8', timeout: 3000 });
      scutilText = typeof res === 'string' ? res : String(res?.stdout || '');
      registryQueried = true;
    } catch {
      registryQueried = false;
    }
    const mac = parseMacProxyOutput(scutilText);
    reg = {
      enabled: mac.enabled,
      server: sanitizeProxyUrl(mac.server),
      pacUrl: mac.pacUrl ? redactSensitiveString(mac.pacUrl) : '',
      override: mac.exceptions.join(';'),
      hasLoopbackBypass: mac.hasLoopbackBypass,
    };
  } else {
    reg = parseWindowsProxyRegistry('');
  }
  const envHttp = sanitizeProxyUrl(env.HTTP_PROXY || env.http_proxy || '');
  const envHttps = sanitizeProxyUrl(env.HTTPS_PROXY || env.https_proxy || '');
  const envAll = sanitizeProxyUrl(env.ALL_PROXY || env.all_proxy || '');
  const envNoProxy = String(env.NO_PROXY || env.no_proxy || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const effectiveProxyUrl = envHttps || envAll || envHttp || (reg.enabled ? reg.server : '');
  const source = (envHttps || envAll || envHttp)
    ? 'env'
    : (reg.enabled && reg.server ? 'registry' : (reg.pacUrl ? 'pac' : 'direct'));

  let proxyHost = '';
  let proxyPort = 0;
  let proxyProtocol = '';
  let proxyReachable = null;
  let proxyConnectMs = null;

  if (effectiveProxyUrl) {
    try {
      const u = new URL(effectiveProxyUrl);
      proxyHost = u.hostname;
      proxyPort = Number(u.port || (u.protocol === 'https:' ? 443 : u.protocol.startsWith('socks') ? 1080 : 80));
      proxyProtocol = u.protocol.replace(/:$/, '');
      const portChecker = typeof options.tcpProbe === 'function' ? options.tcpProbe : checkTcpPort;
      const tcpRes = await portChecker(proxyHost, proxyPort, 1500);
      proxyReachable = Boolean(tcpRes?.ok);
      proxyConnectMs = tcpRes?.ok ? Number(tcpRes.latencyMs || 0) : null;
    } catch {
      proxyReachable = false;
    }
  }

  const envHasLoopback = envNoProxy.some((item) =>
    ['localhost', '127.0.0.1', '::1'].includes(item.toLowerCase())
  );
  const loopbackBypassOk = !effectiveProxyUrl || reg.hasLoopbackBypass || envHasLoopback;

  const issues = [];
  let score = 15;
  let status = 'healthy';

  if (effectiveProxyUrl && proxyReachable === false) {
    score = 3;
    status = 'error';
    issues.push({
      severity: 'error',
      code: 'PROXY_PORT_UNREACHABLE',
      zh: `系统代理指向 ${effectiveProxyUrl}，但该端口当前未响应。请确认代理客户端已启动或关闭系统代理。`,
      en: `System proxy points to ${effectiveProxyUrl}, but the port is unreachable. Start your proxy client or disable system proxy.`,
    });
  } else if (effectiveProxyUrl && !loopbackBypassOk) {
    score = 11;
    status = 'warning';
    issues.push({
      severity: 'warning',
      code: 'MISSING_LOOPBACK_BYPASS',
      zh: '系统代理未排除本机回环地址（127.0.0.1 / localhost），建议在代理排除列表加入 localhost;127.0.0.1。',
      en: 'System proxy does not bypass localhost / 127.0.0.1. Add localhost;127.0.0.1 to your proxy bypass list.',
    });
  } else if (!effectiveProxyUrl && reg.pacUrl) {
    score = 12;
    status = 'warning';
    issues.push({
      severity: 'warning',
      code: 'PAC_MODE_DETECTED',
      zh: '检测到 PAC 自动代理脚本模式，部分底层 CLI / language_server 可能无法自动解析 PAC。',
      en: 'PAC auto-config proxy detected. Some CLI/language_server backends may not follow PAC scripts automatically.',
    });
  }

  const summary = effectiveProxyUrl
    ? {
        zh: proxyReachable
          ? `已启用代理 ${effectiveProxyUrl}（本机可达 ${proxyConnectMs}ms）`
          : `代理 ${effectiveProxyUrl} 不可达`,
        en: proxyReachable
          ? `Proxy active: ${effectiveProxyUrl} (reachable in ${proxyConnectMs}ms)`
          : `Proxy unreachable: ${effectiveProxyUrl}`,
      }
    : {
        zh: reg.pacUrl ? 'PAC 自动配置模式（无固定系统代理）' : '未启用系统代理（当前直连模式）',
        en: reg.pacUrl ? 'PAC auto-proxy mode (no static proxy)' : 'No system proxy (direct connection)',
      };

  return {
    id: 'systemProxy',
    status,
    score,
    maxScore: 15,
    title: { zh: '系统代理与环境变量', en: 'System Proxy & Env' },
    summary,
    metrics: {
      registryQueried,
      registryEnabled: reg.enabled,
      effectiveProxyUrl,
      source,
      proxyProtocol,
      proxyHost,
      proxyPort,
      proxyReachable,
      proxyConnectMs,
      loopbackBypassOk,
      pacDetected: Boolean(reg.pacUrl),
      envProxyConfigured: Boolean(envHttp || envHttps || envAll),
    },
    issues,
  };
}

function probeDirectTlsOnce(host, port = 443, timeoutMs = DEFAULT_TLS_TIMEOUT_MS) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    let settled = false;
    let socket = null;

    const finish = (ok, extra = {}) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket?.destroy(); } catch {}
      const latencyMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - start) / 1e6));
      resolve({
        ok,
        latencyMs: ok ? latencyMs : null,
        protocol: extra.protocol || '',
        errorCode: extra.errorCode || '',
      });
    };

    const timer = setTimeout(() => finish(false, { errorCode: 'ETIMEDOUT' }), timeoutMs);
    try {
      socket = tls.connect({
        host,
        port,
        servername: host,
        rejectUnauthorized: true,
      });
      socket.once('secureConnect', () => {
        const protocol = typeof socket.getProtocol === 'function' ? (socket.getProtocol() || '') : '';
        finish(true, { protocol });
      });
      socket.once('error', (err) => {
        finish(false, { errorCode: err?.code || 'TLS_ERROR' });
      });
    } catch (err) {
      finish(false, { errorCode: err?.code || 'TLS_INIT_ERROR' });
    }
  });
}

function establishSocks5Tunnel(proxyHost, proxyPort, targetHost, targetPort, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let stage = 0; // 0: greeting reply, 1: connect reply
    let buf = Buffer.alloc(0);
    const sock = net.createConnection({ host: proxyHost, port: proxyPort });

    const fail = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { sock.destroy(); } catch {}
      const err = new Error(code);
      err.code = code;
      reject(err);
    };

    const timer = setTimeout(() => fail('PROXY_TIMEOUT'), timeoutMs);

    sock.once('error', (err) => fail(err?.code || 'PROXY_ERROR'));
    sock.once('close', () => {
      if (!settled) fail('PROXY_CLOSED');
    });

    sock.once('connect', () => {
      // SOCKS5 greeting: VER=5, NMETHODS=1, METHOD=0 (no auth)
      sock.write(Buffer.from([0x05, 0x01, 0x00]));
    });

    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (stage === 0) {
        if (buf.length < 2) return;
        if (buf[0] !== 0x05 || buf[1] !== 0x00) {
          fail('SOCKS5_AUTH_REJECTED');
          return;
        }
        buf = buf.subarray(2);
        stage = 1;
        const hostBytes = Buffer.from(targetHost, 'utf8');
        if (hostBytes.length > 255) {
          fail('SOCKS5_HOST_TOO_LONG');
          return;
        }
        const req = Buffer.alloc(7 + hostBytes.length);
        req[0] = 0x05; // VER
        req[1] = 0x01; // CMD=CONNECT
        req[2] = 0x00; // RSV
        req[3] = 0x03; // ATYP=DOMAIN
        req[4] = hostBytes.length;
        hostBytes.copy(req, 5);
        req.writeUInt16BE(targetPort, 5 + hostBytes.length);
        sock.write(req);
      }
      if (stage === 1) {
        if (buf.length < 4) return;
        if (buf[0] !== 0x05 || buf[1] !== 0x00) {
          fail(`SOCKS5_REP_${buf[1]}`);
          return;
        }
        const atyp = buf[3];
        let needed = 4;
        if (atyp === 0x01) needed = 4 + 4 + 2;
        else if (atyp === 0x03) {
          if (buf.length < 5) return;
          needed = 5 + buf[4] + 2;
        } else if (atyp === 0x04) needed = 4 + 16 + 2;
        else {
          fail('SOCKS5_BAD_ATYP');
          return;
        }
        if (buf.length < needed) return;
        settled = true;
        clearTimeout(timer);
        sock.off('data', onData);
        resolve(sock);
      }
    };
    sock.on('data', onData);
  });
}

function probeProxyTlsOnce(host, port = 443, proxyUrlStr = '', timeoutMs = DEFAULT_TLS_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let proxyUrl;
    try {
      proxyUrl = new URL(proxyUrlStr);
    } catch {
      resolve({ ok: false, latencyMs: null, protocol: '', errorCode: 'INVALID_PROXY' });
      return;
    }

    const start = process.hrtime.bigint();
    let settled = false;
    let connectReq = null;
    let rawSock = null;
    let tlsSock = null;

    const finish = (ok, extra = {}) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { tlsSock?.destroy(); } catch {}
      try { rawSock?.destroy(); } catch {}
      try { connectReq?.destroy(); } catch {}
      const latencyMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - start) / 1e6));
      resolve({
        ok,
        latencyMs: ok ? latencyMs : null,
        protocol: extra.protocol || '',
        errorCode: extra.errorCode || '',
      });
    };

    const timer = setTimeout(() => finish(false, { errorCode: 'ETIMEDOUT' }), timeoutMs);
    const proxyHost = proxyUrl.hostname;
    const proxyPort = Number(proxyUrl.port || (proxyUrl.protocol.startsWith('socks') ? 1080 : 80));

    const upgradeToTls = (tunnelSocket) => {
      rawSock = tunnelSocket;
      try {
        tlsSock = tls.connect({
          socket: tunnelSocket,
          servername: host,
          rejectUnauthorized: true,
        });
        tlsSock.once('secureConnect', () => {
          const protocol = typeof tlsSock.getProtocol === 'function' ? (tlsSock.getProtocol() || '') : '';
          finish(true, { protocol });
        });
        tlsSock.once('error', (err) => {
          finish(false, { errorCode: err?.code || 'PROXY_TLS_ERROR' });
        });
      } catch (err) {
        finish(false, { errorCode: err?.code || 'PROXY_TLS_INIT_ERROR' });
      }
    };

    if (proxyUrl.protocol === 'socks5:' || proxyUrl.protocol === 'socks5h:') {
      establishSocks5Tunnel(proxyHost, proxyPort, host, port, timeoutMs)
        .then((sock) => {
          if (settled) {
            try { sock.destroy(); } catch {}
            return;
          }
          upgradeToTls(sock);
        })
        .catch((err) => finish(false, { errorCode: err?.code || 'SOCKS5_ERROR' }));
      return;
    }

    // HTTP CONNECT proxy tunnel
    try {
      connectReq = http.request({
        host: proxyHost,
        port: proxyPort,
        method: 'CONNECT',
        path: `${host}:${port}`,
        timeout: timeoutMs,
      });
      connectReq.once('connect', (res, socket) => {
        if (res.statusCode !== 200) {
          try { socket.destroy(); } catch {}
          finish(false, { errorCode: `PROXY_HTTP_${res.statusCode || 0}` });
          return;
        }
        upgradeToTls(socket);
      });
      connectReq.once('timeout', () => finish(false, { errorCode: 'PROXY_TIMEOUT' }));
      connectReq.once('error', (err) => finish(false, { errorCode: err?.code || 'PROXY_ERROR' }));
      connectReq.end();
    } catch (err) {
      finish(false, { errorCode: err?.code || 'PROXY_INIT_ERROR' });
    }
  });
}

async function runTlsSeries(host, port, mode, proxyUrl, options = {}) {
  const attempts = Math.max(1, Math.min(5, Number(options.attempts || DEFAULT_ATTEMPTS)));
  const timeoutMs = Number(options.tlsTimeoutMs || DEFAULT_TLS_TIMEOUT_MS);
  const probeFn = typeof options.tlsProbe === 'function'
    ? options.tlsProbe
    : (mode === 'proxy'
      ? (h, p) => probeProxyTlsOnce(h, p, proxyUrl, timeoutMs)
      : (h, p) => probeDirectTlsOnce(h, p, timeoutMs));

  const samples = [];
  for (let i = 1; i <= attempts; i++) {
    const res = await probeFn(host, port, { mode, proxyUrl, attempt: i, timeoutMs });
    samples.push({
      attempt: i,
      ok: Boolean(res?.ok),
      latencyMs: res?.ok && Number.isFinite(Number(res.latencyMs)) ? Math.round(Number(res.latencyMs)) : null,
      protocol: String(res?.protocol || ''),
      errorCode: res?.ok ? '' : String(res?.errorCode || 'FAILED'),
    });
    // 如果首探明确端口拒绝，仍按要求跑完或直接轻量完成；为了真实 3 次统计，仅在非超时失败时短间隔继续
  }

  const okLatencies = samples.filter((s) => s.ok && s.latencyMs !== null).map((s) => s.latencyMs);
  const successCount = okLatencies.length;
  const failCount = attempts - successCount;
  const lossRate = Math.round((failCount / attempts) * 100);
  const avgMs = successCount ? Math.round(okLatencies.reduce((a, b) => a + b, 0) / successCount) : null;
  const minMs = successCount ? Math.min(...okLatencies) : null;
  const maxMs = successCount ? Math.max(...okLatencies) : null;
  const protocol = samples.find((s) => s.protocol)?.protocol || '';
  const lastError = samples.find((s) => !s.ok)?.errorCode || '';

  return {
    mode,
    attempts,
    successCount,
    failCount,
    lossRate,
    avgMs,
    minMs,
    maxMs,
    protocol,
    lastError,
    samples,
  };
}

function scoreTlsEndpoint(directStats, proxyStats, hasProxy, maxScore) {
  // 有效线路：启用代理且代理可用优先看代理，否则取连通更好的路径
  let best = directStats;
  let activeRoute = 'direct';
  if (hasProxy && proxyStats) {
    if (proxyStats.successCount > 0 && (proxyStats.lossRate <= directStats.lossRate || directStats.successCount === 0)) {
      best = proxyStats;
      activeRoute = 'proxy';
    } else if (directStats.successCount === 0) {
      best = proxyStats;
      activeRoute = 'proxy';
    }
  }

  let score = 0;
  let status = 'error';
  if (best.successCount === 0) {
    score = 0;
    status = 'error';
  } else if (best.lossRate > 0) {
    score = Math.round(maxScore * (best.successCount / best.attempts) * 0.75);
    status = 'warning';
  } else if (best.avgMs !== null && best.avgMs <= 350) {
    score = maxScore;
    status = 'healthy';
  } else if (best.avgMs !== null && best.avgMs <= 900) {
    score = Math.round(maxScore * 0.85);
    status = 'healthy';
  } else {
    score = Math.round(maxScore * 0.65);
    status = 'warning';
  }

  return { score, status, activeRoute, best };
}

async function inspectTlsTarget(target, proxyDim, maxScore, options = {}) {
  const proxyUrl = proxyDim?.metrics?.effectiveProxyUrl || '';
  const hasProxy = Boolean(proxyUrl);
  const proxyReachable = proxyDim?.metrics?.proxyReachable !== false;

  const directPromise = runTlsSeries(target.host, target.port, 'direct', '', options);
  const proxyPromise = hasProxy
    ? (proxyReachable
      ? runTlsSeries(target.host, target.port, 'proxy', proxyUrl, options)
      : Promise.resolve({
          mode: 'proxy',
          attempts: Number(options.attempts || DEFAULT_ATTEMPTS),
          successCount: 0,
          failCount: Number(options.attempts || DEFAULT_ATTEMPTS),
          lossRate: 100,
          avgMs: null,
          minMs: null,
          maxMs: null,
          protocol: '',
          lastError: 'PROXY_PORT_UNREACHABLE',
          samples: Array.from({ length: Number(options.attempts || DEFAULT_ATTEMPTS) }, (_, idx) => ({
            attempt: idx + 1,
            ok: false,
            latencyMs: null,
            protocol: '',
            errorCode: 'PROXY_PORT_UNREACHABLE',
          })),
        }))
    : Promise.resolve(null);

  const [directStats, proxyStats] = await Promise.all([directPromise, proxyPromise]);
  const evaluated = scoreTlsEndpoint(directStats, proxyStats, hasProxy, maxScore);
  const issues = [];

  if (evaluated.best.successCount === 0) {
    issues.push({
      severity: 'error',
      code: `${target.id.toUpperCase()}_UNREACHABLE`,
      zh: hasProxy
        ? `直连与当前代理均无法握手 ${target.host}（100% 丢包），请检查代理节点可用性或地区支持。`
        : `无法直连 ${target.host}（100% 丢包），国内网络请开启系统代理后重试。`,
      en: hasProxy
        ? `Both direct and proxy TLS handshakes to ${target.host} failed (100% loss). Check your proxy node or region.`
        : `Direct TLS handshake to ${target.host} failed (100% loss). Enable a system proxy if required in your network.`,
    });
  } else if (evaluated.best.lossRate > 0) {
    issues.push({
      severity: 'warning',
      code: `${target.id.toUpperCase()}_PACKET_LOSS`,
      zh: `${target.host} 存在 ${evaluated.best.lossRate}% TLS 握手丢包，可能导致流式回复偶发中断。`,
      en: `${target.host} shows ${evaluated.best.lossRate}% TLS handshake loss, which may cause intermittent stream drops.`,
    });
  } else if (evaluated.best.avgMs !== null && evaluated.best.avgMs > 900) {
    issues.push({
      severity: 'warning',
      code: `${target.id.toUpperCase()}_HIGH_LATENCY`,
      zh: `${target.host} 握手延迟较高（平均 ${evaluated.best.avgMs}ms），建议切换更低延迟节点。`,
      en: `High TLS latency to ${target.host} (avg ${evaluated.best.avgMs}ms). Consider switching to a faster node.`,
    });
  }

  const routeLabelZh = evaluated.activeRoute === 'proxy' ? '代理' : '直连';
  const routeLabelEn = evaluated.activeRoute === 'proxy' ? 'Proxy' : 'Direct';
  const summary = evaluated.best.successCount > 0
    ? {
        zh: `${routeLabelZh}可用 · 平均 ${evaluated.best.avgMs}ms · 丢包 ${evaluated.best.lossRate}%`,
        en: `${routeLabelEn} OK · avg ${evaluated.best.avgMs}ms · loss ${evaluated.best.lossRate}%`,
      }
    : {
        zh: `3 次 TLS 握手全部失败（${evaluated.best.lastError || '超时'}）`,
        en: `All 3 TLS handshakes failed (${evaluated.best.lastError || 'timeout'})`,
      };

  return {
    id: target.id,
    status: evaluated.status,
    score: evaluated.score,
    maxScore,
    title: { zh: target.titleZh, en: target.titleEn },
    summary,
    metrics: {
      host: target.host,
      port: target.port,
      activeRoute: evaluated.activeRoute,
      direct: directStats,
      proxy: proxyStats,
    },
    issues,
  };
}

function localHttpGetJson(port, reqPath, timeoutMs = DEFAULT_LOCAL_HTTP_TIMEOUT_MS) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    let settled = false;
    const done = (payload) => {
      if (settled) return;
      settled = true;
      const latencyMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - start) / 1e6));
      resolve({ latencyMs, ...payload });
    };
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: reqPath,
      method: 'GET',
      timeout: timeoutMs,
    }, (res) => {
      const chunks = [];
      let total = 0;
      res.on('data', (c) => {
        if (total < 16384) {
          chunks.push(c.subarray(0, 16384 - total));
          total += c.length;
        }
      });
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch {}
        done({ ok: res.statusCode === 200, statusCode: res.statusCode || 0, json, errorCode: '' });
      });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('ETIMEDOUT'), { code: 'ETIMEDOUT' })));
    req.on('error', (err) => done({ ok: false, statusCode: 0, json: null, errorCode: err?.code || 'ECONNERROR' }));
    req.end();
  });
}

async function inspectDaemon19823(options = {}) {
  const port = Number(options.daemonPort || process.env.AGY_SWITCHER_PORT || 19823);
  const httpGet = typeof options.localHttpGet === 'function' ? options.localHttpGet : localHttpGetJson;
  const res = await httpGet(port, '/api/health', DEFAULT_LOCAL_HTTP_TIMEOUT_MS);

  const isSuiteDaemon = Boolean(res?.ok && res?.json?.ok && res?.json?.service === 'antigravity-account-switcher');
  const issues = [];
  let score = 0;
  let status = 'error';

  if (isSuiteDaemon) {
    score = 15;
    status = 'healthy';
  } else if (res?.statusCode > 0) {
    score = 4;
    status = 'error';
    issues.push({
      severity: 'error',
      code: 'DAEMON_PORT_CONFLICT',
      zh: `本机端口 ${port} 被非套件服务占用（HTTP ${res.statusCode}），增强套件功能可能无法正常通信。`,
      en: `Port ${port} is occupied by another service (HTTP ${res.statusCode}). Suite features may fail to connect.`,
    });
  } else {
    score = 0;
    status = 'error';
    issues.push({
      severity: 'error',
      code: 'DAEMON_OFFLINE',
      zh: `本机 127.0.0.1:${port} 守护进程未响应（${res?.errorCode || '未启动'}），请重新启动 Antigravity 增强套件。`,
      en: `Local daemon on 127.0.0.1:${port} is offline (${res?.errorCode || 'not running'}). Restart Antigravity Suite.`,
    });
  }

  return {
    id: 'daemon19823',
    status,
    score,
    maxScore: 15,
    title: { zh: '本机 19823 套件守护进程', en: 'Local Suite Daemon (:19823)' },
    summary: isSuiteDaemon
      ? {
          zh: `运行正常 · ${res.latencyMs}ms · PID ${res.json.pid || '-'}`,
          en: `Running · ${res.latencyMs}ms · PID ${res.json.pid || '-'}`,
        }
      : {
          zh: `未就绪（${res?.errorCode || `HTTP ${res?.statusCode || 0}`}）`,
          en: `Not ready (${res?.errorCode || `HTTP ${res?.statusCode || 0}`})`,
        },
    metrics: {
      port,
      reachable: isSuiteDaemon,
      latencyMs: isSuiteDaemon ? res.latencyMs : null,
      pid: isSuiteDaemon ? (Number(res.json.pid) || null) : null,
      inproc: isSuiteDaemon ? Boolean(res.json.inproc) : false,
      activeRequests: isSuiteDaemon ? (Number(res.json.activeRequests) || 0) : 0,
      errorCode: isSuiteDaemon ? '' : (res?.errorCode || `HTTP_${res?.statusCode || 0}`),
    },
    issues,
  };
}

function readSafeReverseProxyMeta(options = {}) {
  let enabled = false;
  let port = Number(options.reverseProxyPort || 19824);

  if (typeof options.reverseProxyEnabled === 'boolean') {
    enabled = options.reverseProxyEnabled;
  } else {
    try {
      const settingsFile = process.env.AGY_SUITE_SETTINGS_FILE || path.join(ROOT_DIR, 'data', 'suite-settings.json');
      if (fs.existsSync(settingsFile)) {
        const parsed = JSON.parse(fs.readFileSync(settingsFile, 'utf8').replace(/^\uFEFF/, ''));
        enabled = Boolean(parsed?.reverseProxy);
      }
    } catch {}
  }

  if (!options.reverseProxyPort) {
    try {
      const rpFile = process.env.AGY_REVERSE_PROXY_CONFIG_FILE
        || path.join(ROOT_DIR, 'antigravity-reverse-proxy', 'data', 'reverse-proxy.json');
      if (fs.existsSync(rpFile)) {
        const parsed = JSON.parse(fs.readFileSync(rpFile, 'utf8').replace(/^\uFEFF/, ''));
        const p = Number(parsed?.port);
        if (Number.isInteger(p) && p >= 1024 && p <= 65535 && p !== 19823) {
          port = p;
        }
      }
    } catch {}
  }

  // 安全约束：此处严禁读取或返回 apiKey / poolEmails
  return { enabled, port };
}

async function inspectReverseProxy19824(options = {}) {
  const meta = readSafeReverseProxyMeta(options);
  const httpGet = typeof options.localHttpGet === 'function' ? options.localHttpGet : localHttpGetJson;
  const res = await httpGet(meta.port, '/health', DEFAULT_LOCAL_HTTP_TIMEOUT_MS);
  const isReverseProxy = Boolean(res?.ok && res?.json?.ok && res?.json?.service === 'antigravity-reverse-proxy');

  const issues = [];
  let score = 10;
  let status = 'standby';
  let summary;

  if (isReverseProxy) {
    status = 'healthy';
    score = 10;
    const count = Number(res.json.selectedAccounts) || 0;
    summary = {
      zh: `运行中 · 端口 ${meta.port} · ${res.latencyMs}ms · 池内 ${count} 个账号`,
      en: `Running · port ${meta.port} · ${res.latencyMs}ms · ${count} pooled account(s)`,
    };
  } else if (!meta.enabled && !res?.statusCode) {
    status = 'standby';
    score = 10;
    summary = {
      zh: `已关闭（默认安全状态 · 端口 ${meta.port} 空闲）`,
      en: `Standby (default off · port ${meta.port} free)`,
    };
  } else if (meta.enabled && !isReverseProxy) {
    status = 'warning';
    score = 4;
    summary = {
      zh: `开关已启用但端口 ${meta.port} 未响应`,
      en: `Enabled in settings, but port ${meta.port} is not responding`,
    };
    issues.push({
      severity: 'warning',
      code: 'REVERSE_PROXY_NOT_LISTENING',
      zh: `本地反代开关处于开启状态，但 127.0.0.1:${meta.port} 未正常监听。请在控制中心检查端口冲突或重新切换反代开关。`,
      en: `Reverse proxy is enabled but 127.0.0.1:${meta.port} is not listening. Check port conflicts in Control Center.`,
    });
  } else {
    status = 'warning';
    score = 7;
    summary = {
      zh: `端口 ${meta.port} 被其他本地服务占用`,
      en: `Port ${meta.port} is in use by another local process`,
    };
    issues.push({
      severity: 'warning',
      code: 'REVERSE_PROXY_PORT_OCCUPIED',
      zh: `默认反代端口 ${meta.port} 当前被其他程序占用，如需启用反代请更换端口。`,
      en: `Default reverse proxy port ${meta.port} is occupied by another service. Choose another port if enabling proxy.`,
    });
  }

  return {
    id: 'reverseProxy19824',
    status,
    score,
    maxScore: 10,
    title: { zh: '本机 19824 反代网关', en: 'Local Reverse Proxy (:19824)' },
    summary,
    metrics: {
      port: meta.port,
      configuredEnabled: meta.enabled,
      listening: isReverseProxy,
      latencyMs: isReverseProxy ? res.latencyMs : null,
      selectedAccountsCount: isReverseProxy ? (Number(res.json.selectedAccounts) || 0) : 0,
    },
    issues,
  };
}

async function inspectLanguageServer(proxyDim, cloudcodeDim, options = {}) {
  let snapshot = null;
  let queryError = '';

  if (options.processSnapshot && typeof options.processSnapshot === 'object') {
    snapshot = options.processSnapshot;
  } else if (process.platform === 'win32') {
    const runner = typeof options.execFileRunner === 'function' ? options.execFileRunner : execFileAsync;
    try {
      const res = await runner(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', STATIC_LS_INSPECT_PS],
        {
          env: {
            ...process.env,
            AGY_DOC_PROXY_HOST: String(proxyDim?.metrics?.proxyHost || ''),
            AGY_DOC_PROXY_PORT: String(proxyDim?.metrics?.proxyPort || ''),
          },
          windowsHide: true,
          timeout: DEFAULT_PROCESS_TIMEOUT_MS,
          encoding: 'utf8',
        }
      );
      const rawOut = (typeof res === 'string' ? res : String(res?.stdout || '')).trim();
      if (rawOut) {
        snapshot = JSON.parse(rawOut);
      }
    } catch (err) {
      queryError = err?.code || 'PS_QUERY_FAILED';
    }
  } else if (process.platform === 'darwin') {
    const runner = typeof options.execFileRunner === 'function' ? options.execFileRunner : execFileAsync;
    try {
      const psRes = await runner('ps', ['-axo', 'pid=,rss=,comm='], {
        timeout: DEFAULT_PROCESS_TIMEOUT_MS,
        encoding: 'utf8',
      });
      const psOut = typeof psRes === 'string' ? psRes : String(psRes?.stdout || '');
      const lsList = [];
      let agyCount = 0;
      let agyRssKb = 0;
      for (const line of psOut.split(/\r?\n/)) {
        const m = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(line);
        if (!m) continue;
        const pid = Number(m[1]);
        const rssKb = Number(m[2]) || 0;
        const comm = m[3].trim();
        const base = path.basename(comm);
        if (/^language_server(?:_[a-z0-9_]+)?$/i.test(base)) {
          const mb = Math.round((rssKb / 1024) * 10) / 10;
          lsList.push({
            pid,
            name: base,
            memoryMB: mb,
            privateMemoryMB: mb,
            threads: 0,
            totalConnections: 0,
            establishedConnections: 0,
            proxyConnections: 0,
            directHttpsConnections: 0,
          });
        } else if (/(?:^|\/)(?:Google\s+)?Antigravity\.app\/Contents\/(?:MacOS|Frameworks)\//i.test(comm) || /^Antigravity(?:\s+Helper.*)?$/i.test(base)) {
          agyCount += 1;
          agyRssKb += rssKb;
        }
      }
      if (lsList.length > 0) {
        const proxyHost = String(proxyDim?.metrics?.proxyHost || '').toLowerCase();
        const proxyPort = Number(proxyDim?.metrics?.proxyPort || 0);
        try {
          const lsofRes = await runner(
            'lsof',
            ['-nP', '-a', '-p', lsList.map((p) => p.pid).join(','), '-iTCP'],
            { timeout: DEFAULT_PROCESS_TIMEOUT_MS, encoding: 'utf8' }
          );
          const lsofOut = typeof lsofRes === 'string' ? lsofRes : String(lsofRes?.stdout || '');
          const byPid = new Map(lsList.map((p) => [p.pid, p]));
          for (const line of lsofOut.split(/\r?\n/)) {
            const lm = /^\S+\s+(\d+)\s+.*\sTCP\s+\S+->(\S+?):(\d+)\s+\((\w+)\)/i.exec(line);
            if (!lm) continue;
            const entry = byPid.get(Number(lm[1]));
            if (!entry) continue;
            const remoteHost = lm[2].replace(/^\[|\]$/g, '').toLowerCase();
            const remotePort = Number(lm[3]);
            const state = lm[4].toUpperCase();
            entry.totalConnections += 1;
            if (state === 'ESTABLISHED') entry.establishedConnections += 1;
            if (proxyPort > 0 && remotePort === proxyPort && (!proxyHost || remoteHost === proxyHost || (proxyHost === 'localhost' && remoteHost === '127.0.0.1'))) {
              entry.proxyConnections += 1;
            } else if (remotePort === 443 && !['127.0.0.1', '::1', 'localhost'].includes(remoteHost)) {
              entry.directHttpsConnections += 1;
            }
          }
        } catch {}
      }
      snapshot = {
        languageServers: lsList,
        antigravityProcessCount: agyCount,
        antigravityTotalMemoryMB: Math.round((agyRssKb / 1024) * 10) / 10,
      };
    } catch (err) {
      queryError = err?.code || 'MAC_PS_QUERY_FAILED';
    }
  } else {
    snapshot = { languageServers: [], antigravityProcessCount: 0, antigravityTotalMemoryMB: 0 };
  }

  const rawList = Array.isArray(snapshot?.languageServers)
    ? snapshot.languageServers
    : (snapshot?.languageServers ? [snapshot.languageServers] : []);

  const processes = rawList.map((p) => ({
    pid: Number(p.pid) || 0,
    name: redactSensitiveString(String(p.name || 'language_server.exe')),
    memoryMB: Math.round((Number(p.memoryMB) || 0) * 10) / 10,
    privateMemoryMB: Math.round((Number(p.privateMemoryMB) || 0) * 10) / 10,
    threads: Number(p.threads) || 0,
    totalConnections: Number(p.totalConnections) || 0,
    establishedConnections: Number(p.establishedConnections) || 0,
    proxyConnections: Number(p.proxyConnections) || 0,
    directHttpsConnections: Number(p.directHttpsConnections) || 0,
  }));

  const count = processes.length;
  const totalMemoryMB = Math.round(processes.reduce((s, p) => s + p.memoryMB, 0) * 10) / 10;
  const peakMemoryMB = processes.reduce((m, p) => Math.max(m, p.memoryMB), 0);
  const totalConnections = processes.reduce((s, p) => s + p.totalConnections, 0);
  const proxyConnections = processes.reduce((s, p) => s + p.proxyConnections, 0);
  const directHttpsConnections = processes.reduce((s, p) => s + p.directHttpsConnections, 0);
  const agyCount = Number(snapshot?.antigravityProcessCount) || 0;
  const agyTotalMemoryMB = Math.round((Number(snapshot?.antigravityTotalMemoryMB) || 0) * 10) / 10;

  const issues = [];
  let score = 15;
  let status = 'healthy';

  if (queryError) {
    score = 8;
    status = 'warning';
    issues.push({
      severity: 'warning',
      code: 'LS_QUERY_FAILED',
      zh: '无法读取系统进程与连接快照（可能受终端策略限制）。',
      en: 'Unable to read system process/connection snapshot.',
    });
  } else if (count === 0) {
    score = 10;
    status = 'warning';
    issues.push({
      severity: 'warning',
      code: 'LS_NOT_RUNNING',
      zh: '当前未检测到运行中的 language_server.exe 进程（若刚启动 Antigravity 请稍等几秒重试）。',
      en: 'No running language_server.exe process detected (retry in a few seconds if Antigravity just started).',
    });
  } else {
    if (peakMemoryMB >= 4096 || totalMemoryMB >= 6144) {
      score -= 8;
      status = 'error';
      issues.push({
        severity: 'error',
        code: 'LS_MEMORY_CRITICAL',
        zh: `检测到 language_server.exe 内存占用过高（总计 ${totalMemoryMB} MB，峰值 ${peakMemoryMB} MB），建议重启 Antigravity 并配置 .antigravityignore 排除大目录。`,
        en: `High language_server.exe memory usage (total ${totalMemoryMB} MB, peak ${peakMemoryMB} MB). Restart Antigravity and check .antigravityignore.`,
      });
    } else if (peakMemoryMB >= 2048 || totalMemoryMB >= 3072) {
      score -= 4;
      status = 'warning';
      issues.push({
        severity: 'warning',
        code: 'LS_MEMORY_ELEVATED',
        zh: `language_server.exe 内存占用偏高（总计 ${totalMemoryMB} MB），长会话或大仓库建议适时清理或重启。`,
        en: `Elevated language_server.exe memory usage (total ${totalMemoryMB} MB). Consider restarting for long sessions.`,
      });
    }

    const proxyActive = Boolean(proxyDim?.metrics?.effectiveProxyUrl && proxyDim?.metrics?.proxyReachable);
    const directBlocked = cloudcodeDim?.metrics?.direct?.successCount === 0;
    const proxyWorks = (cloudcodeDim?.metrics?.proxy?.successCount || 0) > 0;
    if (proxyActive && directBlocked && proxyWorks && proxyConnections === 0 && directHttpsConnections > 0) {
      score = Math.max(4, score - 5);
      if (status === 'healthy') status = 'warning';
      issues.push({
        severity: 'warning',
        code: 'LS_BYPASSING_SYSTEM_PROXY',
        zh: '检测到 language_server.exe 正在尝试直连 443 而未走系统代理（代理连接数为 0）。请退出后通过「增强套件桌面快捷方式」重新启动以注入代理环境变量。',
        en: 'language_server.exe appears to connect directly on port 443 instead of the system proxy (0 proxy connections). Restart via the Enhancement Suite shortcut to inject proxy env vars.',
      });
    }
  }

  const summary = count > 0
    ? {
        zh: `${count} 个实例 · 内存 ${totalMemoryMB} MB · 代理连接 ${proxyConnections} / 总连接 ${totalConnections}`,
        en: `${count} instance(s) · ${totalMemoryMB} MB RAM · ${proxyConnections} proxy / ${totalConnections} total conns`,
      }
    : {
        zh: queryError ? '进程快照读取受限' : '未检测到运行中的 language_server.exe',
        en: queryError ? 'Process snapshot unavailable' : 'language_server.exe not running',
      };

  return {
    id: 'languageServer',
    status,
    score: Math.max(0, score),
    maxScore: 15,
    title: { zh: 'language_server 进程体检', en: 'language_server.exe Health' },
    summary,
    metrics: {
      processCount: count,
      totalMemoryMB,
      peakMemoryMB,
      totalConnections,
      proxyConnections,
      directHttpsConnections,
      antigravityProcessCount: agyCount,
      antigravityTotalMemoryMB: agyTotalMemoryMB,
      processes: processes.slice(0, 8),
    },
    issues,
  };
}

function buildRecommendations(dimensions) {
  const recs = [];
  const seenCodes = new Set();

  for (const dim of dimensions) {
    for (const issue of dim.issues || []) {
      if (seenCodes.has(issue.code)) continue;
      seenCodes.add(issue.code);
      recs.push({
        severity: issue.severity,
        code: issue.code,
        dimension: dim.id,
        zh: issue.zh,
        en: issue.en,
      });
    }
  }

  const proxyDim = dimensions.find((d) => d.id === 'systemProxy');
  const ccDim = dimensions.find((d) => d.id === 'cloudcodeTls');
  const gemDim = dimensions.find((d) => d.id === 'geminiTls');

  // 智能补充组合洞察：直连不通但代理顺畅时给予清晰正向确认
  if (
    proxyDim?.metrics?.effectiveProxyUrl &&
    ccDim?.metrics?.direct?.successCount === 0 &&
    (ccDim?.metrics?.proxy?.successCount || 0) > 0 &&
    !seenCodes.has('LS_BYPASSING_SYSTEM_PROXY')
  ) {
    recs.push({
      severity: 'info',
      code: 'PROXY_ROUTE_HEALTHY',
      dimension: 'cloudcodeTls',
      zh: `当前环境直连 Google 受阻，但系统代理线路正常（CloudCode 平均 ${ccDim.metrics.proxy.avgMs}ms）。请保持代理开启，并优先从增强套件快捷方式启动 Antigravity。`,
      en: `Direct access to Google is blocked, but your system proxy route is healthy (CloudCode avg ${ccDim.metrics.proxy.avgMs}ms). Keep the proxy running and launch via the Suite shortcut.`,
    });
  }

  // 若两者皆不可达，补充地区与防火墙排查提示
  if (ccDim?.status === 'error' && gemDim?.status === 'error') {
    recs.push({
      severity: 'error',
      code: 'BOTH_GOOGLE_ENDPOINTS_DOWN',
      dimension: 'cloudcodeTls',
      zh: '两大 Google API 端点均不可达，请优先检查：① 代理软件是否开启「系统代理」或 TUN；② 节点是否支持 Google / Antigravity 地区；③ 本机防火墙是否放行 Node 与 language_server。',
      en: 'Both Google API endpoints failed TLS handshake. Verify: (1) proxy client system proxy/TUN is on; (2) node region supports Antigravity; (3) local firewall allows Node & language_server.',
    });
  }

  if (recs.length === 0) {
    recs.push({
      severity: 'healthy',
      code: 'ALL_HEALTHY',
      dimension: 'overall',
      zh: '全部 6 项网络、代理与进程指标均处于健康状态，无需额外干预！',
      en: 'All 6 network, proxy, and process checks are healthy. No action needed!',
    });
  }

  const order = { error: 0, warning: 1, info: 2, healthy: 3 };
  recs.sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9));
  return recs;
}

function resolveGrade(score) {
  if (score >= 90) return { id: 'excellent', zh: '极佳', en: 'Excellent' };
  if (score >= 75) return { id: 'good', zh: '良好', en: 'Good' };
  if (score >= 50) return { id: 'fair', zh: '需关注', en: 'Fair' };
  return { id: 'poor', zh: '异常', en: 'Poor' };
}

function formatTlsLine(stats, label) {
  if (!stats) return `${label}: N/A`;
  if (stats.successCount === 0) {
    return `${label}: FAIL (${stats.lossRate}% loss, ${stats.lastError || 'timeout'})`;
  }
  return `${label}: avg ${stats.avgMs}ms (min ${stats.minMs}ms / max ${stats.maxMs}ms, loss ${stats.lossRate}%${stats.protocol ? `, ${stats.protocol}` : ''})`;
}

function formatPlainTextReport(report, lang = 'zh') {
  const isEn = lang === 'en';
  const lines = [];
  lines.push(isEn
    ? `=== Antigravity Network & Proxy Doctor Report (Redacted) ===`
    : `=== Antigravity 网络与代理体检报告（已自动脱敏） ===`);
  lines.push(isEn
    ? `Checked At: ${report.checkedAt} | Duration: ${report.durationMs}ms | Score: ${report.score}/100 (${report.grade.en})`
    : `检测时间: ${report.checkedAt} | 耗时: ${report.durationMs}ms | 健康评分: ${report.score}/100 (${report.grade.zh})`);
  lines.push('');

  for (const dim of report.dimensions || []) {
    const badge = dim.status.toUpperCase();
    const title = isEn ? dim.title.en : dim.title.zh;
    const summary = isEn ? dim.summary.en : dim.summary.zh;
    lines.push(`[${badge}] ${title} (${dim.score}/${dim.maxScore}): ${summary}`);
    if (dim.id === 'cloudcodeTls' || dim.id === 'geminiTls') {
      lines.push(`  - ${formatTlsLine(dim.metrics.direct, isEn ? 'Direct' : '直连')}`);
      if (dim.metrics.proxy) {
        lines.push(`  - ${formatTlsLine(dim.metrics.proxy, isEn ? 'System Proxy' : '系统代理')}`);
      }
    }
  }

  lines.push('');
  lines.push(isEn ? 'Recommendations:' : '排查建议:');
  for (const rec of report.recommendations || []) {
    lines.push(`- [${rec.severity.toUpperCase()}] ${isEn ? rec.en : rec.zh}`);
  }
  lines.push('');
  lines.push(isEn
    ? 'Privacy Note: No emails, OAuth tokens, API keys, or proxy credentials are included.'
    : '隐私说明：本报告已自动脱敏，不包含任何账号邮箱、OAuth 凭据、API Key 或代理密码。');

  return redactSensitiveString(lines.join('\n'));
}

async function runDiagnostics(options = {}) {
  const startHr = process.hrtime.bigint();
  const checkedAt = new Date().toISOString();

  // 第 1 步：先并行检测系统代理、19823 守护进程与 19824 反代状态
  const [proxyDim, daemonDim, reverseProxyDim] = await Promise.all([
    inspectSystemProxy(options),
    inspectDaemon19823(options),
    inspectReverseProxy19824(options),
  ]);

  // 第 2 步：基于检测到的代理配置，并发执行两大 Google API 的 3 次直连 vs 代理 TLS 握手探测，以及 language_server.exe 进程快照
  const [cloudcodeDim, geminiDim, lsDimRaw] = await Promise.all([
    inspectTlsTarget(PROBE_TARGETS[0], proxyDim, 25, options),
    inspectTlsTarget(PROBE_TARGETS[1], proxyDim, 20, options),
    inspectLanguageServer(proxyDim, null, options),
  ]);

  // 结合 CloudCode 探测结果补充检测 language_server 是否绕过系统代理
  const lsDim = lsDimRaw;
  const proxyActive = Boolean(proxyDim?.metrics?.effectiveProxyUrl && proxyDim?.metrics?.proxyReachable);
  const directBlocked = cloudcodeDim?.metrics?.direct?.successCount === 0;
  const proxyWorks = (cloudcodeDim?.metrics?.proxy?.successCount || 0) > 0;
  if (
    lsDim.metrics.processCount > 0 &&
    proxyActive &&
    directBlocked &&
    proxyWorks &&
    lsDim.metrics.proxyConnections === 0 &&
    lsDim.metrics.directHttpsConnections > 0 &&
    !lsDim.issues.some((i) => i.code === 'LS_BYPASSING_SYSTEM_PROXY')
  ) {
    lsDim.score = Math.max(4, lsDim.score - 5);
    if (lsDim.status === 'healthy') lsDim.status = 'warning';
    lsDim.issues.push({
      severity: 'warning',
      code: 'LS_BYPASSING_SYSTEM_PROXY',
      zh: '检测到 language_server.exe 正在尝试直连 443 而未走系统代理（代理连接数为 0）。请退出后通过「增强套件桌面快捷方式」重新启动以注入代理环境变量。',
      en: 'language_server.exe appears to connect directly on port 443 instead of the system proxy (0 proxy connections). Restart via the Enhancement Suite shortcut to inject proxy env vars.',
    });
  }

  const dimensions = [
    proxyDim,
    cloudcodeDim,
    geminiDim,
    daemonDim,
    reverseProxyDim,
    lsDim,
  ];

  const totalScore = Math.max(0, Math.min(100, dimensions.reduce((sum, d) => sum + (Number(d.score) || 0), 0)));
  const grade = resolveGrade(totalScore);
  const recommendations = buildRecommendations(dimensions);
  const durationMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startHr) / 1e6));

  const rawReport = {
    version: 1,
    checkedAt,
    durationMs,
    score: totalScore,
    grade,
    dimensions,
    recommendations,
  };

  // 全量深度脱敏后再生成可复制纯文本报告
  const sanitized = deepRedact(rawReport);
  sanitized.plainText = {
    zh: formatPlainTextReport(sanitized, 'zh'),
    en: formatPlainTextReport(sanitized, 'en'),
  };

  return sanitized;
}

module.exports = {
  PROBE_TARGETS,
  STATIC_LS_INSPECT_PS,
  redactSensitiveString,
  deepRedact,
  sanitizeProxyUrl,
  parseWindowsProxyRegistry,
  checkTcpPort,
  inspectSystemProxy,
  probeDirectTlsOnce,
  probeProxyTlsOnce,
  runTlsSeries,
  inspectDaemon19823,
  inspectReverseProxy19824,
  inspectLanguageServer,
  buildRecommendations,
  formatPlainTextReport,
  runDiagnostics,
};
