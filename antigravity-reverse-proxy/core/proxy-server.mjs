import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import tls from "node:tls";
import { fileURLToPath } from "node:url";
import {
  loadAccountsStore,
  getAccountsWithActiveSync,
  ensureFreshAccountToken,
  resolveCloudCodeContext,
  getAntigravityClientUserAgent,
  getSystemProxyUrl,
  httpsRequestJson,
} from "../../antigravity-account-switcher/core/account-manager.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODULE_DIR = path.resolve(__dirname, "..");
const ROOT_DIR = path.resolve(__dirname, "../..");
const DEFAULT_CONFIG_FILE = path.join(MODULE_DIR, "data", "reverse-proxy.json");
const LEGACY_CONFIG_FILE = path.join(ROOT_DIR, "data", "reverse-proxy.json");
const CLOUDCODE_BASES = [
  "https://daily-cloudcode-pa.googleapis.com",
  "https://cloudcode-pa.googleapis.com",
];

const DEFAULT_FALLBACK_MODELS = [
  "gemini-2.5-pro",
  "gemini-2.5-flash",
  "gemini-3-pro",
  "gemini-3-flash",
  "gemini-3.1-flash-lite",
  "claude-sonnet-4-6",
  "claude-opus-4-6-thinking",
  "gpt-oss-120b-medium",
];

export const RISK_NOTICE_ZH =
  "风险提示：反代存在风险，可能导致账号 Antigravity 功能被封禁或封号。本功能默认关闭，请仅在充分了解风险后按需谨慎启用。";
export const RISK_NOTICE_EN =
  "Risk Warning: Reverse-proxying carries risk and may lead to Antigravity feature suspension or Google account bans. Disabled by default; enable only if you accept the risk.";

let proxyServer = null;
let listeningPort = 0;
let lastServerError = "";
let rrCursor = 0;
const cooldownMap = new Map(); // email -> { until, strikes, reason }
const stickyMap = new Map(); // sessionKey -> { email, touchedAt }
const accountMetrics = new Map(); // email -> { requests, errors, lastUsedAt }
const gatewayStats = {
  startedAt: null,
  totalRequests: 0,
  successCount: 0,
  errorCount: 0,
  failoverCount: 0,
};
let customUpstreamTransport = null; // optional test hook

function configFilePath() {
  return process.env.AGY_REVERSE_PROXY_CONFIG_FILE || DEFAULT_CONFIG_FILE;
}

function generateLocalApiKey() {
  return `sk-agy-local-${crypto.randomBytes(16).toString("hex")}`;
}

export function normalizeConfig(raw = {}) {
  const port = Number.isInteger(Number(raw.port)) ? Number(raw.port) : 19824;
  if (port < 1024 || port > 65535 || port === 19823) {
    throw new Error("反代端口须在 1024–65535 之间且不能与 19823 冲突");
  }
  const strategy = ["round-robin", "highest-quota", "sticky"].includes(raw.strategy)
    ? raw.strategy
    : "round-robin";
  const apiKey =
    typeof raw.apiKey === "string" && raw.apiKey.trim().length >= 8
      ? raw.apiKey.trim()
      : generateLocalApiKey();
  const poolEmails = Array.isArray(raw.poolEmails)
    ? [...new Set(raw.poolEmails.map((e) => String(e || "").trim().toLowerCase()).filter(Boolean))]
    : [];
  return {
    port,
    apiKey,
    strategy,
    poolEmails,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

export function readReverseProxyConfig() {
  const file = configFilePath();
  if (!fs.existsSync(file) && file === DEFAULT_CONFIG_FILE && fs.existsSync(LEGACY_CONFIG_FILE)) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.copyFileSync(LEGACY_CONFIG_FILE, file);
    } catch {}
  }
  if (!fs.existsSync(file)) {
    const initial = normalizeConfig({ port: 19824, strategy: "round-robin", poolEmails: [] });
    return saveReverseProxyConfig(initial);
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    return normalizeConfig(parsed);
  } catch {
    const fallback = normalizeConfig({ port: 19824, strategy: "round-robin", poolEmails: [] });
    return saveReverseProxyConfig(fallback);
  }
}

export function saveReverseProxyConfig(patch = {}) {
  const file = configFilePath();
  let current = { port: 19824, strategy: "round-robin", poolEmails: [] };
  if (fs.existsSync(file)) {
    try {
      current = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    } catch {}
  }
  const next = normalizeConfig({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(temp, JSON.stringify(next, null, 2) + "\n", "utf8");
  fs.renameSync(temp, file);
  return next;
}

export function rotateReverseProxyApiKey() {
  return saveReverseProxyConfig({ apiKey: generateLocalApiKey() });
}

export function setUpstreamTransportForTests(fn) {
  customUpstreamTransport = typeof fn === "function" ? fn : null;
}

export function resetProxyRuntimeStateForTests() {
  rrCursor = 0;
  cooldownMap.clear();
  stickyMap.clear();
  accountMetrics.clear();
  gatewayStats.totalRequests = 0;
  gatewayStats.successCount = 0;
  gatewayStats.errorCount = 0;
  gatewayStats.failoverCount = 0;
}

/**
 * Canonicalize model IDs across OpenAI / Anthropic / Gemini clients (inspired by Antigravity-Manager)
 */
export function normalizeTargetModel(input = "") {
  let id = String(input || "").trim();
  if (!id) return "gemini-2.5-pro";
  for (const prefix of ["anthropic/", "openai/", "google/", "models/"]) {
    if (id.toLowerCase().startsWith(prefix)) {
      id = id.slice(prefix.length);
    }
  }
  id = id.replace(/\[[^\]]+\]/g, "").trim();
  const lower = id.toLowerCase();
  if (lower.includes("claude")) {
    let normalized = lower.replace(/claude-open-/g, "claude-opus-");
    normalized = normalized.replace(/(\d+)\.(\d{1,2})(?!\d)/g, "$1-$2");
    const aliases = {
      "claude-sonnet-4-6-thinking": "claude-sonnet-4-6",
      "claude-opus-4-6": "claude-opus-4-6-thinking",
    };
    return aliases[normalized] || normalized;
  }
  const directAliases = {
    "gpt-oss-120b": "gpt-oss-120b-medium",
    "gemini-flash-latest": "gemini-2.5-flash",
    "gemini-pro-latest": "gemini-2.5-pro",
  };
  return directAliases[lower] || id;
}

function extractLowestGeminiQuota(account) {
  const groups = account?.quotaSummary?.groups;
  if (!Array.isArray(groups)) return null;
  let minPct = null;
  for (const g of groups) {
    const isGem = /gemini/i.test(String(g?.displayName || ""));
    for (const b of g?.buckets || []) {
      if (typeof b?.remainingPercent !== "number") continue;
      if (isGem || minPct === null) {
        if (minPct === null || b.remainingPercent < minPct) {
          minPct = b.remainingPercent;
        }
      }
    }
  }
  return minPct;
}

export function listPoolAccounts(config = readReverseProxyConfig()) {
  let synced = null;
  try {
    synced = getAccountsWithActiveSync();
  } catch {
    const store = loadAccountsStore();
    synced = {
      accounts: (store.accounts || []).map((a) => ({
        id: a.id,
        email: a.email,
        name: a.name || a.email,
        label: a.label || "",
        isCurrent: false,
        hasRefreshToken: Boolean(a.refresh_token),
        planTier: a.planTier || "",
        authError: a.authError || "",
        quotaSummary: a.quotaSummary || null,
      })),
    };
  }
  const poolSet = new Set((config.poolEmails || []).map((e) => e.toLowerCase()));
  const now = Date.now();
  return (synced.accounts || [])
    .filter((acc) => acc.email && acc.hasRefreshToken)
    .map((acc) => {
      const key = acc.email.toLowerCase();
      const cd = cooldownMap.get(key);
      const activeCooldownUntil = cd && cd.until > now ? cd.until : 0;
      const metrics = accountMetrics.get(key) || { requests: 0, errors: 0, lastUsedAt: null };
      return {
        id: acc.id,
        email: acc.email,
        name: acc.name || acc.email.split("@")[0],
        label: acc.label || "",
        planTier: acc.planTier || "",
        isCurrent: Boolean(acc.isCurrent),
        inPool: poolSet.has(key),
        quotaPercent: extractLowestGeminiQuota(acc),
        authError: acc.authError || "",
        cooldownUntil: activeCooldownUntil,
        cooldownReason: activeCooldownUntil ? cd.reason : "",
        requests: metrics.requests,
        errors: metrics.errors,
        lastUsedAt: metrics.lastUsedAt,
      };
    });
}

export function getReverseProxyStatus(enabledFlag = false) {
  const config = readReverseProxyConfig();
  const accounts = listPoolAccounts(config);
  const selectedAccounts = accounts.filter((a) => a.inPool);
  const activePort = listeningPort || config.port;
  return {
    enabled: Boolean(enabledFlag),
    running: Boolean(proxyServer && proxyServer.listening),
    host: "127.0.0.1",
    port: config.port,
    activePort,
    baseUrl: `http://127.0.0.1:${activePort}`,
    openaiBaseUrl: `http://127.0.0.1:${activePort}/v1`,
    anthropicBaseUrl: `http://127.0.0.1:${activePort}`,
    geminiBaseUrl: `http://127.0.0.1:${activePort}/v1beta`,
    apiKey: config.apiKey,
    strategy: config.strategy,
    poolEmails: config.poolEmails,
    selectedCount: selectedAccounts.length,
    authorizedCount: accounts.length,
    accounts,
    stats: { ...gatewayStats },
    lastError: lastServerError,
    riskNotice: { zh: RISK_NOTICE_ZH, en: RISK_NOTICE_EN },
  };
}

export function selectPoolCandidates(accounts, config, sessionKey = "") {
  const poolSet = new Set((config.poolEmails || []).map((e) => e.toLowerCase()));
  const eligible = (accounts || []).filter(
    (a) => a.email && a.refresh_token && poolSet.has(a.email.toLowerCase())
  );
  if (eligible.length === 0) return [];

  const now = Date.now();
  const healthy = [];
  const cooling = [];
  for (const acc of eligible) {
    const key = acc.email.toLowerCase();
    const cd = cooldownMap.get(key);
    if (cd && cd.until > now) cooling.push({ acc, until: cd.until });
    else healthy.push(acc);
  }
  cooling.sort((a, b) => a.until - b.until);

  let orderedHealthy = [...healthy];
  if (config.strategy === "highest-quota") {
    orderedHealthy.sort((a, b) => (extractLowestGeminiQuota(b) ?? -1) - (extractLowestGeminiQuota(a) ?? -1));
  } else if (config.strategy === "sticky" && sessionKey) {
    const existing = stickyMap.get(sessionKey);
    if (existing && now - existing.touchedAt < 15 * 60_000) {
      const idx = orderedHealthy.findIndex((a) => a.email.toLowerCase() === existing.email);
      if (idx > 0) {
        const [pinned] = orderedHealthy.splice(idx, 1);
        orderedHealthy.unshift(pinned);
      }
    } else if (orderedHealthy.length > 1) {
      const hash = crypto.createHash("sha256").update(sessionKey).digest()[0];
      const offset = hash % orderedHealthy.length;
      orderedHealthy = [...orderedHealthy.slice(offset), ...orderedHealthy.slice(0, offset)];
    }
  } else if (orderedHealthy.length > 1) {
    const offset = rrCursor % orderedHealthy.length;
    rrCursor = (rrCursor + 1) % 1_000_000;
    orderedHealthy = [...orderedHealthy.slice(offset), ...orderedHealthy.slice(0, offset)];
  }

  return [...orderedHealthy, ...cooling.map((x) => x.acc)];
}

function recordAccountCooldown(email, statusCode, retryAfterHeader = "") {
  const key = email.toLowerCase();
  const prev = cooldownMap.get(key);
  const strikes = prev && prev.until > Date.now() - 300_000 ? prev.strikes + 1 : 1;
  const retrySec = Number.parseInt(String(retryAfterHeader || ""), 10);
  const baseSec =
    Number.isFinite(retrySec) && retrySec > 0
      ? Math.min(retrySec, 600)
      : statusCode === 429
      ? Math.min(30 * Math.pow(2, strikes - 1), 300)
      : 20;
  cooldownMap.set(key, {
    until: Date.now() + baseSec * 1000,
    strikes,
    reason: `HTTP ${statusCode}`,
  });
}

function recordMetric(email, ok) {
  const key = email.toLowerCase();
  const cur = accountMetrics.get(key) || { requests: 0, errors: 0, lastUsedAt: null };
  cur.requests += 1;
  if (!ok) cur.errors += 1;
  cur.lastUsedAt = new Date().toISOString();
  accountMetrics.set(key, cur);
}

const STICKY_TTL_MS = 30 * 60_000;
const STICKY_MAX_ENTRIES = 2000;

function pruneStickyMap(now = Date.now()) {
  for (const [k, v] of stickyMap.entries()) {
    if (!v || now - v.touchedAt >= STICKY_TTL_MS) {
      stickyMap.delete(k);
    }
  }
  while (stickyMap.size >= STICKY_MAX_ENTRIES) {
    const oldestKey = stickyMap.keys().next().value;
    if (oldestKey === undefined) break;
    stickyMap.delete(oldestKey);
  }
}

function setStickySession(sessionKey, email) {
  if (!sessionKey) return;
  const now = Date.now();
  stickyMap.delete(sessionKey);
  if (stickyMap.size >= STICKY_MAX_ENTRIES) {
    pruneStickyMap(now);
  }
  stickyMap.set(sessionKey, { email: String(email || "").toLowerCase(), touchedAt: now });
}

/**
 * Low-level streaming HTTPS POST with Windows HTTP CONNECT system proxy support & AbortSignal cancellation
 */
function openProxiedHttpsStream(urlStr, headers, bodyStr, timeoutMs = 180000, signal = null) {
  if (signal?.aborted) {
    const abortErr = new Error("Client disconnected");
    abortErr.name = "AbortError";
    abortErr.statusCode = 499;
    return Promise.reject(abortErr);
  }
  const targetUrl = new URL(urlStr);
  const bodyBuf = Buffer.from(bodyStr, "utf8");
  const reqHeaders = {
    ...headers,
    "Content-Length": String(bodyBuf.length),
  };
  const proxyUrlStr = getSystemProxyUrl();

  const attachAbort = (onAbort) => {
    if (!signal) return () => {};
    if (signal.aborted) {
      onAbort();
      return () => {};
    }
    signal.addEventListener("abort", onAbort, { once: true });
    return () => signal.removeEventListener("abort", onAbort);
  };

  const doDirect = () =>
    new Promise((resolve, reject) => {
      let settled = false;
      let detachAbort = () => {};
      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        detachAbort();
        reject(err);
      };
      const req = https.request(
        {
          hostname: targetUrl.hostname,
          port: targetUrl.port || 443,
          path: targetUrl.pathname + targetUrl.search,
          method: "POST",
          headers: reqHeaders,
          timeout: timeoutMs,
        },
        (res) => {
          if (settled) {
            res.destroy();
            return;
          }
          settled = true;
          res.once("close", detachAbort);
          res.once("end", detachAbort);
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            stream: res,
            abort: () => {
              detachAbort();
              try { req.destroy(); } catch {}
              try { res.destroy(); } catch {}
            },
          });
        }
      );
      detachAbort = attachAbort(() => {
        const abortErr = new Error("Client disconnected");
        abortErr.name = "AbortError";
        abortErr.statusCode = 499;
        req.destroy(abortErr);
        finishReject(abortErr);
      });
      req.on("timeout", () => req.destroy(new Error("Upstream request timeout")));
      req.on("error", finishReject);
      req.write(bodyBuf);
      req.end();
    });

  if (!proxyUrlStr) return doDirect();

  return new Promise((resolve, reject) => {
    let proxyUrl;
    try {
      proxyUrl = new URL(proxyUrlStr);
    } catch {
      doDirect().then(resolve, reject);
      return;
    }
    let settled = false;
    let activeSocket = null;
    let activeTlsSocket = null;
    let activeReq = null;
    let activeRes = null;
    let detachAbort = () => {};
    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      detachAbort();
      reject(err);
    };
    const abortAll = (err) => {
      try { connectReq.destroy(); } catch {}
      try { activeReq?.destroy(err); } catch {}
      try { activeRes?.destroy(); } catch {}
      try { activeTlsSocket?.destroy(); } catch {}
      try { activeSocket?.destroy(); } catch {}
    };

    const targetPort = Number(targetUrl.port || 443);
    const connectReq = http.request({
      host: proxyUrl.hostname,
      port: Number(proxyUrl.port || 80),
      method: "CONNECT",
      path: `${targetUrl.hostname}:${targetPort}`,
      timeout: 15000,
    });
    detachAbort = attachAbort(() => {
      const abortErr = new Error("Client disconnected");
      abortErr.name = "AbortError";
      abortErr.statusCode = 499;
      abortAll(abortErr);
      finishReject(abortErr);
    });
    connectReq.on("connect", (res, socket) => {
      activeSocket = socket;
      socket.on("error", finishReject);
      if (signal?.aborted) {
        socket.destroy();
        return;
      }
      if (res.statusCode !== 200) {
        socket.destroy();
        detachAbort();
        doDirect().then(
          (val) => { if (!settled) { settled = true; resolve(val); } },
          finishReject
        );
        return;
      }
      const tlsSocket = tls.connect({ socket, servername: targetUrl.hostname });
      activeTlsSocket = tlsSocket;
      tlsSocket.on("error", finishReject);
      const req = https.request(
        {
          hostname: targetUrl.hostname,
          port: targetPort,
          path: targetUrl.pathname + targetUrl.search,
          method: "POST",
          headers: reqHeaders,
          createConnection: () => tlsSocket,
          timeout: timeoutMs,
        },
        (httpsRes) => {
          activeRes = httpsRes;
          if (settled || signal?.aborted) {
            httpsRes.destroy();
            return;
          }
          settled = true;
          httpsRes.once("close", detachAbort);
          httpsRes.once("end", detachAbort);
          resolve({
            status: httpsRes.statusCode || 0,
            headers: httpsRes.headers,
            stream: httpsRes,
            abort: () => {
              detachAbort();
              abortAll();
            },
          });
        }
      );
      activeReq = req;
      req.on("timeout", () => req.destroy(new Error("Proxied upstream timeout")));
      req.on("error", finishReject);
      req.write(bodyBuf);
      req.end();
    });
    connectReq.on("timeout", () => connectReq.destroy(new Error("Proxy CONNECT timeout")));
    connectReq.on("error", () => {
      if (signal?.aborted) return;
      detachAbort();
      doDirect().then(
        (val) => { if (!settled) { settled = true; resolve(val); } },
        finishReject
      );
    });
    connectReq.end();
  });
}

async function readStreamToString(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function buildV1InternalEnvelope({ project, model, innerRequest }) {
  return {
    project: project || "",
    requestId: `agent-${crypto.randomUUID()}`,
    request: innerRequest,
    model,
    userAgent: "antigravity",
    requestType: "agent",
  };
}

/**
 * Dispatch a v1internal call across user-selected pool accounts with automatic token refresh,
 * CloudCode project resolution, multi-endpoint fallback, and 429/503 cross-account failover.
 */
async function dispatchToCloudCode({ model, innerRequest, stream, sessionKey = "", signal = null }) {
  const config = readReverseProxyConfig();
  const store = loadAccountsStore();
  const candidates = selectPoolCandidates(store.accounts || [], config, sessionKey);
  if (candidates.length === 0) {
    const err = new Error("反代池中未选择任何可用账号，请在「增强套件控制中心 → API 反代」勾选至少一个已授权账号");
    err.statusCode = 503;
    throw err;
  }

  const mappedModel = normalizeTargetModel(model);
  const method = stream ? "streamGenerateContent" : "generateContent";
  const query = stream ? "?alt=sse" : "";
  const ua = getAntigravityClientUserAgent();

  let lastFailure = null;
  for (let i = 0; i < candidates.length; i++) {
    if (signal?.aborted) {
      const abortErr = new Error("Client disconnected");
      abortErr.name = "AbortError";
      abortErr.statusCode = 499;
      throw abortErr;
    }
    const candidate = candidates[i];
    if (i > 0) gatewayStats.failoverCount += 1;

    let account = candidate;
    try {
      account = customUpstreamTransport
        ? candidate
        : await ensureFreshAccountToken(candidate.email, 5 * 60_000);
    } catch (err) {
      recordMetric(candidate.email, false);
      lastFailure = { status: 401, message: err.message };
      continue;
    }

    let project = account.cloudCodeProject || "";
    if (!project && !customUpstreamTransport) {
      try {
        const ctx = await resolveCloudCodeContext(account);
        if (ctx.project) project = ctx.project;
      } catch {}
    }

    const envelope = buildV1InternalEnvelope({
      project,
      model: mappedModel,
      innerRequest,
    });
    const bodyStr = JSON.stringify(envelope);

    for (const base of CLOUDCODE_BASES) {
      if (signal?.aborted) {
        const abortErr = new Error("Client disconnected");
        abortErr.name = "AbortError";
        abortErr.statusCode = 499;
        throw abortErr;
      }
      const url = `${base}/v1internal:${method}${query}`;
      const headers = {
        Authorization: `Bearer ${account.access_token}`,
        "Content-Type": "application/json",
        Accept: stream ? "text/event-stream" : "application/json",
        "User-Agent": ua,
      };

      try {
        const resp = customUpstreamTransport
          ? await customUpstreamTransport({ url, method, model: mappedModel, account, envelope, stream, headers, signal })
          : await openProxiedHttpsStream(url, headers, bodyStr, 180000, signal);

        if (resp.status === 200) {
          recordMetric(account.email, true);
          if (sessionKey) {
            setStickySession(sessionKey, account.email);
          }
          return {
            accountEmail: account.email,
            model: mappedModel,
            stream: resp.stream,
            json: resp.json,
            headers: resp.headers || {},
            abort: resp.abort || (() => { try { resp.stream?.destroy?.(); } catch {} }),
          };
        }

        const errText = resp.text !== undefined ? resp.text : resp.stream ? await readStreamToString(resp.stream) : "";
        lastFailure = { status: resp.status, message: errText.slice(0, 400) };

        if (resp.status === 429 || resp.status === 503) {
          recordAccountCooldown(account.email, resp.status, resp.headers?.["retry-after"]);
          recordMetric(account.email, false);
          break; // rotate immediately to next account in pool
        }
        if (resp.status === 401 || resp.status === 403) {
          recordMetric(account.email, false);
          break; // try next account in pool
        }
        if (resp.status >= 500) {
          continue; // try secondary CloudCode endpoint before rotating account
        }
        // 400 / 404 client payload error: do not rotate accounts unnecessarily
        const clientErr = new Error(errText || `Upstream error HTTP ${resp.status}`);
        clientErr.statusCode = resp.status;
        throw clientErr;
      } catch (err) {
        if (err?.name === "AbortError" || signal?.aborted) {
          throw err;
        }
        if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 401 && err.statusCode !== 403 && err.statusCode !== 429) {
          throw err;
        }
        lastFailure = { status: err.statusCode || 502, message: err.message };
      }
    }
  }

  const finalErr = new Error(
    `反代池内全部 ${candidates.length} 个账号请求失败：${lastFailure?.message || "上游服务暂不可用"}`
  );
  finalErr.statusCode = lastFailure?.status || 503;
  throw finalErr;
}

// ============================================================================
// Protocol Translators: OpenAI <-> Gemini v1internal & Anthropic <-> Gemini v1internal
// ============================================================================

function parseDataUrl(urlStr = "") {
  const m = /^data:([^;]+);base64,(.+)$/i.exec(String(urlStr || ""));
  if (!m) return null;
  return { mimeType: m[1], data: m[2] };
}

function cleanJsonSchema(schema) {
  if (!schema || typeof schema !== "object") return { type: "OBJECT", properties: {} };
  if (Array.isArray(schema)) return schema.map(cleanJsonSchema);
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    if (["$schema", "additionalProperties", "$defs", "definitions", "default", "title"].includes(k)) continue;
    out[k] = typeof v === "object" && v !== null ? cleanJsonSchema(v) : v;
  }
  return out;
}

function pushMergedContent(contents, role, parts) {
  if (!Array.isArray(parts) || parts.length === 0) return;
  const last = contents.length > 0 ? contents[contents.length - 1] : null;
  if (last && last.role === role) {
    last.parts.push(...parts);
  } else {
    contents.push({ role, parts: [...parts] });
  }
}

export function openaiToGeminiRequest(body = {}) {
  const systemParts = [];
  const contents = [];
  const toolCallIdToName = new Map();

  for (const msg of Array.isArray(body.messages) ? body.messages : []) {
    const role = msg.role;
    if (role === "system" || role === "developer") {
      const txt =
        typeof msg.content === "string"
          ? msg.content
          : Array.isArray(msg.content)
          ? msg.content.map((p) => p?.text || "").filter(Boolean).join("\n")
          : "";
      if (txt) systemParts.push({ text: txt });
      continue;
    }

    if (role === "tool") {
      const name = msg.name || toolCallIdToName.get(msg.tool_call_id) || "tool";
      let resultObj;
      try {
        resultObj = typeof msg.content === "string" ? JSON.parse(msg.content) : msg.content;
      } catch {
        resultObj = { result: String(msg.content ?? "") };
      }
      if (!resultObj || typeof resultObj !== "object" || Array.isArray(resultObj)) {
        resultObj = { result: resultObj };
      }
      // Merge parallel tool responses into a single user turn to avoid Gemini 400 on consecutive user roles.
      pushMergedContent(contents, "user", [
        {
          functionResponse: {
            id: msg.tool_call_id || undefined,
            name,
            response: resultObj,
          },
        },
      ]);
      continue;
    }

    const parts = [];
    if (typeof msg.content === "string" && msg.content.length > 0) {
      parts.push({ text: msg.content });
    } else if (Array.isArray(msg.content)) {
      for (const item of msg.content) {
        if (!item) continue;
        if (item.type === "text" && item.text) {
          parts.push({ text: item.text });
        } else if (item.type === "image_url" && item.image_url?.url) {
          const inline = parseDataUrl(item.image_url.url);
          if (inline) parts.push({ inlineData: inline });
        }
      }
    }

    if (role === "assistant" && Array.isArray(msg.tool_calls)) {
      for (const tc of msg.tool_calls) {
        const fnName = tc?.function?.name || "tool";
        if (tc.id) toolCallIdToName.set(tc.id, fnName);
        let parsedArgs = {};
        try {
          parsedArgs =
            typeof tc?.function?.arguments === "string"
              ? JSON.parse(tc.function.arguments || "{}")
              : tc?.function?.arguments || {};
        } catch {}
        parts.push({
          functionCall: {
            id: tc.id || undefined,
            name: fnName,
            args: parsedArgs,
          },
        });
      }
    }

    if (parts.length > 0) {
      pushMergedContent(contents, role === "assistant" ? "model" : "user", parts);
    }
  }

  const req = { contents };
  if (systemParts.length > 0) {
    req.systemInstruction = { role: "user", parts: systemParts };
  }

  const generationConfig = {};
  if (typeof body.temperature === "number") generationConfig.temperature = body.temperature;
  if (typeof body.top_p === "number") generationConfig.topP = body.top_p;
  if (typeof body.max_tokens === "number" || typeof body.max_completion_tokens === "number") {
    generationConfig.maxOutputTokens = Number(body.max_completion_tokens || body.max_tokens);
  }
  if (Array.isArray(body.stop) && body.stop.length > 0) generationConfig.stopSequences = body.stop;
  else if (typeof body.stop === "string" && body.stop) generationConfig.stopSequences = [body.stop];

  if (body.reasoning_effort) {
    const budgetMap = { low: 2048, medium: 8192, high: 16384 };
    const budget = budgetMap[String(body.reasoning_effort).toLowerCase()];
    if (budget) {
      generationConfig.thinkingConfig = { includeThoughts: true, thinkingBudget: budget };
    }
  }
  if (Object.keys(generationConfig).length > 0) req.generationConfig = generationConfig;

  if (Array.isArray(body.tools) && body.tools.length > 0) {
    const declarations = body.tools
      .filter((t) => t?.type === "function" && t.function?.name)
      .map((t) => ({
        name: t.function.name,
        description: t.function.description || "",
        parameters: cleanJsonSchema(t.function.parameters),
      }));
    if (declarations.length > 0) req.tools = [{ functionDeclarations: declarations }];
  }

  return req;
}

export function anthropicToGeminiRequest(body = {}) {
  const systemParts = [];
  if (typeof body.system === "string" && body.system) {
    systemParts.push({ text: body.system });
  } else if (Array.isArray(body.system)) {
    for (const blk of body.system) {
      if (blk?.type === "text" && blk.text) systemParts.push({ text: blk.text });
    }
  }

  const contents = [];
  const toolUseIdToName = new Map();

  for (const msg of Array.isArray(body.messages) ? body.messages : []) {
    const role = msg.role === "assistant" ? "model" : "user";
    const parts = [];
    if (typeof msg.content === "string") {
      if (msg.content) parts.push({ text: msg.content });
    } else if (Array.isArray(msg.content)) {
      for (const blk of msg.content) {
        if (!blk) continue;
        if (blk.type === "text" && blk.text) {
          parts.push({ text: blk.text });
        } else if (blk.type === "image" && blk.source?.type === "base64") {
          parts.push({
            inlineData: {
              mimeType: blk.source.media_type || "image/png",
              data: blk.source.data || "",
            },
          });
        } else if (blk.type === "tool_use") {
          if (blk.id && blk.name) toolUseIdToName.set(blk.id, blk.name);
          parts.push({
            functionCall: {
              id: blk.id || undefined,
              name: blk.name || "tool",
              args: blk.input || {},
            },
          });
        } else if (blk.type === "tool_result") {
          const name = toolUseIdToName.get(blk.tool_use_id) || "tool";
          const contentText =
            typeof blk.content === "string"
              ? blk.content
              : Array.isArray(blk.content)
              ? blk.content.map((c) => c?.text || "").join("\n")
              : JSON.stringify(blk.content ?? "");
          parts.push({
            functionResponse: {
              id: blk.tool_use_id || undefined,
              name,
              response: { result: contentText },
            },
          });
        }
      }
    }
    if (parts.length > 0) pushMergedContent(contents, role, parts);
  }

  const req = { contents };
  if (systemParts.length > 0) req.systemInstruction = { role: "user", parts: systemParts };

  const generationConfig = {};
  if (typeof body.temperature === "number") generationConfig.temperature = body.temperature;
  if (typeof body.top_p === "number") generationConfig.topP = body.top_p;
  if (typeof body.max_tokens === "number") generationConfig.maxOutputTokens = body.max_tokens;
  if (Array.isArray(body.stop_sequences) && body.stop_sequences.length > 0) {
    generationConfig.stopSequences = body.stop_sequences;
  }
  if (body.thinking?.type === "enabled") {
    generationConfig.thinkingConfig = {
      includeThoughts: true,
      thinkingBudget: Number(body.thinking.budget_tokens || 8192),
    };
  }
  if (Object.keys(generationConfig).length > 0) req.generationConfig = generationConfig;

  if (Array.isArray(body.tools) && body.tools.length > 0) {
    const declarations = body.tools
      .filter((t) => t?.name)
      .map((t) => ({
        name: t.name,
        description: t.description || "",
        parameters: cleanJsonSchema(t.input_schema),
      }));
    if (declarations.length > 0) req.tools = [{ functionDeclarations: declarations }];
  }

  return req;
}

function mapFinishReasonToOpenAI(reason, hasToolCalls) {
  if (hasToolCalls) return "tool_calls";
  if (reason === "MAX_TOKENS") return "length";
  if (reason === "SAFETY" || reason === "RECITATION") return "content_filter";
  return "stop";
}

function mapFinishReasonToAnthropic(reason, hasToolUse) {
  if (hasToolUse) return "tool_use";
  if (reason === "MAX_TOKENS") return "max_tokens";
  return "end_turn";
}

function extractResponseObject(rawPayload) {
  if (!rawPayload || typeof rawPayload !== "object") return {};
  return rawPayload.response && typeof rawPayload.response === "object" ? rawPayload.response : rawPayload;
}

function extractUsage(respObj) {
  const u = respObj?.usageMetadata || {};
  const promptTokens = Number(u.promptTokenCount || 0);
  const completionTokens = Number(u.candidatesTokenCount || 0) + Number(u.thoughtsTokenCount || 0);
  const totalTokens = Number(u.totalTokenCount || promptTokens + completionTokens);
  return {
    prompt_tokens: promptTokens,
    completion_tokens: completionTokens,
    total_tokens: totalTokens,
    input_tokens: promptTokens,
    output_tokens: completionTokens,
  };
}

async function* iterateSseJsonEvents(stream) {
  let buffer = "";
  for await (const chunk of stream) {
    buffer += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        yield JSON.parse(payload);
      } catch {}
    }
  }
  const tail = buffer.trim();
  if (tail.startsWith("data:")) {
    const payload = tail.slice(5).trim();
    if (payload && payload !== "[DONE]") {
      try {
        yield JSON.parse(payload);
      } catch {}
    }
  }
}

export function geminiResponseToOpenAI(rawPayload, model) {
  const resp = extractResponseObject(rawPayload);
  const candidate = resp.candidates?.[0] || {};
  const parts = candidate.content?.parts || [];
  let text = "";
  let reasoning = "";
  const toolCalls = [];

  for (const part of parts) {
    if (part.thought && typeof part.text === "string") {
      reasoning += part.text;
    } else if (typeof part.text === "string") {
      text += part.text;
    } else if (part.functionCall) {
      toolCalls.push({
        id: part.functionCall.id || `call_${crypto.randomBytes(6).toString("hex")}`,
        type: "function",
        function: {
          name: part.functionCall.name || "tool",
          arguments: JSON.stringify(part.functionCall.args || {}),
        },
      });
    }
  }

  const message = {
    role: "assistant",
    content: text || (toolCalls.length > 0 ? null : ""),
  };
  if (reasoning) message.reasoning_content = reasoning;
  if (toolCalls.length > 0) message.tool_calls = toolCalls;
  const usage = extractUsage(resp);

  return {
    id: `chatcmpl-${crypto.randomBytes(8).toString("hex")}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message,
        finish_reason: mapFinishReasonToOpenAI(candidate.finishReason, toolCalls.length > 0),
      },
    ],
    usage: {
      prompt_tokens: usage.prompt_tokens,
      completion_tokens: usage.completion_tokens,
      total_tokens: usage.total_tokens,
    },
  };
}

export function geminiResponseToAnthropic(rawPayload, model) {
  const resp = extractResponseObject(rawPayload);
  const candidate = resp.candidates?.[0] || {};
  const parts = candidate.content?.parts || [];
  const content = [];
  let hasToolUse = false;

  for (const part of parts) {
    if (part.thought && typeof part.text === "string") {
      content.push({ type: "thinking", thinking: part.text });
    } else if (typeof part.text === "string" && part.text.length > 0) {
      content.push({ type: "text", text: part.text });
    } else if (part.functionCall) {
      hasToolUse = true;
      content.push({
        type: "tool_use",
        id: part.functionCall.id || `toolu_${crypto.randomBytes(6).toString("hex")}`,
        name: part.functionCall.name || "tool",
        input: part.functionCall.args || {},
      });
    }
  }
  if (content.length === 0) content.push({ type: "text", text: "" });
  const usage = extractUsage(resp);

  return {
    id: `msg_${crypto.randomBytes(8).toString("hex")}`,
    type: "message",
    role: "assistant",
    model,
    content,
    stop_reason: mapFinishReasonToAnthropic(candidate.finishReason, hasToolUse),
    stop_sequence: null,
    usage: {
      input_tokens: usage.input_tokens,
      output_tokens: usage.output_tokens,
    },
  };
}

// ============================================================================
// HTTP Gateway Handlers
// ============================================================================

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, x-goog-api-key, x-session-id, anthropic-version, anthropic-beta",
  "Access-Control-Expose-Headers": "X-Agy-Proxy-Account",
};

function sendJson(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...CORS_HEADERS,
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function createClientDisconnectController(res) {
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded && !controller.signal.aborted) {
      controller.abort(new Error("Client disconnected"));
    }
  };
  res.once("close", onClose);
  return {
    signal: controller.signal,
    dispose: () => res.off("close", onClose),
  };
}

let cachedProxyTokenStats = undefined;
let cachedProxySuiteSettings = undefined;
async function recordProxyTokenStats({ turnId, modelId, modelName, protocol, usageMetadata, usage, wallMs }) {
  try {
    if ((process.env.AGY_SUITE_TEST || process.env.AGY_REVERSE_PROXY_CONFIG_FILE) && !process.env.AGY_TOKEN_STATS_FILE) return;
    if (cachedProxySuiteSettings === undefined) {
      try {
        const { createRequire } = await import("node:module");
        const reqCjs = createRequire(import.meta.url);
        cachedProxySuiteSettings = reqCjs("../../suite/settings.cjs");
      } catch {
        cachedProxySuiteSettings = null;
      }
    }
    if (cachedProxySuiteSettings && cachedProxySuiteSettings.readSettings().tokenStats === false) return;
    if (cachedProxyTokenStats === undefined) {
      try {
        const { createRequire } = await import("node:module");
        const reqCjs = createRequire(import.meta.url);
        cachedProxyTokenStats = reqCjs("../../suite/token-stats.cjs");
      } catch {
        cachedProxyTokenStats = null;
      }
    }
    if (!cachedProxyTokenStats || typeof cachedProxyTokenStats.recordTurn !== "function") return;
    if (!usageMetadata && !usage) return;
    cachedProxyTokenStats.recordTurn({
      turnId,
      source: "proxy",
      modelId: modelId || modelName || "",
      modelName: modelName || modelId || "",
      protocol: protocol || "openai",
      usageMetadata: usageMetadata || undefined,
      usage: usage || undefined,
      wallMs: Number.isFinite(wallMs) ? Math.max(0, Math.round(wallMs)) : undefined,
    });
  } catch {}
}

async function readJsonBody(req, maxBytes = 10 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      const err = new Error("Request body too large");
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error("Invalid JSON request body");
    err.statusCode = 400;
    throw err;
  }
}

function verifyProxyAuth(req, urlObj, expectedKey) {
  const authHeader = String(req.headers.authorization || "").trim();
  const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  const apiKeyHeader = String(req.headers["x-api-key"] || req.headers["x-goog-api-key"] || "").trim();
  const queryKey = String(urlObj.searchParams.get("key") || "").trim();
  const provided = bearer || apiKeyHeader || queryKey;
  if (!provided || !expectedKey) return false;
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(String(expectedKey), "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

async function fetchAvailableModelsList() {
  const config = readReverseProxyConfig();
  const store = loadAccountsStore();
  const candidates = selectPoolCandidates(store.accounts || [], config);
  const discovered = new Set(DEFAULT_FALLBACK_MODELS);

  if (!customUpstreamTransport && candidates.length > 0) {
    try {
      const acc = await ensureFreshAccountToken(candidates[0].email, 5 * 60_000);
      const ctx = await resolveCloudCodeContext(acc);
      const res = await httpsRequestJson(`${CLOUDCODE_BASES[0]}/v1internal:fetchAvailableModels`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${acc.access_token}`,
          "Content-Type": "application/json",
          "User-Agent": getAntigravityClientUserAgent(),
        },
        body: JSON.stringify(ctx.project ? { project: ctx.project } : {}),
        timeoutMs: 6000,
      });
      if (res.status === 200 && res.json?.models && typeof res.json.models === "object") {
        for (const id of Object.keys(res.json.models)) discovered.add(id);
      }
    } catch {}
  }

  return [...discovered].map((id) => ({
    id,
    object: "model",
    created: 1735689600,
    owned_by: id.includes("claude") ? "anthropic" : id.includes("gpt") ? "openai" : "google",
  }));
}

async function handleOpenAIChatCompletions(req, res) {
  const startedAt = Date.now();
  const body = await readJsonBody(req);
  const model = String(body.model || "gemini-2.5-pro");
  const isStream = Boolean(body.stream);
  const innerRequest = openaiToGeminiRequest(body);
  const sessionKey = String(req.headers["x-session-id"] || body.user || "").trim();
  const disconnect = createClientDisconnectController(res);

  try {
    const upstream = await dispatchToCloudCode({
      model,
      innerRequest,
      stream: isStream,
      sessionKey,
      signal: disconnect.signal,
    });

    if (!isStream) {
      const rawJson = upstream.json || JSON.parse(await readStreamToString(upstream.stream));
      if (disconnect.signal.aborted) return;
      gatewayStats.successCount += 1;
      const oaiPayload = geminiResponseToOpenAI(rawJson, model);
      const rawResp = extractResponseObject(rawJson);
      recordProxyTokenStats({
        turnId: oaiPayload.id,
        modelId: upstream.model,
        modelName: model,
        protocol: "openai",
        usageMetadata: rawResp.usageMetadata || null,
        usage: rawResp.usageMetadata ? null : oaiPayload.usage,
        wallMs: Date.now() - startedAt,
      });
      sendJson(res, 200, oaiPayload, {
        "X-Agy-Proxy-Account": upstream.accountEmail,
      });
      return;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      ...CORS_HEADERS,
      "X-Agy-Proxy-Account": upstream.accountEmail,
    });

    const completionId = `chatcmpl-${crypto.randomBytes(8).toString("hex")}`;
    const created = Math.floor(Date.now() / 1000);
    let sentRole = false;
    let toolIndex = 0;
    let sawToolCall = false;
    let finalReason = "STOP";
    let lastUsage = null;
    let lastRawUsageMeta = null;

    const onStreamAbort = () => upstream.abort?.();
    disconnect.signal.addEventListener("abort", onStreamAbort, { once: true });
    try {
      for await (const rawEvt of iterateSseJsonEvents(upstream.stream)) {
        if (disconnect.signal.aborted || res.writableEnded) break;
        const resp = extractResponseObject(rawEvt);
        if (resp.usageMetadata) {
          lastRawUsageMeta = resp.usageMetadata;
          lastUsage = extractUsage(resp);
        }
        const cand = resp.candidates?.[0];
        if (!cand) continue;
        if (cand.finishReason) finalReason = cand.finishReason;
        for (const part of cand.content?.parts || []) {
          const delta = {};
          if (!sentRole) {
            delta.role = "assistant";
            sentRole = true;
          }
          if (part.thought && typeof part.text === "string") {
            delta.reasoning_content = part.text;
          } else if (typeof part.text === "string") {
            delta.content = part.text;
          } else if (part.functionCall) {
            sawToolCall = true;
            delta.tool_calls = [
              {
                index: toolIndex++,
                id: part.functionCall.id || `call_${crypto.randomBytes(6).toString("hex")}`,
                type: "function",
                function: {
                  name: part.functionCall.name || "tool",
                  arguments: JSON.stringify(part.functionCall.args || {}),
                },
              },
            ];
          } else {
            continue;
          }
          res.write(
            `data: ${JSON.stringify({
              id: completionId,
              object: "chat.completion.chunk",
              created,
              model,
              choices: [{ index: 0, delta, finish_reason: null }],
            })}\n\n`
          );
        }
      }
    } finally {
      disconnect.signal.removeEventListener("abort", onStreamAbort);
    }

    if (disconnect.signal.aborted || res.writableEnded) return;

    const finalChunk = {
      id: completionId,
      object: "chat.completion.chunk",
      created,
      model,
      choices: [{ index: 0, delta: {}, finish_reason: mapFinishReasonToOpenAI(finalReason, sawToolCall) }],
    };
    if (lastUsage) {
      finalChunk.usage = {
        prompt_tokens: lastUsage.prompt_tokens,
        completion_tokens: lastUsage.completion_tokens,
        total_tokens: lastUsage.total_tokens,
      };
    }
    res.write(`data: ${JSON.stringify(finalChunk)}\n\n`);
    res.write("data: [DONE]\n\n");
    res.end();
    gatewayStats.successCount += 1;
    recordProxyTokenStats({
      turnId: completionId,
      modelId: upstream.model,
      modelName: model,
      protocol: "openai",
      usageMetadata: lastRawUsageMeta,
      usage: lastRawUsageMeta ? null : lastUsage,
      wallMs: Date.now() - startedAt,
    });
  } finally {
    disconnect.dispose();
  }
}

async function handleAnthropicMessages(req, res) {
  const startedAt = Date.now();
  const body = await readJsonBody(req);
  const model = String(body.model || "claude-sonnet-4-6");
  const isStream = Boolean(body.stream);
  const innerRequest = anthropicToGeminiRequest(body);
  const sessionKey = String(req.headers["x-session-id"] || body.metadata?.user_id || "").trim();
  const disconnect = createClientDisconnectController(res);

  try {
    const upstream = await dispatchToCloudCode({
      model,
      innerRequest,
      stream: isStream,
      sessionKey,
      signal: disconnect.signal,
    });

    if (!isStream) {
      const rawJson = upstream.json || JSON.parse(await readStreamToString(upstream.stream));
      if (disconnect.signal.aborted) return;
      gatewayStats.successCount += 1;
      const antPayload = geminiResponseToAnthropic(rawJson, model);
      const rawResp = extractResponseObject(rawJson);
      recordProxyTokenStats({
        turnId: antPayload.id,
        modelId: upstream.model,
        modelName: model,
        protocol: "anthropic",
        usageMetadata: rawResp.usageMetadata || null,
        usage: rawResp.usageMetadata ? null : antPayload.usage,
        wallMs: Date.now() - startedAt,
      });
      sendJson(res, 200, antPayload, {
        "X-Agy-Proxy-Account": upstream.accountEmail,
      });
      return;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      ...CORS_HEADERS,
      "X-Agy-Proxy-Account": upstream.accountEmail,
    });

    const emit = (eventName, data) => {
      if (!res.writableEnded) {
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    const msgId = `msg_${crypto.randomBytes(8).toString("hex")}`;
    emit("message_start", {
      type: "message_start",
      message: {
        id: msgId,
        type: "message",
        role: "assistant",
        model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    });

    let blockIndex = -1;
    let openBlockType = "";
    let sawToolUse = false;
    let finalReason = "STOP";
    let lastUsage = { input_tokens: 0, output_tokens: 0 };
    let lastRawUsageMeta = null;

    const closeOpenBlock = () => {
      if (openBlockType) {
        emit("content_block_stop", { type: "content_block_stop", index: blockIndex });
        openBlockType = "";
      }
    };

    const onStreamAbort = () => upstream.abort?.();
    disconnect.signal.addEventListener("abort", onStreamAbort, { once: true });
    try {
      for await (const rawEvt of iterateSseJsonEvents(upstream.stream)) {
        if (disconnect.signal.aborted || res.writableEnded) break;
        const resp = extractResponseObject(rawEvt);
        if (resp.usageMetadata) {
          lastRawUsageMeta = resp.usageMetadata;
          lastUsage = extractUsage(resp);
        }
        const cand = resp.candidates?.[0];
        if (!cand) continue;
        if (cand.finishReason) finalReason = cand.finishReason;

        for (const part of cand.content?.parts || []) {
          if (part.thought && typeof part.text === "string") {
            if (openBlockType !== "thinking") {
              closeOpenBlock();
              blockIndex += 1;
              openBlockType = "thinking";
              emit("content_block_start", {
                type: "content_block_start",
                index: blockIndex,
                content_block: { type: "thinking", thinking: "" },
              });
            }
            emit("content_block_delta", {
              type: "content_block_delta",
              index: blockIndex,
              delta: { type: "thinking_delta", thinking: part.text },
            });
          } else if (typeof part.text === "string") {
            if (openBlockType !== "text") {
              closeOpenBlock();
              blockIndex += 1;
              openBlockType = "text";
              emit("content_block_start", {
                type: "content_block_start",
                index: blockIndex,
                content_block: { type: "text", text: "" },
              });
            }
            emit("content_block_delta", {
              type: "content_block_delta",
              index: blockIndex,
              delta: { type: "text_delta", text: part.text },
            });
          } else if (part.functionCall) {
            sawToolUse = true;
            closeOpenBlock();
            blockIndex += 1;
            emit("content_block_start", {
              type: "content_block_start",
              index: blockIndex,
              content_block: {
                type: "tool_use",
                id: part.functionCall.id || `toolu_${crypto.randomBytes(6).toString("hex")}`,
                name: part.functionCall.name || "tool",
                input: {},
              },
            });
            emit("content_block_delta", {
              type: "content_block_delta",
              index: blockIndex,
              delta: { type: "input_json_delta", partial_json: JSON.stringify(part.functionCall.args || {}) },
            });
            emit("content_block_stop", { type: "content_block_stop", index: blockIndex });
          }
        }
      }
    } finally {
      disconnect.signal.removeEventListener("abort", onStreamAbort);
    }

    if (disconnect.signal.aborted || res.writableEnded) return;

    closeOpenBlock();
    emit("message_delta", {
      type: "message_delta",
      delta: { stop_reason: mapFinishReasonToAnthropic(finalReason, sawToolUse), stop_sequence: null },
      usage: { output_tokens: lastUsage.output_tokens },
    });
    emit("message_stop", { type: "message_stop" });
    res.end();
    gatewayStats.successCount += 1;
    recordProxyTokenStats({
      turnId: msgId,
      modelId: upstream.model,
      modelName: model,
      protocol: "anthropic",
      usageMetadata: lastRawUsageMeta,
      usage: lastRawUsageMeta ? null : lastUsage,
      wallMs: Date.now() - startedAt,
    });
  } finally {
    disconnect.dispose();
  }
}

async function handleGeminiNative(req, res, model, isStream) {
  const startedAt = Date.now();
  const body = await readJsonBody(req);
  const innerRequest = body.request && typeof body.request === "object" ? body.request : body;
  const disconnect = createClientDisconnectController(res);

  try {
    const upstream = await dispatchToCloudCode({
      model,
      innerRequest,
      stream: isStream,
      sessionKey: String(req.headers["x-session-id"] || ""),
      signal: disconnect.signal,
    });

    if (!isStream) {
      const rawJson = upstream.json || JSON.parse(await readStreamToString(upstream.stream));
      if (disconnect.signal.aborted) return;
      gatewayStats.successCount += 1;
      const respObj = extractResponseObject(rawJson);
      recordProxyTokenStats({
        turnId: `gem-${crypto.randomBytes(8).toString("hex")}`,
        modelId: upstream.model,
        modelName: model,
        protocol: "gemini",
        usageMetadata: respObj.usageMetadata || null,
        wallMs: Date.now() - startedAt,
      });
      sendJson(res, 200, respObj, {
        "X-Agy-Proxy-Account": upstream.accountEmail,
      });
      return;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      ...CORS_HEADERS,
      "X-Agy-Proxy-Account": upstream.accountEmail,
    });
    const onStreamAbort = () => upstream.abort?.();
    disconnect.signal.addEventListener("abort", onStreamAbort, { once: true });
    let lastRawUsageMeta = null;
    try {
      for await (const rawEvt of iterateSseJsonEvents(upstream.stream)) {
        if (disconnect.signal.aborted || res.writableEnded) break;
        const respObj = extractResponseObject(rawEvt);
        if (respObj.usageMetadata) lastRawUsageMeta = respObj.usageMetadata;
        res.write(`data: ${JSON.stringify(respObj)}\n\n`);
      }
    } finally {
      disconnect.signal.removeEventListener("abort", onStreamAbort);
    }
    if (!disconnect.signal.aborted && !res.writableEnded) {
      res.end();
      gatewayStats.successCount += 1;
      recordProxyTokenStats({
        turnId: `gem-${crypto.randomBytes(8).toString("hex")}`,
        modelId: upstream.model,
        modelName: model,
        protocol: "gemini",
        usageMetadata: lastRawUsageMeta,
        wallMs: Date.now() - startedAt,
      });
    }
  } finally {
    disconnect.dispose();
  }
}

async function handleGatewayRequest(req, res) {
  if (req.method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return;
  }

  const urlObj = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  const pathname = urlObj.pathname;

  if (pathname === "/health" && req.method === "GET") {
    const config = readReverseProxyConfig();
    sendJson(res, 200, {
      ok: true,
      service: "antigravity-reverse-proxy",
      port: listeningPort || config.port,
      selectedAccounts: config.poolEmails.length,
    });
    return;
  }

  const config = readReverseProxyConfig();
  if (!verifyProxyAuth(req, urlObj, config.apiKey)) {
    sendJson(res, 401, {
      error: {
        message: "Invalid or missing local reverse proxy API key",
        type: "authentication_error",
      },
    });
    return;
  }

  gatewayStats.totalRequests += 1;
  try {
    if (pathname === "/v1/models" && req.method === "GET") {
      const models = await fetchAvailableModelsList();
      gatewayStats.successCount += 1;
      sendJson(res, 200, { object: "list", data: models });
      return;
    }
    if (pathname === "/v1/chat/completions" && req.method === "POST") {
      await handleOpenAIChatCompletions(req, res);
      return;
    }
    if (pathname === "/v1/messages" && req.method === "POST") {
      await handleAnthropicMessages(req, res);
      return;
    }
    const geminiMatch = /^\/v1beta\/models\/([^/:]+):(generateContent|streamGenerateContent)$/.exec(pathname);
    if (geminiMatch && req.method === "POST") {
      let decodedModel;
      try {
        decodedModel = decodeURIComponent(geminiMatch[1]);
      } catch {
        sendJson(res, 400, {
          error: { message: "Invalid URL-encoded model identifier", type: "invalid_request_error" },
        });
        return;
      }
      await handleGeminiNative(req, res, decodedModel, geminiMatch[2] === "streamGenerateContent");
      return;
    }
    sendJson(res, 404, {
      error: { message: `Unsupported route: ${req.method} ${pathname}`, type: "not_found_error" },
    });
  } catch (err) {
    if (err?.name === "AbortError" || err?.statusCode === 499) {
      if (!res.writableEnded) {
        try { res.end(); } catch {}
      }
      return;
    }
    gatewayStats.errorCount += 1;
    const status = Number.isInteger(err.statusCode) ? err.statusCode : 500;
    if (!res.headersSent) {
      sendJson(res, status, {
        error: {
          message: err.message || String(err),
          type: status === 429 ? "rate_limit_error" : status === 503 ? "service_unavailable" : "proxy_error",
        },
      });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}

export async function startReverseProxyServer(explicitPort = null) {
  const config = readReverseProxyConfig();
  const targetPort = explicitPort !== null ? explicitPort : config.port;
  if (proxyServer && proxyServer.listening && listeningPort === targetPort) {
    return getReverseProxyStatus(true);
  }
  await stopReverseProxyServer();

  lastServerError = "";
  const server = http.createServer((req, res) => {
    req.on("error", () => {});
    res.on("error", () => {});
    handleGatewayRequest(req, res).catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: { message: err.message || String(err), type: "proxy_error" } });
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once("error", (err) => {
      lastServerError =
        err.code === "EADDRINUSE"
          ? `端口 ${targetPort} 已被其他程序占用，请更换反代端口`
          : err.message || String(err);
      reject(new Error(lastServerError));
    });
    server.listen(targetPort, "127.0.0.1", () => {
      const addr = server.address();
      listeningPort = typeof addr === "object" && addr ? addr.port : targetPort;
      gatewayStats.startedAt = new Date().toISOString();
      proxyServer = server;
      resolve();
    });
  });

  return getReverseProxyStatus(true);
}

export async function stopReverseProxyServer() {
  if (!proxyServer) {
    listeningPort = 0;
    return;
  }
  const toClose = proxyServer;
  proxyServer = null;
  listeningPort = 0;
  await new Promise((resolve) => {
    try {
      toClose.closeAllConnections?.();
      toClose.close(() => resolve());
    } catch {
      resolve();
    }
  });
}

export async function syncReverseProxyState(enabledFlag) {
  if (enabledFlag) {
    return await startReverseProxyServer();
  }
  await stopReverseProxyServer();
  return getReverseProxyStatus(false);
}
