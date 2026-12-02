import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  getAccountsWithActiveSync,
  switchToAccount,
  getSwitchStatus,
  startOAuthAddAccountFlow,
  getOAuthFlowStatus,
  completeOAuthManually,
  addAccountByRefreshToken,
  updateAccountMeta,
  removeAccount,
  refreshAccountQuota,
} from "./account-manager.mjs";
import { handleSuiteApi } from '../../suite/api.mjs';
import suiteSettings from '../../suite/settings.cjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let cachedModelApi = undefined;
async function loadModelApiHandler() {
  if (cachedModelApi !== undefined) return cachedModelApi;
  const target = path.resolve(__dirname, "../../antigravity-model-switcher/core/api-handler.mjs");
  if (!fs.existsSync(target)) {
    cachedModelApi = null;
    return null;
  }
  try {
    cachedModelApi = await import(pathToFileURL(target).href);
  } catch {
    cachedModelApi = null;
  }
  return cachedModelApi;
}

const MAX_BODY_BYTES = 2 * 1024 * 1024;
let bgEnrichChain = Promise.resolve();
const bgEnrichQueued = new Set();

function enqueueBackgroundQuotaRefresh(email) {
  const key = String(email || "").trim().toLowerCase();
  if (!key || bgEnrichQueued.has(key)) return;
  bgEnrichQueued.add(key);
  bgEnrichChain = bgEnrichChain
    .then(() => refreshAccountQuota(email).catch(() => {}))
    .finally(() => {
      bgEnrichQueued.delete(key);
    });
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let rejected = false;
    req.on("data", (c) => {
      if (rejected) return;
      totalBytes += c.length;
      if (totalBytes > MAX_BODY_BYTES) {
        rejected = true;
        const err = new Error("请求体过大");
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      if (rejected) return;
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        const parseErr = new Error("请求体不是合法的 JSON");
        parseErr.statusCode = 400;
        reject(parseErr);
      }
    });
    req.on("error", (err) => {
      if (!rejected) reject(err);
    });
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Private-Network": "true",
  });
  res.end(JSON.stringify(payload));
}

export async function handleAccountApiRequest(req, res, pathname) {
  if(req.headers?.origin&&!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.origin)){
    sendJson(res,403,{ok:false,error:'仅允许本机 Antigravity 界面访问账号 API'});return true;
  }
  if (await handleSuiteApi(req,res,pathname)) return true;
  const suite = suiteSettings.readSettings();
  if (pathname && pathname.startsWith("/api/models")) {
    if (req.method === "OPTIONS") {
      sendJson(res, 200, { ok: true });
      return true;
    }
    if (!suiteSettings.isModuleInstalled("api", suite)) {
      sendJson(res, 501, { ok: false, error: "中转 API 模型模块未安装" });
      return true;
    }
    const modelApi = await loadModelApiHandler();
    if (!modelApi) {
      sendJson(res, 501, { ok: false, error: "中转 API 模型模块未安装" });
      return true;
    }
    if (!suite.api) {
      sendJson(res, 403, { ok: false, error: "该功能已在增强套件控制中心关闭" });
      return true;
    }
    const urlObj = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
    return await modelApi.handleModelApiRequest(req, res, pathname, urlObj.searchParams);
  }

  if (req.method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (!suiteSettings.isModuleInstalled("accounts", suite)) {
    sendJson(res, 501, { ok: false, error: "多账号切换模块未安装" });
    return true;
  }
  if (!suite.accounts) {
    sendJson(res, 403, { ok: false, error: "该功能已在增强套件控制中心关闭" });
    return true;
  }

  try {
    // GET /api/accounts
    if (pathname === "/api/accounts" && req.method === "GET") {
      const data = getAccountsWithActiveSync();
      // Trigger serialized non-blocking background enrichment if any account lacks picture or quota
      for (const acc of data.accounts) {
        if (!acc.picture || !acc.quotaSummary) {
          enqueueBackgroundQuotaRefresh(acc.email);
        }
      }
      sendJson(res, 200, { ok: true, ...data });
      return true;
    }

    // POST /api/accounts/quota
    if (pathname === "/api/accounts/quota" && req.method === "POST") {
      const body = await readRequestBody(req);
      if (body.email) {
        await refreshAccountQuota(body.email);
      } else {
        const current = getAccountsWithActiveSync();
        for (const acc of current.accounts) {
          try {
            await refreshAccountQuota(acc.email);
          } catch {}
        }
      }
      const data = getAccountsWithActiveSync();
      sendJson(res, 200, { ok: true, ...data });
      return true;
    }

    // GET /api/switch/status
    if (pathname === "/api/switch/status" && req.method === "GET") {
      sendJson(res, 200, { ok: true, status: getSwitchStatus() });
      return true;
    }

    // POST /api/switch
    if (pathname === "/api/switch" && req.method === "POST") {
      const body = await readRequestBody(req);
      const target = body.email || body.id;
      if (!target) {
        sendJson(res, 400, { ok: false, error: "请提供要切换的账号 (email 或 id)" });
        return true;
      }
      const result = await switchToAccount(target);
      sendJson(res, 200, result);
      return true;
    }

    // POST /api/oauth/start
    if (pathname === "/api/oauth/start" && req.method === "POST") {
      const body = await readRequestBody(req);
      const flow = await startOAuthAddAccountFlow({
        openBrowser: body.openBrowser !== false,
        customLabel: body.label || "",
      });
      sendJson(res, 200, { ok: true, ...flow });
      return true;
    }

    // GET /api/oauth/status
    if (pathname === "/api/oauth/status" && req.method === "GET") {
      const status = getOAuthFlowStatus();
      if (status.status === "completed" && status.account) {
        enqueueBackgroundQuotaRefresh(status.account.email);
      }
      sendJson(res, 200, { ok: true, ...status });
      return true;
    }

    // POST /api/oauth/manual
    if (pathname === "/api/oauth/manual" && req.method === "POST") {
      const body = await readRequestBody(req);
      const saved = await completeOAuthManually(body.codeOrUrl, body.label || "");
      enqueueBackgroundQuotaRefresh(saved.email);
      const data = getAccountsWithActiveSync();
      sendJson(res, 200, { ok: true, account: saved, ...data });
      return true;
    }

    // POST /api/accounts/import-token
    if (pathname === "/api/accounts/import-token" && req.method === "POST") {
      const body = await readRequestBody(req);
      const saved = await addAccountByRefreshToken(body.refreshToken, body.label || "");
      enqueueBackgroundQuotaRefresh(saved.email);
      const data = getAccountsWithActiveSync();
      sendJson(res, 200, { ok: true, account: saved, ...data });
      return true;
    }

    // PUT /api/accounts/meta
    if (pathname === "/api/accounts/meta" && (req.method === "PUT" || req.method === "POST")) {
      const body = await readRequestBody(req);
      updateAccountMeta(body.email || body.id, {
        label: body.label,
        name: body.name,
      });
      const data = getAccountsWithActiveSync();
      sendJson(res, 200, { ok: true, ...data });
      return true;
    }

    // DELETE /api/accounts
    if (pathname === "/api/accounts/delete" && (req.method === "POST" || req.method === "DELETE")) {
      const body = await readRequestBody(req);
      removeAccount(body.email || body.id);
      const data = getAccountsWithActiveSync();
      sendJson(res, 200, { ok: true, ...data });
      return true;
    }

    return false;
  } catch (err) {
    const status = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
    sendJson(res, status, {
      ok: false,
      error: err.message || String(err),
    });
    return true;
  }
}
