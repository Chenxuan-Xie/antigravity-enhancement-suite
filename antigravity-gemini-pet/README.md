# Antigravity Gemini 娘桌面伴侣 v3.0 (`antigravity-gemini-pet`)

专为 **Antigravity Enhancement Suite** 打造的独立模块化 **粉金异瞳动漫猫娘「Gemini 娘」** 伴生宠物组件：完全零侵入官方 `app.asar`、按需安装、关闭即零残留（0 DOM / 0 Canvas / 0 定时器 / 0 CPU）。

---

## ✨ v3.0 核心升级亮点

1. **原画级粉金异瞳动漫质感 & 精致紧凑默认尺寸**：
   - 默认尺寸精调为 **`96 × 96 px`**，鞋底精准贴靠聊天输入框右上沿（绝不遮挡正文）；支持 **`64–180 px` 实时滑块**、4 档快速尺寸预设（迷你 `72` / 精致 `96` / 标准 `122` / 大图 `152`）与 **`Ctrl + 滚轮`** 即时微调。
   - 借鉴 **[dsh-pet](https://github.com/PC2005-cloud/dsh-pet)** 质感渲染管线：采用 **`fetch → Blob URL` 内存缓存 + A/B 双缓冲平滑淡入淡出（`0.18s`）** 消除一切切换闪烁；叠加双层柔光投影与动态缩放的**物理接地阴影**（浅色羊皮纸立体通透、深色暖炭黑星光背光防融底）。
2. **14 帧高清透明立绘 + 24fps VP9-Alpha 透明 `.webm` 双引擎 + 7 套定制 WAV 音效**：
   - 内置 `idle`、`idle_blink`、`think`、`wait`、`happy`、`angry`、`drag`、`sleep`、`bonk`（已深度精修透明边缘）、`eat_token`、`sign_qu`、`toast`、`walk`、`wu_palm` 共 **14 帧 `512×512` 高清透明立绘** 与 `idle.webm`、`eat_token.webm` 两组 **24fps 透明视频动画**。
   - 可随时将更多同名透明 `.webm` 放入 `antigravity-gemini-pet/assets/webm/`，右键点击「🔄 重新扫描素材」即可自动优先播放。
3. **60fps 反重力星辰滑行 + 五连戳「老吴撼地掌」+ 物理抛掷**：
   - 独立 Canvas 粒子层渲染紫金双星反重力轨道环、上升光丝与双螺旋星河拖尾（静止无特效时自动休眠，0% 空闲 CPU）。
   - 轻戳 1–2 下摸头呼噜（`nya.wav`），3 连戳炸毛哈气（`hiss.wav`），**5 连戳触发终极奥义「老吴撼地掌」**（金紫冲击波 + 局部震动 + `palm.wav`）。
   - 慢拖放哪停哪（靠近输入框右上角柔和吸附），快拖触发重力下落与落地 Q 弹反弹（`land.wav`）。
4. **用户逐项自定义随机动作池（🎲 Random Pool）**：
   - 右键猫娘或点击悬停快捷条 `⚙️` 打开 **「🎲 随机动作池」** 标签页，可逐项勾选/取消允许随机表演的动作（狂炫 Token、反重力星辰滑行、吐司鞋垫、金锤 BONK、举「区」牌、蜷缩打盹、开心欢呼、托腮思考、当前节日专属彩蛋、老吴撼地掌），支持一键预设（全选 / 仅安静动作 / 社区整活）、`▶` 立即试演、随机频率（25s / 48s / 105s）与原地固定开关。
5. **9 种公历 / 中国农历自动节日装扮 + 轻量倒计时待办**：
   - 零外部依赖自动识别 **春节/除夕/元宵、圣诞节、中秋节、万圣节、端午节、情人节/七夕、元旦/生日庆典、深夜暖灯（23:00–05:00）** 与日常星空，以高清矢量叠层饰品精准贴合原画立绘，支持随时手动预览。
   - 内置轻量倒计时待办（输入如 `25m 喝水`），到期自动举牌提醒并冒泡。
6. **主套件深度无缝联动**：
   - 实时监听 `agy-token-stream`、`agy-notifier-event` 与 `/api/accounts` 额度接口，自动呈现思考、狂炫 Token、等待审批、完成庆祝与低配额提醒。

---

## 🏗️ 主套件正式集成架构

- **模块注册**：在 `suite/modules.cjs` 中登记为 `geminiPet`（`runtimeDirs: ['antigravity-gemini-pet']`、`backendRoutes: ['/api/suite/pet-assets']`），仅勾选安装时才将本目录与素材复制到运行目录，未选则零磁盘占用。
- **静态素材路由**：`suite/api.mjs` 提供回环专属 `/api/suite/pet-assets`（含清单扫描、`image/png` / `video/webm` / `audio/wav` 流式响应、`HTTP 206 Range` 断点续传、严格文件名白名单与符号链接逃逸拦截，未安装返回 `501`、控制中心关闭返回 `403`）。
- **渲染注入与隔离**：经 `antigravity-claude-skin/tools/build-i18n.js` 按需打包进渲染层，固定层 `z-index` 严格锁定在 `9920–9940`（位于侧边抽屉 `9970+` 与业务弹窗 `10010+` 之下），控制中心关闭时立即调用 `window.__agyGeminiPetCleanup()` 释放所有 DOM、Canvas、Blob URL 与音频资源。

---

## 🙏 致谢与授权

- 粉金异瞳猫娘透明立绘、24fps 透明 WebM 动画、定制 WAV 音效及反重力星辰拖尾设计源自 MIT 开源项目 **[oliverpan0755/antigravity-pet](https://github.com/oliverpan0755/antigravity-pet)**。
- A/B 双缓冲零闪烁切换、公历/农历时段感知与物理拖拽抛掷机制借鉴自 MIT 开源项目 **[PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)**。
- 完整第三方许可与非官方社区二创声明详见 [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)。
