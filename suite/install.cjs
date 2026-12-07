const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');
const suiteModules = require('./modules.cjs');

const source = path.resolve(__dirname, '..');

function checkBackendOwnership(backend, allowed, verified) {
  const dirKey = (dir) => path.resolve(dir).toLowerCase();
  const runtimeRootMatches =
    typeof backend?.runtimeRoot === 'string' &&
    backend.runtimeRoot &&
    allowed.some((dir) => dirKey(dir) === dirKey(backend.runtimeRoot));
  if (verified !== 'owned' && !(verified === 'unknown' && runtimeRootMatches)) {
    throw Error('端口对应其他安装的后端；未停止该进程');
  }
  return verified;
}

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i]?.startsWith('--') || argv[i + 1] === undefined) {
      throw Error('Invalid install arguments');
    }
    out[argv[i].slice(2)] = argv[i + 1];
  }
  return out;
}

function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(temp, value);
  fs.renameSync(temp, file);
}

function copyTree(from, to, filter = () => true, overwrite = true) {
  if (!fs.existsSync(from) || !filter(from)) return;
  const stat = fs.lstatSync(from);
  if (stat.isSymbolicLink()) throw Error('Runtime packages must not contain symlinks: ' + from);
  if (stat.isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    for (const entry of fs.readdirSync(from)) {
      copyTree(path.join(from, entry), path.join(to, entry), filter, overwrite);
    }
  } else if (overwrite || !fs.existsSync(to)) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    const temp = `${to}.tmp-${process.pid}-${Date.now()}`;
    fs.copyFileSync(from, temp);
    fs.renameSync(temp, to);
  }
}

function defaultFileFilter(rootDir) {
  return (file) => {
    const parts = path.relative(rootDir, file).split(path.sep);
    if (parts.some((part) => ['.git', 'node_modules', 'backup', 'inspect', 'i18n-repo', 'tools-test'].includes(part))) {
      return false;
    }
    if (parts.includes('data')) {
      return path.basename(file) === 'data' || file.endsWith('.example.json');
    }
    return !/\.(log|pid|bak|tmp)(\.|$)/.test(file);
  };
}

function copySingleFile(from, to) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const temp = `${to}.tmp-${process.pid}-${Date.now()}`;
  fs.copyFileSync(from, temp);
  fs.renameSync(temp, to);
  if (process.platform !== 'win32' && /\.(sh|command)$/i.test(to)) {
    try { fs.chmodSync(to, 0o755); } catch {}
  }
}

function resolveInstallSelection(options = {}) {
  let selection;
  if (options.modules !== undefined && options.modules !== '') {
    selection = suiteModules.resolveModuleSelection(options.modules, { resolveDependencies: true, keepRiskOff: true });
  } else if (options.preset) {
    selection = suiteModules.resolveModuleSelection({ preset: options.preset }, { resolveDependencies: true, keepRiskOff: true });
  } else {
    selection = suiteModules.resolveModuleSelection({ preset: 'recommended' }, { resolveDependencies: true, keepRiskOff: true });
  }

  const selectedSet = new Set(selection.modules);
  if (options.guardian === 'true') selectedSet.add('guardian');
  else if (options.guardian === 'false') selectedSet.delete('guardian');

  const finalModules = suiteModules.MODULE_IDS.filter((id) => selectedSet.has(id));
  const resolved = suiteModules.resolveModuleSelection(finalModules, { resolveDependencies: true, keepRiskOff: true });
  return {
    ...resolved,
    preset: selection.preset || null,
  };
}

/**
 * Copy suite files from `from` to `to`.
 * - When `selectedModules` is omitted/null: copies the full package (e.g. staging a portable installer folder).
 * - When `selectedModules` is provided: performs true zero-bundling modular copy of Core Base + selected modules only.
 */
function copyRuntime(from, to, selectedModules = null) {
  const rootScripts = [
    'install-all.ps1',
    'uninstall-all.ps1',
    'live-reload.ps1',
    'install.sh',
    'uninstall.sh',
    'live-reload.sh',
    '双击一键安装.cmd',
    '双击一键卸载.cmd',
  ];

  if (selectedModules === null || selectedModules === undefined) {
    const allDirs = [
      'suite',
      'antigravity-claude-skin',
      'antigravity-account-switcher',
      'antigravity-model-switcher',
      'antigravity-reverse-proxy',
      'antigravity-gemini-pet',
    ];
    for (const name of allDirs) {
      const srcDir = path.join(from, name);
      if (fs.existsSync(srcDir)) copyTree(srcDir, path.join(to, name), defaultFileFilter(srcDir));
    }
    for (const name of rootScripts) {
      copySingleFile(path.join(from, name), path.join(to, name));
    }
    return;
  }

  const sel = new Set(Array.isArray(selectedModules) ? selectedModules : suiteModules.validateModules(selectedModules));

  // 1. suite/: Core Base files + only the selected module suite files
  const allowedSuiteRel = new Set(
    suiteModules.CORE_BASE.suiteFiles.map((f) => f.replace(/^suite\//, ''))
  );
  for (const modId of sel) {
    const mod = suiteModules.getModuleById(modId);
    if (!mod) continue;
    for (const sf of mod.suiteFiles || []) {
      allowedSuiteRel.add(sf.replace(/^suite\//, ''));
    }
  }
  // Security helper reuse: agent-tools & context-expander import isSensitiveFilePath from suite/file-preview.cjs
  if (sel.has('api')) allowedSuiteRel.add('file-preview.cjs');
  // secretShield currently lives inside suite/prompt-vault.js
  if (sel.has('secretShield')) allowedSuiteRel.add('prompt-vault.js');

  const srcSuite = path.join(from, 'suite');
  const dstSuite = path.join(to, 'suite');
  fs.mkdirSync(dstSuite, { recursive: true });
  // Remove previously copied optional suite module files that are no longer selected
  for (const mod of suiteModules.MODULES) {
    for (const sf of mod.suiteFiles || []) {
      const rel = sf.replace(/^suite\//, '');
      if (!allowedSuiteRel.has(rel)) {
        const stale = path.join(dstSuite, rel);
        if (fs.existsSync(stale)) {
          try { fs.unlinkSync(stale); } catch {}
        }
      }
    }
  }
  for (const rel of allowedSuiteRel) {
    copySingleFile(path.join(srcSuite, rel), path.join(dstSuite, rel));
  }

  // 2. antigravity-claude-skin/: core bootstrap + build tools (always needed for lossless bootstrap)
  const srcSkin = path.join(from, 'antigravity-claude-skin');
  if (fs.existsSync(srcSkin)) {
    copyTree(srcSkin, path.join(to, 'antigravity-claude-skin'), defaultFileFilter(srcSkin));
  }

  // 3. antigravity-account-switcher/: always keep core HTTP daemon host; copy UI/plugin ONLY when accounts selected
  const srcAcc = path.join(from, 'antigravity-account-switcher');
  const dstAcc = path.join(to, 'antigravity-account-switcher');
  if (sel.has('accounts')) {
    copyTree(srcAcc, dstAcc, defaultFileFilter(srcAcc));
  } else {
    const coreDaemonFiles = [
      'core/daemon.mjs',
      'core/api-handler.mjs',
      'core/account-manager.mjs',
      'core/hot-switch-worker.mjs',
      'core/system-cred.mjs',
      'core/win-cred.ps1',
      'core/inproc-server.cjs',
    ];
    for (const rel of coreDaemonFiles) {
      copySingleFile(path.join(srcAcc, rel), path.join(dstAcc, rel));
    }
    for (const unused of ['plugin', 'core/settings-injector.js', 'core/quota-badge.js']) {
      const p = path.join(dstAcc, unused);
      if (fs.existsSync(p)) {
        try { fs.rmSync(p, { recursive: true, force: true }); } catch {}
      }
    }
  }

  // 4. antigravity-model-switcher/: full dir when `api` selected; minimal CDP/presets core helper otherwise
  const srcModel = path.join(from, 'antigravity-model-switcher');
  const dstModel = path.join(to, 'antigravity-model-switcher');
  if (sel.has('api')) {
    copyTree(srcModel, dstModel, defaultFileFilter(srcModel));
  } else {
    // Keep only lightweight CDP discovery helper & presets JSON for core installer/builder compatibility
    copySingleFile(path.join(srcModel, 'tools', 'cdp-utils.mjs'), path.join(dstModel, 'tools', 'cdp-utils.mjs'));
    copySingleFile(path.join(srcModel, 'core', 'provider-presets.json'), path.join(dstModel, 'core', 'provider-presets.json'));
    for (const unused of ['plugin', 'core/chat-injector.js', 'core/api-handler.mjs', 'core/model-client.mjs', 'core/agent-tools.mjs', 'core/context-expander.mjs', 'core/mcp-server.mjs']) {
      const p = path.join(dstModel, unused);
      if (fs.existsSync(p)) {
        try { fs.rmSync(p, { recursive: true, force: true }); } catch {}
      }
    }
  }

  // 5. antigravity-reverse-proxy/: strictly copied ONLY when reverseProxy is selected
  const srcProxy = path.join(from, 'antigravity-reverse-proxy');
  const dstProxy = path.join(to, 'antigravity-reverse-proxy');
  if (sel.has('reverseProxy') && fs.existsSync(srcProxy)) {
    copyTree(srcProxy, dstProxy, defaultFileFilter(srcProxy));
  } else if (fs.existsSync(dstProxy)) {
    try { fs.rmSync(dstProxy, { recursive: true, force: true }); } catch {}
  }

  // 6. antigravity-gemini-pet/: strictly copied ONLY when geminiPet is selected
  const srcPet = path.join(from, 'antigravity-gemini-pet');
  const dstPet = path.join(to, 'antigravity-gemini-pet');
  if (sel.has('geminiPet') && fs.existsSync(srcPet)) {
    copyTree(srcPet, dstPet, defaultFileFilter(srcPet));
  } else if (fs.existsSync(dstPet)) {
    try { fs.rmSync(dstPet, { recursive: true, force: true }); } catch {}
  }

  for (const name of rootScripts) {
    copySingleFile(path.join(from, name), path.join(to, name));
  }
}

function isUserDataFile(filePath) {
  const base = path.basename(filePath);
  return !base.endsWith('.log') && !/\.tmp/.test(base) && !base.endsWith('.example.json');
}

function hasMigratableFiles(dir) {
  if (!fs.existsSync(dir)) return false;
  try {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (hasMigratableFiles(full)) return true;
      } else if (isUserDataFile(full)) {
        return true;
      }
    }
  } catch {}
  return false;
}

function migrateData(from, to) {
  for (const name of ['antigravity-account-switcher', 'antigravity-model-switcher', 'antigravity-reverse-proxy']) {
    const input = path.join(from, name, 'data');
    const output = path.join(to, name, 'data');
    if (path.resolve(input) !== path.resolve(output) && hasMigratableFiles(input)) {
      copyTree(input, output, (file) => fs.lstatSync(file).isDirectory() || isUserDataFile(file), false);
    }
  }
  for (const dataFile of ['suite-prompts.json', 'suite-pinboard.json', 'reverse-proxy.json', 'token-stats.json', 'notifier.json']) {
    const srcFile = path.join(from, 'data', dataFile);
    const dstFile = path.join(to, 'data', dataFile);
    if (fs.existsSync(srcFile) && path.resolve(srcFile) !== path.resolve(dstFile) && !fs.existsSync(dstFile)) {
      copyTree(srcFile, dstFile, () => true, false);
    }
  }
}

function config(file) {
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function installPlugins(runtime, configDir, currentSettings) {
  const configFile = path.join(configDir, 'config.json');
  const original = config(configFile);
  const backup = path.join(runtime, 'data', 'plugin-config-before.json');
  if (!fs.existsSync(backup)) {
    write(
      backup,
      JSON.stringify({
        plugins: {
          'account-switcher': original.plugins?.['account-switcher'] ?? null,
          'api-model-switcher': original.plugins?.['api-model-switcher'] ?? null,
        },
      })
    );
  }
  const before = config(backup);
  const { pathToFileURL } = require('node:url');
  let configTouched = false;

  const hasInstalledList = Array.isArray(currentSettings.installedModules);
  const accountsInstalled = hasInstalledList
    ? currentSettings.installedModules.includes('accounts')
    : Boolean(currentSettings.accounts);
  const apiInstalled = hasInstalledList
    ? currentSettings.installedModules.includes('api')
    : Boolean(currentSettings.api);
  const pluginDefs = [
    ['antigravity-account-switcher', 'account-switcher', accountsInstalled],
    ['antigravity-model-switcher', 'api-model-switcher', apiInstalled],
  ];

  for (const [moduleDir, id, enabled] of pluginDefs) {
    const destination = path.join(configDir, 'plugins', id);
    const modRoot = path.join(runtime, moduleDir);
    const srcPlugin = path.join(modRoot, 'plugin');

    if (!enabled || !fs.existsSync(srcPlugin)) {
      // Zero-bundling: never install or register unselected plugins; clean up previously suite-installed entry if unselected.
      if (fs.existsSync(destination)) {
        try { fs.rmSync(destination, { recursive: true, force: true }); } catch {}
      }
      if (original.plugins && Object.prototype.hasOwnProperty.call(original.plugins, id)) {
        if (before.plugins?.[id]) original.plugins[id] = before.plugins[id];
        else delete original.plugins[id];
        configTouched = true;
      }
      continue;
    }

    console.log('[Plugin] ' + id);
    copyTree(srcPlugin, destination);
    console.log('[Plugin] Files copied');
    const main = path.join(destination, 'sidecars', 'panel', 'main.mjs');
    let code = fs.readFileSync(main, 'utf8');
    code = code.replaceAll('../../../core/api-handler.mjs', pathToFileURL(path.join(modRoot, 'core', 'api-handler.mjs')).href);
    code = code.replace(
      'path.resolve(__dirname, "../../../core/daemon.mjs")',
      JSON.stringify(path.join(runtime, 'antigravity-account-switcher', 'core', 'daemon.mjs'))
    );
    write(main, code);
    if (moduleDir === 'antigravity-model-switcher') {
      write(
        path.join(destination, 'mcp_config.json'),
        JSON.stringify(
          {
            mcpServers: {
              'api-model-switcher-mcp': {
                command: process.execPath,
                args: [path.join(modRoot, 'core', 'mcp-server.mjs')],
              },
            },
          },
          null,
          2
        )
      );
    }
    original.plugins ??= {};
    original.plugins[id] = { ...original.plugins[id], enabled: true };
    configTouched = true;
  }

  if (configTouched || fs.existsSync(configFile)) {
    write(configFile, JSON.stringify(original, null, 2) + '\n');
  }
}

async function install(options) {
  console.log('[Install] Preparing independent runtime');
  const runtime = path.resolve(options.runtime || process.env.AGY_SUITE_RUNTIME_DIR || path.join(os.homedir(), '.gemini', 'antigravity-suite'));
  const configDir = path.resolve(options.config || path.join(os.homedir(), '.gemini', 'config'));
  const test = options.test === 'true';

  // Parse existing config before making any changes. A corrupt config is never overwritten.
  config(path.join(configDir, 'config.json'));

  let rendererChecked = false;
  if (!test) {
    try {
      const { connectToAntigravity } = await import('../antigravity-model-switcher/tools/cdp-utils.mjs');
      const cdp = await connectToAntigravity();
      try {
        if (
          await cdp.evaluate(
            '!!window.__AGY_MODEL_SWITCHER?.getState().isSendingCustomChat || !!document.querySelector(\'button[data-testid="input-cancel-button"], button[data-tooltip-id="input-send-button-cancel-tooltip"]\')'
          )
        ) {
          throw Error('请等待当前生成结束后安装');
        }
        rendererChecked = true;
      } finally {
        cdp.close();
      }
    } catch (error) {
      if (error.message.includes('请等待')) throw error;
    }
  }

  const selection = resolveInstallSelection(options);
  const modules = selection.modules;

  if (options.app) process.env.AGY_APP_DIR = path.resolve(options.app);
  const sourcePaths = require('../antigravity-claude-skin/tools/agy-paths.cjs');
  const resources = sourcePaths.resolveResourcesDir();
  require('../antigravity-claude-skin/tools/install-core.js').readAsarPackageJson(path.join(resources, 'app.asar'));

  const oldHook = path.join(resources, 'app', 'index.js');
  let oldRuntime = '';
  if (process.platform !== 'darwin' && fs.existsSync(oldHook)) {
    const content = fs.readFileSync(oldHook, 'utf8');
    if (!content.includes('AGY_EXTERNAL_BOOTSTRAP_V2')) {
      throw Error('应用已有其他启动器，未覆盖；请先移除其他启动器');
    }
    const match = content.match(/require\(("(?:\\.|[^"\\])*")\)/);
    if (match) {
      const bootstrap = JSON.parse(match[1]);
      if (path.basename(bootstrap) === 'native-bootstrap.cjs') {
        oldRuntime = path.resolve(path.dirname(bootstrap), '../..');
      }
    }
  }

  let backend;
  if (!test) {
    try {
      backend = await fetch('http://127.0.0.1:19823/api/health', { signal: AbortSignal.timeout(1000) }).then((r) => r.json());
    } catch {}
    if (backend && backend.service !== 'antigravity-account-switcher') {
      throw Error('本机 19823 端口由其他程序占用');
    }
    if (backend && (backend.activeRequests > 0 || (!rendererChecked && backend.activeRequests === undefined))) {
      throw Error('无法确认旧后端空闲；请打开 Antigravity 后重新安装');
    }
    const sourcePlatform = require('../antigravity-claude-skin/tools/platform-utils.cjs');
    const allowed = [runtime, oldRuntime, options.legacy ? path.resolve(options.legacy) : source].filter(Boolean);
    if (backend) {
      const pid = Number(backend.pid);
      if (!Number.isInteger(pid) || pid <= 0) throw Error('端口对应其他安装的后端；未停止该进程');
      const daemonPaths = allowed.map((dir) => path.join(dir, 'antigravity-account-switcher', 'core', 'daemon.mjs'));
      let verified = '';
      if (process.platform === 'win32') {
        const scripts = daemonPaths.map((p) => p.replace(/'/g, "''"));
        const probe = `$p=Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}'; if($p -and $p.Name -eq 'node.exe'){ if(-not $p.CommandLine){ 'unknown' } elseif(@(${scripts.map((s) => "'" + s + "'").join(',')}) | Where-Object { $p.CommandLine.Contains($_) }){ 'owned' } }`;
        verified = execFileSync('powershell.exe', ['-NoProfile', '-Command', probe], { windowsHide: true, encoding: 'utf8' }).trim();
      } else {
        verified = sourcePlatform.verifyNodeProcessCommandLine(pid, daemonPaths);
      }
      checkBackendOwnership(backend, allowed, verified);
      if (verified === 'unknown') console.log('[Install] 后端命令行不可读，已按 runtimeRoot 校验归属');
    }
    if (process.platform === 'win32') {
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(source, 'antigravity-claude-skin', 'tools', 'register-guardian.ps1'), '-Disable'],
        { windowsHide: true }
      );
      for (const dir of new Set([runtime, oldRuntime].filter(Boolean))) {
        const guardian = path.join(dir, 'antigravity-claude-skin', 'tools', 'auto-heal-daemon.js').replace(/'/g, "''");
        execFileSync(
          'powershell.exe',
          ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${guardian}') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],
          { windowsHide: true }
        );
      }
    } else {
      sourcePlatform.registerGuardianService(runtime, false);
      for (const dir of new Set([runtime, oldRuntime].filter(Boolean))) {
        sourcePlatform.stopNodeProcessesMatching(path.join(dir, 'antigravity-claude-skin', 'tools', 'auto-heal-daemon.js'));
      }
    }
    if (backend) {
      try {
        // daemon.mjs 在 POSIX 上主动屏蔽 SIGTERM 防止终端关闭误杀，确认归属后直接 SIGKILL 平滑替换
        process.kill(backend.pid, process.platform === 'win32' ? 'SIGTERM' : 'SIGKILL');
      } catch {}
      for (let w = 0; w < 20; w++) {
        try {
          await fetch('http://127.0.0.1:19823/api/health', { signal: AbortSignal.timeout(150) });
          await new Promise((r) => setTimeout(r, 100));
        } catch {
          break;
        }
      }
    }
  }

  if (source !== runtime) {
    fs.mkdirSync(runtime, { recursive: true });
    console.log('[Install] Copying selected modules');
    copyRuntime(source, runtime, modules);
    console.log('[Install] Preserving local data');
    migrateData(source, runtime);
  }
  if (options.legacy) migrateData(path.resolve(options.legacy), runtime);
  if (oldRuntime && oldRuntime !== runtime) migrateData(oldRuntime, runtime);

  const preserveSettings =
    options['preserve-settings'] === 'true' ||
    options.preserveSettings === true ||
    options.preserveSettings === 'true';
  const settings = require(path.join(runtime, 'suite', 'settings.cjs'));
  let previousRaw = null;
  if (fs.existsSync(settings.file)) {
    try {
      previousRaw = JSON.parse(fs.readFileSync(settings.file, 'utf8').replace(/^\uFEFF/, ''));
    } catch {}
  }
  const selectedSet = new Set(modules);
  const selected = { ...selection.settingsPatch, installedModules: [...modules] };
  if (preserveSettings && previousRaw && typeof previousRaw === 'object') {
    const prevInstalled = Array.isArray(previousRaw.installedModules)
      ? new Set(previousRaw.installedModules)
      : null;
    for (const id of suiteModules.MODULE_IDS) {
      if (!selectedSet.has(id)) {
        selected[id] = false;
        continue;
      }
      if (id === 'guardian' && (options.guardian === 'true' || options.guardian === 'false')) {
        selected.guardian = options.guardian === 'true';
        continue;
      }
      const wasInstalled = prevInstalled === null || prevInstalled.has(id);
      if (wasInstalled && typeof previousRaw[id] === 'boolean') {
        selected[id] = previousRaw[id];
      }
    }
  }
  settings.writeSettings(selected);

  process.env.AGY_NODE_BIN = process.execPath;
  fs.mkdirSync(path.join(runtime, 'antigravity-claude-skin', 'backup'), { recursive: true });
  fs.writeFileSync(path.join(runtime, 'antigravity-claude-skin', 'backup', 'node-bin.txt'), '\uFEFF' + process.execPath, 'utf16le');
  if (options.app) process.env.AGY_APP_DIR = path.resolve(options.app);

  console.log('[Install] Installing selected plugins');
  installPlugins(runtime, configDir, settings.readSettings());

  if (!test && selected.i18n) {
    try {
      const synced = await require(path.join(runtime, 'antigravity-claude-skin', 'tools', 'fetch-i18n.js')).syncDictionaries();
      console.log('[i18n] Dictionaries synced from upstream (' + synced.length + ' files)');
    } catch (error) {
      console.log('[i18n] Dictionary sync skipped, using bundled dictionaries: ' + error.message);
    }
  }

  const toolsDir = path.join(runtime, 'antigravity-claude-skin', 'tools');
  const buildEnv = { ...process.env, AGY_SUITE_SETTINGS_FILE: settings.file };
  execFileSync(process.execPath, [path.join(toolsDir, 'build-theme.js')], { env: buildEnv, stdio: 'inherit', windowsHide: true });
  execFileSync(
    process.execPath,
    [path.join(toolsDir, 'build-i18n.js'), '--modules', modules.length ? modules.join(',') : 'none'],
    { env: buildEnv, stdio: 'inherit', windowsHide: true }
  );

  const core = require(path.join(toolsDir, 'install-core.js'));
  const paths = require(path.join(toolsDir, 'agy-paths.cjs'));
  paths.saveInstallPathsCache({ nodeBin: process.execPath, resourcesDir: paths.resolveResourcesDir() });
  core.installNativeAppHook();
  if (!test) require(path.join(runtime, 'suite', 'launch.cjs')).installDesktopLauncher(paths.resolveResourcesDir());

  write(
    path.join(runtime, 'data', 'install-manifest.json'),
    JSON.stringify(
      {
        runtime,
        configDir,
        resourcesDir: paths.resolveResourcesDir(),
        version: 3,
        preset: selection.preset,
        installedModules: [...modules],
        installedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );

  if (!test) {
    if (process.platform === 'win32') {
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(toolsDir, 'register-guardian.ps1'), ...(selected.guardian ? [] : ['-Disable'])],
        { stdio: 'inherit', windowsHide: true }
      );
    } else {
      const runtimePlatform = require(path.join(toolsDir, 'platform-utils.cjs'));
      runtimePlatform.registerGuardianService(runtime, Boolean(selected.guardian), { nodeBin: process.execPath });
    }
    const child = spawn(process.execPath, [path.join(runtime, 'antigravity-account-switcher', 'core', 'daemon.mjs')], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
    for (let attempt = 0; attempt < 20; attempt++) {
      try {
        const health = await fetch('http://127.0.0.1:19823/api/health', { signal: AbortSignal.timeout(500) }).then((r) => r.json());
        if (health.runtimeRoot === runtime) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    try {
      await core.injectLiveViaCdp();
    } catch (error) {
      console.log('下次启动应用时加载：' + error.message);
    }
  }

  console.log(JSON.stringify({ installed: true, runtime, preset: selection.preset, modules, guardian: selected.guardian, sourceCanBeDeleted: true }));
  return runtime;
}

async function uninstall(options) {
  const runtime = path.resolve(options.runtime || process.env.AGY_SUITE_RUNTIME_DIR || path.join(os.homedir(), '.gemini', 'antigravity-suite'));
  const manifest = config(path.join(runtime, 'data', 'install-manifest.json'));
  if (manifest.runtime !== runtime) throw Error('找不到此安装的清单；未更改应用');

  const settings = require(path.join(runtime, 'suite', 'settings.cjs'));
  if (options.test !== 'true') {
    const health = await fetch('http://127.0.0.1:19823/api/health', { signal: AbortSignal.timeout(1000) })
      .then((r) => r.json())
      .catch(() => null);
    if (health?.activeRequests > 0) throw Error('请先完成或停止正在运行的 API 请求');
  }

  const allOff = Object.fromEntries(suiteModules.MODULE_IDS.map((id) => [id, false]));
  const disabled = settings.writeSettings(allOff);

  if (options.test !== 'true') {
    require(path.join(runtime, 'suite', 'launch.cjs')).restoreDesktopLauncher();
    const core = require(path.join(runtime, 'antigravity-claude-skin', 'tools', 'install-core.js'));
    await core.injectLiveViaCdp({ settings: disabled }).catch(() => {});
    if (process.platform === 'win32') {
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(runtime, 'antigravity-claude-skin', 'tools', 'register-guardian.ps1'), '-Disable'],
        { windowsHide: true }
      );
      const stopTargets = [
        path.join(runtime, 'antigravity-account-switcher', 'core', 'daemon.mjs'),
        path.join(runtime, 'antigravity-claude-skin', 'tools', 'auto-heal-daemon.js'),
      ];
      for (const targetScript of stopTargets) {
        const escaped = targetScript.replace(/'/g, "''");
        execFileSync(
          'powershell.exe',
          ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${escaped}') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],
          { windowsHide: true }
        );
      }
    } else {
      const runtimePlatform = require(path.join(runtime, 'antigravity-claude-skin', 'tools', 'platform-utils.cjs'));
      runtimePlatform.registerGuardianService(runtime, false);
      runtimePlatform.stopNodeProcessesMatching(path.join(runtime, 'antigravity-account-switcher', 'core', 'daemon.mjs'));
      runtimePlatform.stopNodeProcessesMatching(path.join(runtime, 'antigravity-claude-skin', 'tools', 'auto-heal-daemon.js'));
    }
  }

  const hook = path.join(manifest.resourcesDir, 'app', 'index.js');
  if (process.platform !== 'darwin' && fs.existsSync(hook)) {
    const content = fs.readFileSync(hook, 'utf8');
    if (
      content.includes('AGY_EXTERNAL_BOOTSTRAP_V2') &&
      content.includes(JSON.stringify(path.join(runtime, 'antigravity-claude-skin', 'tools', 'native-bootstrap.cjs')))
    ) {
      fs.unlinkSync(hook);
      const pkgFile = path.join(manifest.resourcesDir, 'app', 'package.json');
      if (fs.existsSync(pkgFile)) fs.unlinkSync(pkgFile);
      const appDir = path.join(manifest.resourcesDir, 'app');
      try {
        if (fs.existsSync(appDir) && fs.readdirSync(appDir).length === 0) fs.rmdirSync(appDir);
      } catch {}
    } else {
      throw Error('启动器已由其他程序更改，未删除');
    }
  }

  const configFile = path.join(manifest.configDir, 'config.json');
  const current = config(configFile);
  const before = config(path.join(runtime, 'data', 'plugin-config-before.json'));
  for (const id of ['account-switcher', 'api-model-switcher']) {
    if (current.plugins) {
      if (before.plugins?.[id]) current.plugins[id] = before.plugins[id];
      else delete current.plugins[id];
    }
    const pluginDir = path.join(manifest.configDir, 'plugins', id);
    if (fs.existsSync(pluginDir)) {
      try { fs.rmSync(pluginDir, { recursive: true, force: true }); } catch {}
    }
  }
  write(configFile, JSON.stringify(current, null, 2) + '\n');
  console.log('已卸载启动器、插件残留与后台任务；账号、密钥与会话仍保存在 ' + runtime + '。重新启动应用可恢复官方界面。');
}

if (require.main === module) {
  const options = args(process.argv.slice(2));
  (options.uninstall === 'true' ? uninstall(options) : install(options)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  install,
  uninstall,
  copyRuntime,
  migrateData,
  installPlugins,
  checkBackendOwnership,
  resolveInstallSelection,
};
