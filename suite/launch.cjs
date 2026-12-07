'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const paths = require('../antigravity-claude-skin/tools/agy-paths.cjs');
const proxy = require('../antigravity-claude-skin/tools/native-proxy.cjs');
const runtime = path.resolve(__dirname, '..');
const scriptFile = path.join(runtime, 'data', 'launch-antigravity.vbs');
const shortcutBackup = path.join(runtime, 'data', 'desktop-shortcut.before.lnk');
const startMenuBackup = path.join(runtime, 'data', 'startmenu-shortcut.before.lnk');
const startMenuSubBackup = path.join(runtime, 'data', 'startmenu-sub-shortcut.before.lnk');
const macCommandFile = path.join(runtime, 'launch-antigravity.command');
const macLauncherMetaFile = path.join(runtime, 'data', 'mac-launcher.json');
const bootScript = path.join(runtime, 'antigravity-claude-skin', 'tools', 'boot-on-launch.cjs');
let lastRepair;

function resolveExecutable(resources) {
  if (typeof paths.resolveAppExecutable === 'function') {
    return paths.resolveAppExecutable(resources);
  }
  return path.join(path.dirname(resources), 'Antigravity.exe');
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function shellQuote(value) {
  return "'" + String(value ?? '').replace(/'/g, "'\\''") + "'";
}

function getMacLauncherAppPath(options = {}) {
  if (options.launcherAppPath) return path.resolve(options.launcherAppPath);
  if (process.env.AGY_MAC_LAUNCHER_APP) return path.resolve(process.env.AGY_MAC_LAUNCHER_APP);
  const home = process.env.HOME || '';
  return home ? path.join(home, 'Applications', 'Antigravity Enhanced.app') : '';
}

function launch(options = {}) {
  const resources = options.resourcesDir || paths.resolveResourcesDir({ refresh: true });
  const exe = resolveExecutable(resources);
  if (!fs.existsSync(exe)) throw Error('Antigravity executable is unavailable');
  const env = { ...process.env, ...proxy.getProxyEnvironment() };
  // Read the current system proxy (Windows registry / macOS scutil) on every launch, never a recorded exit IP.
  const servers = [];
  for (const [protocol, key] of [['http', 'HTTP_PROXY'], ['https', 'HTTPS_PROXY']]) {
    const rawProxy = String(env[key] || '').trim();
    if (!rawProxy) continue;
    try {
      const normalizedProxy = /^[a-z][a-z0-9+.-]*:\/\//i.test(rawProxy) ? rawProxy : `http://${rawProxy}`;
      const server = new URL(normalizedProxy);
      if (!server.username && !server.password && server.host) {
        servers.push(protocol + '=' + server.protocol.replace('socks5h:', 'socks5:') + '//' + server.host);
      }
    } catch {}
  }
  const args = ['--proxy-bypass-list=' + proxy.loopbackBypass()];
  // Supply the current proxy, loopback bypass, and local CDP switch directly on launch
  // so Antigravity v2.33.0+ opens loopback DevTools even when app.asar skips resources/app.
  if (servers.length) args.push('--proxy-server=' + servers.join(';'));
  args.push('--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1');
  if (Array.isArray(options.args) && options.args.length) args.push(...options.args);
  const startedAt = Date.now();
  const child = spawn(exe, args, {
    cwd: path.dirname(exe), env, detached: true, stdio: 'ignore', windowsHide: false
  });
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
  child.unref();
  if (!options.skipBoot && fs.existsSync(bootScript)) {
    const boot = spawn(paths.resolveNodeBin(), [bootScript, '--started-at=' + startedAt], {
      cwd: runtime, env, detached: true, stdio: 'ignore', windowsHide: true
    });
    boot.on('error', () => {});
    boot.unref();
  }
  return { pid: child.pid, args, exe };
}

function buildMacLauncherScript(nodeBin, launchJs) {
  return [
    '#!/bin/bash',
    '# AGY_SUITE_MAC_LAUNCHER — 零改写官方 Antigravity.app 代码签名',
    'set -euo pipefail',
    `NODE_BIN=${shellQuote(nodeBin)}`,
    'if [ ! -x "$NODE_BIN" ]; then',
    '  for cand in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.nvm/current/bin/node" "$(command -v node 2>/dev/null || true)"; do',
    '    if [ -n "$cand" ] && [ -x "$cand" ]; then NODE_BIN="$cand"; break; fi',
    '  done',
    'fi',
    'if [ ! -x "$NODE_BIN" ]; then',
    '  /usr/bin/osascript -e \'display alert "Antigravity Enhancement Suite" message "未找到 Node.js 22+，请先运行 brew install node@22 或前往 nodejs.org 安装。" as critical\' >/dev/null 2>&1 || true',
    '  exit 1',
    'fi',
    `exec "$NODE_BIN" ${shellQuote(launchJs)} "$@"`,
    '',
  ].join('\n');
}

function buildMacInfoPlist(iconFileName) {
  const iconEntry = iconFileName
    ? `  <key>CFBundleIconFile</key>\n  <string>${escapeXml(iconFileName)}</string>\n`
    : '';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '  <key>CFBundleDevelopmentRegion</key>',
    '  <string>zh_CN</string>',
    '  <key>CFBundleDisplayName</key>',
    '  <string>Antigravity Enhanced</string>',
    '  <key>CFBundleExecutable</key>',
    '  <string>launcher</string>',
    iconEntry.trimEnd(),
    '  <key>CFBundleIdentifier</key>',
    '  <string>com.antigravity.enhancement-suite.launcher</string>',
    '  <key>CFBundleInfoDictionaryVersion</key>',
    '  <string>6.0</string>',
    '  <key>CFBundleName</key>',
    '  <string>Antigravity Enhanced</string>',
    '  <key>CFBundlePackageType</key>',
    '  <string>APPL</string>',
    '  <key>CFBundleShortVersionString</key>',
    '  <string>4.0.0</string>',
    '  <key>CFBundleVersion</key>',
    '  <string>1</string>',
    '  <key>LSMinimumSystemVersion</key>',
    '  <string>12.0</string>',
    '  <key>LSUIElement</key>',
    '  <true/>',
    '  <key>NSHighResolutionCapable</key>',
    '  <true/>',
    '</dict>',
    '</plist>',
    '',
  ].filter(Boolean).join('\n');
}

/**
 * 在 macOS 上生成独立的用户态启动器包 `~/Applications/Antigravity Enhanced.app`
 * 与 `launch-antigravity.command`，完全不修改官方 Antigravity.app 内部任何文件。
 */
function installMacAppLauncher(resources, options = {}) {
  const appPath = getMacLauncherAppPath(options);
  if (!appPath) return { skipped: true };
  if (!options.force && lastRepair?.resources === resources && lastRepair?.appPath === appPath && Date.now() - lastRepair.time < 300000) {
    return { ...lastRepair.result, changed: false, throttled: true };
  }
  const nodeBin = paths.resolveNodeBin();
  const contentsDir = path.join(appPath, 'Contents');
  const macosDir = path.join(contentsDir, 'MacOS');
  const resDir = path.join(contentsDir, 'Resources');
  fs.mkdirSync(macosDir, { recursive: true });
  fs.mkdirSync(resDir, { recursive: true });

  // 复制官方 Antigravity.app 的 .icns 图标（只读），让 Dock / Spotlight 图标原生美观
  let iconFileName = '';
  try {
    if (resources && fs.existsSync(resources) && typeof fs.readdirSync === 'function') {
      const icns = fs.readdirSync(resources).find((name) => name.toLowerCase().endsWith('.icns'));
      if (icns) {
        const srcIcon = path.join(resources, icns);
        const dstIcon = path.join(resDir, icns);
        if (typeof fs.copyFileSync === 'function') {
          fs.copyFileSync(srcIcon, dstIcon);
          iconFileName = icns;
        }
      }
    }
  } catch {}

  const launcherBin = path.join(macosDir, 'launcher');
  const scriptContent = buildMacLauncherScript(nodeBin, __filename);
  let changed = false;
  if (!fs.existsSync(launcherBin) || String(fs.readFileSync(launcherBin, 'utf8')) !== scriptContent) {
    fs.writeFileSync(launcherBin, scriptContent, 'utf8');
    changed = true;
  }
  if (typeof fs.chmodSync === 'function') {
    try { fs.chmodSync(launcherBin, 0o755); } catch {}
  }

  const plistPath = path.join(contentsDir, 'Info.plist');
  const plistContent = buildMacInfoPlist(iconFileName);
  if (!fs.existsSync(plistPath) || String(fs.readFileSync(plistPath, 'utf8')) !== plistContent) {
    fs.writeFileSync(plistPath, plistContent, 'utf8');
    changed = true;
  }

  const markerPath = path.join(resDir, '.agy-suite-launcher');
  const markerContent = JSON.stringify({ runtime, createdBy: 'antigravity-enhancement-suite', resourcesDir: resources }, null, 2) + '\n';
  fs.writeFileSync(markerPath, markerContent, 'utf8');

  // 同步写入 Finder 可双击的 .command 启动脚本
  if (!fs.existsSync(macCommandFile) || String(fs.readFileSync(macCommandFile, 'utf8')) !== scriptContent) {
    fs.writeFileSync(macCommandFile, scriptContent, 'utf8');
    changed = true;
  }
  if (typeof fs.chmodSync === 'function') {
    try { fs.chmodSync(macCommandFile, 0o755); } catch {}
  }

  fs.mkdirSync(path.dirname(macLauncherMetaFile), { recursive: true });
  fs.writeFileSync(macLauncherMetaFile, JSON.stringify({ appPath, commandFile: macCommandFile, runtime }, null, 2) + '\n', 'utf8');

  const result = { changed, appPath, commandFile: macCommandFile, iconCopied: Boolean(iconFileName) };
  lastRepair = { resources, appPath, time: Date.now(), result };
  return result;
}

function restoreMacAppLauncher(options = {}) {
  const candidates = new Set();
  const defaultApp = getMacLauncherAppPath(options);
  if (defaultApp) candidates.add(defaultApp);
  try {
    if (fs.existsSync(macLauncherMetaFile)) {
      const meta = JSON.parse(String(fs.readFileSync(macLauncherMetaFile, 'utf8')));
      if (meta?.appPath) candidates.add(path.resolve(meta.appPath));
    }
  } catch {}

  let removed = false;
  for (const appPath of candidates) {
    const markerPath = path.join(appPath, 'Contents', 'Resources', '.agy-suite-launcher');
    if (!fs.existsSync(markerPath)) continue;
    try {
      const marker = JSON.parse(String(fs.readFileSync(markerPath, 'utf8')));
      if (marker?.runtime && path.resolve(marker.runtime) === path.resolve(runtime)) {
        fs.rmSync(appPath, { recursive: true, force: true });
        removed = true;
      }
    } catch {}
  }
  if (fs.existsSync(macCommandFile)) {
    try { fs.unlinkSync(macCommandFile); } catch {}
  }
  if (fs.existsSync(macLauncherMetaFile)) {
    try { fs.unlinkSync(macLauncherMetaFile); } catch {}
  }
  return { removed };
}

function installDesktopLauncher(resources, options = {}) {
  if (process.platform === 'darwin') {
    return installMacAppLauncher(resources, options);
  }
  if (process.platform !== 'win32') return { skipped: true };
  if (!options.force && lastRepair?.resources === resources && Date.now() - lastRepair.time < 300000) {
    return { ...lastRepair.result, changed: false, throttled: true };
  }
  const exe = path.join(path.dirname(resources), 'Antigravity.exe');
  if (!fs.existsSync(exe)) return { skipped: true };
  const quote = value => '"' + value.replaceAll('"', '""') + '"';
  const command = '"' + paths.resolveNodeBin() + '" "' + __filename + '"';
  const vbs = '// AGY_SUITE_LAUNCHER\n'.replace('//', "'") + 'CreateObject("WScript.Shell").Run ' + quote(command) + ', 0, False\n';
  fs.mkdirSync(path.dirname(scriptFile), { recursive: true });
  const bytes = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(vbs, 'utf16le')]);
  if (!fs.existsSync(scriptFile) || !fs.readFileSync(scriptFile).equals(bytes)) fs.writeFileSync(scriptFile, bytes);
  const script = [
    "$ErrorActionPreference='Stop';",
    "$shell=New-Object -ComObject WScript.Shell;",
    "$target=Join-Path $env:WINDIR 'System32\\wscript.exe';",
    "$args='//B //Nologo \"'+$env:AGY_LAUNCH_SCRIPT+'\"';",
    "$items=@(",
    "  @{file=(Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Antigravity.lnk');bak=$env:AGY_SHORTCUT_BACKUP},",
    "  @{file=(Join-Path ([Environment]::GetFolderPath('Programs')) 'Antigravity.lnk');bak=$env:AGY_STARTMENU_BACKUP},",
    "  @{file=(Join-Path (Join-Path ([Environment]::GetFolderPath('Programs')) 'Antigravity') 'Antigravity.lnk');bak=$env:AGY_STARTMENU_SUB_BACKUP}",
    ");",
    "$changed=$false;$updated=0;$found=0;",
    "foreach($item in $items){",
    "  if(!(Test-Path -LiteralPath $item.file)){continue}",
    "  $link=$shell.CreateShortcut($item.file);",
    "  $owned=[bool]($link.Arguments -and $link.Arguments.Contains($env:AGY_LAUNCH_SCRIPT));",
    "  if(!$owned -and (Split-Path -Leaf $link.TargetPath) -ine 'Antigravity.exe'){continue}",
    "  $found++;",
    "  if(!$owned){Copy-Item -LiteralPath $item.file -Destination $item.bak -Force}",
    "  if($owned -and $link.TargetPath -eq $target -and $link.Arguments -eq $args -and $link.IconLocation -eq ($env:AGY_APP_EXE+',0')){continue}",
    "  $link.TargetPath=$target;$link.Arguments=$args;$link.WorkingDirectory=Split-Path -Parent $env:AGY_APP_EXE;$link.IconLocation=$env:AGY_APP_EXE+',0';$link.Save();$changed=$true;$updated++",
    "}",
    "if($found -eq 0){'{\"skipped\":true}';exit}",
    "@{changed=$changed;updated=$updated} | ConvertTo-Json -Compress"
  ].join(' ');
  const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    env: {
      ...process.env,
      AGY_LAUNCH_SCRIPT: scriptFile,
      AGY_SHORTCUT_BACKUP: shortcutBackup,
      AGY_STARTMENU_BACKUP: startMenuBackup,
      AGY_STARTMENU_SUB_BACKUP: startMenuSubBackup,
      AGY_APP_EXE: exe
    },
    windowsHide: true, encoding: 'utf8', timeout: 12000, stdio: ['ignore', 'pipe', 'ignore']
  }).trim();
  const result = JSON.parse(output);
  lastRepair = { resources, time: Date.now(), result };
  return result;
}

function restoreDesktopLauncher(options = {}) {
  if (process.platform === 'darwin') {
    return restoreMacAppLauncher(options);
  }
  if (process.platform !== 'win32') return;
  if (!fs.existsSync(shortcutBackup) && !fs.existsSync(startMenuBackup) && !fs.existsSync(startMenuSubBackup)) return;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', [
    "$shell=New-Object -ComObject WScript.Shell;",
    "$items=@(",
    "  @{file=(Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Antigravity.lnk');bak=$env:AGY_SHORTCUT_BACKUP},",
    "  @{file=(Join-Path ([Environment]::GetFolderPath('Programs')) 'Antigravity.lnk');bak=$env:AGY_STARTMENU_BACKUP},",
    "  @{file=(Join-Path (Join-Path ([Environment]::GetFolderPath('Programs')) 'Antigravity') 'Antigravity.lnk');bak=$env:AGY_STARTMENU_SUB_BACKUP}",
    ");",
    "foreach($item in $items){if((Test-Path -LiteralPath $item.bak) -and (Test-Path -LiteralPath $item.file)){$link=$shell.CreateShortcut($item.file);if($link.Arguments -and $link.Arguments.Contains($env:AGY_LAUNCH_SCRIPT)){Copy-Item -LiteralPath $item.bak -Destination $item.file -Force}}}"
  ].join(' ')], {
    env: {
      ...process.env,
      AGY_LAUNCH_SCRIPT: scriptFile,
      AGY_SHORTCUT_BACKUP: shortcutBackup,
      AGY_STARTMENU_BACKUP: startMenuBackup,
      AGY_STARTMENU_SUB_BACKUP: startMenuSubBackup
    },
    windowsHide: true, timeout: 12000
  });
}

if (require.main === module) { try { launch({ args: process.argv.slice(2) }); } catch (error) { console.error(error.message); process.exitCode = 1; } }
module.exports = {
  launch,
  installDesktopLauncher,
  restoreDesktopLauncher,
  installMacAppLauncher,
  restoreMacAppLauncher,
  buildMacInfoPlist,
  buildMacLauncherScript,
};
