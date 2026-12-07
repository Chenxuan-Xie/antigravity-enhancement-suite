/**
 * 跨平台系统凭据库读写封装（Windows Credential Manager / macOS Keychain）
 *
 * - Windows: 继续沿用 win-cred.ps1 (AdvAPI32 CredReadW / CredWriteW，base64 走 stdin)
 * - macOS:   调用 /usr/bin/security；写入通过 `security -i` stdin + `-X <hex>` 传递，
 *            避免 OAuth refresh_token / access_token 暴露在进程命令行 (`ps`) 中；
 *            读取兼容明文 JSON、`go-keyring-base64:` 与 `security -w` 十六进制输出。
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WIN_CRED_PS1 = path.join(__dirname, "win-cred.ps1");
const MAC_SECURITY_BIN = "/usr/bin/security";
const SAFE_KEYCHAIN_TOKEN_RE = /^[a-zA-Z0-9._:@/+ -]{1,160}$/;

export function parseMacKeychainTarget(target, defaultAccount = "antigravity") {
  const raw = String(target || "").trim();
  if (!raw) return { service: "gemini", account: defaultAccount };
  const colonIdx = raw.indexOf(":");
  if (colonIdx > 0 && colonIdx < raw.length - 1) {
    return {
      service: raw.slice(0, colonIdx),
      account: raw.slice(colonIdx + 1),
    };
  }
  return { service: raw, account: defaultAccount };
}

export function buildMacReadCandidates(target, defaultAccount = "antigravity") {
  const raw = String(target || "").trim();
  const primary = parseMacKeychainTarget(raw, defaultAccount);
  const candidates = [primary];
  if (raw && raw.includes(":")) {
    candidates.push({ service: raw, account: defaultAccount });
  } else if (raw && raw.startsWith("antigravity-")) {
    // 兼容部分版本将 scope 放在 account 字段或不同 account 名下的情况
    candidates.push({ service: "gemini", account: raw });
    candidates.push({ service: raw, account: "" });
  }
  const seen = new Set();
  return candidates.filter((c) => {
    const key = `${c.service}\0${c.account}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function tryParseJsonObject(text) {
  if (!text || typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * 解码 macOS Keychain 返回的 secret（兼容明文 JSON、go-keyring-base64 与 hex 编码）。
 */
export function decodeMacKeychainSecret(rawOutput) {
  const raw = String(rawOutput ?? "").trim();
  if (!raw) return null;

  const direct = tryParseJsonObject(raw);
  if (direct) return direct;

  if (raw.startsWith("go-keyring-base64:")) {
    try {
      const decoded = Buffer.from(raw.slice("go-keyring-base64:".length).trim(), "base64").toString("utf8");
      const parsed = tryParseJsonObject(decoded);
      if (parsed) return parsed;
    } catch {}
  }

  // macOS `security find-generic-password -w` 遇到换行或非 ASCII 字节时可能返回纯十六进制串
  const cleanHex = raw.replace(/^0x/i, "");
  if (cleanHex.length >= 4 && cleanHex.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(cleanHex)) {
    try {
      const utf8 = Buffer.from(cleanHex, "hex").toString("utf8");
      const hexJson = tryParseJsonObject(utf8);
      if (hexJson) return hexJson;
      if (utf8.startsWith("go-keyring-base64:")) {
        const inner = Buffer.from(utf8.slice("go-keyring-base64:".length).trim(), "base64").toString("utf8");
        const parsed = tryParseJsonObject(inner);
        if (parsed) return parsed;
      }
    } catch {}
  }

  return null;
}

function getMacKeychainArg(options = {}) {
  const explicit = options.keychainPath || process.env.AGY_MAC_KEYCHAIN || "";
  if (!explicit) return "";
  const resolved = path.resolve(explicit);
  if (/[\r\n\0"\\]/.test(resolved)) {
    throw new Error("Invalid macOS keychain path");
  }
  return resolved;
}

export function readFileCredentialFallback(homeDir = os.homedir()) {
  const candidates = [
    path.join(homeDir, ".gemini", "jetski-standalone-oauth-token"),
    path.join(homeDir, ".gemini", "antigravity-cli", "antigravity-oauth-token"),
  ];
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const parsed = tryParseJsonObject(fs.readFileSync(file, "utf8"));
      if (parsed && (parsed.token?.refresh_token || parsed.id_token)) {
        return parsed;
      }
    } catch {}
  }
  return null;
}

export function readMacKeychainCredential(target, options = {}) {
  const securityBin = options.securityBin || MAC_SECURITY_BIN;
  const keychain = getMacKeychainArg(options);
  const candidates = buildMacReadCandidates(target, options.userName || "antigravity");
  for (const item of candidates) {
    if (!SAFE_KEYCHAIN_TOKEN_RE.test(item.service)) continue;
    if (item.account && !SAFE_KEYCHAIN_TOKEN_RE.test(item.account)) continue;
    const args = ["find-generic-password", "-s", item.service];
    if (item.account) args.push("-a", item.account);
    args.push("-w");
    if (keychain) args.push(keychain);
    try {
      const out = execFileSync(securityBin, args, {
        encoding: "utf8",
        timeout: options.timeoutMs || 6000,
        stdio: ["ignore", "pipe", "ignore"],
      });
      const parsed = decodeMacKeychainSecret(out);
      if (parsed) return parsed;
    } catch {}
  }
  return null;
}

export function writeMacKeychainCredential(target, payloadBase64, options = {}) {
  const securityBin = options.securityBin || MAC_SECURITY_BIN;
  const keychain = getMacKeychainArg(options);
  const { service, account } = parseMacKeychainTarget(target, options.userName || "antigravity");
  if (!SAFE_KEYCHAIN_TOKEN_RE.test(service) || !SAFE_KEYCHAIN_TOKEN_RE.test(account)) {
    throw new Error(`Invalid Keychain target: ${target}`);
  }
  const rawBytes = Buffer.from(String(payloadBase64 || "").trim(), "base64");
  if (rawBytes.length === 0) {
    throw new Error("Credential payload is empty");
  }
  const hexPayload = rawBytes.toString("hex");
  const quote = (s) => `"${String(s)}"`;
  const parts = [
    "add-generic-password",
    "-U",
    "-s",
    quote(service),
    "-a",
    quote(account),
    "-X",
    quote(hexPayload),
  ];
  if (keychain) parts.push(quote(keychain));
  // 通过 `security -i` 从 stdin 注入十六进制载荷，彻底避免命令行泄露 OAuth Token
  execFileSync(securityBin, ["-i"], {
    input: `${parts.join(" ")}\n`,
    encoding: "utf8",
    timeout: options.timeoutMs || 8000,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

export function readSystemCredential(target, options = {}) {
  const platform = options.platform || process.platform;
  if (platform === "win32") {
    try {
      const out = execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-ExecutionPolicy",
          "Bypass",
          "-File",
          WIN_CRED_PS1,
          "-Action",
          "read",
          "-Target",
          target,
        ],
        { windowsHide: true, encoding: "utf8", timeout: options.timeoutMs || 8000 }
      ).trim();
      if (!out || out === "NOT_FOUND" || !out.startsWith("OK:")) return null;
      const b64 = out.slice(3).trim();
      if (!b64) return null;
      return JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
    } catch {
      return null;
    }
  }
  if (platform === "darwin") {
    return readMacKeychainCredential(target, options);
  }
  return null;
}

export function writeSystemCredential(target, payloadBase64, options = {}) {
  const platform = options.platform || process.platform;
  const userName = options.userName || "antigravity";
  if (platform === "win32") {
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        WIN_CRED_PS1,
        "-Action",
        "write",
        "-Target",
        target,
        "-UserName",
        userName,
      ],
      {
        windowsHide: true,
        encoding: "utf8",
        timeout: options.timeoutMs || 8000,
        input: `${payloadBase64}\n`,
      }
    );
    return;
  }
  if (platform === "darwin") {
    writeMacKeychainCredential(target, payloadBase64, options);
    return;
  }
  throw new Error(`当前平台 (${platform}) 暂不支持系统凭据库写入，仅同步文件型凭据`);
}
