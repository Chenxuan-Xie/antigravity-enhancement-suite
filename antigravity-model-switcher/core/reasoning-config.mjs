// Provider effort values, independent of UI labels and saved API credentials.
// Sources: OpenAI reasoning guide, Anthropic effort, DeepSeek thinking mode.
const LABELS = { default: '默认', none: '关闭', minimal: '极低', low: '低', medium: '中', high: '高', xhigh: '超高', max: '最大' };
const SERVICE_TIER_LABELS = { default: '标准', priority: '快速', flex: '弹性' };

export function reasoningProtocol(model = {}) {
    if (['openai', 'openai-responses', 'anthropic'].includes(model.protocol)) return model.protocol;
    if (['openai', 'openai-responses', 'anthropic'].includes(model.resolvedProtocol)) return model.resolvedProtocol;
    if (/\/responses\/?$/i.test(model.baseUrl || '')) return 'openai-responses';
    return /\/messages\/?$|anthropic\.com/i.test(model.baseUrl || '') ? 'anthropic' : 'openai';
}

export function getReasoningValues(model = {}, protocol = reasoningProtocol(model)) {
    const id = String(model.modelId || '').toLowerCase().replace(/^.*\//, '');
    if (protocol === 'anthropic') {
        if (/^claude-(?:fable|mythos)-(?:5(?:[.-]1)?|preview)(?:-|$)/.test(id) ||
            /^claude-(?:opus|sonnet)-5(?:[.-]5)?(?:-|$)/.test(id) || /^claude-haiku-5[.-]5(?:-|$)/.test(id) ||
            /^claude-opus-4[.-][78](?:-|$)/.test(id)) return ['default', 'low', 'medium', 'high', 'xhigh', 'max'];
        if (/^claude-(?:opus|sonnet)-4[.-]6(?:-|$)/.test(id)) return ['default', 'low', 'medium', 'high', 'max'];
        if (/^claude-opus-4[.-]5(?:-|$)/.test(id)) return ['default', 'low', 'medium', 'high'];
        return [];
    }
    if (/^deepseek-(?:flash|v4-(?:flash|pro))(?:-|$)/.test(id)) return ['default', 'none', 'low', 'high', 'max'];
    if (/^gpt-6(?:[.-]\d+)?-(?:astra|sol|luna)(?:-|$)/.test(id)) {
        return ['default', ...(/astra|^gpt-6[.-]1-sol/.test(id) ? [] : ['none']), 'low', 'medium', 'high', 'xhigh', 'max'];
    }
    if (/^gpt-5/.test(id) && !/chat/.test(id)) {
        if (/^gpt-5-pro(?:-|$)/.test(id)) return ['default', 'high'];
        if (/^gpt-5[.-][2-5]-pro(?:-|$)/.test(id)) return ['default', 'high', 'xhigh'];
        if (/^gpt-5[.-]6(?:-|$)/.test(id)) return ['default', 'none', 'low', 'medium', 'high', 'xhigh', 'max'];
        if (/^gpt-5[.-][2-5]/.test(id)) return ['default', 'none', 'low', 'medium', 'high', 'xhigh'];
        if (/^gpt-5[.-]1-codex-max(?:-|$)/.test(id)) return ['default', 'low', 'medium', 'high', 'xhigh'];
        if (/^gpt-5[.-]1/.test(id)) return ['default', 'none', 'low', 'medium', 'high'];
        return ['default', 'minimal', 'low', 'medium', 'high'];
    }
    if (/^(?:o1|o3|o4)(?:-|$)/.test(id) && !/preview|pro|deep-research/.test(id)) return ['default', 'low', 'medium', 'high'];
    if (/^gpt-oss-/.test(id)) return ['default', 'low', 'medium', 'high'];
    return [];
}

export function getReasoningOptions(model) {
    return getReasoningValues(model).map(value => ({ value, label: LABELS[value] }));
}

export function resolveReasoningEffort(model, requested = model.reasoningEffort ?? 'default', protocol) {
    const value = String(requested);
    if (value === 'default') return value;
    if (!getReasoningValues(model, protocol).includes(value)) throw new Error('当前模型或协议不支持这个思考强度，请选择默认或其他可用档位');
    return value;
}

export function applyReasoningConfig(body, model, effort, protocol) {
    const value = resolveReasoningEffort(model, effort, protocol);
    if (value === 'default') return body; // Do not alter the relay's existing defaults.
    if (protocol === 'anthropic') {
        body.output_config = { effort: value };
        if (/^claude-opus-4[.-]5(?:-|$)/i.test(model.modelId)) {
            const budget = { low: 1024, medium: 4096, high: 8192 }[value];
            body.thinking = { type: 'enabled', budget_tokens: budget };
            body.max_tokens = Math.max(body.max_tokens, budget + 1024);
        } else {
            body.thinking = { type: 'adaptive' };
        }
        delete body.temperature;
    } else if (protocol === 'openai-responses') {
        // OpenAI Responses API 使用结构化 reasoning.effort，不接受顶层 reasoning_effort
        body.reasoning = { ...(body.reasoning && typeof body.reasoning === 'object' ? body.reasoning : {}), effort: value };
        if (value !== 'none') delete body.temperature;
    } else {
        body.reasoning_effort = value;
        if (/^deepseek-/i.test(model.modelId)) body.thinking = { type: value === 'none' ? 'disabled' : 'enabled' };
        if (value !== 'none') delete body.temperature;
    }
    return body;
}

/**
 * 返回模型在当前协议与接口下支持的速度模式档位 (OpenAI service_tier / Codex /fast)。
 * 第三方兼容中转站默认仅提供标准/快速（priority），避免对不支持 flex 的网关发送 flex 触发 502。
 */
export function getServiceTierValues(model = {}, protocol = reasoningProtocol(model)) {
    if (protocol !== 'openai' && protocol !== 'openai-responses') return [];
    const id = String(model.modelId || '').toLowerCase().replace(/^.*\//, '');
    if (/^(?:gpt-[56]|o[134])(?:[.-]|$)/.test(id) && !/chat/.test(id)) {
        let isOfficialOpenAi = false;
        try { isOfficialOpenAi = new URL(String(model.baseUrl || '')).hostname === 'api.openai.com'; } catch {}
        return isOfficialOpenAi ? ['default', 'priority', 'flex'] : ['default', 'priority'];
    }
    return [];
}

export function getServiceTierOptions(model = {}) {
    return getServiceTierValues(model).map(value => ({ value, label: SERVICE_TIER_LABELS[value] }));
}

export function resolveServiceTier(model = {}, requested = model.serviceTier ?? 'default', protocol) {
    const raw = String(requested || 'default').toLowerCase().trim();
    const value = raw === 'fast' ? 'priority' : raw;
    if (value === 'default') return 'default';
    if (!getServiceTierValues(model, protocol).includes(value)) {
        throw new Error('当前模型或协议不支持这个速度模式，请选择标准或其他可用档位');
    }
    return value;
}

export function applyServiceTierConfig(body, model, serviceTier, protocol) {
    const value = resolveServiceTier(model, serviceTier, protocol);
    if (value === 'default') return body;
    body.service_tier = value;
    return body;
}
