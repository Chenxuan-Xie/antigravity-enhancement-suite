"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const skinRoot = path.resolve(__dirname, "..");
const suiteRoot = path.resolve(skinRoot, "..");
const accountSwitcherRoot = path.join(suiteRoot, "antigravity-account-switcher");
const modelSwitcherRoot = path.join(suiteRoot, "antigravity-model-switcher");
const installPathsCacheFile = path.join(skinRoot, "backup", "install-paths.json");

function readInstallPathsCache() {
  try {
    if (fs.existsSync(installPathsCacheFile)) {
      return JSON.parse(fs.readFileSync(installPathsCacheFile, "utf8")) || {};
    }
  } catch {}
  return {};
}

function saveInstallPathsCache(patch = {}) {
  try {
    const current = readInstallPathsCache();
    const merged = { ...current, ...patch, updatedAt: new Date().toISOString() };
    fs.mkdirSync(path.dirname(installPathsCacheFile), { recursive: true });
    fs.writeFileSync(installPathsCacheFile, JSON.stringify(merged, null, 2) + "\n", "utf8");
  } catch {}
}

function isValidResourcesDir(dir) {
  if (!dir || typeof dir !== "string") return false;
  try {
    return fs.existsSync(path.join(dir, "app.asar"));
  } catch {
    return false;
  }
}

/**
 * 解析 Antigravity 的 userData 目录（存放 DevToolsActivePort、app_storage.json、credential-user-scope）：
 * - Windows: %APPDATA%\Antigravity
 * - macOS:   ~/Library/Application Support/Antigravity
 * - Linux:   ~/.config/Antigravity
 */
function resolveAppDataDir() {
  if (process.env.AGY_APPDATA_DIR) {
    return path.resolve(process.env.AGY_APPDATA_DIR);
  }
  if (process.platform === "win32") {
    const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
    return path.join(appData, "Antigravity");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "Antigravity");
  }
  const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return path.join(xdg, "Antigravity");
}

let lastWindowsProbe;
function probeWindowsResourcesDir(refresh = false) {
  if (process.platform !== 'win32') return;
  // The updater can install to a different directory while the old ASAR survives.
  // Recheck periodically, without spawning PowerShell on every path lookup.
  if (!refresh && lastWindowsProbe && Date.now() - lastWindowsProbe.time < 30000) return lastWindowsProbe.dir;
  let dir;
  try {
    const script = [
      "[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false);",
      "$p=Get-CimInstance Win32_Process -Filter \"Name='Antigravity.exe'\" -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -and $_.CommandLine -notmatch '--type=' } | Select-Object -First 1;",
      "if($p){Split-Path -Parent $p.ExecutablePath;exit}",
      "$link=Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Antigravity.lnk';",
      "if(Test-Path -LiteralPath $link){$shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($link);$target=$shortcut.TargetPath;if((Split-Path -Leaf $target) -ine 'Antigravity.exe'){$target=($shortcut.IconLocation -replace ',\\d+$','').Trim('\"')};if($target -and (Split-Path -Leaf $target) -ieq 'Antigravity.exe' -and (Test-Path -LiteralPath $target)){Split-Path -Parent $target;exit}}",
      "$keys=@('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*');",
      "$item=Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -match '^Antigravity(?: |$)' } | Select-Object -First 1;",
      "if($item.InstallLocation){$item.InstallLocation}elseif($item.DisplayIcon){Split-Path -Parent (($item.DisplayIcon -replace ',\\d+$','').Trim('\"'))}"
    ].join(' ');
    const appDir = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true, encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    const candidate = appDir && path.join(appDir, 'resources');
    if (isValidResourcesDir(candidate)) dir = candidate;
  } catch {}
  lastWindowsProbe = { time: Date.now(), dir };
  return dir;
}

let lastMacProbe;
function probeMacResourcesDir(refresh = false) {
  if (process.platform !== "darwin") return;
  if (!refresh && lastMacProbe && Date.now() - lastMacProbe.time < 30000) return lastMacProbe.dir;
  let dir;
  try {
    const out = execFileSync("ps", ["-axo", "comm="], {
      encoding: "utf8",
      timeout: 4000,
      stdio: ["ignore", "pipe", "ignore"],
    });
    for (const line of out.split(/\r?\n/)) {
      const trimmed = line.trim();
      const m = /^(.+\/(?:Google\s+)?Antigravity\.app)\/Contents\/MacOS\/[^/]+$/i.exec(trimmed);
      if (!m) continue;
      // 跳过 Electron Helper 子进程（位于 Contents/Frameworks/...）
      if (trimmed.includes("/Contents/Frameworks/")) continue;
      const candidate = path.join(m[1], "Contents", "Resources");
      if (isValidResourcesDir(candidate)) {
        dir = candidate;
        break;
      }
    }
  } catch {}
  lastMacProbe = { time: Date.now(), dir };
  return dir;
}

function resolveAppDirToResources(rawAppDir) {
  if (!rawAppDir || typeof rawAppDir !== "string") return "";
  const base = path.resolve(rawAppDir);
  if (isValidResourcesDir(base)) return base;
  const candidates = process.platform === "darwin"
    ? [
        path.join(base, "Contents", "Resources"),
        path.join(base, "Resources"),
        path.join(base, "resources"),
      ]
    : [
        path.join(base, "resources"),
        path.join(base, "Contents", "Resources"),
        path.join(base, "Resources"),
      ];
  for (const c of candidates) {
    if (isValidResourcesDir(c)) return c;
  }
  return "";
}

function resolveResourcesDir(options = {}) {
  if (process.env.AGY_RESOURCES_DIR && isValidResourcesDir(process.env.AGY_RESOURCES_DIR)) {
    return path.resolve(process.env.AGY_RESOURCES_DIR);
  }
  if (process.env.AGY_APP_DIR) {
    const candidate = resolveAppDirToResources(process.env.AGY_APP_DIR);
    if (candidate) return candidate;
  }

  if (process.resourcesPath && isValidResourcesDir(process.resourcesPath)) {
    saveInstallPathsCache({ resourcesDir: process.resourcesPath });
    return process.resourcesPath;
  }

  const detected = process.platform === "darwin"
    ? probeMacResourcesDir(options.refresh)
    : probeWindowsResourcesDir(options.refresh);
  if (detected) {
    const cached = readInstallPathsCache();
    if (cached.resourcesDir !== detected) saveInstallPathsCache({ resourcesDir: detected });
    return detected;
  }

  const cached = readInstallPathsCache();
  if (cached.resourcesDir && isValidResourcesDir(cached.resourcesDir)) return cached.resourcesDir;

  if (process.platform === "darwin") {
    const home = os.homedir();
    const macCandidates = [
      "/Applications/Antigravity.app/Contents/Resources",
      path.join(home, "Applications", "Antigravity.app", "Contents", "Resources"),
      "/Applications/Google Antigravity.app/Contents/Resources",
      path.join(home, "Applications", "Google Antigravity.app", "Contents", "Resources"),
    ];
    for (const dir of macCandidates) {
      if (isValidResourcesDir(dir)) {
        saveInstallPathsCache({ resourcesDir: dir });
        return dir;
      }
    }
    return "/Applications/Antigravity.app/Contents/Resources";
  }

  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const programFiles = process.env.PROGRAMFILES || "C:\\Program Files";
  const programFilesX86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";

  const candidates = [
    path.join(localAppData, "Programs", "Antigravity", "resources"),
    path.join(os.homedir(), "AppData", "Local", "Programs", "Antigravity", "resources"),
    path.join(localAppData, "Antigravity", "resources"),
    path.join(programFiles, "Antigravity", "resources"),
    path.join(programFilesX86, "Antigravity", "resources"),
    "C:\\Antigravity\\resources",
    "D:\\Antigravity\\resources",
    "D:\\Program Files\\Antigravity\\resources",
  ];

  for (const dir of candidates) {
    if (isValidResourcesDir(dir)) {
      saveInstallPathsCache({ resourcesDir: dir });
      return dir;
    }
  }

  // Default fallback to standard Per-User Electron installer location
  return path.join(localAppData, "Programs", "Antigravity", "resources");
}

/**
 * 由 resources 目录反推 Antigravity 主程序可执行文件路径。
 */
function resolveAppExecutable(resourcesDir = resolveResourcesDir()) {
  if (process.platform === "darwin") {
    const contentsDir = path.dirname(resourcesDir);
    const macosDir = path.join(contentsDir, "MacOS");
    // 优先读取 Info.plist 中的 CFBundleExecutable（兼容不同打包名）
    const plistFile = path.join(contentsDir, "Info.plist");
    try {
      if (fs.existsSync(plistFile)) {
        const xml = fs.readFileSync(plistFile, "utf8");
        const m = /<key>CFBundleExecutable<\/key>\s*<string>([^<]+)<\/string>/i.exec(xml);
        if (m && m[1]) {
          const customExe = path.join(macosDir, m[1].trim());
          if (fs.existsSync(customExe)) return customExe;
        }
      }
    } catch {}
    const candidates = [
      path.join(macosDir, "Antigravity"),
      path.join(macosDir, "Google Antigravity"),
      path.join(macosDir, "Electron"),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return candidates[0];
  }
  return path.join(path.dirname(resourcesDir), "Antigravity.exe");
}

/**
 * 在 macOS 上由 resources 目录解析 .app 包路径（若不是 .app 结构则返回空串）。
 */
function resolveMacAppBundle(resourcesDir = resolveResourcesDir()) {
  if (process.platform !== "darwin") return "";
  const contentsDir = path.dirname(path.resolve(resourcesDir));
  const maybeApp = path.dirname(contentsDir);
  if (path.basename(contentsDir) === "Contents" && maybeApp.toLowerCase().endsWith(".app")) {
    return maybeApp;
  }
  return "";
}

/**
 * 查找官方 language_server 二进制（供只读读取 OAuth 客户端 ID / Secret）。
 */
function resolveLanguageServerBin(resourcesDir = resolveResourcesDir()) {
  if (process.platform === "win32") {
    const direct = path.join(resourcesDir, "bin", "language_server.exe");
    if (fs.existsSync(direct)) return direct;
    const binDir = path.join(resourcesDir, "bin");
    try {
      if (fs.existsSync(binDir)) {
        const found = fs.readdirSync(binDir).find((f) => /^language_server.*\.exe$/i.test(f));
        if (found) return path.join(binDir, found);
      }
    } catch {}
    return direct;
  }

  const archSuffixes = process.arch === "arm64"
    ? ["language_server_macos_arm", "language_server_macos_arm64", "language_server_macos_x64"]
    : ["language_server_macos_x64", "language_server_macos_arm", "language_server_macos_arm64"];
  const searchDirs = [
    path.join(resourcesDir, "bin"),
    path.join(resourcesDir, "app", "extensions", "antigravity", "bin"),
    path.join(resourcesDir, "app.asar.unpacked", "bin"),
  ];
  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const name of ["language_server", ...archSuffixes]) {
      const candidate = path.join(dir, name);
      if (fs.existsSync(candidate)) return candidate;
    }
    try {
      const any = fs.readdirSync(dir).find((f) => /^language_server/i.test(f) && !f.endsWith(".dSYM"));
      if (any) return path.join(dir, any);
    } catch {}
  }
  return path.join(resourcesDir, "bin", "language_server");
}

function resolveNodeBin() {
  if (process.env.AGY_NODE_BIN && fs.existsSync(process.env.AGY_NODE_BIN)) {
    return process.env.AGY_NODE_BIN;
  }
  const cached = readInstallPathsCache();
  if (cached.nodeBin && fs.existsSync(cached.nodeBin)) {
    return cached.nodeBin;
  }
  const execBase = path.basename(process.execPath || "").toLowerCase();
  const isNodeBinary = process.platform === "win32" ? execBase === "node.exe" : execBase === "node";
  if (isNodeBinary && fs.existsSync(process.execPath)) {
    saveInstallPathsCache({ nodeBin: process.execPath });
    return process.execPath;
  }
  if (process.platform === "darwin" || process.platform === "linux") {
    const home = os.homedir();
    const posixCandidates = [
      "/opt/homebrew/bin/node",
      "/usr/local/bin/node",
      "/opt/local/bin/node",
      "/usr/bin/node",
      path.join(home, ".nvm", "current", "bin", "node"),
      path.join(home, ".volta", "bin", "node"),
      path.join(home, ".fnm", "current", "bin", "node"),
    ];
    for (const bin of posixCandidates) {
      if (bin && fs.existsSync(bin)) return bin;
    }
    try {
      const whichOut = execFileSync("which", ["node"], {
        encoding: "utf8",
        timeout: 2000,
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
      if (whichOut && fs.existsSync(whichOut)) return whichOut;
    } catch {}
    return "node";
  }

  const candidates = [
    path.join(process.env.PROGRAMFILES || "C:\\Program Files", "nodejs", "node.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Programs", "nodejs", "node.exe"),
    path.join(process.env.NVM_SYMLINK || "C:\\Program Files\\nodejs", "node.exe"),
  ];
  for (const bin of candidates) {
    if (bin && fs.existsSync(bin)) {
      return bin;
    }
  }
  return "node";
}

module.exports = {
  skinRoot,
  suiteRoot,
  accountSwitcherRoot,
  modelSwitcherRoot,
  installPathsCacheFile,
  readInstallPathsCache,
  saveInstallPathsCache,
  isValidResourcesDir,
  resolveAppDataDir,
  resolveResourcesDir,
  resolveAppExecutable,
  resolveMacAppBundle,
  resolveLanguageServerBin,
  resolveNodeBin,
};
