const fs = require('fs');
const path = require('path');

const skinRoot = path.resolve(__dirname, '..');
const i18nDir = path.join(skinRoot, 'i18n');
const dictsDir = path.join(i18nDir, 'dicts');

// Upstream project that maintains the Antigravity translation dictionaries.
const upstream = { owner: 'Silas-02', repo: 'antigravity-desktop-cn', branch: 'main' };

function authHeaders() {
  const headers = { 'User-Agent': 'antigravity-enhancement-suite' };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function fetchBuffer(url) {
  const res = await fetch(url, { headers: authHeaders(), signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

// Mirror every dictionary file the upstream project publishes, so new files
// (for example release.json / marketplace_plugins.json in Antigravity 2.3x)
// are picked up without editing a hardcoded list here.
async function syncDictionaries() {
  fs.mkdirSync(dictsDir, { recursive: true });
  const listingUrl = `https://api.github.com/repos/${upstream.owner}/${upstream.repo}/contents/dicts?ref=${upstream.branch}`;
  const listing = JSON.parse((await fetchBuffer(listingUrl)).toString('utf8'));
  const files = listing.filter(
    item =>
      item.type === 'file' &&
      typeof item.name === 'string' &&
      item.name.endsWith('.json') &&
      path.basename(item.name) === item.name &&
      !item.name.includes('..') &&
      item.name !== 'v2.22.0_overlay.json'
  );
  if (!files.length) throw new Error('No dictionary files found upstream');
  const synced = [];
  for (const item of files) {
    const url = `https://raw.githubusercontent.com/${upstream.owner}/${upstream.repo}/${upstream.branch}/dicts/${encodeURIComponent(item.name)}`;
    const content = await fetchBuffer(url);
    JSON.parse(content.toString('utf8')); // refuse to write a corrupt dictionary
    const dest = path.join(dictsDir, item.name);
    const temp = dest + '.tmp-' + process.pid;
    fs.writeFileSync(temp, content);
    fs.renameSync(temp, dest);
    synced.push(item.name);
    console.log('[i18n] Synced dicts/' + item.name);
  }
  return synced;
}

if (require.main === module) {
  syncDictionaries().catch(error => {
    console.error('[i18n] Dictionary sync failed:', error.message);
    process.exit(1);
  });
}

module.exports = { syncDictionaries, upstream };