'use strict';

/**
 * Antigravity 本地会话数据库（SQLite + Protobuf + transcript.jsonl）只读精确用量解析器
 * ------------------------------------------------------------------------------------
 * 借鉴 jlcodes99/cockpit-tools 的 Antigravity 本地用量统计架构：
 * 1. 严格只读访问 `~/.gemini/antigravity/conversations/*.db`（SQLite readOnly + query_only），
 *    零写入、零锁冲突、零修改官方数据目录，支持 WAL 增量感知指纹缓存；
 * 2. 零外部依赖原生 BigInt Protobuf 线协议解码器，直接提取 `steps (step_type = 15)`
 *    与 `gen_metadata` 中的 API 实测 Usage（新鲜输入 / 缓存读 / 缓存写 / 回答输出 / 思考 Token）、
 *    真实模型枚举、`response_model`、首字耗时（TTFT）与流式输出耗时；
 * 3. 严格执行零重复计数不变量：
 *      responseOutput = f10 ?? max(0, f3 - thinking)
 *      inputTokens    = freshInput (f2) + cacheRead (f5) + cacheWrite (f4)
 *      outputTokens   = responseOutput + thinking (f9)
 *      totalTokens    = inputTokens + outputTokens
 *    且自动过滤负数 varint（two's complement int32/int64 > INT64_MAX -> 0）；
 * 4. 当某会话仅有 `brain/<id>/.system_generated/logs/transcript.jsonl` 或 Node 运行时不支持
 *    `node:sqlite` 时，自动无感降级解析 `transcript.jsonl` 的 `PLANNER_RESPONSE` 行。
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const CACHE_VERSION = 1;
const MEM_CACHE_TTL_MS = 3000;
const MAX_POSITIVE_INT64 = 0x7fffffffffffffffn;
const MAX_TOKEN_VALUE = 1e11;
const MAX_REASONABLE_DURATION_MS = 3600000;
// Match the usage dashboard's conservative eligibility rules while allowing
// genuinely fast local models. Short or buffered bursts are still rejected by
// the duration and rate checks below.
const MAX_REASONABLE_SPEED = 10000;
const MIN_SPEED_STREAM_MS = 100;
const MIN_SPEED_RESPONSE_TOKENS = 100;

let _sqliteLoaded = false;
let _DatabaseSync = null;

function getDatabaseSync() {
  if (!_sqliteLoaded) {
    _sqliteLoaded = true;
    try {
      const mod = require('node:sqlite');
      if (mod && typeof mod.DatabaseSync === 'function') {
        _DatabaseSync = mod.DatabaseSync;
      }
    } catch {
      _DatabaseSync = null;
    }
  }
  return _DatabaseSync;
}

// ============================================================================
// 1. 规范化模型映射表（同步 cockpit-tools models.rs + 常见中文 UI 名称归一化）
// ============================================================================

const BUILTIN_ENUM_MODEL_MAP = Object.freeze({
  '246': 'gemini-2.5-pro',
  '327': 'gemini-2.5-pro',
  '331': 'gemini-2.5-pro',
  '281': 'claude-sonnet-4',
  '282': 'claude-sonnet-4',
  '290': 'claude-opus-4',
  '291': 'claude-opus-4',
  '312': 'gemini-2.5-flash',
  '313': 'gemini-2.5-flash',
  '329': 'gemini-2.5-flash',
  '332': 'gemini-2.5-flash',
  '330': 'gemini-2.5-flash-lite',
  '333': 'claude-sonnet-4-5-thinking',
  '334': 'claude-sonnet-4-5-thinking',
  '340': 'claude-haiku-4-5',
  '341': 'claude-haiku-4-5',
  '342': 'gpt-oss-120b-medium',
  MODEL_OPENAI_GPT_OSS_120B_MEDIUM: 'gpt-oss-120b-medium',
  '1007': 'gemini-3-pro-high',
  MODEL_PLACEHOLDER_M7: 'gemini-3-pro-high',
  '1008': 'gemini-3-pro-low',
  MODEL_PLACEHOLDER_M8: 'gemini-3-pro-low',
  '1012': 'claude-opus-4-5-thinking',
  MODEL_PLACEHOLDER_M12: 'claude-opus-4-5-thinking',
  '1018': 'gemini-3-flash',
  MODEL_PLACEHOLDER_M18: 'gemini-3-flash',
  '1026': 'claude-opus-4-6-thinking',
  MODEL_PLACEHOLDER_M26: 'claude-opus-4-6-thinking',
  '1035': 'claude-sonnet-4-6-thinking',
  MODEL_PLACEHOLDER_M35: 'claude-sonnet-4-6-thinking',
  '1036': 'gemini-3.1-pro-low',
  MODEL_PLACEHOLDER_M36: 'gemini-3.1-pro-low',
  '1037': 'gemini-3.1-pro-high',
  MODEL_PLACEHOLDER_M37: 'gemini-3.1-pro-high',
  '1318': 'gemini-3.8-flash-high',
  '1319': 'gemini-3.8-flash-high',
  '1320': 'gemini-3.8-flash-high',
  MODEL_PLACEHOLDER_M318: 'gemini-3.8-flash-high',
  MODEL_PLACEHOLDER_M319: 'gemini-3.8-flash-high',
  MODEL_PLACEHOLDER_M320: 'gemini-3.8-flash-high',
  '1322': 'gemini-3.8-flash-tiered',
  MODEL_PLACEHOLDER_M322: 'gemini-3.8-flash-tiered',
  '1400': 'claude-opus-5-5-low',
  MODEL_PLACEHOLDER_M400: 'claude-opus-5-5-low',
  '1401': 'claude-opus-5-5-medium',
  MODEL_PLACEHOLDER_M401: 'claude-opus-5-5-medium',
  '1402': 'claude-opus-5-5-high',
  MODEL_PLACEHOLDER_M402: 'claude-opus-5-5-high',
  '1403': 'claude-sonnet-5-5-low',
  MODEL_PLACEHOLDER_M403: 'claude-sonnet-5-5-low',
  '1404': 'claude-sonnet-5-5-medium',
  MODEL_PLACEHOLDER_M404: 'claude-sonnet-5-5-medium',
  '1405': 'claude-sonnet-5-5-high',
  MODEL_PLACEHOLDER_M405: 'claude-sonnet-5-5-high',
  '1417': 'gemini-4-argon-high',
  MODEL_PLACEHOLDER_M417: 'gemini-4-argon-high',
  '1418': 'gemini-4-argon-medium',
  MODEL_PLACEHOLDER_M418: 'gemini-4-argon-medium',
  '1419': 'gemini-4-argon-low',
  MODEL_PLACEHOLDER_M419: 'gemini-4-argon-low',
  '1427': 'gemini-4-carbon-high',
  '1670': 'gemini-4-carbon-high',
  MODEL_PLACEHOLDER_M427: 'gemini-4-carbon-high',
  MODEL_PLACEHOLDER_M670: 'gemini-4-carbon-high',
  '1437': 'gemini-4-neon-high',
  MODEL_PLACEHOLDER_M437: 'gemini-4-neon-high',
  '1438': 'gemini-4-neon-medium',
  MODEL_PLACEHOLDER_M438: 'gemini-4-neon-medium',
  '1532': 'gemini-4-neon-high',
  MODEL_PLACEHOLDER_M532: 'gemini-4-neon-high',
  '1533': 'gemini-4-neon-medium',
  MODEL_PLACEHOLDER_M533: 'gemini-4-neon-medium',
  '1534': 'gemini-4-neon-low',
  MODEL_PLACEHOLDER_M534: 'gemini-4-neon-low',
  '1535': 'gemini-4-neon-xhigh',
  MODEL_PLACEHOLDER_M535: 'gemini-4-neon-xhigh',
  '1525': 'gemini-4-hydrogen-high',
  '1530': 'gemini-4-hydrogen-high',
  MODEL_PLACEHOLDER_M525: 'gemini-4-hydrogen-high',
  MODEL_PLACEHOLDER_M530: 'gemini-4-hydrogen-high',
  '1526': 'gemini-4-hydrogen-medium',
  MODEL_PLACEHOLDER_M526: 'gemini-4-hydrogen-medium',
  '1527': 'gemini-4-hydrogen-low',
  MODEL_PLACEHOLDER_M527: 'gemini-4-hydrogen-low',
  '1528': 'gemini-4-hydrogen',
  '1578': 'gemini-4-hydrogen',
  MODEL_PLACEHOLDER_M528: 'gemini-4-hydrogen',
  MODEL_PLACEHOLDER_M578: 'gemini-4-hydrogen',
  '1531': 'gemini-4-hydrogen-xhigh',
  MODEL_PLACEHOLDER_M531: 'gemini-4-hydrogen-xhigh',
  '1667': 'gemini-pro-orchestrator',
  MODEL_PLACEHOLDER_M667: 'gemini-pro-orchestrator',
  '1668': 'gemini-argon-orchestrator',
  '1681': 'gemini-argon-orchestrator',
  MODEL_PLACEHOLDER_M668: 'gemini-argon-orchestrator',
  MODEL_PLACEHOLDER_M681: 'gemini-argon-orchestrator',
  '1669': 'gemini-flash-worker-agy',
  MODEL_PLACEHOLDER_M669: 'gemini-flash-worker-agy',
});

const RESPONSE_MODEL_MAP = Object.freeze({
  'gemini-3.8-flash': 'gemini-3.8-flash-high',
  'gemini-3.8-flash-n': 'gemini-3.8-flash-high',
  'gemini-3.8-flash-control': 'gemini-3.8-flash-high',
  'gemini-3.8-flash-tiered': 'gemini-3.8-flash-tiered',
  'gemini-4-argon': 'gemini-4-argon-high',
  'gemini-4-carbon': 'gemini-4-carbon-high',
  'gemini-4-neon-extra-high': 'gemini-4-neon-xhigh',
  'gemini-4-neon-tiered-xhigh': 'gemini-4-neon-xhigh',
  'gemini 4 neon extra high': 'gemini-4-neon-xhigh',
  'gemini 4 neon (extra high)': 'gemini-4-neon-xhigh',
  'gemini 4 neon (xhigh)': 'gemini-4-neon-xhigh',
  'gemini 4 neon极高': 'gemini-4-neon-xhigh',
  'gemini 4 neon 极高': 'gemini-4-neon-xhigh',
  'gemini-4-neon-high': 'gemini-4-neon-high',
  'gemini 4 neon high': 'gemini-4-neon-high',
  'gemini 4 neon (high)': 'gemini-4-neon-high',
  'gemini 4 neon高': 'gemini-4-neon-high',
  'gemini 4 neon 高': 'gemini-4-neon-high',
  'gemini-4-hydrogen-extra-high': 'gemini-4-hydrogen-xhigh',
  'gemini-4-hydrogen-tiered-xhigh': 'gemini-4-hydrogen-xhigh',
  'gemini 4 hydrogen extra high': 'gemini-4-hydrogen-xhigh',
  'gemini 4 hydrogen (extra high)': 'gemini-4-hydrogen-xhigh',
  'gemini 4 hydrogen (xhigh)': 'gemini-4-hydrogen-xhigh',
  'gemini-4-hydrogen-tiered-high': 'gemini-4-hydrogen-high',
  'gemini 4 hydrogen high': 'gemini-4-hydrogen-high',
  'gemini 4 hydrogen (high)': 'gemini-4-hydrogen-high',
  'claude-opus-5-5-medium': 'claude-opus-5-5-medium',
  'claude-opus-5-5-high': 'claude-opus-5-5-high',
  'orchestrator extra high': 'orchestrator-xhigh',
  'orchestrator (extra high)': 'orchestrator-xhigh',
  '编排器极高': 'orchestrator-xhigh',
  '编排器 极高': 'orchestrator-xhigh',
  'orchestrator high': 'orchestrator-high',
  'orchestrator (high)': 'orchestrator-high',
  '编排器高': 'orchestrator-high',
});

const DISPLAY_NAME_OVERRIDES = Object.freeze({
  'gemini-3.8-flash-high': 'Gemini 3.8 Flash (High)',
  'gemini-3.8-flash-tiered': 'Gemini 3.8 Flash (Tiered)',
  'gemini-4-argon-high': 'Gemini 4 Argon (High)',
  'gemini-4-carbon-high': 'Gemini 4 Carbon (High)',
  'gemini-4-neon-xhigh': 'Gemini 4 Neon (Extra High)',
  'gemini-4-hydrogen-xhigh': 'Gemini 4 Hydrogen (Extra High)',
  'claude-opus-5-5-high': 'Claude Opus 5.5 (High)',
  'claude-opus-5-5-medium': 'Claude Opus 5.5 (Medium)',
  'gpt-oss-120b-medium': 'GPT-OSS 120B (Medium)',
  'orchestrator-xhigh': 'Orchestrator (Extra High)',
  'orchestrator-high': 'Orchestrator (High)',
});

function lookupBuiltinEnumModel(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) return null;
  if (Object.prototype.hasOwnProperty.call(BUILTIN_ENUM_MODEL_MAP, key)) {
    return BUILTIN_ENUM_MODEL_MAP[key];
  }
  const upper = key.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(BUILTIN_ENUM_MODEL_MAP, upper)) {
    return BUILTIN_ENUM_MODEL_MAP[upper];
  }
  return null;
}

function lookupResponseModel(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return null;
  if (Object.prototype.hasOwnProperty.call(RESPONSE_MODEL_MAP, key)) {
    return RESPONSE_MODEL_MAP[key];
  }
  return null;
}

function isPlaceholderOrNumeric(s) {
  const t = String(s || '').trim();
  if (!t) return true;
  const upper = t.toUpperCase();
  if (upper === 'UNKNOWN' || upper.startsWith('MODEL_PLACEHOLDER_')) return true;
  return /^\d+$/.test(t);
}

function canonicalizeModelId(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const resp = lookupResponseModel(trimmed);
  if (resp) return resp;
  const builtin = lookupBuiltinEnumModel(trimmed);
  if (builtin) return builtin;
  return trimmed.toLowerCase();
}

function fallbackEnumSlug(rawEnum) {
  const trimmed = String(rawEnum || '').trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num) && num >= 1000) return `model-m${num - 1000}`;
    if (Number.isFinite(num) && num > 0) return `model-${num}`;
    return null;
  }
  const upper = trimmed.toUpperCase();
  if (upper.startsWith('MODEL_PLACEHOLDER_M')) {
    const suffix = upper.slice('MODEL_PLACEHOLDER_M'.length);
    if (suffix && /^[A-Z0-9]+$/.test(suffix)) {
      return `model-m${suffix.toLowerCase()}`;
    }
  }
  if (upper.startsWith('MODEL_PLACEHOLDER_')) {
    const suffix = upper
      .slice('MODEL_PLACEHOLDER_'.length)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (suffix) return `model-${suffix}`;
  }
  return null;
}

function formatModelDisplayName(modelId) {
  const trimmed = String(modelId || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown') return 'Unknown Model';
  const lower = trimmed.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(DISPLAY_NAME_OVERRIDES, lower)) {
    return DISPLAY_NAME_OVERRIDES[lower];
  }

  // 如果原本已经包含空格或中文（如自定义中转模型显示名），直接保留原样
  if (/[\s\u4e00-\u9fff]/.test(trimmed)) return trimmed;

  const parts = trimmed.split('-').filter(Boolean);
  if (!parts.length) return 'Unknown Model';

  let bodyParts = parts;
  let tierSuffix = null;
  if (parts.length >= 2) {
    const last = parts[parts.length - 1].toLowerCase();
    const tierMap = {
      high: '(High)',
      medium: '(Medium)',
      low: '(Low)',
      tiered: '(Tiered)',
      xhigh: '(Extra High)',
      minimal: '(Minimal)',
    };
    if (Object.prototype.hasOwnProperty.call(tierMap, last)) {
      bodyParts = parts.slice(0, -1);
      tierSuffix = tierMap[last];
    }
  }

  const formattedTokens = [];
  for (let i = 0; i < bodyParts.length; ) {
    const tok = bodyParts[i];
    const l = tok.toLowerCase();
    if (/^\d+$/.test(tok) && i + 1 < bodyParts.length && /^\d+$/.test(bodyParts[i + 1])) {
      formattedTokens.push(`${tok}.${bodyParts[i + 1]}`);
      i += 2;
      continue;
    }
    if (l === 'gpt' || l === 'oss' || l === 'ai' || l === 'llm') {
      formattedTokens.push(l.toUpperCase());
    } else if (/^m\d+$/.test(l) || /^\d+b$/.test(l)) {
      formattedTokens.push(l.toUpperCase());
    } else {
      formattedTokens.push(tok.charAt(0).toUpperCase() + tok.slice(1));
    }
    i += 1;
  }

  let out = formattedTokens.join(' ');
  if (tierSuffix) out = out ? `${out} ${tierSuffix}` : tierSuffix;
  return out || trimmed;
}

function resolveApiProtocol(rawProvider, modelId) {
  const raw = String(rawProvider || '').trim().toUpperCase();
  if (raw === '24' || raw === 'API_PROVIDER_GOOGLE_GEMINI') return 'gemini';
  if (raw === '26' || raw === 'API_PROVIDER_ANTHROPIC_VERTEX' || raw === 'API_PROVIDER_ANTHROPIC') return 'anthropic';
  if (raw === 'API_PROVIDER_OPENAI') return 'openai';
  const lower = String(modelId || '').toLowerCase();
  if (lower.startsWith('gemini-') || lower.includes('orchestrator')) return 'gemini';
  if (lower.startsWith('claude-')) return 'anthropic';
  if (lower.startsWith('gpt-')) return 'openai';
  return 'antigravity';
}

function resolveModelInfo({ friendlyModel, rawModelEnum, responseModel, rawApiProvider } = {}) {
  const friendlyTrimmed = String(friendlyModel || '').trim();
  const rawEnumTrimmed = String(rawModelEnum || '').trim();
  const respTrimmed = String(responseModel || '').trim();

  const effectiveRawEnum =
    rawEnumTrimmed || (friendlyTrimmed && isPlaceholderOrNumeric(friendlyTrimmed) ? friendlyTrimmed : '');

  let modelId = 'unknown';
  if (friendlyTrimmed && !isPlaceholderOrNumeric(friendlyTrimmed)) {
    modelId = canonicalizeModelId(friendlyTrimmed);
  } else if (effectiveRawEnum && lookupBuiltinEnumModel(effectiveRawEnum)) {
    modelId = lookupBuiltinEnumModel(effectiveRawEnum);
  } else if (respTrimmed) {
    const mappedResp = lookupResponseModel(respTrimmed);
    if (mappedResp) {
      modelId = mappedResp;
    } else if (!isPlaceholderOrNumeric(respTrimmed)) {
      modelId = canonicalizeModelId(respTrimmed);
    } else {
      modelId = fallbackEnumSlug(effectiveRawEnum) || 'unknown';
    }
  } else if (effectiveRawEnum) {
    modelId = fallbackEnumSlug(effectiveRawEnum) || 'unknown';
  }

  return {
    modelId,
    modelName: formatModelDisplayName(modelId),
    protocol: resolveApiProtocol(rawApiProvider, modelId),
  };
}

/**
 * 归一化 DOM / 历史事件里的翻译模型名，消除如「Gemini 4 Neon极高」与「Gemini 4 Neon Extra High」拆榜
 */
function canonicalizeDisplayAlias(modelName, modelId) {
  const idMapped = lookupResponseModel(modelId) || lookupBuiltinEnumModel(modelId);
  if (idMapped) {
    return { modelId: idMapped, modelName: formatModelDisplayName(idMapped) };
  }
  const nameMapped = lookupResponseModel(modelName) || lookupBuiltinEnumModel(modelName);
  if (nameMapped) {
    return { modelId: modelId || nameMapped, modelName: formatModelDisplayName(nameMapped) };
  }
  return null;
}

// ============================================================================
// 2. 零依赖 Protobuf 线协议解码器（1:1 复刻 cockpit-tools protobuf.rs）
// ============================================================================

function readVarint(buf, startPos) {
  let result = 0n;
  let shift = 0n;
  let pos = startPos;
  const len = buf.length;
  while (pos < len && shift < 64n) {
    const byte = buf[pos++];
    result |= BigInt(byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) {
      return { value: result, nextPos: pos };
    }
    shift += 7n;
  }
  // 容忍 10 字节负数 int32/int64 的最后一个符号位字节（shift === 63n 时已处理完 70 位）
  if (pos < len && shift === 63n) {
    const byte = buf[pos++];
    result |= BigInt(byte & 0x01) << 63n;
    if ((byte & 0x80) === 0) {
      return { value: result, nextPos: pos };
    }
  }
  return null;
}

function varintToTokenCount(val) {
  if (val > MAX_POSITIVE_INT64) return 0;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.round(n), MAX_TOKEN_VALUE);
}

function varintToSignedBigInt(val) {
  if (val > MAX_POSITIVE_INT64) {
    return val - (1n << 64n);
  }
  return val;
}

function readBytesField(buf, startPos) {
  const lenRes = readVarint(buf, startPos);
  if (!lenRes) return null;
  if (lenRes.value > 0x7fffffffn) return null;
  const byteLen = Number(lenRes.value);
  const endPos = lenRes.nextPos + byteLen;
  if (endPos > buf.length) return null;
  return {
    slice: buf.subarray(lenRes.nextPos, endPos),
    nextPos: endPos,
  };
}

function skipWireField(buf, pos, wireType) {
  if (wireType === 0) {
    const r = readVarint(buf, pos);
    return r ? r.nextPos : null;
  }
  if (wireType === 1) {
    return pos + 8 <= buf.length ? pos + 8 : null;
  }
  if (wireType === 2) {
    const r = readBytesField(buf, pos);
    return r ? r.nextPos : null;
  }
  if (wireType === 5) {
    return pos + 4 <= buf.length ? pos + 4 : null;
  }
  return null;
}

function parseTimestampMs(buf) {
  if (!buf || !buf.length) return null;
  let pos = 0;
  let secs = 0;
  let nanos = 0;
  while (pos < buf.length) {
    const tagRes = readVarint(buf, pos);
    if (!tagRes) break;
    pos = tagRes.nextPos;
    const fieldNum = Number(tagRes.value >> 3n);
    const wireType = Number(tagRes.value & 7n);
    if (wireType === 0) {
      const valRes = readVarint(buf, pos);
      if (!valRes) break;
      pos = valRes.nextPos;
      if (fieldNum === 1) secs = Number(varintToSignedBigInt(valRes.value));
      else if (fieldNum === 2) nanos = Number(varintToSignedBigInt(valRes.value));
    } else {
      const next = skipWireField(buf, pos, wireType);
      if (next === null) break;
      pos = next;
    }
  }
  if (secs <= 946684800 || secs > 4102444800) return null;
  return secs * 1000 + Math.floor(Math.max(0, nanos) / 1e6);
}

function parseDurationMs(buf) {
  if (!buf || !buf.length) return null;
  let pos = 0;
  let secs = 0;
  let nanos = 0;
  let seen = false;
  while (pos < buf.length) {
    const tagRes = readVarint(buf, pos);
    if (!tagRes) break;
    pos = tagRes.nextPos;
    const fieldNum = Number(tagRes.value >> 3n);
    const wireType = Number(tagRes.value & 7n);
    if (wireType === 0) {
      const valRes = readVarint(buf, pos);
      if (!valRes) break;
      pos = valRes.nextPos;
      if (fieldNum === 1) {
        secs = Number(varintToSignedBigInt(valRes.value));
        seen = true;
      } else if (fieldNum === 2) {
        nanos = Number(varintToSignedBigInt(valRes.value));
        seen = true;
      }
    } else {
      const next = skipWireField(buf, pos, wireType);
      if (next === null) break;
      pos = next;
    }
  }
  if (!seen) return null;
  const ms = secs * 1000 + nanos / 1e6;
  if (!Number.isFinite(ms) || ms < 0 || ms > MAX_REASONABLE_DURATION_MS) return null;
  return ms;
}

function tryParseUsageProto(buf) {
  if (!buf || !buf.length) return null;
  let pos = 0;
  let modelEnum = null;
  let freshInput = 0;
  let rawCombinedOutput = 0;
  let cacheWrite = 0;
  let cacheRead = 0;
  let apiProvider = null;
  let messageId = '';
  let thinking = 0;
  let hasResponseOutput = false;
  let responseOutputField = 0;
  let hasAnyUsageField = false;

  while (pos < buf.length) {
    const tagRes = readVarint(buf, pos);
    if (!tagRes) return null;
    pos = tagRes.nextPos;
    const fieldNum = Number(tagRes.value >> 3n);
    const wireType = Number(tagRes.value & 7n);

    if (wireType === 0) {
      const valRes = readVarint(buf, pos);
      if (!valRes) return null;
      pos = valRes.nextPos;
      switch (fieldNum) {
        case 1:
          if (valRes.value > 0n && valRes.value <= MAX_POSITIVE_INT64) {
            modelEnum = Number(valRes.value);
          }
          break;
        case 2:
          freshInput = varintToTokenCount(valRes.value);
          hasAnyUsageField = true;
          break;
        case 3:
          rawCombinedOutput = varintToTokenCount(valRes.value);
          hasAnyUsageField = true;
          break;
        case 4:
          cacheWrite = varintToTokenCount(valRes.value);
          hasAnyUsageField = true;
          break;
        case 5:
          cacheRead = varintToTokenCount(valRes.value);
          hasAnyUsageField = true;
          break;
        case 6:
          if (valRes.value > 0n && valRes.value <= MAX_POSITIVE_INT64) {
            apiProvider = Number(valRes.value);
          }
          break;
        case 9:
          thinking = varintToTokenCount(valRes.value);
          hasAnyUsageField = true;
          break;
        case 10:
          responseOutputField = varintToTokenCount(valRes.value);
          hasResponseOutput = true;
          hasAnyUsageField = true;
          break;
        default:
          break;
      }
    } else if (wireType === 2) {
      const bytesRes = readBytesField(buf, pos);
      if (!bytesRes) return null;
      pos = bytesRes.nextPos;
      if (fieldNum === 7) {
        const s = bytesRes.slice.toString('utf8').trim();
        if (s && s.length <= 128) messageId = s;
      }
    } else {
      const next = skipWireField(buf, pos, wireType);
      if (next === null) return null;
      pos = next;
    }
  }

  if (!hasAnyUsageField) return null;

  // 零重复计数不变量：f3 包含 thinking + responseOutput，若 f10 显式给出则以 f10 为准
  const responseOutput = hasResponseOutput
    ? responseOutputField
    : Math.max(0, rawCombinedOutput - thinking);

  const inputTokens = Math.min(MAX_TOKEN_VALUE, freshInput + cacheRead + cacheWrite);
  const outputTokens = Math.min(MAX_TOKEN_VALUE, responseOutput + thinking);
  const totalTokens = Math.min(MAX_TOKEN_VALUE, inputTokens + outputTokens);

  if (totalTokens <= 0) return null;

  return {
    modelEnum,
    apiProvider,
    messageId,
    freshInputTokens: freshInput,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    thinkingTokens: thinking,
    responseOutputTokens: responseOutput,
    inputTokens,
    outputTokens,
    totalTokens,
  };
}

function parseStepMetadataProto(buf) {
  const out = {
    timestampMs: null,
    usage: null,
    fallbackModelEnum: null,
  };
  if (!buf || !buf.length) return out;
  let pos = 0;
  while (pos < buf.length) {
    const tagRes = readVarint(buf, pos);
    if (!tagRes) break;
    pos = tagRes.nextPos;
    const fieldNum = Number(tagRes.value >> 3n);
    const wireType = Number(tagRes.value & 7n);

    if (fieldNum === 1 && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      out.timestampMs = parseTimestampMs(b.slice);
    } else if (fieldNum === 9 && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      out.usage = tryParseUsageProto(b.slice);
    } else if (fieldNum === 11 && wireType === 0) {
      const v = readVarint(buf, pos);
      if (!v) break;
      pos = v.nextPos;
      if (v.value > 0n && v.value <= MAX_POSITIVE_INT64) {
        out.fallbackModelEnum = Number(v.value);
      }
    } else {
      const next = skipWireField(buf, pos, wireType);
      if (next === null) break;
      pos = next;
    }
  }
  return out;
}

function parseKvEntry(buf) {
  let pos = 0;
  let key = '';
  let val = '';
  while (pos < buf.length) {
    const tagRes = readVarint(buf, pos);
    if (!tagRes) break;
    pos = tagRes.nextPos;
    const fieldNum = Number(tagRes.value >> 3n);
    const wireType = Number(tagRes.value & 7n);
    if ((fieldNum === 1 || fieldNum === 2) && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      const str = b.slice.toString('utf8').trim();
      if (fieldNum === 1) key = str;
      else val = str;
    } else {
      const next = skipWireField(buf, pos, wireType);
      if (next === null) break;
      pos = next;
    }
  }
  return { key, val };
}

function parseGenMetadataInner(buf) {
  const inner = {
    modelEnumNumeric: null,
    modelEnumPlaceholder: '',
    responseModel: '',
    usage: null,
    ttftMs: null,
    streamingDurationMs: null,
  };
  let pos = 0;
  while (pos < buf.length) {
    const tagRes = readVarint(buf, pos);
    if (!tagRes) break;
    pos = tagRes.nextPos;
    const fieldNum = Number(tagRes.value >> 3n);
    const wireType = Number(tagRes.value & 7n);

    if (fieldNum === 3 && wireType === 0) {
      const v = readVarint(buf, pos);
      if (!v) break;
      pos = v.nextPos;
      if (v.value > 0n && v.value <= MAX_POSITIVE_INT64) {
        inner.modelEnumNumeric = Number(v.value);
      }
    } else if (fieldNum === 4 && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      inner.usage = tryParseUsageProto(b.slice);
    } else if (fieldNum === 11 && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      inner.ttftMs = parseDurationMs(b.slice);
    } else if (fieldNum === 12 && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      inner.streamingDurationMs = parseDurationMs(b.slice);
    } else if (fieldNum === 19 && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      const s = b.slice.toString('utf8').trim();
      if (s && s.length <= 120) inner.responseModel = s;
    } else if (fieldNum === 20 && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      const kv = parseKvEntry(b.slice);
      if (kv.key === 'model_enum' && kv.val) {
        inner.modelEnumPlaceholder = kv.val;
      }
    } else {
      const next = skipWireField(buf, pos, wireType);
      if (next === null) break;
      pos = next;
    }
  }
  return inner;
}

function parseGenMetadataProto(buf) {
  const out = {
    stepIndices: [],
    modelEnumNumeric: null,
    modelEnumPlaceholder: '',
    responseModel: '',
    usage: null,
    ttftMs: null,
    streamingDurationMs: null,
  };
  if (!buf || !buf.length) return out;
  let pos = 0;
  while (pos < buf.length) {
    const tagRes = readVarint(buf, pos);
    if (!tagRes) break;
    pos = tagRes.nextPos;
    const fieldNum = Number(tagRes.value >> 3n);
    const wireType = Number(tagRes.value & 7n);

    if (fieldNum === 1 && wireType === 2) {
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      const inner = parseGenMetadataInner(b.slice);
      if (inner.modelEnumNumeric !== null) out.modelEnumNumeric = inner.modelEnumNumeric;
      if (inner.modelEnumPlaceholder) out.modelEnumPlaceholder = inner.modelEnumPlaceholder;
      if (inner.responseModel) out.responseModel = inner.responseModel;
      if (inner.usage) out.usage = inner.usage;
      if (inner.ttftMs !== null) out.ttftMs = inner.ttftMs;
      if (inner.streamingDurationMs !== null) out.streamingDurationMs = inner.streamingDurationMs;
    } else if (fieldNum === 2 && wireType === 2) {
      // packed repeated uint32/int32 step indices
      const b = readBytesField(buf, pos);
      if (!b) break;
      pos = b.nextPos;
      let p = 0;
      while (p < b.slice.length) {
        const v = readVarint(b.slice, p);
        if (!v) break;
        p = v.nextPos;
        if (v.value <= 0x7fffffffn) out.stepIndices.push(Number(v.value));
      }
    } else if (fieldNum === 2 && wireType === 0) {
      const v = readVarint(buf, pos);
      if (!v) break;
      pos = v.nextPos;
      if (v.value <= 0x7fffffffn) out.stepIndices.push(Number(v.value));
    } else {
      const next = skipWireField(buf, pos, wireType);
      if (next === null) break;
      pos = next;
    }
  }
  return out;
}

// ============================================================================
// 3. transcript.jsonl 解析与时间工具
// ============================================================================

function toLocalDateKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoOrNumTs(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    if (val > 946684800000 && val < 4102444800000) return Math.round(val);
    if (val > 946684800 && val < 4102444800) return Math.round(val * 1000);
    return null;
  }
  const s = String(val).trim();
  if (!s) return null;
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed) && parsed > 946684800000 && parsed < 4102444800000) {
    return Math.round(parsed);
  }
  return null;
}

function toOptNonNegInt(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(Math.round(n), MAX_TOKEN_VALUE);
}

function estimateOutputTokensFromText(obj) {
  let bytes = 0;
  for (const key of ['response', 'thinking', 'text', 'content', 'output']) {
    if (typeof obj[key] === 'string') {
      bytes += Buffer.byteLength(obj[key], 'utf8');
    }
  }
  if (Array.isArray(obj.tool_calls)) {
    for (const tc of obj.tool_calls) {
      if (tc && typeof tc === 'object') {
        bytes += Buffer.byteLength(JSON.stringify(tc), 'utf8');
      }
    }
  }
  if (bytes <= 0) return 0;
  return Math.max(1, Math.round(bytes / 4));
}

function parseTranscriptJsonl(filePath) {
  const byStep = new Map();
  let rawText = '';
  try {
    rawText = fs.readFileSync(filePath, 'utf8');
  } catch {
    return byStep;
  }
  if (!rawText) return byStep;

  const lines = rawText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.includes('PLANNER_RESPONSE')) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (!obj || obj.type !== 'PLANNER_RESPONSE') continue;

    const stepIndex = Number.isInteger(obj.step_index) && obj.step_index >= 0 ? obj.step_index : i;
    const ts = parseIsoOrNumTs(obj.created_at ?? obj.timestamp ?? obj.ts);
    const friendlyModel = typeof obj.model === 'string' ? obj.model.trim() : '';

    const u = obj.usage && typeof obj.usage === 'object' ? obj.usage : obj;
    const rawIn = toOptNonNegInt(u.input_tokens ?? u.inputTokens);
    const rawOut = toOptNonNegInt(u.output_tokens ?? u.outputTokens);
    const rawThink = toOptNonNegInt(u.thinking_tokens ?? u.thinkingTokens);
    const rawRespOut = toOptNonNegInt(u.response_output_tokens ?? u.responseOutputTokens);
    const rawCacheRead = toOptNonNegInt(u.cache_read_tokens ?? u.cacheReadTokens);
    const rawCacheWrite = toOptNonNegInt(u.cache_write_tokens ?? u.cacheWriteTokens);

    const hasExact =
      rawIn !== null ||
      rawOut !== null ||
      rawThink !== null ||
      rawRespOut !== null ||
      rawCacheRead !== null ||
      rawCacheWrite !== null;

    if (hasExact) {
      const freshInput = rawIn || 0;
      const cacheRead = rawCacheRead || 0;
      const cacheWrite = rawCacheWrite || 0;
      const thinking = rawThink || 0;
      const responseOutput =
        rawRespOut !== null
          ? rawRespOut
          : Math.max(0, (rawOut || 0) - (thinking > 0 && (rawOut || 0) >= thinking ? thinking : 0));

      const inputTokens = Math.min(MAX_TOKEN_VALUE, freshInput + cacheRead + cacheWrite);
      const outputTokens = Math.min(MAX_TOKEN_VALUE, responseOutput + thinking);
      const totalTokens = Math.min(MAX_TOKEN_VALUE, inputTokens + outputTokens);
      if (totalTokens > 0) {
        byStep.set(stepIndex, {
          stepIndex,
          ts,
          friendlyModel,
          calibrated: true,
          freshInputTokens: freshInput,
          cacheReadTokens: cacheRead,
          cacheWriteTokens: cacheWrite,
          thinkingTokens: thinking,
          responseOutputTokens: responseOutput,
          inputTokens,
          outputTokens,
          totalTokens,
        });
      }
    } else {
      const estOut = estimateOutputTokensFromText(obj);
      if (estOut > 0) {
        byStep.set(stepIndex, {
          stepIndex,
          ts,
          friendlyModel,
          calibrated: false,
          freshInputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          thinkingTokens: 0,
          responseOutputTokens: estOut,
          inputTokens: 0,
          outputTokens: estOut,
          totalTokens: estOut,
        });
      }
    }
  }
  return byStep;
}

function readSwarmModelHint(brainDir, convId) {
  try {
    const p = path.join(brainDir, convId, '.system_generated', 'swarm', 'members.json');
    if (!fs.existsSync(p)) return '';
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (Array.isArray(parsed)) {
      const coord = parsed.find(m => m && (m.name === 'coordinator' || m.is_coordinator)) || parsed[0];
      if (coord && typeof coord.model === 'string') return coord.model.trim();
    } else if (parsed && typeof parsed === 'object') {
      if (typeof parsed.model === 'string') return parsed.model.trim();
      if (Array.isArray(parsed.members) && parsed.members[0]?.model) {
        return String(parsed.members[0].model).trim();
      }
    }
  } catch {
    // 忽略损坏或不存在的 swarm 文件
  }
  return '';
}

// ============================================================================
// 4. 单会话 SQLite + transcript.jsonl 扫描与合并
// ============================================================================

function safeStat(filePath) {
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return null;
    return { size: st.size, mtimeMs: Math.round(st.mtimeMs) };
  } catch {
    return null;
  }
}

function computeSpeed(responseOutputTokens, streamingDurationMs) {
  if (!responseOutputTokens || responseOutputTokens < MIN_SPEED_RESPONSE_TOKENS) return null;
  if (!Number.isFinite(streamingDurationMs) || streamingDurationMs < MIN_SPEED_STREAM_MS) return null;
  const tps = responseOutputTokens / (streamingDurationMs / 1000);
  if (!Number.isFinite(tps) || tps <= 0 || tps > MAX_REASONABLE_SPEED) return null;
  return Math.round(tps * 10) / 10;
}

function scanConversation(convId, dbPath, transcriptPath, brainDir, fallbackMtimeMs) {
  const DatabaseSync = getDatabaseSync();
  const turns = [];
  let usedSqlite = false;
  let usedTranscript = false;
  let transcriptMap = null;
  const loadTranscript = () => {
    if (transcriptMap === null) {
      transcriptMap = transcriptPath ? parseTranscriptJsonl(transcriptPath) : new Map();
      if (transcriptMap.size > 0) usedTranscript = true;
    }
    return transcriptMap;
  };

  const swarmModelHint = brainDir ? readSwarmModelHint(brainDir, convId) : '';

  if (dbPath && DatabaseSync) {
    let db = null;
    try {
      db = new DatabaseSync(dbPath, { readOnly: true });
      try {
        db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = 250; PRAGMA temp_store = MEMORY; PRAGMA mmap_size = 67108864;');
      } catch {
        // 某些只读模式下 pragma 报错可忽略
      }

      const stepRows = db
        .prepare('SELECT idx, metadata FROM steps WHERE step_type = 15 ORDER BY idx ASC')
        .all();

      const parsedSteps = [];
      let needsGenMeta = false;
      for (const row of stepRows) {
        const idx = Number(row.idx);
        const buf = row.metadata ? Buffer.from(row.metadata) : null;
        const meta = parseStepMetadataProto(buf);
        parsedSteps.push({ idx, meta });
        const hasBuiltin =
          (meta.usage?.modelEnum && lookupBuiltinEnumModel(String(meta.usage.modelEnum))) ||
          (meta.fallbackModelEnum && lookupBuiltinEnumModel(String(meta.fallbackModelEnum)));
        if (!meta.usage || !hasBuiltin) {
          needsGenMeta = true;
        }
      }

      // 始终读取 gen_metadata 以同时获得 responseModel、TTFT 与流式输出耗时（单库通常仅几条到几十条）
      const genByStep = new Map();
      if (parsedSteps.length > 0 || needsGenMeta) {
        try {
          const genRows = db.prepare('SELECT data FROM gen_metadata').all();
          for (const gRow of genRows) {
            if (!gRow.data) continue;
            const gm = parseGenMetadataProto(Buffer.from(gRow.data));
            for (const stepIdx of gm.stepIndices) {
              const prev = genByStep.get(stepIdx);
              if (!prev) {
                genByStep.set(stepIdx, gm);
              } else {
                // 合并更丰富的字段（保留 usage / responseModel / ttft / duration）
                genByStep.set(stepIdx, {
                  stepIndices: prev.stepIndices,
                  modelEnumNumeric: prev.modelEnumNumeric ?? gm.modelEnumNumeric,
                  modelEnumPlaceholder: prev.modelEnumPlaceholder || gm.modelEnumPlaceholder,
                  responseModel: prev.responseModel || gm.responseModel,
                  usage: prev.usage || gm.usage,
                  ttftMs: prev.ttftMs ?? gm.ttftMs,
                  streamingDurationMs: prev.streamingDurationMs ?? gm.streamingDurationMs,
                });
              }
            }
          }
        } catch {
          // 旧版数据库可能无 gen_metadata 表
        }
      }

      usedSqlite = true;

      for (const { idx, meta } of parsedSteps) {
        const gm = genByStep.get(idx) || null;
        const usage = meta.usage || gm?.usage || null;
        let trEntry = null;
        if (!usage || !meta.timestampMs) {
          trEntry = loadTranscript().get(idx) || null;
        }

        const ts = meta.timestampMs || trEntry?.ts || fallbackMtimeMs || Date.now();
        const rawEnum =
          (usage?.modelEnum ? String(usage.modelEnum) : '') ||
          (meta.fallbackModelEnum ? String(meta.fallbackModelEnum) : '') ||
          (gm?.modelEnumNumeric ? String(gm.modelEnumNumeric) : '') ||
          gm?.modelEnumPlaceholder ||
          '';

        const modelInfo = resolveModelInfo({
          friendlyModel: trEntry?.friendlyModel || swarmModelHint || '',
          rawModelEnum: rawEnum,
          responseModel: gm?.responseModel || '',
          rawApiProvider: usage?.apiProvider ? String(usage.apiProvider) : '',
        });

        if (usage && usage.totalTokens > 0) {
          const tokPerSec = computeSpeed(usage.outputTokens, gm?.streamingDurationMs);
          turns.push({
            turnId: `agy:${convId}:${idx}`,
            ts,
            date: toLocalDateKey(ts),
            source: 'official',
            calibrated: true,
            telemetryOrigin: 'antigravity-sqlite',
            modelId: modelInfo.modelId,
            modelName: modelInfo.modelName,
            conversationId: convId,
            protocol: modelInfo.protocol,
            inputTokens: usage.inputTokens,
            freshInputTokens: usage.freshInputTokens,
            outputTokens: usage.outputTokens,
            cacheReadTokens: usage.cacheReadTokens,
            cacheWriteTokens: usage.cacheWriteTokens,
            thinkingTokens: usage.thinkingTokens,
            totalTokens: usage.totalTokens,
            tokPerSec,
            peakTokPerSec: tokPerSec,
            ttftMs: gm?.ttftMs !== null && gm?.ttftMs !== undefined ? Math.round(gm.ttftMs) : null,
            activeMs: gm?.streamingDurationMs ? Math.round(gm.streamingDurationMs) : null,
            wallMs: null,
          });
        } else if (trEntry && trEntry.totalTokens > 0) {
          const tokPerSec = computeSpeed(trEntry.outputTokens, gm?.streamingDurationMs);
          turns.push({
            turnId: `agy:${convId}:${idx}`,
            ts,
            date: toLocalDateKey(ts),
            source: 'official',
            calibrated: Boolean(trEntry.calibrated),
            telemetryOrigin: 'antigravity-transcript',
            modelId: modelInfo.modelId,
            modelName: modelInfo.modelName,
            conversationId: convId,
            protocol: modelInfo.protocol,
            inputTokens: trEntry.inputTokens,
            freshInputTokens: trEntry.freshInputTokens,
            outputTokens: trEntry.outputTokens,
            cacheReadTokens: trEntry.cacheReadTokens,
            cacheWriteTokens: trEntry.cacheWriteTokens,
            thinkingTokens: trEntry.thinkingTokens,
            totalTokens: trEntry.totalTokens,
            tokPerSec,
            peakTokPerSec: tokPerSec,
            ttftMs: gm?.ttftMs !== null && gm?.ttftMs !== undefined ? Math.round(gm.ttftMs) : null,
            activeMs: gm?.streamingDurationMs ? Math.round(gm.streamingDurationMs) : null,
            wallMs: null,
          });
        }
      }
    } catch {
      // SQLite 打开或查询失败时，无感降级到 transcript.jsonl
      usedSqlite = false;
    } finally {
      if (db) {
        try {
          db.close();
        } catch {}
      }
    }
  }

  // 若无 .db 或 SQLite 无法打开，则直接从 transcript.jsonl 提取全部 PLANNER_RESPONSE
  if (!usedSqlite && transcriptPath) {
    const trMap = loadTranscript();
    for (const trEntry of trMap.values()) {
      if (!trEntry || trEntry.totalTokens <= 0) continue;
      const ts = trEntry.ts || fallbackMtimeMs || Date.now();
      const modelInfo = resolveModelInfo({
        friendlyModel: trEntry.friendlyModel || swarmModelHint || '',
      });
      turns.push({
        turnId: `agy:${convId}:${trEntry.stepIndex}`,
        ts,
        date: toLocalDateKey(ts),
        source: 'official',
        calibrated: Boolean(trEntry.calibrated),
        telemetryOrigin: 'antigravity-transcript',
        modelId: modelInfo.modelId,
        modelName: modelInfo.modelName,
        conversationId: convId,
        protocol: modelInfo.protocol,
        inputTokens: trEntry.inputTokens,
        freshInputTokens: trEntry.freshInputTokens,
        outputTokens: trEntry.outputTokens,
        cacheReadTokens: trEntry.cacheReadTokens,
        cacheWriteTokens: trEntry.cacheWriteTokens,
        thinkingTokens: trEntry.thinkingTokens,
        totalTokens: trEntry.totalTokens,
        tokPerSec: null,
        peakTokPerSec: null,
        ttftMs: null,
        activeMs: null,
        wallMs: null,
      });
    }
  }

  return { turns, usedSqlite, usedTranscript };
}

// ============================================================================
// 5. 路径发现、测试隔离与 WAL 指纹增量缓存
// ============================================================================

function resolveAntigravityDir(options = {}) {
  if (options.antigravityDir === false || options.disableTelemetry === true) return null;
  if (typeof options.antigravityDir === 'string' && options.antigravityDir.trim()) {
    return path.resolve(options.antigravityDir.trim());
  }
  const envDir = process.env.AGY_ANTIGRAVITY_DIR || process.env.AGY_TELEMETRY_DIR || '';
  if (envDir.trim()) {
    if (envDir.trim().toLowerCase() === 'none' || envDir.trim() === '0') return null;
    return path.resolve(envDir.trim());
  }
  // 单元测试隔离保护：当指定了临时 AGY_TOKEN_STATS_FILE 或处于测试模式且未显式传入 telemetry 目录时，
  // 不自动扫描宿主真实 ~/.gemini/antigravity，确保回归测试 100% 隔离可重复。
  if (process.env.AGY_TOKEN_STATS_FILE || process.env.AGY_SUITE_TEST === '1') {
    return null;
  }
  const home = os.homedir();
  if (!home) return null;
  return path.join(home, '.gemini', 'antigravity');
}

function getCacheFilePath(options = {}) {
  if (typeof options.cacheFile === 'string' && options.cacheFile.trim()) {
    return options.cacheFile.trim();
  }
  if (process.env.AGY_TOKEN_STATS_CACHE_FILE) {
    return process.env.AGY_TOKEN_STATS_CACHE_FILE;
  }
  const statsFile = process.env.AGY_TOKEN_STATS_FILE;
  if (statsFile) {
    return path.join(path.dirname(statsFile), 'token-stats-telemetry-cache.json');
  }
  return path.join(root, 'data', 'token-stats-telemetry-cache.json');
}

function readDiskCache(cacheFile) {
  try {
    if (!fs.existsSync(cacheFile)) return { version: CACHE_VERSION, entries: Object.create(null) };
    const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (parsed && parsed.version === CACHE_VERSION && parsed.entries && typeof parsed.entries === 'object') {
      return parsed;
    }
  } catch {
    // 损坏缓存直接重建
  }
  return { version: CACHE_VERSION, entries: Object.create(null) };
}

function writeDiskCache(cacheFile, cacheObj) {
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    const nonce = crypto.randomBytes(4).toString('hex');
    const tmp = `${cacheFile}.tmp-${process.pid}-${Date.now()}-${nonce}`;
    fs.writeFileSync(tmp, JSON.stringify(cacheObj), 'utf8');
    fs.renameSync(tmp, cacheFile);
  } catch {
    // 缓存写入失败不影响主流程返回
  }
}

let _memCache = {
  key: '',
  at: 0,
  result: null,
};

function clearMemoryCache() {
  _memCache = { key: '', at: 0, result: null };
}

/**
 * 扫描本地 Antigravity 会话库（带 WAL 指纹增量磁盘缓存 + 3 秒内存节流）
 */
function scanAntigravityUsage(options = {}) {
  const agyDir = resolveAntigravityDir(options);
  if (!agyDir) {
    return {
      enabled: false,
      source: 'disabled',
      antigravityDir: null,
      sqliteAvailable: Boolean(getDatabaseSync()),
      conversationsScanned: 0,
      dbCount: 0,
      transcriptCount: 0,
      cacheHits: 0,
      reparsed: 0,
      scanDurationMs: 0,
      turns: [],
    };
  }

  const cacheFile = getCacheFilePath(options);
  const memKey = `${agyDir}|${cacheFile}`;
  const now = Date.now();
  if (!options.forceRescan && _memCache.result && _memCache.key === memKey && now - _memCache.at < MEM_CACHE_TTL_MS) {
    return _memCache.result;
  }

  const t0 = Date.now();
  const convDir = path.join(agyDir, 'conversations');
  const brainDir = path.join(agyDir, 'brain');
  const candidates = new Map();

  // 1. 枚举 conversations/*.db
  try {
    if (fs.existsSync(convDir)) {
      for (const name of fs.readdirSync(convDir)) {
        if (!name.endsWith('.db')) continue;
        const convId = name.slice(0, -3).trim();
        if (!convId || convId === 'conversation_summaries') continue;
        const dbPath = path.join(convDir, name);
        const dbStat = safeStat(dbPath);
        if (!dbStat) continue;
        const walStat = safeStat(`${dbPath}-wal`);
        candidates.set(convId, {
          convId,
          dbPath,
          dbStat,
          walStat,
          transcriptPath: null,
          trStat: null,
        });
      }
    }
  } catch {
    // 目录不可读时忽略
  }

  // 2. 枚举 brain/<id>/.system_generated/logs/transcript.jsonl
  try {
    if (fs.existsSync(brainDir)) {
      for (const convId of fs.readdirSync(brainDir)) {
        if (!convId || convId.startsWith('.')) continue;
        const trPath = path.join(brainDir, convId, '.system_generated', 'logs', 'transcript.jsonl');
        const trStat = safeStat(trPath);
        if (!trStat) continue;
        const existing = candidates.get(convId);
        if (existing) {
          existing.transcriptPath = trPath;
          existing.trStat = trStat;
        } else {
          candidates.set(convId, {
            convId,
            dbPath: null,
            dbStat: null,
            walStat: null,
            transcriptPath: trPath,
            trStat,
          });
        }
      }
    }
  } catch {
    // 目录不可读时忽略
  }

  const diskCache = options.noDiskCache ? { version: CACHE_VERSION, entries: Object.create(null) } : readDiskCache(cacheFile);
  const nextEntries = Object.create(null);
  const allTurns = [];
  let dbCount = 0;
  let transcriptCount = 0;
  let cacheHits = 0;
  let reparsed = 0;
  let cacheDirty = false;
  const sqliteReady = Boolean(getDatabaseSync());

  for (const [convId, item] of candidates.entries()) {
    const fp = [
      sqliteReady ? 'sq1' : 'sq0',
      item.dbStat ? `${item.dbStat.size}:${item.dbStat.mtimeMs}` : '-',
      item.walStat ? `${item.walStat.size}:${item.walStat.mtimeMs}` : '-',
      item.trStat ? `${item.trStat.size}:${item.trStat.mtimeMs}` : '-',
    ].join('|');

    const cached = !options.forceRescan ? diskCache.entries[convId] : null;
    if (cached && cached.fp === fp && Array.isArray(cached.turns)) {
      cacheHits++;
      if (cached.usedSqlite) dbCount++;
      if (cached.usedTranscript) transcriptCount++;
      nextEntries[convId] = cached;
      for (const turn of cached.turns) allTurns.push(turn);
      continue;
    }

    const fallbackMtime = Math.max(
      item.walStat?.mtimeMs || 0,
      item.dbStat?.mtimeMs || 0,
      item.trStat?.mtimeMs || 0
    );
    const scanned = scanConversation(convId, item.dbPath, item.transcriptPath, brainDir, fallbackMtime);
    reparsed++;
    cacheDirty = true;
    if (scanned.usedSqlite) dbCount++;
    if (scanned.usedTranscript) transcriptCount++;

    // SQLite 只读打开含 WAL 的旧库后，Windows 下文件时间戳可能微调，扫描后重取一次指纹避免下次无谓重扫
    const postDbStat = item.dbPath ? safeStat(item.dbPath) : null;
    const postWalStat = item.dbPath ? safeStat(`${item.dbPath}-wal`) : null;
    const postTrStat = item.transcriptPath ? safeStat(item.transcriptPath) : null;
    const settledFp = [
      sqliteReady ? 'sq1' : 'sq0',
      postDbStat ? `${postDbStat.size}:${postDbStat.mtimeMs}` : '-',
      postWalStat ? `${postWalStat.size}:${postWalStat.mtimeMs}` : '-',
      postTrStat ? `${postTrStat.size}:${postTrStat.mtimeMs}` : '-',
    ].join('|');

    nextEntries[convId] = {
      fp: settledFp,
      usedSqlite: scanned.usedSqlite,
      usedTranscript: scanned.usedTranscript,
      turns: scanned.turns,
    };
    for (const turn of scanned.turns) allTurns.push(turn);
  }

  if (Object.keys(diskCache.entries).length !== Object.keys(nextEntries).length) {
    cacheDirty = true;
  }

  if (cacheDirty && !options.noDiskCache) {
    writeDiskCache(cacheFile, {
      version: CACHE_VERSION,
      updatedAt: Date.now(),
      entries: nextEntries,
    });
  }

  const result = {
    enabled: true,
    source: dbCount > 0 ? 'antigravity-sqlite+transcript' : transcriptCount > 0 ? 'antigravity-transcript' : 'antigravity-empty',
    antigravityDir: agyDir,
    sqliteAvailable: sqliteReady,
    conversationsScanned: candidates.size,
    dbCount,
    transcriptCount,
    cacheHits,
    reparsed,
    scanDurationMs: Date.now() - t0,
    turns: allTurns,
  };

  _memCache = { key: memKey, at: Date.now(), result };
  return result;
}

module.exports = {
  CACHE_VERSION,
  BUILTIN_ENUM_MODEL_MAP,
  RESPONSE_MODEL_MAP,
  lookupBuiltinEnumModel,
  lookupResponseModel,
  canonicalizeModelId,
  canonicalizeDisplayAlias,
  formatModelDisplayName,
  resolveModelInfo,
  readVarint,
  varintToTokenCount,
  parseTimestampMs,
  parseDurationMs,
  tryParseUsageProto,
  parseStepMetadataProto,
  parseGenMetadataProto,
  parseTranscriptJsonl,
  resolveAntigravityDir,
  scanAntigravityUsage,
  clearMemoryCache,
};
