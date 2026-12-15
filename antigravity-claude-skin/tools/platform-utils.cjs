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
 * 构造 Windows PowerShell 5.1 进程存活探测脚本：
 * 优先使用免 WMI 的 Get-Process 快速判定，仅在进程路径因权限隔离不可读时回退 Get-CimInstance (-ErrorAction Stop)，
 * 并严格输出 'running' / 'stopped' / 'unknown' 三态标记，避免 WMI 非终止错误产生空输出误判。
 */
function buildWinAppRunningProbeScript(exePath) {
  const normExe = String(exePath || '').replace(/\//g, '\\');
  const fileName = path.win32.basename(normExe) || 'Antigravity.exe';
  const procName = fileName.replace(/\.exe$/i, '') || 'Antigravity';
  const escTarget = normExe.replace(/'/g, "''");
  const escProcName = procName.replace(/'/g, "''");
  const escFileName = fileName.replace(/'/g, "''");
  return [
    "$ErrorActionPreference = 'Stop'",
    `$target = '${escTarget}'`,
    `$procs = @(Get-Process -Name '${escProcName}' -ErrorAction SilentlyContinue)`,
    'if ($procs.Count -eq 0) {',
    "  'stopped'",
    '} else {',
    '  $matched = $false',
    '  $unreadable = $false',
    '  foreach ($p in $procs) {',
    '    $pPath = $null',
    '    try { $pPath = $p.Path } catch { $unreadable = $true }',
    '    if ($pPath) {',
    '      if ([string]::Equals($pPath, $target, [System.StringComparison]::OrdinalIgnoreCase)) { $matched = $true; break }',
    '    } else {',
    '      $unreadable = $true',
    '    }',
    '  }',
    "  if ($matched) { 'running' }",
    '  elseif ($unreadable) {',
    `    $cim = @(Get-CimInstance Win32_Process -Filter "Name='${escFileName}'" -ErrorAction Stop)`,
    "    if ($cim | Where-Object { $_.ExecutablePath -and [string]::Equals($_.ExecutablePath, $target, [System.StringComparison]::OrdinalIgnoreCase) }) { 'running' }",
    "    elseif ($cim | Where-Object { -not $_.ExecutablePath }) { 'unknown' }",
    "    else { 'stopped' }",
    "  } else { 'stopped' }",
    '}',
  ].join('\n');
}

/**
 * 解析 Windows 存活探测输出：仅当 stdout 显式为 'stopped' 且 stderr 为空时才确认应用已关闭，
 * 其余空输出、'unknown' 或非空 stderr 一律视为不确定错误，防止误杀后台守护进程。
 */
function parseWinAppRunningProbeResult(error, stdout, stderr) {
  if (error) return { error, running: false };
  const out = String(stdout || '').trim().toLowerCase();
  const err = String(stderr || '').trim();
  if (out === 'running') return { error: null, running: true };
  if (out === 'stopped' && !err) return { error: null, running: false };
  const reason = err || (out ? `unexpected probe output: ${out}` : 'empty probe output');
  return { error: new Error(`Indeterminate Windows app probe: ${reason}`), running: false };
}

/**
 * 异步探测目标 Antigravity 主程序是否仍在运行。
 */
function isAppExecutableRunning(exePath, callback) {
  if (!exePath) {
    callback(new Error('Missing target executable path'), false);
    return;
  }
  if (process.platform === 'win32') {
    const probeScript = buildWinAppRunningProbeScript(exePath);
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', probeScript],
      { windowsHide: true, timeout: 5000, encoding: 'utf8' },
      (error, stdout, stderr) => {
        const parsed = parseWinAppRunningProbeResult(error, stdout, stderr);
        callback(parsed.error, parsed.running);
      }
    );
    return;
  }

  // macOS / Linux: 匹配完整可执行路径或 .app/Contents/MacOS/Antigravity
  const targetNorm = path.resolve(String(exePath));
  const appMarker = targetNorm.includes('.app/Contents/MacOS/')
    ? targetNorm.slice(0, targetNorm.indexOf('.app/Contents/MacOS/') + '.app/Contents/MacOS/'.length)
    : targetNorm;
  execFile('ps', ['-axo', 'comm='], { timeout: 5000, encoding: 'utf8' }, (error, stdout, stderr) => {
    if (error) return callback(error, false);
    const out = String(stdout || '');
    const err = String(stderr || '').trim();
    if (!out.trim() || err) {
      return callback(new Error(`Indeterminate POSIX app probe: ${err || 'empty ps output'}`), false);
    }
    const lines = out.split(/\r?\n/);
    const running = lines.some((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      return trimmed === targetNorm || trimmed.startsWith(appMarker);
    });
    callback(null, running);
  });
}

/**
 * 创建带活跃请求宽限期与连续未命中防抖的守护进程退出判定器：
 * - 前端仍有近期 /api/* 活跃请求（默认 25s 内）时直接跳过进程探测并重置计数；
 * - 单次/偶发探测异常（WMI 抖动、空输出、权限隔离）忽略不累计；
 * - 仅在连续多次（默认 3 次）明确观测到 stopped 且无活跃请求时才触发退休。
 */
function createAppLifecycleGuard(options = {}) {
  const activeGraceMs = Math.max(5000, Number(options.activeGraceMs) || 25000);
  const stoppedThreshold = Math.max(1, Math.round(Number(options.stoppedThreshold) || 3));
  const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
  const isKeepAliveEnabled = typeof options.isKeepAliveEnabled === 'function' ? options.isKeepAliveEnabled : () => false;
  const getActiveRequests = typeof options.getActiveRequests === 'function' ? options.getActiveRequests : () => 0;
  const resolveTargetExe = typeof options.resolveTargetExe === 'function' ? options.resolveTargetExe : () => '';
  const probeRunning = typeof options.probeRunning === 'function' ? options.probeRunning : isAppExecutableRunning;
  const onRetire = typeof options.onRetire === 'function' ? options.onRetire : () => {};
  const log = typeof options.log === 'function' ? options.log : () => {};

  let checking = false;
  let lastActiveApiAt = nowFn();
  let consecutiveStopped = 0;

  function markApiActivity() {
    lastActiveApiAt = nowFn();
    consecutiveStopped = 0;
  }

  function tick() {
    if (checking) return false;
    if (getActiveRequests() > 0 || isKeepAliveEnabled()) {
      consecutiveStopped = 0;
      return false;
    }
    if (nowFn() - lastActiveApiAt < activeGraceMs) {
      consecutiveStopped = 0;
      return false;
    }
    let exe = '';
    try {
      exe = resolveTargetExe() || '';
    } catch (err) {
      log(`Lifecycle target resolve skipped: ${err?.message || err}`);
      return false;
    }
    if (!exe) return false;

    checking = true;
    try {
      probeRunning(exe, (error, running) => {
        checking = false;
        if (error) {
          log(`Lifecycle probe indeterminate (ignored): ${error.message || error}`);
          return;
        }
        if (running || getActiveRequests() > 0 || isKeepAliveEnabled() || nowFn() - lastActiveApiAt < activeGraceMs) {
          consecutiveStopped = 0;
          return;
        }
        consecutiveStopped += 1;
        if (consecutiveStopped >= stoppedThreshold) {
          log(`App closed (${consecutiveStopped} consecutive stopped checks); recovery disabled, retiring backend`);
          onRetire();
        }
      });
    } catch (err) {
      checking = false;
      log(`Lifecycle probe threw (ignored): ${err?.message || err}`);
    }
    return true;
  }

  return {
    markApiActivity,
    tick,
    getState: () => ({ checking, lastActiveApiAt, consecutiveStopped, activeGraceMs, stoppedThreshold }),
  };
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
  buildWinAppRunningProbeScript,
  parseWinAppRunningProbeResult,
  isAppExecutableRunning,
  createAppLifecycleGuard,
  registerGuardianService,
  openExternalUrl,
  revealInFileManager,
  openExternalPath,
};
