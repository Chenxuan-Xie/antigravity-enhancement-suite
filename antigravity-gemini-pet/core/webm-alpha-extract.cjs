'use strict';

/**
 * 纯 Node.js 零依赖 WebM (VP9-Alpha / yuva420p) Alpha 通道无损分离器
 * -----------------------------------------------------------------------------
 * 根因：macOS WKWebView (Apple WebKit) 可以解码标准 VP9 (.webm)，但会忽略 Matroska
 * BlockAdditions (BlockAddID=1) 中的 Alpha 通道，导致所有透明背景像素渲染为实心黑底。
 *
 * 原理：每个 yuva420p WebM 帧的 BlockAdditional 本身就是一条完整的标准 yuv420p
 * VP9 灰度码流（Y 通道即原始 8-bit Alpha 蒙版）。本模块不依赖 ffmpeg，可在 ~2-5ms 内
 * 将任意 VP9-Alpha WebM 的 BlockAdditional 无损重组为独立标准 VP9 WebM，供 macOS
 * WKWebView 通过 WebGL 着色器将原视频 RGB 与 Alpha 蒙版实时合成为 100% 透明真动画。
 */

const ID_EBML = 0x1a45dfa3;
const ID_SEGMENT = 0x18538067;
const ID_SEEK_HEAD = 0x114d9b74;
const ID_INFO = 0x1549a966;
const ID_TRACKS = 0x1654ae6b;
const ID_TRACK_ENTRY = 0xae;
const ID_VIDEO = 0xe0;
const ID_ALPHA_MODE = 0x53c0;
const ID_CUES = 0x1c53bb6b;
const ID_VOID = 0xec;
const ID_CLUSTER = 0x1f43b675;
const ID_BLOCK_GROUP = 0xa0;
const ID_BLOCK = 0xa1;
const ID_SIMPLE_BLOCK = 0xa3;
const ID_BLOCK_ADDITIONS = 0x75a1;
const ID_BLOCK_MORE = 0xa6;
const ID_BLOCK_ADD_ID = 0xee;
const ID_BLOCK_ADDITIONAL = 0xa5;
const ID_REFERENCE_BLOCK = 0xfb;

function readVintId(buf, offset, end) {
  if (offset >= end) return null;
  const first = buf[offset];
  if (first === 0) return null;
  let len = 1;
  let mask = 0x80;
  while (len <= 4 && (first & mask) === 0) {
    mask >>= 1;
    len += 1;
  }
  if (len > 4 || offset + len > end) return null;
  let id = 0;
  for (let i = 0; i < len; i += 1) {
    id = id * 256 + buf[offset + i];
  }
  return { id, len };
}

function readVintSize(buf, offset, end) {
  if (offset >= end) return null;
  const first = buf[offset];
  if (first === 0) return null;
  let len = 1;
  let mask = 0x80;
  while (len <= 8 && (first & mask) === 0) {
    mask >>= 1;
    len += 1;
  }
  if (len > 8 || offset + len > end) return null;
  let val = first & (mask - 1);
  let allOnes = val === (mask - 1);
  for (let i = 1; i < len; i += 1) {
    const b = buf[offset + i];
    val = val * 256 + b;
    if (b !== 0xff) allOnes = false;
  }
  return { size: allOnes ? -1 : val, len };
}

function encodeId(id) {
  if (id <= 0xff) return Buffer.from([id]);
  if (id <= 0xffff) return Buffer.from([(id >> 8) & 0xff, id & 0xff]);
  if (id <= 0xffffff) return Buffer.from([(id >> 16) & 0xff, (id >> 8) & 0xff, id & 0xff]);
  return Buffer.from([(id >>> 24) & 0xff, (id >>> 16) & 0xff, (id >>> 8) & 0xff, id & 0xff]);
}

function encodeVintSize(size) {
  if (size < 0x7f) return Buffer.from([0x80 | size]);
  if (size < 0x3fff) return Buffer.from([0x40 | (size >> 8), size & 0xff]);
  if (size < 0x1fffff) return Buffer.from([0x20 | (size >> 16), (size >> 8) & 0xff, size & 0xff]);
  if (size < 0x0fffffff) {
    return Buffer.from([
      0x10 | ((size >>> 24) & 0x0f),
      (size >>> 16) & 0xff,
      (size >>> 8) & 0xff,
      size & 0xff,
    ]);
  }
  const hi = Math.floor(size / 0x100000000);
  const lo = size >>> 0;
  return Buffer.from([
    0x01,
    (hi >>> 16) & 0xff,
    (hi >>> 8) & 0xff,
    hi & 0xff,
    (lo >>> 24) & 0xff,
    (lo >>> 16) & 0xff,
    (lo >>> 8) & 0xff,
    lo & 0xff,
  ]);
}

function wrapElement(id, payloadBuffers) {
  const parts = Array.isArray(payloadBuffers) ? payloadBuffers : [payloadBuffers];
  let total = 0;
  for (const p of parts) total += p.length;
  return Buffer.concat([encodeId(id), encodeVintSize(total), ...parts]);
}

function iterChildren(buf, start, end, onChild) {
  let pos = start;
  while (pos < end) {
    const idInfo = readVintId(buf, pos, end);
    if (!idInfo) break;
    const szInfo = readVintSize(buf, pos + idInfo.len, end);
    if (!szInfo) break;
    const dataStart = pos + idInfo.len + szInfo.len;
    const dataEnd = szInfo.size < 0 ? end : Math.min(end, dataStart + szInfo.size);
    onChild(idInfo.id, pos, dataStart, dataEnd);
    if (dataEnd <= pos) break;
    pos = dataEnd;
  }
}

function readUint(buf, start, end) {
  let v = 0;
  for (let i = start; i < end; i += 1) v = v * 256 + buf[i];
  return v;
}

function stripAlphaModeFromVideo(buf, start, end) {
  const parts = [];
  iterChildren(buf, start, end, (id, rawStart, _dataStart, dataEnd) => {
    if (id === ID_ALPHA_MODE) return;
    parts.push(buf.subarray(rawStart, dataEnd));
  });
  return wrapElement(ID_VIDEO, parts);
}

function stripAlphaModeFromTrackEntry(buf, start, end) {
  const parts = [];
  iterChildren(buf, start, end, (id, rawStart, dataStart, dataEnd) => {
    if (id === ID_VIDEO) {
      parts.push(stripAlphaModeFromVideo(buf, dataStart, dataEnd));
    } else {
      parts.push(buf.subarray(rawStart, dataEnd));
    }
  });
  return wrapElement(ID_TRACK_ENTRY, parts);
}

function stripAlphaModeFromTracks(buf, start, end) {
  const parts = [];
  iterChildren(buf, start, end, (id, rawStart, dataStart, dataEnd) => {
    if (id === ID_TRACK_ENTRY) {
      parts.push(stripAlphaModeFromTrackEntry(buf, dataStart, dataEnd));
    } else {
      parts.push(buf.subarray(rawStart, dataEnd));
    }
  });
  return wrapElement(ID_TRACKS, parts);
}

function extractAlphaFromBlockAdditions(buf, start, end) {
  let alphaPayload = null;
  iterChildren(buf, start, end, (id, _rawStart, dataStart, dataEnd) => {
    if (id !== ID_BLOCK_MORE || alphaPayload) return;
    let addId = 1;
    let candidate = null;
    iterChildren(buf, dataStart, dataEnd, (mid, _mRaw, mDataStart, mDataEnd) => {
      if (mid === ID_BLOCK_ADD_ID) addId = readUint(buf, mDataStart, mDataEnd);
      else if (mid === ID_BLOCK_ADDITIONAL) candidate = buf.subarray(mDataStart, mDataEnd);
    });
    if (addId === 1 && candidate && candidate.length > 0) {
      alphaPayload = candidate;
    }
  });
  return alphaPayload;
}

function isVp9Keyframe(payload) {
  if (!payload || payload.length < 4) return false;
  // VP9 profile 0-3 uncompressed keyframe sync code: 0x49 0x83 0x42 at byte 1..3
  return (payload[0] & 0xc0) === 0x80 && payload[1] === 0x49 && payload[2] === 0x83 && payload[3] === 0x42;
}

function rewriteClusterForAlpha(buf, start, end, stats) {
  const parts = [];
  iterChildren(buf, start, end, (id, rawStart, dataStart, dataEnd) => {
    if (id !== ID_BLOCK_GROUP) {
      if (id !== ID_SIMPLE_BLOCK) parts.push(buf.subarray(rawStart, dataEnd));
      return;
    }
    let blockData = null;
    let alphaPayload = null;
    let hasRefBlock = false;
    iterChildren(buf, dataStart, dataEnd, (gid, _gRaw, gDataStart, gDataEnd) => {
      if (gid === ID_BLOCK) blockData = buf.subarray(gDataStart, gDataEnd);
      else if (gid === ID_BLOCK_ADDITIONS) alphaPayload = extractAlphaFromBlockAdditions(buf, gDataStart, gDataEnd);
      else if (gid === ID_REFERENCE_BLOCK) hasRefBlock = true;
    });
    if (!blockData || !alphaPayload) return;
    const trackInfo = readVintSize(blockData, 0, blockData.length);
    if (!trackInfo || trackInfo.len + 3 > blockData.length) return;
    const headerLen = trackInfo.len + 3;
    const header = Buffer.from(blockData.subarray(0, headerLen));
    const keyframe = !hasRefBlock || isVp9Keyframe(alphaPayload);
    if (keyframe) {
      header[headerLen - 1] = (header[headerLen - 1] & 0x7f) | 0x80;
      stats.keyframes += 1;
    } else {
      header[headerLen - 1] = header[headerLen - 1] & 0x7f;
    }
    stats.frames += 1;
    parts.push(wrapElement(ID_SIMPLE_BLOCK, [header, alphaPayload]));
  });
  return wrapElement(ID_CLUSTER, parts);
}

/**
 * 从 VP9-Alpha WebM Buffer 无损分离出独立标准 VP9 Alpha 蒙版 WebM Buffer。
 * 若源文件不含 Alpha 通道则返回 null。
 */
function extractWebmAlpha(inputBuffer) {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length < 32) return null;
  let ebmlHeader = null;
  const segmentParts = [];
  const stats = { frames: 0, keyframes: 0 };

  iterChildren(inputBuffer, 0, inputBuffer.length, (id, rawStart, dataStart, dataEnd) => {
    if (id === ID_EBML) {
      ebmlHeader = inputBuffer.subarray(rawStart, dataEnd);
      return;
    }
    if (id !== ID_SEGMENT) return;
    iterChildren(inputBuffer, dataStart, dataEnd, (sid, sRaw, sDataStart, sDataEnd) => {
      if (sid === ID_SEEK_HEAD || sid === ID_CUES || sid === ID_VOID) return;
      if (sid === ID_INFO) {
        segmentParts.push(inputBuffer.subarray(sRaw, sDataEnd));
      } else if (sid === ID_TRACKS) {
        segmentParts.push(stripAlphaModeFromTracks(inputBuffer, sDataStart, sDataEnd));
      } else if (sid === ID_CLUSTER) {
        segmentParts.push(rewriteClusterForAlpha(inputBuffer, sDataStart, sDataEnd, stats));
      } else {
        segmentParts.push(inputBuffer.subarray(sRaw, sDataEnd));
      }
    });
  });

  if (!ebmlHeader || stats.frames === 0) return null;
  const segment = wrapElement(ID_SEGMENT, segmentParts);
  return {
    buffer: Buffer.concat([ebmlHeader, segment]),
    frames: stats.frames,
    keyframes: stats.keyframes,
  };
}

module.exports = {
  extractWebmAlpha,
  isVp9Keyframe,
};
