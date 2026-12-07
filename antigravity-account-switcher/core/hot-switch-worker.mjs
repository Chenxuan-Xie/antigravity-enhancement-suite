import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

import { createRequire } from "node:module";
import { readSystemCredential, writeSystemCredential } from "./system-cred.mjs";

const requireCjs = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DAEMON_JS = path.join(__dirname, "daemon.mjs");

function resolveAntigravityUserDataDir() {
  try {
    const { resolveAppDataDir } = requireCjs("../../antigravity-claude-skin/tools/agy-paths.cjs");
    return resolveAppDataDir();
  } catch {
    if (process.platform === "darwin") {
      return path.join(os.homedir(), "Library", "Application Support", "Antigravity");
    }
    const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
    return path.join(appData, "Antigravity");
  }
}
const DATA_DIR = path.join(__dirname, "..", "data");
const LOG_FILE = path.join(DATA_DIR, "switch.log");
export const SWITCH_STATUS_FILE = path.join(DATA_DIR, "switch-status.json");

function log(msg) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`, "utf8");
  } catch {}
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function atomicWriteText(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tempPath, content, "utf8");
  fs.renameSync(tempPath, filePath);
}

export function writeSwitchStatus(status, statusFile = SWITCH_STATUS_FILE) {
  try {
    atomicWriteText(
      statusFile,
      JSON.stringify({ ...status, updatedAt: new Date().toISOString() }, null, 2)
    );
  } catch {}
}

export function readSwitchStatus(statusFile = SWITCH_STATUS_FILE) {
  try {
    if (!fs.existsSync(statusFile)) return { inProgress: false, stage: "idle" };
    return JSON.parse(fs.readFileSync(statusFile, "utf8"));
  } catch {
    return { inProgress: false, stage: "idle" };
  }
}

function ensureDaemonAlive() {
  try {
    const nodeBin =
      process.env.AGY_NODE_BIN && fs.existsSync(process.env.AGY_NODE_BIN)
        ? process.env.AGY_NODE_BIN
        : process.execPath;
    const child = spawn(nodeBin, [DAEMON_JS], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    child.unref();
  } catch {}
}

export function credentialTargets(explicitScope = "") {
  let scope = explicitScope;
  if (!scope) {
    try {
      scope = fs.readFileSync(path.join(resolveAntigravityUserDataDir(), "credential-user-scope"), "utf8").trim();
    } catch {}
  }
  return [...new Set([scope ? `antigravity-${scope}` : "", "gemini:antigravity"])].filter(Boolean);
}

function writeCredentialUserScope(scope) {
  if (!scope) return;
  try {
    const scopeFile = path.join(resolveAntigravityUserDataDir(), "credential-user-scope");
    atomicWriteText(scopeFile, scope);
    log(`Credential scope set: ${scope}`);
  } catch (err) {
    log(`credential-user-scope write error: ${err.message}`);
  }
}

/**
 * Sync standalone & CLI file-based credential fallbacks (inspired by Antigravity-Manager):
 * - ~/.gemini/jetski-standalone-oauth-token (used by language_server when keyring is busy/unavailable)
 * - ~/.gemini/antigravity-cli/antigravity-oauth-token (if agy CLI dir exists)
 * - ~/.gemini/oauth_creds.json (only updated if file already exists)
 */
export function writeFileCredentials(rawJson, homeDir = os.homedir()) {
  const written = [];
  let parsed = null;
  try {
    parsed = JSON.parse(rawJson);
  } catch {}

  const geminiDir = path.join(homeDir, ".gemini");
  if (fs.existsSync(geminiDir)) {
    try {
      const standalonePath = path.join(geminiDir, "jetski-standalone-oauth-token");
      atomicWriteText(standalonePath, rawJson);
      written.push(standalonePath);
    } catch (err) {
      log(`jetski-standalone-oauth-token write warning: ${err.message}`);
    }

    const cliDir = path.join(geminiDir, "antigravity-cli");
    if (fs.existsSync(cliDir)) {
      try {
        const cliTokenPath = path.join(cliDir, "antigravity-oauth-token");
        atomicWriteText(cliTokenPath, rawJson);
        written.push(cliTokenPath);
      } catch (err) {
        log(`antigravity-oauth-token write warning: ${err.message}`);
      }
    }

    const oauthCredsPath = path.join(geminiDir, "oauth_creds.json");
    if (fs.existsSync(oauthCredsPath) && parsed?.token) {
      try {
        const expiryDateMs = Date.parse(parsed.token.expiry || "") || Date.now() + 3599_000;
        const oauthCreds = {
          access_token: parsed.token.access_token || "",
          refresh_token: parsed.token.refresh_token || "",
          scope:
            "openid https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/cclog https://www.googleapis.com/auth/experimentsandconfigs",
          token_type: parsed.token.token_type || "Bearer",
          id_token: parsed.id_token || "",
          expiry_date: expiryDateMs,
        };
        atomicWriteText(oauthCredsPath, JSON.stringify(oauthCreds, null, 2));
        written.push(oauthCredsPath);
      } catch (err) {
        log(`oauth_creds.json write warning: ${err.message}`);
      }
    }
  }
  return written;
}

function readSystemCredentialTarget(target) {
  return readSystemCredential(target);
}

export function verifyPayloadMatch(stored, expectedPayload) {
  if (!stored || !expectedPayload) return false;
  const storedRefresh = stored?.token?.refresh_token || "";
  const expectedRefresh = expectedPayload?.token?.refresh_token || "";
  if (expectedRefresh && storedRefresh !== expectedRefresh) return false;
  const storedEmail = String(stored?.id_token_email || "").toLowerCase();
  const expectedEmail = String(expectedPayload?.id_token_email || "").toLowerCase();
  if (expectedEmail && storedEmail && storedEmail !== expectedEmail) return false;
  return Boolean(storedRefresh);
}

function writeCredentialAndStorage(email, payloadBase64, scope = "") {
  const rawJson = Buffer.from(payloadBase64, "base64").toString("utf8");
  let expectedPayload = null;
  try {
    expectedPayload = JSON.parse(rawJson);
  } catch {}

  // 1. Point Antigravity 2.28+ at the target account's scoped credential and
  // write both the scoped target and the legacy `gemini:antigravity` target.
  writeCredentialUserScope(scope);
  const targets = credentialTargets(scope);
  let verified = false;

  for (let attempt = 0; attempt < 2 && !verified; attempt++) {
    for (const target of targets) {
      try {
        writeSystemCredential(target, payloadBase64, { userName: "antigravity" });
        log(`CredWrite ok: ${target} (attempt ${attempt + 1})`);
      } catch (err) {
        log(`CredWrite error (${target}): ${err.message}`);
      }
    }

    // Read-back verification (Antigravity-Manager pattern): ensure primary keyring target actually persisted
    if (targets.length > 0 && expectedPayload) {
      const readBack = readSystemCredentialTarget(targets[0]);
      verified = verifyPayloadMatch(readBack, expectedPayload);
      if (!verified) {
        log(`CredReadBack mismatch on ${targets[0]} (attempt ${attempt + 1}), retrying...`);
      }
    } else {
      verified = true;
    }
  }

  // 2. Update Antigravity userData app_storage.json atomically
  try {
    const storagePath = path.join(resolveAntigravityUserDataDir(), "app_storage.json");
    let data = {};
    if (fs.existsSync(storagePath)) {
      data = JSON.parse(fs.readFileSync(storagePath, "utf8"));
    }
    data["jetski.onboarding.lastLoginUsername"] = email;
    atomicWriteText(storagePath, JSON.stringify(data, null, 2));
  } catch (err) {
    log(`app_storage update error: ${err.message}`);
  }

  // 3. Sync standalone & CLI file-based fallback credentials
  const syncedFiles = writeFileCredentials(rawJson);
  if (syncedFiles.length > 0) {
    log(`File credentials synced: ${syncedFiles.map((f) => path.basename(f)).join(", ")}`);
  }

  return { verified, targets };
}

function listLanguageServerPids() {
  try {
    if (process.platform === "win32") {
      const out = execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "Get-CimInstance Win32_Process -Filter \"Name='language_server.exe'\" | Select-Object -ExpandProperty ProcessId",
        ],
        { windowsHide: true, encoding: "utf8", timeout: 6000 }
      );
      return out
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => /^\d+$/.test(s));
    }
    // macOS / Linux: 匹配 language_server / language_server_macos_arm / language_server_macos_x64
    const out = execFileSync("ps", ["-axo", "pid=,comm="], {
      encoding: "utf8",
      timeout: 5000,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const pids = [];
    for (const line of out.split(/\r?\n/)) {
      const m = /^\s*(\d+)\s+(.+)$/.exec(line);
      if (!m) continue;
      const base = path.basename(m[2].trim());
      if (/^language_server(?:_[a-z0-9_]+)?$/i.test(base)) {
        pids.push(m[1]);
      }
    }
    return pids;
  } catch (err) {
    log(`listLanguageServerPids error: ${err.message}`);
    return [];
  }
}

function killLanguageServerOnly() {
  const pids = listLanguageServerPids();
  log(`Found language_server PIDs: ${pids.join(", ") || "none"}`);
  for (const pid of pids) {
    try {
      if (process.platform === "win32") {
        execFileSync("taskkill.exe", ["/F", "/PID", pid], {
          windowsHide: true,
          stdio: "ignore",
          timeout: 5000,
        });
      } else {
        process.kill(Number(pid), "SIGKILL");
      }
      log(`Killed language_server PID ${pid}`);
    } catch (e) {
      log(`kill language_server PID ${pid} warning: ${e.message}`);
    }
  }
  return pids;
}

/**
 * Wait up to `timeoutMs` for Antigravity Electron supervisor to respawn a fresh language_server.exe PID
 * (Antigravity-Manager pattern: guarantees the engine is actually back online instead of fire-and-forget).
 */
async function waitForLanguageServerRespawn(oldPids, timeoutMs = 12000) {
  const oldSet = new Set(oldPids);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await sleep(350);
    const current = listLanguageServerPids();
    const fresh = current.filter((pid) => !oldSet.has(pid));
    if (fresh.length > 0) {
      return { respawned: true, newPids: fresh };
    }
  }
  return { respawned: false, newPids: [] };
}

function consumeOneTimePayloadFile(filePath) {
  if (!filePath) return "";
  const resolved = path.resolve(filePath);
  try {
    return fs.readFileSync(resolved, "utf8").trim();
  } finally {
    try {
      if (fs.existsSync(resolved)) {
        fs.writeFileSync(resolved, "", "utf8");
        fs.unlinkSync(resolved);
      }
    } catch {}
  }
}

async function main() {
  const startedAt = Date.now();
  const args = process.argv.slice(2);
  let email = "";
  let payloadBase64 = "";
  let payloadFile = "";
  let scope = "";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--email" && args[i + 1]) email = args[++i];
    else if (args[i] === "--payload-file" && args[i + 1]) payloadFile = args[++i];
    else if (args[i] === "--payload-b64" && args[i + 1]) payloadBase64 = args[++i];
    else if (args[i] === "--scope" && args[i + 1]) scope = args[++i];
  }

  if (!payloadBase64 && payloadFile) {
    try {
      payloadBase64 = consumeOneTimePayloadFile(payloadFile);
    } catch (err) {
      log(`Failed to read one-time payload file: ${err.message}`);
    }
  }
  if (!payloadBase64 && process.env.AGY_SWITCH_PAYLOAD_B64) {
    payloadBase64 = String(process.env.AGY_SWITCH_PAYLOAD_B64).trim();
  }

  if (!email || !payloadBase64) {
    log("Missing --email or credential payload");
    process.exit(1);
  }

  log(`Starting seamless hot-switch v2 to ${email}${scope ? ` (scope ${scope})` : ""}...`);
  writeSwitchStatus({ inProgress: true, targetEmail: email, stage: "writing", verified: false, respawned: false });
  ensureDaemonAlive();
  await sleep(120);

  // Step 1: Pre-write & readback-verify credentials BEFORE killing language_server
  let writeResult = writeCredentialAndStorage(email, payloadBase64, scope);

  // Step 2: Kill only language_server.exe so Electron supervisor respawns it in-place
  writeSwitchStatus({
    inProgress: true,
    targetEmail: email,
    stage: "restarting",
    verified: writeResult.verified,
    respawned: false,
  });
  const oldPids = killLanguageServerOnly();

  // Step 3: Re-assert credentials once after language_server exits to defeat stale-token exit flushes,
  // then wait boundedly for the supervisor to respawn a fresh language_server.exe PID.
  let respawn = { respawned: false, newPids: [] };
  if (oldPids.length > 0) {
    await sleep(220);
    writeResult = writeCredentialAndStorage(email, payloadBase64, scope);
    writeSwitchStatus({
      inProgress: true,
      targetEmail: email,
      stage: "verifying",
      verified: writeResult.verified,
      respawned: false,
      oldPids,
    });
    respawn = await waitForLanguageServerRespawn(oldPids, 12000);
    log(
      respawn.respawned
        ? `Language server respawned with PID(s): ${respawn.newPids.join(", ")} in ${Date.now() - startedAt}ms`
        : `Language server did not respawn within 12s (window may be closed or idle)`
    );
  }

  ensureDaemonAlive();
  const durationMs = Date.now() - startedAt;
  writeSwitchStatus({
    inProgress: false,
    targetEmail: email,
    stage: "completed",
    verified: writeResult.verified,
    respawned: respawn.respawned,
    oldPids,
    newPids: respawn.newPids,
    durationMs,
  });
  log(`Hot-switch v2 to ${email} completed in ${durationMs}ms (verified=${writeResult.verified}, respawned=${respawn.respawned}).`);
  process.exit(0);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  main().catch((err) => {
    log(`Fatal error in hot-switch-worker: ${err.stack || err.message}`);
    writeSwitchStatus({
      inProgress: false,
      stage: "failed",
      error: err.message || String(err),
    });
    process.exit(1);
  });
}
