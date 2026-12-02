const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const suiteModules = require('./modules.cjs');

const args = process.argv.slice(2);
const testFlag = args.includes('--test') || process.env.AGY_SUITE_TEST === '1';
const runtimeArg = args.find((arg) => !arg.startsWith('--'));
const runtime = path.resolve(
  runtimeArg || process.env.AGY_SUITE_RUNTIME_DIR || path.join(os.homedir(), '.gemini', 'antigravity-suite')
);
const manifest = JSON.parse(fs.readFileSync(path.join(runtime, 'data', 'install-manifest.json'), 'utf8'));
const settings = JSON.parse(fs.readFileSync(path.join(runtime, 'data', 'suite-settings.json'), 'utf8'));

const selectedModules = Array.isArray(settings.installedModules)
  ? suiteModules.validateModules(settings.installedModules)
  : suiteModules.MODULE_IDS.filter((key) => settings[key] === true);

require('./install.cjs')
  .install({
    runtime,
    config: manifest.configDir,
    app: path.dirname(manifest.resourcesDir),
    modules: selectedModules.join(',') || 'none',
    guardian: String(Boolean(settings.guardian)),
    preserveSettings: 'true',
    ...(testFlag ? { test: 'true' } : {}),
  })
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
