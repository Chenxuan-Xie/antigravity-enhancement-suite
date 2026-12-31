import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-credential-scope-'));
const appData = path.join(root, 'Roaming');
fs.mkdirSync(path.join(appData, 'Antigravity'), { recursive: true });
process.env.APPDATA = appData;
process.env.AGY_APPDATA_DIR = path.join(appData, 'Antigravity');

const {
  credentialTargets,
  credentialScopeForAccount,
  oauthAudienceForAccount,
  extractOfficialOAuthClients,
  getAntigravityClientUserAgent,
  inferQuotaWindow,
  buildGeminiQuotaGroup,
  mergeQuotaGroups,
  classifyRefreshError,
} = await import('../core/account-manager.mjs');
const {
  writeFileCredentials,
  verifyPayloadMatch,
  writeSwitchStatus,
  readSwitchStatus,
} = await import('../core/hot-switch-worker.mjs');

const scope = 'u1234567890abcdef';
fs.writeFileSync(path.join(appData, 'Antigravity', 'credential-user-scope'), scope, 'utf8');
assert.deepEqual(credentialTargets(), [`antigravity-${scope}`, 'gemini:antigravity']);
assert.equal(credentialScopeForAccount({ id_token: 'x.y.z' }), '');

const sub = '106291770964175177187';
const payload = Buffer.from(JSON.stringify({ sub, email: 'fixture@example.test' })).toString('base64url');
const expected = 'u' + crypto.createHash('sha256').update(sub).digest('hex').slice(0, 16);
assert.equal(credentialScopeForAccount({ id_token: `header.${payload}.signature` }), expected);
assert.equal(credentialScopeForAccount({ credential_scope: 'u-saved-scope' }), 'u-saved-scope');
assert.equal(oauthAudienceForAccount({ id_token: `header.${payload}.signature` }), '');
const audPayload = Buffer.from(JSON.stringify({ aud: '1071006060591-fixture.apps.googleusercontent.com' })).toString('base64url');
assert.equal(oauthAudienceForAccount({ id_token: `header.${audPayload}.signature` }), '1071006060591-fixture.apps.googleusercontent.com');
const oauthClientIdA = '1071006060591-' + 'a'.repeat(32) + '.apps.googleusercontent.com';
const oauthClientIdB = '1234567890123-' + 'b'.repeat(32) + '.apps.googleusercontent.com';
const oauthClientSecretA = 'GOCSPX-' + 'a'.repeat(28);
const oauthClientSecretB = 'GOCSPX-' + 'b'.repeat(28);
const oauthFixture = [oauthClientIdA, oauthClientIdB, oauthClientSecretA, oauthClientSecretB, oauthClientSecretA].join(' ');
const oauthCandidates = extractOfficialOAuthClients(oauthFixture);
assert.equal(oauthCandidates.length, 4);
assert.deepEqual([...new Set(oauthCandidates.map((client) => client.clientId))].sort(), [
  oauthClientIdA,
  oauthClientIdB
].sort());
assert.equal(new Set(oauthCandidates.map((client) => client.clientSecret)).size, 2);

const nowMs = Date.parse('2026-11-18T05:00:00Z');
assert.equal(inferQuotaWindow('2026-11-18T09:30:00Z', '', nowMs), '5h');
assert.equal(inferQuotaWindow('2026-11-19T01:00:00Z', '', nowMs), 'daily');
assert.equal(inferQuotaWindow('2026-11-25T05:00:00Z', '', nowMs), 'weekly');

const unifiedGemini = buildGeminiQuotaGroup(
  [
    { modelId: 'gemini-4-hydrogen-sonar', remainingFraction: 0.881, resetTime: '2026-11-18T09:28:38Z' },
    { modelId: 'gemini-3-flash', remainingFraction: 0.881, resetTime: '2026-11-18T09:28:38Z' },
    { modelId: 'claude-sonnet-4-6', remainingFraction: 1, resetTime: '2026-11-18T10:00:00Z' },
  ],
  null,
  nowMs
);
assert.equal(unifiedGemini?.displayName, 'Gemini models');
assert.equal(unifiedGemini?.buckets.length, 1);
assert.equal(unifiedGemini?.buckets[0].remainingPercent, 88);
assert.equal(unifiedGemini?.buckets[0].window, '5h');

const splitGemini = buildGeminiQuotaGroup(
  [
    { modelId: 'gemini-4-hydrogen-sonar', remainingFraction: 0.62, resetTime: '2026-11-18T09:00:00Z' },
    { modelId: 'gemini-3-flash', remainingFraction: 1.0, resetTime: '2026-11-18T09:00:00Z' },
  ],
  null,
  nowMs
);
assert.equal(splitGemini?.buckets.length, 2);
assert.equal(splitGemini?.buckets[0].displayName, 'Gemini Pro/4');
assert.equal(splitGemini?.buckets[0].remainingPercent, 62);
assert.equal(splitGemini?.buckets[1].displayName, 'Gemini Flash');
assert.equal(splitGemini?.buckets[1].remainingPercent, 100);

const fallbackFromModels = buildGeminiQuotaGroup(
  [],
  {
    'gemini-2.5-pro': { displayName: 'Gemini 2.5 Pro', quotaInfo: { remainingFraction: 0.96, resetTime: '2026-11-25T05:00:00Z' } },
  },
  nowMs
);
assert.equal(fallbackFromModels?.buckets[0].remainingPercent, 96);
assert.equal(fallbackFromModels?.buckets[0].window, 'weekly');

const mergedGroups = mergeQuotaGroups(
  [
    {
      displayName: 'Claude and GPT models',
      buckets: [{ bucketId: '3p-weekly', window: 'weekly', remainingFraction: 1 }],
    },
  ],
  unifiedGemini
);
assert.equal(mergedGroups.length, 2);
assert.equal(mergedGroups[0].displayName, 'Gemini models');
assert.equal(mergedGroups[1].displayName, 'Claude and GPT models');

assert.match(getAntigravityClientUserAgent(), /^antigravity\/\d+\.\d+/);
const summaryWithDualGemini = mergeQuotaGroups([
  {
    displayName: 'Claude and GPT models',
    buckets: [
      { bucketId: '3p-5h', window: '5h', remainingFraction: 1 },
      { bucketId: '3p-weekly', window: 'weekly', remainingFraction: 1 },
    ],
  },
  {
    displayName: 'Gemini Models',
    buckets: [
      { bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.8 },
      { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.84 },
    ],
  },
]);
assert.equal(summaryWithDualGemini[0].displayName, 'Gemini Models');
assert.equal(summaryWithDualGemini[0].buckets[0].bucketId, 'gemini-weekly');
assert.equal(summaryWithDualGemini[0].buckets[0].remainingPercent, 84);
assert.equal(summaryWithDualGemini[0].buckets[1].bucketId, 'gemini-5h');
assert.equal(summaryWithDualGemini[0].buckets[1].remainingPercent, 80);
assert.equal(summaryWithDualGemini[1].buckets[0].bucketId, '3p-weekly');

// Hot-switch v2 (Antigravity-Manager inspired) reliability checks
const fakeHome = path.join(root, 'Home');
fs.mkdirSync(path.join(fakeHome, '.gemini', 'antigravity-cli'), { recursive: true });
const samplePayloadObj = {
  token: {
    access_token: 'ya29.fixture-access',
    token_type: 'Bearer',
    refresh_token: '1//fixture-refresh-token',
    expiry: '2026-11-30T14:00:00.000Z',
  },
  auth_method: 'consumer',
  id_token_email: 'hot-switch@example.test',
  id_token: 'header.payload.sig',
};
const written1 = writeFileCredentials(JSON.stringify(samplePayloadObj), fakeHome);
assert.equal(written1.length, 2);
assert(fs.existsSync(path.join(fakeHome, '.gemini', 'jetski-standalone-oauth-token')));
assert(fs.existsSync(path.join(fakeHome, '.gemini', 'antigravity-cli', 'antigravity-oauth-token')));
assert(!fs.existsSync(path.join(fakeHome, '.gemini', 'oauth_creds.json')));
// When oauth_creds.json already exists, it should also be kept in sync
fs.writeFileSync(path.join(fakeHome, '.gemini', 'oauth_creds.json'), '{}', 'utf8');
const written2 = writeFileCredentials(JSON.stringify(samplePayloadObj), fakeHome);
assert.equal(written2.length, 3);
assert.equal(JSON.parse(fs.readFileSync(path.join(fakeHome, '.gemini', 'oauth_creds.json'), 'utf8')).refresh_token, '1//fixture-refresh-token');
assert.equal(verifyPayloadMatch(samplePayloadObj, samplePayloadObj), true);
assert.equal(verifyPayloadMatch({ token: { refresh_token: '1//stale' }, id_token_email: 'old@example.test' }, samplePayloadObj), false);
const statusPath = path.join(root, 'switch-status.json');
writeSwitchStatus({ inProgress: false, targetEmail: 'hot-switch@example.test', stage: 'completed', verified: true, respawned: true }, statusPath);
assert.equal(readSwitchStatus(statusPath).verified, true);
assert.equal(readSwitchStatus(statusPath).respawned, true);
assert.match(classifyRefreshError('HTTP 400: {"error":"invalid_grant"}'), /invalid_grant/);
assert.match(classifyRefreshError('HTTP 401: unauthorized_client'), /OAuth/);

fs.rmSync(root, { recursive: true, force: true });
console.log('26 credential, OAuth candidate, hot-switch v2 & Gemini weekly/5h quota checks passed.');
