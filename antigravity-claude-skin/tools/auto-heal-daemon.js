const fs = require('node:fs');
const path = require('node:path');
const { installNativeAppHook, injectLiveViaCdp, writeIfChanged } = require('./install-core');
const { guardianAlive, ensureSwitcherDaemon, pidFile } = require('./guardian-runtime.cjs');
const agyPaths = require('./agy-paths.cjs');
const { resolveResourcesDir } = agyPaths;
const root = path.resolve(__dirname, '..');
let resourcesDir = resolveResourcesDir();
const logFile = path.join(root, 'backup', 'auto-heal.log');
const healthFile = path.join(root, 'backup', 'guardian-health.json');
let busy = false, stableArchive, failure = '', stopped = false, lastCdpMissAt = 0, lastPortFileMtime = 0, lastHealthDigest = '', lastHealthWriteAt = 0;
const appDataDir = typeof agyPaths.resolveAppDataDir === 'function'
    ? agyPaths.resolveAppDataDir()
    : (process.env?.APPDATA ? path.join(process.env.APPDATA, 'Antigravity') : '');
const devToolsPortFile = appDataDir ? path.join(appDataDir, 'DevToolsActivePort') : '';
const watchers = new Map();
const status = { pid: process.pid, revision: 'external-bootstrap-v2', startedAt: new Date().toISOString() };

function log(message) {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 2 * 1024 * 1024) fs.renameSync(logFile, logFile + '.previous');
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${message}\n`);
}

function acquireLease() {
    fs.mkdirSync(path.dirname(pidFile), { recursive: true });
    for (let attempt = 0; attempt < 2; attempt++) {
        try { fs.writeFileSync(pidFile, String(process.pid), { flag: 'wx' }); return true; }
        catch (error) {
            if (error.code !== 'EEXIST') throw error;
            const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
            if (guardianAlive(pid)) return false;
            // A failed previous guardian or reused PID is not a valid lease.
            fs.unlinkSync(pidFile);
        }
    }
    return false;
}

function ensureWatchers() {
    for (const dir of [resourcesDir, path.dirname(resourcesDir), appDataDir]) {
        if (!dir || watchers.has(dir) || !fs.existsSync(dir)) continue;
        try {
            const delay = dir === appDataDir ? 2000 : 3000;
            const watcher = fs.watch(dir, (_evt, filename) => {
                // Electron 运行期频繁写入日志/缓存，仅关注 DevToolsActivePort 与安装归档变动，避免无效轮询空转 CPU
                if (dir === appDataDir && filename && !/DevToolsActivePort/i.test(String(filename))) return;
                clearTimeout(watcher.debounce);
                watcher.debounce = setTimeout(tick, delay);
            });
            watcher.on('error', () => { watcher.close(); watchers.delete(dir); });
            watcher.on('close', () => { clearTimeout(watcher.debounce); watchers.delete(dir); });
            watchers.set(dir, watcher);
        } catch {}
    }
}

async function tick() {
    if (busy || stopped) return;
    busy = true;
    try {
        const suite = path.resolve(root,'..','suite','settings.cjs');
        if (fs.existsSync(suite) && !require(suite).readSettings().guardian) { stop(); process.exit(0); }
        status.backend = await ensureSwitcherDaemon();
        const currentResources = resolveResourcesDir();
        if (currentResources !== resourcesDir) {
            for (const watcher of watchers.values()) watcher.close();
            watchers.clear();
            resourcesDir = currentResources;
            stableArchive = undefined;
            log('Installation directory changed; following the current official app');
        }
        status.resourcesDir = resourcesDir;
        ensureWatchers();
        const archive = path.join(resourcesDir, 'app.asar');
        if (fs.existsSync(archive)) {
            const stat = fs.statSync(archive), stamp = `${resourcesDir}:${stat.size}:${stat.mtimeMs}`;
            // Do not read/install from an archive which the updater is still writing.
            if (stableArchive?.stamp === stamp && Date.now() - stableArchive.since >= 1500) {
                const hook = installNativeAppHook({ resourcesDir });
                status.hook = hook;
                const launcherFile = path.resolve(root, '..', 'suite', 'launch.cjs');
                if (fs.existsSync(launcherFile)) {
                    status.launcher = require(launcherFile).installDesktopLauncher(resourcesDir, { force: Boolean(hook.changed) });
                }
                const manifestFile = path.resolve(root, '..', 'data', 'install-manifest.json');
                if (fs.existsSync(manifestFile)) {
                    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
                    if (manifest.runtime === path.resolve(root, '..') && manifest.resourcesDir !== resourcesDir) {
                        writeIfChanged(manifestFile, JSON.stringify({ ...manifest, resourcesDir }, null, 2) + '\n');
                    }
                }
                if (hook.changed) log(`Restored external bootstrap for ${hook.version}; official ASAR unchanged`);
            } else if (stableArchive?.stamp !== stamp) stableArchive = { stamp, since: Date.now() };
        }
        let portFileMtime = 0;
        try { if (devToolsPortFile && fs.existsSync(devToolsPortFile)) portFileMtime = fs.statSync(devToolsPortFile).mtimeMs; } catch {}
        const throttledNoScan = lastCdpMissAt > 0 && Date.now() - lastCdpMissAt < 60000 && portFileMtime === lastPortFileMtime;
        try {
            status.cdp = await injectLiveViaCdp({ onlyIfMissing: true, noScan: throttledNoScan });
            status.cdpError = null;
            lastCdpMissAt = 0;
            lastPortFileMtime = portFileMtime;
            if (status.cdp.injected) log(`Restored ${status.cdp.injected} renderer(s), CDP ${status.cdp.port}`);
        } catch (error) {
            if (!throttledNoScan) { lastCdpMissAt = Date.now(); lastPortFileMtime = portFileMtime; }
            status.cdpError = `${error.message}（若刚自动更新，通过桌面或开始菜单快捷方式重启应用即可恢复注入）`;
        }
        status.lastError = null;
        if (failure) { log('Health checks recovered'); failure = ''; }
    } catch (error) {
        status.lastError = error.message;
        if (failure !== error.message) { log('Health check failed: ' + error.message); failure = error.message; }
    } finally {
        const now = Date.now();
        const { lastHeartbeat: _prevHb, ...stateWithoutHeartbeat } = status;
        const digest = JSON.stringify(stateWithoutHeartbeat);
        if (digest !== lastHealthDigest || now - lastHealthWriteAt >= 300000) {
            status.lastHeartbeat = new Date(now).toISOString();
            writeIfChanged(healthFile, JSON.stringify(status, null, 2));
            lastHealthDigest = digest;
            lastHealthWriteAt = now;
        }
        busy = false;
    }
}

function stop() {
    stopped = true;
    for (const watcher of watchers.values()) watcher.close();
    try { if (fs.readFileSync(pidFile, 'utf8').trim() === String(process.pid)) fs.unlinkSync(pidFile); } catch {}
}

async function main() {
    if (process.argv.includes('--oneshot')) {
        console.log(JSON.stringify(installNativeAppHook({ resourcesDir })));
        try { console.log(JSON.stringify(await injectLiveViaCdp({ onlyIfMissing: true }))); } catch (error) { console.log(error.message); }
        return;
    }
    if (!acquireLease()) return;
    process.on('exit', stop);
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stop(); process.exit(0); });
    log(`Guardian ${process.pid} started; 10s heartbeat and external bootstrap restoration enabled`);
    setInterval(tick, 10000);
    await tick();
    setTimeout(tick, 2000);
}
if (require.main === module) main().catch(error => { log(error.stack || error.message); stop(); process.exit(1); });
module.exports = { acquireLease, tick };
