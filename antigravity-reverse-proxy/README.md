# Antigravity Reverse Proxy (`antigravity-reverse-proxy`)

> [!WARNING]
> **⚠️ 风险提示**：反代存在风险，**可能导致您的账号 Antigravity 功能被封禁或 Google 账号被封号**。
> 本模块为 **Antigravity Enhancement Suite** 的独立可选功能组件，**默认保持关闭状态**，不会在未授权时主动监听反代端口。请仅在充分了解并自愿承担风险后，在「增强套件控制中心」或安装器中手动开启。

## 核心能力

1. **自主勾选反代账号池**：读取当前已授权的 Google 账号列表，逐账号勾选加入/移出反代池；未勾选的账号绝不会被反代调用。
2. **三协议兼容本地网关（严格 `127.0.0.1` 回环）**：
   - OpenAI 兼容：`POST /v1/chat/completions`、`GET /v1/models`（流式 SSE、`reasoning_content`、`tool_calls`）
   - Anthropic Messages 兼容：`POST /v1/messages`（流式 `thinking_delta` / `text_delta` / `tool_use`）
   - Gemini 原生兼容：`POST /v1beta/models/{model}:generateContent` / `:streamGenerateContent`
3. **本机高熵 Key 鉴权与自动故障转移**：自动生成可一键重置的 `sk-agy-local-...` 鉴权密钥；支持轮询均衡 / 优先高配额 / 同会话粘性三种调度策略，遇 `429` / `503` 自动冷却并无缝切换至池内下一个健康账号。

## 模块结构

```text
antigravity-reverse-proxy/
├── core/
│   ├── proxy-server.mjs    # 独立本机回环反代引擎、协议转换与多账号调度池
│   └── proxy-panel.js      # 独立反代管理弹窗与可选侧栏快捷入口
├── data/
│   └── reverse-proxy.example.json  # 匿名配置模板（真实配置自动保存在 data/reverse-proxy.json，已 gitignore）
└── README.md
```
