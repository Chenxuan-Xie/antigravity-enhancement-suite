import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-new-modules-ci-'));
const origEnv = {
  AGY_TOKEN_STATS_FILE: process.env.AGY_TOKEN_STATS_FILE,
  AGY_TOKEN_STATS_MAX_EVENTS: process.env.AGY_TOKEN_STATS_MAX_EVENTS,
  AGY_NOTIFIER_CONFIG_FILE: process.env.AGY_NOTIFIER_CONFIG_FILE,
  AGY_BRAIN_DIR: process.env.AGY_BRAIN_DIR,
  AGY_GEMINI_DIR: process.env.AGY_GEMINI_DIR,
  AGY_SUITE_SETTINGS_FILE: process.env.AGY_SUITE_SETTINGS_FILE,
  AGY_SUITE_TEST: process.env.AGY_SUITE_TEST,
};
process.env.AGY_SUITE_TEST = '1';

let passed = 0;
function check(condition, message) {
  assert.ok(condition, message);
  passed += 1;
  console.log('PASS ' + message);
}

function expectThrows(fn, message) {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  check(threw, message);
}

async function expectRejects(fn, message) {
  let threw = false;
  try {
    await fn();
  } catch {
    threw = true;
  }
  check(threw, message);
}

try {
  // Isolate every persistent path inside os.tmpdir() — zero repo writes, zero real user data
  const tokenStatsFile = path.join(tmpRoot, 'token-stats.json');
  const notifierConfigFile = path.join(tmpRoot, 'notifier.json');
  const geminiDir = path.join(tmpRoot, 'gemini');
  const brainDir = path.join(geminiDir, 'antigravity', 'brain');
  const settingsFile = path.join(tmpRoot, 'suite-settings.json');
  fs.mkdirSync(brainDir, { recursive: true });

  process.env.AGY_TOKEN_STATS_FILE = tokenStatsFile;
  process.env.AGY_NOTIFIER_CONFIG_FILE = notifierConfigFile;
  process.env.AGY_GEMINI_DIR = geminiDir;
  process.env.AGY_BRAIN_DIR = brainDir;
  process.env.AGY_SUITE_SETTINGS_FILE = settingsFile;

  // =========================================================================
  // 1. suite/modules.cjs — 19-module registry, 3 presets, keepRiskOff, paths
  // =========================================================================
  {
    const mods = require(path.join(root, 'suite', 'modules.cjs'));
    const categoryIds = new Set(mods.CATEGORIES.map((c) => c.id));
    check(mods.MODULES.length === 19 && mods.MODULE_IDS.length === 19, 'modules.cjs registers all 19 modular components');
    check(new Set(mods.MODULE_IDS).size === 19, 'all 19 module IDs are unique');
    check(
      mods.MODULES.every((m) => categoryIds.has(m.category) && m.zhName && m.enName && m.zhDesc && m.enDesc),
      'every module declares valid category and bilingual metadata'
    );

    const pMin = mods.resolveModuleSelection({ preset: 'minimal' });
    const pRec = mods.resolveModuleSelection({ preset: 'recommended' });
    const pFull = mods.resolveModuleSelection({ preset: 'full' });
    check(
      pMin.modules.length === 3 &&
        pMin.modules.includes('skin') &&
        pMin.modules.includes('i18n') &&
        pMin.modules.includes('commandPalette'),
      'minimal preset selects skin + i18n + commandPalette cleanly'
    );
    check(
      pRec.modules.length === 17 && !pRec.modules.includes('reverseProxy') && !pRec.modules.includes('guardian'),
      'recommended preset includes 17 safe modules and excludes reverseProxy & guardian'
    );
    check(
      pFull.modules.length === 18 && pFull.modules.includes('guardian') && !pFull.modules.includes('reverseProxy'),
      'full preset includes guardian while still excluding opt-in reverseProxy by default'
    );

    const rpSel = mods.resolveModuleSelection('reverseProxy', { resolveDependencies: true, keepRiskOff: true });
    check(
      rpSel.modules.includes('reverseProxy') &&
        rpSel.modules.includes('accounts') &&
        rpSel.autoAddedDependencies.includes('accounts') &&
        rpSel.settingsPatch.reverseProxy === false &&
        rpSel.settingsPatch.accounts === true,
      'keepRiskOff auto-resolves reverseProxy -> accounts dependency while keeping reverseProxy switch off'
    );

    expectThrows(() => mods.validateModules(['skin', 'nonExistentMod']), 'validateModules rejects unknown module IDs');

    const missingPaths = [];
    const checkPath = (rel) => {
      if (!fs.existsSync(path.join(root, rel))) missingPaths.push(rel);
    };
    for (const rel of mods.CORE_BASE.suiteFiles) checkPath(rel);
    for (const rel of mods.CORE_BASE.bootstrapFiles) checkPath(rel);
    for (const mod of mods.MODULES) {
      for (const rel of mod.runtimeDirs || []) checkPath(rel);
      for (const rel of mod.runtimeAssets || []) checkPath(rel);
      for (const rel of mod.suiteFiles || []) checkPath(rel);
      for (const rel of mod.rendererFiles || []) checkPath(rel);
      for (const p of mod.plugins || []) checkPath(p.sourceDir);
    }
    check(missingPaths.length === 0, 'all paths declared across CORE_BASE and 19 modules exist on disk: ' + missingPaths.join(','));
  }

  // =========================================================================
  // 2. suite/token-stats.cjs — multi-source, dedup, prototype safety, cache, CSV/JSON
  // =========================================================================
  {
    const tokenStats = require(path.join(root, 'suite', 'token-stats.cjs'));
    tokenStats.resetStats({ source: 'all' });

    // Multi-source aggregation
    tokenStats.recordTurn({
      turnId: 'off-1',
      source: 'official',
      modelName: 'Gemini 3.1 Pro',
      inputTokens: 800,
      outputTokens: 200,
      calibrated: false,
      tokPerSec: 62.5,
      peakTokPerSec: 75.0,
    });
    // Relay backend calibrated write + frontend speed enrichment sharing same exchangeId
    tokenStats.recordTurn({
      turnId: 'ex-relay-100',
      source: 'relay',
      modelName: 'Claude Sonnet 4.6',
      inputTokens: 1200,
      outputTokens: 300,
      cacheReadTokens: 400,
      thinkingTokens: 120,
      calibrated: true,
    });
    tokenStats.recordTurn({
      turnId: 'ex-relay-100',
      source: 'relay',
      modelName: 'Claude Sonnet 4.6',
      inputTokens: 0,
      outputTokens: 295,
      calibrated: false,
      tokPerSec: 88.4,
      peakTokPerSec: 104.2,
      ttftMs: 210,
    });
    // Proxy calibrated write
    tokenStats.recordTurn({
      turnId: 'prx-1',
      source: 'proxy',
      modelName: 'gemini-2.5-pro',
      protocol: 'openai',
      usage: { input_tokens: 1000, output_tokens: 250, input_tokens_details: { cached_tokens: 600 } },
      calibrated: true,
    });

    const summary = tokenStats.getSummary({ range: 'all', source: 'all' });
    check(
      summary.totals.turns === 3 &&
        summary.totals.calibratedTurns === 2 &&
        summary.totals.estimatedTurns === 1,
      'token-stats aggregates official/relay/proxy and deduplicates identical exchangeId without 2x inflation'
    );
    const relayEvt = tokenStats.listEvents({ source: 'relay' }).events[0];
    check(
      relayEvt.inputTokens === 1200 &&
        relayEvt.outputTokens === 300 &&
        relayEvt.calibrated === true &&
        relayEvt.tokPerSec === 88.4 &&
        relayEvt.peakTokPerSec === 104.2 &&
        relayEvt.ttftMs === 210,
      'duplicate exchangeId preserves calibrated backend tokens while merging frontend speed telemetry'
    );

    // OpenAI Responses cached_tokens must NOT double-count into inputTokens or totalTokens
    const normResp = tokenStats.normalizeUsage({
      input_tokens: 1000,
      output_tokens: 200,
      input_tokens_details: { cached_tokens: 600 },
    });
    check(
      normResp.inputTokens === 1000 &&
        normResp.freshInputTokens === 400 &&
        normResp.cacheReadTokens === 600 &&
        normResp.cacheableInputTokens === 1000 &&
        normResp.cacheHitRate === 0.6 &&
        normResp.outputTokens === 200 &&
        normResp.totalTokens === 1200,
      'OpenAI Responses input_tokens_details.cached_tokens is never double-counted into input or total tokens'
    );
    const noCacheFields = tokenStats.normalizeUsage({ inputTokens: 1000, outputTokens: 200 });
    check(noCacheFields.cacheHitRate === null && noCacheFields.cacheableInputTokens === null,
      'missing cache fields remain unknown instead of being reported as a false 0% hit rate');
    const speedA = tokenStats.sanitizeTurn({ turnId: 'speed-weight-1', source: 'relay', inputTokens: 100, outputTokens: 100, tokPerSec: 100, activeMs: 1000, calibrated: true });
    const speedB = tokenStats.sanitizeTurn({ turnId: 'speed-weight-2', source: 'relay', inputTokens: 100, outputTokens: 900, tokPerSec: 100, activeMs: 9000, calibrated: true });
    const weightedRate = (speedA.speedOutputTokens + speedB.speedOutputTokens) / ((speedA.speedGenerationMs + speedB.speedGenerationMs) / 1000);
    check(weightedRate === 100 && speedA.speedEligible && speedB.speedEligible,
      'aggregate output speed is weighted by total output and generation time instead of averaging request rates');

    // CSV (BOM + headers) & JSON export/import roundtrip
    const csv = tokenStats.exportCsv({ range: 'all', source: 'all' });
    check(
      csv.startsWith('\uFEFF') && csv.includes('Claude Sonnet 4.6') && csv.includes('ex-relay-100'),
      'token-stats CSV export includes UTF-8 BOM and recorded turn rows'
    );
    const exported = tokenStats.exportJson({ range: 'all', source: 'all' });
    check(Array.isArray(exported.events) && exported.events.length === 3, 'token-stats JSON export serializes all events');
    tokenStats.resetStats({ source: 'all' });
    check(tokenStats.getSummary({ range: 'all', source: 'all' }).totals.turns === 0, 'token-stats reset clears all records');
    const impRes = tokenStats.importData(exported, { mode: 'replace' });
    check(
      impRes.imported === 3 && tokenStats.getSummary({ range: 'all', source: 'all' }).totals.turns === 3,
      'token-stats importData restores exported records cleanly'
    );

    // Prototype-key safety during archival cap eviction
    process.env.AGY_TOKEN_STATS_MAX_EVENTS = '2';
    tokenStats.resetStats({ source: 'all' });
    for (const [idx, badModel] of ['__proto__', 'constructor', 'toString', 'valueOf'].entries()) {
      tokenStats.recordTurn({
        turnId: `proto-${idx}`,
        source: 'official',
        modelName: badModel,
        inputTokens: 10,
        outputTokens: 5,
        calibrated: false,
      });
    }
    const protoSummary = tokenStats.getSummary({ range: 'all', source: 'all' });
    check(
      protoSummary.totals.turns === 4 &&
        Object.prototype.polluted === undefined &&
        !Object.prototype.hasOwnProperty.call(Object.prototype, '__proto__turns'),
      'token-stats handles prototype-chain model names (__proto__/constructor/toString) safely across archival eviction'
    );
    delete process.env.AGY_TOKEN_STATS_MAX_EVENTS;

    // 2B. suite/antigravity-telemetry.cjs — SQLite + Protobuf zero-double-counting + transcript fallback + reconciliation
    const agyTelemetry = require(path.join(root, 'suite', 'antigravity-telemetry.cjs'));
    const { DatabaseSync } = require('node:sqlite');

    const encodeVarint = (val) => {
      let n = BigInt.asUintN(64, BigInt(val));
      const out = [];
      do {
        let b = Number(n & 0x7fn);
        n >>= 7n;
        if (n > 0n) b |= 0x80;
        out.push(b);
      } while (n > 0n);
      return Buffer.from(out);
    };
    const pbVarint = (fieldNum, val) => Buffer.concat([encodeVarint((fieldNum << 3) | 0), encodeVarint(val)]);
    const pbBytes = (fieldNum, buf) => {
      const b = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), 'utf8');
      return Buffer.concat([encodeVarint((fieldNum << 3) | 2), encodeVarint(b.length), b]);
    };

    const mockAgyDir = path.join(tmpRoot, 'mock-antigravity');
    const mockConvDir = path.join(mockAgyDir, 'conversations');
    const mockBrainDir = path.join(mockAgyDir, 'brain');
    fs.mkdirSync(mockConvDir, { recursive: true });
    fs.mkdirSync(path.join(mockBrainDir, 'conv-tr-only', '.system_generated', 'logs'), { recursive: true });

    const nowSec = Math.floor(Date.now() / 1000) - 60;
    const dbPath = path.join(mockConvDir, 'conv-sql-1.db');
    const db = new DatabaseSync(dbPath);
    db.exec('CREATE TABLE steps (idx INTEGER, step_type INTEGER, metadata BLOB);');
    db.exec('CREATE TABLE gen_metadata (data BLOB);');

    // Step 1: explicit f10 responseOutput + f9 thinking + f2 fresh + f5 cacheRead + f4 cacheWrite (zero double-counting)
    const usageStep1 = Buffer.concat([
      pbVarint(1, 1535), // MODEL_PLACEHOLDER_M535 -> gemini-4-neon-xhigh
      pbVarint(2, 2000), // freshInput
      pbVarint(3, 300),  // raw combined output = 180 + 120
      pbVarint(4, 500),  // cacheWrite
      pbVarint(5, 14000), // cacheRead
      pbVarint(6, 24),   // Google Gemini
      pbVarint(9, 120),  // thinking
      pbVarint(10, 180), // responseOutput
    ]);
    const metaStep1 = Buffer.concat([
      pbBytes(1, Buffer.concat([pbVarint(1, nowSec), pbVarint(2, 0)])),
      pbBytes(9, usageStep1),
    ]);

    // Step 2: no f10, f3=250 & f9=100 -> responseOutput=150, plus negative two's complement varint (-1) on f4 -> clamped to 0
    const usageStep2 = Buffer.concat([
      pbVarint(1, 1427), // gemini-4-carbon-high
      pbVarint(2, 1000),
      pbVarint(3, 250),
      pbVarint(4, -1n), // negative varint must clamp to 0
      pbVarint(5, 5000),
      pbVarint(9, 100),
    ]);
    const metaStep2 = Buffer.concat([
      pbBytes(1, Buffer.concat([pbVarint(1, nowSec + 5), pbVarint(2, 0)])),
      pbBytes(9, usageStep2),
    ]);

    const insStep = db.prepare('INSERT INTO steps (idx, step_type, metadata) VALUES (?, ?, ?)');
    insStep.run(1, 15, metaStep1);
    insStep.run(2, 15, metaStep2);
    insStep.run(3, 7, metaStep1); // non-PLANNER_RESPONSE step_type=7 must be ignored

    // gen_metadata for step 1: TTFT 2.4s, streaming duration 1.5s -> output incl. hidden thinking 300 / 1.5s = 200.0 tok/s
    const genInner1 = Buffer.concat([
      pbVarint(3, 1535),
      pbBytes(11, Buffer.concat([pbVarint(1, 2), pbVarint(2, 400000000)])), // 2400 ms TTFT
      pbBytes(12, Buffer.concat([pbVarint(1, 1), pbVarint(2, 500000000)])), // 1500 ms streaming
      pbBytes(19, 'gemini-4-neon'),
      pbBytes(20, Buffer.concat([pbBytes(1, 'model_enum'), pbBytes(2, 'MODEL_PLACEHOLDER_M535')])),
    ]);
    const genRow1 = Buffer.concat([pbBytes(1, genInner1), pbBytes(2, encodeVarint(1))]);
    db.prepare('INSERT INTO gen_metadata (data) VALUES (?)').run(genRow1);
    db.close();

    // Transcript-only fallback conversation
    const trFile = path.join(mockBrainDir, 'conv-tr-only', '.system_generated', 'logs', 'transcript.jsonl');
    fs.writeFileSync(
      trFile,
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        step_index: 0,
        created_at: new Date((nowSec + 10) * 1000).toISOString(),
        model: 'claude-sonnet-4-6-thinking',
        input_tokens: 400,
        cache_read_tokens: 1600,
        output_tokens: 200,
        thinking_tokens: 80,
      }) + '\n',
      'utf8'
    );

    const telCacheFile = path.join(tmpRoot, 'tel-cache.json');
    agyTelemetry.clearMemoryCache();
    const scan1 = agyTelemetry.scanAntigravityUsage({ antigravityDir: mockAgyDir, cacheFile: telCacheFile });
    check(
      scan1.enabled && scan1.dbCount === 1 && scan1.transcriptCount === 1 && scan1.turns.length === 3,
      'antigravity-telemetry scans SQLite step_type=15 + transcript fallback with exact turn count'
    );

    const t1 = scan1.turns.find((t) => t.turnId === 'agy:conv-sql-1:1');
    const t2 = scan1.turns.find((t) => t.turnId === 'agy:conv-sql-1:2');
    const t3 = scan1.turns.find((t) => t.turnId === 'agy:conv-tr-only:0');
    check(
      t1 &&
        t1.modelId === 'gemini-4-neon-xhigh' &&
        t1.modelName === 'Gemini 4 Neon (Extra High)' &&
        t1.inputTokens === 16500 &&
        t1.cacheReadTokens === 14000 &&
        t1.cacheWriteTokens === 500 &&
        t1.outputTokens === 300 &&
        t1.thinkingTokens === 120 &&
        t1.totalTokens === 16800 &&
        t1.ttftMs === 2400 &&
        t1.tokPerSec === 200 &&
        t1.freshInputTokens === 2000 &&
        t1.calibrated === true,
      'antigravity-telemetry decodes Protobuf UsageProto without double-counting and resolves Neon XHigh + TTFT + speed'
    );
    check(
      t2 &&
        t2.modelId === 'gemini-4-carbon-high' &&
        t2.cacheWriteTokens === 0 &&
        t2.inputTokens === 6000 &&
        t2.outputTokens === 250 &&
        t2.thinkingTokens === 100 &&
        t2.totalTokens === 6250,
      'antigravity-telemetry clamps negative varints to 0 and derives responseOutput from f3 - f9 when f10 is absent'
    );
    check(
      t3 &&
        t3.modelId === 'claude-sonnet-4-6-thinking' &&
        t3.inputTokens === 2000 &&
        t3.cacheReadTokens === 1600 &&
        t3.outputTokens === 200 &&
        t3.thinkingTokens === 80 &&
        t3.totalTokens === 2200 &&
        t3.calibrated === true,
      'antigravity-telemetry parses transcript.jsonl PLANNER_RESPONSE fallback without double-counting thinking tokens'
    );

    // Disk cache hit verification
    agyTelemetry.clearMemoryCache();
    const scan2 = agyTelemetry.scanAntigravityUsage({ antigravityDir: mockAgyDir, cacheFile: telCacheFile });
    check(
      scan2.cacheHits === 2 && scan2.reparsed === 0 && scan2.turns.length === 3,
      'antigravity-telemetry incremental fingerprint disk cache hits 100% without reparsing unchanged files'
    );

    // Reconciliation with token-stats.cjs: replaces DOM-estimated official turns while preserving relay turns
    tokenStats.resetStats({ source: 'all' });
    tokenStats.recordTurn({
      turnId: 'dom-est-1',
      source: 'official',
      modelName: 'Gemini 4 Neon极高',
      inputTokens: 0,
      outputTokens: 999,
      calibrated: false,
    });
    tokenStats.recordTurn({
      turnId: 'relay-keep-1',
      source: 'relay',
      modelName: 'Claude Opus 4.6',
      inputTokens: 500,
      outputTokens: 100,
      calibrated: true,
    });
    const aliasCheck = tokenStats.sanitizeTurn({
      source: 'official',
      modelName: 'Gemini 4 Neon极高',
      outputTokens: 50,
    });
    check(
      aliasCheck.modelId === 'gemini-4-neon-xhigh' && aliasCheck.modelName === 'Gemini 4 Neon (Extra High)',
      'token-stats canonicalizes translated Chinese model aliases (Gemini 4 Neon极高 -> Gemini 4 Neon (Extra High))'
    );

    const unified = tokenStats.getSummary({
      range: 'all',
      source: 'all',
      antigravityDir: mockAgyDir,
      telemetryCacheFile: telCacheFile,
    });
    check(
      unified.meta.telemetry.active === true &&
        unified.totals.turns === 4 &&
        unified.totals.calibratedTurns === 4 &&
        unified.totals.estimatedTurns === 0 &&
        unified.totals.totalTokens === 16800 + 6250 + 2200 + 600 &&
        unified.bySource.official.turns === 3 &&
        unified.bySource.relay.turns === 1,
      'token-stats reconciles SQLite/transcript official telemetry with relay turns while replacing DOM estimates (zero double-counting)'
    );
  }

  // =========================================================================
  // 3. suite/history-brain.cjs — search, regex, ReDoS guard, path safety, cleaner
  // =========================================================================
  {
    const historyBrain = require(path.join(root, 'suite', 'history-brain.cjs'));
    historyBrain.clearCache();

    const oldTime = new Date(Date.now() - 10 * 60 * 1000);
    const convA = path.join(brainDir, 'conv-alpha-1');
    const mediaDirA = path.join(convA, '.system_generated', 'logs', 'media');
    fs.mkdirSync(mediaDirA, { recursive: true });
    const logA = path.join(convA, '.system_generated', 'logs', 'transcript.jsonl');
    fs.writeFileSync(
      logA,
      [
        JSON.stringify({ type: 'USER_INPUT', step_index: 0, content: 'Inspect Zero-ASAR modular pipeline alphaToken42' }),
        JSON.stringify({ type: 'ASSISTANT_RESPONSE', step_index: 1, content: 'Verified modular architecture with zero residue.' }),
      ].join('\n') + '\n'
    );
    const artA = path.join(convA, 'report.md');
    fs.writeFileSync(artA, '# Audit Notes\nFound latency budget 125ms on route /api/suite/history.\n');
    const mediaA = path.join(mediaDirA, 'preview.bin');
    fs.writeFileSync(mediaA, Buffer.alloc(4096, 0x41));
    for (const p of [logA, artA, mediaA, mediaDirA, path.join(convA, '.system_generated', 'logs'), path.join(convA, '.system_generated'), convA]) {
      fs.utimesSync(p, oldTime, oldTime);
    }

    const convProtected = path.join(brainDir, 'conv-protected-2');
    fs.mkdirSync(convProtected, { recursive: true });
    const pbFile = path.join(convProtected, 'checkpoint.pb');
    fs.writeFileSync(pbFile, Buffer.alloc(512, 0x42));
    fs.utimesSync(pbFile, oldTime, oldTime);
    fs.utimesSync(convProtected, oldTime, oldTime);

    // Full-text + regex search
    const litRes = historyBrain.searchHistory({ brainDir, query: 'alphaToken42', refresh: true });
    check(
      litRes.ok &&
        litRes.matchedConversations === 1 &&
        litRes.results[0].convId === 'conv-alpha-1' &&
        litRes.results[0].matches[0].match === 'alphaToken42',
      'history-brain full-text search locates exact transcript hits with snippet segments'
    );
    const regRes = historyBrain.searchHistory({ brainDir, query: 'budget\\s+\\d+ms', regex: true, scope: 'artifacts', refresh: true });
    check(
      regRes.ok && regRes.matchedConversations === 1 && regRes.results[0].matches[0].match === 'budget 125ms',
      'history-brain regex search matches artifact files accurately'
    );

    // ReDoS millisecond rejection (< 200ms)
    const redosStart = Date.now();
    expectThrows(
      () => historyBrain.searchHistory({ brainDir, query: '(a+)+$', regex: true }),
      'history-brain rejects catastrophic nested-quantifier ReDoS regex (a+)+$'
    );
    expectThrows(
      () => historyBrain.searchHistory({ brainDir, query: '([a-z]+)*$', regex: true }),
      'history-brain rejects catastrophic ReDoS regex ([a-z]+)*$'
    );
    const redosElapsed = Date.now() - redosStart;
    check(redosElapsed < 200, `history-brain ReDoS rejection finishes fast (${redosElapsed}ms < 200ms)`);

    // Path traversal escape defense
    expectThrows(() => historyBrain.resolveSafeConvDir('../outside', brainDir), 'history-brain blocks ../ path traversal');
    expectThrows(() => historyBrain.resolveSafeConvDir('..\\outside', brainDir), 'history-brain blocks ..\\ path traversal');
    expectThrows(() => historyBrain.validateConvId('conv/nested'), 'history-brain blocks nested slash conversation IDs');

    // Brain storage scan & dry-run/safety guards (zero real Recycle Bin invocation)
    const storage = await historyBrain.scanBrainStorage({ brainDir, activeConvId: 'conv-alpha-1', refresh: true });
    const itemA = storage.items.find((it) => it.convId === 'conv-alpha-1');
    const itemP = storage.items.find((it) => it.convId === 'conv-protected-2');
    check(
      storage.ok &&
        itemA &&
        itemA.isActive === true &&
        itemA.cleanableBytes >= 4096 &&
        itemP &&
        itemP.hasProtectedFiles === true,
      'history-brain storage scan accurately counts cleanable bytes, active session, and protected .pb files'
    );

    await expectRejects(
      () => historyBrain.cleanBrainStorage({ brainDir, mode: 'cache', convIds: ['conv-alpha-1'], confirm: false }),
      'history-brain cleanBrainStorage requires explicit confirm: true'
    );
    const dryGuard = await historyBrain.cleanBrainStorage({
      brainDir,
      mode: 'conversation',
      convIds: ['conv-alpha-1', 'conv-protected-2'],
      activeConvId: 'conv-alpha-1',
      confirm: true,
      recentGuardMs: 0,
    });
    check(
      dryGuard.ok &&
        dryGuard.recycledTargets === 0 &&
        dryGuard.cleanedConversations === 0 &&
        dryGuard.skipped.length === 2 &&
        fs.existsSync(mediaA) &&
        fs.existsSync(pbFile),
      'history-brain cleanBrainStorage refuses to delete active sessions and protected .pb conversations'
    );
  }

  // =========================================================================
  // 4. suite/context-health.cjs — incremental offset, KV cliff, UNC/traversal, .antigravityignore, MCP audit
  // =========================================================================
  {
    const contextHealth = require(path.join(root, 'suite', 'context-health.cjs'));
    contextHealth.resetCache();

    const chConvId = 'conv-health-ci-1';
    const chLogDir = path.join(brainDir, chConvId, '.system_generated', 'logs');
    fs.mkdirSync(chLogDir, { recursive: true });
    const chLog = path.join(chLogDir, 'transcript.jsonl');

    const step1 = JSON.stringify({
      step_index: 0,
      model: 'gemini-3.1-pro',
      usage: { input_tokens: 800, output_tokens: 400, cache_read_input_tokens: 9200 },
    });
    fs.writeFileSync(chLog, step1 + '\n');
    const home = contextHealth.readTranscriptMetrics('home');
    check(home.convId === 'home' && !home.found && home.steps.length === 0, 'new chat never picks up a previous transcript');
    check(['gemini-pro-orchestrator','gemini-helium-test','Orchestrator (Neon)'].every(name =>
      contextHealth.resolveContextWindow(name) === 1000000) &&
      contextHealth.resolveContextWindow('unrelated-neon') === 200000 &&
      contextHealth.resolveContextWindow('gemini-helium-test',270000) === 270000,
      'known context aliases are estimated conservatively and explicit limits win');
    for (const [dir,file] of [['config/skills/user','SKILL.md'],['config/plugins/tool/skills/helper','SKILL.md'],
        ['antigravity/builtin/skills/demo','SKILL.md'],['config/plugins/tool/rules','tool.md']]) {
      fs.mkdirSync(path.join(geminiDir,dir),{recursive:true});
      fs.writeFileSync(path.join(geminiDir,dir,file),'fixture');
    }
    const diag = contextHealth.diagnose({convId:'home',model:'custom',contextWindow:270000});
    check(diag.context.windowSource==='configured' && diag.context.usedTokens===0 && diag.context.contextWindow===270000 &&
      diag.bloat.skills.count>=3 && diag.bloat.rules.items.some(rule=>rule.name==='tool.md'),
      'home report uses configured model window and includes plugin rules, user and built-in skills');
    const m1 = contextHealth.readTranscriptMetrics(chConvId);
    const m1Again = contextHealth.readTranscriptMetrics(chConvId);
    check(
      m1.found &&
        m1.steps.length === 1 &&
        m1.bytesReadIncremental === m1.fileSize &&
        m1Again.bytesReadIncremental === 0,
      'context-health parses initial transcript step and skips unchanged re-read (0 bytes incremental)'
    );

    const step2 = JSON.stringify({
      step_index: 1,
      model: 'gemini-3.1-pro',
      usage: { input_tokens: 1200, output_tokens: 500, cache_read_input_tokens: 10800 },
    });
    const step3 = JSON.stringify({
      step_index: 2,
      model: 'gemini-3.1-pro',
      usage: { input_tokens: 13200, output_tokens: 600, cache_read_input_tokens: 1800 },
    });
    fs.appendFileSync(chLog, step2 + '\n' + step3 + '\n');
    const m2 = contextHealth.readTranscriptMetrics(chConvId);
    check(
      m2.steps.length === 3 &&
        m2.bytesReadIncremental === m2.fileSize - m1.fileSize &&
        m2.steps[0].totalPromptTokens === 10000,
      'context-health incremental byte-offset parsing reads only newly appended bytes without duplicating earlier steps'
    );

    const cacheHealth = contextHealth.analyzeCacheHealth(m2.steps);
    check(
      cacheHealth.status === 'cliff_drop' && cacheHealth.cliffAlert !== null && cacheHealth.latestHitRate < 20,
      'context-health detects KV Prompt Cache cliff-drop accurately'
    );

    // Mixed-slash UNC & traversal write blocking
    expectThrows(
      () => contextHealth.applyIgnoreRecommendations('/\\\\server\\share', ['node_modules/']),
      'context-health rejects mixed-slash UNC workspace paths (/\\\\)'
    );
    expectThrows(
      () => contextHealth.applyIgnoreRecommendations('\\\\server\\share\\proj', ['node_modules/']),
      'context-health rejects UNC network paths (\\\\)'
    );
    expectThrows(
      () => contextHealth.applyIgnoreRecommendations(path.join(tmpRoot, 'does-not-exist', '..', 'missing-ws'), ['dist/']),
      'context-health rejects non-existent traversal workspace paths'
    );

    // Idempotent .antigravityignore writing
    const wsDir = path.join(tmpRoot, 'demo-workspace');
    fs.mkdirSync(wsDir, { recursive: true });
    const w1 = contextHealth.applyIgnoreRecommendations(wsDir, ['node_modules/', 'dist/']);
    const w2 = contextHealth.applyIgnoreRecommendations(wsDir, ['node_modules/', 'dist/', 'coverage/']);
    const w3 = contextHealth.applyIgnoreRecommendations(wsDir, ['node_modules/', 'dist/', 'coverage/']);
    const igContent = fs.readFileSync(path.join(wsDir, '.antigravityignore'), 'utf8');
    check(
      w1.ok &&
        w1.written === true &&
        w1.addedCount === 2 &&
        w2.addedCount === 1 &&
        w2.addedPatterns[0] === 'coverage/' &&
        w3.written === false &&
        w3.addedCount === 0 &&
        igContent.split('node_modules/').length === 2,
      'context-health writes .antigravityignore idempotently without duplicating existing rules'
    );

    // MCP bloat audit must NEVER leak secret keys or env credentials
    const mcpFile = path.join(geminiDir, 'antigravity', 'mcp_config.json');
    const secretVal = ['sk', 'super', 'secret', 'ci', 'token', '999999'].join('-');
    const ghPatVal = ['ghp', 'a'.repeat(20) + '1234'].join('_');
    fs.writeFileSync(
      mcpFile,
      JSON.stringify({
        mcpServers: {
          'demo-mcp': {
            command: 'node',
            args: ['server.js'],
            env: { API_KEY: secretVal, GITHUB_TOKEN: ghPatVal },
          },
        },
      })
    );
    const bloat = contextHealth.analyzeBloat({ workspace: wsDir });
    const bloatJson = JSON.stringify(bloat);
    check(
      bloat.mcp.totalCount === 1 && !bloatJson.includes(secretVal) && !bloatJson.includes(ghPatVal),
      'context-health MCP bloat audit counts servers with zero credential leakage'
    );
  }

  // =========================================================================
  // 5. suite/notifier.cjs + suite/network-doctor.cjs — SSRF, Toast XML, Redaction, 6-dim
  // =========================================================================
  {
    const notifier = require(path.join(root, 'suite', 'notifier.cjs'));
    const doctor = require(path.join(root, 'suite', 'network-doctor.cjs'));
    notifier.resetRuntimeStateForTests();

    // Webhook SSRF & non-HTTPS protection
    const blockedUrls = [
      'https://169.254.169.254/latest/meta-data/',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::ffff:169.254.169.254]/hook',
      'https://[::ffff:a9fe:a9fe]/hook',
      'http://[fd00:ec2::254]/hook',
      'http://0.0.0.0:8080/hook',
      'https://metadata.google.internal/computeMetadata/v1/',
      'http://100.100.100.200/latest/meta-data/',
      'http://[fe80::1]/hook',
      'http://hooks.example.com/insecure',
      'file:///C:/Windows/win.ini',
      'https://admin:hunter2@hooks.example.com/secret',
    ];
    for (const u of blockedUrls) {
      expectThrows(() => notifier.validateWebhookUrl(u), `notifier blocks disallowed webhook URL: ${u}`);
    }
    check(
      notifier.validateWebhookUrl('https://open.feishu.cn/open-apis/bot/v2/hook/abcdef123456').startsWith('https://open.feishu.cn/'),
      'notifier accepts valid HTTPS webhook URLs'
    );
    notifier.saveConfig({
      webhook: {
        enabled: true,
        provider: 'feishu',
        url: 'https://open.feishu.cn/open-apis/bot/v2/hook/secret-hook-token-9876',
        secret: 'signing-secret-xyz',
      },
    });
    const pubCfg = notifier.getPublicConfig();
    check(
      pubCfg.webhook.urlConfigured === true &&
        pubCfg.webhook.hasSecret === true &&
        !JSON.stringify(pubCfg).includes('secret-hook-token-9876') &&
        !JSON.stringify(pubCfg).includes('signing-secret-xyz'),
      'notifier getPublicConfig masks webhook URL tokens and never exposes signing secrets'
    );

    // Windows Toast static script XML & command-injection safety
    check(
      notifier.STATIC_WINDOWS_TOAST_PS.includes('CreateTextNode') &&
        notifier.STATIC_WINDOWS_TOAST_PS.includes('$env:AGY_TOAST_TITLE') &&
        !notifier.STATIC_WINDOWS_TOAST_PS.includes('Invoke-Expression'),
      'notifier Windows Toast uses static PowerShell with env vars and XML CreateTextNode (zero injection)'
    );
    const fakeToastKey = ['sk', '1234567890abcdef'].join('-');
    const toastDry = await notifier.sendWindowsToast(
      {
        eventType: 'completed',
        title: 'Done <script>&"$(calc)"',
        summary: `Path C:\\Users\\Alex Smith\\repo\\app.js user=alice@example.test ${fakeToastKey}`,
      },
      { dryRun: true }
    );
    check(
      toastDry.ok &&
        toastDry.dryRun === true &&
        toastDry.envKeys.includes('AGY_TOAST_TITLE') &&
        toastDry.envKeys.includes('AGY_TOAST_BODY') &&
        !toastDry.payload.body.includes('Alex Smith') &&
        !toastDry.payload.body.includes('alice@example.test') &&
        !toastDry.payload.body.includes(fakeToastKey),
      'notifier Toast dry-run strips spaced Windows usernames, emails and API keys cleanly'
    );

    // Spaced username + credentials redaction in both notifier and network-doctor
    const fakeSampleKey = ['sk', 'livekey123456789'].join('-');
    const dirtySample =
      `Failed at C:\\Users\\Alex Smith\\AppData\\Local\\log.txt and /Users/Alex Smith/work/a.js for bob@example.test via http://admin:pw123@proxy.local:7890 with ${fakeSampleKey}`;
    const cleanNotif = notifier.redactSensitiveText(dirtySample, 400);
    const cleanDoc = doctor.redactSensitiveString(dirtySample);
    for (const [label, out] of [['notifier', cleanNotif], ['network-doctor', cleanDoc]]) {
      check(
        !out.includes('Alex Smith') &&
          !out.includes('bob@example.test') &&
          !out.includes('pw123') &&
          !out.includes(fakeSampleKey) &&
          out.includes('C:\\Users\\[user]\\') &&
          out.includes('/Users/[user]/'),
        `${label} redacts spaced usernames (C:\\Users\\Alex Smith\\...), emails, proxy passwords and API keys`
      );
    }

    // 6-dimension network-doctor report structure (100% mocked, 0 live network / 0 real PowerShell)
    const diagReport = await doctor.runDiagnostics({
      registryOutput: '    ProxyEnable    REG_DWORD    0x1\n    ProxyServer    REG_SZ    127.0.0.1:7890\n    ProxyOverride    REG_SZ    localhost;127.0.0.1;<local>\n',
      env: {},
      reverseProxyEnabled: false,
      tcpProbe: async () => ({ ok: true, latencyMs: 2 }),
      tlsProbe: async (_h, _p, ctx) => ({ ok: true, latencyMs: ctx.mode === 'proxy' ? 85 : 140, protocol: 'TLSv1.3' }),
      localHttpGet: async (port) =>
        port === 19823
          ? { ok: true, statusCode: 200, latencyMs: 3, json: { ok: true, service: 'antigravity-account-switcher', pid: 4321, activeRequests: 0 } }
          : { ok: false, statusCode: 0, errorCode: 'ECONNREFUSED' },
      execFileRunner: async () => ({
        stdout: JSON.stringify({
          processes: [{ pid: 9999, name: 'language_server.exe', memoryMB: 180.5, totalConnections: 4, proxyConnections: 2, directHttpsConnections: 0 }],
          antigravityProcessCount: 1,
          antigravityTotalMemoryMB: 410.0,
        }),
      }),
    });
    const dimIds = diagReport.dimensions.map((d) => d.id);
    check(
      diagReport.dimensions.length === 6 &&
        dimIds.includes('systemProxy') &&
        dimIds.includes('cloudcodeTls') &&
        dimIds.includes('geminiTls') &&
        dimIds.includes('daemon19823') &&
        dimIds.includes('reverseProxy19824') &&
        dimIds.includes('languageServer') &&
        diagReport.score >= 85 &&
        diagReport.score <= 100 &&
        typeof diagReport.plainText?.zh === 'string' &&
        typeof diagReport.plainText?.en === 'string',
      'network-doctor produces a complete 6-dimension redacted diagnostic report with bilingual plainText'
    );
  }

  // =========================================================================
  // 6. antigravity-gemini-pet/core/pet-widget.js & /api/suite/pet-assets — v3.0 contract & security
  // =========================================================================
  {
    const petPath = path.join(root, 'antigravity-gemini-pet', 'core', 'pet-widget.js');
    const petSrc = fs.readFileSync(petPath, 'utf8');
    new vm.Script(petSrc, { filename: 'pet-widget.js' });
    check(true, 'pet-widget.js parses cleanly with vm.Script');

    check(
      /DEFAULT_SIZE_PX\s*=\s*96\b/.test(petSrc),
      'pet-widget.js uses refined compact default size (96px)'
    );

    const actBlock = petSrc.match(/const\s+ACTIONS\s*=\s*\{[\s\S]*?\n\s*\};/);
    const actionKeys = actBlock ? [...actBlock[0].matchAll(/^\s{4}([a-zA-Z0-9_]+)\s*:\s*\{/gm)].map((m) => m[1]) : [];
    check(actionKeys.length >= 100, `pet-widget.js defines full 106-action dsh-pet catalog (found ${actionKeys.length})`);

    const festBlock = petSrc.match(/const\s+FESTIVALS\s*=\s*\{[\s\S]*?\n\s*\};/);
    const festKeys = festBlock ? [...festBlock[0].matchAll(/^\s{4}([a-zA-Z0-9_]+)\s*:\s*\{/gm)].map((m) => m[1]) : [];
    const expectedFestivals = ['none', 'spring', 'christmas', 'midautumn', 'halloween', 'dragonboat', 'valentine', 'birthday', 'latenight'];
    check(
      festKeys.length >= 9 && expectedFestivals.every((k) => festKeys.includes(k)),
      `pet-widget.js defines all 9 solar/lunar festival themes (found ${festKeys.length})`
    );

    const zValues = [...petSrc.matchAll(/z-index:\s*(\d+)/g)].map((m) => Number(m[1]));
    const topLayerZ = zValues.filter((z) => z >= 100);
    check(
      topLayerZ.length >= 4 && topLayerZ.every((z) => z >= 9920 && z <= 9940),
      `pet-widget.js fixed z-index layers stay strictly within 9920-9940 (${topLayerZ.join(', ')})`
    );

    const externalUrls = [...petSrc.matchAll(/https?:\/\/[^\s"'`<>)]+/g)]
      .map((m) => m[0])
      .filter((u) => u !== 'http://www.w3.org/2000/svg' && !/^http:\/\/127\.0\.0\.1:19823(?:\/|$)/.test(u));
    check(externalUrls.length === 0, 'pet-widget.js has zero external internet URLs (loopback assets + offline SVG only)');

    check(
      petSrc.includes('window.__agyGeminiPet =') &&
        petSrc.includes('window.__agyGeminiPetCleanup =') &&
        petSrc.includes('openMenu') &&
        petSrc.includes('setFestival') &&
        petSrc.includes('setRandomPool') &&
        petSrc.includes('getRandomPool') &&
        petSrc.includes('setSizePx') &&
        petSrc.includes('setBubblesEnabled') &&
        petSrc.includes('mountSettingsPanel') &&
        petSrc.includes('buildWorkOverlaySvg') &&
        petSrc.includes('detectLiveWorkState') &&
        petSrc.includes('tool_search') &&
        petSrc.includes('tool_code') &&
        petSrc.includes('writing') &&
        petSrc.includes('triggerWuPalm') &&
        petSrc.includes('dockToComposer') &&
        petSrc.includes('agp-awaiting-page') &&
        petSrc.includes('isFormalWorkspaceReady') &&
        petSrc.includes('randomAllAvailable') &&
        petSrc.includes('hydrateRemotePrefs') &&
        petSrc.includes('hasLoadedWebms') &&
        !petSrc.includes('class="agp-quickbar"'),
      'pet-widget.js exposes v4.0 API (106-action catalog, randomAllAvailable, splash hide gate, remote prefs sync, wide 16:9 bbox right-dock, Control Center embedded settings & zero-residual cleanup)'
    );

    // Verify i18n engine protects model selector text node & control center uses hysteresis deadband
    const i18nEngineSrc = fs.readFileSync(path.join(root, 'antigravity-claude-skin', 'i18n', 'engine-template.js'), 'utf8');
    check(
      i18nEngineSrc.includes("'model-selector-trigger'"),
      'i18n engine skips model-selector-trigger so React model switching never freezes'
    );
    const ccSrc = fs.readFileSync(path.join(root, 'suite', 'control-center.js'), 'utf8');
    check(
      ccSrc.includes('HYSTERESIS_PX'),
      'control-center.js applies hysteresis deadband to prevent composer pill bar oscillation'
    );

    // Verify v4.0 poster PNG, native 720p WebMs, 7 WAV sounds & MIT attribution exist on disk
    const spritesDir = path.join(root, 'antigravity-gemini-pet', 'assets', 'sprites');
    const webmDir = path.join(root, 'antigravity-gemini-pet', 'assets', 'webm');
    const soundsDir = path.join(root, 'antigravity-gemini-pet', 'assets', 'sounds');
    const licenseTxt = fs.readFileSync(path.join(root, 'antigravity-gemini-pet', 'THIRD_PARTY_LICENSES.md'), 'utf8');
    check(
      fs.existsSync(path.join(spritesDir, 'idle.png')) &&
        fs.readdirSync(spritesDir).filter((f) => f.endsWith('.png')).length === 1 &&
        fs.existsSync(path.join(webmDir, 'idle.webm')) &&
        fs.existsSync(path.join(webmDir, 'eat_token.webm')) &&
        fs.readdirSync(soundsDir).filter((f) => f.endsWith('.wav')).length >= 7 &&
        licenseTxt.includes('PC2005-cloud/dsh-pet') &&
        licenseTxt.includes('oliverpan0755/antigravity-pet'),
      'antigravity-gemini-pet v4.0 ships clean frame-0 idle.png poster (legacy PNGs purged), native 24fps WebMs, 7 WAV sounds & dsh-pet/antigravity-pet MIT attribution'
    );

    // Verify /api/suite/pet-assets & /api/suite/pet-prefs backend handlers
    const { handleSuiteApi } = await import(pathToFileURL(path.join(root, 'suite', 'api.mjs')).href);
    const { Readable } = await import('node:stream');
    const mockInvoke = async (method, urlPath, headers = {}, bodyObj = null) => {
      const payload = bodyObj ? [Buffer.from(JSON.stringify(bodyObj))] : [];
      const req = Readable.from(payload);
      req.method = method;
      req.url = urlPath;
      req.headers = { host: '127.0.0.1:19823', ...(bodyObj ? { 'content-type': 'application/json' } : {}), ...headers };
      return await new Promise((resolve) => {
        const chunks = [];
        let statusCode = 200;
        let respHeaders = {};
        const res = {
          writeHead(code, hdrs) { statusCode = code; respHeaders = hdrs || {}; },
          write(chunk) { chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); return true; },
          end(chunk) {
            if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            resolve({ statusCode, headers: respHeaders, body: Buffer.concat(chunks) });
          },
          on() {},
          once() {},
          emit() {},
          removeListener() {},
          destroy() { resolve({ statusCode, headers: respHeaders, body: Buffer.concat(chunks) }); },
        };
        const pathname = urlPath.split('?')[0];
        Promise.resolve(handleSuiteApi(req, res, pathname)).then((handled) => {
          if (!handled) resolve({ statusCode: 404, headers: {}, body: Buffer.alloc(0) });
        });
      });
    };

    const settingsMod = require(path.join(root, 'suite', 'settings.cjs'));
    settingsMod.writeSettings({ geminiPet: true });
    const manifestRes = await mockInvoke('GET', '/api/suite/pet-assets');
    const manifestJson = JSON.parse(manifestRes.body.toString('utf8'));
    check(
      manifestRes.statusCode === 200 &&
        manifestJson.ok === true &&
        !!manifestJson.assets.sprites?.idle &&
        !!manifestJson.assets.webm?.idle &&
        !!manifestJson.assets.sounds?.palm,
      '/api/suite/pet-assets returns clean v4.0 sprite/webm/sound manifest when geminiPet is enabled'
    );

    // Verify /api/suite/pet-prefs persistence & sanitization across restarts
    const savePrefsRes = await mockInvoke('POST', '/api/suite/pet-prefs', {}, {
      prefs: { showBubbles: false, sizePx: 110, randomAllAvailable: true, unknownHackKey: 'drop-me' },
    });
    const savedPrefsJson = JSON.parse(savePrefsRes.body.toString('utf8'));
    const readPrefsRes = await mockInvoke('GET', '/api/suite/pet-prefs');
    const readPrefsJson = JSON.parse(readPrefsRes.body.toString('utf8'));
    check(
      savePrefsRes.statusCode === 200 &&
        savedPrefsJson.ok === true &&
        readPrefsRes.statusCode === 200 &&
        readPrefsJson.prefs.showBubbles === false &&
        readPrefsJson.prefs.sizePx === 110 &&
        readPrefsJson.prefs.randomAllAvailable === true &&
        readPrefsJson.prefs.unknownHackKey === undefined,
      '/api/suite/pet-prefs persists allowlisted pet preferences across port restarts and strips unknown keys'
    );

    const pngRes = await mockInvoke('GET', '/api/suite/pet-assets/sprites/idle.png');
    check(
      pngRes.statusCode === 200 &&
        pngRes.headers['Content-Type'] === 'image/png' &&
        pngRes.body.slice(0, 4).toString('hex') === '89504e47',
      '/api/suite/pet-assets serves valid PNG sprite binary with image/png header'
    );

    const rangeRes = await mockInvoke('GET', '/api/suite/pet-assets/webm/idle.webm', { range: 'bytes=0-1023' });
    check(
      rangeRes.statusCode === 206 &&
        rangeRes.headers['Content-Type'] === 'video/webm' &&
        rangeRes.body.length === 1024,
      '/api/suite/pet-assets supports HTTP 206 Range streaming for 24fps WebM video'
    );

    // Verify zero-dependency VP9-Alpha extractor + /api/suite/pet-assets/webm-alpha/* for macOS WKWebView
    const webmAlphaMod = require(path.join(root, 'antigravity-gemini-pet', 'core', 'webm-alpha-extract.cjs'));
    const allWebms = fs.readdirSync(webmDir).filter((f) => f.endsWith('.webm'));
    let extractedOk = 0;
    for (const f of allWebms) {
      const out = webmAlphaMod.extractWebmAlpha(fs.readFileSync(path.join(webmDir, f)));
      if (out && Buffer.isBuffer(out.buffer) && out.frames > 0 && out.keyframes > 0) extractedOk += 1;
    }
    check(
      extractedOk === allWebms.length && allWebms.length >= 18,
      `webm-alpha-extract.cjs extracts lossless VP9 alpha streams for all ${allWebms.length} WebM animations`
    );

    const alphaFullRes = await mockInvoke('GET', '/api/suite/pet-assets/webm-alpha/idle.webm');
    const alphaRangeRes = await mockInvoke('GET', '/api/suite/pet-assets/webm-alpha/idle.webm', { range: 'bytes=0-1023' });
    const alphaTravRes = await mockInvoke('GET', '/api/suite/pet-assets?kind=webm-alpha&file=../../suite/settings.cjs');
    check(
      !!manifestJson.assets.webmAlpha?.idle &&
        alphaFullRes.statusCode === 200 &&
        alphaFullRes.headers['Content-Type'] === 'video/webm' &&
        alphaFullRes.body.length > 50000 &&
        alphaRangeRes.statusCode === 206 &&
        alphaRangeRes.body.length === 1024 &&
        (alphaTravRes.statusCode === 400 || alphaTravRes.statusCode === 403),
      '/api/suite/pet-assets/webm-alpha serves cached VP9 alpha streams with HTTP 206 Range and path traversal guard'
    );

    const macPetSrc = fs.readFileSync(path.join(root, 'antigravity-gemini-pet', 'core', 'macos-desktop-pet.js'), 'utf8');
    check(
      macPetSrc.includes('userContentController:didReceiveScriptMessage:') &&
        !macPetSrc.includes("protocols: ['WKScriptMessageHandler']") &&
        !macPetSrc.includes('.CGColor') &&
        !/evaluateJavaScriptCompletionHandler\([^)]*,\s*null\s*\)/.test(macPetSrc) &&
        macPetSrc.includes('NSEvent.mouseLocation') &&
        macPetSrc.includes('setFrameOrigin') &&
        macPetSrc.includes('setIgnoresMouseEvents'),
      'macos-desktop-pet.js implements JXA-safe script message handler, NSEvent multi-screen drag, and hitRects click-through'
    );

    const travRes = await mockInvoke('GET', '/api/suite/pet-assets?kind=sprites&file=../../suite/settings.cjs');
    check(travRes.statusCode === 400 || travRes.statusCode === 403, '/api/suite/pet-assets rejects path traversal attempts');

    settingsMod.writeSettings({ geminiPet: false });
    const disabledRes = await mockInvoke('GET', '/api/suite/pet-assets');
    const disabledHtmlRes = await mockInvoke('GET', '/api/suite/pet-desktop-html');
    check(
      disabledRes.statusCode === 403 && disabledHtmlRes.statusCode === 403,
      '/api/suite/pet-assets and /api/suite/pet-desktop-html return 403 when geminiPet is toggled off'
    );
    settingsMod.writeSettings({ geminiPet: true });

    // Verify opt-in Desktop Free-Float APIs (/api/suite/pet-prefs, /api/suite/pet-state, /api/suite/pet-desktop-html)
    const floatPrefsRes = await mockInvoke('POST', '/api/suite/pet-prefs', {}, {
      prefs: { desktopFloat: true, desktopAlwaysOnTop: false, desktopX: 999999, desktopY: -999999 },
    });
    const floatPrefsJson = JSON.parse(floatPrefsRes.body.toString('utf8'));
    check(
      floatPrefsRes.statusCode === 200 &&
        floatPrefsJson.prefs.desktopFloat === true &&
        floatPrefsJson.prefs.desktopAlwaysOnTop === false &&
        floatPrefsJson.prefs.desktopX === 32768 &&
        floatPrefsJson.prefs.desktopY === -16384,
      '/api/suite/pet-prefs persists desktopFloat/desktopAlwaysOnTop and clamps desktop coordinates safely'
    );

    const xSiteStateRes = await mockInvoke('GET', '/api/suite/pet-state', { origin: 'https://evil.example' });
    const xSiteHtmlRes = await mockInvoke('GET', '/api/suite/pet-desktop-html', { origin: 'https://evil.example' });
    check(
      xSiteStateRes.statusCode === 403 && xSiteHtmlRes.statusCode === 403,
      '/api/suite/pet-state and /api/suite/pet-desktop-html block cross-site origins with 403'
    );

    const htmlRes = await mockInvoke('GET', '/api/suite/pet-desktop-html');
    const htmlBody = htmlRes.body.toString('utf8');
    check(
      htmlRes.statusCode === 200 &&
        String(htmlRes.headers['Content-Type'] || '').includes('text/html') &&
        htmlBody.includes('__AGY_DESKTOP_PET__') &&
        htmlBody.includes('/api/suite/pet-state'),
      '/api/suite/pet-desktop-html serves standalone transparent desktop pet renderer HTML'
    );

    const beforeStateRes = await mockInvoke('GET', '/api/suite/pet-state');
    const beforeVer = JSON.parse(beforeStateRes.body.toString('utf8')).state.prefsVersion;
    await mockInvoke('POST', '/api/suite/pet-state', {}, { role: 'host', hostReady: true, platform: 'win32' });
    await mockInvoke('POST', '/api/suite/pet-state', {}, { role: 'desktop', desktopActive: true });
    await mockInvoke('POST', '/api/suite/pet-state', {}, { role: 'main', workState: 'work_tool', command: { type: 'fireworks', payload: {} } });
    await mockInvoke('POST', '/api/suite/pet-prefs', {}, { prefs: { desktopFloat: false } });
    const afterStateRes = await mockInvoke('GET', '/api/suite/pet-state');
    const afterState = JSON.parse(afterStateRes.body.toString('utf8')).state;
    check(
      afterStateRes.statusCode === 200 &&
        afterState.workState === 'work_tool' &&
        afterState.command?.type === 'fireworks' &&
        afterState.command?.seq >= 1 &&
        afterState.desktopActive === true &&
        afterState.hostReady === true &&
        afterState.prefsVersion > beforeVer &&
        afterState.prefs?.desktopFloat === false,
      '/api/suite/pet-state tracks workState, command sequence, host/desktop heartbeats, and prefsVersion bumps'
    );
    await mockInvoke('POST', '/api/suite/pet-state', {}, { role: 'desktop', desktopActive: false });
    const clearedState = JSON.parse((await mockInvoke('GET', '/api/suite/pet-state')).body.toString('utf8')).state;
    check(clearedState.desktopActive === false, '/api/suite/pet-state clears desktopActive immediately when floating window closes');

    // Verify Electron main-process desktop window manager (desktop-window.cjs)
    const desktopWinMod = require(path.join(root, 'antigravity-gemini-pet', 'core', 'desktop-window.cjs'));
    const mockIpcHandlers = new Map();
    const mockAppHandlers = new Map();
    const createdWins = [];
    let mockCursor = { x: 1200, y: 700 };
    class MockBrowserWindow {
      constructor(opts) {
        this.opts = opts;
        this.bounds = { x: opts.x, y: opts.y, width: opts.width, height: opts.height };
        this.destroyed = false;
        this.ignoreMouse = null;
        this.alwaysOnTop = [opts.alwaysOnTop, 'normal'];
        this.loadedUrl = '';
        this.events = new Map();
        this.webContents = { send: () => {} };
        createdWins.push(this);
      }
      on(ev, fn) { this.events.set(ev, [...(this.events.get(ev) || []), fn]); }
      once(ev, fn) { this.on(ev, fn); }
      emit(ev, ...args) { for (const fn of (this.events.get(ev) || [])) fn(...args); }
      isDestroyed() { return this.destroyed; }
      getBounds() { return { ...this.bounds }; }
      setBounds(b) { this.bounds = { ...b }; }
      setAlwaysOnTop(flag, level) { this.alwaysOnTop = [flag, level]; }
      setVisibleOnAllWorkspaces() {}
      setIgnoreMouseEvents(ignore, opts) { this.ignoreMouse = { ignore, opts }; }
      showInactive() {}
      show() {}
      loadURL(url) { this.loadedUrl = url; return Promise.resolve(); }
      destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.emit('closed');
      }
      static getAllWindows() { return createdWins.filter((w) => !w.destroyed); }
    }
    const mockElectron = {
      BrowserWindow: MockBrowserWindow,
      app: {
        isReady: () => true,
        whenReady: () => Promise.resolve(),
        on(ev, fn) { mockAppHandlers.set(ev, [...(mockAppHandlers.get(ev) || []), fn]); },
      },
      ipcMain: {
        on(ch, fn) { mockIpcHandlers.set(ch, fn); },
      },
      screen: {
        getAllDisplays: () => [
          { workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
          { workArea: { x: 1920, y: 0, width: 1920, height: 1040 } },
        ],
        getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }),
        getCursorScreenPoint: () => ({ ...mockCursor }),
      },
      Menu: { buildFromTemplate: () => ({ popup() {} }) },
    };
    const mockDataDir = path.join(tmpRoot, 'desktop-win-data');
    fs.mkdirSync(mockDataDir, { recursive: true });
    const mockPrefsPath = path.join(mockDataDir, 'pet-prefs.json');
    const mockSettingsPath = path.join(mockDataDir, 'suite-settings.json');
    fs.writeFileSync(mockSettingsPath, JSON.stringify({ geminiPet: true }), 'utf8');
    fs.writeFileSync(mockPrefsPath, JSON.stringify({ desktopFloat: false, sizePx: 96, showBubbles: true }), 'utf8');
    const postedEvents = [];
    const manager = desktopWinMod.createDesktopPetManager({
      electron: mockElectron,
      suiteRoot: root,
      petPrefsFile: mockPrefsPath,
      settingsFile: mockSettingsPath,
      postJson: (urlPath, payload) => { postedEvents.push({ urlPath, payload }); return Promise.resolve(); },
    });
    manager.start();
    check(
      createdWins.length === 0 && manager.getWindow() === null,
      'desktop-window.cjs creates zero extra BrowserWindows when desktopFloat is default false'
    );

    fs.writeFileSync(mockPrefsPath, JSON.stringify({ desktopFloat: true, desktopAlwaysOnTop: true, sizePx: 96, showBubbles: true }), 'utf8');
    manager.sync(true);
    const petWin = manager.getWindow();
    check(
      !!petWin &&
        petWin.opts.transparent === true &&
        petWin.opts.frame === false &&
        petWin.opts.skipTaskbar === true &&
        petWin.__agyDesktopPetWindow === true &&
        petWin.ignoreMouse?.ignore === true &&
        petWin.ignoreMouse?.opts?.forward === true &&
        petWin.loadedUrl.includes('/api/suite/pet-desktop-html'),
      'desktop-window.cjs creates transparent frameless click-through window only when desktopFloat is turned on'
    );

    // Multi-monitor DPI-safe drag across primary + secondary display
    const initBounds = petWin.getBounds();
    const senderEvt = { sender: petWin.webContents };
    mockCursor = { x: 1000, y: 600 };
    mockIpcHandlers.get('agy-pet-drag-start')(senderEvt);
    mockCursor = { x: 2400, y: 450 };
    mockIpcHandlers.get('agy-pet-drag-move')(senderEvt);
    mockIpcHandlers.get('agy-pet-drag-end')(senderEvt);
    const draggedBounds = petWin.getBounds();
    const persistedAfterDrag = JSON.parse(fs.readFileSync(mockPrefsPath, 'utf8'));
    check(
      draggedBounds.x === initBounds.x + 1400 &&
        draggedBounds.y === initBounds.y - 150 &&
        draggedBounds.width === initBounds.width &&
        draggedBounds.height === initBounds.height &&
        persistedAfterDrag.desktopX === draggedBounds.x &&
        persistedAfterDrag.desktopY === draggedBounds.y,
      'desktop-window.cjs drags smoothly across dual monitors with fixed dimensions and persists desktopX/desktopY'
    );

    // Click-through toggle + Return-to-App IPC
    mockIpcHandlers.get('agy-pet-ignore-mouse')(senderEvt, false);
    const interactiveIgnore = petWin.ignoreMouse?.ignore;
    mockIpcHandlers.get('agy-pet-ignore-mouse')(senderEvt, true);
    const passthroughIgnore = petWin.ignoreMouse?.ignore;
    mockIpcHandlers.get('agy-pet-return-to-app')(senderEvt);
    const persistedAfterReturn = JSON.parse(fs.readFileSync(mockPrefsPath, 'utf8'));
    check(
      interactiveIgnore === false &&
        passthroughIgnore === true &&
        petWin.isDestroyed() &&
        manager.getWindow() === null &&
        persistedAfterReturn.desktopFloat === false,
      'desktop-window.cjs toggles mouse pass-through accurately and returns to app cleanly via IPC'
    );

    // Closing last non-pet main window auto-destroys floating pet window
    fs.writeFileSync(mockPrefsPath, JSON.stringify({ desktopFloat: true, sizePx: 96, showBubbles: true }), 'utf8');
    manager.sync(true);
    const petWin2 = manager.getWindow();
    const fakeMainWin = new MockBrowserWindow({ x: 0, y: 0, width: 1200, height: 800 });
    for (const fn of (mockAppHandlers.get('browser-window-created') || [])) fn({}, fakeMainWin);
    fakeMainWin.destroy();
    check(
      !!petWin2 && petWin2.isDestroyed() && manager.getWindow() === null,
      'desktop-window.cjs auto-destroys floating window when last Antigravity main window closes'
    );

    // Toggling geminiPet off in suite-settings destroys floating window
    manager.sync(true);
    const petWin3 = manager.getWindow();
    fs.writeFileSync(mockSettingsPath, JSON.stringify({ geminiPet: false }), 'utf8');
    manager.sync(true);
    check(
      !!petWin3 && petWin3.isDestroyed() && manager.getWindow() === null,
      'desktop-window.cjs destroys floating window immediately when geminiPet module is disabled'
    );
    manager.dispose();

    // Verify CDP target discovery excludes /api/suite/pet-desktop-html so live-reload never injects bundle into desktop pet
    const cdpDiscovery = require(path.join(root, 'antigravity-claude-skin', 'tools', 'cdp-discovery.cjs'));
    check(
      cdpDiscovery.isCommittedAppFrame(
        { url: 'http://127.0.0.1:19823/api/suite/pet-desktop-html?platform=win32', securityOrigin: 'http://127.0.0.1:19823', loaderId: 'L1', mimeType: 'text/html' },
        'http://127.0.0.1:19823/api/suite/pet-desktop-html?platform=win32'
      ) === false &&
        cdpDiscovery.isCommittedAppFrame(
          { url: 'http://127.0.0.1:43210/workbench.html', securityOrigin: 'http://127.0.0.1:43210', loaderId: 'L2', mimeType: 'text/html' },
          'http://127.0.0.1:43210/workbench.html'
        ) === true,
      'cdp-discovery.cjs excludes /api/suite/pet-desktop-html from Antigravity app injection targets'
    );
  }

  // ── 7. Issue #17: Windows WMI-resilient process probe & daemon lifecycle guard ──
  {
    const platformUtils = require(path.join(root, 'antigravity-claude-skin', 'tools', 'platform-utils.cjs'));

    // 7a. Strict tri-state parsing prevents empty WMI output / stderr / unknown from retiring daemon
    const pRun = platformUtils.parseWinAppRunningProbeResult(null, 'running\r\n', '');
    const pStop = platformUtils.parseWinAppRunningProbeResult(null, 'stopped\r\n', '');
    const pEmpty = platformUtils.parseWinAppRunningProbeResult(null, '', '');
    const pStderr = platformUtils.parseWinAppRunningProbeResult(null, 'stopped', 'Get-CimInstance : quota exceeded');
    const pUnknown = platformUtils.parseWinAppRunningProbeResult(null, 'unknown', '');
    check(
      !pRun.error && pRun.running === true &&
        !pStop.error && pStop.running === false &&
        !!pEmpty.error && pEmpty.running === false &&
        !!pStderr.error && pStderr.running === false &&
        !!pUnknown.error && pUnknown.running === false,
      'parseWinAppRunningProbeResult treats empty WMI stdout, stderr noise, and unknown as indeterminate errors rather than app closed'
    );

    // 7b. Windows probe script prefers Get-Process, enforces -ErrorAction Stop on WMI fallback, and parses cleanly in PS 5.1
    const probeScript = platformUtils.buildWinAppRunningProbeScript("C:\\Users\\O'Brien\\AppData\\Local\\Programs\\antigravity\\Antigravity.exe");
    check(
      probeScript.includes("$ErrorActionPreference = 'Stop'") &&
        probeScript.includes('Get-Process -Name') &&
        probeScript.includes('-ErrorAction Stop') &&
        probeScript.includes("'running'") &&
        probeScript.includes("'stopped'") &&
        probeScript.includes("'unknown'") &&
        !probeScript.includes('; elseif'),
      'buildWinAppRunningProbeScript uses fast Get-Process first, guarded WMI fallback, and explicit running/stopped/unknown markers'
    );

    if (process.platform === 'win32') {
      const { execFileSync } = await import('node:child_process');
      const parseErrs = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          "$errs=$null; [void][System.Management.Automation.Language.Parser]::ParseInput($env:AGY_TEST_PS, [ref]$null, [ref]$errs); Write-Output $errs.Count",
        ],
        { windowsHide: true, encoding: 'utf8', env: { ...process.env, AGY_TEST_PS: probeScript } }
      ).trim();
      check(parseErrs === '0', 'buildWinAppRunningProbeScript parses cleanly under Windows PowerShell 5.1 Parser::ParseInput');
    }

    // 7c. Lifecycle guard: active API grace, indeterminate error immunity, consecutive stopped debounce, keepAlive override
    let fakeNow = 100000;
    let keepAlive = false;
    let probeCalls = 0;
    let retired = 0;
    let nextProbeResult = { error: null, running: false };
    const guard = platformUtils.createAppLifecycleGuard({
      activeGraceMs: 25000,
      stoppedThreshold: 3,
      now: () => fakeNow,
      isKeepAliveEnabled: () => keepAlive,
      getActiveRequests: () => 0,
      resolveTargetExe: () => 'C:\\App\\Antigravity.exe',
      probeRunning: (_exe, cb) => {
        probeCalls += 1;
        cb(nextProbeResult.error, nextProbeResult.running);
      },
      onRetire: () => { retired += 1; },
    });

    // Active API request within 25s grace skips probing completely
    guard.markApiActivity();
    fakeNow += 10000;
    guard.tick();
    check(probeCalls === 0 && retired === 0, 'lifecycle guard skips PowerShell probing while frontend API traffic is active within 25s grace');

    // Past 25s silence: indeterminate WMI error must NOT increment stopped counter or retire
    fakeNow += 20000;
    nextProbeResult = { error: new Error('Indeterminate Windows app probe: empty probe output'), running: false };
    guard.tick();
    guard.tick();
    guard.tick();
    check(probeCalls === 3 && guard.getState().consecutiveStopped === 0 && retired === 0, 'lifecycle guard ignores indeterminate WMI errors without accumulating stopped count');

    // 2 consecutive stopped followed by 1 running resets counter and never retires
    nextProbeResult = { error: null, running: false };
    guard.tick();
    guard.tick();
    const afterTwo = guard.getState().consecutiveStopped;
    nextProbeResult = { error: null, running: true };
    guard.tick();
    check(afterTwo === 2 && guard.getState().consecutiveStopped === 0 && retired === 0, 'lifecycle guard requires 3 consecutive stopped checks and resets immediately when app is seen running');

    // keepAlive (guardian/reverseProxy) suppresses retirement
    keepAlive = true;
    nextProbeResult = { error: null, running: false };
    const beforeKeepAliveProbes = probeCalls;
    guard.tick();
    check(probeCalls === beforeKeepAliveProbes && retired === 0, 'lifecycle guard skips retirement when guardian or reverseProxy keepAlive is enabled');
    keepAlive = false;

    // 3 consecutive explicit stopped checks after silence retire daemon cleanly
    guard.tick();
    guard.tick();
    const beforeThird = retired;
    guard.tick();
    check(beforeThird === 0 && retired === 1, 'lifecycle guard retires backend only after 3 consecutive explicit stopped probes past grace window');

    // 7d. Verify daemon.mjs wires markApiActivity on /api/* (excluding /api/health) and fallback resolveResourcesDir({ refresh: true })
    const daemonSrc = fs.readFileSync(path.join(root, 'antigravity-account-switcher', 'core', 'daemon.mjs'), 'utf8');
    check(
      daemonSrc.includes('lifecycleGuard?.markApiActivity()') &&
        daemonSrc.includes('createAppLifecycleGuard') &&
        daemonSrc.includes('resolveResourcesDir({ refresh: true })'),
      'daemon.mjs records non-health API activity for lifecycle grace and refreshes executable path if manifest path disappears'
    );
  }

  console.log(`\n${passed} new-module CI regression checks passed.`);
} finally {
  for (const [k, v] of Object.entries(origEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
