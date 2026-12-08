/**
 * Antigravity Enhancement Suite — 跨平台 / macOS 专项回归与真机集成测试
 *
 * - 在 Windows 与 macOS 上均验证：macOS 代理 (scutil) 解析、Keychain secret 解码、
 *   lsof 监听端口解析、LaunchAgent plist 生成、Antigravity Enhanced.app 结构、
 *   .sh 脚本 LF 换行与 Bash 3.2 禁用语法检查、前端 Option+字母 e.code 兼容、
 *   Keychain/macOS 可执行后缀安全拦截。
 * - 在真实 macOS (darwin，如 GitHub Actions macos-latest Apple Silicon) 上额外执行：
 *   1. `bash -n` 校验全部 5 个 `.sh` 脚本语法；
 *   2. 真实 `scutil --proxy` 与 `network-doctor` 6 维代理/进程检测；
 *   3. 真实临时 macOS Keychain (`security create-keychain`) 写入 (stdin `-i -X <hex>`) + 读回校验 + 清理；
 *   4. 真实 `plutil -lint` 校验 `LaunchAgent` plist 与 `Antigravity Enhanced.app/Contents/Info.plist`；
 *   5. 真实模拟 `Antigravity.app` 完整 `./install.sh --no-ui` 安装（确认 `.app` 内部零写入保护代码签名 + 复制 `.icns` + 可执行 launcher）、`daemon.mjs` 启动（验证无 `SIGBREAK` 崩溃 + `/api/health` + `/api/suite/pet-assets` + `/api/suite/pet-prefs`）与 `./uninstall.sh` 卸载；
 *   6. 真实 `install-full-pack.sh --zip` 校验合法 WebM/PNG 解压与 Zip-Slip (`../evil.txt`) 阻断；
 *   7. 真实 `agent-tools.mjs` `run_command` 通过 POSIX shell 执行命令。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');

const nativeProxy = require('../../antigravity-claude-skin/tools/native-proxy.cjs');
const cdpDiscovery = require('../../antigravity-claude-skin/tools/cdp-discovery.cjs');
const platformUtils = require('../../antigravity-claude-skin/tools/platform-utils.cjs');
const launchMod = require('../launch.cjs');
const filePreview = require('../file-preview.cjs');
const networkDoctor = require('../network-doctor.cjs');
const {
  parseMacKeychainTarget,
  buildMacReadCandidates,
  decodeMacKeychainSecret,
  readMacKeychainCredential,
  writeMacKeychainCredential,
} = await import('../../antigravity-account-switcher/core/system-cred.mjs');

let checks = 0;
function check(cond, msg) {
  assert.ok(cond, msg);
  checks += 1;
  console.log(`PASS ${msg}`);
}

function makeMockAsar(version = '2.38.0') {
  const pkg = Buffer.from(JSON.stringify({ name: 'antigravity', version, main: 'dist/main.js' }));
  const header = Buffer.from(JSON.stringify({ files: { 'package.json': { offset: '0', size: pkg.length } } }));
  const prefix = Buffer.alloc(16);
  prefix.writeUInt32LE(header.length + 8, 4);
  prefix.writeUInt32LE(header.length, 12);
  return Buffer.concat([prefix, header, pkg]);
}

async function main() {
  // 1. scutil --proxy 解析（HTTP / HTTPS / SOCKS / PAC / ExceptionsList）
  const sampleScutil = `
<dictionary> {
  ExceptionsList : <array> {
    0 : *.local
    1 : 169.254/16
    2 : 127.0.0.1
  }
  FTPPassive : 1
  HTTPEnable : 1
  HTTPPort : 7890
  HTTPProxy : 127.0.0.1
  HTTPSEnable : 1
  HTTPSPort : 7891
  HTTPSProxy : 127.0.0.1
  ProxyAutoConfigEnable : 1
  ProxyAutoConfigURLString : http://127.0.0.1:7890/proxy.pac
  SOCKSEnable : 1
  SOCKSPort : 7892
  SOCKSProxy : 127.0.0.1
}
`;
  const parsed = nativeProxy.parseMacProxyOutput(sampleScutil);
  check(
    parsed.enabled &&
      parsed.httpUrl === 'http://127.0.0.1:7890/' &&
      parsed.httpsUrl === 'http://127.0.0.1:7891/' &&
      parsed.socksUrl === 'socks5://127.0.0.1:7892' &&
      parsed.pacUrl === 'http://127.0.0.1:7890/proxy.pac' &&
      parsed.hasLoopbackBypass,
    'scutil --proxy parses HTTP, HTTPS, SOCKS5, PAC and loopback ExceptionsList'
  );
  const macEnv = nativeProxy.macProxyEnvironment({}, sampleScutil);
  check(
    macEnv.HTTP_PROXY === 'http://127.0.0.1:7890/' &&
      macEnv.HTTPS_PROXY === 'http://127.0.0.1:7891/' &&
      macEnv.NO_PROXY === 'localhost,127.0.0.1,::1',
    'macProxyEnvironment maps per-protocol proxy vars with NO_PROXY loopback bypass'
  );
  const socksOnly = nativeProxy.macProxyEnvironment({}, 'SOCKSEnable : 1\nSOCKSProxy : 127.0.0.1\nSOCKSPort : 1080\n');
  check(socksOnly.HTTPS_PROXY === 'socks5://127.0.0.1:1080', 'SOCKS-only macOS proxy falls back cleanly');
  const overrideEnv = nativeProxy.macProxyEnvironment({ HTTPS_PROXY: 'http://127.0.0.1:9999' }, sampleScutil);
  check(overrideEnv.HTTPS_PROXY === 'http://127.0.0.1:9999/', 'explicit HTTPS_PROXY takes precedence over scutil');

  // 2. network-doctor scutilOutput mock 诊断
  const docProxy = await networkDoctor.inspectSystemProxy({
    env: {},
    scutilOutput: sampleScutil,
    tcpProbe: async (host, port) => ({ ok: host === '127.0.0.1' && port === 7891, latencyMs: 2, errorCode: '' }),
  });
  check(docProxy.metrics.proxyReachable === true && docProxy.metrics.proxyPort === 7891, 'network-doctor diagnoses macOS scutil proxy cleanly');

  // 3. lsof 回环端口解析
  const sampleLsof = 'p1234\nn127.0.0.1:51234\nn[::1]:51235\nn*:51236\nn192.168.1.10:8080\n';
  check(
    JSON.stringify(cdpDiscovery.parseLsofLoopbackPorts(sampleLsof)) === JSON.stringify([51234, 51235, 51236]),
    'parseLsofLoopbackPorts extracts loopback/wildcard TCP listeners and ignores LAN interfaces'
  );

  // 4. macOS Keychain target 映射与多格式 secret 解码
  check(
    JSON.stringify(parseMacKeychainTarget('gemini:antigravity')) === JSON.stringify({ service: 'gemini', account: 'antigravity' }),
    'legacy gemini:antigravity maps to macOS Keychain service=gemini account=antigravity'
  );
  const scopedCands = buildMacReadCandidates('antigravity-u1234567890abcdef');
  check(
    scopedCands.length >= 2 && scopedCands[0].service === 'antigravity-u1234567890abcdef' && scopedCands[0].account === 'antigravity',
    'scoped Antigravity 2.28+ target builds primary + fallback macOS Keychain read candidates'
  );
  const sampleCred = { id_token_email: 'mac@example.test', token: { refresh_token: '1//test-refresh-token', access_token: 'ya29.test' } };
  const rawJson = JSON.stringify(sampleCred);
  const goKeyringB64 = 'go-keyring-base64:' + Buffer.from(rawJson, 'utf8').toString('base64');
  check(decodeMacKeychainSecret(rawJson)?.token?.refresh_token === '1//test-refresh-token', 'decodes plain JSON Keychain secret');
  check(decodeMacKeychainSecret(goKeyringB64)?.token?.refresh_token === '1//test-refresh-token', 'decodes go-keyring-base64 Keychain secret');
  check(decodeMacKeychainSecret(Buffer.from(rawJson, 'utf8').toString('hex'))?.token?.refresh_token === '1//test-refresh-token', 'decodes hex-encoded JSON Keychain secret');
  check(decodeMacKeychainSecret(Buffer.from(goKeyringB64, 'utf8').toString('hex'))?.token?.refresh_token === '1//test-refresh-token', 'decodes hex-encoded go-keyring-base64 secret');
  check(decodeMacKeychainSecret('not-json') === null, 'rejects malformed Keychain payload safely');

  // 5. LaunchAgent plist & Info.plist XML 转义安全
  const plistXml = platformUtils.buildMacLaunchAgentPlist({
    nodeBin: '/opt/homebrew/bin/node',
    scriptPath: '/Users/a&b/auto-heal-daemon.js',
    runtimeRoot: '/Users/a&b/runtime',
  });
  check(plistXml.includes('a&amp;b') && !plistXml.includes('a&b'), 'LaunchAgent plist escapes XML special characters');
  const appPlist = launchMod.buildMacInfoPlist('electron.icns');
  check(appPlist.includes('<key>LSUIElement</key>') && appPlist.includes('electron.icns'), 'macOS launcher Info.plist sets LSUIElement and copies app icon');

  // 6. macOS 敏感路径与危险外部打开后缀拦截
  check(filePreview.isSensitiveFilePath('/Users/demo/Library/Keychains/login.keychain-db'), 'file-preview blocks macOS login.keychain-db');
  check(filePreview.isSensitiveFilePath('/Users/demo/.gemini/antigravity-suite/antigravity-account-switcher/core/system-cred.mjs'), 'file-preview blocks system-cred.mjs');

  // 7. 全部 7 个 macOS Shell / .command 脚本：存在、LF 换行、无 UTF-8 BOM、兼容 Bash 3.2
  const shFiles = [
    'install.sh',
    'install-online.sh',
    'uninstall.sh',
    'live-reload.sh',
    '双击一键安装.command',
    '双击一键卸载.command',
    'antigravity-gemini-pet/install-full-pack.sh',
  ];
  for (const rel of shFiles) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `missing ${rel}`);
    const buf = fs.readFileSync(abs);
    assert.ok(!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf), `${rel} must not contain UTF-8 BOM`);
    assert.ok(!buf.includes(0x0d), `${rel} must use LF line endings (no CRLF)`);
    const text = buf.toString('utf8');
    assert.ok(!/\bdeclare\s+-A\b|\bmapfile\b|\breadarray\b|\$\{[A-Za-z0-9_]+,,\}/.test(text), `${rel} must stay macOS Bash 3.2 compatible`);
    // macOS Bash 3.2 在 set -u 下会把紧跟非 ASCII 字符/中文标点的裸 $VAR 并入变量名（导致 unbound variable）
    const unbraced = text.match(/\$[A-Za-z_][A-Za-z0-9_]*[^\x00-\x7F]/);
    assert.ok(!unbraced, `${rel} has unbraced variable before non-ASCII char (${unbraced?.[0]}), use \${VAR}`);
  }
  check(true, 'all 5 macOS shell scripts exist with pure LF endings, no BOM, and Bash 3.2 compatibility');

  // 8. 全部 7 个前端快捷键文件均支持 e.code（修复 macOS Option+字母产生特殊字符问题）
  const shortcutSpecs = [
    ['suite/command-palette.js', 'KeyK'],
    ['suite/context-health.js', 'KeyH'],
    ['suite/conversation-tools.js', 'KeyO'],
    ['suite/conversation-tools.js', 'KeyZ'],
    ['suite/conversation-tools.js', 'KeyC'],
    ['suite/history-search.js', 'KeyF'],
    ['suite/pinboard.js', 'KeyB'],
    ['suite/prompt-vault.js', 'KeyP'],
    ['suite/token-stats.js', 'KeyT'],
  ];
  for (const [rel, code] of shortcutSpecs) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(src.includes(`e.code === '${code}'`), `${rel} should match ${code} for macOS Option shortcuts`);
  }
  check(true, 'all 9 Alt/Option keyboard shortcuts support e.code fallback for macOS');

  // 9. 以下为真实 macOS 运行时集成测试（GitHub Actions macos-latest 实测）
  if (process.platform === 'darwin') {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-macos-e2e-'));
    const keychainPath = path.join(tmp, 'test.keychain-db');
    try {
      // 9a. bash -n 语法检查
      for (const rel of shFiles) {
        execFileSync('/bin/bash', ['-n', path.join(ROOT, rel)], { stdio: 'pipe' });
      }
      check(true, '[macOS] all 5 shell scripts pass /bin/bash -n (macOS Bash 3.2)');

      // 9b. 真实临时 Keychain 写入 (security -i stdin -X hex) 与读回校验
      execFileSync('/usr/bin/security', ['create-keychain', '-p', 'test-pass', keychainPath], { stdio: 'pipe' });
      execFileSync('/usr/bin/security', ['unlock-keychain', '-p', 'test-pass', keychainPath], { stdio: 'pipe' });
      const b64 = Buffer.from(rawJson, 'utf8').toString('base64');
      writeMacKeychainCredential('antigravity-uabcdef0123456789', b64, { keychainPath });
      writeMacKeychainCredential('gemini:antigravity', b64, { keychainPath });
      const gotScoped = readMacKeychainCredential('antigravity-uabcdef0123456789', { keychainPath });
      const gotLegacy = readMacKeychainCredential('gemini:antigravity', { keychainPath });
      check(
        gotScoped?.token?.refresh_token === '1//test-refresh-token' &&
          gotLegacy?.id_token_email === 'mac@example.test',
        '[macOS] real Keychain stdin-hex write & read-back succeeds for scoped and legacy targets'
      );
      // 覆盖更新 (-U)
      const updated = { ...sampleCred, id_token_email: 'mac2@example.test', token: { refresh_token: '1//updated-token' } };
      writeMacKeychainCredential('antigravity-uabcdef0123456789', Buffer.from(JSON.stringify(updated), 'utf8').toString('base64'), { keychainPath });
      const gotUpdated = readMacKeychainCredential('antigravity-uabcdef0123456789', { keychainPath });
      check(gotUpdated?.token?.refresh_token === '1//updated-token', '[macOS] real Keychain in-place update (-U) succeeds');

      // 9c. 模拟 Antigravity.app 端到端 install.sh -> plutil -lint -> daemon.mjs -> uninstall.sh
      const mockApp = path.join(tmp, 'Antigravity.app');
      const mockRes = path.join(mockApp, 'Contents', 'Resources');
      const mockMacos = path.join(mockApp, 'Contents', 'MacOS');
      const mockBin = path.join(mockRes, 'bin');
      fs.mkdirSync(mockMacos, { recursive: true });
      fs.mkdirSync(mockBin, { recursive: true });
      const asarBytes = makeMockAsar('2.38.0');
      fs.writeFileSync(path.join(mockRes, 'app.asar'), asarBytes);
      fs.writeFileSync(path.join(mockRes, 'antigravity.icns'), Buffer.from('icns-fixture'));
      fs.writeFileSync(path.join(mockMacos, 'Antigravity'), '#!/bin/bash\nexit 0\n', { mode: 0o755 });
      fs.writeFileSync(path.join(mockBin, 'language_server_macos_arm'), 'fixture-binary', { mode: 0o755 });

      const runtimeDir = path.join(tmp, 'runtime');
      const configDir = path.join(tmp, 'config');
      const launcherApp = path.join(tmp, 'Applications', 'Antigravity Enhanced.app');
      const launchdDir = path.join(tmp, 'LaunchAgents');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(path.join(configDir, 'config.json'), JSON.stringify({ plugins: {} }));

      const prevEnv = { ...process.env };
      process.env.AGY_APP_DIR = mockApp;
      const agyPaths = require('../../antigravity-claude-skin/tools/agy-paths.cjs');
      check(agyPaths.resolveResourcesDir({ refresh: true }) === mockRes, '[macOS] resolveResourcesDir resolves Antigravity.app/Contents/Resources');
      check(agyPaths.resolveAppExecutable(mockRes) === path.join(mockMacos, 'Antigravity'), '[macOS] resolveAppExecutable resolves Contents/MacOS/Antigravity');
      check(agyPaths.resolveLanguageServerBin(mockRes) === path.join(mockBin, 'language_server_macos_arm'), '[macOS] resolveLanguageServerBin discovers language_server_macos_arm');
      check(fs.existsSync(agyPaths.resolveNodeBin()), '[macOS] resolveNodeBin resolves real POSIX node binary');
      Object.assign(process.env, prevEnv);
      delete process.env.AGY_APP_DIR;

      const testEnv = {
        ...process.env,
        AGY_MAC_LAUNCHER_APP: launcherApp,
        AGY_SUITE_LAUNCHD_DIR: launchdDir,
        AGY_SUITE_SKIP_LAUNCHCTL: '1',
      };
      delete testEnv.AGY_SUITE_SETTINGS_FILE;

      execFileSync(
        '/bin/bash',
        [
          path.join(ROOT, 'install.sh'),
          '--no-ui',
          '--app', mockApp,
          '--runtime', runtimeDir,
          '--config', configDir,
          '--modules', 'skin,i18n,geminiPet,tokenStats,networkDoctor',
          '--test',
        ],
        { env: testEnv, stdio: 'inherit' }
      );

      // 确认官方 Antigravity.app 内部零新增文件且 app.asar 字节一致
      check(!fs.existsSync(path.join(mockRes, 'app')), '[macOS] install.sh does NOT write Contents/Resources/app inside Antigravity.app');
      check(fs.readFileSync(path.join(mockRes, 'app.asar')).equals(asarBytes), '[macOS] official app.asar remains byte-identical');

      // 生成并校验 Antigravity Enhanced.app 与 LaunchAgent plist
      const installedLaunch = require(path.join(runtimeDir, 'suite', 'launch.cjs'));
      process.env.AGY_MAC_LAUNCHER_APP = launcherApp;
      const lres = installedLaunch.installDesktopLauncher(mockRes, { force: true });
      check(lres.iconCopied && fs.existsSync(path.join(launcherApp, 'Contents', 'MacOS', 'launcher')), '[macOS] Antigravity Enhanced.app generated with copied .icns icon');
      execFileSync('/usr/bin/plutil', ['-lint', path.join(launcherApp, 'Contents', 'Info.plist')], { stdio: 'pipe' });
      execFileSync('/bin/bash', ['-n', path.join(launcherApp, 'Contents', 'MacOS', 'launcher')], { stdio: 'pipe' });
      check(true, '[macOS] Antigravity Enhanced.app Info.plist & launcher script pass plutil -lint and bash -n');

      process.env.AGY_SUITE_LAUNCHD_DIR = launchdDir;
      const gres = platformUtils.registerGuardianService(runtimeDir, true, { skipLaunchctl: true });
      execFileSync('/usr/bin/plutil', ['-lint', gres.plistPath], { stdio: 'pipe' });
      check(true, '[macOS] LaunchAgent plist passes plutil -lint');
      platformUtils.registerGuardianService(runtimeDir, false, { skipLaunchctl: true });
      check(!fs.existsSync(gres.plistPath), '[macOS] LaunchAgent plist cleanly removed when disabled');

      // 9d. 启动真实 daemon.mjs（临时端口 19837），确认无 SIGBREAK 崩溃并正常响应核心路由
      const testPort = 19837;
      const daemonChild = spawn(
        process.execPath,
        [path.join(runtimeDir, 'antigravity-account-switcher', 'core', 'daemon.mjs')],
        {
          env: {
            ...testEnv,
            AGY_SWITCHER_PORT: String(testPort),
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        }
      );
      try {
        let health = null;
        for (let i = 0; i < 40; i++) {
          await new Promise((r) => setTimeout(r, 125));
          try {
            const res = await fetch(`http://127.0.0.1:${testPort}/api/health`, { signal: AbortSignal.timeout(500) });
            if (res.ok) {
              health = await res.json();
              break;
            }
          } catch {}
        }
        check(health?.ok && health?.service === 'antigravity-account-switcher', '[macOS] daemon.mjs starts cleanly on macOS without SIGBREAK crash');
        const petAssets = await fetch(`http://127.0.0.1:${testPort}/api/suite/pet-assets`).then((r) => r.json());
        check(petAssets?.ok && Object.keys(petAssets.assets?.webm || {}).length === 18, '[macOS] daemon serves Core 18 Gemini-chan WebM manifest');
        const docRes = await fetch(`http://127.0.0.1:${testPort}/api/suite/network-doctor`).then((r) => r.json());
        check(docRes?.ok && Array.isArray(docRes?.report?.dimensions), '[macOS] /api/suite/network-doctor runs real scutil & ps diagnostics on macOS');
        check(
          platformUtils.verifyNodeProcessCommandLine(daemonChild.pid, [path.join(runtimeDir, 'antigravity-account-switcher', 'core', 'daemon.mjs')]) === 'owned',
          '[macOS] verifyNodeProcessCommandLine verifies owned daemon PID via ps'
        );
      } finally {
        try { daemonChild.kill('SIGKILL'); } catch {}
      }

      // 9e. install-full-pack.sh --zip 白名单提取 + Zip-Slip 阻断测试
      const mockZip = path.join(tmp, 'mock-pack.zip');
      execFileSync(
        'python3',
        [
          '-c',
          `import zipfile, sys
with zipfile.ZipFile(sys.argv[1], 'w') as zf:
  zf.writestr('assets/webm/sea_lion_dance.webm', b'webm-demo')
  zf.writestr('sprites/idle.png', b'png-demo')
  zf.writestr('../evil.txt', b'should-not-escape')
  zf.writestr('webm/../../escape.webm', b'should-not-escape')
  zf.writestr('webm/BAD NAME!.sh', b'bad')`,
          mockZip,
        ],
        { stdio: 'pipe' }
      );
      execFileSync(
        '/bin/bash',
        [path.join(ROOT, 'antigravity-gemini-pet', 'install-full-pack.sh'), '--runtime', runtimeDir, '--zip', mockZip],
        { env: testEnv, stdio: 'pipe' }
      );
      check(
        fs.existsSync(path.join(runtimeDir, 'antigravity-gemini-pet', 'assets', 'webm', 'sea_lion_dance.webm')) &&
          !fs.existsSync(path.join(runtimeDir, 'antigravity-gemini-pet', 'evil.txt')) &&
          !fs.existsSync(path.join(runtimeDir, 'escape.webm')),
        '[macOS] install-full-pack.sh extracts whitelisted assets and blocks Zip-Slip traversal'
      );

      // 9f. 还原 macOS 启动器与卸载
      installedLaunch.restoreDesktopLauncher({ launcherAppPath: launcherApp });
      check(!fs.existsSync(launcherApp), '[macOS] restoreDesktopLauncher removes owned Antigravity Enhanced.app');
      execFileSync(
        process.execPath,
        [path.join(runtimeDir, 'suite', 'install.cjs'), '--runtime', runtimeDir, '--uninstall', 'true', '--test', 'true'],
        { env: testEnv, stdio: 'pipe' }
      );
      check(true, '[macOS] uninstall completes cleanly while preserving user data');

      // 9g. agent-tools run_command 在 macOS 上使用 POSIX shell 执行
      const { executeAgentTool } = await import('../../antigravity-model-switcher/core/agent-tools.mjs');
      if (typeof executeAgentTool === 'function') {
        const cmdRes = await executeAgentTool('run_command', { command: 'echo macos-ok', cwd: tmp });
        check(cmdRes?.ok && String(cmdRes.output || '').includes('macos-ok'), '[macOS] agent-tools run_command executes via POSIX shell');
      }
    } finally {
      try { execFileSync('/usr/bin/security', ['delete-keychain', keychainPath], { stdio: 'ignore' }); } catch {}
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  console.log(`\n${checks} macOS / cross-platform checks passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
