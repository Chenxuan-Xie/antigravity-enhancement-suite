'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const ROOT_DIR = path.resolve(__dirname, '..');
const VALID_PROVIDERS = ['feishu', 'dingtalk', 'wecom', 'bark', 'generic'];
const VALID_EVENTS = ['completed', 'approval', 'error', 'quota_recovered', 'test'];
const VALID_SOUNDS = ['chime', 'marimba', 'droplet', 'bell'];
const MAX_HISTORY = 20;
const WEBHOOK_TIMEOUT_MS = 5000;
const TOAST_TIMEOUT_MS = 8000;

const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  enabled: true,
  onlyWhenUnfocused: true,
  minDurationSec: 15,
  debounceSec: 10,
  sound: Object.freeze({
    enabled: true,
    preset: 'chime',
    volume: 0.45,
  }),
  toast: Object.freeze({
    enabled: true,
  }),
  quietHours: Object.freeze({
    enabled: false,
    start: '23:00',
    end: '08:00',
  }),
  events: Object.freeze({
    completed: true,
    approval: true,
    error: true,
    quotaRecovered: true,
  }),
  webhook: Object.freeze({
    enabled: false,
    provider: 'feishu',
    url: '',
    secret: '',
  }),
});

// Runtime state (bounded in memory, never persisted with sensitive info)
const dedupeMap = new Map();
let recentHistory = [];

// Static PowerShell script for Windows Native Toast.
// Security: ZERO string interpolation! All runtime values are read exclusively from environment variables,
// and inserted via XML text nodes (CreateTextNode) to prevent both shell and XML injection.
const STATIC_WINDOWS_TOAST_PS = [
  "$ErrorActionPreference = 'Stop';",
  'try {',
  '  [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null;',
  '  [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null;',
  '  $xml = New-Object Windows.Data.Xml.Dom.XmlDocument;',
  '  $toastEl = $xml.CreateElement("toast");',
  '  $xml.AppendChild($toastEl) | Out-Null;',
  '  $visualEl = $xml.CreateElement("visual");',
  '  $toastEl.AppendChild($visualEl) | Out-Null;',
  '  $bindingEl = $xml.CreateElement("binding");',
  '  $bindingEl.SetAttribute("template", "ToastGeneric");',
  '  $visualEl.AppendChild($bindingEl) | Out-Null;',
  '  $titleText = [string]$env:AGY_TOAST_TITLE;',
  '  $bodyText = [string]$env:AGY_TOAST_BODY;',
  '  $subText = [string]$env:AGY_TOAST_SUBTITLE;',
  '  if ($titleText) {',
  '    $t1 = $xml.CreateElement("text");',
  '    $t1.AppendChild($xml.CreateTextNode($titleText)) | Out-Null;',
  '    $bindingEl.AppendChild($t1) | Out-Null;',
  '  }',
  '  if ($bodyText) {',
  '    $t2 = $xml.CreateElement("text");',
  '    $t2.AppendChild($xml.CreateTextNode($bodyText)) | Out-Null;',
  '    $bindingEl.AppendChild($t2) | Out-Null;',
  '  }',
  '  if ($subText) {',
  '    $t3 = $xml.CreateElement("text");',
  '    $t3.SetAttribute("placement", "attribution");',
  '    $t3.AppendChild($xml.CreateTextNode($subText)) | Out-Null;',
  '    $bindingEl.AppendChild($t3) | Out-Null;',
  '  }',
  '  if ($env:AGY_TOAST_SILENT -eq "1") {',
  '    $audioEl = $xml.CreateElement("audio");',
  '    $audioEl.SetAttribute("silent", "true");',
  '    $toastEl.AppendChild($audioEl) | Out-Null;',
  '  }',
  '  $toast = [Windows.UI.Notifications.ToastNotification]::new($xml);',
  '  $tagVal = [string]$env:AGY_TOAST_TAG;',
  '  if ($tagVal.Length -gt 0) {',
  '    if ($tagVal.Length -gt 16) { $tagVal = $tagVal.Substring(0, 16); }',
  '    $toast.Tag = $tagVal;',
  '    $toast.Group = "agy-suite";',
  '  }',
  '  $appId = [string]$env:AGY_TOAST_APP_ID;',
  '  if (-not $appId) { $appId = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe"; }',
  '  $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId);',
  '  $notifier.Show($toast);',
  '  Write-Output "OK";',
  '} catch {',
  '  Write-Error $_.Exception.Message;',
  '  exit 1;',
  '}',
].join('\n');

function getConfigFile() {
  return process.env.AGY_NOTIFIER_CONFIG_FILE || path.join(ROOT_DIR, 'data', 'notifier.json');
}

function isLoopbackHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}

function isBlockedMetadataOrUnspecifiedHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host) return true;
  if (
    host === '0.0.0.0' ||
    host === '::' ||
    /^0(?::0)+$/.test(host) ||
    host === '::ffff:0:0' ||
    host === '::ffff:0.0.0.0' ||
    host === '100.100.100.200' ||
    host === '::ffff:6464:64c8' ||
    host === '::ffff:100.100.100.200' ||
    host === 'fd00:ec2::254' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.metadata.google.internal') ||
    host === 'metadata.goog' ||
    host.endsWith('.metadata.goog') ||
    host === 'metadata.azure.com' ||
    host === 'instance-data'
  ) {
    return true;
  }
  // IPv4 链路本地 / 云元数据网段 169.254.0.0/16 及其 IPv6 映射地址
  if (
    /^169\.254\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^::ffff:a9fe:[0-9a-f]{1,4}$/i.test(host) ||
    /^::ffff:169\.254\.\d{1,3}\.\d{1,3}$/.test(host)
  ) {
    return true;
  }
  // IPv6 链路本地网段 fe80::/10
  if (/^fe[89ab][0-9a-f]:/i.test(host)) {
    return true;
  }
  return false;
}

function validateWebhookUrl(rawUrl) {
  const str = String(rawUrl ?? '').trim();
  if (!str) return '';
  if (str.length > 1024) {
    throw new Error('Webhook URL 过长（最大 1024 字符）');
  }
  if (/[\r\n\0\t]/.test(str)) {
    throw new Error('Webhook URL 包含非法控制字符');
  }
  let parsed;
  try {
    parsed = new URL(str);
  } catch {
    throw new Error('Webhook URL 格式无效');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Webhook URL 不允许内嵌账号或密码，请使用独立签名密钥字段');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    throw new Error('Webhook URL 缺少主机名');
  }
  // 防御云元数据、链路本地与未指定地址 SSRF（含 IPv6 映射地址）
  if (isBlockedMetadataOrUnspecifiedHost(host)) {
    throw new Error('Webhook URL 目标地址不受允许');
  }
  const isHttps = parsed.protocol === 'https:';
  const isLocalHttp = parsed.protocol === 'http:' && isLoopbackHost(host);
  if (!isHttps && !isLocalHttp) {
    throw new Error('安全限制：Webhook URL 仅允许 https:// 或本机回环调试地址 (127.0.0.1 / localhost)');
  }
  return parsed.toString();
}

function maskWebhookUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  try {
    const parsed = new URL(str);
    const host = parsed.hostname;
    if (isLoopbackHost(host)) {
      const portPart = parsed.port ? `:${parsed.port}` : '';
      const shortPath = parsed.pathname.length > 24 ? parsed.pathname.slice(0, 24) + '…' : parsed.pathname;
      return `${parsed.protocol}//${parsed.host || (host + portPart)}${shortPath}`;
    }
    const pathPart = parsed.pathname || '/';
    const segments = pathPart.split('/').filter(Boolean);
    const maskedSegments = segments.map((seg, idx) => {
      if (idx === segments.length - 1 && seg.length > 6) {
        return `${seg.slice(0, 2)}****${seg.slice(-4)}`;
      }
      if (seg.length > 18) {
        return `${seg.slice(0, 4)}****${seg.slice(-4)}`;
      }
      return seg;
    });
    const queryHint = parsed.search ? '?***' : '';
    return `${parsed.protocol}//${parsed.host}/${maskedSegments.join('/')}${queryHint}`;
  } catch {
    return '***';
  }
}

function redactSensitiveText(input, maxLen = 180) {
  let out = String(input ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!out) return '';

  // 脱敏邮箱、常见 API Key、OAuth Token、JWT、Basic/Bearer 凭据与本地用户目录名
  out = out
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[jwt]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{16,}|GOCSPX-[A-Za-z0-9_-]{12,}|ya29\.[A-Za-z0-9._-]{12,}|gh[pousr]_[A-Za-z0-9]{16,})\b/g, '[key]')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [redacted]')
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|passwd|token)\s*[:=]\s*)[^\s,;'"&]+/gi, '$1[redacted]')
    .replace(/(https?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi, '$1[redacted]@')
    .replace(/([A-Za-z]:\\Users\\)[^\\/\r\n"':*?<>|]{1,64}?(?=[\\/])/gi, '$1[user]')
    .replace(/([A-Za-z]:\\Users\\)(?!\[user\])[^\\/\s"']+/gi, '$1[user]')
    .replace(/(\/Users\/|\/home\/)[^/\r\n"':*?<>|]{1,64}?(?=\/)/g, '$1[user]')
    .replace(/(\/Users\/|\/home\/)(?!\[user\])[^/\s"']+/g, '$1[user]');

  if (out.length > maxLen) {
    out = out.slice(0, Math.max(1, maxLen - 1)).trimEnd() + '…';
  }
  return out;
}

function isValidTimeHHMM(str) {
  return typeof str === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(str);
}

function parseTimeMinutes(hhmm) {
  if (!isValidTimeHHMM(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function isInQuietHours(quietHours, nowDate = new Date()) {
  if (!quietHours || !quietHours.enabled) return false;
  const startMin = parseTimeMinutes(quietHours.start);
  const endMin = parseTimeMinutes(quietHours.end);
  if (startMin === null || endMin === null || startMin === endMin) return false;
  const curMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // 跨午夜时段，例如 23:00 -> 08:00
  return curMin >= startMin || curMin < endMin;
}

function normalizeConfig(raw = {}, existing = null) {
  const base = existing || DEFAULT_CONFIG;
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};

  const soundIn = input.sound && typeof input.sound === 'object' ? input.sound : {};
  const toastIn = input.toast && typeof input.toast === 'object' ? input.toast : {};
  const quietIn = input.quietHours && typeof input.quietHours === 'object' ? input.quietHours : {};
  const eventsIn = input.events && typeof input.events === 'object' ? input.events : {};
  const webhookIn = input.webhook && typeof input.webhook === 'object' ? input.webhook : {};

  const minDurationRaw = input.minDurationSec !== undefined ? Number(input.minDurationSec) : base.minDurationSec;
  const minDurationSec = Number.isFinite(minDurationRaw) ? Math.max(0, Math.min(3600, Math.round(minDurationRaw))) : 15;

  const debounceRaw = input.debounceSec !== undefined ? Number(input.debounceSec) : base.debounceSec;
  const debounceSec = Number.isFinite(debounceRaw) ? Math.max(0, Math.min(600, Math.round(debounceRaw))) : 10;

  const preset = VALID_SOUNDS.includes(soundIn.preset) ? soundIn.preset : (base.sound?.preset || 'chime');
  const volRaw = soundIn.volume !== undefined ? Number(soundIn.volume) : (base.sound?.volume ?? 0.45);
  const volume = Number.isFinite(volRaw) ? Math.max(0, Math.min(1, Math.round(volRaw * 100) / 100)) : 0.45;

  const quietStart = quietIn.start !== undefined ? String(quietIn.start).trim() : (base.quietHours?.start || '23:00');
  const quietEnd = quietIn.end !== undefined ? String(quietIn.end).trim() : (base.quietHours?.end || '08:00');
  if (!isValidTimeHHMM(quietStart) || !isValidTimeHHMM(quietEnd)) {
    throw new Error('静默时段格式须为 HH:MM（00:00–23:59）');
  }

  const provider = webhookIn.provider !== undefined
    ? String(webhookIn.provider).trim().toLowerCase()
    : (base.webhook?.provider || 'feishu');
  if (!VALID_PROVIDERS.includes(provider)) {
    throw new Error(`不支持的 Webhook 通道: ${provider}`);
  }

  // URL 与 Secret：传入 undefined 时保留原值，传入空字符串时显式清空
  let url = base.webhook?.url || '';
  if (webhookIn.url !== undefined) {
    url = validateWebhookUrl(webhookIn.url);
  } else if (url) {
    url = validateWebhookUrl(url);
  }

  let secret = base.webhook?.secret || '';
  if (webhookIn.secret !== undefined) {
    const cleanSecret = String(webhookIn.secret || '').trim();
    if (cleanSecret.length > 256 || /[\r\n\0]/.test(cleanSecret)) {
      throw new Error('Webhook 签名密钥格式无效或超过 256 字符');
    }
    secret = cleanSecret;
  }

  const webhookEnabled = webhookIn.enabled !== undefined
    ? Boolean(webhookIn.enabled)
    : Boolean(base.webhook?.enabled);

  return {
    version: 1,
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    onlyWhenUnfocused: input.onlyWhenUnfocused !== undefined ? Boolean(input.onlyWhenUnfocused) : Boolean(base.onlyWhenUnfocused),
    minDurationSec,
    debounceSec,
    sound: {
      enabled: soundIn.enabled !== undefined ? Boolean(soundIn.enabled) : Boolean(base.sound?.enabled ?? true),
      preset,
      volume,
    },
    toast: {
      enabled: toastIn.enabled !== undefined ? Boolean(toastIn.enabled) : Boolean(base.toast?.enabled ?? true),
    },
    quietHours: {
      enabled: quietIn.enabled !== undefined ? Boolean(quietIn.enabled) : Boolean(base.quietHours?.enabled ?? false),
      start: quietStart,
      end: quietEnd,
    },
    events: {
      completed: eventsIn.completed !== undefined ? Boolean(eventsIn.completed) : Boolean(base.events?.completed ?? true),
      approval: eventsIn.approval !== undefined ? Boolean(eventsIn.approval) : Boolean(base.events?.approval ?? true),
      error: eventsIn.error !== undefined ? Boolean(eventsIn.error) : Boolean(base.events?.error ?? true),
      quotaRecovered: eventsIn.quotaRecovered !== undefined ? Boolean(eventsIn.quotaRecovered) : Boolean(base.events?.quotaRecovered ?? true),
    },
    webhook: {
      enabled: webhookEnabled,
      provider,
      url,
      secret,
    },
  };
}

function readConfig() {
  const file = getConfigFile();
  if (!fs.existsSync(file)) {
    return normalizeConfig({}, DEFAULT_CONFIG);
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return normalizeConfig(raw, DEFAULT_CONFIG);
  } catch {
    return normalizeConfig({}, DEFAULT_CONFIG);
  }
}

function toPublicConfig(config) {
  return {
    version: config.version,
    enabled: config.enabled,
    onlyWhenUnfocused: config.onlyWhenUnfocused,
    minDurationSec: config.minDurationSec,
    debounceSec: config.debounceSec,
    sound: { ...config.sound },
    toast: { ...config.toast },
    quietHours: { ...config.quietHours },
    events: { ...config.events },
    webhook: {
      enabled: config.webhook.enabled,
      provider: config.webhook.provider,
      urlConfigured: Boolean(config.webhook.url),
      urlMasked: maskWebhookUrl(config.webhook.url),
      hasSecret: Boolean(config.webhook.secret),
    },
  };
}

function getPublicConfig() {
  return toPublicConfig(readConfig());
}

function writeConfigAtomically(config) {
  const file = getConfigFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp-${process.pid}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  try {
    fs.writeFileSync(temp, JSON.stringify(config, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temp, file);
    return config;
  } catch (err) {
    try { fs.unlinkSync(temp); } catch {}
    throw err;
  }
}

function saveConfig(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('通知配置必须为 JSON 对象');
  }
  const current = readConfig();
  const next = normalizeConfig(patch, current);
  writeConfigAtomically(next);
  return toPublicConfig(next);
}

function resetConfig() {
  const next = normalizeConfig({}, DEFAULT_CONFIG);
  writeConfigAtomically(next);
  return toPublicConfig(next);
}

const EVENT_TEMPLATES = {
  completed: {
    severity: 'info',
    color: 'green',
    titleZh: 'Antigravity · 任务已完成',
    titleEn: 'Antigravity · Task Completed',
    defaultSummaryZh: '当前 AI 任务已完成输出，可返回查看结果。',
    defaultSummaryEn: 'The AI task has finished generating. Ready for review.',
  },
  approval: {
    severity: 'high',
    color: 'orange',
    titleZh: 'Antigravity · 等待人工审批',
    titleEn: 'Antigravity · Approval Required',
    defaultSummaryZh: 'Agent 正在等待您确认操作或命令权限，请尽快查看。',
    defaultSummaryEn: 'The agent is waiting for your approval to proceed.',
  },
  error: {
    severity: 'error',
    color: 'red',
    titleZh: 'Antigravity · 任务中断/报错',
    titleEn: 'Antigravity · Task Error / Interrupted',
    defaultSummaryZh: '当前任务遇到异常或请求受阻，请返回排查。',
    defaultSummaryEn: 'The task encountered an error or interruption.',
  },
  quota_recovered: {
    severity: 'info',
    color: 'blue',
    titleZh: 'Antigravity · 配额已恢复',
    titleEn: 'Antigravity · Quota Recovered',
    defaultSummaryZh: '账号模型配额已恢复充足，可继续正常使用。',
    defaultSummaryEn: 'Model quota has recovered and is ready to use.',
  },
  test: {
    severity: 'info',
    color: 'blue',
    titleZh: 'Antigravity · 通知通道测试',
    titleEn: 'Antigravity · Notification Test',
    defaultSummaryZh: '这是一条来自增强套件智能通知中心的测试消息（仅含事件摘要）。',
    defaultSummaryEn: 'Test message from Enhancement Suite Smart Notifier (summary only).',
  },
};

function buildEventSummary(input = {}) {
  const eventType = VALID_EVENTS.includes(input.eventType) ? input.eventType : 'completed';
  const tpl = EVENT_TEMPLATES[eventType];
  const lang = input.lang === 'en' ? 'en' : 'zh';

  const durationSec = Number.isFinite(Number(input.durationSec)) && Number(input.durationSec) >= 0
    ? Math.min(86400, Math.round(Number(input.durationSec)))
    : null;
  const modelName = redactSensitiveText(input.modelName || '', 48);
  const errorCode = redactSensitiveText(input.errorCode || '', 32);

  const customTitle = redactSensitiveText(input.title || '', 80);
  const title = customTitle || (lang === 'en' ? tpl.titleEn : tpl.titleZh);

  let summary = redactSensitiveText(input.summary || '', 160);
  if (!summary) {
    summary = lang === 'en' ? tpl.defaultSummaryEn : tpl.defaultSummaryZh;
  }

  const metaParts = [];
  if (modelName) metaParts.push(`${lang === 'en' ? 'Model' : '模型'}: ${modelName}`);
  if (durationSec !== null && eventType === 'completed') {
    metaParts.push(`${lang === 'en' ? 'Duration' : '耗时'}: ${durationSec}s`);
  }
  if (errorCode && eventType === 'error') {
    metaParts.push(`${lang === 'en' ? 'Code' : '状态'}: ${errorCode}`);
  }

  const subtitle = metaParts.length
    ? metaParts.join(' · ')
    : (lang === 'en' ? 'Antigravity Enhancement Suite' : 'Antigravity 增强套件');

  const convKey = typeof input.convId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(input.convId)
    ? input.convId
    : 'default';

  return {
    eventType,
    severity: tpl.severity,
    color: tpl.color,
    lang,
    title,
    summary,
    subtitle,
    durationSec,
    modelName,
    errorCode,
    convKey,
    timestamp: new Date().toISOString(),
  };
}

function buildWebhookRequest(webhookCfg, eventSummary, nowMs = Date.now()) {
  const provider = VALID_PROVIDERS.includes(webhookCfg.provider) ? webhookCfg.provider : 'generic';
  const targetUrl = validateWebhookUrl(webhookCfg.url);
  if (!targetUrl) {
    throw new Error('尚未配置有效的 Webhook URL');
  }
  const secret = String(webhookCfg.secret || '').trim();
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'User-Agent': 'Antigravity-Suite-Notifier/1.0',
  };

  let finalUrl = targetUrl;
  let bodyObj;
  const timeText = new Date(nowMs).toLocaleTimeString('zh-CN', { hour12: false });
  const mdLines = [
    `**${eventSummary.title}**`,
    eventSummary.summary,
    `> ${eventSummary.subtitle} · ${timeText}`,
  ];
  const markdownBody = mdLines.join('\n');

  if (provider === 'feishu') {
    bodyObj = {
      msg_type: 'interactive',
      card: {
        header: {
          title: { tag: 'plain_text', content: eventSummary.title },
          template: eventSummary.color,
        },
        elements: [
          {
            tag: 'markdown',
            content: `${eventSummary.summary}\n\n${eventSummary.subtitle} · ${timeText}`,
          },
        ],
      },
    };
    if (secret) {
      const tsSec = String(Math.floor(nowMs / 1000));
      const stringToSign = `${tsSec}\n${secret}`;
      const sign = crypto.createHmac('sha256', stringToSign).digest('base64');
      bodyObj.timestamp = tsSec;
      bodyObj.sign = sign;
    }
  } else if (provider === 'dingtalk') {
    bodyObj = {
      msgtype: 'markdown',
      markdown: {
        title: eventSummary.title,
        text: `### ${eventSummary.title}\n\n${eventSummary.summary}\n\n> ${eventSummary.subtitle} · ${timeText}`,
      },
    };
    if (secret) {
      const tsMs = String(nowMs);
      const sign = crypto.createHmac('sha256', secret).update(`${tsMs}\n${secret}`).digest('base64');
      const u = new URL(targetUrl);
      u.searchParams.set('timestamp', tsMs);
      u.searchParams.set('sign', sign);
      finalUrl = u.toString();
    }
  } else if (provider === 'wecom') {
    bodyObj = {
      msgtype: 'markdown',
      markdown: {
        content: markdownBody,
      },
    };
  } else if (provider === 'bark') {
    bodyObj = {
      title: eventSummary.title,
      body: `${eventSummary.summary}\n${eventSummary.subtitle}`,
      group: 'Antigravity',
      level: (eventSummary.eventType === 'approval' || eventSummary.eventType === 'error') ? 'timeSensitive' : 'active',
    };
    if (secret) {
      bodyObj.device_key = secret;
    }
  } else {
    // generic JSON
    bodyObj = {
      source: 'antigravity-enhancement-suite',
      event: eventSummary.eventType,
      severity: eventSummary.severity,
      title: eventSummary.title,
      summary: eventSummary.summary,
      subtitle: eventSummary.subtitle,
      modelName: eventSummary.modelName || undefined,
      durationSec: eventSummary.durationSec,
      errorCode: eventSummary.errorCode || undefined,
      timestamp: eventSummary.timestamp,
    };
    if (secret) {
      const tsSec = String(Math.floor(nowMs / 1000));
      const rawJson = JSON.stringify(bodyObj);
      const sig = crypto.createHmac('sha256', secret).update(`${tsSec}.${rawJson}`).digest('hex');
      headers['X-Agy-Timestamp'] = tsSec;
      headers['X-Agy-Signature'] = `sha256=${sig}`;
    }
  }

  const bodyText = JSON.stringify(bodyObj);
  headers['Content-Length'] = String(Buffer.byteLength(bodyText, 'utf8'));

  return {
    provider,
    url: finalUrl,
    headers,
    bodyText,
  };
}

function getOptionalSystemProxyForUrl(targetUrlObj) {
  if (isLoopbackHost(targetUrlObj.hostname)) return '';
  const envProxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || '';
  if (!envProxy) return '';
  try {
    const parsed = new URL(/^[a-z]+:\/\//i.test(envProxy) ? envProxy : `http://${envProxy}`);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {}
  return '';
}

function postJsonNoRedirect(urlStr, headers, bodyText, timeoutMs = WEBHOOK_TIMEOUT_MS) {
  const target = new URL(urlStr);
  const proxyStr = getOptionalSystemProxyForUrl(target);

  const runDirect = () => new Promise((resolve, reject) => {
    const mod = target.protocol === 'https:' ? https : http;
    const req = mod.request({
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      path: target.pathname + target.search,
      method: 'POST',
      headers,
      timeout: timeoutMs,
    }, (res) => {
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        if (total < 4096) {
          chunks.push(chunk.subarray(0, 4096 - total));
          total += chunk.length;
        }
      });
      res.on('end', () => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400) {
          resolve({ ok: false, status, error: 'Webhook 不允许重定向响应' });
          return;
        }
        const ok = status >= 200 && status < 300;
        resolve({
          ok,
          status,
          error: ok ? '' : `HTTP ${status}`,
        });
      });
    });
    req.on('timeout', () => req.destroy(new Error('Webhook 请求超时 (5s)')));
    req.on('error', (err) => reject(new Error(err.code || err.message || 'Webhook 网络错误')));
    req.write(bodyText);
    req.end();
  });

  if (!proxyStr || target.protocol !== 'https:') {
    return runDirect();
  }

  return new Promise((resolve, reject) => {
    const proxyUrl = new URL(proxyStr);
    const targetPort = Number(target.port || 443);
    const connectReq = http.request({
      host: proxyUrl.hostname,
      port: Number(proxyUrl.port || 80),
      method: 'CONNECT',
      path: `${target.hostname}:${targetPort}`,
      timeout: timeoutMs,
    });
    connectReq.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        runDirect().then(resolve, reject);
        return;
      }
      const tlsSocket = tls.connect({ socket, servername: target.hostname });
      const req = https.request({
        hostname: target.hostname,
        port: targetPort,
        path: target.pathname + target.search,
        method: 'POST',
        headers,
        createConnection: () => tlsSocket,
        timeout: timeoutMs,
      }, (httpsRes) => {
        httpsRes.resume();
        httpsRes.on('end', () => {
          const status = httpsRes.statusCode || 0;
          if (status >= 300 && status < 400) {
            resolve({ ok: false, status, error: 'Webhook 不允许重定向响应' });
            return;
          }
          const ok = status >= 200 && status < 300;
          resolve({ ok, status, error: ok ? '' : `HTTP ${status}` });
        });
      });
      req.on('timeout', () => req.destroy(new Error('Webhook 代理请求超时 (5s)')));
      req.on('error', (err) => reject(new Error(err.code || err.message || 'Webhook 代理请求失败')));
      req.write(bodyText);
      req.end();
    });
    connectReq.on('timeout', () => connectReq.destroy(new Error('Proxy CONNECT timeout')));
    connectReq.on('error', () => runDirect().then(resolve, reject));
    connectReq.end();
  });
}

async function sendWindowsToast(eventSummary, options = {}) {
  const envPayload = {
    AGY_TOAST_TITLE: redactSensitiveText(eventSummary.title, 80),
    AGY_TOAST_BODY: redactSensitiveText(eventSummary.summary, 180),
    AGY_TOAST_SUBTITLE: redactSensitiveText(eventSummary.subtitle || 'Antigravity 增强套件', 80),
    AGY_TOAST_TAG: String(eventSummary.eventType || 'agy').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'agy',
    AGY_TOAST_SILENT: options.silent === false ? '0' : '1',
    AGY_TOAST_APP_ID: options.appId || '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe',
  };

  if (options.dryRun || process.env.AGY_NOTIFIER_DRY_RUN === '1') {
    return {
      ok: true,
      dryRun: true,
      channel: 'toast',
      envKeys: Object.keys(envPayload),
      payload: {
        title: envPayload.AGY_TOAST_TITLE,
        body: envPayload.AGY_TOAST_BODY,
        subtitle: envPayload.AGY_TOAST_SUBTITLE,
      },
    };
  }

  const runner = typeof options.execFileRunner === 'function' ? options.execFileRunner : execFileAsync;

  if (process.platform === 'darwin') {
    // 安全：零字符串插值！所有标题/正文/副标题严格通过环境变量 system attribute 传入 AppleScript，彻底杜绝脚本注入。
    const appleScript = envPayload.AGY_TOAST_SILENT === '0'
      ? 'display notification (system attribute "AGY_TOAST_BODY") with title (system attribute "AGY_TOAST_TITLE") subtitle (system attribute "AGY_TOAST_SUBTITLE") sound name "Glass"'
      : 'display notification (system attribute "AGY_TOAST_BODY") with title (system attribute "AGY_TOAST_TITLE") subtitle (system attribute "AGY_TOAST_SUBTITLE")';
    try {
      await runner(
        'osascript',
        ['-e', appleScript],
        {
          env: { ...process.env, ...envPayload },
          timeout: TOAST_TIMEOUT_MS,
          encoding: 'utf8',
        }
      );
      return { ok: true, channel: 'toast', platform: 'darwin' };
    } catch (err) {
      return {
        ok: false,
        channel: 'toast',
        platform: 'darwin',
        error: redactSensitiveText(err?.message || 'macOS 系统通知调用失败', 140),
      };
    }
  }

  if (process.platform !== 'win32') {
    return { ok: false, skipped: true, reason: 'unsupported-platform', channel: 'toast' };
  }

  try {
    await runner(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', STATIC_WINDOWS_TOAST_PS],
      {
        env: { ...process.env, ...envPayload },
        windowsHide: true,
        timeout: TOAST_TIMEOUT_MS,
        encoding: 'utf8',
      }
    );
    return { ok: true, channel: 'toast' };
  } catch (err) {
    return {
      ok: false,
      channel: 'toast',
      error: redactSensitiveText(err?.message || 'Windows Toast 调用失败', 140),
    };
  }
}

async function sendWebhook(config, eventSummary, options = {}) {
  const webhookCfg = config?.webhook || {};
  if (!webhookCfg.url) {
    return { ok: false, skipped: true, reason: 'url-not-configured', channel: 'webhook' };
  }
  let reqSpec;
  try {
    reqSpec = buildWebhookRequest(webhookCfg, eventSummary, options.nowMs || Date.now());
  } catch (err) {
    return {
      ok: false,
      channel: 'webhook',
      provider: webhookCfg.provider,
      error: redactSensitiveText(err.message, 140),
    };
  }

  if (options.dryRun || process.env.AGY_NOTIFIER_DRY_RUN === '1') {
    return {
      ok: true,
      dryRun: true,
      channel: 'webhook',
      provider: reqSpec.provider,
      urlMasked: maskWebhookUrl(webhookCfg.url),
      bodyBytes: Buffer.byteLength(reqSpec.bodyText, 'utf8'),
    };
  }

  const transport = typeof options.httpTransport === 'function' ? options.httpTransport : postJsonNoRedirect;
  try {
    const res = await transport(reqSpec.url, reqSpec.headers, reqSpec.bodyText, options.timeoutMs || WEBHOOK_TIMEOUT_MS);
    return {
      ok: Boolean(res?.ok),
      status: res?.status || 0,
      channel: 'webhook',
      provider: reqSpec.provider,
      error: res?.ok ? '' : redactSensitiveText(res?.error || 'Webhook 发送失败', 120),
    };
  } catch (err) {
    return {
      ok: false,
      channel: 'webhook',
      provider: reqSpec.provider,
      error: redactSensitiveText(err?.message || 'Webhook 请求失败', 120),
    };
  }
}

function recordHistory(entry) {
  recentHistory.unshift(entry);
  if (recentHistory.length > MAX_HISTORY) {
    recentHistory = recentHistory.slice(0, MAX_HISTORY);
  }
}

function getRecentHistory() {
  return recentHistory.map((item) => ({ ...item }));
}

function clearRecentHistory() {
  recentHistory = [];
}

function eventEnabledInConfig(config, eventType) {
  if (eventType === 'test') return true;
  if (eventType === 'completed') return Boolean(config.events?.completed);
  if (eventType === 'approval') return Boolean(config.events?.approval);
  if (eventType === 'error') return Boolean(config.events?.error);
  if (eventType === 'quota_recovered') return Boolean(config.events?.quotaRecovered);
  return true;
}

async function dispatchNotification(input = {}, options = {}) {
  const config = options.config || readConfig();
  const summary = buildEventSummary(input);
  const nowMs = options.nowMs || Date.now();
  const isTest = summary.eventType === 'test' || Boolean(input.force);

  if (!isTest) {
    if (!config.enabled) {
      return { ok: true, dispatched: false, skippedReason: 'disabled', summary };
    }
    if (!eventEnabledInConfig(config, summary.eventType)) {
      return { ok: true, dispatched: false, skippedReason: 'event-disabled', summary };
    }
    if (isInQuietHours(config.quietHours, new Date(nowMs))) {
      return { ok: true, dispatched: false, skippedReason: 'quiet-hours', summary };
    }
    const dedupeKey = `${summary.convKey}:${summary.eventType}`;
    const lastSent = dedupeMap.get(dedupeKey) || 0;
    if (config.debounceSec > 0 && nowMs - lastSent < config.debounceSec * 1000) {
      return { ok: true, dispatched: false, skippedReason: 'debounced', summary };
    }
    dedupeMap.set(dedupeKey, nowMs);
    if (dedupeMap.size > 200) {
      const oldestKey = dedupeMap.keys().next().value;
      if (oldestKey) dedupeMap.delete(oldestKey);
    }
  }

  const wantToast = options.channel
    ? (options.channel === 'all' || options.channel === 'toast')
    : Boolean(config.toast?.enabled);
  const wantWebhook = options.channel
    ? (options.channel === 'all' || options.channel === 'webhook')
    : Boolean(config.webhook?.enabled && config.webhook?.url);

  const tasks = [];
  if (wantToast) {
    tasks.push(sendWindowsToast(summary, {
      ...options,
      silent: input.toastSilent !== undefined ? Boolean(input.toastSilent) : Boolean(config.sound?.enabled),
    }));
  } else {
    tasks.push(Promise.resolve({ ok: true, skipped: true, reason: 'channel-disabled', channel: 'toast' }));
  }

  if (wantWebhook) {
    tasks.push(sendWebhook(config, summary, options));
  } else {
    tasks.push(Promise.resolve({ ok: true, skipped: true, reason: 'channel-disabled', channel: 'webhook' }));
  }

  const [toastResult, webhookResult] = await Promise.all(tasks);
  const dispatched = Boolean((wantToast && toastResult.ok) || (wantWebhook && webhookResult.ok));

  recordHistory({
    at: summary.timestamp,
    eventType: summary.eventType,
    title: summary.title,
    summary: summary.summary,
    toastOk: wantToast ? Boolean(toastResult.ok) : null,
    webhookOk: wantWebhook ? Boolean(webhookResult.ok) : null,
  });

  return {
    ok: true,
    dispatched,
    skippedReason: '',
    summary: {
      eventType: summary.eventType,
      title: summary.title,
      summary: summary.summary,
      subtitle: summary.subtitle,
      timestamp: summary.timestamp,
    },
    toast: toastResult,
    webhook: webhookResult,
  };
}

async function sendTestNotification({ channel = 'all', eventType = 'test', lang = 'zh' } = {}, options = {}) {
  const validChannel = ['all', 'toast', 'webhook'].includes(channel) ? channel : 'all';
  const validEvent = VALID_EVENTS.includes(eventType) ? eventType : 'test';
  const config = options.config || readConfig();
  if (validChannel === 'webhook' && !config.webhook?.url) {
    throw new Error('请先填写并保存有效的 Webhook URL 再测试推送');
  }
  return dispatchNotification(
    {
      eventType: validEvent,
      lang,
      force: true,
      durationSec: validEvent === 'completed' ? 42 : undefined,
      modelName: 'Gemini',
    },
    {
      ...options,
      config,
      channel: validChannel,
    }
  );
}

function resetRuntimeStateForTests() {
  dedupeMap.clear();
  recentHistory = [];
}

module.exports = {
  DEFAULT_CONFIG,
  VALID_PROVIDERS,
  VALID_EVENTS,
  VALID_SOUNDS,
  STATIC_WINDOWS_TOAST_PS,
  getConfigFile,
  isLoopbackHost,
  validateWebhookUrl,
  maskWebhookUrl,
  redactSensitiveText,
  isInQuietHours,
  normalizeConfig,
  readConfig,
  getPublicConfig,
  saveConfig,
  resetConfig,
  buildEventSummary,
  buildWebhookRequest,
  sendWindowsToast,
  sendWebhook,
  dispatchNotification,
  sendTestNotification,
  getRecentHistory,
  clearRecentHistory,
  resetRuntimeStateForTests,
};
