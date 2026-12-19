'use strict';
const { execFileSync } = require('node:child_process');

function normalizeProxy(value) {
  if (!value) return '';
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : 'http://' + value);
    return ['http:', 'https:', 'socks5:', 'socks5h:'].includes(url.protocol) && url.hostname ? url.href : '';
  } catch {
    return '';
  }
}

function loopbackBypass(existing = '') {
  return [...new Set([...existing.split(';').map((value) => value.trim()).filter(Boolean), 'localhost', '127.0.0.1', '[::1]'])].join(';');
}

/**
 * 解析 macOS `scutil --proxy` 输出，提取 HTTP / HTTPS / SOCKS 代理、PAC 与绕过列表。
 */
function parseMacProxyOutput(scutilText = '') {
  const text = String(scutilText || '');
  const getVal = (key) => {
    const m = new RegExp(`^\\s*${key}\\s*:\\s*(.+)$`, 'm').exec(text);
    return m ? m[1].trim() : '';
  };
  const isEnabled = (key) => getVal(key) === '1';

  const httpEnabled = isEnabled('HTTPEnable');
  const httpHost = getVal('HTTPProxy');
  const httpPort = getVal('HTTPPort');
  const httpUrl = httpEnabled && httpHost ? normalizeProxy(`http://${httpHost}${httpPort ? `:${httpPort}` : ''}`) : '';

  const httpsEnabled = isEnabled('HTTPSEnable');
  const httpsHost = getVal('HTTPSProxy');
  const httpsPort = getVal('HTTPSPort');
  // Chromium / Node HTTPS 代理隧道默认通过 HTTP CONNECT 连接本地代理端口
  const httpsUrl = httpsEnabled && httpsHost ? normalizeProxy(`http://${httpsHost}${httpsPort ? `:${httpsPort}` : ''}`) : '';

  const socksEnabled = isEnabled('SOCKSEnable');
  const socksHost = getVal('SOCKSProxy');
  const socksPort = getVal('SOCKSPort');
  const socksUrl = socksEnabled && socksHost ? normalizeProxy(`socks5://${socksHost}${socksPort ? `:${socksPort}` : ''}`) : '';

  const pacEnabled = isEnabled('ProxyAutoConfigEnable');
  const pacUrl = pacEnabled ? getVal('ProxyAutoConfigURLString') : '';

  const exceptions = [];
  const exBlock = /ExceptionsList\s*:\s*<array>\s*\{([\s\S]*?)\}/i.exec(text);
  if (exBlock) {
    for (const line of exBlock[1].split(/\r?\n/)) {
      const m = /^\s*\d+\s*:\s*(.+)$/.exec(line);
      if (m && m[1].trim()) exceptions.push(m[1].trim());
    }
  }
  const hasLoopbackBypass = exceptions.some((item) => {
    const low = item.toLowerCase();
    return low === 'localhost' || low === '127.0.0.1' || low === '::1' || low === '<local>' || low === '*.local' || low === '127.0.0.0/8';
  });

  const enabled = Boolean(httpUrl || httpsUrl || socksUrl);
  const server = httpsUrl || httpUrl || socksUrl || '';
  return {
    enabled,
    httpUrl,
    httpsUrl,
    socksUrl,
    server,
    pacUrl,
    exceptions,
    hasLoopbackBypass,
  };
}

function macProxyEnvironment(env, scutilText = '') {
  const result = {};
  const parsed = parseMacProxyOutput(scutilText);
  for (const [protocol, key] of [['http', 'HTTP_PROXY'], ['https', 'HTTPS_PROXY']]) {
    const explicit = env[key] || env[key.toLowerCase()] || env.ALL_PROXY || env.all_proxy;
    const fallback = protocol === 'https'
      ? (parsed.httpsUrl || parsed.httpUrl || parsed.socksUrl)
      : (parsed.httpUrl || parsed.httpsUrl || parsed.socksUrl);
    const value = normalizeProxy(explicit || fallback);
    if (value) result[key] = value;
  }
  if (Object.keys(result).length) {
    const entries = (env.NO_PROXY || env.no_proxy || '').split(',').map((value) => value.trim()).filter(Boolean);
    result.NO_PROXY = [...new Set([...entries, 'localhost', '127.0.0.1', '::1'])].join(',');
  }
  return result;
}

function proxyEnvironment(env, registry = '') {
  const result = {};
  const enabled = /ProxyEnable\s+REG_DWORD\s+0x1\b/i.test(registry);
  const server = enabled ? (/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i.exec(registry)?.[1] || '').trim() : '';
  const perProtocol = Object.fromEntries(server.split(';').filter((item) => item.includes('=')).map((item) => item.trim().split('=')));
  for (const [protocol, key] of [['http', 'HTTP_PROXY'], ['https', 'HTTPS_PROXY']]) {
    const explicit = env[key] || env[key.toLowerCase()] || env.ALL_PROXY || env.all_proxy;
    const fallback = server.includes('=') ? (perProtocol[protocol] || perProtocol.http || '') : server;
    const value = normalizeProxy(explicit || fallback);
    if (value) result[key] = value;
  }
  if (Object.keys(result).length) {
    const entries = (env.NO_PROXY || env.no_proxy || '').split(',').map((value) => value.trim()).filter(Boolean);
    result.NO_PROXY = [...new Set([...entries, 'localhost', '127.0.0.1', '::1'])].join(',');
  }
  return result;
}

function getProxyEnvironment(env = process.env) {
  if (process.platform === 'win32') {
    let registry = '';
    try {
      registry = execFileSync(
        'reg.exe',
        ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
        { encoding: 'utf8', windowsHide: true, timeout: 3000 }
      );
    } catch {}
    return proxyEnvironment(env, registry);
  }
  if (process.platform === 'darwin') {
    let scutilOut = '';
    try {
      scutilOut = execFileSync('scutil', ['--proxy'], {
        encoding: 'utf8',
        timeout: 3000,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {}
    return macProxyEnvironment(env, scutilOut);
  }
  return proxyEnvironment(env, '');
}

function languageServerProxy(source, environment) {
  if (environment && !Object.keys(environment).length) return { code: source, compatible: true, changed: false };
  const expression = environment ? JSON.stringify(environment) : 'require(' + JSON.stringify(__filename) + ').getProxyEnvironment()';
  let matched = 0;
  const code = source.replace(/\bconst\s+env\s*=\s*\{[^;\r\n]*\b(?:shellEnvSync|loginShellEnv)\b[^;\r\n]*\};/g, (match) => {
    matched++;
    return match + '\nObject.assign(env, ' + expression + ');';
  });
  return { code: matched === 1 ? code : source, compatible: matched === 1, changed: matched === 1 };
}

module.exports = {
  normalizeProxy,
  parseMacProxyOutput,
  macProxyEnvironment,
  proxyEnvironment,
  getProxyEnvironment,
  languageServerProxy,
  loopbackBypass,
};
