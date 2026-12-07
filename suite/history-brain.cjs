'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const CONV_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{3,127}$/;
const MAX_TRANSCRIPT_BYTES = 12 * 1024 * 1024;
const MAX_ARTIFACT_BYTES = 256 * 1024;
const QUICK_TITLE_BYTES = 16 * 1024;
const MAX_QUERY_LEN = 200;
const MAX_REGEX_TEXT_LEN = 32768;
const REGEX_CHUNK_LEN = 4096;
const REGEX_CHUNK_OVERLAP = 128;
const DEFAULT_SEARCH_TIMEOUT_MS = 2500;
const FULL_LOG_CLEAN_THRESHOLD = 512 * 1024;
const DEFAULT_RECENT_GUARD_MS = 120 * 1000;
const SIG_TTL_MS = 5000;
const STORAGE_CACHE_TTL_MS = 60 * 1000;

const CLEANABLE_ROOT_MEDIA_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.mp4', '.webm', '.mov', '.avi',
]);

const PROTECTED_NAME_RE = /\.(pb|key|pem|pfx|p12|kdbx)$|^(accounts|models|oauth_creds|app_storage|reverse-proxy)\.json$|^\.env(\..+)?$/i;

const CLEANABLE_REL_DIRS = [
  '.tempmediaStorage',
  'browser_sandbox',
  path.join('.system_generated', 'logs', 'media'),
  path.join('.system_generated', 'logs', 'chunks'),
  path.join('.system_generated', 'steps'),
];

const indexCache = new Map();
const storageCache = new Map();

function getBrainDir() {
  if (process.env.AGY_BRAIN_DIR && String(process.env.AGY_BRAIN_DIR).trim()) {
    return path.resolve(String(process.env.AGY_BRAIN_DIR).trim());
  }
  return path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
}

function getTrashOverrideDir() {
  if (process.env.AGY_HISTORY_TRASH_DIR && String(process.env.AGY_HISTORY_TRASH_DIR).trim()) {
    return path.resolve(String(process.env.AGY_HISTORY_TRASH_DIR).trim());
  }
  return '';
}

function validateConvId(convId) {
  if (typeof convId !== 'string') {
    throw new Error('会话 ID 必须为字符串');
  }
  const trimmed = convId.trim();
  if (!trimmed || trimmed !== convId || trimmed.includes('\0')) {
    throw new Error('非法的会话 ID 格式');
  }
  if (!CONV_ID_RE.test(trimmed)) {
    throw new Error('非法的会话 ID: 拒绝包含路径字符或越界标识');
  }
  return trimmed;
}

function isPathInside(rootDir, targetPath) {
  const normRoot = path.resolve(rootDir);
  const normTarget = path.resolve(targetPath);
  const rel = path.relative(normRoot, normTarget);
  if (!rel || rel === '.' || rel.startsWith('..') || path.isAbsolute(rel)) {
    return false;
  }
  return true;
}

function resolveSafeConvDir(convId, brainDir = getBrainDir()) {
  const safeId = validateConvId(convId);
  const root = path.resolve(brainDir);
  const target = path.resolve(root, safeId);
  const rel = path.relative(root, target);
  if (rel !== safeId || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('拒绝路径穿越访问');
  }
  if (fs.existsSync(target)) {
    const lst = fs.lstatSync(target);
    if (lst.isSymbolicLink()) {
      const realRoot = fs.realpathSync(root);
      const realTarget = fs.realpathSync(target);
      if (!isPathInside(realRoot, realTarget)) {
        throw new Error('拒绝访问指向 Brain 目录之外的符号链接');
      }
    } else if (!lst.isDirectory()) {
      throw new Error('目标会话路径不是有效目录');
    }
  }
  return { convId: safeId, root, dir: target };
}

function stripUserTags(raw) {
  const str = String(raw || '');
  const reqMatch = str.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i);
  let cleaned = reqMatch
    ? reqMatch[1]
    : str
        .replace(/<SYSTEM_MESSAGE>[\s\S]*?<\/SYSTEM_MESSAGE>/gi, ' ')
        .replace(/<\/?(USER_REQUEST|SYSTEM_MESSAGE|ARTIFACT)>/gi, ' ');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (!cleaned && str.trim()) {
    cleaned = str.replace(/<\/?(USER_REQUEST|SYSTEM_MESSAGE|ARTIFACT)>/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  return cleaned;
}

function deriveTitle(messages, artifacts, convId) {
  for (const m of messages) {
    if (m.source === 'user' && m.text) {
      const firstLine = m.text.split(/\r?\n/).find((line) => line.trim()) || m.text;
      const compact = firstLine.replace(/^[#>*\-\s]+/, '').trim();
      if (compact) return compact.slice(0, 96);
    }
  }
  for (const m of messages) {
    if (m.source === 'assistant' && m.text) {
      const compact = m.text.replace(/\s+/g, ' ').trim();
      if (compact) return compact.slice(0, 96);
    }
  }
  if (artifacts.length > 0) {
    return artifacts[0].name.replace(/\.md$/i, '').slice(0, 96);
  }
  return `会话 ${convId.slice(0, 8)}`;
}

function safeReadUtf8Capped(filePath, maxBytes) {
  const st = fs.statSync(filePath);
  if (st.size <= maxBytes) {
    return { text: fs.readFileSync(filePath, 'utf8'), truncated: false, size: st.size, mtimeMs: st.mtimeMs };
  }
  const fd = fs.openSync(filePath, 'r');
  try {
    const headBytes = Math.floor(maxBytes * 0.7);
    const tailBytes = maxBytes - headBytes;
    const headBuf = Buffer.allocUnsafe(headBytes);
    const tailBuf = Buffer.allocUnsafe(tailBytes);
    const r1 = fs.readSync(fd, headBuf, 0, headBytes, 0);
    const r2 = fs.readSync(fd, tailBuf, 0, tailBytes, Math.max(0, st.size - tailBytes));
    const headStr = headBuf.subarray(0, r1).toString('utf8');
    const tailStr = tailBuf.subarray(0, r2).toString('utf8');
    const tailStart = tailStr.indexOf('\n');
    const safeTail = tailStart >= 0 ? tailStr.slice(tailStart + 1) : '';
    return { text: headStr + '\n' + safeTail, truncated: true, size: st.size, mtimeMs: st.mtimeMs };
  } finally {
    fs.closeSync(fd);
  }
}

function readQuickMeta(convDir, convId, rootArtifacts) {
  const transcriptPath = path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl');
  let title = '';
  let model = '';
  let createdAt = '';
  if (fs.existsSync(transcriptPath)) {
    let fd;
    try {
      fd = fs.openSync(transcriptPath, 'r');
      const buf = Buffer.allocUnsafe(QUICK_TITLE_BYTES);
      const bytesRead = fs.readSync(fd, buf, 0, QUICK_TITLE_BYTES, 0);
      const chunk = buf.subarray(0, bytesRead).toString('utf8');
      const lines = chunk.split(/\r?\n/);
      for (const line of lines) {
        if (!line || line[0] !== '{') continue;
        let obj;
        try {
          obj = JSON.parse(line);
        } catch {
          continue;
        }
        const parsed = classifyTranscriptLine(obj);
        if (!parsed) continue;
        if (!createdAt && parsed.createdAt) createdAt = parsed.createdAt;
        if (!model && parsed.model) model = parsed.model;
        for (const e of parsed.entries) {
          if (!title && e.source === 'user' && e.text) {
            title = e.text.replace(/^[#>*\-\s]+/, '').trim().slice(0, 96);
          }
        }
        if (title && model) break;
      }
    } catch {} finally {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch {}
      }
    }
  }
  if (!title && rootArtifacts.length > 0) {
    title = rootArtifacts[0].replace(/\.md$/i, '').slice(0, 96);
  }
  return { title: title || `会话 ${convId.slice(0, 8)}`, model, createdAt };
}

function classifyTranscriptLine(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const src = String(obj.source || '').toUpperCase();
  const type = String(obj.type || '').toUpperCase();
  const stepIndex = Number.isFinite(Number(obj.step_index)) ? Number(obj.step_index) : null;
  const createdAt = typeof obj.created_at === 'string' ? obj.created_at : '';
  const model = typeof obj.model === 'string' ? obj.model : '';

  const entries = [];
  if (type === 'USER_INPUT' || src === 'USER_EXPLICIT' || src === 'USER') {
    const cleaned = stripUserTags(obj.content || '');
    if (cleaned) {
      entries.push({ source: 'user', label: 'USER', stepIndex, createdAt, text: cleaned });
    }
  } else if (type === 'PLANNER_RESPONSE') {
    if (typeof obj.content === 'string' && obj.content.trim()) {
      entries.push({ source: 'assistant', label: 'AI', stepIndex, createdAt, text: obj.content.trim() });
    }
    if (typeof obj.thinking === 'string' && obj.thinking.trim()) {
      entries.push({ source: 'thinking', label: 'THINKING', stepIndex, createdAt, text: obj.thinking.trim() });
    }
  } else if (typeof obj.content === 'string' && obj.content.trim()) {
    entries.push({ source: 'tool', label: 'TOOL', stepIndex, createdAt, text: obj.content.trim() });
  }
  return { entries, createdAt, model };
}

function getConversationSignature(convDir) {
  const transcriptPath = path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl');
  const parts = [];
  let latestMtimeMs = 0;
  try {
    const dirSt = fs.statSync(convDir);
    latestMtimeMs = Math.max(latestMtimeMs, dirSt.mtimeMs);
  } catch {}
  if (fs.existsSync(transcriptPath)) {
    try {
      const st = fs.statSync(transcriptPath);
      parts.push(`t:${st.size}:${Math.trunc(st.mtimeMs)}`);
      latestMtimeMs = Math.max(latestMtimeMs, st.mtimeMs);
    } catch {}
  }
  const rootArtifacts = [];
  try {
    const rootEntries = fs.readdirSync(convDir, { withFileTypes: true });
    for (const ent of rootEntries) {
      if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.md')) continue;
      if (PROTECTED_NAME_RE.test(ent.name)) continue;
      const full = path.join(convDir, ent.name);
      try {
        const st = fs.statSync(full);
        rootArtifacts.push({ name: ent.name, path: full, size: st.size, mtimeMs: st.mtimeMs });
        parts.push(`a:${ent.name}:${st.size}:${Math.trunc(st.mtimeMs)}`);
        latestMtimeMs = Math.max(latestMtimeMs, st.mtimeMs);
      } catch {}
    }
  } catch {}
  return { signature: parts.join('|'), latestMtimeMs, transcriptPath, rootArtifacts };
}

function loadConversationRecord(convId, brainDir, forceRefresh = false) {
  const cacheKey = `${path.resolve(brainDir)}::${convId}`;
  const cached = !forceRefresh ? indexCache.get(cacheKey) : null;
  if (cached && Date.now() - cached.checkedAt < SIG_TTL_MS) {
    return cached;
  }

  const { dir } = resolveSafeConvDir(convId, brainDir);
  const sig = getConversationSignature(dir);
  if (cached && cached.signature === sig.signature) {
    cached.checkedAt = Date.now();
    return cached;
  }

  const messages = [];
  let createdAt = '';
  let updatedAt = '';
  let model = '';
  let messageCount = 0;

  if (fs.existsSync(sig.transcriptPath)) {
    try {
      const { text } = safeReadUtf8Capped(sig.transcriptPath, MAX_TRANSCRIPT_BYTES);
      const lines = text.split(/\r?\n/);
      for (const line of lines) {
        if (!line || line[0] !== '{') continue;
        let obj;
        try {
          obj = JSON.parse(line);
        } catch {
          continue;
        }
        const parsed = classifyTranscriptLine(obj);
        if (!parsed) continue;
        if (parsed.createdAt) {
          if (!createdAt) createdAt = parsed.createdAt;
          updatedAt = parsed.createdAt;
        }
        if (parsed.model) model = parsed.model;
        for (const entry of parsed.entries) {
          messages.push(entry);
          if (entry.source === 'user' || entry.source === 'assistant') {
            messageCount++;
          }
        }
      }
    } catch {}
  }

  const artifacts = [];
  for (const art of sig.rootArtifacts) {
    try {
      const { text } = safeReadUtf8Capped(art.path, MAX_ARTIFACT_BYTES);
      artifacts.push({
        name: art.name,
        size: art.size,
        mtimeMs: art.mtimeMs,
        text,
      });
    } catch {}
  }

  const updatedAtMs = updatedAt ? Date.parse(updatedAt) || sig.latestMtimeMs : sig.latestMtimeMs;
  const fallbackIso = updatedAtMs ? new Date(updatedAtMs).toISOString() : '';
  const record = {
    convId,
    signature: sig.signature,
    checkedAt: Date.now(),
    title: deriveTitle(messages, artifacts, convId),
    model,
    createdAt: createdAt || fallbackIso,
    updatedAt: updatedAt || fallbackIso,
    updatedAtMs,
    messageCount,
    artifactNames: artifacts.map((a) => a.name),
    messages,
    artifacts,
  };

  indexCache.set(cacheKey, record);
  return record;
}

function listValidConvIds(brainDir) {
  if (!fs.existsSync(brainDir)) return [];
  let entries;
  try {
    entries = fs.readdirSync(brainDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const ids = [];
  for (const ent of entries) {
    if (ent.isSymbolicLink() || !ent.isDirectory()) continue;
    if (!CONV_ID_RE.test(ent.name)) continue;
    ids.push(ent.name);
  }
  return ids;
}

function readQuantifier(pattern, pos) {
  const ch = pattern[pos];
  if (ch === '+' || ch === '*') {
    const end = pattern[pos + 1] === '?' ? pos + 2 : pos + 1;
    return { unbounded: true, repeating: true, end };
  }
  if (ch === '?') {
    const end = pattern[pos + 1] === '?' ? pos + 2 : pos + 1;
    return { unbounded: false, repeating: false, end };
  }
  if (ch === '{') {
    const m = pattern.slice(pos).match(/^\{(\d+)(?:,(\d*))?\}\??/);
    if (m) {
      const min = Number(m[1]);
      const hasComma = m[0].includes(',');
      const max = hasComma ? (m[2] === '' ? Infinity : Number(m[2])) : min;
      if (min > 100 || (Number.isFinite(max) && max > 100)) {
        throw new Error('正则表达式包含过大的重复次数上限，已拒绝执行以保护响应性能');
      }
      return {
        unbounded: max === Infinity,
        repeating: max > 1,
        end: pos + m[0].length,
      };
    }
  }
  return null;
}

function assertSafeRegex(pattern) {
  if (/\\[1-9]\d*(?:[+*]|\{\d+,\d*\})/.test(pattern)) {
    throw new Error('正则表达式包含高回溯风险的重复反向引用，已拒绝执行');
  }
  if (/(?:\.\*|\.\+){2,}|(?:\\s\*|\\s\+){2,}|(?:\\w\*|\\w\+){2,}|(?:\\d\*|\\d\+){2,}/.test(pattern)) {
    throw new Error('正则表达式包含连续重叠通配量词，已拒绝执行以保护响应性能');
  }

  const stack = [];
  let inClass = false;
  let i = 0;

  while (i < pattern.length) {
    const ch = pattern[i];
    if (ch === '\\') {
      if (/[1-9]/.test(pattern[i + 1] || '') && stack.length > 0) {
        stack[stack.length - 1].hasBackref = true;
      }
      i += 2;
      continue;
    }
    if (inClass) {
      if (ch === ']') inClass = false;
      i += 1;
      continue;
    }
    if (ch === '[') {
      inClass = true;
      i += 1;
      continue;
    }
    if (ch === '(') {
      if (stack.length >= 6) {
        throw new Error('正则表达式分组嵌套过深（超过 6 层），已拒绝执行');
      }
      stack.push({ hasQuantifier: false, hasAlternation: false, hasBackref: false, start: i });
      i += 1;
      continue;
    }
    if (ch === '|') {
      if (stack.length > 0) stack[stack.length - 1].hasAlternation = true;
      i += 1;
      continue;
    }
    if (ch === ')') {
      const group = stack.pop();
      const body = group ? pattern.slice(group.start + 1, i) : '';
      const q = readQuantifier(pattern, i + 1);
      if (group && q && q.repeating) {
        if (group.hasQuantifier || group.hasBackref) {
          throw new Error('正则表达式包含嵌套量词/指数回溯风险（如 (a+)+），已拒绝执行');
        }
        if (group.hasAlternation) {
          const branches = body.replace(/^\?(?::|=|!|<=|<!|<[^>]+>)/, '').split('|');
          const hasWildcardBranch = branches.some((b) => /[.+*\\]|\[/.test(b));
          const hasOverlap = branches.some((a, idx) =>
            branches.some((b, j) => idx !== j && a && b && (a.startsWith(b) || b.startsWith(a) || a.endsWith(b) || b.endsWith(a)))
          );
          if (hasWildcardBranch || hasOverlap) {
            throw new Error('正则表达式包含重叠分支重复量词（ReDoS 风险），已拒绝执行');
          }
        }
      }
      if (stack.length > 0 && group) {
        const parent = stack[stack.length - 1];
        if (group.hasQuantifier || (q && q.repeating)) parent.hasQuantifier = true;
        if (group.hasBackref) parent.hasBackref = true;
      }
      i = q ? q.end : i + 1;
      continue;
    }

    const q = readQuantifier(pattern, i);
    if (q) {
      if (stack.length > 0) {
        stack[stack.length - 1].hasQuantifier = true;
      }
      i = q.end;
      continue;
    }
    i += 1;
  }
}

function compileMatcher(query, options = {}) {
  const raw = String(query || '').trim();
  if (!raw) return null;
  if (raw.length > MAX_QUERY_LEN) {
    throw new Error(`搜索关键词不能超过 ${MAX_QUERY_LEN} 个字符`);
  }
  const flags = options.caseSensitive ? 'g' : 'gi';
  if (options.regex) {
    assertSafeRegex(raw);
    try {
      const re = new RegExp(raw, flags);
      return { type: 'regex', re, raw };
    } catch (err) {
      throw new Error(`正则表达式无效: ${err.message}`);
    }
  }
  const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { type: 'literal', re: new RegExp(escaped, flags), raw };
}

function buildSnippet(text, index, matchText, radius = 64) {
  const safeText = String(text || '');
  const start = Math.max(0, index - radius);
  const end = Math.min(safeText.length, index + matchText.length + radius);
  const before = (start > 0 ? '…' : '') + safeText.slice(start, index).replace(/\s+/g, ' ');
  const match = matchText.replace(/\s+/g, ' ');
  const after = safeText.slice(index + matchText.length, end).replace(/\s+/g, ' ') + (end < safeText.length ? '…' : '');
  return { before, match, after };
}

function findMatchesInText(text, matcher, maxHits, deadlineMs = Infinity) {
  if (!text || !matcher) return [];
  const hits = [];

  if (matcher.type === 'regex') {
    const bounded = text.length > MAX_REGEX_TEXT_LEN ? text.slice(0, MAX_REGEX_TEXT_LEN) : text;
    let offset = 0;
    const seenPositions = new Set();
    while (offset < bounded.length && hits.length < maxHits) {
      if (Date.now() > deadlineMs) break;
      const chunk = bounded.slice(offset, offset + REGEX_CHUNK_LEN);
      const re = new RegExp(matcher.re.source, matcher.re.flags);
      let m;
      let guard = 0;
      while ((m = re.exec(chunk)) !== null && hits.length < maxHits && guard < 120) {
        guard++;
        if (guard % 16 === 0 && Date.now() > deadlineMs) break;
        const matched = m[0];
        if (!matched) {
          re.lastIndex = Math.min(chunk.length, re.lastIndex + 1);
          if (re.lastIndex >= chunk.length) break;
          continue;
        }
        const absIdx = offset + m.index;
        if (!seenPositions.has(absIdx)) {
          seenPositions.add(absIdx);
          hits.push(buildSnippet(bounded, absIdx, matched));
        }
      }
      if (offset + REGEX_CHUNK_LEN >= bounded.length) break;
      offset += REGEX_CHUNK_LEN - REGEX_CHUNK_OVERLAP;
    }
    return hits;
  }

  const re = new RegExp(matcher.re.source, matcher.re.flags);
  let m;
  let guard = 0;
  while ((m = re.exec(text)) !== null && hits.length < maxHits && guard < 200) {
    guard++;
    if (guard % 32 === 0 && Date.now() > deadlineMs) break;
    const matched = m[0];
    if (!matched) {
      re.lastIndex = Math.min(text.length, re.lastIndex + 1);
      if (re.lastIndex >= text.length) break;
      continue;
    }
    hits.push(buildSnippet(text, m.index, matched));
  }
  return hits;
}

function searchHistory(options = {}) {
  const startedAt = Date.now();
  const timeoutMs = Number.isFinite(Number(options.timeoutMs))
    ? Math.max(100, Math.min(15000, Number(options.timeoutMs)))
    : DEFAULT_SEARCH_TIMEOUT_MS;
  const deadlineMs = startedAt + timeoutMs;
  const brainDir = options.brainDir ? path.resolve(options.brainDir) : getBrainDir();
  const query = String(options.query || '').trim();
  const regex = Boolean(options.regex);
  const caseSensitive = Boolean(options.caseSensitive);
  const scope = ['all', 'messages', 'artifacts'].includes(options.scope) ? options.scope : 'all';
  const includeThinking = Boolean(options.includeThinking);
  const includeToolOutputs = Boolean(options.includeToolOutputs);
  const limit = Math.max(1, Math.min(200, Number(options.limit) || 40));
  const maxMatchesPerConv = Math.max(1, Math.min(10, Number(options.maxMatchesPerConv) || 3));
  const refresh = Boolean(options.refresh);

  const matcher = query ? compileMatcher(query, { regex, caseSensitive }) : null;
  const convIds = listValidConvIds(brainDir);

  const results = [];
  let totalHits = 0;
  let timedOut = false;

  for (const convId of convIds) {
    if (matcher && Date.now() > deadlineMs) {
      timedOut = true;
      break;
    }
    let record;
    try {
      record = loadConversationRecord(convId, brainDir, refresh);
    } catch {
      continue;
    }

    if (!matcher) {
      const storage = storageCache.get(`${path.resolve(brainDir)}::${convId}`);
      results.push({
        convId: record.convId,
        title: record.title,
        model: record.model,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        updatedAtMs: record.updatedAtMs,
        messageCount: record.messageCount,
        artifactCount: record.artifactNames.length,
        artifacts: record.artifactNames.slice(0, 8),
        totalBytes: storage ? storage.totalBytes : null,
        cleanableBytes: storage ? storage.cleanableBytes : null,
        hitCount: 0,
        matches: [],
      });
      continue;
    }

    const matches = [];
    let convHits = 0;

    if (scope !== 'artifacts') {
      const idOrTitleHits = findMatchesInText(`${record.title} ${record.convId}`, matcher, 1, deadlineMs);
      if (idOrTitleHits.length) {
        convHits += idOrTitleHits.length;
      }
      for (const msg of record.messages) {
        if (Date.now() > deadlineMs) {
          timedOut = true;
          break;
        }
        if (msg.source === 'thinking' && !includeThinking) continue;
        if (msg.source === 'tool' && !includeToolOutputs) continue;
        const remain = maxMatchesPerConv - matches.length;
        const found = findMatchesInText(msg.text, matcher, Math.max(1, remain), deadlineMs);
        if (!found.length) continue;
        convHits += found.length;
        for (const sn of found) {
          if (matches.length >= maxMatchesPerConv) break;
          matches.push({
            source: msg.source,
            label: msg.label,
            stepIndex: msg.stepIndex,
            createdAt: msg.createdAt,
            before: sn.before,
            match: sn.match,
            after: sn.after,
          });
        }
      }
    }

    if (scope !== 'messages' && !timedOut) {
      for (const art of record.artifacts) {
        if (Date.now() > deadlineMs) {
          timedOut = true;
          break;
        }
        const remain = maxMatchesPerConv - matches.length;
        const found = findMatchesInText(`${art.name}\n${art.text}`, matcher, Math.max(1, remain), deadlineMs);
        if (!found.length) continue;
        convHits += found.length;
        for (const sn of found) {
          if (matches.length >= maxMatchesPerConv) break;
          matches.push({
            source: 'artifact',
            label: art.name,
            stepIndex: null,
            createdAt: art.mtimeMs ? new Date(art.mtimeMs).toISOString() : record.updatedAt,
            before: sn.before,
            match: sn.match,
            after: sn.after,
          });
        }
      }
    }

    if (convHits > 0) {
      totalHits += convHits;
      const storage = storageCache.get(`${path.resolve(brainDir)}::${convId}`);
      results.push({
        convId: record.convId,
        title: record.title,
        model: record.model,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        updatedAtMs: record.updatedAtMs,
        messageCount: record.messageCount,
        artifactCount: record.artifactNames.length,
        artifacts: record.artifactNames.slice(0, 8),
        totalBytes: storage ? storage.totalBytes : null,
        cleanableBytes: storage ? storage.cleanableBytes : null,
        hitCount: convHits,
        matches,
      });
    }
  }

  results.sort((a, b) => {
    if (matcher && b.hitCount !== a.hitCount) return b.hitCount - a.hitCount;
    return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
  });

  return {
    ok: true,
    query,
    regex,
    caseSensitive,
    scope,
    brainDir,
    timedOut,
    totalConversations: convIds.length,
    matchedConversations: results.length,
    totalHits,
    durationMs: Date.now() - startedAt,
    results: results.slice(0, limit),
  };
}

function getConversationPreview(convId, options = {}) {
  const brainDir = options.brainDir ? path.resolve(options.brainDir) : getBrainDir();
  const { convId: safeId } = resolveSafeConvDir(convId, brainDir);
  const includeThinking = Boolean(options.includeThinking);
  const record = loadConversationRecord(safeId, brainDir, Boolean(options.refresh));

  const messages = record.messages
    .filter((m) => m.source === 'user' || m.source === 'assistant' || (includeThinking && m.source === 'thinking'))
    .slice(0, 120)
    .map((m) => ({
      source: m.source,
      label: m.label,
      stepIndex: m.stepIndex,
      createdAt: m.createdAt,
      text: m.text.slice(0, 8000),
    }));

  const artifacts = record.artifacts.slice(0, 12).map((a) => ({
    name: a.name,
    size: a.size,
    excerpt: a.text.slice(0, 4000),
  }));

  const mdLines = [`# ${record.title}`, '', `- Conversation ID: \`${record.convId}\``, `- Updated: ${record.updatedAt || '-'}`];
  if (record.model) mdLines.push(`- Model: \`${record.model}\``);
  mdLines.push('');
  for (const m of messages) {
    const heading = m.source === 'user' ? '## User' : m.source === 'thinking' ? '### Thinking' : '## Assistant';
    mdLines.push(heading, '', m.text, '');
  }

  return {
    ok: true,
    convId: record.convId,
    title: record.title,
    model: record.model,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    messageCount: record.messageCount,
    messages,
    artifacts,
    markdown: mdLines.join('\n'),
  };
}

// Single-pass async directory walk (zero double-traversal, non-blocking event loop)
async function walkTreeAsync(rootDir) {
  const state = { bytes: 0, fileCount: 0, hasProtected: false, latestMtimeMs: 0 };
  const stack = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = await fsp.readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }
    const files = [];
    for (const ent of entries) {
      if (ent.isSymbolicLink()) continue;
      const full = path.join(current, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile()) {
        if (PROTECTED_NAME_RE.test(ent.name)) state.hasProtected = true;
        files.push(full);
      }
    }
    if (files.length > 0) {
      const stats = await Promise.all(
        files.map((fp) => fsp.stat(fp).catch(() => null))
      );
      for (const st of stats) {
        if (!st) continue;
        state.bytes += st.size;
        state.fileCount += 1;
        if (st.mtimeMs > state.latestMtimeMs) state.latestMtimeMs = st.mtimeMs;
      }
    }
  }
  return state;
}

async function analyzeConversationDiskAsync(convDir) {
  const breakdown = {
    mediaBytes: 0,
    tempMediaBytes: 0,
    browserBytes: 0,
    fullLogBytes: 0,
    stepsBytes: 0,
    transcriptBytes: 0,
    artifactBytes: 0,
    uploadedBytes: 0,
    otherBytes: 0,
  };
  const cleanableTargets = [];
  const rootArtifacts = [];
  let totalBytes = 0;
  let fileCount = 0;
  let hasProtected = false;
  let latestMtimeMs = 0;

  let rootEntries;
  try {
    rootEntries = await fsp.readdir(convDir, { withFileTypes: true });
  } catch {
    return { totalBytes, cleanableBytes: 0, fileCount, hasProtected, latestMtimeMs, breakdown, cleanableTargets, rootArtifacts };
  }

  for (const ent of rootEntries) {
    if (ent.isSymbolicLink()) continue;
    const full = path.join(convDir, ent.name);
    if (ent.isFile()) {
      let st;
      try {
        st = await fsp.stat(full);
      } catch {
        continue;
      }
      totalBytes += st.size;
      fileCount += 1;
      if (st.mtimeMs > latestMtimeMs) latestMtimeMs = st.mtimeMs;
      if (PROTECTED_NAME_RE.test(ent.name)) {
        hasProtected = true;
        continue;
      }
      const ext = path.extname(ent.name).toLowerCase();
      if (CLEANABLE_ROOT_MEDIA_EXTS.has(ext)) {
        breakdown.mediaBytes += st.size;
        cleanableTargets.push({ path: full, rel: ent.name, kind: 'file', bytes: st.size });
      } else if (ext === '.md') {
        breakdown.artifactBytes += st.size;
        rootArtifacts.push(ent.name);
      } else {
        breakdown.otherBytes += st.size;
      }
    } else if (ent.isDirectory()) {
      if (ent.name === '.tempmediaStorage' || ent.name === 'browser_sandbox') {
        const sub = await walkTreeAsync(full);
        totalBytes += sub.bytes;
        fileCount += sub.fileCount;
        if (sub.hasProtected) hasProtected = true;
        if (sub.latestMtimeMs > latestMtimeMs) latestMtimeMs = sub.latestMtimeMs;
        if (sub.bytes > 0 && !sub.hasProtected) {
          cleanableTargets.push({ path: full, rel: ent.name, kind: 'dir', bytes: sub.bytes });
          if (ent.name === '.tempmediaStorage') breakdown.tempMediaBytes += sub.bytes;
          else breakdown.browserBytes += sub.bytes;
        } else {
          breakdown.otherBytes += sub.bytes;
        }
      } else if (ent.name === '.user_uploaded') {
        const sub = await walkTreeAsync(full);
        totalBytes += sub.bytes;
        fileCount += sub.fileCount;
        if (sub.hasProtected) hasProtected = true;
        if (sub.latestMtimeMs > latestMtimeMs) latestMtimeMs = sub.latestMtimeMs;
        breakdown.uploadedBytes += sub.bytes;
      } else if (ent.name === '.system_generated') {
        let sgEntries = [];
        try {
          sgEntries = await fsp.readdir(full, { withFileTypes: true });
        } catch {}
        for (const sg of sgEntries) {
          if (sg.isSymbolicLink()) continue;
          const sgFull = path.join(full, sg.name);
          if (sg.isDirectory() && sg.name === 'steps') {
            const sub = await walkTreeAsync(sgFull);
            totalBytes += sub.bytes;
            fileCount += sub.fileCount;
            if (sub.hasProtected) hasProtected = true;
            if (sub.latestMtimeMs > latestMtimeMs) latestMtimeMs = sub.latestMtimeMs;
            if (sub.bytes > 0 && !sub.hasProtected) {
              breakdown.stepsBytes += sub.bytes;
              cleanableTargets.push({ path: sgFull, rel: path.join('.system_generated', 'steps'), kind: 'dir', bytes: sub.bytes });
            } else {
              breakdown.otherBytes += sub.bytes;
            }
          } else if (sg.isDirectory() && sg.name === 'logs') {
            let logEntries = [];
            try {
              logEntries = await fsp.readdir(sgFull, { withFileTypes: true });
            } catch {}
            const hasCompactTranscript = logEntries.some((le) => le.isFile() && le.name === 'transcript.jsonl');
            for (const le of logEntries) {
              if (le.isSymbolicLink()) continue;
              const leFull = path.join(sgFull, le.name);
              if (le.isDirectory()) {
                const sub = await walkTreeAsync(leFull);
                totalBytes += sub.bytes;
                fileCount += sub.fileCount;
                if (sub.hasProtected) hasProtected = true;
                if (sub.latestMtimeMs > latestMtimeMs) latestMtimeMs = sub.latestMtimeMs;
                if ((le.name === 'media' || le.name === 'chunks') && sub.bytes > 0 && !sub.hasProtected) {
                  breakdown.mediaBytes += sub.bytes;
                  cleanableTargets.push({
                    path: leFull,
                    rel: path.join('.system_generated', 'logs', le.name),
                    kind: 'dir',
                    bytes: sub.bytes,
                  });
                } else {
                  breakdown.otherBytes += sub.bytes;
                }
              } else if (le.isFile()) {
                let st;
                try {
                  st = await fsp.stat(leFull);
                } catch {
                  continue;
                }
                totalBytes += st.size;
                fileCount += 1;
                if (st.mtimeMs > latestMtimeMs) latestMtimeMs = st.mtimeMs;
                if (PROTECTED_NAME_RE.test(le.name)) {
                  hasProtected = true;
                  continue;
                }
                if (le.name === 'transcript.jsonl') {
                  breakdown.transcriptBytes += st.size;
                } else if (le.name === 'transcript_full.jsonl' && hasCompactTranscript && st.size >= FULL_LOG_CLEAN_THRESHOLD) {
                  breakdown.fullLogBytes += st.size;
                  cleanableTargets.push({
                    path: leFull,
                    rel: path.join('.system_generated', 'logs', 'transcript_full.jsonl'),
                    kind: 'file',
                    bytes: st.size,
                  });
                } else {
                  breakdown.otherBytes += st.size;
                }
              }
            }
          } else if (sg.isDirectory()) {
            const sub = await walkTreeAsync(sgFull);
            totalBytes += sub.bytes;
            fileCount += sub.fileCount;
            if (sub.hasProtected) hasProtected = true;
            if (sub.latestMtimeMs > latestMtimeMs) latestMtimeMs = sub.latestMtimeMs;
            breakdown.otherBytes += sub.bytes;
          } else if (sg.isFile()) {
            let st;
            try {
              st = await fsp.stat(sgFull);
            } catch {
              continue;
            }
            totalBytes += st.size;
            fileCount += 1;
            if (st.mtimeMs > latestMtimeMs) latestMtimeMs = st.mtimeMs;
            if (PROTECTED_NAME_RE.test(sg.name)) hasProtected = true;
            breakdown.otherBytes += st.size;
          }
        }
      } else {
        const sub = await walkTreeAsync(full);
        totalBytes += sub.bytes;
        fileCount += sub.fileCount;
        if (sub.hasProtected) hasProtected = true;
        if (sub.latestMtimeMs > latestMtimeMs) latestMtimeMs = sub.latestMtimeMs;
        breakdown.otherBytes += sub.bytes;
      }
    }
  }

  if (fileCount === 0 && latestMtimeMs === 0) {
    try {
      const dirSt = await fsp.stat(convDir);
      if (dirSt.mtimeMs > latestMtimeMs) latestMtimeMs = dirSt.mtimeMs;
    } catch {}
  }

  const cleanableBytes = cleanableTargets.reduce((sum, item) => sum + item.bytes, 0);
  return { totalBytes, cleanableBytes, fileCount, hasProtected, latestMtimeMs, breakdown, cleanableTargets, rootArtifacts };
}

async function inspectConversationStorageAsync(convId, brainDir, options = {}) {
  const { dir } = resolveSafeConvDir(convId, brainDir);
  const cacheKey = `${path.resolve(brainDir)}::${convId}`;
  const forceRefresh = Boolean(options.refresh);
  const cached = !forceRefresh ? storageCache.get(cacheKey) : null;
  if (cached && Date.now() - cached.scannedAt < STORAGE_CACHE_TTL_MS) {
    return cached;
  }

  const disk = await analyzeConversationDiskAsync(dir);
  let title = `会话 ${convId.slice(0, 8)}`;
  let updatedAt = disk.latestMtimeMs ? new Date(disk.latestMtimeMs).toISOString() : '';
  let updatedAtMs = disk.latestMtimeMs || 0;
  let messageCount = 0;
  let artifactCount = disk.rootArtifacts.length;
  let model = '';

  const rec = indexCache.get(cacheKey);
  if (rec) {
    title = rec.title;
    updatedAt = rec.updatedAt || updatedAt;
    updatedAtMs = Math.max(updatedAtMs, rec.updatedAtMs || 0);
    messageCount = rec.messageCount;
    artifactCount = rec.artifactNames.length;
    model = rec.model;
  } else {
    const quick = readQuickMeta(dir, convId, disk.rootArtifacts);
    title = quick.title;
    model = quick.model;
  }

  const info = {
    convId,
    title,
    model,
    updatedAt,
    updatedAtMs,
    messageCount,
    artifactCount,
    fileCount: disk.fileCount,
    totalBytes: disk.totalBytes,
    cleanableBytes: disk.cleanableBytes,
    hasProtectedFiles: disk.hasProtected,
    breakdown: disk.breakdown,
    cleanableTargetCount: disk.cleanableTargets.length,
    scannedAt: Date.now(),
  };
  storageCache.set(cacheKey, info);
  return info;
}

async function runWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      try {
        results[idx] = await fn(items[idx], idx);
      } catch {
        results[idx] = null;
      }
    }
  });
  await Promise.all(workers);
  return results;
}

async function scanBrainStorage(options = {}) {
  const startedAt = Date.now();
  const brainDir = options.brainDir ? path.resolve(options.brainDir) : getBrainDir();
  const activeConvId = typeof options.activeConvId === 'string' && CONV_ID_RE.test(options.activeConvId.trim())
    ? options.activeConvId.trim()
    : '';
  const recentGuardMs = Number.isFinite(Number(options.recentGuardMs))
    ? Math.max(0, Number(options.recentGuardMs))
    : DEFAULT_RECENT_GUARD_MS;
  const sortBy = ['cleanable', 'total', 'updated'].includes(options.sortBy) ? options.sortBy : 'cleanable';
  const minDaysOld = Math.max(0, Number(options.minDaysOld) || 0);
  const limit = Math.max(1, Math.min(500, Number(options.limit) || 200));
  const refresh = Boolean(options.refresh);

  const convIds = listValidConvIds(brainDir);
  const scanned = await runWithConcurrency(convIds, 12, (id) =>
    inspectConversationStorageAsync(id, brainDir, { refresh })
  );

  const now = Date.now();
  const items = [];
  let totalBytes = 0;
  let totalCleanableBytes = 0;

  for (const info of scanned) {
    if (!info) continue;
    const ageDays = info.updatedAtMs ? Math.max(0, Math.floor((now - info.updatedAtMs) / 86400000)) : 0;
    const recentlyModified = info.updatedAtMs > 0 && now - info.updatedAtMs < recentGuardMs;
    const isActive = Boolean((activeConvId && info.convId === activeConvId) || recentlyModified);

    totalBytes += info.totalBytes;
    if (!isActive) {
      totalCleanableBytes += info.cleanableBytes;
    }

    if (minDaysOld > 0 && ageDays < minDaysOld) continue;

    items.push({
      ...info,
      ageDays,
      isActive,
      activeReason: activeConvId && info.convId === activeConvId ? 'current' : recentlyModified ? 'recent' : '',
    });
  }

  items.sort((a, b) => {
    if (sortBy === 'total') return b.totalBytes - a.totalBytes;
    if (sortBy === 'updated') return b.updatedAtMs - a.updatedAtMs;
    if (b.cleanableBytes !== a.cleanableBytes) return b.cleanableBytes - a.cleanableBytes;
    return b.totalBytes - a.totalBytes;
  });

  return {
    ok: true,
    brainDir,
    activeConvId,
    conversationCount: convIds.length,
    totalBytes,
    totalCleanableBytes,
    durationMs: Date.now() - startedAt,
    items: items.slice(0, limit),
  };
}

async function movePathsToRecycleBin(verifiedPaths, brainDir) {
  if (!verifiedPaths.length) return;
  for (const p of verifiedPaths) {
    if (!isPathInside(brainDir, p)) {
      throw new Error('安全拦截：清理目标超出 Brain 目录边界');
    }
    if (PROTECTED_NAME_RE.test(path.basename(p))) {
      throw new Error('安全拦截：禁止删除受保护文件');
    }
  }

  const trashOverride = getTrashOverrideDir();
  if (trashOverride) {
    fs.mkdirSync(trashOverride, { recursive: true });
    for (const src of verifiedPaths) {
      if (!fs.existsSync(src)) continue;
      const rel = path.relative(brainDir, src).replace(/[\\/]+/g, '__');
      const dest = path.join(trashOverride, `${Date.now()}-${rel}`);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      try {
        fs.renameSync(src, dest);
      } catch {
        fs.cpSync(src, dest, { recursive: true });
        fs.rmSync(src, { recursive: true, force: true });
      }
    }
    return;
  }

  if (process.platform === 'darwin') {
    // 优先通过 Finder AppleScript 移入 macOS 废纸篓（支持「放回原处」），路径全部通过临时清单文件传递，零脚本插值；
    // 若无头环境（如 SSH/CI）Finder 不可用，则安全回退移动到 ~/.Trash（保留防重名后缀，绝不直接永久删除）。
    const manifestFile = path.join(
      os.tmpdir(),
      `agy-trash-${process.pid}-${crypto.randomBytes(6).toString('hex')}.txt`
    );
    fs.writeFileSync(manifestFile, verifiedPaths.join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
    const appleScript = [
      'set manifestPath to (system attribute "AGY_TRASH_MANIFEST")',
      'set rawText to read (POSIX file manifestPath) as «class utf8»',
      'set lineList to paragraphs of rawText',
      'tell application "Finder"',
      '  repeat with p in lineList',
      '    set s to (p as text)',
      '    if length of s > 0 then',
      '      delete (POSIX file s as alias)',
      '    end if',
      '  end repeat',
      'end tell',
    ].join('\n');
    try {
      await execFileAsync('osascript', ['-e', appleScript], {
        env: { ...process.env, AGY_TRASH_MANIFEST: manifestFile },
        timeout: 30000,
      });
      return;
    } catch {
      const trashDir = path.join(os.homedir(), '.Trash');
      fs.mkdirSync(trashDir, { recursive: true });
      for (const src of verifiedPaths) {
        if (!fs.existsSync(src)) continue;
        const base = path.basename(src);
        let dest = path.join(trashDir, base);
        let idx = 1;
        while (fs.existsSync(dest)) {
          dest = path.join(trashDir, `${base}-${Date.now()}-${idx++}`);
        }
        try {
          fs.renameSync(src, dest);
        } catch {
          fs.cpSync(src, dest, { recursive: true });
          fs.rmSync(src, { recursive: true, force: true });
        }
      }
      return;
    } finally {
      try { fs.unlinkSync(manifestFile); } catch {}
    }
  }

  if (process.platform !== 'win32') {
    throw new Error('当前平台暂不支持自动移入系统回收站，请手动清理或配置测试回收站目录');
  }

  const manifestFile = path.join(
    os.tmpdir(),
    `agy-recycle-${process.pid}-${crypto.randomBytes(6).toString('hex')}.json`
  );
  fs.writeFileSync(manifestFile, JSON.stringify({ targets: verifiedPaths }), { encoding: 'utf8', mode: 0o600 });

  const psScript = [
    "$ErrorActionPreference = 'Stop';",
    "Add-Type -AssemblyName Microsoft.VisualBasic;",
    "$raw = [System.IO.File]::ReadAllText($env:AGY_RECYCLE_MANIFEST, [System.Text.Encoding]::UTF8);",
    "$parsed = ConvertFrom-Json -InputObject $raw;",
    "foreach ($p in @($parsed.targets)) {",
    "  if (-not $p) { continue }",
    "  if (Test-Path -LiteralPath $p -PathType Container) {",
    "    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin');",
    "  } elseif (Test-Path -LiteralPath $p -PathType Leaf) {",
    "    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin');",
    "  }",
    "}",
  ].join(' ');

  try {
    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      env: {
        ...process.env,
        AGY_RECYCLE_MANIFEST: manifestFile,
      },
      windowsHide: true,
      timeout: 60000,
    });
  } finally {
    try {
      fs.unlinkSync(manifestFile);
    } catch {}
  }
}

async function cleanBrainStorage(options = {}) {
  const brainDir = options.brainDir ? path.resolve(options.brainDir) : getBrainDir();
  const mode = options.mode === 'conversation' ? 'conversation' : 'cache';
  const confirm = options.confirm === true;
  if (!confirm) {
    throw new Error('清理操作必须通过二次确认 (confirm: true)');
  }
  const convIds = Array.isArray(options.convIds) ? [...new Set(options.convIds)] : [];
  if (!convIds.length || convIds.length > 100) {
    throw new Error('请选择 1~100 个需要清理的会话');
  }
  const activeConvId = typeof options.activeConvId === 'string' && CONV_ID_RE.test(options.activeConvId.trim())
    ? options.activeConvId.trim()
    : '';
  const recentGuardMs = Number.isFinite(Number(options.recentGuardMs))
    ? Math.max(0, Number(options.recentGuardMs))
    : DEFAULT_RECENT_GUARD_MS;

  const toRecycle = [];
  const skipped = [];
  const results = [];
  let freedBytes = 0;
  const now = Date.now();

  for (const rawId of convIds) {
    const { convId, dir } = resolveSafeConvDir(rawId, brainDir);
    if (!fs.existsSync(dir)) {
      skipped.push({ convId, reason: '会话目录不存在' });
      continue;
    }
    if (activeConvId && convId === activeConvId) {
      skipped.push({ convId, reason: '跳过当前正在浏览的活跃会话' });
      continue;
    }

    const disk = await analyzeConversationDiskAsync(dir);
    if (disk.latestMtimeMs > 0 && now - disk.latestMtimeMs < recentGuardMs) {
      skipped.push({ convId, reason: '跳过最近 2 分钟内活跃写入的会话' });
      continue;
    }

    if (mode === 'conversation') {
      if (disk.hasProtected) {
        skipped.push({ convId, reason: '包含受保护的 .pb 或凭据文件，拒绝整目录清理' });
        continue;
      }
      toRecycle.push(dir);
      freedBytes += disk.totalBytes;
      results.push({ convId, mode, targetCount: 1, bytes: disk.totalBytes });
    } else {
      if (!disk.cleanableTargets.length) {
        skipped.push({ convId, reason: '无可安全清理的媒体或大缓存' });
        continue;
      }
      for (const t of disk.cleanableTargets) {
        toRecycle.push(t.path);
      }
      freedBytes += disk.cleanableBytes;
      results.push({ convId, mode, targetCount: disk.cleanableTargets.length, bytes: disk.cleanableBytes });
    }
  }

  if (toRecycle.length > 0) {
    await movePathsToRecycleBin(toRecycle, brainDir);
    for (const r of results) {
      const cacheKey = `${path.resolve(brainDir)}::${r.convId}`;
      storageCache.delete(cacheKey);
      if (mode === 'conversation') {
        indexCache.delete(cacheKey);
      }
    }
  }

  return {
    ok: true,
    mode,
    recycledTargets: toRecycle.length,
    cleanedConversations: results.length,
    freedBytes,
    results,
    skipped,
  };
}

function clearCache() {
  indexCache.clear();
  storageCache.clear();
}

module.exports = {
  CONV_ID_RE,
  CLEANABLE_REL_DIRS,
  getBrainDir,
  validateConvId,
  resolveSafeConvDir,
  searchHistory,
  getConversationPreview,
  scanBrainStorage,
  cleanBrainStorage,
  clearCache,
};
