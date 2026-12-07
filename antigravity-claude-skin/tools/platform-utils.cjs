'use strict';
/**
 * 跨平台（Windows / macOS / Linux）进程校验、后台守护服务与外部打开工具
 * 位于 antigravity-claude-skin/tools/ 下，确保极简零捆绑安装也能稳定引用。
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, execFileSync } = require('node:child_process');

const MAC_GUARDIAN_LABEL = 'com.antigravity.enhancement-suite.guardian';

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getMacLaunchAgentsDir() {
  if (process.env.AGY_SUITE_LAUNCHD_DIR) {
    return path.resolve(process.env.AGY_SUITE_LAUNCHD_DIR);
  }
  return path.join(os.homedir(), 'Library', 'LaunchAgents');
}

function getMacGuardianPlistPath() {
  return path.join(getMacLaunchAgentsDir(), `${MAC_GUARDIAN_LABEL}.plist`);
}

function buildMacLaunchAgentPlist({ label = MAC_GUARDIAN_LABEL, nodeBin, scriptPath, runtimeRoot, logFile }) {
  const safeLog = logFile || path.join(runtimeRoot, 'antigravity-claude-skin', 'backup', 'launchd-guardian.log');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '  <key>Label</key>',
    `  <string>${xmlEscape(label)}</string>`,
    '  <key>ProgramArguments</key>',
    '  <array>',
    `    <string>${xmlEscape(nodeBin)}</string>`,
    `    <string>${xmlEscape(scriptPath)}</string>`,
    '  </array>',
    '  <key>WorkingDirectory</key>',
    `  <string>${xmlEscape(runtimeRoot)}</string>`,
    '  <key>RunAtLoad</key>',
    '  <true/>',
    '  <key>KeepAlive</key>',
    '  <dict>',
    '    <key>SuccessfulExit</key>',
    '    <false/>',
    '  </dict>',
    '  <key>ThrottleInterval</key>',
    '  <integer>10</integer>',
    '  <key>StandardOutPath</key>',
    `  <string>${xmlEscape(safeLog)}</string>`,
    '  <key>StandardErrorPath</key>',
    `  <string>${xmlEscape(safeLog)}</string>`,
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
}

function isPosixNodeComm(comm) {
  const base = path.basename(String(comm || '').trim()).toLowerCase();
  return base === 'node' || /^node(\d+|\.\d+)*$/.test(base);
}

/**
 * 校验指定 PID 是否为受控 Node 进程且命令行包含任一目标脚本路径。
 * 返回值：'owned' | 'unknown' | '' (非归属/已退出)
 */
function verifyNodeProcessCommandLine(pid, allowedScripts = []) {
  const numPid = Number(pid);
  if (!Number.isInteger(numPid) || numPid <= 0) return '';
  const list = (Array.isArray(allowedScripts) ? allowedScripts : [allowedScripts]).filter(Boolean);

  if (process.platform === 'win32') {
    try {
      const escaped = list.map((s) => "'" + String(s).replace(/'/g, "''") + "'").join(',');
      const probe = `$p=Get-CimInstance Win32_Process -Filter 'ProcessId=${numPid}'; if($p -and $p.Name -eq 'node.exe'){ if(-not $p.CommandLine){ 'unknown' } elseif(@(${escaped}) | Where-Object { $p.CommandLine.Contains($_) }){ 'owned' } }`;
      return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', probe], {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 5000,
      }).trim();
    } catch {
      return '';
    }
  }

  // macOS / Linux: 通过 ps 读取 comm 与完整 args
  try {
    process.kill(numPid, 0);
  } catch {
    return '';
  }
  try {
    const comm = execFileSync('ps', ['-p', String(numPid), '-o', 'comm='], {
      encoding: 'utf8',
      timeout: 4000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (!comm || !isPosixNodeComm(comm)) return '';
    const args = execFileSync('ps', ['-p', String(numPid), '-o', 'args='], {
      encoding: 'utf8',
      timeout: 4000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (!args) return 'unknown';
    return list.some((s) => args.includes(String(s))) ? 'owned' : '';
  } catch {
    return '';
  }
}

/**
 * 停止命令行包含 targetScript 的受控 Node 进程（跳过当前进程）。
 */
function stopNodeProcessesMatching(targetScript) {
  if (!targetScript) return [];
  const stopped = [];
  if (process.platform === 'win32') {
    const escaped = String(targetScript).replace(/'/g, "''");
    try {
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${escaped}') -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
        ],
        { windowsHide: true, timeout: 8000 }
      );
    } catch {}
    return stopped;
  }

  try {
    const out = execFileSync('ps', ['-axo', 'pid=,comm='], {
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const nodePids = [];
    for (const line of out.split(/\r?\n/)) {
      const m = /^\s*(\d+)\s+(.+)$/.exec(line);
      if (!m) continue;
      const pid = Number(m[1]);
      if (pid === process.pid || pid <= 1) continue;
      if (isPosixNodeComm(m[2])) nodePids.push(pid);
    }
    for (const pid of nodePids) {
      try {
        const args = execFileSync('ps', ['-p', String(pid), '-o', 'args='], {
          encoding: 'utf8',
          timeout: 3000,
          stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
        if (args && args.includes(String(targetScript))) {
          try {
            process.kill(pid, 'SIGTERM');
          } catch {}
          // 若进程屏蔽 SIGTERM（如 daemon.mjs 守护模式），追加 SIGKILL 保证停止
          try {
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 80);
            process.kill(pid, 0);
            process.kill(pid, 'SIGKILL');
          } catch {}
          stopped.push(pid);
        }
      } catch {}
    }
  } catch {}
  return stopped;
}

/**
 * 异步探测目标 Antigravity 主程序是否仍在运行。
 */
function isAppExecutableRunning(exePath, callback) {
  if (!exePath) {
    callback(null, false);
    return;
  }
  if (process.platform === 'win32') {
    const escaped = String(exePath).replace(/'/g, "''");
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `if(Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe'" | Where-Object { $_.ExecutablePath -eq '${escaped}' }) { 'running' }`,
      ],
      { windowsHide: true, timeout: 5000, encoding: 'utf8' },
      (error, stdout) => {
        if (error) return callback(error, false);
        callback(null, String(stdout || '').trim() === 'running');
      }
    );
    return;
  }

  // macOS / Linux: 匹配完整可执行路径或 .app/Contents/MacOS/Antigravity
  const targetNorm = path.resolve(String(exePath));
  const appMarker = targetNorm.includes('.app/Contents/MacOS/')
    ? targetNorm.slice(0, targetNorm.indexOf('.app/Contents/MacOS/') + '.app/Contents/MacOS/'.length)
    : targetNorm;
  execFile('ps', ['-axo', 'comm='], { timeout: 5000, encoding: 'utf8' }, (error, stdout) => {
    if (error) return callback(error, false);
    const lines = String(stdout || '').split(/\r?\n/);
    const running = lines.some((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      return trimmed === targetNorm || trimmed.startsWith(appMarker);
    });
    callback(null, running);
  });
}

/**
 * 跨平台注册/停用可选自愈守护服务：
 * - Windows: 计划任务（register-guardian.ps1）
 * - macOS: ~/Library/LaunchAgents/com.antigravity.enhancement-suite.guardian.plist
 */
function registerGuardianService(runtimeRoot, enabled, options = {}) {
  const rootDir = path.resolve(runtimeRoot);
  if (process.platform === 'win32') {
    const script = path.join(rootDir, 'antigravity-claude-skin', 'tools', 'register-guardian.ps1');
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, ...(enabled ? [] : ['-Disable'])],
      { stdio: options.stdio || 'ignore', windowsHide: true, timeout: options.timeout || 180000 }
    );
    return { platform: 'win32', enabled: Boolean(enabled) };
  }

  if (process.platform === 'darwin') {
    const plistPath = getMacGuardianPlistPath();
    const skipLaunchctl = Boolean(options.skipLaunchctl || process.env.AGY_SUITE_SKIP_LAUNCHCTL === '1' || process.env.AGY_SUITE_TEST === '1');
    const uid = typeof process.getuid === 'function' ? process.getuid() : '';
    const domain = uid !== '' ? `gui/${uid}` : '';

    if (!enabled) {
      if (!skipLaunchctl && domain) {
        try {
          execFileSync('launchctl', ['bootout', `${domain}/${MAC_GUARDIAN_LABEL}`], { stdio: 'ignore', timeout: 5000 });
        } catch {}
      }
      if (fs.existsSync(plistPath)) {
        try { fs.unlinkSync(plistPath); } catch {}
      }
      return { platform: 'darwin', enabled: false, plistPath };
    }

    const guardianScript = path.join(rootDir, 'antigravity-claude-skin', 'tools', 'auto-heal-daemon.js');
    const { resolveNodeBin } = require('./agy-paths.cjs');
    const nodeBin = options.nodeBin || resolveNodeBin();
    const logFile = path.join(rootDir, 'antigravity-claude-skin', 'backup', 'launchd-guardian.log');
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.mkdirSync(path.dirname(plistPath), { recursive: true });

    const plistContent = buildMacLaunchAgentPlist({
      label: MAC_GUARDIAN_LABEL,
      nodeBin,
      scriptPath: guardianScript,
      runtimeRoot: rootDir,
      logFile,
    });
    const temp = `${plistPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(temp, plistContent, 'utf8');
    fs.renameSync(temp, plistPath);

    let loaded = false;
    if (!skipLaunchctl && domain) {
      try {
        execFileSync('launchctl', ['bootout', `${domain}/${MAC_GUARDIAN_LABEL}`], { stdio: 'ignore', timeout: 5000 });
      } catch {}
      try {
        execFileSync('launchctl', ['bootstrap', domain, plistPath], { stdio: 'ignore', timeout: 8000 });
        loaded = true;
      } catch {}
    }
    return { platform: 'darwin', enabled: true, plistPath, loaded };
  }

  return { platform: process.platform, enabled: false, skipped: true };
}

function openExternalUrl(url) {
  const safe = String(url || '').trim();
  if (!safe || !/^https?:\/\//i.test(safe)) return false;
  if (process.platform === 'win32') {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'Start-Process -FilePath $env:AGY_OPEN_URL'],
      { windowsHide: true, timeout: 4000, env: { ...process.env, AGY_OPEN_URL: safe } }
    );
    return true;
  }
  if (process.platform === 'darwin') {
    execFileSync('open', [safe], { timeout: 4000, stdio: 'ignore' });
    return true;
  }
  execFile('xdg-open', [safe], { stdio: 'ignore' }, () => {});
  return true;
}

function revealInFileManager(filePath) {
  if (process.platform === 'win32') {
    execFile('explorer.exe', [`/select,${filePath}`], { windowsHide: true }, () => {});
    return;
  }
  if (process.platform === 'darwin') {
    execFile('open', ['-R', filePath], () => {});
    return;
  }
  execFile('xdg-open', [path.dirname(filePath)], () => {});
}

function openExternalPath(filePath) {
  if (process.platform === 'win32') {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'Start-Process -FilePath $env:AGY_OPEN_PATH'],
      { windowsHide: true, env: { ...process.env, AGY_OPEN_PATH: filePath } },
      () => {}
    );
    return;
  }
  if (process.platform === 'darwin') {
    execFile('open', [filePath], () => {});
    return;
  }
  execFile('xdg-open', [filePath], () => {});
}

module.exports = {
  MAC_GUARDIAN_LABEL,
  xmlEscape,
  getMacLaunchAgentsDir,
  getMacGuardianPlistPath,
  buildMacLaunchAgentPlist,
  isPosixNodeComm,
  verifyNodeProcessCommandLine,
  stopNodeProcessesMatching,
  isAppExecutableRunning,
  registerGuardianService,
  openExternalUrl,
  revealInFileManager,
  openExternalPath,
};
