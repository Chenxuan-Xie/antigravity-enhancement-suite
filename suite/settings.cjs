const fs = require('node:fs');
const path = require('node:path');
const suiteModules = require('./modules.cjs');

const root = path.resolve(__dirname, '..');
const file = process.env.AGY_SUITE_SETTINGS_FILE || path.join(root, 'data', 'suite-settings.json');

const moduleDefaults = suiteModules.getDefaultSettings();

const defaults = {
  version: 1,
  ...moduleDefaults,
  themeMode: 'light',
  replyFont: 'default',
  replySize: 'standard',
  readingWidth: 'standard',
  showOutlinePill: false,
  showUsage: false,
  showQuota: true,
  quotaReminder: true,
  installedModules: null,
};

const BOOLEAN_KEYS = [
  ...suiteModules.MODULE_IDS,
  'showOutlinePill',
  'showUsage',
  'showQuota',
  'quotaReminder',
];

function readSettings() {
  if (!fs.existsSync(file)) return { ...defaults };
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  return validate({ ...defaults, ...data });
}

function validate(data) {
  for (const key of BOOLEAN_KEYS) {
    if (typeof data[key] !== 'boolean') throw Error(`${key} must be boolean`);
  }
  if (!['light', 'dark', 'system'].includes(data.themeMode)) {
    throw Error('Invalid themeMode setting');
  }
  if (
    !['default', 'serif', 'sans'].includes(data.replyFont) ||
    !['small', 'standard', 'large'].includes(data.replySize) ||
    !['standard', 'wide', 'full'].includes(data.readingWidth)
  ) {
    throw Error('Invalid typography setting');
  }
  let installedModules = null;
  if (data.installedModules !== null && data.installedModules !== undefined) {
    if (!Array.isArray(data.installedModules)) {
      throw Error('installedModules must be an array or null');
    }
    installedModules = suiteModules.validateModules(data.installedModules);
  }
  const out = Object.fromEntries(Object.keys(defaults).map((key) => [key, data[key]]));
  out.installedModules = installedModules;
  return out;
}

function isModuleInstalled(moduleId, currentSettings = null) {
  const cur = currentSettings || readSettings();
  if (!Array.isArray(cur.installedModules)) return true;
  return cur.installedModules.includes(moduleId);
}

function writeSettings(patch) {
  for (const key of Object.keys(patch)) {
    if (!(key in defaults)) throw Error('Unknown suite setting: ' + key);
  }
  const value = validate({ ...readSettings(), ...patch });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(temp, file);
  return value;
}

module.exports = {
  root,
  file,
  defaults,
  BOOLEAN_KEYS,
  readSettings,
  writeSettings,
  validate,
  isModuleInstalled,
};
