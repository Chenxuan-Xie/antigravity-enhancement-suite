# Antigravity Gemini 娘桌面宠物（`antigravity-gemini-pet`）

零外部依赖、纯前端矢量分层骨骼动画的 **Q 版异瞳猫娘 Gemini 娘桌面宠物（Gemini Companion Pet）** 独立模块化组件。无需修改官方 `app.asar`，无外链位图资源，关闭开关后 **0 残留 DOM、0 定时器、0 监听器、0% CPU**。

---

## ✨ 视觉形象与设计亮点

- **高度还原的原创 Q 版二头身 Gemini 娘矢量立绘**：
  - **标志性异瞳**：画面左眼为**玫粉 / 洋红渐变**，画面右眼为**暖琥珀金渐变**，浓密睫毛配白色星芒高光，待机时瞳孔平滑追随鼠标光标；
  - **蓝紫渐变长卷发与萌系部件**：呆毛（随呼吸与动作摆动）、两侧丸子头、紫色绒毛猫耳（粉红耳窝 + 白色绒毛，随机抖耳）、蓬松蓝紫渐变大猫尾（浅蓝尾尖）；
  - **标志性金边镭射四芒星头饰**：右侧猫耳丸子头处的超大青粉紫渐变四芒星发卡与垂坠小星芒流苏，与领口、腰带、燕尾摆、腿环的四芒星挂饰呼应；
  - **星空偶像小礼服**：深星空靛蓝（`#2B275C`）挂脖小上衣、紫色交叉星带、白色蓬蓬袖套（靛蓝袖口）、白色蕾丝褶裙、星空燕尾披风摆、堆堆白袜蝴蝶结与镭射厚底小皮鞋；
- **浅色 / 深色双主题自适应**：自动感知 Claude 羊皮纸浅色与暖炭黑深色主题（`body.theme-dark` / `html.dark` / `.vscode-dark`），深色下自动启用柔和蓝紫星光轮廓光晕，气泡、悬浮快捷条与右键菜单均采用同色系毛玻璃视觉；
- **默认停靠聊天输入框右上方**：默认精准坐落在 `[data-testid="agent-input-box"]` 右上沿，随侧边栏展开与窗口缩放自动跟随，绝不遮挡输入正文与发送按钮；支持自由拖拽甩抛、物理反弹、Q 弹挤压与一键回正。

---

## 🎭 18 种精细动作状态机

| 分类 | 状态 ID | 中文名称 | 触发方式与视觉表现 |
| --- | --- | --- | --- |
| 基础 | `idle` | 待机陪伴 | 自然呼吸、随机单/双眨眼、偶发抖耳、轻摇大猫尾、异瞳追随鼠标 |
| 日常 | `wave` | 元气招手 | 右手高举微笑招手 + 星星闪耀（唤出/回正/手动点播） |
| 日常 | `stretch` | 超大伸懒腰 | 双臂高举舒展 + 翘尾 + `> <` 满足眯眼（长待机自动或点播） |
| 日常 | `sleep` | 打盹小憩 | 120s 无交互自动进入低头轻鼾 + 闭眼 + 漂浮星光 `Zzz` |
| 日常 | `curious` | 好奇歪头追光 | 头部左右歪头 + 竖耳 + 漂浮问号，好奇观察光标 |
| 日常 | `coffee` | 捧热咖啡陪伴 | 捧起冒热气的星光拿铁咖啡杯，深夜时段自动陪伴或点播 |
| 日常 | `roam` | 悠闲散步 | 自由定位且非固定模式下，踩着厚底鞋安全区内小步漫游与自动转向 |
| 日常 | `peek` | 贴边躲藏探头 | 收起停靠屏幕左/右边缘，只露猫耳、四芒星发卡与异瞳悄悄守望 |
| 工作联动 | `typing` | 敲键盘赶代码 | 监听到流式生成（`agy-token-stream` `delta` / `input-cancel-button`）触发，双臂高频敲击悬浮全息星光键盘 |
| 工作联动 | `reading` | 认真阅读思考 | 监听到首字等待 / 思考流（`phase:'start'` / `kind:'thinking'` / `首字`）触发，戴金丝圆框眼镜翻看星空书卷 |
| 工作联动 | `tool` | 护目镜修齿轮施法 | 监听到工具执行态（`tool-group-collapsible` / `Running command` / `工具执行中` / `kind:'tool'`）触发，拉下赛博星空护目镜 + 双精度齿轮联动旋转 |
| 工作联动 | `waiting` | 举星牌等你确认 | 检测到 `Proceed` / `继续执行` / 审批确认按钮时触发，举起四芒星小牌左右张望 |
| 工作联动 | `cheer` | 欢呼撒四芒星花 | 流式生成或原生对话正常完成时触发，双臂跳跃 + 异瞳变双四芒星眼 + 满屏星花粒子爆发 |
| 情绪安抚 | `dizzy` | 委屈晕乎（可摸头安抚） | 监听到 `[role="alert"]` 报错提示或中转错误时触发，蚊香转圈眼 + 垂耳冷汗；**左键摸头可立即顺毛安抚恢复微笑** |
| 互动玩法 | `purr` | 摸头害羞冒爱心 | 左键点击/连点触发，Q 弹挤压 + `^ ^` 害羞眯眼 + 粉红腮红 + 爱心粒子 + 连击亲密度反馈 |
| 互动玩法 | `feed` | 投喂星光小鱼干 | 双击宠物或菜单点击触发，双手捧星光小鱼干大口嚼嚼嚼 `>w<` + 星屑粒子 |
| 互动玩法 | `yarn` | 玩极光毛线球 | 菜单点击或随机玩耍触发，挥手拍打弹跳蓝紫极光毛线球 |
| 物理拖拽 | `drag` | 被拎起悬空 | 过阻尼弹簧跟手拖拽 + 水平速度惯性倾角 + 甩抛重力反弹与落地 Q 弹（空中接住可触发彩蛋星花） |

---

## 🏮 节日与限定装扮系统（自动感知日期 + 手动一键切换）

内置零依赖公历 + ICU 中国农历（`en-u-ca-chinese`）日期感知引擎（支持 `auto` 自动切换，也可在右键菜单的「节日与限定装扮」中随时一键预览）：

| 主题 ID | 名称 | 自动触发时间 | 专属装扮与特效 |
| --- | --- | --- | --- |
| `auto` | 自动感知 | 默认开启 | 依当前本地公历/农历与时段自动匹配下列主题 |
| `none` | 日常星空偶像装 | 常规日间 | 标准经典星空偶像小礼服与镭射四芒星头饰 |
| `spring` | 春节灯笼烟花 | 农历腊月廿八 ～ 正月十五 | 摇曳红金「福」字灯笼 + 喜庆星光烟花粒子 |
| `christmas` | 圣诞帽与飘雪 | 12 月 22 日 ～ 12 月 26 日 | 软绵绵红白毛绒圣诞帽 + 缓缓飘落的晶莹雪花 |
| `midautumn` | 中秋望月吃月饼 | 农历八月十三 ～ 八月十七 | 柔和满月光轮背景 + 金色「月」字星光月饼 |
| `halloween` | 万圣节魔女帽南瓜 | 10 月 29 日 ～ 11 月 1 日 | 星空紫金小魔女帽 + 悬浮微笑南瓜灯 + 萌系小幽灵 |
| `birthday` | 生日庆典与蛋糕 | 跨年 12/31 ～ 元旦 1/2（或手动） | 金色宝石派对小王冠 + 草莓蜡烛星光奶油蛋糕 |
| `latenight` | 深夜咖啡暖灯陪伴 | 每日 23:00 ～ 次日 04:59 | 暖黄台灯星光晕 + 弯月 + 冒热气热拿铁与贴心休息提醒 |

---

## 🎮 交互方式一览

- **左键单击**：摸头呼噜冒爱心（连续点击触发亲密度连击；晕乎状态下一键顺毛安抚）
- **左键双击**：投喂星光小鱼干
- **按住拖拽 / 轻甩**：过阻尼弹簧跟手移动；快速甩出触发抛物线飞行、屏幕四壁弹性碰撞、地面摩擦与冲击力自适应 Q 弹挤压；空中点击接住触发彩蛋星花
- **悬停微工具条**：悬停宠物上方浮现 6 个轻量快捷按钮（摸头 / 喂鱼 / 切换节日装扮 / 一键回正到输入框右上方 / 贴边躲藏收起 / 打开完整菜单）
- **右键点击（或触屏长按）**：打开中英双语快捷菜单，支持全部动作点播、全部节日装扮切换、3 档缩放（小/标准/大）、静音气泡、安静陪伴模式、原地固定、自动联动开关、回正到输入框右上方与贴边躲藏
- **中英文双语同步**：读取 `window.__agySuiteSettings?.i18n`，并监听 `agy-suite-settings-updated` 事件即时切换全部气泡、提示、ARIA 标签与右键菜单文案
- **无障碍支持**：自动遵循 `prefers-reduced-motion: reduce` 减少动效，并支持键盘 `Tab` / `Enter` / `Esc` 交互

---

## 🔌 公开 API（供自动化测试、截图展示与控制中心调用）

组件文件：`antigravity-gemini-pet/core/pet-widget.js`

挂载后暴露以下全局对象：

- `window.__agyGeminiPetCleanup()`：幂等彻底卸载函数，清除全部定时器、`requestAnimationFrame`、`MutationObserver`、`ResizeObserver`、全局事件监听、DOM 节点（`#agy-gemini-pet-root`、`#agy-gemini-pet-menu`、`#agy-gemini-pet-particles`、`#agy-gemini-pet-style`）并删除 `window.__agyGeminiPet`。
- `window.__agyGeminiPet`：
  - `setMood(mood, opts?)`：切换至任意 18 种动作状态；`opts` 支持 `{ text, durationMs, sticky, lockMs, silent, forceBubble, side }`（传 `sticky: true` 可定格状态便于高清截图）。
  - `playAction(action, opts?)`：触发互动动作（如 `'pat'` / `'feed'` / `'yarn'` / `'coffee'` / `'soothe'` / `'walk'` / `'tuck'` / `'untuck'` / `'dockComposer'` / `'festival:spring'` 等）。
  - `setFestival(mode, opts?)` / `cycleFestival()` / `detectAutoFestival(date?)`：切换或探测节日主题（`'auto' | 'none' | 'spring' | 'christmas' | 'midautumn' | 'halloween' | 'birthday' | 'latenight'`）。
  - `say(text, opts?)` / `clearBubble()`：弹出或清空头顶轻量气泡。
  - `setScale('small' | 'medium' | 'large' | number)`：调整缩放比例（0.65 ～ 1.45）。
  - `setMuted(bool)` / `setQuietMode(bool)` / `setFixedMode(bool)` / `setAutoReact(bool)`：切换偏好设置（持久化于 `localStorage.__agy_gemini_pet_v2__`）。
  - `setTucked(bool, side?)` / `setPosition(x, y)` / `dockToComposer()` / `resetPosition()`：边缘躲藏、自由定位与一键回正到聊天输入框右上方。
  - `openMenu(x?, y?)` / `closeMenu()`：打开/关闭快捷互动菜单。
  - `getState()` / `getActions()` / `getFestivals()` / `refresh()` / `destroy()`：读取完整状态快照与元数据。

---

## 🧩 主套件正式集成架构

本组件已完整接入 **Antigravity Enhancement Suite** 模块化体系，所有挂载节点均统一标注 `data-ag-localization-skip="true"` 且严格分层在 `z-index: 9920–9940`（位于全部侧边抽屉与业务弹窗之下），与汉化引擎、皮肤系统及全部工作台模块零冲突：

1. **模块化元数据与按需安装（`suite/modules.cjs` · `suite/install.cjs` · `install-all.ps1`）**
   - 已注册为独立可选模块 `geminiPet`（属于「核心与陪伴」分组），包含于 `recommended` 与 `full` 预设；
   - 支持在 PowerShell 图形安装向导中自由勾选，或通过 CLI 参数 `-Modules skin,i18n,geminiPet` 按需单独安装；未安装时不注入、不拷贝多余文件。
2. **控制中心即时热启停（`suite/control-center.js` · `suite/settings.cjs`）**
   - 控制中心「核心与陪伴」区块提供独立开关与「🐾 动作/节日」直达按钮，打开即时挂载、关闭立即触发 `window.__agyGeminiPetCleanup()` 实现 0 DOM / 0 定时器 / 0% CPU 零残留卸载。
3. **快捷命令面板联动（`suite/command-palette.js`）**
   - 按 `Alt+K` 调出全能命令面板，支持快捷开关桌宠、打开互动/节日装扮菜单、切换节日皮肤及一键回正到聊天输入框右上方。
4. **外置运行时编译注册（`antigravity-claude-skin/tools/build-i18n.js`）**
   - 编译时注册为按需懒执行的 `window.__agySuiteModules.geminiPet` 工厂函数，严格遵守零改写官方 `app.asar` 红线；同时支持实时响应 `agy-suite-settings-updated`（中英双语/浅深双主题）与 `agy-token-stream` 流式事件。
