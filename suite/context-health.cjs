'use strict';

/**
 * Antigravity 上下文健康与 KV Cache 透视镜 + Rules/MCP 瘦身诊断后端引擎
 * ----------------------------------------------------------------------
 * - 只读增量按 byte-offset 解析 brain/<convId>/.system_generated/logs/transcript.jsonl
 * - 精准兼容 Antigravity 原生字段 (input_tokens + cache_read_tokens) 与 Gemini usageMetadata
 * - 监测上下文窗口占用率、检测 KV Prompt Cache 断崖式跌落/归零异常
 * - 只读扫描 Rules / Skills / MCP 体积分布与官方红线（Rules 池 20K tok / 单文件 24KB）
 * - 检测工作区 .antigravityignore 缺失项，仅在用户显式触发时原子追加推荐规则
 * - 严格隐私与安全：绝不读取 .env / 密钥 / 凭据文件，绝不输出 MCP env/headers/args，绝不硬编码用户名
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const CONV_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{3,127}$/;
const MAX_RULE_READ_BYTES = 256 * 1024;
const MAX_TRANSCRIPT_TAIL_BYTES = 8 * 1024 * 1024;
const RULES_POOL_TOKEN_LIMIT = 20000;
const SINGLE_RULE_BYTE_LIMIT = 24 * 1024;
const MCP_WARN_COUNT = 8;
const MCP_EST_SCHEMA_TOKENS_PER_SERVER = 650;
const SKILLS_WARN_COUNT = 25;

// 严格拒绝读取的敏感文件名正则（绝不碰 .env / 凭据 / 私钥 / 账号库）
const FORBIDDEN_SECRET_RE = /(?:^|[\\/])(?:\.env(?:\.[^\\/]*)?|\.git-credentials|\.npmrc|\.pypirc|\.netrc|id_rsa(?:\.pub)?|id_ed25519(?:\.pub)?|(?:accounts|models|oauth_creds|google_accounts|app_storage|reverse-proxy|credentials|secrets?)\.json|.*\.(?:pem|key|p12|pfx|kdbx|pb|sqlite|db))$/i;

// 增量读取缓存：filePath -> { offset, size, mtimeMs, remainder, steps, totalLines, model }
const transcriptCache = new Map();

function getGeminiDir() {
  if (process.env.AGY_GEMINI_DIR && String(process.env.AGY_GEMINI_DIR).trim()) {
    return path.resolve(String(process.env.AGY_GEMINI_DIR).trim());
  }
  return path.join(os.homedir(), '.gemini');
}

function getAntigravityDir() {
  const envDir = process.env.AGY_ANTIGRAVITY_DIR || process.env.AGY_DATA_DIR;
  if (envDir && String(envDir).trim()) {
    return path.resolve(String(envDir).trim());
  }
  return path.join(getGeminiDir(), 'antigravity');
}

function getBrainDir() {
  if (process.env.AGY_BRAIN_DIR && String(process.env.AGY_BRAIN_DIR).trim()) {
    return path.resolve(String(process.env.AGY_BRAIN_DIR).trim());
  }
  return path.join(getAntigravityDir(), 'brain');
}

function round1(v) {
  return Math.round(Number(v) * 10) / 10;
}

function estimateTokens(raw) {
  const str = String(raw || '');
  if (!str) return 0;
  let cjk = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (
      (code >= 0x4E00 && code <= 0x9FFF) ||
      (code >= 0x3000 && code <= 0x30FF) ||
      (code >= 0xFF00 && code <= 0xFFEF)
    ) {
      cjk++;
    }
  }
  const rest = str.length - cjk;
  return Math.max(1, Math.round(cjk * 0.68 + rest * 0.27));
}

function validWindow(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 10000000;
}

function resolveContextWindow(modelName = '', explicitOverride = null) {
  if (validWindow(explicitOverride)) return Number(explicitOverride);
  const lower = String(modelName || '').toLowerCase();
  if (!lower) return 200000;
  if (/\[1m\]|\b1m\b/.test(lower)) return 1000000;
  if (/gemini-(?:4|3|2\.5|2\.0|1\.5)/.test(lower)) return 1000000;
  if (/^gemini-(?:helium|neon|carbon|hydrogen|argon|pro-orchestrator)\b/.test(lower) ||
      /^orchestrator\s*\((?:neon|carbon|argon)\)$/.test(lower)) return 1000000;
  if (/claude/.test(lower)) return 200000;
  if (/gpt-5/.test(lower)) return 400000;
  if (/gpt-4|gpt-oss|o1|o3|o4|deepseek/.test(lower)) return 128000;
  return 200000;
}

function validateConvId(convId) {
  if (typeof convId !== 'string') throw new Error('会话 ID 必须为字符串');
  const trimmed = convId.trim();
  if (!trimmed || trimmed !== convId || trimmed.includes('\0') || !CONV_ID_RE.test(trimmed)) {
    throw new Error('非法的会话 ID 格式');
  }
  return trimmed;
}

function isPathInside(rootDir, targetPath) {
  const normRoot = path.resolve(rootDir);
  const normTarget = path.resolve(targetPath);
  if (process.platform === 'win32') {
    const rel = path.relative(normRoot.toLowerCase(), normTarget.toLowerCase());
    return Boolean(rel && rel !== '.' && !rel.startsWith('..') && !path.isAbsolute(rel));
  }
  const rel = path.relative(normRoot, normTarget);
  return Boolean(rel && rel !== '.' && !rel.startsWith('..') && !path.isAbsolute(rel));
}

function isForbiddenSecretPath(filePath) {
  return FORBIDDEN_SECRET_RE.test(String(filePath || ''));
}

function resolveRealRoot(dirPath) {
  if (!dirPath) return '';
  try {
    const resolved = path.resolve(dirPath);
    if (!fs.existsSync(resolved)) return '';
    return fs.realpathSync(resolved);
  } catch {
    return '';
  }
}

function isSameOrInside(rootDir, targetPath) {
  const normRoot = path.resolve(rootDir);
  const normTarget = path.resolve(targetPath);
  if (process.platform === 'win32') {
    return normRoot.toLowerCase() === normTarget.toLowerCase() || isPathInside(normRoot, normTarget);
  }
  return normRoot === normTarget || isPathInside(normRoot, normTarget);
}

function sanitizeWorkspacePath(rawWorkspace) {
  if (typeof rawWorkspace !== 'string') return '';
  const trimmed = rawWorkspace.trim();
  if (!trimmed || trimmed.includes('\0')) return '';
  // 拦截全部 UNC 路径（包含 \\、//、/\、\/ 混合斜杠）及 Windows ADS（冒号出现在盘符之后）
  if (/^[\\/]{2}/.test(trimmed)) {
    throw new Error('拒绝访问 UNC 网络路径');
  }
  const withoutDrive = /^[a-zA-Z]:[\\/]/.test(trimmed) ? trimmed.slice(2) : trimmed;
  if (withoutDrive.includes(':')) {
    throw new Error('拒绝访问包含 NTFS 数据流 (ADS) 的路径');
  }
  const resolved = path.resolve(trimmed);
  if (!fs.existsSync(resolved)) return '';
  const st = fs.statSync(resolved);
  if (!st.isDirectory()) return '';
  const real = fs.realpathSync(resolved);
  if (/^[\\/]{2}/.test(real)) {
    throw new Error('拒绝访问 UNC 网络路径');
  }
  return real;
}

function anonymizeDisplayPath(absPath, workspaceDir = '') {
  if (!absPath) return '';
  const norm = path.resolve(absPath);
  if (workspaceDir && isPathInside(workspaceDir, norm)) {
    return path.relative(workspaceDir, norm).replace(/\\/g, '/');
  }
  const home = os.homedir();
  if (home && isPathInside(home, norm)) {
    return '~/' + path.relative(home, norm).replace(/\\/g, '/');
  }
  return path.basename(norm);
}

function findTranscriptPathForConv(convId, brainDir = getBrainDir()) {
  const safeId = validateConvId(convId);
  const root = path.resolve(brainDir);
  const realRoot = resolveRealRoot(root);
  if (!realRoot) return '';
  const convDir = path.resolve(root, safeId);
  if (!isPathInside(root, convDir)) throw new Error('拒绝路径穿越访问');
  const candidates = [
    path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl'),
    path.join(convDir, 'transcript.jsonl')
  ];
  for (const cand of candidates) {
    let lst;
    try {
      lst = fs.lstatSync(cand);
    } catch (err) {
      if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') continue;
      throw err;
    }
    if (lst.isSymbolicLink()) {
      throw new Error('拒绝访问 Brain 目录之外或符号链接形式的 transcript.jsonl');
    }
    if (!lst.isFile()) continue;
    // 无条件解析全部祖先目录的真实路径，彻底拦截父目录符号链接与 Windows NTFS Junction 逃逸
    const realCand = fs.realpathSync(cand);
    if (/^[\\/]{2}/.test(realCand) || !isPathInside(realRoot, realCand)) {
      throw new Error('拒绝访问 Brain 目录之外的符号链接或目录联接');
    }
    return realCand;
  }
  return '';
}

function listRecentConversations(brainDir = getBrainDir(), limit = 12) {
  const root = path.resolve(brainDir);
  const realRoot = resolveRealRoot(root);
  if (!realRoot) return [];
  let entries = [];
  try {
    entries = fs.readdirSync(realRoot, { withFileTypes: true });
  } catch {
    return [];
  }
  const found = [];
  for (const ent of entries) {
    if (!ent.isDirectory() || ent.isSymbolicLink() || !CONV_ID_RE.test(ent.name)) continue;
    const candidates = [
      path.join(realRoot, ent.name, '.system_generated', 'logs', 'transcript.jsonl'),
      path.join(realRoot, ent.name, 'transcript.jsonl')
    ];
    for (const cand of candidates) {
      try {
        const lst = fs.lstatSync(cand);
        if (lst.isSymbolicLink() || !lst.isFile()) continue;
        const realCand = fs.realpathSync(cand);
        if (/^[\\/]{2}/.test(realCand) || !isPathInside(realRoot, realCand)) continue;
        found.push({
          convId: ent.name,
          transcriptPath: realCand,
          size: lst.size,
          mtimeMs: Math.round(lst.mtimeMs)
        });
        break;
      } catch {}
    }
  }
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return found.slice(0, Math.max(1, Math.min(50, limit)));
}

/**
 * 从单行 transcript.jsonl 对象提取标准化的 Prompt / Cache / Output 指标。
 * 精准区分两种口径：
 * 1) Antigravity 原生字段：input_tokens（未命中缓存的新输入） + cache_read_tokens（KV 缓存命中） => 总上下文 = 两者之和
 * 2) Gemini usageMetadata：promptTokenCount 已包含 cachedContentTokenCount => 总上下文 = promptTokenCount
 */
function parseTranscriptUsageStep(obj) {
  if (!obj || typeof obj !== 'object') return null;

  const um = obj.usageMetadata && typeof obj.usageMetadata === 'object' ? obj.usageMetadata : null;
  const u = obj.usage && typeof obj.usage === 'object' ? obj.usage : null;

  let freshInputTokens = 0;
  let cacheReadTokens = 0;
  let totalPromptTokens = 0;
  let outputTokens = 0;
  let thinkingTokens = 0;
  let hasMetrics = false;

  if (um && (um.promptTokenCount !== undefined || um.totalTokenCount !== undefined)) {
    totalPromptTokens = Math.max(0, Math.round(Number(um.promptTokenCount) || 0));
    cacheReadTokens = Math.max(0, Math.min(totalPromptTokens, Math.round(Number(um.cachedContentTokenCount) || 0)));
    freshInputTokens = Math.max(0, totalPromptTokens - cacheReadTokens);
    thinkingTokens = Math.max(0, Math.round(Number(um.thoughtsTokenCount) || 0));
    outputTokens = Math.max(0, Math.round(Number(um.candidatesTokenCount) || 0) + thinkingTokens);
    hasMetrics = totalPromptTokens > 0 || outputTokens > 0;
  } else if (obj.input_tokens !== undefined || obj.cache_read_tokens !== undefined || obj.output_tokens !== undefined) {
    // 区分 OpenAI Responses 顶层口径（input_tokens 已含 input_tokens_details.cached_tokens）与 Antigravity 原生口径
    const hasRespDetails =
      obj.input_tokens_details &&
      typeof obj.input_tokens_details === 'object' &&
      obj.cache_read_tokens === undefined &&
      obj.cache_read_input_tokens === undefined &&
      obj.cache_creation_input_tokens === undefined;
    if (hasRespDetails) {
      totalPromptTokens = Math.max(0, Math.round(Number(obj.input_tokens) || 0));
      cacheReadTokens = Math.max(0, Math.min(totalPromptTokens, Math.round(Number(obj.input_tokens_details.cached_tokens) || 0)));
      freshInputTokens = Math.max(0, totalPromptTokens - cacheReadTokens);
    } else {
      freshInputTokens = Math.max(0, Math.round(Number(obj.input_tokens) || 0));
      cacheReadTokens = Math.max(0, Math.round(Number(obj.cache_read_tokens ?? obj.cache_read_input_tokens) || 0));
      const cacheCreate = Math.max(0, Math.round(Number(obj.cache_creation_input_tokens) || 0));
      totalPromptTokens = freshInputTokens + cacheReadTokens + cacheCreate;
    }
    outputTokens = Math.max(0, Math.round(Number(obj.output_tokens) || 0));
    thinkingTokens = Math.max(0, Math.round(Number(obj.thinking_tokens ?? obj.output_tokens_details?.reasoning_tokens) || 0));
    hasMetrics = totalPromptTokens > 0 || outputTokens > 0;
  } else if (u && (u.prompt_tokens !== undefined || u.input_tokens !== undefined || u.inputTokens !== undefined)) {
    if (u.prompt_tokens !== undefined) {
      totalPromptTokens = Math.max(0, Math.round(Number(u.prompt_tokens) || 0));
      cacheReadTokens = Math.max(0, Math.min(totalPromptTokens, Math.round(Number(u.prompt_tokens_details?.cached_tokens ?? u.cached_tokens) || 0)));
      freshInputTokens = Math.max(0, totalPromptTokens - cacheReadTokens);
    } else if (u.input_tokens !== undefined) {
      const hasAnthCache = u.cache_read_input_tokens !== undefined || u.cache_creation_input_tokens !== undefined;
      if (hasAnthCache) {
        freshInputTokens = Math.max(0, Math.round(Number(u.input_tokens) || 0));
        cacheReadTokens = Math.max(0, Math.round(Number(u.cache_read_input_tokens) || 0));
        const cacheCreate = Math.max(0, Math.round(Number(u.cache_creation_input_tokens) || 0));
        totalPromptTokens = freshInputTokens + cacheReadTokens + cacheCreate;
      } else {
        // OpenAI Responses API 口径：input_tokens 已包含 input_tokens_details.cached_tokens
        totalPromptTokens = Math.max(0, Math.round(Number(u.input_tokens) || 0));
        cacheReadTokens = Math.max(0, Math.min(totalPromptTokens, Math.round(Number(u.input_tokens_details?.cached_tokens ?? u.cached_tokens) || 0)));
        freshInputTokens = Math.max(0, totalPromptTokens - cacheReadTokens);
      }
    } else {
      totalPromptTokens = Math.max(0, Math.round(Number(u.inputTokens) || 0));
      cacheReadTokens = Math.max(0, Math.min(totalPromptTokens, Math.round(Number(u.cacheReadTokens) || 0)));
      freshInputTokens = Math.max(0, totalPromptTokens - cacheReadTokens);
    }
    outputTokens = Math.max(0, Math.round(Number(u.completion_tokens ?? u.output_tokens ?? u.outputTokens) || 0));
    thinkingTokens = Math.max(0, Math.round(Number(u.completion_tokens_details?.reasoning_tokens ?? u.output_tokens_details?.reasoning_tokens ?? u.thinkingTokens) || 0));
    hasMetrics = totalPromptTokens > 0 || outputTokens > 0;
  }

  if (!hasMetrics) return null;

  const hitRate = totalPromptTokens > 0 ? round1((cacheReadTokens / totalPromptTokens) * 100) : 0;
  return {
    stepIndex: Number.isFinite(Number(obj.step_index)) ? Number(obj.step_index) : null,
    createdAt: typeof obj.created_at === 'string' ? obj.created_at : '',
    model: typeof obj.model === 'string' ? obj.model : '',
    totalPromptTokens,
    freshInputTokens,
    cacheReadTokens,
    outputTokens,
    thinkingTokens,
    hitRate
  };
}

/**
 * 按 byte-offset 增量读取并解析 transcript.jsonl，仅处理新增字节以保持极低 CPU 与零冗余 I/O。
 */
function readTranscriptMetrics(convId, options = {}) {
  const brainDir = options.brainDir ? path.resolve(options.brainDir) : getBrainDir();
  let targetConvId = '';
  let filePath = '';

  if (convId === 'home') {
    targetConvId = 'home';
  } else if (convId && convId !== 'auto') {
    targetConvId = validateConvId(convId);
    filePath = findTranscriptPathForConv(targetConvId, brainDir);
  } else {
    const recent = listRecentConversations(brainDir, 1);
    if (recent.length > 0) {
      targetConvId = recent[0].convId;
      filePath = recent[0].transcriptPath;
    }
  }

  if (!filePath || !fs.existsSync(filePath)) {
    return {
      found: false,
      convId: targetConvId || '',
      model: '',
      fileSize: 0,
      bytesReadIncremental: 0,
      steps: []
    };
  }

  const st = fs.statSync(filePath);
  let state = transcriptCache.get(filePath);
  let startOffset = 0;

  if (state && st.size === state.size && st.mtimeMs === state.mtimeMs) {
    return {
      found: true,
      convId: targetConvId,
      model: state.model,
      fileSize: st.size,
      bytesReadIncremental: 0,
      steps: state.steps.slice()
    };
  }

  if (state && st.size > state.offset && st.size >= state.size) {
    startOffset = state.offset;
  } else {
    // 首次读取或文件发生截断/替换：若文件超大仅取尾部 8MB 防止内存暴涨
    const initialSkip = st.size > MAX_TRANSCRIPT_TAIL_BYTES ? st.size - MAX_TRANSCRIPT_TAIL_BYTES : 0;
    state = {
      offset: initialSkip,
      size: 0,
      mtimeMs: 0,
      remainder: '',
      steps: [],
      model: ''
    };
    startOffset = initialSkip;
  }

  let truncatedIncremental = false;
  if (st.size - startOffset > MAX_TRANSCRIPT_TAIL_BYTES) {
    startOffset = st.size - MAX_TRANSCRIPT_TAIL_BYTES;
    state.remainder = '';
    truncatedIncremental = true;
  }

  const bytesToRead = Math.max(0, Math.min(MAX_TRANSCRIPT_TAIL_BYTES, st.size - startOffset));
  let actualBytesRead = 0;
  let chunkText = '';
  if (bytesToRead > 0) {
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.allocUnsafe(bytesToRead);
      let totalRead = 0;
      while (totalRead < bytesToRead) {
        const n = fs.readSync(fd, buf, totalRead, bytesToRead - totalRead, startOffset + totalRead);
        if (n <= 0) break;
        totalRead += n;
      }
      actualBytesRead = totalRead;
      chunkText = buf.subarray(0, totalRead).toString('utf8');
      state.offset = startOffset + totalRead;
    } finally {
      fs.closeSync(fd);
    }
  }

  // 若从文件中间截断开始，跳过首条不完整行
  if ((startOffset > 0 && state.steps.length === 0 && !state.remainder) || truncatedIncremental) {
    const nl = chunkText.indexOf('\n');
    if (nl >= 0) chunkText = chunkText.slice(nl + 1);
  }

  const combined = state.remainder + chunkText;
  const lines = combined.split(/\r?\n/);
  // 若末尾无换行符，保留残片待下次写入补全；若已以换行结尾，末尾为空串
  const hasTrailingNewline = /\r?\n$/.test(combined);
  state.remainder = hasTrailingNewline ? '' : (lines.pop() || '');

  const processLine = rawLine => {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed[0] !== '{') return;
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed.model === 'string' && parsed.model) {
        state.model = parsed.model;
      }
      const step = parseTranscriptUsageStep(parsed);
      if (step) {
        state.steps.push(step);
        if (state.steps.length > 500) {
          state.steps = state.steps.slice(-500);
        }
      }
    } catch {
      // 忽略尚未写完或非 JSON 行
    }
  };

  for (const line of lines) processLine(line);
  // 若无尾换行但残片本身已是完整 JSON（如静态测试样本），同步尝试解析并清空 remainder
  if (state.remainder && state.remainder.trim().endsWith('}')) {
    try {
      JSON.parse(state.remainder);
      processLine(state.remainder);
      state.remainder = '';
    } catch {}
  }

  state.size = st.size;
  state.mtimeMs = st.mtimeMs;
  transcriptCache.set(filePath, state);

  return {
    found: true,
    convId: targetConvId,
    model: state.model,
    fileSize: st.size,
    bytesReadIncremental: actualBytesRead,
    steps: state.steps.slice()
  };
}

/**
 * 分析 KV Prompt Cache 命中健康度与断崖归零异常。
 */
function analyzeCacheHealth(steps = []) {
  if (!Array.isArray(steps) || steps.length === 0) {
    return {
      status: 'unavailable',
      severity: 'info',
      calibrated: false,
      turnsWithUsage: 0,
      latestHitRate: null,
      warmAvgHitRate: null,
      totalCachedTokens: 0,
      totalFreshInputTokens: 0,
      cliffDrop: null,
      history: []
    };
  }

  const totalCachedTokens = steps.reduce((acc, s) => acc + (s.cacheReadTokens || 0), 0);
  const totalFreshInputTokens = steps.reduce((acc, s) => acc + (s.freshInputTokens || 0), 0);
  const latest = steps[steps.length - 1];
  const warmSteps = steps.slice(1); // 第 1 轮属冷启动，不计入热缓存均值
  const warmAvgHitRate = warmSteps.length > 0
    ? round1(warmSteps.reduce((acc, s) => acc + s.hitRate, 0) / warmSteps.length)
    : null;

  let status = 'healthy';
  let severity = 'info';
  let cliffDrop = null;

  if (steps.length === 1) {
    status = 'cold_start';
    severity = 'info';
  } else {
    // 比较最新一轮与此前最近 1~2 轮热缓存命中率，识别断崖归零（如 >70% -> <=15%）
    const prevCandidates = steps.slice(Math.max(0, steps.length - 3), steps.length - 1);
    const prevPeak = prevCandidates.reduce((best, s) => (!best || s.hitRate > best.hitRate ? s : best), null);
    const dropDelta = prevPeak ? round1(prevPeak.hitRate - latest.hitRate) : 0;

    if (
      prevPeak &&
      prevPeak.hitRate >= 70 &&
      latest.hitRate <= 15 &&
      latest.totalPromptTokens >= 4000
    ) {
      status = 'cliff_drop';
      severity = 'critical';
      const expectedCached = Math.round(latest.totalPromptTokens * (prevPeak.hitRate / 100));
      cliffDrop = {
        previousHitRate: prevPeak.hitRate,
        currentHitRate: latest.hitRate,
        dropDelta,
        stepIndex: latest.stepIndex,
        estimatedExtraFreshTokens: Math.max(0, expectedCached - latest.cacheReadTokens)
      };
    } else if (
      warmSteps.length >= 2 &&
      warmAvgHitRate !== null &&
      warmAvgHitRate < 40 &&
      latest.totalPromptTokens >= 8000
    ) {
      status = 'low_cache';
      severity = 'warning';
    } else if (latest.hitRate < 50 && latest.totalPromptTokens >= 10000) {
      status = 'degraded';
      severity = 'warning';
    }
  }

  return {
    status,
    severity,
    calibrated: true,
    turnsWithUsage: steps.length,
    latestHitRate: latest.hitRate,
    warmAvgHitRate,
    totalCachedTokens,
    totalFreshInputTokens,
    cliffDrop,
    history: steps.slice(-20).map((s, idx) => ({
      order: idx + 1,
      stepIndex: s.stepIndex,
      createdAt: s.createdAt,
      totalPromptTokens: s.totalPromptTokens,
      freshInputTokens: s.freshInputTokens,
      cacheReadTokens: s.cacheReadTokens,
      outputTokens: s.outputTokens,
      hitRate: s.hitRate
    }))
  };
}

function safeReadTextFile(filePath, maxBytes = MAX_RULE_READ_BYTES, allowedRealRoot = '') {
  if (!filePath || isForbiddenSecretPath(filePath)) return null;
  try {
    const lst = fs.lstatSync(filePath);
    if (!lst.isFile() || lst.isSymbolicLink()) return null;
    const realFile = fs.realpathSync(filePath);
    if (/^[\\/]{2}/.test(realFile) || isForbiddenSecretPath(realFile)) return null;
    if (allowedRealRoot && !isPathInside(allowedRealRoot, realFile)) return null;
    const size = lst.size;
    if (size <= maxBytes) {
      return { content: fs.readFileSync(realFile, 'utf8'), bytes: size, truncated: false, realPath: realFile };
    }
    const fd = fs.openSync(realFile, 'r');
    try {
      const buf = Buffer.allocUnsafe(maxBytes);
      const n = fs.readSync(fd, buf, 0, maxBytes, 0);
      return { content: buf.subarray(0, n).toString('utf8'), bytes: size, truncated: true, realPath: realFile };
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

function resolveContainedRealDir(dirPath, allowedRealRoot) {
  if (!dirPath || !allowedRealRoot) return '';
  try {
    const lst = fs.lstatSync(dirPath);
    if (lst.isSymbolicLink() || !lst.isDirectory()) return '';
    const realDir = fs.realpathSync(dirPath);
    if (/^[\\/]{2}/.test(realDir) || !isSameOrInside(allowedRealRoot, realDir)) return '';
    return realDir;
  } catch {
    return '';
  }
}

function collectRuleFilesInDir(dirPath, scope, allowedRealRoot, baseForRel, out, depth = 0) {
  if (depth > 3 || !dirPath || !allowedRealRoot) return;
  const realDir = resolveContainedRealDir(dirPath, allowedRealRoot);
  if (!realDir) return;
  let entries;
  try {
    entries = fs.readdirSync(realDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.') && ent.name !== '.antigravity') continue;
    const full = path.join(realDir, ent.name);
    if (ent.isSymbolicLink()) continue;
    if (ent.isDirectory()) {
      if (['node_modules', '.git', 'dist', 'build', '.venv'].includes(ent.name)) continue;
      collectRuleFilesInDir(full, scope, allowedRealRoot, baseForRel, out, depth + 1);
    } else if (ent.isFile() && /\.(?:md|txt|mdc)$/i.test(ent.name)) {
      if (isForbiddenSecretPath(full)) continue;
      const read = safeReadTextFile(full, MAX_RULE_READ_BYTES, allowedRealRoot);
      if (!read) continue;
      const tokens = read.truncated
        ? Math.round(estimateTokens(read.content) * (read.bytes / MAX_RULE_READ_BYTES))
        : estimateTokens(read.content);
      out.push({
        scope,
        name: ent.name,
        relPath: anonymizeDisplayPath(read.realPath, baseForRel),
        bytes: read.bytes,
        estimatedTokens: tokens,
        oversized: read.bytes > SINGLE_RULE_BYTE_LIMIT
      });
    }
  }
}

function extractSkillFrontmatter(content) {
  const m = String(content || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return m ? m[1] : String(content || '').slice(0, 320);
}

function collectSkillsInDir(skillsDir, scope, allowedRealRoot, workspaceDir, out) {
  if (!skillsDir || !allowedRealRoot) return;
  const realDir = resolveContainedRealDir(skillsDir, allowedRealRoot);
  if (!realDir) return;
  let entries;
  try {
    entries = fs.readdirSync(realDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (!ent.isDirectory() || ent.isSymbolicLink()) continue;
    const skillSubDir = resolveContainedRealDir(path.join(realDir, ent.name), allowedRealRoot);
    if (!skillSubDir) continue;
    const skillMd = path.join(skillSubDir, 'SKILL.md');
    const read = safeReadTextFile(skillMd, MAX_RULE_READ_BYTES, allowedRealRoot);
    if (!read) continue;
    const fm = extractSkillFrontmatter(read.content);
    out.push({
      scope,
      name: ent.name,
      relPath: anonymizeDisplayPath(read.realPath, workspaceDir),
      bytes: read.bytes,
      alwaysOnTokens: Math.min(estimateTokens(fm), 200),
      fullTokens: estimateTokens(read.content)
    });
  }
}

function parseMcpConfigMetadata(filePath, scope, allowedRealRoot, workspaceDir, serverMap) {
  if (!filePath || !allowedRealRoot || isForbiddenSecretPath(filePath)) return;
  const read = safeReadTextFile(filePath, 512 * 1024, allowedRealRoot);
  if (!read) return;
  try {
    const parsed = JSON.parse(read.content.replace(/^\uFEFF/, ''));
    const servers = parsed?.mcpServers || parsed?.servers;
    if (!servers || typeof servers !== 'object' || Array.isArray(servers)) return;
    for (const [name, cfg] of Object.entries(servers)) {
      if (!name || typeof cfg !== 'object' || !cfg) continue;
      // 严禁读取或透出 env / headers / args / apiKey 等敏感配置字段，仅提取名称与启用状态
      const enabled = cfg.disabled !== true && cfg.enabled !== false;
      const key = `${scope}:${name}`;
      serverMap.set(key, {
        scope,
        name: String(name).slice(0, 80),
        enabled,
        sourceType: 'config',
        relPath: anonymizeDisplayPath(read.realPath, workspaceDir),
        estimatedSchemaTokens: enabled ? MCP_EST_SCHEMA_TOKENS_PER_SERVER : 0
      });
    }
  } catch {
    // 忽略损坏的 MCP 配置 JSON
  }
}

function analyzeBloat(options = {}) {
  const workspaceDir = options.workspace ? sanitizeWorkspacePath(options.workspace) : '';
  const geminiDir = getGeminiDir();
  const agyDir = getAntigravityDir();
  const realGeminiRoot = resolveRealRoot(geminiDir);
  const realAgyRoot = resolveRealRoot(agyDir);

  const rules = [];
  const seenRulePaths = new Set();
  const addSingleRuleFile = (filePath, scope, allowedRealRoot) => {
    if (!filePath || !allowedRealRoot || isForbiddenSecretPath(filePath)) return;
    const read = safeReadTextFile(filePath, MAX_RULE_READ_BYTES, allowedRealRoot);
    if (!read) return;
    const norm = read.realPath.toLowerCase();
    if (seenRulePaths.has(norm)) return;
    seenRulePaths.add(norm);
    const tokens = read.truncated
      ? Math.round(estimateTokens(read.content) * (read.bytes / MAX_RULE_READ_BYTES))
      : estimateTokens(read.content);
    rules.push({
      scope,
      name: path.basename(read.realPath),
      relPath: anonymizeDisplayPath(read.realPath, workspaceDir),
      bytes: read.bytes,
      estimatedTokens: tokens,
      oversized: read.bytes > SINGLE_RULE_BYTE_LIMIT
    });
  };

  // 全局 Rules（严格限制在各自 realpath 根目录内）
  if (realGeminiRoot) {
    addSingleRuleFile(path.join(realGeminiRoot, 'GEMINI.md'), 'global', realGeminiRoot);
  }
  if (realAgyRoot) {
    addSingleRuleFile(path.join(realAgyRoot, 'GEMINI.md'), 'global', realAgyRoot);
    collectRuleFilesInDir(path.join(realAgyRoot, 'rules'), 'global', realAgyRoot, workspaceDir, rules);
    collectRuleFilesInDir(path.join(realAgyRoot, 'global_rules'), 'global', realAgyRoot, workspaceDir, rules);
  }

  // 工作区 Rules（严格限制在 workspaceDir realpath 内，拦截任何父目录 Junction/Symlink 逃逸）
  if (workspaceDir) {
    addSingleRuleFile(path.join(workspaceDir, 'GEMINI.md'), 'workspace', workspaceDir);
    addSingleRuleFile(path.join(workspaceDir, 'AGENTS.md'), 'workspace', workspaceDir);
    addSingleRuleFile(path.join(workspaceDir, 'CLAUDE.md'), 'workspace', workspaceDir);
    collectRuleFilesInDir(path.join(workspaceDir, '.antigravity', 'rules'), 'workspace', workspaceDir, workspaceDir, rules);
    collectRuleFilesInDir(path.join(workspaceDir, '.agents', 'rules'), 'workspace', workspaceDir, workspaceDir, rules);
    collectRuleFilesInDir(path.join(workspaceDir, '.agent', 'rules'), 'workspace', workspaceDir, workspaceDir, rules);
    collectRuleFilesInDir(path.join(workspaceDir, '.gemini', 'rules'), 'workspace', workspaceDir, workspaceDir, rules);
  }
  const skills = [];
  if (realGeminiRoot) {
    const config = resolveContainedRealDir(path.join(realGeminiRoot, 'config'), realGeminiRoot);
    if (config) {
      collectSkillsInDir(path.join(config, 'skills'), 'global', config, workspaceDir, skills);
      const plugins = resolveContainedRealDir(path.join(config, 'plugins'), config);
      if (plugins) {
        let entries = [];
        try { entries = fs.readdirSync(plugins, { withFileTypes: true }); } catch {}
        for (const entry of entries) {
          if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
          const dir = resolveContainedRealDir(path.join(plugins, entry.name), plugins);
          if (!dir) continue;
          collectSkillsInDir(path.join(dir, 'skills'), 'global', dir, workspaceDir, skills);
          collectRuleFilesInDir(path.join(dir, 'rules'), 'global', dir, workspaceDir, rules);
        }
      }
    }
  }
  rules.sort((a, b) => b.estimatedTokens - a.estimatedTokens);

  if (realAgyRoot) {
    collectSkillsInDir(path.join(realAgyRoot, 'builtin', 'skills'), 'global', realAgyRoot, workspaceDir, skills);
    collectSkillsInDir(path.join(realAgyRoot, 'skills'), 'global', realAgyRoot, workspaceDir, skills);
  }
  if (workspaceDir) {
    collectSkillsInDir(path.join(workspaceDir, '.agents', 'skills'), 'workspace', workspaceDir, workspaceDir, skills);
    collectSkillsInDir(path.join(workspaceDir, '.agent', 'skills'), 'workspace', workspaceDir, workspaceDir, skills);
    collectSkillsInDir(path.join(workspaceDir, '.antigravity', 'skills'), 'workspace', workspaceDir, workspaceDir, skills);
  }
  skills.sort((a, b) => b.fullTokens - a.fullTokens);

  // MCP Servers（仅元数据，绝不读取密钥）
  const mcpMap = new Map();
  if (realAgyRoot) {
    parseMcpConfigMetadata(path.join(realAgyRoot, 'mcp_config.json'), 'global', realAgyRoot, workspaceDir, mcpMap);
    const globalMcpDir = resolveContainedRealDir(path.join(realAgyRoot, 'mcp'), realAgyRoot);
    if (globalMcpDir) {
      try {
        for (const ent of fs.readdirSync(globalMcpDir, { withFileTypes: true })) {
          if (!ent.isDirectory() || ent.isSymbolicLink()) continue;
          const entryDir = resolveContainedRealDir(path.join(globalMcpDir, ent.name), realAgyRoot);
          if (!entryDir) continue;
          const key = `global:${ent.name}`;
          if (!mcpMap.has(key)) {
            mcpMap.set(key, {
              scope: 'global',
              name: ent.name.slice(0, 80),
              enabled: true,
              sourceType: 'dir',
              relPath: anonymizeDisplayPath(entryDir, workspaceDir),
              estimatedSchemaTokens: MCP_EST_SCHEMA_TOKENS_PER_SERVER
            });
          }
        }
      } catch {}
    }
  }
  if (workspaceDir) {
    parseMcpConfigMetadata(path.join(workspaceDir, '.antigravity', 'mcp.json'), 'workspace', workspaceDir, workspaceDir, mcpMap);
    parseMcpConfigMetadata(path.join(workspaceDir, '.mcp.json'), 'workspace', workspaceDir, workspaceDir, mcpMap);
    parseMcpConfigMetadata(path.join(workspaceDir, '.agents', 'mcp.json'), 'workspace', workspaceDir, workspaceDir, mcpMap);
  }
  const mcpServers = [...mcpMap.values()].sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name));

  const rulesTotalBytes = rules.reduce((s, r) => s + r.bytes, 0);
  const rulesTotalTokens = rules.reduce((s, r) => s + r.estimatedTokens, 0);
  const oversizedRules = rules.filter(r => r.oversized);
  const skillsAlwaysOnTokens = skills.reduce((s, x) => s + x.alwaysOnTokens, 0);
  const skillsFullTokens = skills.reduce((s, x) => s + x.fullTokens, 0);
  const enabledMcpServers = mcpServers.filter(m => m.enabled);
  const mcpEstimatedTokens = enabledMcpServers.reduce((s, m) => s + m.estimatedSchemaTokens, 0);

  const alwaysOnEstimatedTokens = rulesTotalTokens + skillsAlwaysOnTokens + mcpEstimatedTokens;
  const rulesPoolPct = round1((rulesTotalTokens / RULES_POOL_TOKEN_LIMIT) * 100);

  return {
    rulesPoolLimitTokens: RULES_POOL_TOKEN_LIMIT,
    singleRuleLimitBytes: SINGLE_RULE_BYTE_LIMIT,
    rules: {
      count: rules.length,
      totalBytes: rulesTotalBytes,
      estimatedTokens: rulesTotalTokens,
      poolPct: rulesPoolPct,
      oversizedCount: oversizedRules.length,
      items: rules.slice(0, 30)
    },
    skills: {
      count: skills.length,
      alwaysOnTokens: skillsAlwaysOnTokens,
      fullTokens: skillsFullTokens,
      items: skills.slice(0, 30)
    },
    mcp: {
      totalCount: mcpServers.length,
      enabledCount: enabledMcpServers.length,
      estimatedSchemaTokens: mcpEstimatedTokens,
      items: mcpServers.slice(0, 30)
    },
    alwaysOnEstimatedTokens
  };
}

const BASE_IGNORE_RECOMMENDATIONS = Object.freeze([
  { pattern: 'node_modules/', reasonZh: '前端依赖目录（通常数万小文件）', reasonEn: 'JS dependencies (tens of thousands of files)', probe: ['node_modules', 'package.json'] },
  { pattern: '.git/', reasonZh: 'Git 内部对象库，防止搜索索引膨胀', reasonEn: 'Git internal object store', probe: ['.git'] },
  { pattern: 'dist/', reasonZh: '打包产物目录，避免重复扫描生成代码', reasonEn: 'Build output directory', probe: ['dist', 'package.json'] },
  { pattern: 'build/', reasonZh: '编译输出目录', reasonEn: 'Compiled build artifacts', probe: ['build'] },
  { pattern: '.venv/', reasonZh: 'Python 虚拟环境依赖', reasonEn: 'Python virtual environment', probe: ['.venv', 'venv', 'pyproject.toml', 'requirements.txt'] },
  { pattern: '__pycache__/', reasonZh: 'Python 字节码缓存', reasonEn: 'Python bytecode cache', probe: ['__pycache__', 'pyproject.toml', 'requirements.txt'] },
  { pattern: 'target/', reasonZh: 'Rust / Maven 编译缓存目录', reasonEn: 'Rust / Maven build target', probe: ['Cargo.toml', 'pom.xml', 'target'] },
  { pattern: 'coverage/', reasonZh: '测试覆盖率报告文件', reasonEn: 'Test coverage reports', probe: ['coverage'] },
  { pattern: '*.log', reasonZh: '运行日志，易导致上下文噪音暴涨', reasonEn: 'Runtime log files', probe: [] },
  { pattern: '*.min.js', reasonZh: '单行压缩脚本，Token 密度极高', reasonEn: 'Minified bundles with extreme token density', probe: [] },
  { pattern: '*.map', reasonZh: 'SourceMap 映射文件，体积庞大', reasonEn: 'Large SourceMap files', probe: [] }
]);

function normalizeIgnorePattern(line) {
  return String(line || '').trim().replace(/^\/+/, '');
}

function inspectIgnore(rawWorkspace = '') {
  const workspaceDir = rawWorkspace ? sanitizeWorkspacePath(rawWorkspace) : '';
  const ignoreFile = workspaceDir ? path.join(workspaceDir, '.antigravityignore') : '';
  let exists = false;
  const existingPatterns = new Set();
  const uniqueExistingRules = new Set();

  if (ignoreFile) {
    const read = safeReadTextFile(ignoreFile, 128 * 1024, workspaceDir);
    if (read) {
      exists = true;
      for (const rawLine of read.content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const norm = normalizeIgnorePattern(line);
        const bare = norm.replace(/\/$/, '');
        if (!norm) continue;
        uniqueExistingRules.add(bare || norm);
        existingPatterns.add(norm);
        existingPatterns.add(bare);
      }
    }
  }

  const missingRecommended = [];
  for (const item of BASE_IGNORE_RECOMMENDATIONS) {
    const clean = normalizeIgnorePattern(item.pattern);
    const bare = clean.replace(/\/$/, '');
    if (existingPatterns.has(clean) || existingPatterns.has(bare)) continue;

    let detectedInWorkspace = false;
    if (workspaceDir && item.probe.length > 0) {
      for (const p of item.probe) {
        if (fs.existsSync(path.join(workspaceDir, p))) {
          detectedInWorkspace = true;
          break;
        }
      }
    }
    // 若未传工作区，返回最核心通用推荐；若传入工作区，优先推荐已探测项 + 通用高噪规则
    const essentialDefault = ['node_modules/', '.git/', 'dist/', '.venv/', '*.log', '*.min.js', '*.map'].includes(item.pattern);
    if (!workspaceDir && !essentialDefault) continue;
    if (workspaceDir && item.probe.length > 0 && !detectedInWorkspace && !essentialDefault) continue;

    missingRecommended.push({
      pattern: item.pattern,
      reasonZh: item.reasonZh,
      reasonEn: item.reasonEn,
      detectedInWorkspace
    });
  }

  const templatePreview = generateIgnoreTemplate(workspaceDir, missingRecommended.map(m => m.pattern));
  return {
    workspaceDetected: Boolean(workspaceDir),
    workspaceName: workspaceDir ? path.basename(workspaceDir) : '',
    exists,
    existingCount: exists ? uniqueExistingRules.size : 0,
    missingRecommended,
    templatePreview
  };
}

function generateIgnoreTemplate(rawWorkspace = '', selectedPatterns = null) {
  const patterns = Array.isArray(selectedPatterns) && selectedPatterns.length > 0
    ? [...new Set(selectedPatterns.map(p => String(p || '').trim()).filter(p => p && !/[\r\n\0]/.test(p) && p.length <= 120))]
    : ['node_modules/', '.git/', 'dist/', 'build/', '.venv/', '__pycache__/', '*.log', '*.min.js', '*.map'];

  if (patterns.length === 0) return '';
  return [
    '# Antigravity Suite — .antigravityignore',
    ...patterns
  ].join('\n') + '\n';
}

function applyIgnoreRecommendations(rawWorkspace, selectedPatterns = null) {
  const workspaceDir = sanitizeWorkspacePath(rawWorkspace);
  if (!workspaceDir) {
    throw new Error('请提供有效的本地工作区目录以写入 .antigravityignore');
  }
  const targetFile = path.resolve(workspaceDir, '.antigravityignore');
  if (!isPathInside(workspaceDir, targetFile)) {
    throw new Error('拒绝路径穿越写入');
  }
  // 直接 lstatSync 拦截断裂符号链接（existsSync 为 false）与同名目录
  let existingFileExists = false;
  try {
    const lst = fs.lstatSync(targetFile);
    if (lst.isSymbolicLink()) {
      throw new Error('拒绝覆写符号链接形式的 .antigravityignore');
    }
    if (!lst.isFile()) {
      throw new Error('目标 .antigravityignore 不是普通文件');
    }
    const realTarget = fs.realpathSync(targetFile);
    if (!isPathInside(workspaceDir, realTarget)) {
      throw new Error('拒绝路径穿越写入');
    }
    existingFileExists = true;
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }

  const currentInfo = inspectIgnore(workspaceDir);
  const requested = Array.isArray(selectedPatterns) && selectedPatterns.length > 0
    ? selectedPatterns.map(p => String(p || '').trim()).filter(p => p && !/[\r\n\0]/.test(p) && p.length <= 120)
    : currentInfo.missingRecommended.map(m => m.pattern);

  let existingRaw = '';
  const existingSet = new Set();
  if (existingFileExists) {
    existingRaw = fs.readFileSync(targetFile, 'utf8').replace(/^\uFEFF/, '');
    for (const line of existingRaw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      existingSet.add(normalizeIgnorePattern(t));
      existingSet.add(normalizeIgnorePattern(t).replace(/\/$/, ''));
    }
  }

  const toAppend = [];
  for (const pat of requested) {
    const norm = normalizeIgnorePattern(pat);
    if (!norm || existingSet.has(norm) || existingSet.has(norm.replace(/\/$/, ''))) continue;
    existingSet.add(norm);
    toAppend.push(pat);
  }

  if (toAppend.length === 0) {
    return {
      ok: true,
      written: false,
      addedCount: 0,
      addedPatterns: [],
      ignore: inspectIgnore(workspaceDir)
    };
  }

  const prefix = existingRaw
    ? (existingRaw.endsWith('\n') ? existingRaw + '\n' : existingRaw + '\n\n')
    : '';
  const block = [
    '# Added by Antigravity Enhancement Suite (Context Health)',
    ...toAppend
  ].join('\n') + '\n';
  const nextContent = prefix + block;

  const nonce = crypto.randomBytes(4).toString('hex');
  const temp = `${targetFile}.tmp-${process.pid}-${Date.now()}-${nonce}`;
  try {
    fs.writeFileSync(temp, nextContent, 'utf8');
    fs.renameSync(temp, targetFile);
  } catch (err) {
    try { if (fs.existsSync(temp)) fs.unlinkSync(temp); } catch {}
    throw err;
  }

  return {
    ok: true,
    written: true,
    addedCount: toAppend.length,
    addedPatterns: toAppend,
    ignore: inspectIgnore(workspaceDir)
  };
}

function buildRecommendations({ context, cache, bloat, ignore }) {
  const recs = [];

  if (cache.status === 'cliff_drop' && cache.cliffDrop) {
    recs.push({
      id: 'cache-cliff-drop',
      severity: 'critical',
      category: 'cache',
      action: 'compact',
      titleZh: `KV Prompt Cache 断崖跌落（${cache.cliffDrop.previousHitRate}% → ${cache.cliffDrop.currentHitRate}%）`,
      titleEn: `KV Prompt Cache cliff drop (${cache.cliffDrop.previousHitRate}% → ${cache.cliffDrop.currentHitRate}%)`,
      detailZh: `本轮额外多消耗约 ${cache.cliffDrop.estimatedExtraFreshTokens.toLocaleString('en-US')} 新输入 tokens。建议检查是否刚修改过 Rules/MCP，或使用 /compact 压缩后新开接力会话以止损额度。`,
      detailEn: `Burned ~${cache.cliffDrop.estimatedExtraFreshTokens.toLocaleString('en-US')} extra fresh input tokens. Avoid mid-session Rules/MCP edits or run /compact & start a fresh handoff session.`
    });
  } else if (cache.status === 'low_cache') {
    recs.push({
      id: 'cache-low-hit',
      severity: 'warning',
      category: 'cache',
      titleZh: `持续低缓存命中率（热轮均值 ${cache.warmAvgHitRate}%）`,
      titleEn: `Sustained low cache hit rate (warm avg ${cache.warmAvgHitRate}%)`,
      detailZh: '长对话中前缀频繁失效会导致配额加速消耗，建议避免在 Rules 中注入动态时间戳或频繁切模型。',
      detailEn: 'Frequent prefix invalidation burns quota faster. Avoid dynamic timestamps in Rules or frequent mid-thread model switches.'
    });
  }

  if (context.occupancyPct >= 80) {
    recs.push({
      id: 'context-critical',
      severity: 'critical',
      category: 'context',
      action: 'compact',
      titleZh: `上下文占用已达 ${context.occupancyPct}%（>80% 红线）`,
      titleEn: `Context occupancy at ${context.occupancyPct}% (>80% threshold)`,
      detailZh: '窗口接近上限容易引发推理退化与截断，建议立即执行 /compact 压缩上下文或生成接力包开启新会话。',
      detailEn: 'High occupancy degrades reasoning quality. Run /compact now or create a handoff summary in a new chat.'
    });
  } else if (context.occupancyPct >= 60) {
    recs.push({
      id: 'context-warning',
      severity: 'warning',
      category: 'context',
      action: 'compact',
      titleZh: `上下文占用偏高（${context.occupancyPct}%）`,
      titleEn: `Context occupancy elevated (${context.occupancyPct}%)`,
      detailZh: '建议在完成当前里程碑后运行 /compact 保持高缓存命中与推理锐度。',
      detailEn: 'Consider running /compact after your current milestone to keep reasoning sharp.'
    });
  }

  if (bloat.rules.estimatedTokens > RULES_POOL_TOKEN_LIMIT) {
    recs.push({
      id: 'rules-pool-over',
      severity: 'critical',
      category: 'rules',
      titleZh: `常驻 Rules 体积超出 20K tokens 官方建议池（约 ${bloat.rules.estimatedTokens.toLocaleString('en-US')} tok）`,
      titleEn: `Rules exceed 20K-token budget (~${bloat.rules.estimatedTokens.toLocaleString('en-US')} tok)`,
      detailZh: '过多常驻规则每轮都会重复注入，建议将低频场景说明拆分为按需加载的 Skill（SKILL.md）。',
      detailEn: 'Always-on rules repeat every turn. Move task-specific instructions into on-demand SKILL.md files.'
    });
  }

  if (bloat.rules.oversizedCount > 0) {
    const biggest = bloat.rules.items.find(r => r.oversized);
    recs.push({
      id: 'rules-single-oversized',
      severity: 'warning',
      category: 'rules',
      titleZh: `发现 ${bloat.rules.oversizedCount} 个超 24KB 的规则文件`,
      titleEn: `${bloat.rules.oversizedCount} rule file(s) exceed 24KB`,
      detailZh: `例如 ${biggest?.relPath || ''}（${Math.round((biggest?.bytes || 0) / 1024)} KB），建议精简或拆分为按路径激活的规则。`,
      detailEn: `e.g. ${biggest?.relPath || ''} (${Math.round((biggest?.bytes || 0) / 1024)} KB). Split or trim to avoid truncation.`
    });
  }

  if (bloat.mcp.enabledCount > MCP_WARN_COUNT) {
    recs.push({
      id: 'mcp-too-many',
      severity: 'warning',
      category: 'mcp',
      titleZh: `已启用 ${bloat.mcp.enabledCount} 个 MCP 服务（估算工具 Schema 占用 ~${bloat.mcp.estimatedSchemaTokens.toLocaleString('en-US')} tok）`,
      titleEn: `${bloat.mcp.enabledCount} enabled MCP servers (~${bloat.mcp.estimatedSchemaTokens.toLocaleString('en-US')} schema tok)`,
      detailZh: '每个常驻 MCP 的工具定义都会占用每轮 System Prompt 空间，建议禁用当前项目不常用的 MCP 插件。',
      detailEn: 'Each enabled MCP injects tool schemas every turn. Disable unused MCP servers to slim context.'
    });
  }

  if (bloat.skills.count > SKILLS_WARN_COUNT) {
    recs.push({
      id: 'skills-many',
      severity: 'info',
      category: 'skills',
      titleZh: `检测到 ${bloat.skills.count} 个自定义 Skills（摘要头估算 ~${bloat.skills.alwaysOnTokens} tok）`,
      titleEn: `${bloat.skills.count} custom Skills detected (~${bloat.skills.alwaysOnTokens} header tok)`,
      detailZh: '保持每个 SKILL.md 的 description 简洁精准，避免过多相似技能干扰触发路由。',
      detailEn: 'Keep SKILL.md descriptions concise to avoid routing noise.'
    });
  }

  if (ignore.missingRecommended.length > 0) {
    const topPats = ignore.missingRecommended.slice(0, 4).map(m => m.pattern).join(', ');
    recs.push({
      id: 'ignore-missing',
      severity: ignore.exists ? 'info' : 'warning',
      category: 'ignore',
      action: 'writeIgnore',
      titleZh: ignore.exists
        ? `.antigravityignore 还可补充 ${ignore.missingRecommended.length} 项高噪排除规则`
        : '当前工作区尚未配置 .antigravityignore',
      titleEn: ignore.exists
        ? `.antigravityignore can add ${ignore.missingRecommended.length} recommended pattern(s)`
        : 'No .antigravityignore found in workspace',
      detailZh: `建议忽略 ${topPats} 等目录/产物，防止 Agent 检索大体积依赖导致上下文膨胀与卡顿。`,
      detailEn: `Ignore ${topPats} to prevent Agent search loops and context bloat.`
    });
  }

  return recs;
}

function diagnose(options = {}) {
  const brainDir = options.brainDir ? path.resolve(options.brainDir) : getBrainDir();
  const isHomeNewChat = options.convId === 'home';
  const transcript = isHomeNewChat
    ? { found: false, convId: 'home', model: '', steps: [], bytesReadIncremental: 0 }
    : readTranscriptMetrics(options.convId || 'auto', { brainDir });
  const cache = analyzeCacheHealth(transcript.steps);
  const bloat = analyzeBloat({ workspace: options.workspace || '' });
  const ignore = inspectIgnore(options.workspace || '');
  const recentConversations = listRecentConversations(brainDir, 10).map(c => ({
    convId: c.convId,
    size: c.size,
    mtimeMs: c.mtimeMs
  }));

  // 优先保留历史会话自身记录的 model，避免查看历史时被当前输入框模型名覆盖
  const effectiveModel = transcript.model || options.model || '';
  const contextWindow = resolveContextWindow(effectiveModel, options.contextWindow);

  const latestStep = transcript.steps.length > 0 ? transcript.steps[transcript.steps.length - 1] : null;
  const fallbackEst = Math.max(0, Math.round(Number(options.fallbackEstimatedTokens) || 0));

  const calibrated = Boolean(latestStep);
  const usedTokens = latestStep ? latestStep.totalPromptTokens : fallbackEst;
  const cachedTokens = latestStep ? latestStep.cacheReadTokens : 0;
  const freshTokens = latestStep ? latestStep.freshInputTokens : fallbackEst;
  const lastOutputTokens = latestStep ? latestStep.outputTokens : 0;
  const occupancyPct = contextWindow > 0 ? round1(Math.min(100, (usedTokens / contextWindow) * 100)) : 0;
  const status = occupancyPct >= 80 ? 'critical' : occupancyPct >= 60 ? 'warning' : 'healthy';

  const context = {
    convId: transcript.convId || (options.convId && options.convId !== 'auto' ? options.convId : ''),
    transcriptFound: transcript.found,
    model: effectiveModel || 'Unknown',
    calibrated,
    usedTokens,
    cachedTokens,
    freshTokens,
    lastOutputTokens,
    contextWindow,
    windowSource: validWindow(options.contextWindow) ? 'configured' : 'estimated',
    remainingTokens: Math.max(0, contextWindow - usedTokens),
    occupancyPct,
    status,
    bytesReadIncremental: transcript.bytesReadIncremental
  };

  const recommendations = buildRecommendations({ context, cache, bloat, ignore });

  return {
    version: 1,
    generatedAt: Date.now(),
    context,
    cache,
    bloat,
    ignore,
    recommendations,
    recentConversations
  };
}

function resetCache() {
  transcriptCache.clear();
}

module.exports = {
  RULES_POOL_TOKEN_LIMIT,
  SINGLE_RULE_BYTE_LIMIT,
  MCP_WARN_COUNT,
  SKILLS_WARN_COUNT,
  getGeminiDir,
  getAntigravityDir,
  getBrainDir,
  estimateTokens,
  resolveContextWindow,
  validateConvId,
  isForbiddenSecretPath,
  listRecentConversations,
  parseTranscriptUsageStep,
  readTranscriptMetrics,
  analyzeCacheHealth,
  analyzeBloat,
  inspectIgnore,
  generateIgnoreTemplate,
  applyIgnoreRecommendations,
  diagnose,
  resetCache
};
