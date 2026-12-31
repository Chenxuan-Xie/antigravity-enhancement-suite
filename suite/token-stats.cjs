'use strict';

/**
 * Antigravity 总体 Token 统计与用量分析持久化聚合引擎
 * ---------------------------------------------------
 * - 100% 本地存储（默认 data/token-stats.json，支持 AGY_TOKEN_STATS_FILE 测试覆盖）
 * - 原子写入（临时文件 + rename），零遥测、零外联请求
 * - 官方对话优先只读解析本地 `~/.gemini/antigravity/conversations/*.db`（SQLite + Protobuf）
 *   与 `brain/<id>/.system_generated/logs/transcript.jsonl` 精确 Usage（借鉴 jlcodes99/cockpit-tools），
 *   并在无底层数据时优雅降级为本地估算，绝不重复计数、绝不混淆虚报
 * - 支持多来源：official（官方对话 SQLite/Protobuf 实测或降级估算）/ relay（API 中转）/ proxy（本地 API 反代）
 * - 支持 turnId 幂等去重与「估算 -> 实测」就地升级、安全上限裁剪归档、JSON/BOM-CSV 导入导出
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

let agyTelemetry = null;
try {
  agyTelemetry = require('./antigravity-telemetry.cjs');
} catch {
  agyTelemetry = null;
}

const root = path.resolve(__dirname, '..');
const DEFAULT_MAX_EVENTS = 5000;
const MAX_ARCHIVED_DAYS = 365;
const MAX_ARCHIVED_MODELS = 300;
const MAX_IMPORT_BATCH = 10000;
const MAX_TOKEN_VALUE = 1e11;

const VALID_SOURCES = Object.freeze(['official', 'relay', 'proxy']);
const VALID_RANGES = Object.freeze(['today', '7d', '30d', 'all']);

function getFile() {
  return process.env.AGY_TOKEN_STATS_FILE || path.join(root, 'data', 'token-stats.json');
}

function getMaxEvents() {
  const envVal = Number.parseInt(process.env.AGY_TOKEN_STATS_MAX_EVENTS || '', 10);
  if (Number.isFinite(envVal) && envVal >= 1 && envVal <= 100000) return envVal;
  return DEFAULT_MAX_EVENTS;
}

function toNonNegInt(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(Math.round(n), MAX_TOKEN_VALUE);
}

function toOptNonNegInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(Math.round(n), MAX_TOKEN_VALUE);
}

function toOptPosRate(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  // CC Switch treats an implausibly high burst as buffered relay output and
  // excludes it from aggregate speed. Keep the same ceiling at ingestion.
  if (!Number.isFinite(n) || n <= 0 || n > 10000) return null;
  return Math.round(n * 10) / 10;
}

function round1(value) {
  return Math.round(Number(value) * 10) / 10;
}

function sanitizeShortText(value, maxLen = 120) {
  return String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeSource(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'official' || val === 'dom' || val === 'native' || val === 'antigravity' || val === 'google') {
    return 'official';
  }
  if (val === 'relay' || val === 'custom' || val === 'api' || val === 'model-switcher') {
    return 'relay';
  }
  if (val === 'proxy' || val === 'reverse-proxy' || val === 'reverseproxy' || val === 'gateway') {
    return 'proxy';
  }
  return 'official';
}

function normalizeRange(raw) {
  const val = String(raw || '30d').trim().toLowerCase();
  if (VALID_RANGES.includes(val)) return val;
  return '30d';
}

function normalizeSourceFilter(raw) {
  const val = String(raw || 'all').trim().toLowerCase();
  if (val === 'all' || val === '') return 'all';
  if (VALID_SOURCES.includes(val)) return val;
  return normalizeSource(val);
}

function toLocalDateKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildRecentDateKeys(days, nowTs = Date.now()) {
  const count = Math.max(1, Math.min(365, Math.floor(days)));
  const base = new Date(nowTs);
  base.setHours(12, 0, 0, 0);
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    out.push(toLocalDateKey(d.getTime()));
  }
  return out;
}

/**
 * 统一解析来自 OpenAI / Anthropic / Gemini usageMetadata / model-switcher usage.mjs / token-speed.js 的用量对象。
 * 保证 cacheReadTokens 与 thinkingTokens 作为细分指标独立记录，绝不重复叠加进 totalTokens。
 */
function normalizeUsage(raw, options = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const nested =
    (src.usage && typeof src.usage === 'object' ? src.usage : null) ||
    (src.usageMetadata && typeof src.usageMetadata === 'object' ? src.usageMetadata : null) ||
    src;

  const isGemini =
    nested.promptTokenCount !== undefined ||
    nested.candidatesTokenCount !== undefined ||
    nested.thoughtsTokenCount !== undefined ||
    nested.totalTokenCount !== undefined;

  const isResponsesStyle = Boolean(
    nested.input_tokens_details !== undefined ||
      nested.output_tokens_details !== undefined ||
      nested.prompt_tokens_details !== undefined
  );

  const isAnthropicSnake =
    nested.input_tokens !== undefined &&
    nested.inputTokens === undefined &&
    nested.prompt_tokens === undefined &&
    !isGemini &&
    !isResponsesStyle;

  const cacheReadSource =
    nested.cacheReadTokens ??
      nested.cache_read_tokens ??
      nested.cache_read_input_tokens ??
      nested.cachedContentTokenCount ??
      nested.prompt_tokens_details?.cached_tokens ??
      nested.input_tokens_details?.cached_tokens ??
      src.cacheReadTokens;
  const cacheRead = toOptNonNegInt(cacheReadSource);

  const cacheWriteSource =
    nested.cacheWriteTokens ??
      nested.cacheCreationTokens ??
      nested.cache_creation_input_tokens ??
      src.cacheWriteTokens;
  const cacheWrite = toOptNonNegInt(cacheWriteSource);

  const hasCacheField =
    src.cacheDataAvailable === true ||
    (!options.fromStore && (
      nested.cacheReadTokens !== undefined ||
      nested.cache_read_tokens !== undefined ||
      nested.cache_read_input_tokens !== undefined ||
      nested.cachedContentTokenCount !== undefined ||
      nested.prompt_tokens_details?.cached_tokens !== undefined ||
      nested.input_tokens_details?.cached_tokens !== undefined ||
      nested.cacheWriteTokens !== undefined ||
      nested.cacheCreationTokens !== undefined ||
      nested.cache_creation_input_tokens !== undefined ||
      (cacheRead !== null && cacheRead > 0) ||
      (cacheWrite !== null && cacheWrite > 0)
    ));

  const thinking = toOptNonNegInt(
    nested.thinkingTokens ??
      nested.thoughtsTokenCount ??
      nested.reasoning_tokens ??
      nested.completion_tokens_details?.reasoning_tokens ??
      nested.output_tokens_details?.reasoning_tokens ??
      src.thinkingTokens
  );

  const explicitFresh = toOptNonNegInt(
    nested.freshInputTokens ??
      nested.fresh_input_tokens ??
      src.freshInputTokens
  );

  const inputSemantics = String(
    nested.inputTokenSemantics ??
      nested.input_token_semantics ??
      src.inputTokenSemantics ??
      options.inputTokenSemantics ??
      ''
  ).trim().toLowerCase();

  let input = toOptNonNegInt(
    nested.inputTokens ??
      nested.prompt_tokens ??
      nested.promptTokenCount ??
      nested.input_tokens ??
      src.inputTokens
  );
  const rawInputBeforeAnthropicCache = input;

  // Anthropic 原生协议的 input_tokens 不含专属 cache_read_input_tokens / cache_creation_input_tokens，
  // 仅累加这两项以与 usage.mjs 对齐，避免误加 OpenAI Responses API 的 input_tokens_details.cached_tokens。
  if (isAnthropicSnake && input !== null) {
    const anthCacheRead = toOptNonNegInt(nested.cache_read_input_tokens) || 0;
    const anthCacheCreate = toOptNonNegInt(nested.cache_creation_input_tokens) || 0;
    input = Math.min(MAX_TOKEN_VALUE, input + anthCacheRead + anthCacheCreate);
  }

  const readTokens = cacheRead ?? 0;
  const writeTokens = cacheWrite ?? 0;
  let freshInputTokens;
  if (explicitFresh !== null) {
    freshInputTokens = explicitFresh;
    input = Math.max(input ?? 0, explicitFresh + readTokens + writeTokens);
  } else if (inputSemantics === 'fresh') {
    freshInputTokens = input ?? 0;
    input = Math.min(MAX_TOKEN_VALUE, freshInputTokens + readTokens + writeTokens);
  } else if (isAnthropicSnake && rawInputBeforeAnthropicCache !== null) {
    freshInputTokens = rawInputBeforeAnthropicCache;
  } else {
    // OpenAI Responses, Gemini and the Antigravity telemetry format report an
    // input total that already includes cache read/write tokens.
    freshInputTokens = Math.max(0, (input ?? 0) - readTokens - writeTokens);
  }

  let output = toOptNonNegInt(
    nested.outputTokens ??
      nested.completion_tokens ??
      nested.output_tokens ??
      src.outputTokens
  );

  if (output === null && isGemini) {
    const cand = toOptNonNegInt(nested.candidatesTokenCount);
    if (cand !== null || thinking !== null) {
      output = Math.min(MAX_TOKEN_VALUE, (cand || 0) + (thinking || 0));
    }
  }

  // 兼容 token-speed.js 仅上报 output tokens 的形态
  if (output === null && src.tokens !== undefined) {
    output = toOptNonNegInt(src.tokens);
  }

  const explicitTotal = toOptNonNegInt(
    nested.totalTokens ??
      nested.total_tokens ??
      nested.totalTokenCount ??
      src.totalTokens
  );

  const inputTokens = input ?? 0;
  const outputTokens = output ?? (thinking ?? 0);
  const cacheReadTokens = cacheRead ?? 0;
  const cacheWriteTokens = cacheWrite ?? 0;
  const thinkingTokens = thinking ?? 0;
  const sumIO = Math.min(MAX_TOKEN_VALUE, inputTokens + outputTokens);
  const totalTokens = explicitTotal !== null ? Math.max(explicitTotal, sumIO) : sumIO;
  const cacheableInputTokens = hasCacheField
    ? Math.min(MAX_TOKEN_VALUE, freshInputTokens + cacheReadTokens + cacheWriteTokens)
    : null;
  const cacheHitRate = cacheableInputTokens > 0
    ? cacheReadTokens / cacheableInputTokens
    : null;
  const realTotalTokens = Math.min(
    MAX_TOKEN_VALUE,
    Math.max(totalTokens, freshInputTokens + cacheReadTokens + cacheWriteTokens + outputTokens)
  );

  const reportedByAccumulator =
    typeof nested.reportedRounds === 'number'
      ? nested.reportedRounds > 0
      : null;

  const hasUpstreamUsageObject = Boolean(
    (src.usage && typeof src.usage === 'object') ||
      (src.usageMetadata && typeof src.usageMetadata === 'object') ||
      isGemini ||
      isAnthropicSnake ||
      nested.prompt_tokens !== undefined ||
      nested.completion_tokens !== undefined
  );

  const hasNonZeroTokens = totalTokens > 0 || inputTokens > 0 || outputTokens > 0;
  let calibrated;
  if (typeof options.calibrated === 'boolean') {
    calibrated = options.calibrated;
  } else if (typeof src.calibrated === 'boolean') {
    calibrated = src.calibrated;
  } else if (reportedByAccumulator !== null) {
    calibrated = reportedByAccumulator && hasNonZeroTokens;
  } else if (options.source === 'official') {
    calibrated = false;
  } else {
    calibrated = hasUpstreamUsageObject && hasNonZeroTokens;
  }

  return {
    inputTokens,
    freshInputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheDataAvailable: hasCacheField,
    cacheableInputTokens,
    cacheHitRate,
    thinkingTokens,
    totalTokens,
    realTotalTokens,
    calibrated
  };
}

function normalizeSpeed(raw, outputTokens, tokPerSec, ttftMs, activeMs, wallMs) {
  const explicitMode = String(raw.speedMode || '').trim().toLowerCase();
  const speedMode = ['measured', 'estimated', 'reported'].includes(explicitMode)
    ? explicitMode
    : activeMs !== null && activeMs > 0
      ? 'measured'
      : wallMs !== null && wallMs > 0
        ? 'estimated'
        : tokPerSec !== null
          ? 'reported'
          : null;
  let generationMs = toOptNonNegInt(raw.speedGenerationMs);
  if (generationMs === null) {
    if (activeMs !== null && activeMs > 0) generationMs = activeMs;
    else if (wallMs !== null && wallMs > 0) {
      generationMs = ttftMs !== null && wallMs > ttftMs ? wallMs - ttftMs : wallMs;
    } else if (tokPerSec !== null && outputTokens > 0) {
      generationMs = Math.round((outputTokens / tokPerSec) * 1000);
    }
  }
  if (generationMs !== null && generationMs < 100) generationMs = null;
  const rate = tokPerSec !== null && generationMs !== null && generationMs > 0
    ? outputTokens / (generationMs / 1000)
    : null;
  const minOutput = speedMode === 'estimated' ? 200 : 100;
  const eligible = outputTokens >= minOutput && generationMs !== null &&
    generationMs >= 100 && Number.isFinite(rate) && rate > 0 && rate <= 10000;
  return {
    speedMode,
    speedGenerationMs: eligible ? generationMs : null,
    speedOutputTokens: eligible ? outputTokens : 0,
    speedEligible: eligible
  };
}

function sanitizeTurn(raw, options = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid token stats turn payload');
  }
  const source = normalizeSource(raw.source);
  const usage = normalizeUsage(raw, {
    source,
    fromStore: Boolean(options.fromStore),
    inputTokenSemantics: options.inputTokenSemantics,
    calibrated: typeof raw.calibrated === 'boolean' ? raw.calibrated : undefined
  });

  if (usage.totalTokens <= 0 && usage.inputTokens <= 0 && usage.outputTokens <= 0) {
    throw new Error('Token turn must contain positive token count');
  }

  const now = Date.now();
  const rawTs = Number(raw.ts ?? raw.at ?? raw.timestamp);
  const ts = Number.isFinite(rawTs) && rawTs > 946684800000 && rawTs < now + 86400000 * 365
    ? Math.round(rawTs)
    : now;

  const rawTurnId = typeof raw.turnId === 'string'
    ? raw.turnId
    : typeof raw.id === 'string'
      ? raw.id
      : '';
  const cleanId = rawTurnId.trim().slice(0, 96);
  const turnId = cleanId && /^[a-zA-Z0-9._:-]{2,96}$/.test(cleanId)
    ? cleanId
    : 'trn_' + crypto.randomBytes(8).toString('hex');

  let modelId = sanitizeShortText(raw.modelId || raw.model?.modelId || '', 120);
  let modelName = sanitizeShortText(raw.modelName || raw.model?.name || modelId || 'Unknown Model', 120) || 'Unknown Model';
  if (agyTelemetry && typeof agyTelemetry.canonicalizeDisplayAlias === 'function') {
    const aliased = agyTelemetry.canonicalizeDisplayAlias(modelName, modelId);
    if (aliased) {
      modelId = sanitizeShortText(aliased.modelId || modelId, 120);
      modelName = sanitizeShortText(aliased.modelName || modelName, 120) || modelName;
    }
  }
  const conversationId = sanitizeShortText(raw.conversationId || raw.convId || '', 96);
  const protocol = sanitizeShortText(raw.protocol || '', 32).toLowerCase();

  const tokPerSec = toOptPosRate(raw.tokPerSec);
  const rawPeak = toOptPosRate(raw.peakTokPerSec);
  const peakTokPerSec = tokPerSec !== null && rawPeak !== null
    ? Math.max(tokPerSec, rawPeak)
    : (rawPeak ?? tokPerSec);

  const ttftMs = toOptNonNegInt(raw.ttftMs);
  const activeMs = toOptNonNegInt(raw.activeMs);
  const wallMs = toOptNonNegInt(raw.wallMs ?? raw.latencyMs);
  const speed = normalizeSpeed(raw, usage.outputTokens, tokPerSec, ttftMs, activeMs, wallMs);

  return {
    turnId,
    ts,
    date: toLocalDateKey(ts),
    source,
    calibrated: Boolean(usage.calibrated),
    modelId,
    modelName,
    conversationId,
    protocol,
    inputTokens: usage.inputTokens,
    freshInputTokens: usage.freshInputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens,
    cacheWriteTokens: usage.cacheWriteTokens,
    cacheDataAvailable: usage.cacheDataAvailable,
    cacheableInputTokens: usage.cacheableInputTokens,
    cacheHitRate: usage.cacheHitRate,
    thinkingTokens: usage.thinkingTokens,
    totalTokens: usage.totalTokens,
    realTotalTokens: usage.realTotalTokens,
    tokPerSec,
    peakTokPerSec,
    ttftMs,
    activeMs,
    wallMs,
    speedMode: speed.speedMode,
    speedGenerationMs: speed.speedGenerationMs,
    speedOutputTokens: speed.speedOutputTokens,
    speedEligible: speed.speedEligible
  };
}

function createEmptyBucket() {
  return {
    inputTokens: 0,
    freshInputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
    realTotalTokens: 0,
    cacheableInputTokens: 0,
    cacheKnownTurns: 0,
    turns: 0,
    calibratedTurns: 0,
    estimatedTurns: 0,
    calibratedTokens: 0,
    estimatedTokens: 0,
    speedSum: 0,
    speedCount: 0,
    speedOutputTokens: 0,
    speedGenerationMs: 0,
    speedEligibleCount: 0,
    estimatedSpeedOutputTokens: 0,
    estimatedSpeedGenerationMs: 0,
    estimatedSpeedEligibleCount: 0,
    peakTokPerSec: null,
    ttftSum: 0,
    ttftCount: 0
  };
}

function createEmptyArchived() {
  const bySource = Object.create(null);
  bySource.official = createEmptyBucket();
  bySource.relay = createEmptyBucket();
  bySource.proxy = createEmptyBucket();
  return {
    totals: createEmptyBucket(),
    bySource,
    byModel: Object.create(null),
    byDate: Object.create(null),
    firstEventAt: null,
    lastEventAt: null
  };
}

function addRecordToBucket(bucket, rec) {
  bucket.inputTokens += rec.inputTokens;
  bucket.freshInputTokens += rec.freshInputTokens ?? Math.max(0, rec.inputTokens - (rec.cacheReadTokens || 0) - (rec.cacheWriteTokens || 0));
  bucket.outputTokens += rec.outputTokens;
  bucket.cacheReadTokens += rec.cacheReadTokens || 0;
  bucket.cacheWriteTokens += rec.cacheWriteTokens || 0;
  bucket.thinkingTokens += rec.thinkingTokens || 0;
  bucket.totalTokens += rec.totalTokens;
  bucket.realTotalTokens += rec.realTotalTokens ?? rec.totalTokens;
  if (rec.cacheDataAvailable) {
    bucket.cacheKnownTurns += 1;
    bucket.cacheableInputTokens += rec.cacheableInputTokens ?? 0;
  }
  bucket.turns += 1;
  if (rec.calibrated) {
    bucket.calibratedTurns += 1;
    bucket.calibratedTokens += rec.totalTokens;
  } else {
    bucket.estimatedTurns += 1;
    bucket.estimatedTokens += rec.totalTokens;
  }
  if (Number.isFinite(rec.tokPerSec) && rec.tokPerSec > 0) {
    bucket.speedSum += rec.tokPerSec;
    bucket.speedCount += 1;
  }
  if (rec.speedEligible && Number.isFinite(rec.speedOutputTokens) && rec.speedOutputTokens > 0 &&
      Number.isFinite(rec.speedGenerationMs) && rec.speedGenerationMs > 0) {
    if (rec.speedMode === 'estimated') {
      bucket.estimatedSpeedOutputTokens += rec.speedOutputTokens;
      bucket.estimatedSpeedGenerationMs += rec.speedGenerationMs;
      bucket.estimatedSpeedEligibleCount += 1;
    } else {
      bucket.speedOutputTokens += rec.speedOutputTokens;
      bucket.speedGenerationMs += rec.speedGenerationMs;
      bucket.speedEligibleCount += 1;
    }
  }
  const peak = Number.isFinite(rec.peakTokPerSec) && rec.peakTokPerSec > 0
    ? rec.peakTokPerSec
    : (Number.isFinite(rec.tokPerSec) && rec.tokPerSec > 0 ? rec.tokPerSec : null);
  if (peak !== null && (bucket.peakTokPerSec === null || peak > bucket.peakTokPerSec)) {
    bucket.peakTokPerSec = peak;
  }
  if (Number.isFinite(rec.ttftMs) && rec.ttftMs >= 0) {
    bucket.ttftSum += rec.ttftMs;
    bucket.ttftCount += 1;
  }
}

function mergeBuckets(target, src) {
  if (!src) return;
  target.inputTokens += toNonNegInt(src.inputTokens);
  target.freshInputTokens += toNonNegInt(src.freshInputTokens ?? Math.max(0, toNonNegInt(src.inputTokens) - toNonNegInt(src.cacheReadTokens) - toNonNegInt(src.cacheWriteTokens)));
  target.outputTokens += toNonNegInt(src.outputTokens);
  target.cacheReadTokens += toNonNegInt(src.cacheReadTokens);
  target.cacheWriteTokens += toNonNegInt(src.cacheWriteTokens);
  target.thinkingTokens += toNonNegInt(src.thinkingTokens);
  target.totalTokens += toNonNegInt(src.totalTokens);
  target.realTotalTokens += toNonNegInt(src.realTotalTokens ?? src.totalTokens);
  target.cacheKnownTurns += toNonNegInt(src.cacheKnownTurns);
  target.cacheableInputTokens += toNonNegInt(src.cacheableInputTokens);
  target.turns += toNonNegInt(src.turns);
  target.calibratedTurns += toNonNegInt(src.calibratedTurns);
  target.estimatedTurns += toNonNegInt(src.estimatedTurns);
  target.calibratedTokens += toNonNegInt(src.calibratedTokens);
  target.estimatedTokens += toNonNegInt(src.estimatedTokens);
  target.speedSum += Number.isFinite(Number(src.speedSum)) && Number(src.speedSum) >= 0 ? Number(src.speedSum) : 0;
  target.speedCount += toNonNegInt(src.speedCount);
  target.speedOutputTokens += toNonNegInt(src.speedOutputTokens);
  target.speedGenerationMs += toNonNegInt(src.speedGenerationMs);
  target.speedEligibleCount += toNonNegInt(src.speedEligibleCount);
  target.estimatedSpeedOutputTokens += toNonNegInt(src.estimatedSpeedOutputTokens);
  target.estimatedSpeedGenerationMs += toNonNegInt(src.estimatedSpeedGenerationMs);
  target.estimatedSpeedEligibleCount += toNonNegInt(src.estimatedSpeedEligibleCount);
  const srcPeak = toOptPosRate(src.peakTokPerSec);
  if (srcPeak !== null && (target.peakTokPerSec === null || srcPeak > target.peakTokPerSec)) {
    target.peakTokPerSec = srcPeak;
  }
  target.ttftSum += Number.isFinite(Number(src.ttftSum)) && Number(src.ttftSum) >= 0 ? Number(src.ttftSum) : 0;
  target.ttftCount += toNonNegInt(src.ttftCount);
}

function finalizeBucket(bucket) {
  const calibratedRatio = bucket.turns > 0
    ? round1((bucket.calibratedTurns / bucket.turns) * 100)
    : 0;
  return {
    inputTokens: bucket.inputTokens,
    freshInputTokens: bucket.freshInputTokens,
    outputTokens: bucket.outputTokens,
    cacheReadTokens: bucket.cacheReadTokens,
    cacheWriteTokens: bucket.cacheWriteTokens,
    thinkingTokens: bucket.thinkingTokens,
    totalTokens: bucket.totalTokens,
    realTotalTokens: bucket.realTotalTokens || bucket.totalTokens,
    cacheableInputTokens: bucket.cacheableInputTokens,
    cacheKnownTurns: bucket.cacheKnownTurns,
    cacheHitRate: bucket.cacheableInputTokens > 0
      ? bucket.cacheReadTokens / bucket.cacheableInputTokens
      : null,
    turns: bucket.turns,
    calibratedTurns: bucket.calibratedTurns,
    estimatedTurns: bucket.estimatedTurns,
    calibratedTokens: bucket.calibratedTokens,
    estimatedTokens: bucket.estimatedTokens,
    calibratedRatio,
    avgTokPerSec: bucket.speedGenerationMs > 0
      ? round1(bucket.speedOutputTokens / (bucket.speedGenerationMs / 1000))
      : null,
    peakTokPerSec: bucket.peakTokPerSec !== null ? round1(bucket.peakTokPerSec) : null,
    avgTtftMs: bucket.ttftCount > 0 ? Math.round(bucket.ttftSum / bucket.ttftCount) : null,
    speedSamples: bucket.speedEligibleCount,
    speedOutputTokens: bucket.speedOutputTokens,
    speedGenerationMs: bucket.speedGenerationMs,
    estimatedAvgTokPerSec: bucket.estimatedSpeedGenerationMs > 0
      ? round1(bucket.estimatedSpeedOutputTokens / (bucket.estimatedSpeedGenerationMs / 1000))
      : null,
    estimatedSpeedSamples: bucket.estimatedSpeedEligibleCount
  };
}

function getModelKey(rec) {
  const base = (rec.modelId || rec.modelName || 'unknown').trim().toLowerCase();
  return base || 'unknown';
}

function foldRecordIntoArchived(archived, rec) {
  addRecordToBucket(archived.totals, rec);
  if (!Object.prototype.hasOwnProperty.call(archived.bySource, rec.source)) {
    archived.bySource[rec.source] = createEmptyBucket();
  }
  addRecordToBucket(archived.bySource[rec.source], rec);

  const mKey = getModelKey(rec);
  if (!Object.prototype.hasOwnProperty.call(archived.byModel, mKey)) {
    archived.byModel[mKey] = {
      ...createEmptyBucket(),
      modelKey: mKey,
      modelName: rec.modelName,
      modelId: rec.modelId,
      sources: [],
      bySource: Object.create(null),
      lastUsedAt: rec.ts
    };
  }
  const mEntry = archived.byModel[mKey];
  if (rec.modelName && rec.modelName !== 'Unknown Model') mEntry.modelName = rec.modelName;
  if (rec.modelId && !mEntry.modelId) mEntry.modelId = rec.modelId;
  if (!mEntry.sources.includes(rec.source)) mEntry.sources.push(rec.source);
  if (rec.ts > (mEntry.lastUsedAt || 0)) mEntry.lastUsedAt = rec.ts;
  addRecordToBucket(mEntry, rec);
  if (!Object.prototype.hasOwnProperty.call(mEntry.bySource, rec.source)) {
    mEntry.bySource[rec.source] = createEmptyBucket();
  }
  addRecordToBucket(mEntry.bySource[rec.source], rec);

  const dateKey = rec.date || toLocalDateKey(rec.ts);
  if (!Object.prototype.hasOwnProperty.call(archived.byDate, dateKey)) {
    archived.byDate[dateKey] = {
      all: createEmptyBucket(),
      bySource: Object.create(null)
    };
  }
  addRecordToBucket(archived.byDate[dateKey].all, rec);
  if (!Object.prototype.hasOwnProperty.call(archived.byDate[dateKey].bySource, rec.source)) {
    archived.byDate[dateKey].bySource[rec.source] = createEmptyBucket();
  }
  addRecordToBucket(archived.byDate[dateKey].bySource[rec.source], rec);

  if (archived.firstEventAt === null || rec.ts < archived.firstEventAt) archived.firstEventAt = rec.ts;
  if (archived.lastEventAt === null || rec.ts > archived.lastEventAt) archived.lastEventAt = rec.ts;
}

function trimArchivedBounds(archived) {
  // 限制归档日期映射长度，防止文件无限膨胀
  const dateKeys = Object.keys(archived.byDate || {}).sort();
  if (dateKeys.length > MAX_ARCHIVED_DAYS) {
    const removeCount = dateKeys.length - MAX_ARCHIVED_DAYS;
    for (let i = 0; i < removeCount; i++) {
      delete archived.byDate[dateKeys[i]];
    }
  }
  const modelKeys = Object.keys(archived.byModel || {});
  if (modelKeys.length > MAX_ARCHIVED_MODELS) {
    modelKeys.sort((a, b) => (archived.byModel[b].totalTokens || 0) - (archived.byModel[a].totalTokens || 0));
    for (const k of modelKeys.slice(MAX_ARCHIVED_MODELS)) {
      delete archived.byModel[k];
    }
  }
}

function sanitizeBucket(raw) {
  const b = createEmptyBucket();
  if (raw && typeof raw === 'object') mergeBuckets(b, raw);
  return b;
}

function sanitizeArchived(raw) {
  const out = createEmptyArchived();
  if (!raw || typeof raw !== 'object') return out;
  out.totals = sanitizeBucket(raw.totals);
  for (const src of VALID_SOURCES) {
    out.bySource[src] = sanitizeBucket(raw.bySource?.[src]);
  }
  if (raw.byModel && typeof raw.byModel === 'object') {
    for (const [k, v] of Object.entries(raw.byModel)) {
      if (!v || typeof v !== 'object') continue;
      const entry = {
        ...sanitizeBucket(v),
        modelKey: sanitizeShortText(v.modelKey || k, 120).toLowerCase() || k,
        modelName: sanitizeShortText(v.modelName || v.modelId || k, 120) || k,
        modelId: sanitizeShortText(v.modelId || '', 120),
        sources: Array.isArray(v.sources) ? [...new Set(v.sources.map(normalizeSource))] : [],
        bySource: Object.create(null),
        lastUsedAt: toOptNonNegInt(v.lastUsedAt) || 0
      };
      if (v.bySource && typeof v.bySource === 'object') {
        for (const [sk, sv] of Object.entries(v.bySource)) {
          entry.bySource[normalizeSource(sk)] = sanitizeBucket(sv);
        }
      }
      out.byModel[entry.modelKey] = entry;
    }
  }
  if (raw.byDate && typeof raw.byDate === 'object') {
    for (const [dk, dv] of Object.entries(raw.byDate)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dk) || !dv || typeof dv !== 'object') continue;
      const dayEntry = { all: sanitizeBucket(dv.all), bySource: Object.create(null) };
      if (dv.bySource && typeof dv.bySource === 'object') {
        for (const [sk, sv] of Object.entries(dv.bySource)) {
          dayEntry.bySource[normalizeSource(sk)] = sanitizeBucket(sv);
        }
      }
      out.byDate[dk] = dayEntry;
    }
  }
  out.firstEventAt = toOptNonNegInt(raw.firstEventAt);
  out.lastEventAt = toOptNonNegInt(raw.lastEventAt);
  trimArchivedBounds(out);
  return out;
}

function enforceEventCap(store) {
  const maxEvents = getMaxEvents();
  if (store.events.length <= maxEvents) return 0;
  store.events.sort((a, b) => a.ts - b.ts);
  const overflow = store.events.splice(0, store.events.length - maxEvents);
  for (const rec of overflow) {
    foldRecordIntoArchived(store.archived, rec);
  }
  trimArchivedBounds(store.archived);
  return overflow.length;
}

function readStore() {
  const file = getFile();
  if (!fs.existsSync(file)) {
    return {
      version: 1,
      updatedAt: 0,
      events: [],
      archived: createEmptyArchived()
    };
  }
  try {
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    if (!raw.trim()) {
      return { version: 1, updatedAt: 0, events: [], archived: createEmptyArchived() };
    }
    const parsed = JSON.parse(raw);
    const events = [];
    const seen = new Set();
    if (Array.isArray(parsed?.events)) {
      for (const item of parsed.events) {
        try {
          const clean = sanitizeTurn(item, { fromStore: true });
          if (seen.has(clean.turnId)) continue;
          seen.add(clean.turnId);
          events.push(clean);
        } catch {
          // 跳过已损坏的单条历史记录，保证其余统计可用
        }
      }
    }
    const store = {
      version: 1,
      updatedAt: toOptNonNegInt(parsed?.updatedAt) || 0,
      events,
      archived: sanitizeArchived(parsed?.archived)
    };
    return store;
  } catch {
    return {
      version: 1,
      updatedAt: 0,
      events: [],
      archived: createEmptyArchived()
    };
  }
}

function writeStore(store) {
  const file = getFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const payload = {
    version: 1,
    updatedAt: Date.now(),
    events: store.events,
    archived: store.archived
  };
  const nonce = crypto.randomBytes(4).toString('hex');
  const temp = `${file}.tmp-${process.pid}-${Date.now()}-${nonce}`;
  try {
    fs.writeFileSync(temp, JSON.stringify(payload, null, 2) + '\n', 'utf8');
    fs.renameSync(temp, file);
  } catch (err) {
    try {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    } catch {}
    throw err;
  }
  return payload;
}

/**
 * 将单条记录合并入内存 store，支持 turnId 幂等去重与「估算 -> 实测」升级及缺失测速字段补全。
 */
function upsertEventInStore(store, incomingRaw) {
  const next = sanitizeTurn(incomingRaw);
  const idx = store.events.findIndex(e => e.turnId === next.turnId);
  if (idx >= 0) {
    const existing = store.events[idx];
    // 场景 1：先前为本地估算，后到达 API 实测 Usage -> 就地升级为实测并保留既有测速数据
    if (!existing.calibrated && next.calibrated) {
      const upgradedRec = {
        ...next,
        tokPerSec: next.tokPerSec ?? existing.tokPerSec,
        peakTokPerSec: next.peakTokPerSec ?? existing.peakTokPerSec,
        ttftMs: next.ttftMs ?? existing.ttftMs,
        activeMs: next.activeMs ?? existing.activeMs,
        wallMs: next.wallMs ?? existing.wallMs,
        modelName: next.modelName !== 'Unknown Model' ? next.modelName : existing.modelName,
        modelId: next.modelId || existing.modelId,
        conversationId: next.conversationId || existing.conversationId
      };
      store.events[idx] = upgradedRec;
      return { record: upgradedRec, deduplicated: true, upgraded: true, enriched: false };
    }
    // 场景 2：先前已记录实测 Usage（无前端流式速率），随后前端补报 tok/s / TTFT -> 仅补全测速字段，绝不改动实测 Token
    let changed = false;
    const merged = { ...existing };
    for (const field of ['tokPerSec', 'peakTokPerSec', 'ttftMs', 'activeMs', 'wallMs']) {
      if (merged[field] === null && next[field] !== null) {
        merged[field] = next[field];
        changed = true;
      }
    }
    if (!merged.modelId && next.modelId) {
      merged.modelId = next.modelId;
      changed = true;
    }
    if (!merged.conversationId && next.conversationId) {
      merged.conversationId = next.conversationId;
      changed = true;
    }
    if (changed) {
      store.events[idx] = merged;
      return { record: merged, deduplicated: true, upgraded: false, enriched: true };
    }
    return { record: existing, deduplicated: true, upgraded: false, enriched: false };
  }

  store.events.push(next);
  return { record: next, deduplicated: false, upgraded: false, enriched: false };
}

function recordTurn(input) {
  const store = readStore();
  const res = upsertEventInStore(store, input);
  const trimmed = enforceEventCap(store);
  if (!res.deduplicated || res.upgraded || res.enriched || trimmed > 0) {
    writeStore(store);
  }
  return {
    record: res.record,
    deduplicated: res.deduplicated,
    upgraded: res.upgraded,
    enriched: res.enriched,
    trimmed,
    totalStoredEvents: store.events.length
  };
}

function recordBatch(inputs) {
  if (!Array.isArray(inputs) || inputs.length === 0) {
    throw new Error('Expected a non-empty array of turn records');
  }
  if (inputs.length > MAX_IMPORT_BATCH) {
    throw new Error(`Batch exceeds limit (${MAX_IMPORT_BATCH})`);
  }
  const store = readStore();
  let added = 0;
  let deduplicated = 0;
  let upgraded = 0;
  let enriched = 0;
  let skipped = 0;
  for (const item of inputs) {
    try {
      const res = upsertEventInStore(store, item);
      if (!res.deduplicated) added++;
      else {
        deduplicated++;
        if (res.upgraded) upgraded++;
        if (res.enriched) enriched++;
      }
    } catch {
      skipped++;
    }
  }
  const trimmed = enforceEventCap(store);
  if (added > 0 || upgraded > 0 || enriched > 0 || trimmed > 0) {
    writeStore(store);
  }
  return { added, deduplicated, upgraded, enriched, skipped, trimmed, totalStoredEvents: store.events.length };
}

function computeWindowSummary(store, range, sourceFilter, nowTs) {
  const dateSet =
    range === 'today'
      ? new Set([toLocalDateKey(nowTs)])
      : range === '7d'
        ? new Set(buildRecentDateKeys(7, nowTs))
        : range === '30d'
          ? new Set(buildRecentDateKeys(30, nowTs))
          : null;

  const bucket = createEmptyBucket();

  for (const rec of store.events) {
    if (sourceFilter !== 'all' && rec.source !== sourceFilter) continue;
    const dKey = rec.date || toLocalDateKey(rec.ts);
    if (dateSet && !dateSet.has(dKey)) continue;
    addRecordToBucket(bucket, rec);
  }

  if (range === 'all') {
    const arch = sourceFilter === 'all'
      ? store.archived.totals
      : store.archived.bySource?.[sourceFilter];
    mergeBuckets(bucket, arch);
  } else if (store.archived?.byDate) {
    for (const dKey of dateSet) {
      const dayArch = store.archived.byDate[dKey];
      if (!dayArch) continue;
      mergeBuckets(bucket, sourceFilter === 'all' ? dayArch.all : dayArch.bySource?.[sourceFilter]);
    }
  }

  return finalizeBucket(bucket);
}

function stripOfficialFromArchived(archived) {
  const out = createEmptyArchived();
  if (!archived) return out;
  for (const src of ['relay', 'proxy']) {
    if (archived.bySource?.[src]) {
      mergeBuckets(out.bySource[src], archived.bySource[src]);
      mergeBuckets(out.totals, archived.bySource[src]);
    }
  }
  for (const [mKey, mEntry] of Object.entries(archived.byModel || {})) {
    const nextEntry = {
      ...createEmptyBucket(),
      modelKey: mEntry.modelKey || mKey,
      modelName: mEntry.modelName || mKey,
      modelId: mEntry.modelId || '',
      sources: [],
      bySource: Object.create(null),
      lastUsedAt: mEntry.lastUsedAt || 0
    };
    for (const src of ['relay', 'proxy']) {
      if (mEntry.bySource?.[src]?.turns > 0) {
        nextEntry.bySource[src] = sanitizeBucket(mEntry.bySource[src]);
        nextEntry.sources.push(src);
        mergeBuckets(nextEntry, mEntry.bySource[src]);
      }
    }
    if (nextEntry.turns > 0) out.byModel[mKey] = nextEntry;
  }
  for (const [dk, dEntry] of Object.entries(archived.byDate || {})) {
    const dayOut = { all: createEmptyBucket(), bySource: Object.create(null) };
    for (const src of ['relay', 'proxy']) {
      if (dEntry.bySource?.[src]?.turns > 0) {
        dayOut.bySource[src] = sanitizeBucket(dEntry.bySource[src]);
        mergeBuckets(dayOut.all, dEntry.bySource[src]);
      }
    }
    if (dayOut.all.turns > 0) out.byDate[dk] = dayOut;
  }
  if (out.totals.turns > 0) {
    out.firstEventAt = archived.firstEventAt;
    out.lastEventAt = archived.lastEventAt;
  }
  return out;
}

/**
 * 合并本地 data/token-stats.json（中转/反代及导入记录）与只读扫描的 Antigravity 原生会话库数据。
 * 零重复计数原则：一旦检测到本地 Antigravity SQLite/transcript 真实记录，自动替代旧版 DOM 估算的 official 记录，
 * 同时完整保留 relay（中转）与 proxy（反代）及手动导入的非 agy 实测记录。
 */
function loadEffectiveStore(options = {}) {
  const baseStore = readStore();
  let telemetry = null;
  if (agyTelemetry && typeof agyTelemetry.scanAntigravityUsage === 'function') {
    try {
      telemetry = agyTelemetry.scanAntigravityUsage({
        antigravityDir: options.antigravityDir,
        disableTelemetry: options.disableTelemetry,
        forceRescan: Boolean(options.forceRescan || options.refresh),
        cacheFile: options.telemetryCacheFile,
        noDiskCache: Boolean(options.noDiskCache)
      });
    } catch {
      telemetry = null;
    }
  }

  const officialTelemetryActive = Boolean(telemetry && telemetry.enabled && telemetry.turns.length > 0);
  if (!officialTelemetryActive) {
    return {
      store: baseStore,
      storedEventCount: baseStore.events.length,
      telemetryMeta: {
        enabled: Boolean(telemetry?.enabled),
        active: false,
        source: telemetry?.source || 'disabled',
        sqliteAvailable: Boolean(telemetry?.sqliteAvailable),
        conversationsScanned: telemetry?.conversationsScanned || 0,
        dbCount: telemetry?.dbCount || 0,
        transcriptCount: telemetry?.transcriptCount || 0,
        turnsScanned: 0,
        scanDurationMs: telemetry?.scanDurationMs || 0
      }
    };
  }

  const telemetryTurnIds = new Set(telemetry.turns.map(t => t.turnId));
  const preservedEvents = baseStore.events.filter(rec => {
    if (rec.source !== 'official') return true;
    // 若历史记录中含手动导入且已校准的非 agy 官方记录且不与当前扫描冲突，仍予保留；其余 DOM 估算一律由真实库取代
    return Boolean(rec.calibrated) && !telemetryTurnIds.has(rec.turnId) && !String(rec.turnId || '').startsWith('agy:');
  });

  const mergedStore = {
    version: baseStore.version,
    updatedAt: baseStore.updatedAt,
    events: [...preservedEvents, ...telemetry.turns],
    archived: stripOfficialFromArchived(baseStore.archived)
  };

  return {
    store: mergedStore,
    storedEventCount: baseStore.events.length,
    telemetryMeta: {
      enabled: true,
      active: true,
      source: telemetry.source,
      sqliteAvailable: Boolean(telemetry.sqliteAvailable),
      conversationsScanned: telemetry.conversationsScanned,
      dbCount: telemetry.dbCount,
      transcriptCount: telemetry.transcriptCount,
      turnsScanned: telemetry.turns.length,
      scanDurationMs: telemetry.scanDurationMs
    }
  };
}

function getSummary(options = {}) {
  const range = normalizeRange(options.range);
  const sourceFilter = normalizeSourceFilter(options.source);
  const nowTs = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const effective = options._effective || loadEffectiveStore(options);
  const store = effective.store;

  const todayKey = toLocalDateKey(nowTs);
  const keys7 = buildRecentDateKeys(7, nowTs);
  const keys30 = buildRecentDateKeys(30, nowTs);
  const rangeDateSet =
    range === 'today'
      ? new Set([todayKey])
      : range === '7d'
        ? new Set(keys7)
        : range === '30d'
          ? new Set(keys30)
          : null;

  const totalBucket = createEmptyBucket();
  const sourceBuckets = {
    official: createEmptyBucket(),
    relay: createEmptyBucket(),
    proxy: createEmptyBucket()
  };
  const modelMap = new Map();

  // 时间序列桶（按当前所选 range 生成对应日期序列，同时始终附带 30 天序列与今日 24 小时分布）
  const seriesKeys = range === 'today' ? [todayKey] : range === '7d' ? keys7 : keys30;
  const seriesMap30 = new Map();
  for (const dk of keys30) {
    seriesMap30.set(dk, {
      date: dk,
      bucket: createEmptyBucket(),
      bySource: { official: 0, relay: 0, proxy: 0 }
    });
  }

  const hourlyToday = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    bucket: createEmptyBucket()
  }));

  const matchedEvents = [];
  let firstEventAt = store.archived.firstEventAt;
  let lastEventAt = store.archived.lastEventAt;

  for (const rec of store.events) {
    if (firstEventAt === null || rec.ts < firstEventAt) firstEventAt = rec.ts;
    if (lastEventAt === null || rec.ts > lastEventAt) lastEventAt = rec.ts;

    const dKey = rec.date || toLocalDateKey(rec.ts);
    const inRange = !rangeDateSet || rangeDateSet.has(dKey);

    // 来源分布（按当前时间范围统计全部 3 种来源，方便在顶部切换来源时仍看到各来源占比）
    if (inRange) {
      addRecordToBucket(sourceBuckets[rec.source], rec);
    }

    if (sourceFilter !== 'all' && rec.source !== sourceFilter) continue;

    // 30 天序列（始终受 sourceFilter 约束）
    const daySlot = seriesMap30.get(dKey);
    if (daySlot) {
      addRecordToBucket(daySlot.bucket, rec);
      daySlot.bySource[rec.source] = (daySlot.bySource[rec.source] || 0) + rec.totalTokens;
    }

    // 今日 24 小时分布
    if (dKey === todayKey) {
      const hr = new Date(rec.ts).getHours();
      if (hourlyToday[hr]) addRecordToBucket(hourlyToday[hr].bucket, rec);
    }

    if (!inRange) continue;

    matchedEvents.push(rec);
    addRecordToBucket(totalBucket, rec);

    const mKey = getModelKey(rec);
    let mEntry = modelMap.get(mKey);
    if (!mEntry) {
      mEntry = {
        bucket: createEmptyBucket(),
        modelKey: mKey,
        modelName: rec.modelName,
        modelId: rec.modelId,
        sources: new Set(),
        lastUsedAt: rec.ts
      };
      modelMap.set(mKey, mEntry);
    }
    addRecordToBucket(mEntry.bucket, rec);
    mEntry.sources.add(rec.source);
    if (rec.modelName && rec.modelName !== 'Unknown Model') mEntry.modelName = rec.modelName;
    if (rec.modelId && !mEntry.modelId) mEntry.modelId = rec.modelId;
    if (rec.ts > mEntry.lastUsedAt) mEntry.lastUsedAt = rec.ts;
  }

  // 合并归档数据（确保裁剪后累计总计与历史日期仍准确）
  if (range === 'all') {
    for (const src of VALID_SOURCES) {
      mergeBuckets(sourceBuckets[src], store.archived.bySource?.[src]);
    }
    mergeBuckets(
      totalBucket,
      sourceFilter === 'all' ? store.archived.totals : store.archived.bySource?.[sourceFilter]
    );
    for (const [mKey, mArch] of Object.entries(store.archived.byModel || {})) {
      const archBucket = sourceFilter === 'all' ? mArch : mArch.bySource?.[sourceFilter];
      if (!archBucket || archBucket.turns <= 0) continue;
      let mEntry = modelMap.get(mKey);
      if (!mEntry) {
        mEntry = {
          bucket: createEmptyBucket(),
          modelKey: mKey,
          modelName: mArch.modelName || mKey,
          modelId: mArch.modelId || '',
          sources: new Set(),
          lastUsedAt: mArch.lastUsedAt || 0
        };
        modelMap.set(mKey, mEntry);
      }
      mergeBuckets(mEntry.bucket, archBucket);
      if (sourceFilter === 'all') {
        for (const s of mArch.sources || []) mEntry.sources.add(s);
      } else {
        mEntry.sources.add(sourceFilter);
      }
      if ((mArch.lastUsedAt || 0) > mEntry.lastUsedAt) mEntry.lastUsedAt = mArch.lastUsedAt;
    }
  } else if (store.archived?.byDate) {
    for (const dKey of rangeDateSet) {
      const dayArch = store.archived.byDate[dKey];
      if (!dayArch) continue;
      for (const src of VALID_SOURCES) {
        mergeBuckets(sourceBuckets[src], dayArch.bySource?.[src]);
      }
      mergeBuckets(
        totalBucket,
        sourceFilter === 'all' ? dayArch.all : dayArch.bySource?.[sourceFilter]
      );
    }
  }

  // 将归档日期桶并入 30 天序列
  if (store.archived?.byDate) {
    for (const dk of keys30) {
      const dayArch = store.archived.byDate[dk];
      if (!dayArch) continue;
      const slot = seriesMap30.get(dk);
      if (!slot) continue;
      mergeBuckets(slot.bucket, sourceFilter === 'all' ? dayArch.all : dayArch.bySource?.[sourceFilter]);
      for (const src of VALID_SOURCES) {
        if (sourceFilter !== 'all' && src !== sourceFilter) continue;
        slot.bySource[src] = (slot.bySource[src] || 0) + (dayArch.bySource?.[src]?.totalTokens || 0);
      }
    }
  }

  const totals = finalizeBucket(totalBucket);

  const allSourcesTotal =
    sourceBuckets.official.totalTokens +
    sourceBuckets.relay.totalTokens +
    sourceBuckets.proxy.totalTokens;

  const bySource = {};
  for (const src of VALID_SOURCES) {
    const fin = finalizeBucket(sourceBuckets[src]);
    bySource[src] = {
      source: src,
      ...fin,
      sharePct: allSourcesTotal > 0 ? round1((fin.totalTokens / allSourcesTotal) * 100) : 0
    };
  }

  const byModel = [...modelMap.values()]
    .map(m => {
      const fin = finalizeBucket(m.bucket);
      const calibrationMode =
        fin.calibratedTurns > 0 && fin.estimatedTurns === 0
          ? 'calibrated'
          : fin.estimatedTurns > 0 && fin.calibratedTurns === 0
            ? 'estimated'
            : 'mixed';
      return {
        modelKey: m.modelKey,
        modelName: m.modelName,
        modelId: m.modelId,
        sources: [...m.sources],
        calibrationMode,
        ...fin,
        sharePct: totals.totalTokens > 0 ? round1((fin.totalTokens / totals.totalTokens) * 100) : 0,
        lastUsedAt: m.lastUsedAt
      };
    })
    .sort((a, b) => (b.totalTokens - a.totalTokens) || (b.turns - a.turns) || (b.lastUsedAt - a.lastUsedAt));

  const last30Days = keys30.map(dk => {
    const slot = seriesMap30.get(dk);
    const fin = finalizeBucket(slot.bucket);
    return {
      date: dk,
      ...fin,
      bySource: { ...slot.bySource }
    };
  });

  const dailySeries = seriesKeys.map(dk => {
    const found = last30Days.find(d => d.date === dk);
    return found || {
      date: dk,
      ...finalizeBucket(createEmptyBucket()),
      bySource: { official: 0, relay: 0, proxy: 0 }
    };
  });

  const hourlySeries = hourlyToday.map(h => ({
    hour: h.hour,
    label: h.label,
    ...finalizeBucket(h.bucket)
  }));

  const recentTurns = matchedEvents
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 20);

  return {
    version: 1,
    generatedAt: nowTs,
    range,
    source: sourceFilter,
    totals,
    windows: {
      today: computeWindowSummary(store, 'today', sourceFilter, nowTs),
      '7d': computeWindowSummary(store, '7d', sourceFilter, nowTs),
      '30d': computeWindowSummary(store, '30d', sourceFilter, nowTs),
      all: computeWindowSummary(store, 'all', sourceFilter, nowTs)
    },
    bySource,
    byModel,
    dailySeries,
    last30Days,
    hourlyToday: hourlySeries,
    recentTurns,
    meta: {
      totalStoredEvents: effective.storedEventCount,
      effectiveEvents: store.events.length,
      archivedTurns: store.archived.totals.turns,
      maxEvents: getMaxEvents(),
      firstEventAt,
      lastEventAt,
      telemetry: effective.telemetryMeta
    }
  };
}

function filterEvents(store, options = {}) {
  const range = normalizeRange(options.range || 'all');
  const sourceFilter = normalizeSourceFilter(options.source || 'all');
  const nowTs = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const dateSet =
    range === 'today'
      ? new Set([toLocalDateKey(nowTs)])
      : range === '7d'
        ? new Set(buildRecentDateKeys(7, nowTs))
        : range === '30d'
          ? new Set(buildRecentDateKeys(30, nowTs))
          : null;

  return store.events
    .filter(rec => {
      if (sourceFilter !== 'all' && rec.source !== sourceFilter) return false;
      if (dateSet && !dateSet.has(rec.date || toLocalDateKey(rec.ts))) return false;
      return true;
    })
    .sort((a, b) => b.ts - a.ts);
}

function listEvents(options = {}) {
  const effective = loadEffectiveStore(options);
  const matched = filterEvents(effective.store, options);
  const offset = Math.max(0, Number.parseInt(options.offset || 0, 10) || 0);
  const limit = Math.max(1, Math.min(500, Number.parseInt(options.limit || 50, 10) || 50));
  return {
    total: matched.length,
    offset,
    limit,
    events: matched.slice(offset, offset + limit)
  };
}

function exportJson(options = {}) {
  const range = normalizeRange(options.range || 'all');
  const sourceFilter = normalizeSourceFilter(options.source || 'all');
  const nowTs = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const effective = loadEffectiveStore(options);
  const store = effective.store;
  const events = filterEvents(store, { range, source: sourceFilter, now: nowTs });
  return {
    version: 1,
    app: 'antigravity-enhancement-suite',
    exportedAt: new Date(nowTs).toISOString(),
    filter: { range, source: sourceFilter },
    summary: getSummary({ ...options, range, source: sourceFilter, now: nowTs, _effective: effective }),
    events,
    archived: range === 'all' && sourceFilter === 'all' ? store.archived : undefined
  };
}

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  let str = String(val);
  // 防止 Excel CSV 公式注入（=, +, -, @, Tab, CR）
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_HEADERS = Object.freeze([
  'turnId',
  'timestamp',
  'date',
  'source',
  'calibration',
  'modelName',
  'modelId',
  'protocol',
  'inputTokens',
  'freshInputTokens',
  'outputTokens',
  'cacheReadTokens',
  'cacheWriteTokens',
  'cacheableInputTokens',
  'cacheHitRate',
  'thinkingTokens',
  'totalTokens',
  'realTotalTokens',
  'tokPerSec',
  'peakTokPerSec',
  'ttftMs',
  'activeMs',
  'wallMs',
  'conversationId',
  'speedMode',
  'speedGenerationMs',
  'speedOutputTokens'
]);

function exportCsv(options = {}) {
  const range = normalizeRange(options.range || 'all');
  const sourceFilter = normalizeSourceFilter(options.source || 'all');
  const nowTs = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
  const effective = loadEffectiveStore(options);
  const events = filterEvents(effective.store, { range, source: sourceFilter, now: nowTs });

  const lines = [CSV_HEADERS.join(',')];
  for (const rec of events) {
    lines.push([
      escapeCsvCell(rec.turnId),
      escapeCsvCell(new Date(rec.ts).toISOString()),
      escapeCsvCell(rec.date || toLocalDateKey(rec.ts)),
      escapeCsvCell(rec.source),
      escapeCsvCell(rec.calibrated ? 'calibrated' : 'estimated'),
      escapeCsvCell(rec.modelName),
      escapeCsvCell(rec.modelId),
      escapeCsvCell(rec.protocol),
      rec.inputTokens,
      rec.freshInputTokens,
      rec.outputTokens,
      rec.cacheReadTokens || 0,
      rec.cacheWriteTokens || 0,
      rec.cacheableInputTokens ?? '',
      rec.cacheHitRate ?? '',
      rec.thinkingTokens || 0,
      rec.totalTokens,
      rec.realTotalTokens ?? rec.totalTokens,
      rec.tokPerSec ?? '',
      rec.peakTokPerSec ?? '',
      rec.ttftMs ?? '',
      rec.activeMs ?? '',
      rec.wallMs ?? '',
      escapeCsvCell(rec.conversationId),
      escapeCsvCell(rec.speedMode),
      rec.speedGenerationMs ?? '',
      rec.speedOutputTokens || 0
    ].join(','));
  }

  // 添加 UTF-8 BOM 以确保 Windows Excel 直接打开中文不乱码
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function importData(payload, options = {}) {
  let parsed = payload;
  if (typeof payload === 'string') {
    parsed = JSON.parse(payload.replace(/^\uFEFF/, ''));
  }
  const mode = options.mode === 'replace' ? 'replace' : 'merge';

  let incomingEvents = [];
  let incomingArchived = null;
  if (Array.isArray(parsed)) {
    incomingEvents = parsed;
  } else if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.events)) incomingEvents = parsed.events;
    else if (Array.isArray(parsed.turns)) incomingEvents = parsed.turns;
    else if (!parsed.archived) throw new Error('导入 JSON 缺少合法的 events 数组');
    if (parsed.archived && typeof parsed.archived === 'object') {
      incomingArchived = sanitizeArchived(parsed.archived);
    }
  } else {
    throw new Error('无效的导入数据格式');
  }

  if (incomingEvents.length > MAX_IMPORT_BATCH) {
    throw new Error(`单次导入不能超过 ${MAX_IMPORT_BATCH} 条记录`);
  }

  const store = mode === 'replace'
    ? { version: 1, updatedAt: Date.now(), events: [], archived: incomingArchived || createEmptyArchived() }
    : readStore();

  let imported = 0;
  let deduplicated = 0;
  let upgraded = 0;
  let skipped = 0;

  for (const rawItem of incomingEvents) {
    try {
      const res = upsertEventInStore(store, rawItem);
      if (!res.deduplicated) imported++;
      else {
        deduplicated++;
        if (res.upgraded) upgraded++;
      }
    } catch {
      skipped++;
    }
  }

  // merge 模式下仅当目标原先无归档且导入包携带归档时才吸收，避免重复累加同一备份
  if (mode === 'merge' && incomingArchived && store.archived.totals.turns === 0 && incomingArchived.totals.turns > 0) {
    store.archived = incomingArchived;
  }

  const trimmed = enforceEventCap(store);
  writeStore(store);

  return {
    mode,
    imported,
    deduplicated,
    upgraded,
    skipped,
    trimmed,
    summary: getSummary({ range: options.range || '30d', source: options.source || 'all' })
  };
}

function resetStats(options = {}) {
  const sourceFilter = normalizeSourceFilter(options.source || 'all');
  if (sourceFilter === 'all') {
    writeStore({
      version: 1,
      updatedAt: Date.now(),
      events: [],
      archived: createEmptyArchived()
    });
    return getSummary({ range: options.range || '30d', source: 'all' });
  }

  const store = readStore();
  store.events = store.events.filter(rec => rec.source !== sourceFilter);

  // 同步清理归档中指定来源的数据，并重算归档汇总
  if (store.archived?.bySource?.[sourceFilter]) {
    store.archived.bySource[sourceFilter] = createEmptyBucket();
    const nextTotals = createEmptyBucket();
    for (const src of VALID_SOURCES) {
      mergeBuckets(nextTotals, store.archived.bySource[src]);
    }
    store.archived.totals = nextTotals;
  }
  if (store.archived?.byModel) {
    for (const [mKey, mEntry] of Object.entries(store.archived.byModel)) {
      if (mEntry.bySource?.[sourceFilter]) {
        delete mEntry.bySource[sourceFilter];
        mEntry.sources = (mEntry.sources || []).filter(s => s !== sourceFilter);
        const rebuilt = createEmptyBucket();
        for (const sb of Object.values(mEntry.bySource)) mergeBuckets(rebuilt, sb);
        Object.assign(mEntry, rebuilt);
        if (mEntry.turns <= 0) delete store.archived.byModel[mKey];
      }
    }
  }
  if (store.archived?.byDate) {
    for (const [dk, dEntry] of Object.entries(store.archived.byDate)) {
      if (dEntry.bySource?.[sourceFilter]) {
        delete dEntry.bySource[sourceFilter];
        const rebuilt = createEmptyBucket();
        for (const sb of Object.values(dEntry.bySource)) mergeBuckets(rebuilt, sb);
        dEntry.all = rebuilt;
        if (rebuilt.turns <= 0) delete store.archived.byDate[dk];
      }
    }
  }

  writeStore(store);
  return getSummary({ range: options.range || '30d', source: options.source || 'all' });
}

module.exports = {
  root,
  DEFAULT_MAX_EVENTS,
  VALID_SOURCES,
  VALID_RANGES,
  CSV_HEADERS,
  getFile,
  getMaxEvents,
  normalizeSource,
  normalizeRange,
  normalizeUsage,
  sanitizeTurn,
  readStore,
  recordTurn,
  recordBatch,
  getSummary,
  queryStats: getSummary,
  listEvents,
  exportJson,
  exportCsv,
  importData,
  resetStats
};
