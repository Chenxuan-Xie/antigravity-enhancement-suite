import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { handleAccountApiRequest } from "./api-handler.mjs";
import suiteSettings from '../../suite/settings.cjs';
import agyPaths from '../../antigravity-claude-skin/tools/agy-paths.cjs';
import platformUtils from '../../antigravity-claude-skin/tools/platform-utils.cjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let modelApiModulePromise = null;
function getActiveModelRequestCountSafe() {
  if (modelApiModulePromise && modelApiModulePromise._loaded) {
    return modelApiModulePromise._loaded.getActiveModelRequestCount?.() || 0;
  }
  return 0;
}
const modelApiPath = path.resolve(__dirname, '../../antigravity-model-switcher/core/api-handler.mjs');
if (fs.existsSync(modelApiPath)) {
  modelApiModulePromise = import(pathToFileURL(modelApiPath).href)
    .then((mod) => { if (modelApiModulePromise) modelApiModulePromise._loaded = mod; return mod; })
    .catch(() => null);
}
const PANEL_DIR = path.resolve(__dirname, "..", "plugin", "sidecars", "panel");
const LOG_FILE = path.join(__dirname, "..", "data", "daemon.log");
const MAX_LOG_BYTES = 2 * 1024 * 1024;
const PORT = Number(process.env.AGY_SWITCHER_PORT || 19823);
const DAEMON_STARTED_AT = Date.now();
let lifecycleGuard = null;

function isPathInsideDir(baseDir, candidatePath) {
  const normBase = path.resolve(baseDir);
  const normTarget = path.resolve(candidatePath);
  const cmpBase = process.platform === "win32" ? normBase.toLowerCase() : normBase;
  const cmpTarget = process.platform === "win32" ? normTarget.toLowerCase() : normTarget;
  const prefix = cmpBase.endsWith(path.sep) ? cmpBase : cmpBase + path.sep;
  return cmpTarget.startsWith(prefix);
}

function log(msg) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    try {
      if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > MAX_LOG_BYTES) {
        fs.writeFileSync(LOG_FILE, `[${new Date().toISOString()}] Log rotated (>2MB)\n`, "utf8");
      }
    } catch {}
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`, "utf8");
  } catch {}
}

if (!globalThis.__AGY_INPROC_SWITCHER__) {
  process.on("uncaughtException", (err) => {
    log(`UncaughtException (kept alive): ${err && (err.stack || err.message || err)}`);
  });
  process.on("unhandledRejection", (reason) => {
    log(`UnhandledRejection (kept alive): ${reason && (reason.stack || reason.message || reason)}`);
  });
  process.on("exit", (code) => {
    log(`Process exiting (PID ${process.pid}) with code=${code}`);
  });
  const ignoredSignals = process.platform === "win32"
    ? ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]
    : ["SIGINT", "SIGTERM", "SIGHUP"];
  for (const sig of ignoredSignals) {
    try {
      process.on(sig, () => {
        log(`Received signal ${sig} on PID ${process.pid} (ignoring to stay alive)`);
      });
    } catch {}
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

export function ensureLocalSwitcherServer() {
  if (globalThis.__AGY_SWITCHER_SERVER_LISTENING__) {
    return globalThis.__AGY_SWITCHER_SERVER__;
  }

  const server = http.createServer(async (req, res) => {
    req.on("error", () => {});
    res.on("error", () => {});

    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);

      if (url.pathname === "/api/health") {
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Private-Network": "true",
        });
        res.end(
          JSON.stringify({
            ok: true,
            service: "antigravity-account-switcher",
            port: PORT,
            pid: process.pid,
            startedAt: DAEMON_STARTED_AT,
            inproc: Boolean(globalThis.__AGY_INPROC_SWITCHER__),
            runtimeRoot: path.resolve(__dirname,'../..'),
            activeRequests: getActiveModelRequestCountSafe(),
          })
        );
        return;
      }

      if (url.pathname.startsWith("/api/")) {
        // 排除 /api/health，仅在前端业务接口活跃通信时刷新活跃时间，避免误判离线
        lifecycleGuard?.markApiActivity();
        const handled = await handleAccountApiRequest(req, res, url.pathname);
        if (handled) return;
      }

      const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
      const filePath = path.resolve(PANEL_DIR, rel);
      if (isPathInsideDir(PANEL_DIR, filePath) && fs.existsSync(filePath)) {
        const realPanelDir = fs.existsSync(PANEL_DIR) ? fs.realpathSync(PANEL_DIR) : PANEL_DIR;
        const realFile = fs.realpathSync(filePath);
        if (isPathInsideDir(realPanelDir, realFile) && fs.statSync(realFile).isFile()) {
          const ext = path.extname(realFile);
          res.writeHead(200, {
            "Content-Type": MIME[ext] || "application/octet-stream",
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": "*",
          });
          res.end(fs.readFileSync(realFile));
          return;
        }
      }

      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      });
      res.end("Not Found");
    } catch (err) {
      log(`Request handler error: ${err.message}`);
      if (!res.headersSent) {
        res.writeHead(500, {
          "Content-Type": "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
        });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    }
  });

  server.on("error", (err) => {
    if (err && err.code === "EADDRINUSE") {
      if (!globalThis.__AGY_INPROC_SWITCHER__) {
        process.exit(0);
      }
      return;
    }
    log(`Server error: ${err.message}`);
  });

  server.listen(PORT, "127.0.0.1", () => {
    globalThis.__AGY_SWITCHER_SERVER_LISTENING__ = true;
    log(
      `Listening on http://127.0.0.1:${PORT} (PID ${process.pid}, inproc=${Boolean(
        globalThis.__AGY_INPROC_SWITCHER__
      )})`
    );
  });

  globalThis.__AGY_SWITCHER_SERVER__ = server;
  return server;
}

ensureLocalSwitcherServer();

// Start local opt-in API reverse proxy ONLY when explicitly enabled AND installed (default OFF).
try {
  const proxyServerPath = path.resolve(__dirname, '../../antigravity-reverse-proxy/core/proxy-server.mjs');
  if (suiteSettings.readSettings().reverseProxy && fs.existsSync(proxyServerPath)) {
    import(pathToFileURL(proxyServerPath).href)
      .then((m) => m.syncReverseProxyState?.(true))
      .catch((err) => log(`Reverse proxy auto-start warning: ${err.message}`));
  }
} catch (err) {
  log(`Reverse proxy startup check warning: ${err.message}`);
}

// Sync opt-in standalone desktop floating pet window on daemon boot (default OFF).
try {
  if (suiteSettings.readSettings().geminiPet) {
    import(pathToFileURL(path.resolve(__dirname, '../../suite/api.mjs')).href)
      .then((m) => m.syncDesktopPetRuntime?.())
      .catch((err) => log(`Desktop pet auto-start warning: ${err.message}`));
  }
} catch (err) {
  log(`Desktop pet startup check warning: ${err.message}`);
}

// Recovery is optional. Without it, an installed suite backend retires when
// its app is closed, rather than becoming an unwanted permanent background job.
if ((process.platform === 'win32' || process.platform === 'darwin') && !globalThis.__AGY_INPROC_SWITCHER__) {
  lifecycleGuard = platformUtils.createAppLifecycleGuard({
    activeGraceMs: 25000,
    stoppedThreshold: 3,
    getActiveRequests: getActiveModelRequestCountSafe,
    isKeepAliveEnabled: () => {
      const curSettings = suiteSettings.readSettings();
      return Boolean(curSettings.guardian || curSettings.reverseProxy);
    },
    resolveTargetExe: () => {
      const manifestFile = path.join(suiteSettings.root, 'data', 'install-manifest.json');
      if (!fs.existsSync(manifestFile)) return '';
      const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
      let exe = manifest.resourcesDir ? agyPaths.resolveAppExecutable(manifest.resourcesDir) : '';
      if (!exe || !fs.existsSync(exe)) {
        const refreshedRes = agyPaths.resolveResourcesDir({ refresh: true });
        exe = refreshedRes ? agyPaths.resolveAppExecutable(refreshedRes) : '';
      }
      return exe;
    },
    probeRunning: platformUtils.isAppExecutableRunning,
    onRetire: () => process.exit(0),
    log,
  });
  const lifecycle = setInterval(() => {
    try {
      lifecycleGuard.tick();
    } catch (error) {
      log('Lifecycle check: ' + error.message);
    }
  }, 20000);
  lifecycle.unref();
}
