import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  getReasoningOptions,
  getReasoningValues,
  resolveReasoningEffort,
  getServiceTierOptions,
  getServiceTierValues,
  resolveServiceTier,
} from './reasoning-config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const providerPresets = JSON.parse(fs.readFileSync(path.join(__dirname,'provider-presets.json'),'utf8'));
export const DATA_DIR = process.env.AGY_MODEL_DATA_DIR
  ? path.resolve(process.env.AGY_MODEL_DATA_DIR) : path.join(__dirname, "..", "data");
export const MODELS_FILE = path.join(DATA_DIR, "models.json");
export const BRIDGES_DIR = path.join(DATA_DIR, "bridges");

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BRIDGES_DIR, { recursive: true });
}

const DEFAULT_STORE = {
  version: 2,
  providers: [],
  activeMode: "official", // "official" | "custom"
  activeModelId: null,
  officialModelLabel: "",
  chatRelayMode: "direct", // "direct" (直连不耗官方额度+自动桥接) | "mcp" (Agent工具协同)
  models: [],
  selectionByConversation: {},
};

export function loadModelStore() {
  ensureDirs();
  if (!fs.existsSync(MODELS_FILE)) {
    saveModelStore(DEFAULT_STORE);
    return structuredClone(DEFAULT_STORE);
  }
  try {
    const raw = fs.readFileSync(MODELS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.models) ||
        parsed.models.some(model => !model || typeof model.id !== 'string' || typeof model.modelId !== 'string')) {
      throw new Error('模型配置结构无效');
    }
    const store = {
      ...DEFAULT_STORE,
      ...parsed,
      models: Array.isArray(parsed.models) ? parsed.models : [],
    };
    if (!['official', 'custom'].includes(store.activeMode)) store.activeMode = 'official';
    // Ensure activeModelId is valid if activeMode === "custom"
    if (!store.activeModelId || !store.models.some((m) => m.id === store.activeModelId)) {
      store.activeModelId = store.models[0]?.id || null;
      if (!store.activeModelId) {
        store.activeMode = "official";
      }
    }
    const needsMigration = parsed.version!==2 || parsed.models.some(m=>!m.providerId);
    store.providers = Array.isArray(parsed.providers) ? parsed.providers : [];
    for (const model of store.models) {
      let provider = store.providers.find(p => p.id === model.providerId);
      if (!provider && model.providerId) throw Error('模型引用的服务商不存在');
      if (!provider) {
        provider=store.providers.find(p=>p.baseUrl===model.baseUrl&&p.apiKey===model.apiKey&&p.protocol===model.protocol);
        if(!provider){provider={id:'prv_'+crypto.randomBytes(6).toString('hex'),name:new URL(model.baseUrl).host,baseUrl:model.baseUrl,apiKey:model.apiKey,protocol:model.protocol||'auto'};store.providers.push(provider);}
        model.providerId=provider.id;
      }
      Object.assign(model,{baseUrl:provider.baseUrl,apiKey:provider.apiKey,protocol:provider.protocol,promptCacheRouting:VALID_CACHE_ROUTING.includes(provider.promptCacheRouting)?provider.promptCacheRouting:'auto'});
    }
    normalizeProviderDefaults(store);
    store.version=2;
    store.selectionByConversation = {};
    const selections = parsed.selectionByConversation;
    if (selections && typeof selections === 'object' && !Array.isArray(selections)) {
      for (const [conversationId, selection] of Object.entries(selections)) {
        if (!conversationId || !selection || typeof selection !== 'object') continue;
        const mode = selection.mode === 'custom' ? 'custom' : 'official';
        const modelId = typeof selection.modelId === 'string' ? selection.modelId : null;
        if (mode === 'custom' && !store.models.some(model => model.id === modelId)) continue;
        store.selectionByConversation[conversationId] = { mode, modelId };
      }
    }
    if(needsMigration){
      const backup=path.join(DATA_DIR,'models.before-providers.json');
      if(!fs.existsSync(backup))fs.copyFileSync(MODELS_FILE,backup);
      saveModelStore(store);
    }
    return store;
  } catch (err) {
    console.error("[ModelStore] Failed to parse models.json:", err.message);
    throw new Error("模型配置无法读取，请修复 models.json 后重试；原文件已保留");
  }
}

export function saveModelStore(store) {
  ensureDirs();
  const tmpFile = `${MODELS_FILE}.tmp.${process.pid}.${Date.now()}`;
  const disk={...store,models:store.models.map(model=>{if(!model.providerId)return model;const {apiKey,baseUrl,protocol,...own}=model;return own;})};
  fs.writeFileSync(tmpFile, JSON.stringify(disk, null, 2) + "\n", "utf8");
  fs.renameSync(tmpFile, MODELS_FILE);
  return store;
}

/**
 * Masks API key for safe display in frontend lists while retaining a flag that key is configured
 */
export function maskApiKey(rawKey = "") {
  const key = String(rawKey || "");
  if (key.length > 10) {
    return `${key.slice(0, 6)}••••${key.slice(-4)}`;
  }
  if (key.length > 0) {
    return `${key.slice(0, 2)}••••`;
  }
  return "";
}

const VALID_PROTOCOLS = ["auto", "openai", "openai-responses", "anthropic"];
const VALID_CACHE_ROUTING = ["auto", "enabled", "disabled"];

function parseOptionalPositiveInt(value, fieldLabel) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0 || num > 10000000) {
    throw new Error(`${fieldLabel} 必须是 1 到 10,000,000 之间的正整数`);
  }
  return num;
}

function normalizeProviderDefaults(store) {
  for (const provider of store.providers) {
    if (!VALID_CACHE_ROUTING.includes(provider.promptCacheRouting)) {
      provider.promptCacheRouting = "auto";
    }
    const siblings = store.models.filter(m => m.providerId === provider.id);
    if (provider.defaultModelId && !siblings.some(m => m.id === provider.defaultModelId)) {
      provider.defaultModelId = siblings[0]?.id || null;
    } else if (!provider.defaultModelId && siblings.length > 0) {
      provider.defaultModelId = siblings[0].id;
    }
  }
}

export function sanitizeModelForView(model, includeFullKey = false, provider = null) {
  if (!model) return null;
  const key = String(model.apiKey || "");
  const maskedKey = maskApiKey(key);
  const resolvedProvider = provider || null;
  const providerName = resolvedProvider?.name || model.providerName || "";
  const isProviderDefault = resolvedProvider
    ? Boolean(resolvedProvider.defaultModelId && resolvedProvider.defaultModelId === model.id)
    : Boolean(model.isProviderDefault);
  const promptCacheRouting = resolvedProvider?.promptCacheRouting || model.promptCacheRouting || "auto";
  return {
    ...model,
    providerName,
    isProviderDefault,
    promptCacheRouting,
    imagePolicy: model.imagePolicy || 'current',
    contextWindow: Number.isInteger(model.contextWindow) && model.contextWindow > 0 ? model.contextWindow : null,
    autoCompactThreshold: Number.isInteger(model.autoCompactThreshold) && model.autoCompactThreshold > 0 ? model.autoCompactThreshold : null,
    reasoningEffort: getReasoningValues(model).includes(model.reasoningEffort) ? model.reasoningEffort : 'default',
    reasoningOptions: getReasoningOptions(model),
    serviceTier: getServiceTierValues(model).includes(model.serviceTier) ? model.serviceTier : 'default',
    serviceTierOptions: getServiceTierOptions(model),
    apiKey: includeFullKey ? key : undefined,
    maskedApiKey: maskedKey,
    apiKeyMasked: maskedKey,
    hasApiKey: key.length > 0,
    lastTestError: model.lastTestOk === false ? (model.lastTestMessage || "") : "",
  };
}

export function getPublicStoreState(includeFullKey = false, conversationId = null) {
  const store = loadModelStore();
  normalizeProviderDefaults(store);
  const providerById = new Map(store.providers.map(p => [p.id, p]));
  const scoped = conversationId ? store.selectionByConversation?.[conversationId] : null;
  let activeMode = scoped?.mode || store.activeMode;
  let activeModelId = scoped?.modelId || store.activeModelId;
  if (activeMode === "custom" && !store.models.some((m) => m.id === activeModelId)) {
    activeModelId = store.models[0]?.id || null;
    if (!activeModelId) activeMode = "official";
  }
  const activeModel = store.models.find((m) => m.id === activeModelId) || store.models[0] || null;
  return {
    version: store.version,
    activeMode,
    activeModelId: activeModel ? activeModel.id : null,
    activeModel: sanitizeModelForView(activeModel, includeFullKey, activeModel ? providerById.get(activeModel.providerId) : null),
    officialModelLabel: store.officialModelLabel || "",
    chatRelayMode: store.chatRelayMode || "direct",
    models: store.models.map((m) => sanitizeModelForView(m, includeFullKey, providerById.get(m.providerId) || null)),
    providers: store.providers.map(p=>({...p,promptCacheRouting:VALID_CACHE_ROUTING.includes(p.promptCacheRouting)?p.promptCacheRouting:'auto',defaultModelId:p.defaultModelId||null,apiKey:includeFullKey?p.apiKey:undefined,maskedApiKey:maskApiKey(p.apiKey),hasApiKey:!!p.apiKey})),
    providerPresets,
  };
}

export function getSanitizedState(conversationId = null) {
  return getPublicStoreState(false, conversationId);
}

export function getModelById(id) {
  if (!id) return null;
  const store = loadModelStore();
  return store.models.find((m) => m.id === id) || null;
}

export function getActiveCustomModel(conversationId = null) {
  const store = loadModelStore();
  const scoped = conversationId ? store.selectionByConversation?.[conversationId] : null;
  const mode = scoped?.mode || store.activeMode;
  const modelId = scoped?.modelId || store.activeModelId;
  if (mode !== "custom" || !modelId) return null;
  return store.models.find((m) => m.id === modelId) || null;
}

export function setActiveSelection(activeMode, activeModelId = undefined, conversationId = null) {
  setSelectionState({ activeMode, activeModelId, conversationId });
  return getSanitizedState(conversationId);
}

export function setChatRelayMode(chatRelayMode) {
  setSelectionState({ chatRelayMode });
  return getSanitizedState();
}

export function recordTestResult(id, result, expectedConfig) {
  return recordModelTestResult(id, {
    ok: result?.ok,
    latencyMs: result?.latencyMs,
    resolvedProtocol: result?.resolvedProtocol,
    message: result?.replyPreview || result?.error || result?.message || "",
    error: result?.error || "",
  }, expectedConfig);
}

export function upsertModel(input, transaction = null) {
  const store = transaction || loadModelStore();
  const previous = input.id ? store.models.find(m=>m.id===input.id) : null;
  const provider = store.providers.find(p=>p.id===(input.providerId===undefined?previous?.providerId:input.providerId));
  if(input.providerId && !provider)throw Error('服务商不存在');
  input={baseUrl:provider?.baseUrl,protocol:provider?.protocol,...input,apiKey:input.apiKey||provider?.apiKey};
  const modelId = String(input.modelId || input.name || "").trim();
  const name = String(input.name || modelId).trim();
  const baseUrl = String(input.baseUrl || "").trim();
  const protocol = VALID_PROTOCOLS.includes(input.protocol)
    ? input.protocol
    : "auto";

  if (!modelId) {
    throw new Error("请填写模型名称 / 模型 ID（如 claude-sonnet-4-20250514、gpt-4o、deepseek-chat）");
  }
  if (!baseUrl) {
    throw new Error("请填写中转站 API 地址 (Base URL，如 https://api.xxx.com)");
  }
  let url;
  try { url = new URL(baseUrl); } catch { throw new Error("Base URL 必须是完整的 http:// 或 https:// 地址"); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("Base URL 仅支持 HTTP/HTTPS，不能包含用户名、密码、查询参数或片段");
  }
  if (input.protocol !== undefined && !VALID_PROTOCOLS.includes(input.protocol)) {
    throw new Error("不支持的 API 协议");
  }
  if (input.promptCacheRouting !== undefined && !VALID_CACHE_ROUTING.includes(input.promptCacheRouting)) {
    throw new Error("不支持的 promptCacheRouting 策略");
  }
  if (input.imagePolicy !== undefined && !['current', 'recent', 'off'].includes(input.imagePolicy)) {
    throw new Error("不支持的图片发送方式");
  }
  const parsedContextWindow = parseOptionalPositiveInt(input.contextWindow, "上下文窗口 (tokens)");
  const parsedCompactThreshold = parseOptionalPositiveInt(input.autoCompactThreshold, "自动压缩阈值 (tokens)");
  if (input.maxTokens !== undefined && (!Number.isInteger(Number(input.maxTokens)) || Number(input.maxTokens) <= 0)) {
    throw new Error("maxTokens 必须是正整数");
  }
  if (input.temperature !== undefined && (!Number.isFinite(Number(input.temperature)) || Number(input.temperature) < 0 || Number(input.temperature) > 2)) {
    throw new Error("temperature 必须是 0 到 2 之间的数字");
  }

  let existing = input.id ? store.models.find((m) => m.id === input.id) : null;
  if (input.id && !existing) throw new Error("待编辑的模型已不存在，请刷新后重试");
  const finalContextWindow = parsedContextWindow !== undefined ? parsedContextWindow : (existing?.contextWindow ?? null);
  const finalCompactThreshold = parsedCompactThreshold !== undefined ? parsedCompactThreshold : (existing?.autoCompactThreshold ?? null);
  if (finalContextWindow !== null && finalCompactThreshold !== null && finalCompactThreshold > finalContextWindow) {
    throw new Error("自动压缩阈值不能大于上下文窗口");
  }
  const prospective = { modelId, protocol, baseUrl };
  const reasoningEffort = input.reasoningEffort !== undefined
    ? resolveReasoningEffort(prospective, input.reasoningEffort)
    : (getReasoningValues(prospective).includes(existing?.reasoningEffort) ? existing.reasoningEffort : 'default');
  const serviceTier = input.serviceTier !== undefined
    ? resolveServiceTier(prospective, input.serviceTier)
    : (getServiceTierValues(prospective).includes(existing?.serviceTier) ? existing.serviceTier : 'default');
  const rawKey = input.apiKey !== undefined ? String(input.apiKey).trim() : "";
  const finalApiKey = (rawKey && !rawKey.includes("••••") && !rawKey.includes("****"))
    ? rawKey
    : (existing ? existing.apiKey : "");

  if (!finalApiKey) {
    throw new Error("请填写对应的 API Key");
  }

  const now = new Date().toISOString();
  if (existing) {
    if (existing.modelId !== modelId || existing.baseUrl !== baseUrl || existing.apiKey !== finalApiKey || existing.protocol !== protocol) {
      existing.lastTestOk = null;
      existing.lastTestAt = null;
      existing.lastTestLatencyMs = null;
      existing.lastTestMessage = null;
      delete existing.resolvedProtocol;
    }
    existing.name = name;
    existing.modelId = modelId;
    existing.protocol = protocol;
    existing.baseUrl = baseUrl;
    existing.apiKey = finalApiKey;
    if (input.systemPrompt !== undefined) existing.systemPrompt = String(input.systemPrompt || "");
    if (input.maxTokens !== undefined) existing.maxTokens = Number(input.maxTokens) || 4096;
    if (input.temperature !== undefined) existing.temperature = Number(input.temperature ?? 0.7);
    if (parsedContextWindow !== undefined) existing.contextWindow = parsedContextWindow;
    if (parsedCompactThreshold !== undefined) existing.autoCompactThreshold = parsedCompactThreshold;
    existing.updatedAt = now;
  } else {
    existing = {
      id: input.id || `mdl_${crypto.randomBytes(5).toString("hex")}`,
      name,
      modelId,
      protocol,
      baseUrl,
      apiKey: finalApiKey,
      systemPrompt: String(input.systemPrompt || ""),
      maxTokens: Number(input.maxTokens) || 4096,
      temperature: Number(input.temperature ?? 0.7),
      contextWindow: parsedContextWindow ?? null,
      autoCompactThreshold: parsedCompactThreshold ?? null,
      lastTestOk: null,
      lastTestLatencyMs: null,
      lastTestAt: null,
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    };
    store.models.push(existing);
  }

  if (!store.activeModelId || input.setActive === true || input.autoActivate === true) {
    store.activeModelId = existing.id;
  }
  if (input.setActiveMode) {
    store.activeMode = input.setActiveMode;
  }

  existing.reasoningEffort = reasoningEffort;
  existing.serviceTier = serviceTier;
  existing.imagePolicy = input.imagePolicy ?? existing.imagePolicy ?? 'current';
  let shared=provider||store.providers.find(p=>p.baseUrl===baseUrl&&p.apiKey===finalApiKey&&p.protocol===protocol);
  if(!shared){shared={id:'prv_'+crypto.randomBytes(6).toString('hex'),name:input.providerName||new URL(baseUrl).host,promptCacheRouting:'auto',defaultModelId:null};store.providers.push(shared);}
  const nextCacheRouting = input.promptCacheRouting !== undefined ? input.promptCacheRouting : (VALID_CACHE_ROUTING.includes(shared.promptCacheRouting) ? shared.promptCacheRouting : 'auto');
  Object.assign(shared,{baseUrl,apiKey:finalApiKey,protocol,promptCacheRouting:nextCacheRouting});
  if(input.providerName!==undefined && String(input.providerName).trim()) shared.name=String(input.providerName).trim().slice(0,100);
  if(input.isProviderDefault===true || !shared.defaultModelId) shared.defaultModelId=existing.id;
  existing.providerId=shared.id;
  for(const sibling of store.models.filter(m=>m.providerId===shared.id)){
    if(sibling.apiKey!==finalApiKey||sibling.baseUrl!==baseUrl||sibling.protocol!==protocol){sibling.lastTestOk=null;sibling.lastTestAt=null;delete sibling.resolvedProtocol;}
    Object.assign(sibling,{baseUrl,apiKey:finalApiKey,protocol,promptCacheRouting:nextCacheRouting});
    if(!getReasoningValues(sibling).includes(sibling.reasoningEffort))sibling.reasoningEffort='default';
    if(!getServiceTierValues(sibling).includes(sibling.serviceTier))sibling.serviceTier='default';
  }
  if(!transaction)saveModelStore(store);
  return existing;
}

export function getProvider(id) { return loadModelStore().providers.find(p=>p.id===id)||null; }
export function importProviderModels(input) {
  if(!Array.isArray(input.modelIds))throw Error('modelIds 必须是模型列表');
  const modelIds=[...new Set(input.modelIds.map(id=>typeof id==='string'?id.trim():id))];
  if(!modelIds.length||modelIds.length>500||modelIds.some(id=>typeof id!=='string'||!id.trim()||id.length>256))throw Error('请选择 1 至 500 个有效模型');
  const store=loadModelStore(),models=[];
  const hadModelsBefore = store.models.length > 0;
  let providerId=input.providerId||store.providers.find(p=>p.baseUrl===String(input.baseUrl||'').trim()&&p.apiKey===String(input.apiKey||'').trim()&&p.protocol===(input.protocol||'auto'))?.id;
  for(const modelId of modelIds){
    const existing=providerId&&store.models.find(m=>m.providerId===providerId&&m.modelId===modelId);
    const model=upsertModel({...input,id:existing?.id,providerId,modelId,name:existing?.name||modelId,autoActivate:false},store);
    providerId=model.providerId;models.push(model);
  }
  const conversationId = typeof input.conversationId === 'string' && input.conversationId && input.conversationId !== 'auto'
    ? input.conversationId
    : null;
  const shouldActivate = input.autoActivate === true || (input.autoActivate !== false && !hadModelsBefore && store.activeMode !== 'custom');
  if (shouldActivate && models.length > 0) {
    store.activeMode = 'custom';
    store.activeModelId = models[0].id;
    if (conversationId) {
      store.selectionByConversation ??= {};
      store.selectionByConversation[conversationId] = { mode: 'custom', modelId: models[0].id };
    }
  }
  saveModelStore(store);
  return {
    models: models.map(m => sanitizeModelForView(m)),
    activated: Boolean(shouldActivate && models.length > 0),
    state: getSanitizedState(conversationId),
  };
}
export function updateProvider(input) {
  const store=loadModelStore(),provider=store.providers.find(p=>p.id===input.id);
  if(!provider)throw Error('服务商不存在');
  const linked=store.models.find(m=>m.providerId===provider.id);
  if(linked)upsertModel({...input,id:linked.id,name:linked.name,modelId:linked.modelId,providerId:provider.id},store);
  else throw Error('请先为服务商导入模型');
  if(input.providerName!==undefined)provider.name=String(input.providerName).trim().slice(0,100)||provider.name;
  if(input.promptCacheRouting!==undefined){
    if(!VALID_CACHE_ROUTING.includes(input.promptCacheRouting))throw Error('不支持的 promptCacheRouting 策略');
    provider.promptCacheRouting=input.promptCacheRouting;
  }
  if(input.defaultModelId!==undefined){
    const targetDefault=store.models.find(m=>m.providerId===provider.id&&(m.id===input.defaultModelId||m.modelId===input.defaultModelId));
    if(input.defaultModelId && !targetDefault)throw Error('指定的默认模型不属于该服务商');
    provider.defaultModelId=targetDefault?.id||null;
  }
  normalizeProviderDefaults(store);
  saveModelStore(store);return getSanitizedState();
}

export function setModelReasoningEffort(id, effort, activate = false, conversationId = null) {
  const store = loadModelStore();
  const model = store.models.find(m => m.id === id);
  if (!model) throw new Error('指定的模型不存在，请刷新模型列表');
  model.reasoningEffort = resolveReasoningEffort(model, effort);
  model.updatedAt = new Date().toISOString();
  if (activate) {
    store.activeModelId = model.id;
    store.activeMode = 'custom';
    if (conversationId && conversationId !== 'auto') {
      store.selectionByConversation ??= {};
      store.selectionByConversation[conversationId] = { mode: 'custom', modelId: model.id };
    }
  }
  saveModelStore(store);
  return getSanitizedState(conversationId && conversationId !== 'auto' ? conversationId : null);
}

export function setModelServiceTier(id, serviceTier, activate = false, conversationId = null) {
  const store = loadModelStore();
  const model = store.models.find(m => m.id === id);
  if (!model) throw new Error('指定的模型不存在，请刷新模型列表');
  model.serviceTier = resolveServiceTier(model, serviceTier);
  model.updatedAt = new Date().toISOString();
  if (activate) {
    store.activeModelId = model.id;
    store.activeMode = 'custom';
    if (conversationId && conversationId !== 'auto') {
      store.selectionByConversation ??= {};
      store.selectionByConversation[conversationId] = { mode: 'custom', modelId: model.id };
    }
  }
  saveModelStore(store);
  return getSanitizedState(conversationId && conversationId !== 'auto' ? conversationId : null);
}

export function recordModelTestResult(id, result, expectedConfig) {
  const store = loadModelStore();
  const model = store.models.find((m) => m.id === id);
  if (!model) return null;
  if (expectedConfig && ['modelId', 'baseUrl', 'apiKey', 'protocol'].some(field => model[field] !== expectedConfig[field])) return null;
  model.lastTestOk = Boolean(result.ok);
  model.lastTestLatencyMs = typeof result.latencyMs === "number" ? result.latencyMs : null;
  model.lastTestAt = new Date().toISOString();
  model.lastTestMessage = String(result.message || result.error || "");
  if (result.resolvedProtocol) {
    model.resolvedProtocol = result.resolvedProtocol;
  }
  saveModelStore(store);
  return model;
}

export function deleteModel(id) {
  const store = loadModelStore();
  const idx = store.models.findIndex((m) => m.id === id);
  if (idx === -1) {
    return false;
  }
  const removed = store.models[idx];
  store.models.splice(idx, 1);
  if (removed.providerId) {
    const provider = store.providers.find(p => p.id === removed.providerId);
    if (provider && provider.defaultModelId === id) {
      const nextSibling = store.models.find(m => m.providerId === provider.id);
      provider.defaultModelId = nextSibling?.id || null;
    }
  }
  if (store.activeModelId === id) {
    store.activeModelId = store.models[0]?.id || null;
    store.activeMode = "official";
  }
  saveModelStore(store);
  return true;
}

export function setSelectionState({ activeMode, activeModelId, officialModelLabel, chatRelayMode, conversationId }) {
  const store = loadModelStore();
  if (activeMode !== undefined && !["official", "custom"].includes(activeMode)) throw new Error("无效的模型切换模式");
  if (chatRelayMode !== undefined && !["direct", "mcp"].includes(chatRelayMode)) throw new Error("无效的中转模式");
  const scopedBefore = conversationId ? store.selectionByConversation?.[conversationId] : null;
  if (activeMode !== undefined) {
    store.activeMode = activeMode;
  } else if (scopedBefore?.mode) {
    store.activeMode = scopedBefore.mode;
  }
  if (activeModelId !== undefined) {
    const target = store.models.find((m) => m.id === activeModelId || m.name === activeModelId || m.modelId === activeModelId);
    if (target) {
      store.activeModelId = target.id;
    } else if (activeModelId !== null) {
      throw new Error("指定的模型不存在，请刷新模型列表");
    } else if (activeModelId === null && activeMode !== "custom") {
      // keep existing activeModelId as default when switching back to custom later
    }
  } else if (scopedBefore?.modelId) {
    store.activeModelId = scopedBefore.modelId;
  }
  if (store.activeMode === "custom" && !store.models.some(m => m.id === store.activeModelId)) {
    throw new Error("请先添加并选择一个自定义模型");
  }
  if (typeof officialModelLabel === "string") {
    store.officialModelLabel = officialModelLabel;
  }
  if (chatRelayMode === "direct" || chatRelayMode === "mcp") {
    store.chatRelayMode = chatRelayMode;
  }
  if (conversationId && (activeMode !== undefined || activeModelId !== undefined)) {
    store.selectionByConversation ??= {};
    store.selectionByConversation[conversationId] = {
      mode: store.activeMode,
      modelId: store.activeModelId || null,
    };
  }
  saveModelStore(store);
  return store;
}

export function resolveModelByIdOrName(idOrName) {
  const store = loadModelStore();
  if (idOrName) {
    const q = String(idOrName).trim().toLowerCase();
    const match = store.models.find(
      (m) =>
        m.id.toLowerCase() === q ||
        m.name.toLowerCase() === q ||
        m.modelId.toLowerCase() === q
    );
    if (match) return match;
    return null;
  }
  if (store.activeModelId) {
    const active = store.models.find((m) => m.id === store.activeModelId);
    if (active) return active;
  }
  return store.models[0] || null;
}
