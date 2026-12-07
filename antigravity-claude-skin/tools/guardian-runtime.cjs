const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { resolveNodeBin } = require('./agy-paths.cjs');
const { verifyNodeProcessCommandLine } = require('./platform-utils.cjs');
const root = path.resolve(__dirname, '..');
const pidFile = path.join(root, 'backup', 'daemon.pid');
const guardianScript = path.join(__dirname, 'auto-heal-daemon.js');
const nodeBin = resolveNodeBin();

function guardianAlive(pid) {
    if (!Number.isInteger(pid) || pid < 1) return false;
    try {
        process.kill(pid, 0);
        if (process.platform === 'win32') {
            const encoded = guardianScript.replace(/'/g, "''");
            const check = `$p=Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}'; if($p -and $p.Name -eq 'node.exe' -and $p.CommandLine -and $p.CommandLine.Contains('${encoded}')){'owned'}`;
            return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', check], { windowsHide: true, timeout: 5000, encoding: 'utf8' }).trim() === 'owned';
        }
        return verifyNodeProcessCommandLine(pid, [guardianScript]) === 'owned';
    } catch { return false; }
}

function ensureGuardian() {
    const settingsPath = path.resolve(root,'..','suite','settings.cjs');
    if (fs.existsSync(settingsPath) && !require(settingsPath).readSettings().guardian) return { disabled: true };
    let pid;
    try { pid = Number(fs.readFileSync(pidFile, 'utf8').trim()); } catch {}
    if (guardianAlive(pid)) return { running: true, pid };
    const child = spawn(nodeBin, [guardianScript], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {}); child.unref();
    return { started: true, pid: child.pid };
}

function getLatestBackendCodeMtimeMs() {
    const suiteRoot = path.resolve(root, '..');
    const files = [
        path.join(suiteRoot, 'antigravity-account-switcher', 'core', 'daemon.mjs'),
        path.join(suiteRoot, 'antigravity-account-switcher', 'core', 'api-handler.mjs'),
        path.join(suiteRoot, 'suite', 'api.mjs'),
        path.join(suiteRoot, 'suite', 'token-stats.cjs'),
        path.join(suiteRoot, 'suite', 'antigravity-telemetry.cjs'),
    ];
    let latest = 0;
    for (const f of files) {
        try {
            const st = fs.statSync(f);
            if (st.mtimeMs > latest) latest = st.mtimeMs;
        } catch {}
    }
    return latest;
}

function sleepSyncMs(ms) {
    try {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    } catch {}
}

async function ensureSwitcherDaemon() {
    const daemon = path.resolve(root, '..', 'antigravity-account-switcher', 'core', 'daemon.mjs');
    try {
        const health = await fetch('http://127.0.0.1:19823/api/health', { signal: AbortSignal.timeout(1500) }).then(r => r.json());
        if (health.ok && health.service === 'antigravity-account-switcher') {
            const suiteRootNorm = path.resolve(root, '..').toLowerCase();
            const healthRootNorm = health.runtimeRoot ? path.resolve(String(health.runtimeRoot)).toLowerCase() : '';
            const sameRuntime = !healthRootNorm || healthRootNorm === suiteRootNorm;
            const latestCodeMtime = getLatestBackendCodeMtimeMs();
            const isStaleCode = sameRuntime &&
                !health.inproc &&
                Number.isInteger(health.pid) &&
                health.pid > 1 &&
                (Number(health.activeRequests) || 0) === 0 &&
                (!Number.isFinite(Number(health.startedAt)) || latestCodeMtime > Number(health.startedAt) + 1000);
            if (!isStaleCode) {
                return { running: true, pid: health.pid };
            }
            // 磁盘后台代码已更新且当前无活跃请求：优雅替换陈旧后台进程，避免旧路由 404
            try {
                process.kill(health.pid, 'SIGKILL');
                for (let i = 0; i < 12; i++) {
                    sleepSyncMs(120);
                    try {
                        process.kill(health.pid, 0);
                    } catch {
                        break;
                    }
                }
            } catch {
                return { running: true, pid: health.pid };
            }
        } else {
            throw Error('Port 19823 is occupied by an unexpected service');
        }
    } catch (error) {
        if (/occupied/.test(error.message)) throw error;
    }
    if (!fs.existsSync(daemon)) throw Error('Switcher daemon script is missing');
    const child = spawn(nodeBin, [daemon], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {}); child.unref();
    return { started: true, pid: child.pid };
}

module.exports = { guardianAlive, ensureGuardian, ensureSwitcherDaemon, guardianScript, pidFile, nodeBin };
