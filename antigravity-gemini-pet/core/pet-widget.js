(() => {
  window.__agyGeminiPetCleanup?.();

  const SKIP_I18N_ATTR = 'data-ag-localization-skip';
  const STORAGE_KEY = '__agy_gemini_pet_v2__';
  const VERSION = '2.0.0';
  const BASE_WIDTH = 152;
  const ASPECT_H_OVER_W = 260 / 236;

  // Physics constants aligned with dsh-pet (over-damped spring drag + parabolic throw + Q-bounce squash)
  const SPRING_K = 210;
  const SPRING_C = 31;
  const TRAIL_KEEP_MS = 200;
  const RELEASE_WINDOW_MS = 150;
  const RELEASE_STALE_MS = 150;
  const MIN_SPAN_MS = 20;
  const SEG_MIN_DT_MS = 8;
  const DEAD_ZONE_SPEED = 460;
  const MAX_THROW_SPEED = 2800;
  const PEAK_WEIGHT = 0.5;
  const ACCEL_REF = 7500;
  const ACCEL_GAIN_MAX = 0.55;
  const GRAVITY = 1550;
  const RESTITUTION = 0.72;
  const GROUND_FRICTION = 2.8;
  const REST_VY = 42;
  const REST_VX = 18;
  const MAX_STEP_DT = 0.05;
  const SQ_DURATION_MS = 230;
  const SQ_SQUASH = 0.68;

  const SCALE_PRESETS = {
    small: 0.78,
    medium: 1.0,
    large: 1.24
  };

  const DEFAULT_PREFS = {
    version: 2,
    scalePreset: 'medium',
    scale: 1.0,
    positionMode: 'composer', // 'composer' (top-right rim of chat input box) | 'free'
    rx: null,
    ry: null,
    facing: 'left',
    muted: false,
    quietMode: false,
    fixedMode: false,
    autoReact: true,
    tucked: false,
    dockSide: 'right',
    festivalMode: 'auto', // 'auto' | 'none' | 'spring' | 'christmas' | 'midautumn' | 'halloween' | 'birthday' | 'latenight'
    affinity: 0,
    pats: 0,
    feeds: 0
  };

  // ---- Festival & Special Scene Registry (Auto Date Detection + Manual Preview) ----
  const FESTIVALS = {
    none: {
      id: 'none',
      icon: '✦',
      zh: '日常星空偶像装',
      en: 'Default Starlight Idol',
      greetingZh: '换回经典星空偶像装啦，闪闪发光 ✦',
      greetingEn: 'Back in classic Starlight Idol outfit ✦'
    },
    spring: {
      id: 'spring',
      icon: '🏮',
      zh: '春节灯笼烟花',
      en: 'Lunar New Year',
      greetingZh: '新春快乐！挂上红灯笼、放星光烟花，祝你代码零 Bug 🧧✨',
      greetingEn: 'Happy Lunar New Year! Lanterns, fireworks & zero-bug fortune 🧧✨'
    },
    christmas: {
      id: 'christmas',
      icon: '🎄',
      zh: '圣诞帽与飘雪',
      en: 'Christmas Snow',
      greetingZh: '圣诞快乐喵！戴上软绵绵圣诞帽，陪你看星光雪花 ❄️🎄',
      greetingEn: 'Merry Christmas! Cozy Santa hat & falling starlight snow ❄️🎄'
    },
    midautumn: {
      id: 'midautumn',
      icon: '🥮',
      zh: '中秋望月吃月饼',
      en: 'Mid-Autumn Moon',
      greetingZh: '中秋团圆夜！一起赏明月、分一块金灿灿的星光月饼吧 🌕🥮',
      greetingEn: 'Happy Mid-Autumn! Sharing moonlight & golden starlight mooncake 🌕🥮'
    },
    halloween: {
      id: 'halloween',
      icon: '🎃',
      zh: '万圣节魔女帽南瓜',
      en: 'Halloween Witch',
      greetingZh: '不给小鱼干就捣蛋！星空小魔女带着南瓜灯登场啦 🎃👻',
      greetingEn: 'Trick or treat! Starry witch hat & floating pumpkin ready 🎃👻'
    },
    birthday: {
      id: 'birthday',
      icon: '🎂',
      zh: '生日庆典与蛋糕',
      en: 'Party & Cake',
      greetingZh: '庆典时刻！戴上小王冠，切开草莓星光蛋糕一起庆祝吧 🎂🎉',
      greetingEn: 'Celebration time! Party crown & strawberry starlight cake 🎂🎉'
    },
    latenight: {
      id: 'latenight',
      icon: '☕',
      zh: '深夜咖啡暖灯陪伴',
      en: 'Late-Night Coffee',
      greetingZh: '夜深啦，点一盏暖灯端杯热拿铁陪你，忙完记得早点休息哦 ☕🌙',
      greetingEn: 'Late night shift! Warm lamp & hot latte—remember to rest soon ☕🌙'
    }
  };

  // ---- Zero-Dependency Solar + ICU Chinese Lunar Holiday Auto-Detector (inspired by dsh-pet time-context.ts) ----
  let cachedLunarFmt;
  function getLunarFormatter() {
    if (cachedLunarFmt === null) return null;
    if (!cachedLunarFmt) {
      try {
        const fmt = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', year: 'numeric' });
        cachedLunarFmt = fmt.resolvedOptions().calendar === 'chinese' ? fmt : null;
      } catch {
        cachedLunarFmt = null;
      }
    }
    return cachedLunarFmt;
  }

  function getLunarParts(date) {
    const fmt = getLunarFormatter();
    if (!fmt) return null;
    try {
      const parts = fmt.formatToParts(date);
      const pick = (type) => parts.find((p) => p.type === type)?.value;
      const rawMonth = pick('month');
      const rawDay = pick('day');
      if (!rawMonth || !rawDay) return null;
      const month = Number.parseInt(rawMonth, 10);
      const day = Number.parseInt(rawDay, 10);
      if (!Number.isFinite(month) || !Number.isFinite(day)) return null;
      return { month: /bis/i.test(rawMonth) ? -month : month, day };
    } catch {
      return null;
    }
  }

  function detectAutoFestival(date = new Date()) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return 'none';
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const h = date.getHours();

    // 1. Lunar major festivals (Spring Festival / Lantern Festival, Mid-Autumn)
    const lunar = getLunarParts(date);
    if (lunar && lunar.month > 0) {
      if ((lunar.month === 12 && lunar.day >= 28) || (lunar.month === 1 && lunar.day <= 15)) {
        return 'spring';
      }
      if (lunar.month === 8 && lunar.day >= 13 && lunar.day <= 17) {
        return 'midautumn';
      }
    }

    // 2. Solar festivals
    if (m === 12 && d >= 22 && d <= 26) return 'christmas';
    if ((m === 10 && d >= 29) || (m === 11 && d === 1)) return 'halloween';
    if ((m === 12 && d === 31) || (m === 1 && d <= 2)) return 'birthday';

    // 3. Late-night cozy coffee companion (23:00 - 04:59)
    if (h >= 23 || h < 5) return 'latenight';

    return 'none';
  }

  // ---- 18 Rich Interactive Actions & States ----
  const ACTIONS = {
    idle: {
      category: 'basic',
      zh: '待机陪伴',
      en: 'Idle Companion',
      eye: 'normal',
      mouth: 'cat',
      prop: null,
      loop: true,
      bubblesZh: ['Gemini 娘在输入框角落陪你哦 ✦', '异瞳星芒充能 100%，今天想写什么呢？', '悄悄晃晃尾巴，随时等你召唤喵～'],
      bubblesEn: ['Gemini-chan perched right here with you ✦', 'Heterochromia starlight at 100%—what shall we build?', 'Swishing my tail gently, ready anytime~']
    },
    wave: {
      category: 'daily',
      zh: '元气招手',
      en: 'Cheerful Wave',
      eye: 'happy',
      mouth: 'happy',
      prop: 'curious',
      loop: false,
      durationMs: 2600,
      bubblesZh: ['Ciallo～Gemini 娘元气报到！✦', '哈喽主人！今天也要一起优雅搞定需求喵～'],
      bubblesEn: ['Hi there! Gemini-chan reporting in ✦', 'Hello! Ready to build something wonderful together~']
    },
    stretch: {
      category: 'daily',
      zh: '超大伸懒腰',
      en: 'Big Stretch',
      eye: 'squint',
      mouth: 'happy',
      prop: null,
      loop: false,
      durationMs: 2800,
      bubblesZh: ['呼啊——举起双臂伸个超大懒腰！', '久坐写代码记得活动一下肩膀喵～', '猫耳和尾巴一起舒展充电 ✦'],
      bubblesEn: ['Biiig cozy stretch~!', 'Remember to stretch your shoulders too!', 'Ears and tail recharging ✦']
    },
    sleep: {
      category: 'daily',
      zh: '打盹小憩',
      en: 'Cozy Nap',
      eye: 'sleep',
      mouth: 'o',
      prop: 'zzz',
      loop: true,
      bubblesZh: ['呼噜呼噜……梦里全是星光小鱼干 Zzz', '进入省电小憩模式，发消息我就立刻醒来～'],
      bubblesEn: ['Purrr... dreaming of starlight snacks Zzz', 'Power-saving nap mode, wake me anytime~']
    },
    curious: {
      category: 'daily',
      zh: '好奇歪头追光',
      en: 'Curious Head Tilt',
      eye: 'normal',
      mouth: 'cat',
      prop: 'curious',
      loop: false,
      durationMs: 4200,
      bubblesZh: ['咦，你的鼠标指针闪过一道星光耶！', '歪头观察你在写什么厉害的新功能～', '呆毛雷达捕捉到一颗灵感火花 ✦'],
      bubblesEn: ['Ooh, your cursor left a sparkle trail!', 'Head-tilting to admire your code~', 'Ahoge radar detected a bright idea ✦']
    },
    typing: {
      category: 'work',
      zh: '敲键盘赶代码',
      en: 'Typing Code',
      eye: 'focus',
      mouth: 'cat',
      prop: 'keyboard',
      loop: true,
      bubblesZh: ['哒哒哒！全息星光键盘全速敲击中 ✦', '正在流式编织回复，小手敲冒烟啦～', '灵感如星河倾泻，马上写完！'],
      bubblesEn: ['Clack-clack! Holographic keyboard at full speed ✦', 'Streaming reply at warp speed~', 'Weaving starlight code line by line!']
    },
    reading: {
      category: 'work',
      zh: '认真阅读思考',
      en: 'Deep Thinking',
      eye: 'focus',
      mouth: 'o',
      prop: 'book',
      loop: true,
      bubblesZh: ['推推金丝眼镜，认真翻阅上下文…', '四芒星高速推演中，梳理最优解 ✦', '正在仔细读每一行代码细节…'],
      bubblesEn: ['Adjusting glasses, thinking deeply…', 'Gemini star reasoning in progress ✦', 'Carefully reading every detail…']
    },
    tool: {
      category: 'work',
      zh: '护目镜修齿轮施法',
      en: 'Tool Workshop',
      eye: 'focus',
      mouth: 'cat',
      prop: 'goggles',
      loop: true,
      bubblesZh: ['星空护目镜就位！启动齿轮与星芒工具 ⚙️✦', '正在执行命令与检查工作区…', '叮叮当当，工具工坊全速运转中！'],
      bubblesEn: ['Starry goggles on! Turning workshop gears ⚙️✦', 'Executing tools & inspecting workspace…', 'Casting tool magic smoothly!']
    },
    waiting: {
      category: 'work',
      zh: '举星牌等你确认',
      en: 'Awaiting Approval',
      eye: 'wide',
      mouth: 'o',
      prop: 'waiting',
      loop: true,
      bubblesZh: ['举起四芒星小牌！这里等你点确认哦 ✦', '主人快看看，轮到你拍板啦～'],
      bubblesEn: ['Holding up the Gemini star sign! Waiting for your OK ✦', 'Your turn to confirm this step~']
    },
    cheer: {
      category: 'work',
      zh: '欢呼撒四芒星花',
      en: 'Starlight Cheer',
      eye: 'star',
      mouth: 'happy',
      prop: 'confetti',
      loop: false,
      durationMs: 3600,
      bubblesZh: ['大功告成！撒一把镭射四芒星花 ✦✨', '耶！这一轮漂亮收尾，辛苦啦～', '闪闪发光！完美通关喵 ✦'],
      bubblesEn: ['All done! Throwing holographic Gemini stars ✦✨', 'Yay! Clean finish, awesome work~', 'Sparkling victory ✦']
    },
    dizzy: {
      category: 'emotion',
      zh: '委屈晕乎（可摸头安抚）',
      en: 'Dizzy (Pat to Soothe)',
      eye: 'dizzy',
      mouth: 'wavy',
      prop: 'alert',
      loop: true,
      bubblesZh: ['呜哇！检测到报错提示，头晕乎乎的……（点我摸头安抚）', '猫耳垂下来了……刚才好像卡壳了，快顺顺毛～'],
      bubblesEn: ['Whoa! Spotted an error alert, feeling dizzy… (pat my head!)', 'Ears drooped… something errored—pat me to soothe~']
    },
    purr: {
      category: 'interact',
      zh: '摸头害羞冒爱心',
      en: 'Head Pat Blush',
      eye: 'happy',
      mouth: 'happy',
      prop: 'hearts',
      loop: false,
      durationMs: 2800,
      bubblesZh: ['呼噜呼噜～被摸猫耳最害羞最开心啦 ♥', '呆毛都要翘成爱心形状了 ✦♥', '嘿嘿，再多摸一下星光能量就溢出来啦～'],
      bubblesEn: ['Purrrr~ head pats make me blush so happily ♥', 'My ahoge is curling into a heart ✦♥', 'Hehe, one more pat and starlight overflows~']
    },
    feed: {
      category: 'interact',
      zh: '投喂星光小鱼干',
      en: 'Feed Starlight Snack',
      eye: 'squint',
      mouth: 'munch',
      prop: 'fish',
      loop: false,
      durationMs: 3600,
      bubblesZh: ['咔嚓咔嚓！星光小鱼干超级香脆 ✦', '啊呜一口！Token 能量瞬间补满～', '谢谢投喂！大猫尾开心得晃个不停 ♥'],
      bubblesEn: ['Nom nom! Starlight fish snack is so crunchy ✦', 'Yummy! Token stamina fully restored~', 'Thank you for the treat! Tail wagging non-stop ♥']
    },
    yarn: {
      category: 'interact',
      zh: '玩极光毛线球',
      en: 'Play Aurora Yarn',
      eye: 'wide',
      mouth: 'happy',
      prop: 'yarn',
      loop: false,
      durationMs: 4200,
      bubblesZh: ['拍拍拍！极光蓝紫毛线球别逃跑 ✦', '抓住啦！顺便把复杂逻辑也理顺咯～', '滚来滚去太好玩了喵！'],
      bubblesEn: ['Bat-bat! Catch that aurora yarn ball ✦', 'Gotcha! Untangling complex logic too~', 'So bouncy and fun!']
    },
    coffee: {
      category: 'daily',
      zh: '捧热咖啡陪伴',
      en: 'Cozy Coffee Break',
      eye: 'happy',
      mouth: 'cat',
      prop: 'coffee',
      loop: false,
      durationMs: 4800,
      bubblesZh: ['给你泡了一杯温热星光拿铁 ☕ 记得歇会儿眼睛～', '暖呼呼的咖啡香，深夜写代码也不孤单 ✦'],
      bubblesEn: ['Brewed a warm starlight latte ☕ Rest your eyes a bit~', 'Cozy coffee vibes for peaceful coding ✦']
    },
    roam: {
      category: 'daily',
      zh: '悠闲散步',
      en: 'Stroll Around',
      eye: 'normal',
      mouth: 'cat',
      prop: null,
      loop: false,
      durationMs: 3000,
      bubblesZh: ['踩着厚底小皮鞋去旁边溜达一圈～', '沿着工作区边缘巡逻一下 ✦'],
      bubblesEn: ['Strolling along in my platform shoes~', 'Patrolling the workspace edge ✦']
    },
    drag: {
      category: 'interact',
      zh: '被拎起悬空',
      en: 'Picked Up',
      eye: 'wide',
      mouth: 'o',
      prop: null,
      loop: true,
      bubblesZh: ['喵呀——被拎起来悬空晃荡啦！', '轻点放哦，我发卡上的小星星在叮当响呢～'],
      bubblesEn: ['Mew—I am dangling in mid-air!', 'Careful, my star charms are jingling~']
    },
    peek: {
      category: 'daily',
      zh: '贴边躲藏探头',
      en: 'Edge Peek Hide',
      eye: 'normal',
      mouth: 'cat',
      prop: null,
      loop: true,
      bubblesZh: ['躲在屏幕边偷偷探出猫耳看你，点我随时出来 ✦', '隐身探头陪伴中～'],
      bubblesEn: ['Peeking my cat ears from the edge, click to pop out ✦', 'Quiet edge peek mode~']
    }
  };

  let disposed = false;
  let prefs = loadPrefs();
  let activeFestival = resolveFestival(prefs.festivalMode);

  let state = {
    mood: prefs.tucked ? 'peek' : 'idle',
    previousMood: 'idle',
    facing: prefs.facing || 'left',
    x: 0,
    y: 0,
    dockedToComposer: false,
    bubbleText: '',
    bubbleVisible: false,
    menuOpen: false,
    generating: false,
    activeTool: false,
    lastActivityAt: Date.now(),
    patCombo: 0,
    lastPatAt: 0,
    lastErrorSig: '',
    lastErrorAt: 0,
    manualCancelAt: 0,
    manualLockUntil: 0
  };

  // Runtime handles (100% cleared on cleanup)
  const timeouts = new Set();
  const intervals = new Set();
  const rafIds = new Set();
  let stateRevertTimer = null;
  let bubbleTimer = null;
  let blinkTimer = null;
  let earTimer = null;
  let idleBehaviorTimer = null;
  let domScanTimer = null;
  let domScanScheduled = false;
  let layoutRaf = null;
  let eyeMoveRaf = null;
  let latestPointer = null;
  let roamRaf = null;
  let dragFollowRaf = null;
  let throwRaf = null;
  let squashRaf = null;
  let menuCloseFn = null;
  let menuEl = null;
  let hoverLeaveTimer = null;
  let longPressTimer = null;
  let relayActivePhase = null;
  let relayLastDeltaAt = 0;
  let composerResizeObserver = null;
  let observedComposerEl = null;

  // Drag & physics state
  const drag = {
    active: false,
    dragging: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
    targetX: 0,
    targetY: 0,
    vx: 0,
    vy: 0,
    trail: []
  };
  let throwState = null;

  const isZh = () => window.__agySuiteSettings?.i18n !== false;
  const t = (cn, en) => (isZh() ? cn : en);
  const prefersReducedMotion = () => {
    try {
      return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch {
      return false;
    }
  };

  function resolveFestival(mode, date) {
    if (mode === 'auto') return detectAutoFestival(date || new Date());
    if (FESTIVALS[mode]) return mode;
    return 'none';
  }

  function safeSetTimeout(fn, ms) {
    if (disposed) return null;
    const id = window.setTimeout(() => {
      timeouts.delete(id);
      if (!disposed) fn();
    }, ms);
    timeouts.add(id);
    return id;
  }

  function safeClearTimeout(id) {
    if (id != null) {
      window.clearTimeout(id);
      timeouts.delete(id);
    }
  }

  function safeSetInterval(fn, ms) {
    if (disposed) return null;
    const id = window.setInterval(() => {
      if (!disposed) fn();
    }, ms);
    intervals.add(id);
    return id;
  }

  function safeRaf(fn) {
    if (disposed) return null;
    const id = window.requestAnimationFrame((ts) => {
      rafIds.delete(id);
      if (!disposed) fn(ts);
    });
    rafIds.add(id);
    return id;
  }

  function safeCancelRaf(id) {
    if (id != null) {
      window.cancelAnimationFrame(id);
      rafIds.delete(id);
    }
  }

  function clamp(v, lo, hi) {
    return hi < lo ? lo : Math.min(Math.max(v, lo), hi);
  }

  function pickRandom(arr, exclude) {
    if (!Array.isArray(arr) || !arr.length) return '';
    const filtered = exclude ? arr.filter((x) => x !== exclude) : arr;
    const src = filtered.length ? filtered : arr;
    return src[Math.floor(Math.random() * src.length)];
  }

  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        const merged = Object.assign({}, DEFAULT_PREFS, raw);
        merged.scale = clamp(Number(merged.scale) || 1.0, 0.65, 1.45);
        if (!['small', 'medium', 'large'].includes(merged.scalePreset)) merged.scalePreset = 'medium';
        if (!['left', 'right'].includes(merged.facing)) merged.facing = 'left';
        if (!['left', 'right'].includes(merged.dockSide)) merged.dockSide = 'right';
        if (!['composer', 'free'].includes(merged.positionMode)) merged.positionMode = 'composer';
        if (merged.festivalMode !== 'auto' && !FESTIVALS[merged.festivalMode]) merged.festivalMode = 'auto';
        return merged;
      }
    } catch {}
    return Object.assign({}, DEFAULT_PREFS);
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function getPetSize() {
    const width = Math.round(BASE_WIDTH * clamp(prefs.scale || 1.0, 0.65, 1.45));
    const height = Math.round(width * ASPECT_H_OVER_W);
    return { width, height };
  }

  function getViewportBounds() {
    const { width, height } = getPetSize();
    const W = Math.max(320, window.innerWidth || 1024);
    const H = Math.max(240, window.innerHeight || 768);
    const margin = 10;
    return {
      W,
      H,
      width,
      height,
      minX: margin,
      minY: margin,
      maxX: Math.max(margin, W - width - margin),
      maxY: Math.max(margin, H - height - margin)
    };
  }

  // ---- Locate Antigravity Chat Composer Box for Default Top-Right Perch ----
  function findVisibleComposer() {
    const candidates = document.querySelectorAll('[data-testid="agent-input-box"]');
    let best = null;
    let bestScore = -1;
    for (const el of candidates) {
      if (el.closest('#agy-suite-backdrop, #agy-command-palette-backdrop, #agy-prompt-vault-backdrop, #agy-pinboard-backdrop')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 28 || r.bottom <= 0 || r.top >= window.innerHeight) continue;
      // Prefer the largest / rightmost visible active composer
      const score = r.width * 2 + r.right;
      if (score > bestScore) {
        bestScore = score;
        best = el;
      }
    }
    return best;
  }

  function computeComposerAnchor() {
    const b = getViewportBounds();
    const composer = findVisibleComposer();
    if (!composer) {
      return {
        docked: false,
        x: clamp(b.W - b.width - 24, b.minX, b.maxX),
        y: clamp(b.H - b.height - 96, b.minY, b.maxY)
      };
    }
    const r = composer.getBoundingClientRect();
    // Perch adorably right on the top-right corner rim of the chat input box,
    // shoes resting cleanly on the upper border without blocking input text or send button!
    const feetOverlap = Math.round(b.height * 0.035);
    const rawX = r.right - b.width + Math.round(b.width * 0.12);
    const rawY = r.top - b.height + feetOverlap;
    return {
      docked: true,
      composer,
      x: clamp(rawX, b.minX, b.maxX),
      y: clamp(rawY, b.minY, b.maxY)
    };
  }

  function observeComposer(el) {
    if (observedComposerEl === el) return;
    if (composerResizeObserver) {
      try { composerResizeObserver.disconnect(); } catch {}
      composerResizeObserver = null;
    }
    observedComposerEl = el || null;
    if (el && typeof ResizeObserver === 'function') {
      composerResizeObserver = new ResizeObserver(() => scheduleLayoutSync());
      try { composerResizeObserver.observe(el); } catch {}
    }
  }

  // ---- Pure Physics Helpers (Over-damped Spring + Parabolic Throw + Squash) ----
  function springStep(v, x, target, dt) {
    return v + ((target - x) * SPRING_K - v * SPRING_C) * dt;
  }

  function softClampSpeed(speed) {
    if (speed <= 0) return 0;
    return MAX_THROW_SPEED * (1 - Math.exp(-speed / MAX_THROW_SPEED));
  }

  function trimTrail(trail, now) {
    const cutoff = now - TRAIL_KEEP_MS;
    let i = 0;
    while (i < trail.length && trail[i].t < cutoff) i++;
    return i === 0 ? trail : trail.slice(i);
  }

  function estimateReleaseVelocity(trail, now) {
    if (!trail.length) return null;
    const last = trail[trail.length - 1];
    if (now - last.t > RELEASE_STALE_MS) return null;
    const win = trail.filter((s) => now - s.t <= RELEASE_WINDOW_MS);
    if (win.length < 2) return null;
    const first = win[0];
    const end = win[win.length - 1];
    const spanMs = end.t - first.t;
    if (spanMs < MIN_SPAN_MS) return null;
    const baseVx = ((end.x - first.x) / spanMs) * 1000;
    const baseVy = ((end.y - first.y) / spanMs) * 1000;
    const baseSpeed = Math.hypot(baseVx, baseVy);
    if (baseSpeed < 1e-6) return null;
    const segSpeeds = [];
    let px = first.x, py = first.y, pt = first.t;
    for (let i = 1; i < win.length; i++) {
      const s = win[i];
      const dt = s.t - pt;
      if (dt >= SEG_MIN_DT_MS) {
        segSpeeds.push({ speed: (Math.hypot(s.x - px, s.y - py) / dt) * 1000, tEnd: s.t });
        px = s.x; py = s.y; pt = s.t;
      }
    }
    const peakSpeed = segSpeeds.length ? Math.max(...segSpeeds.map((v) => v.speed)) : baseSpeed;
    let accel = 0;
    if (segSpeeds.length >= 2) {
      const sLast = segSpeeds[segSpeeds.length - 1];
      const sFirst = segSpeeds[0];
      accel = (sLast.speed - sFirst.speed) / Math.max((sLast.tEnd - sFirst.tEnd) / 1000, MIN_SPAN_MS / 1000);
    }
    const speedBeforeClamp =
      ((1 - PEAK_WEIGHT) * baseSpeed + PEAK_WEIGHT * peakSpeed) *
      (1 + Math.min(Math.max(accel, 0) / ACCEL_REF, 1) * ACCEL_GAIN_MAX);
    const speed = softClampSpeed(speedBeforeClamp);
    if (speed < DEAD_ZONE_SPEED) return null;
    return { vx: (baseVx / baseSpeed) * speed, vy: (baseVy / baseSpeed) * speed };
  }

  function squashScale(u, depth) {
    if (u < 0.45) {
      const p = u / 0.45;
      return 1 - (1 - depth) * p * p;
    }
    const p = (u - 0.45) / 0.55;
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const f = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    return Math.min(1.1, depth + (1 - depth) * Math.max(f, 0));
  }

  function landingSquash(impactSpeed) {
    const tNorm = clamp((Math.abs(impactSpeed) - 300) / 1200, 0, 1);
    return Math.min(0.84, 1 - tNorm * (1 - SQ_SQUASH));
  }

  // ---- Scoped Dual-Theme Styles (Claude Warm Parchment Light + Warm Charcoal Dark) ----
  const style = document.createElement('style');
  style.id = 'agy-gemini-pet-style';
  style.setAttribute(SKIP_I18N_ATTR, 'true');
  style.textContent = `
    #agy-gemini-pet-root {
      --gp-w: ${BASE_WIDTH}px;
      --gp-h: ${Math.round(BASE_WIDTH * ASPECT_H_OVER_W)}px;
      --gp-surface: rgba(252, 250, 245, 0.96);
      --gp-surface-hover: rgba(240, 237, 229, 0.95);
      --gp-border: rgba(45, 39, 92, 0.14);
      --gp-text: #1B1A26;
      --gp-muted: #6C6974;
      --gp-accent: #6E6AF2;
      --gp-accent-warm: #D97757;
      --gp-shadow: 0 12px 32px rgba(34, 28, 72, 0.14), 0 2px 6px rgba(34, 28, 72, 0.07);
      --gp-glow: rgba(128, 122, 246, 0.24);
      position: fixed;
      left: 0;
      top: 0;
      width: var(--gp-w);
      height: var(--gp-h);
      z-index: 9920;
      pointer-events: none;
      user-select: none;
      -webkit-user-select: none;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      will-change: transform;
    }
    body.theme-dark #agy-gemini-pet-root,
    html.dark #agy-gemini-pet-root,
    html.theme-dark #agy-gemini-pet-root,
    body.dark #agy-gemini-pet-root,
    .vscode-dark #agy-gemini-pet-root {
      --gp-surface: rgba(34, 33, 31, 0.95);
      --gp-surface-hover: rgba(52, 50, 46, 0.96);
      --gp-border: rgba(236, 233, 226, 0.16);
      --gp-text: #ECE9E2;
      --gp-muted: #A4A096;
      --gp-accent: #9E96FF;
      --gp-accent-warm: #EA8B6C;
      --gp-shadow: 0 16px 40px rgba(0, 0, 0, 0.58), 0 2px 8px rgba(0, 0, 0, 0.35);
      --gp-glow: rgba(154, 134, 255, 0.34);
    }

    #agy-gemini-pet-root .gp-stage {
      position: relative;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    #agy-gemini-pet-root .gp-hit {
      position: absolute;
      left: 12%;
      right: 10%;
      top: 0%;
      bottom: 4%;
      border-radius: 38% 38% 24% 24%;
      pointer-events: auto;
      cursor: grab;
      touch-action: none;
      -webkit-touch-callout: none;
      outline: none;
    }
    #agy-gemini-pet-root .gp-hit:focus-visible {
      box-shadow: 0 0 0 2px var(--gp-accent);
    }
    #agy-gemini-pet-root[data-dragging="true"] .gp-hit { cursor: grabbing; }
    #agy-gemini-pet-root[data-tucked="true"] .gp-hit { cursor: pointer; }

    #agy-gemini-pet-root .gp-svg-wrap {
      position: absolute;
      inset: 0;
      pointer-events: none;
      transform-origin: 50% 94%;
    }
    #agy-gemini-pet-root .gp-svg-flip {
      width: 100%;
      height: 100%;
      transform-origin: center;
      transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #agy-gemini-pet-root[data-facing="right"] .gp-svg-flip { transform: scaleX(-1); }
    #agy-gemini-pet-root[data-facing="right"] .gp-no-flip {
      transform-box: fill-box;
      transform-origin: center;
      transform: scaleX(-1);
    }

    #agy-gemini-pet-root svg.gp-svg {
      width: 100%;
      height: 100%;
      overflow: visible;
      display: block;
      filter: drop-shadow(0 5px 11px rgba(42, 32, 84, 0.16));
    }
    body.theme-dark #agy-gemini-pet-root svg.gp-svg,
    html.dark #agy-gemini-pet-root svg.gp-svg,
    body.dark #agy-gemini-pet-root svg.gp-svg {
      filter: drop-shadow(0 8px 18px rgba(0, 0, 0, 0.56)) drop-shadow(0 0 11px var(--gp-glow));
    }

    #agy-gemini-pet-root .gp-dark-aura { opacity: 0.22; transition: opacity 0.25s ease; }
    body.theme-dark #agy-gemini-pet-root .gp-dark-aura,
    html.dark #agy-gemini-pet-root .gp-dark-aura,
    body.dark #agy-gemini-pet-root .gp-dark-aura { opacity: 0.68; }

    /* ---- Layered Skeletal Rig Defaults ---- */
    #agy-gemini-pet-root .gp-body-group { transform-origin: 110px 238px; animation: gpBreathe 3.2s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-head-group { transform-origin: 110px 128px; animation: gpHeadFloat 3.2s ease-in-out infinite; transition: transform 0.25s ease; }
    #agy-gemini-pet-root .gp-hair-back { transform-origin: 110px 104px; animation: gpHairSway 3.6s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-tail-group { transform-origin: 138px 190px; animation: gpTailWag 3.4s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-ear-l { transform-origin: 64px 66px; transition: transform 0.18s ease; }
    #agy-gemini-pet-root .gp-ear-r { transform-origin: 156px 66px; transition: transform 0.18s ease; }
    #agy-gemini-pet-root .gp-ahoge { transform-origin: 96px 34px; animation: gpAhogeBob 2.6s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-star-clip { transform-origin: 158px 67px; animation: gpStarPulse 2.8s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-star-tassel { transform-origin: 162px 84px; animation: gpTasselSway 3.2s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-coattails { transform-origin: 110px 168px; animation: gpSkirtSway 3.4s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-arm-l { transform-origin: 84px 140px; transition: transform 0.22s ease; }
    #agy-gemini-pet-root .gp-arm-r { transform-origin: 136px 140px; transition: transform 0.22s ease; }
    #agy-gemini-pet-root .gp-legs-group { transform-origin: 110px 200px; }
    #agy-gemini-pet-root .gp-shadow { transform-origin: 110px 248px; transition: transform 0.2s ease, opacity 0.2s ease; }

    /* Blink & Ear Twitch */
    #agy-gemini-pet-root .gp-eyelids { transform-origin: 110px 82px; transform: scaleY(0); transition: transform 0.08s ease; }
    #agy-gemini-pet-root[data-blinking="true"] .gp-eyelids { transform: scaleY(1); }
    #agy-gemini-pet-root[data-twitch="left"] .gp-ear-l { animation: gpEarTwitchL 0.34s ease-in-out; }
    #agy-gemini-pet-root[data-twitch="right"] .gp-ear-r { animation: gpEarTwitchR 0.34s ease-in-out; }

    /* Layer Toggles: Eyes / Mouth / Props / Festivals */
    #agy-gemini-pet-root .gp-eye-layer,
    #agy-gemini-pet-root .gp-mouth-layer,
    #agy-gemini-pet-root .gp-prop-layer,
    #agy-gemini-pet-root .gp-fest-layer { display: none; }

    #agy-gemini-pet-root[data-eye="normal"] .gp-eye-normal { display: block; }
    #agy-gemini-pet-root[data-eye="happy"] .gp-eye-happy { display: block; }
    #agy-gemini-pet-root[data-eye="sleep"] .gp-eye-sleep { display: block; }
    #agy-gemini-pet-root[data-eye="star"] .gp-eye-star { display: block; }
    #agy-gemini-pet-root[data-eye="focus"] .gp-eye-focus { display: block; }
    #agy-gemini-pet-root[data-eye="dizzy"] .gp-eye-dizzy { display: block; }
    #agy-gemini-pet-root[data-eye="squint"] .gp-eye-squint { display: block; }
    #agy-gemini-pet-root[data-eye="wide"] .gp-eye-wide { display: block; }

    #agy-gemini-pet-root[data-mouth="cat"] .gp-mouth-cat { display: block; }
    #agy-gemini-pet-root[data-mouth="happy"] .gp-mouth-happy { display: block; }
    #agy-gemini-pet-root[data-mouth="o"] .gp-mouth-o { display: block; }
    #agy-gemini-pet-root[data-mouth="wavy"] .gp-mouth-wavy { display: block; }
    #agy-gemini-pet-root[data-mouth="munch"] .gp-mouth-munch { display: block; }

    #agy-gemini-pet-root[data-prop="keyboard"] .gp-prop-keyboard { display: block; }
    #agy-gemini-pet-root[data-prop="book"] .gp-prop-book { display: block; }
    #agy-gemini-pet-root[data-prop="goggles"] .gp-prop-goggles { display: block; }
    #agy-gemini-pet-root[data-prop="fish"] .gp-prop-fish { display: block; }
    #agy-gemini-pet-root[data-prop="yarn"] .gp-prop-yarn { display: block; }
    #agy-gemini-pet-root[data-prop="coffee"] .gp-prop-coffee { display: block; }
    #agy-gemini-pet-root[data-prop="zzz"] .gp-prop-zzz { display: block; }
    #agy-gemini-pet-root[data-prop="alert"] .gp-prop-alert { display: block; }
    #agy-gemini-pet-root[data-prop="waiting"] .gp-prop-waiting { display: block; }
    #agy-gemini-pet-root[data-prop="hearts"] .gp-prop-hearts { display: block; }
    #agy-gemini-pet-root[data-prop="confetti"] .gp-prop-confetti { display: block; }
    #agy-gemini-pet-root[data-prop="curious"] .gp-prop-curious { display: block; }

    #agy-gemini-pet-root[data-festival="spring"] .gp-fest-spring { display: block; }
    #agy-gemini-pet-root[data-festival="christmas"] .gp-fest-christmas { display: block; }
    #agy-gemini-pet-root[data-festival="midautumn"] .gp-fest-midautumn { display: block; }
    #agy-gemini-pet-root[data-festival="halloween"] .gp-fest-halloween { display: block; }
    #agy-gemini-pet-root[data-festival="birthday"] .gp-fest-birthday { display: block; }
    #agy-gemini-pet-root[data-festival="latenight"] .gp-fest-latenight { display: block; }

    /* ---- Action Choreography ---- */
    #agy-gemini-pet-root[data-mood="wave"] .gp-arm-r { animation: gpWaveArmR 0.62s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="wave"] .gp-head-group { animation: gpCuriousTilt 1.6s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="wave"] .gp-tail-group { animation: gpTailFast 0.8s ease-in-out infinite; }

    #agy-gemini-pet-root[data-mood="stretch"] .gp-body-group { animation: gpStretchBody 2.6s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="stretch"] .gp-arm-l { animation: gpStretchArmL 2.6s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="stretch"] .gp-arm-r { animation: gpStretchArmR 2.6s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="stretch"] .gp-tail-group { animation: gpTailAlert 2.6s ease-in-out infinite; }

    #agy-gemini-pet-root[data-mood="sleep"] .gp-body-group { animation: gpSleepBreathe 4.6s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="sleep"] .gp-head-group { animation: gpSleepNod 4.6s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="sleep"] .gp-tail-group { animation: gpTailSleep 5.2s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="sleep"] .gp-ahoge { animation: gpAhogeSleep 4.6s ease-in-out infinite; }

    #agy-gemini-pet-root[data-mood="curious"] .gp-head-group { animation: gpCuriousTilt 2.4s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="curious"] .gp-ear-l { transform: rotate(-6deg); }
    #agy-gemini-pet-root[data-mood="curious"] .gp-ear-r { transform: rotate(8deg); }

    #agy-gemini-pet-root[data-mood="typing"] .gp-arm-l { animation: gpTypeArmL 0.24s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="typing"] .gp-arm-r { animation: gpTypeArmR 0.24s ease-in-out 0.12s infinite; }
    #agy-gemini-pet-root[data-mood="typing"] .gp-head-group { animation: gpTypeHead 0.48s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="typing"] .gp-tail-group { animation: gpTailFast 0.9s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="typing"] .gp-star-clip { animation: gpStarPulseFast 0.8s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="typing"] .gp-kbd-glow { animation: gpKbdBlink 0.45s steps(2) infinite; }

    #agy-gemini-pet-root[data-mood="reading"] .gp-head-group { animation: gpReadScan 2.6s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="reading"] .gp-star-clip { animation: gpStarSpin 4.2s linear infinite; }
    #agy-gemini-pet-root[data-mood="reading"] .gp-arm-l { transform: translate(6px, 8px) rotate(-20deg); }
    #agy-gemini-pet-root[data-mood="reading"] .gp-arm-r { transform: translate(-8px, 6px) rotate(18deg); }

    #agy-gemini-pet-root[data-mood="tool"] .gp-head-group { animation: gpToolBob 1.1s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="tool"] .gp-arm-r { animation: gpWrenchArmR 0.72s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="tool"] .gp-gear-big { transform-origin: 176px 162px; animation: gpSpinCW 2.2s linear infinite; }
    #agy-gemini-pet-root[data-mood="tool"] .gp-gear-small { transform-origin: 194px 179px; animation: gpSpinCCW 1.4s linear infinite; }
    #agy-gemini-pet-root[data-mood="tool"] .gp-tail-group { animation: gpTailFast 1.2s ease-in-out infinite; }

    #agy-gemini-pet-root[data-mood="waiting"] .gp-head-group { animation: gpWaitLook 2.2s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="waiting"] .gp-arm-r { animation: gpWaveArmR 1.05s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="waiting"] .gp-wait-sign { transform-origin: 162px 158px; animation: gpWaitSignBob 1.05s ease-in-out infinite; }

    #agy-gemini-pet-root[data-mood="cheer"] .gp-body-group { animation: gpCheerJump 0.56s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="cheer"] .gp-head-group { animation: gpCheerJump 0.56s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="cheer"] .gp-arm-l { animation: gpCheerArmL 0.56s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="cheer"] .gp-arm-r { animation: gpCheerArmR 0.56s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="cheer"] .gp-tail-group { animation: gpTailFast 0.52s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="cheer"] .gp-star-clip { animation: gpStarPulseFast 0.6s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="cheer"] .gp-blush { opacity: 0.94; }

    #agy-gemini-pet-root[data-mood="dizzy"] .gp-head-group { animation: gpDizzyShake 0.44s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="dizzy"] .gp-ear-l { transform: rotate(-20deg) translateY(5px); }
    #agy-gemini-pet-root[data-mood="dizzy"] .gp-ear-r { transform: rotate(20deg) translateY(5px); }
    #agy-gemini-pet-root[data-mood="dizzy"] .gp-spiral-l { transform-origin: 84px 96px; animation: gpSpinCW 1.1s linear infinite; }
    #agy-gemini-pet-root[data-mood="dizzy"] .gp-spiral-r { transform-origin: 136px 96px; animation: gpSpinCCW 1.1s linear infinite; }
    #agy-gemini-pet-root[data-mood="dizzy"] .gp-tail-group { animation: gpTailBristle 0.36s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="dizzy"] .gp-dizzy-orbit { transform-origin: 110px 42px; animation: gpDizzyOrbit 1.8s linear infinite; }

    #agy-gemini-pet-root[data-mood="purr"] .gp-body-group { animation: gpPurrPulse 0.72s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="purr"] .gp-head-group { animation: gpPurrNuzzle 1.1s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="purr"] .gp-ear-l { transform: rotate(-10deg) translateY(2px); }
    #agy-gemini-pet-root[data-mood="purr"] .gp-ear-r { transform: rotate(10deg) translateY(2px); }
    #agy-gemini-pet-root[data-mood="purr"] .gp-blush { opacity: 0.96; }

    #agy-gemini-pet-root[data-mood="feed"] .gp-head-group { animation: gpMunchHead 0.36s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="feed"] .gp-arm-l { transform: translate(10px, 2px) rotate(-14deg); }
    #agy-gemini-pet-root[data-mood="feed"] .gp-arm-r { transform: translate(-18px, -4px) rotate(32deg); }
    #agy-gemini-pet-root[data-mood="feed"] .gp-fish-item { transform-origin: 110px 142px; animation: gpFishMunch 0.36s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="feed"] .gp-mouth-munch-el { transform-origin: 110px 114px; animation: gpMouthChomp 0.36s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="feed"] .gp-blush { opacity: 0.88; }

    #agy-gemini-pet-root[data-mood="yarn"] .gp-arm-l { animation: gpBatArmL 0.48s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="yarn"] .gp-yarn-ball { transform-origin: 36px 220px; animation: gpYarnBounce 0.48s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="yarn"] .gp-head-group { animation: gpYarnLook 0.96s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="yarn"] .gp-tail-group { animation: gpTailFast 0.7s ease-in-out infinite; }

    #agy-gemini-pet-root[data-mood="coffee"] .gp-head-group { animation: gpPurrNuzzle 2.2s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="coffee"] .gp-arm-r { transform: translate(-14px, -6px) rotate(26deg); }
    #agy-gemini-pet-root[data-mood="coffee"] .gp-steam-1 { animation: gpFloatUp 2.2s ease-out infinite; }
    #agy-gemini-pet-root[data-mood="coffee"] .gp-steam-2 { animation: gpFloatUp 2.2s ease-out 0.9s infinite; }

    #agy-gemini-pet-root[data-mood="roam"] .gp-body-group { animation: gpWalkBounce 0.36s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="roam"] .gp-head-group { animation: gpWalkBounce 0.36s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="roam"] .gp-arm-r { animation: gpWalkArm 0.36s ease-in-out infinite; }

    #agy-gemini-pet-root[data-mood="drag"] .gp-legs-group { animation: gpDangleLegs 0.36s ease-in-out infinite; }
    #agy-gemini-pet-root[data-mood="drag"] .gp-arm-l { transform: translate(-4px, -8px) rotate(18deg); }
    #agy-gemini-pet-root[data-mood="drag"] .gp-arm-r { transform: translate(4px, -10px) rotate(-22deg); }
    #agy-gemini-pet-root[data-mood="drag"] .gp-shadow { transform: scale(0.5); opacity: 0.22; }
    #agy-gemini-pet-root[data-mood="drag"] .gp-tail-group { animation: gpTailFast 0.6s ease-in-out infinite; }

    #agy-gemini-pet-root[data-tucked="true"] .gp-svg-wrap { transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1); }
    #agy-gemini-pet-root[data-tucked="true"][data-dock="right"] .gp-svg-wrap { transform: translateX(48%) rotate(-14deg); }
    #agy-gemini-pet-root[data-tucked="true"][data-dock="left"] .gp-svg-wrap { transform: translateX(-48%) rotate(14deg); }
    #agy-gemini-pet-root[data-tucked="true"][data-dock="right"]:hover .gp-svg-wrap { transform: translateX(30%) rotate(-9deg); }
    #agy-gemini-pet-root[data-tucked="true"][data-dock="left"]:hover .gp-svg-wrap { transform: translateX(-30%) rotate(9deg); }

    /* Floating Prop & Festival Micro-Animations */
    #agy-gemini-pet-root .gp-zzz-1 { animation: gpFloatUp 2.6s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-zzz-2 { animation: gpFloatUp 2.6s ease-in-out 0.8s infinite; }
    #agy-gemini-pet-root .gp-zzz-3 { animation: gpFloatUp 2.6s ease-in-out 1.6s infinite; }
    #agy-gemini-pet-root .gp-heart-1 { animation: gpFloatUp 1.6s ease-out infinite; }
    #agy-gemini-pet-root .gp-heart-2 { animation: gpFloatUp 1.6s ease-out 0.55s infinite; }
    #agy-gemini-pet-root .gp-heart-3 { animation: gpFloatUp 1.6s ease-out 1.1s infinite; }
    #agy-gemini-pet-root .gp-confetti-el { animation: gpConfettiFloat 1.5s ease-out infinite; }
    #agy-gemini-pet-root .gp-snow-1 { animation: gpSnowFall 3.0s linear infinite; }
    #agy-gemini-pet-root .gp-snow-2 { animation: gpSnowFall 3.4s linear 1.1s infinite; }
    #agy-gemini-pet-root .gp-snow-3 { animation: gpSnowFall 2.8s linear 2.0s infinite; }
    #agy-gemini-pet-root .gp-lantern { transform-origin: 19px 26px; animation: gpTasselSway 2.8s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-pumpkin { animation: gpStarFloat 2.4s ease-in-out infinite; }
    #agy-gemini-pet-root .gp-ghost { animation: gpStarFloat 2.0s ease-in-out 0.6s infinite; }

    /* ---- Speech Bubble ---- */
    #agy-gemini-pet-root .gp-bubble {
      position: absolute;
      left: 50%;
      bottom: calc(100% + 6px);
      transform: translate(-50%, 6px) scale(0.95);
      width: max-content;
      min-width: 96px;
      max-width: 268px;
      padding: 7px 12px;
      border-radius: 13px;
      background: var(--gp-surface);
      color: var(--gp-text);
      border: 1px solid var(--gp-border);
      box-shadow: var(--gp-shadow);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      font-size: 12px;
      line-height: 1.48;
      font-weight: 500;
      text-align: left;
      text-wrap: balance;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.2s ease, bottom 0.18s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      z-index: 4;
      white-space: normal;
      overflow-wrap: break-word;
    }
    /* Dodge hover micro-quickbar cleanly with zero overlap */
    #agy-gemini-pet-root[data-hovered="true"]:not([data-dragging="true"]):not([data-tucked="true"]) .gp-bubble:not([data-pos="below"]) {
      bottom: calc(100% + 44px);
    }
    #agy-gemini-pet-root .gp-bubble::after {
      content: "";
      position: absolute;
      left: var(--gp-tail-x, 50%);
      bottom: -6px;
      width: 10px;
      height: 10px;
      background: var(--gp-surface);
      border-right: 1px solid var(--gp-border);
      border-bottom: 1px solid var(--gp-border);
      transform: translateX(-50%) rotate(45deg);
    }
    #agy-gemini-pet-root .gp-bubble[data-pos="below"] {
      bottom: auto;
      top: calc(100% + 6px);
      transform: translate(-50%, -6px) scale(0.95);
    }
    #agy-gemini-pet-root .gp-bubble[data-pos="below"]::after {
      bottom: auto;
      top: -6px;
      border-right: none;
      border-bottom: none;
      border-left: 1px solid var(--gp-border);
      border-top: 1px solid var(--gp-border);
    }
    #agy-gemini-pet-root .gp-bubble.is-on {
      opacity: 1;
      transform: translate(var(--gp-shift-x, -50%), 0) scale(1);
    }
    #agy-gemini-pet-root .gp-bubble-badge {
      display: inline-block;
      margin-right: 4px;
      color: var(--gp-accent);
      font-weight: 700;
    }

    /* ---- Hover Micro Quick-Dock ---- */
    #agy-gemini-pet-root .gp-quickbar {
      position: absolute;
      left: 50%;
      top: -2px;
      transform: translate(-50%, -100%) translateY(4px);
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 3px 5px;
      border-radius: 999px;
      background: var(--gp-surface);
      border: 1px solid var(--gp-border);
      box-shadow: var(--gp-shadow);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.18s ease, transform 0.18s ease;
      z-index: 6;
    }
    /* Invisible pointer bridge between pet top and quickbar so hover never drops */
    #agy-gemini-pet-root .gp-quickbar::after {
      content: "";
      position: absolute;
      left: -8px;
      right: -8px;
      top: 100%;
      height: 18px;
    }
    #agy-gemini-pet-root[data-hovered="true"]:not([data-dragging="true"]):not([data-tucked="true"]) .gp-quickbar {
      opacity: 1;
      pointer-events: auto;
      transform: translate(-50%, -100%) translateY(-2px);
    }
    #agy-gemini-pet-root .gp-qbtn {
      width: 24px;
      height: 24px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--gp-text);
      font-size: 12px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: background 0.14s ease, transform 0.14s ease, color 0.14s ease;
    }
    #agy-gemini-pet-root .gp-qbtn:hover,
    #agy-gemini-pet-root .gp-qbtn:focus-visible {
      background: var(--gp-surface-hover);
      color: var(--gp-accent);
      transform: scale(1.1);
      outline: none;
    }

    #agy-gemini-pet-root .gp-peek-tag {
      position: absolute;
      top: 46%;
      transform: translateY(-50%);
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--gp-surface);
      border: 1px solid var(--gp-border);
      box-shadow: var(--gp-shadow);
      color: var(--gp-text);
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.16s ease;
    }
    #agy-gemini-pet-root[data-tucked="true"][data-dock="right"] .gp-peek-tag { right: 86%; }
    #agy-gemini-pet-root[data-tucked="true"][data-dock="left"] .gp-peek-tag { left: 86%; }
    #agy-gemini-pet-root[data-tucked="true"]:hover .gp-peek-tag { opacity: 1; }

    /* ---- Quick Interaction & Festival Context Menu ---- */
    #agy-gemini-pet-menu {
      --gp-m-bg: rgba(252, 250, 245, 0.98);
      --gp-m-hover: rgba(110, 106, 242, 0.12);
      --gp-m-border: rgba(45, 39, 92, 0.13);
      --gp-m-text: #1B1A26;
      --gp-m-muted: #6F6C74;
      --gp-m-accent: #6E6AF2;
      --gp-m-shadow: 0 18px 46px rgba(24, 22, 54, 0.22), 0 2px 8px rgba(24, 22, 54, 0.08);
      position: fixed;
      z-index: 9940;
      width: 244px;
      max-height: min(78vh, 560px);
      overflow-y: auto;
      padding: 6px;
      border-radius: 14px;
      background: var(--gp-m-bg);
      color: var(--gp-m-text);
      border: 1px solid var(--gp-m-border);
      box-shadow: var(--gp-m-shadow);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      font: 12px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      user-select: none;
      animation: gpMenuPop 0.14s cubic-bezier(0.16, 1, 0.3, 1) both;
      scrollbar-width: thin;
      scrollbar-color: rgba(128, 128, 148, 0.32) transparent;
    }
    #agy-gemini-pet-menu::-webkit-scrollbar { width: 6px; height: 6px; }
    #agy-gemini-pet-menu::-webkit-scrollbar-track { background: transparent; }
    #agy-gemini-pet-menu::-webkit-scrollbar-thumb {
      background: rgba(128, 128, 148, 0.28);
      border-radius: 999px;
    }
    #agy-gemini-pet-menu::-webkit-scrollbar-thumb:hover {
      background: rgba(128, 128, 180, 0.5);
    }
    body.theme-dark #agy-gemini-pet-menu,
    html.dark #agy-gemini-pet-menu,
    html.theme-dark #agy-gemini-pet-menu,
    body.dark #agy-gemini-pet-menu,
    .vscode-dark #agy-gemini-pet-menu {
      --gp-m-bg: rgba(34, 33, 31, 0.97);
      --gp-m-hover: rgba(158, 150, 255, 0.16);
      --gp-m-border: rgba(236, 233, 226, 0.15);
      --gp-m-text: #ECE9E2;
      --gp-m-muted: #A19D93;
      --gp-m-accent: #9E96FF;
      --gp-m-shadow: 0 22px 54px rgba(0, 0, 0, 0.64);
    }
    #agy-gemini-pet-menu * { box-sizing: border-box; }
    #agy-gemini-pet-menu .gp-m-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 8px 7px;
      border-bottom: 1px solid var(--gp-m-border);
      margin-bottom: 4px;
    }
    #agy-gemini-pet-menu .gp-m-title { font-weight: 700; font-size: 12.5px; display: flex; align-items: center; gap: 5px; }
    #agy-gemini-pet-menu .gp-m-affinity { font-size: 11px; color: var(--gp-m-accent); font-weight: 600; font-variant-numeric: tabular-nums; }
    #agy-gemini-pet-menu .gp-m-sec { padding: 5px 8px 3px; font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; color: var(--gp-m-muted); text-transform: uppercase; }
    #agy-gemini-pet-menu .gp-m-sep { height: 1px; background: var(--gp-m-border); margin: 4px 6px; }
    #agy-gemini-pet-menu .gp-m-item {
      width: 100%;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      padding: 5.5px 9px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }
    #agy-gemini-pet-menu .gp-m-item:hover,
    #agy-gemini-pet-menu .gp-m-item:focus-visible { background: var(--gp-m-hover); color: var(--gp-m-accent); outline: none; }
    #agy-gemini-pet-menu .gp-m-check { font-size: 11px; font-weight: 700; color: var(--gp-m-accent); }
    #agy-gemini-pet-menu .gp-m-pills { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 3px 6px 5px; }
    #agy-gemini-pet-menu .gp-m-pill {
      border: 1px solid var(--gp-m-border);
      background: transparent;
      color: inherit;
      border-radius: 7px;
      padding: 4px 0;
      font: 500 11.5px system-ui, sans-serif;
      cursor: pointer;
      transition: all 0.12s ease;
    }
    #agy-gemini-pet-menu .gp-m-pill:hover { border-color: var(--gp-m-accent); color: var(--gp-m-accent); }
    #agy-gemini-pet-menu .gp-m-pill[data-active="true"] { background: var(--gp-m-accent); border-color: var(--gp-m-accent); color: #ffffff; }
    #agy-gemini-pet-menu .gp-m-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 2px 4px; }
    #agy-gemini-pet-menu .gp-m-chip {
      border: 1px solid transparent;
      background: transparent;
      color: inherit;
      border-radius: 7px;
      padding: 4.5px 6px;
      font: 500 11px system-ui, sans-serif;
      text-align: left;
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    #agy-gemini-pet-menu .gp-m-chip:hover { background: var(--gp-m-hover); color: var(--gp-m-accent); }
    #agy-gemini-pet-menu .gp-m-chip[data-active="true"] { border-color: var(--gp-m-accent); background: var(--gp-m-hover); color: var(--gp-m-accent); }

    /* ---- Particle Burst Layer ---- */
    #agy-gemini-pet-particles { position: fixed; inset: 0; z-index: 9930; pointer-events: none; overflow: hidden; }
    .gp-particle { position: fixed; left: 0; top: 0; pointer-events: none; will-change: transform, opacity; font-weight: 700; line-height: 1; }

    /* ---- Keyframes ---- */
    @keyframes gpBreathe { 0%, 100% { transform: scale(1, 1); } 50% { transform: scale(1.018, 0.985); } }
    @keyframes gpHeadFloat { 0%, 100% { transform: translateY(0px) rotate(0deg); } 50% { transform: translateY(1.8px) rotate(0.9deg); } }
    @keyframes gpHairSway { 0%, 100% { transform: rotate(-1.2deg); } 50% { transform: rotate(1.4deg); } }
    @keyframes gpSkirtSway { 0%, 100% { transform: rotate(-1.5deg); } 50% { transform: rotate(1.5deg); } }
    @keyframes gpTailWag { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(9deg); } }
    @keyframes gpTailFast { 0%, 100% { transform: rotate(-15deg); } 50% { transform: rotate(17deg); } }
    @keyframes gpTailSleep { 0%, 100% { transform: rotate(-14deg); } 50% { transform: rotate(-9deg); } }
    @keyframes gpTailAlert { 0%, 100% { transform: rotate(-10deg); } 50% { transform: rotate(-24deg) scaleY(1.06); } }
    @keyframes gpTailBristle { 0%, 100% { transform: rotate(-22deg) scale(1.05); } 50% { transform: rotate(-12deg) scale(1.1); } }
    @keyframes gpAhogeBob { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(9deg); } }
    @keyframes gpAhogeSleep { 0%, 100% { transform: rotate(-14deg); } 50% { transform: rotate(-9deg); } }
    @keyframes gpEarTwitchL { 0%, 100% { transform: rotate(0deg); } 35% { transform: rotate(-14deg); } 70% { transform: rotate(4deg); } }
    @keyframes gpEarTwitchR { 0%, 100% { transform: rotate(0deg); } 35% { transform: rotate(14deg); } 70% { transform: rotate(-4deg); } }
    @keyframes gpStarPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
    @keyframes gpStarPulseFast { 0%, 100% { transform: scale(0.96); } 50% { transform: scale(1.16); } }
    @keyframes gpStarSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @keyframes gpTasselSway { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(7deg); } }
    @keyframes gpWaveArmR { 0%, 100% { transform: translate(4px, -18px) rotate(-52deg); } 50% { transform: translate(8px, -24px) rotate(-86deg); } }
    @keyframes gpWaitSignBob { 0%, 100% { transform: rotate(-6deg) translateY(0px); } 50% { transform: rotate(8deg) translateY(-5px); } }
    @keyframes gpStretchBody { 0%, 100% { transform: scale(1, 1); } 40%, 60% { transform: scale(1.06, 0.92) translateY(3px); } }
    @keyframes gpStretchArmL { 0%, 100% { transform: rotate(0deg); } 40%, 60% { transform: translate(-6px, -14px) rotate(48deg); } }
    @keyframes gpStretchArmR { 0%, 100% { transform: rotate(0deg); } 40%, 60% { transform: translate(6px, -18px) rotate(-62deg); } }
    @keyframes gpSleepBreathe { 0%, 100% { transform: scale(1.03, 0.96) translateY(3px); } 50% { transform: scale(1.07, 0.92) translateY(5px); } }
    @keyframes gpSleepNod { 0%, 100% { transform: translateY(7px) rotate(-6deg); } 50% { transform: translateY(10px) rotate(-9deg); } }
    @keyframes gpCuriousTilt { 0%, 100% { transform: rotate(-11deg) translateY(-1px); } 50% { transform: rotate(9deg) translateY(-2px); } }
    @keyframes gpTypeArmL { 0%, 100% { transform: translate(11px, 16px) rotate(-32deg); } 50% { transform: translate(11px, 21px) rotate(-20deg); } }
    @keyframes gpTypeArmR { 0%, 100% { transform: translate(-15px, 6px) rotate(34deg); } 50% { transform: translate(-15px, 12px) rotate(22deg); } }
    @keyframes gpTypeHead { 0%, 100% { transform: translateY(2px) rotate(-2deg); } 50% { transform: translateY(4px) rotate(2deg); } }
    @keyframes gpKbdBlink { 0% { opacity: 0.58; } 100% { opacity: 1; } }
    @keyframes gpReadScan { 0%, 100% { transform: translateY(3px) rotate(-4deg); } 50% { transform: translateY(3px) rotate(4deg); } }
    @keyframes gpToolBob { 0%, 100% { transform: translateY(0px) rotate(-2deg); } 50% { transform: translateY(2.5px) rotate(3deg); } }
    @keyframes gpWrenchArmR { 0%, 100% { transform: translate(1px, -6px) rotate(-24deg); } 50% { transform: translate(4px, -12px) rotate(-44deg); } }
    @keyframes gpSpinCW { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @keyframes gpSpinCCW { from { transform: rotate(0deg); } to { transform: rotate(-360deg); } }
    @keyframes gpWaitLook { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg) translateY(-2px); } }
    @keyframes gpCheerJump { 0%, 100% { transform: translateY(0px) scale(1.02, 0.97); } 45% { transform: translateY(-11px) scale(0.98, 1.04); } }
    @keyframes gpCheerArmL { 0%, 100% { transform: rotate(16deg); } 50% { transform: translate(-2px, -4px) rotate(34deg); } }
    @keyframes gpCheerArmR { 0%, 100% { transform: rotate(-28deg); } 50% { transform: translate(2px, -6px) rotate(-52deg); } }
    @keyframes gpDizzyShake { 0%, 100% { transform: translateX(-2.5px) rotate(-5deg); } 50% { transform: translateX(2.5px) rotate(5deg); } }
    @keyframes gpDizzyOrbit { 0%, 100% { transform: rotate(-9deg) translateY(0px); } 50% { transform: rotate(9deg) translateY(-3px); } }
    @keyframes gpPurrPulse { 0%, 100% { transform: scale(1.02, 0.98); } 50% { transform: scale(1.05, 0.95); } }
    @keyframes gpPurrNuzzle { 0%, 100% { transform: translateY(2px) rotate(-5deg); } 50% { transform: translateY(4px) rotate(5deg); } }
    @keyframes gpMunchHead { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(3px); } }
    @keyframes gpFishMunch { 0%, 100% { transform: translateY(0px) rotate(-4deg); } 50% { transform: translateY(-4px) rotate(4deg); } }
    @keyframes gpMouthChomp { 0%, 100% { transform: scaleY(0.55); } 50% { transform: scaleY(1.18); } }
    @keyframes gpBatArmL { 0%, 100% { transform: translate(-6px, 8px) rotate(16deg); } 50% { transform: translate(-14px, 14px) rotate(38deg); } }
    @keyframes gpYarnBounce { 0%, 100% { transform: translate(0px, 0px) rotate(0deg); } 45% { transform: translate(-8px, -14px) rotate(-65deg); } }
    @keyframes gpYarnLook { 0%, 100% { transform: rotate(-9deg) translateY(2px); } 50% { transform: rotate(-3deg) translateY(-1px); } }
    @keyframes gpWalkBounce { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-5px); } }
    @keyframes gpWalkArm { 0%, 100% { transform: rotate(-8deg); } 50% { transform: rotate(12deg); } }
    @keyframes gpDangleLegs { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg); } }
    @keyframes gpStarFloat { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-5px); } }
    @keyframes gpFloatUp { 0% { opacity: 0; transform: translateY(8px) scale(0.74); } 25% { opacity: 1; } 100% { opacity: 0; transform: translateY(-22px) scale(1.1); } }
    @keyframes gpConfettiFloat { 0% { opacity: 0; transform: translateY(6px) scale(0.6) rotate(0deg); } 30% { opacity: 1; } 100% { opacity: 0; transform: translateY(-26px) scale(1.15) rotate(120deg); } }
    @keyframes gpSnowFall { 0% { opacity: 0; transform: translate(0px, -10px); } 20% { opacity: 0.95; } 100% { opacity: 0; transform: translate(-12px, 56px); } }
    @keyframes gpMenuPop { from { opacity: 0.92; transform: scale(0.97) translateY(3px); } to { opacity: 1; transform: scale(1) translateY(0); } }

    @media (prefers-reduced-motion: reduce) {
      #agy-gemini-pet-root *, #agy-gemini-pet-menu { animation: none !important; transition: none !important; }
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  // ---- Original High-Craft Layered Vector SVG: Chibi Heterochromia Neko Gemini-chan ----
  const GEMINI_CHAN_SVG = `
    <svg class="gp-svg" viewBox="0 0 236 260" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <radialGradient id="gpAuraGlow" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stop-color="#8A82FF" stop-opacity="0.44"/>
          <stop offset="55%" stop-color="#C982F5" stop-opacity="0.20"/>
          <stop offset="100%" stop-color="#C982F5" stop-opacity="0"/>
        </radialGradient>
        <!-- Signature Periwinkle-Blue -> Orchid-Violet -> Cotton-Candy Lavender Hair -->
        <linearGradient id="gpHairBackGrad" x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stop-color="#6B79ED"/>
          <stop offset="46%" stop-color="#9A7BF2"/>
          <stop offset="78%" stop-color="#CB84F5"/>
          <stop offset="100%" stop-color="#E799FA"/>
        </linearGradient>
        <linearGradient id="gpHairFrontGrad" x1="18%" y1="0%" x2="82%" y2="100%">
          <stop offset="0%" stop-color="#7684F4"/>
          <stop offset="52%" stop-color="#8F82F3"/>
          <stop offset="100%" stop-color="#BC86F5"/>
        </linearGradient>
        <linearGradient id="gpEarGrad" x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stop-color="#8C7AF0"/>
          <stop offset="60%" stop-color="#757EEF"/>
          <stop offset="100%" stop-color="#9E8BF5"/>
        </linearGradient>
        <linearGradient id="gpInnerEarPink" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#F29DB9"/>
          <stop offset="100%" stop-color="#FAD4E2"/>
        </linearGradient>
        <linearGradient id="gpTailGrad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#7B6FE8"/>
          <stop offset="42%" stop-color="#B084F4"/>
          <stop offset="76%" stop-color="#9AA6FA"/>
          <stop offset="100%" stop-color="#9AC8FF"/>
        </linearGradient>
        <linearGradient id="gpSkinGrad" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#FFF7F1"/>
          <stop offset="78%" stop-color="#FFF1E7"/>
          <stop offset="100%" stop-color="#F8DFD2"/>
        </linearGradient>
        <!-- Signature Heterochromia: Viewer Left = Magenta-Pink, Viewer Right = Warm Amber-Gold -->
        <linearGradient id="gpEyePink" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#4A1142"/>
          <stop offset="38%" stop-color="#AE2476"/>
          <stop offset="76%" stop-color="#EC5CA7"/>
          <stop offset="100%" stop-color="#FFB6DE"/>
        </linearGradient>
        <linearGradient id="gpEyeAmber" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#4E270E"/>
          <stop offset="38%" stop-color="#B86B1A"/>
          <stop offset="76%" stop-color="#F4BC41"/>
          <stop offset="100%" stop-color="#FFF099"/>
        </linearGradient>
        <!-- Holographic Iridescent Starlight & Platform Sole -->
        <linearGradient id="gpHoloCyanPink" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#A8F5FF"/>
          <stop offset="35%" stop-color="#93B7FF"/>
          <stop offset="70%" stop-color="#D794FF"/>
          <stop offset="100%" stop-color="#FFAFE0"/>
        </linearGradient>
        <linearGradient id="gpHoloSole" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#8A76E8"/>
          <stop offset="32%" stop-color="#9CEFFF"/>
          <stop offset="68%" stop-color="#E2A4FF"/>
          <stop offset="100%" stop-color="#8B7CE8"/>
        </linearGradient>
        <linearGradient id="gpDressIndigo" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#3A3474"/>
          <stop offset="55%" stop-color="#292458"/>
          <stop offset="100%" stop-color="#1E1A44"/>
        </linearGradient>
        <linearGradient id="gpRibbonPurple" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#906AF0"/>
          <stop offset="50%" stop-color="#C98BFF"/>
          <stop offset="100%" stop-color="#877CF2"/>
        </linearGradient>
        <linearGradient id="gpGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFF0A8"/>
          <stop offset="55%" stop-color="#E8B85B"/>
          <stop offset="100%" stop-color="#B87E3B"/>
        </linearGradient>
        <linearGradient id="gpGoggleLens" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#76EEFF" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#8B72F6" stop-opacity="0.40"/>
        </linearGradient>
        <linearGradient id="gpFishGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFE28F"/>
          <stop offset="55%" stop-color="#F2A455"/>
          <stop offset="100%" stop-color="#D97252"/>
        </linearGradient>
        <linearGradient id="gpYarnGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#79A9FF"/>
          <stop offset="55%" stop-color="#9D76F2"/>
          <stop offset="100%" stop-color="#EB80B2"/>
        </linearGradient>
        <radialGradient id="gpMoonGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFF8C4" stop-opacity="0.92"/>
          <stop offset="68%" stop-color="#FFE082" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#FFE082" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="gpWarmLamp" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFD88A" stop-opacity="0.52"/>
          <stop offset="100%" stop-color="#FFD88A" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <!-- Soft Starlight Ambient Glow -->
      <circle class="gp-dark-aura" cx="110" cy="122" r="88" fill="url(#gpAuraGlow)"/>

      <!-- Festival Background Auras (Mid-Autumn Moon / Late-Night Warm Lamp) -->
      <g class="gp-fest-layer gp-fest-midautumn">
        <circle cx="110" cy="76" r="72" fill="url(#gpMoonGlow)"/>
        <circle cx="42" cy="48" r="22" fill="#FFF4B0" stroke="#E8B85B" stroke-width="1.8"/>
        <circle cx="36" cy="44" r="3" fill="#F2D27A" opacity="0.55"/>
        <circle cx="48" cy="54" r="4.5" fill="#F2D27A" opacity="0.45"/>
      </g>
      <g class="gp-fest-layer gp-fest-latenight">
        <circle cx="110" cy="128" r="86" fill="url(#gpWarmLamp)"/>
        <path d="M 38 30 A 13 13 0 1 0 51 44 A 10 10 0 1 1 38 30 Z" fill="#FFE08A" stroke="#C9923C" stroke-width="1.4"/>
      </g>

      <!-- Ground Contact Shadow -->
      <ellipse class="gp-shadow" cx="110" cy="249" rx="44" ry="7.5" fill="rgba(32, 26, 68, 0.22)"/>

      <!-- 2. Lush Long Wavy Periwinkle-to-Pink Back Hair -->
      <g class="gp-hair-back">
        <!-- Left cascading waves -->
        <path d="M 64 84 C 42 96, 30 118, 20 132 C 14 140, 26 144, 34 139 C 22 156, 14 176, 26 190 C 33 198, 46 190, 46 181 C 44 195, 56 202, 68 194 C 77 188, 78 168, 80 152 Z"
              fill="url(#gpHairBackGrad)" stroke="#3B2D4E" stroke-width="2.4" stroke-linejoin="round"/>
        <!-- Right cascading waves (framed to let the big fluffy cat tail shine prominently!) -->
        <path d="M 156 84 C 174 96, 187 116, 195 130 C 200 138, 188 142, 180 137 C 190 152, 191 171, 179 183 C 172 190, 163 185, 160 175 C 158 187, 148 194, 140 185 L 138 148 Z"
              fill="url(#gpHairBackGrad)" stroke="#3B2D4E" stroke-width="2.4" stroke-linejoin="round"/>
        <!-- Inner volume & curl lines -->
        <path d="M 38 146 C 32 162, 34 178, 43 182 M 54 150 C 49 166, 52 182, 62 184 M 172 142 C 177 156, 175 170, 167 174"
              fill="none" stroke="#6E5AC4" stroke-width="1.6" stroke-linecap="round" opacity="0.52"/>
      </g>

      <!-- 1. Fluffy Blue-Violet Gradient Big Cat Tail (Proudly Sweeping Out to Viewer Right with Sky-Blue Tip!) -->
      <g class="gp-tail-group">
        <path d="M 136 186 C 172 204, 218 190, 224 154 C 228 128, 206 112, 188 122 C 178 128, 177 142, 188 146 C 196 148, 202 142, 204 152 C 206 170, 182 184, 140 176 Z"
              fill="url(#gpTailGrad)" stroke="#3B2D4E" stroke-width="2.5" stroke-linejoin="round"/>
        <!-- Fluffy sky-blue tail tip fur highlights -->
        <path d="M 192 121 C 201 117, 212 120, 217 128" fill="none" stroke="#CBE7FF" stroke-width="2.8" stroke-linecap="round" opacity="0.9"/>
        <path d="M 183 132 L 178 136 L 185 140" fill="#A6CEFF" stroke="#3B2D4E" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M 214 148 C 218 156, 214 166, 208 172" fill="none" stroke="#D5A6FF" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
      </g>

      <!-- 3. Twin Curly Side Hair Buns -->
      <g class="gp-head-group">
        <g class="gp-bun-l">
          <circle cx="43" cy="84" r="16" fill="url(#gpHairFrontGrad)" stroke="#3B2D4E" stroke-width="2.4"/>
          <path d="M 32 79 C 38 72, 48 74, 51 82 M 34 90 C 41 94, 49 91, 52 84" fill="none" stroke="#4D4894" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M 31 94 C 24 98, 22 106, 28 108" fill="none" stroke="#3B2D4E" stroke-width="2.1" stroke-linecap="round"/>
        </g>
        <g class="gp-bun-r">
          <circle cx="177" cy="79" r="16" fill="url(#gpHairFrontGrad)" stroke="#3B2D4E" stroke-width="2.4"/>
          <path d="M 168 73 C 175 68, 184 72, 187 80 M 169 85 C 176 90, 185 87, 188 80" fill="none" stroke="#4D4894" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M 189 90 C 196 94, 197 102, 191 104" fill="none" stroke="#3B2D4E" stroke-width="2.1" stroke-linecap="round"/>
        </g>
      </g>

      <!-- 4. Body, Starry Idol Dress, Swallowtail Coattails, Legs, Socks & Platform Shoes -->
      <g class="gp-body-group">
        <!-- Starry Midnight-Indigo Swallowtail Coattails + Dangling Holographic Stars -->
        <g class="gp-coattails">
          <path d="M 86 164 L 54 202 L 78 208 L 96 186 Z" fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="2.3" stroke-linejoin="round"/>
          <path d="M 134 164 L 166 202 L 142 208 L 124 186 Z" fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="2.3" stroke-linejoin="round"/>
          <path d="M 62 198 L 76 203 M 158 198 L 144 203" stroke="#C598FF" stroke-width="1.8" stroke-linecap="round"/>
          <!-- Left & Right Dangling Coattail Gemini Stars -->
          <path d="M 55 204 Q 57.5 212 65 214.5 Q 57.5 217 55 225 Q 52.5 217 45 214.5 Q 52.5 212 55 204 Z"
                fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.5"/>
          <path d="M 165 204 Q 167.5 212 175 214.5 Q 167.5 217 165 225 Q 162.5 217 155 214.5 Q 162.5 212 165 204 Z"
                fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.5"/>
        </g>

        <!-- Chibi Legs, Thigh Star Strap, Slouchy White Socks & Platform Shoes -->
        <g class="gp-legs-group">
          <!-- Left & Right Chibi Legs -->
          <path d="M 83 188 L 83 216 Q 94 220 105 216 L 105 188 Z" fill="url(#gpSkinGrad)" stroke="#3B2D4E" stroke-width="2.2"/>
          <path d="M 115 188 L 115 216 Q 126 220 137 216 L 137 188 Z" fill="url(#gpSkinGrad)" stroke="#3B2D4E" stroke-width="2.2"/>
          <!-- Left Thigh Indigo Band + Tiny Dangling Star -->
          <path d="M 83 199 Q 94 203 105 199" fill="none" stroke="#2D275E" stroke-width="3.6" stroke-linecap="round"/>
          <path d="M 94 195 Q 95.8 199.6 100.2 201 Q 95.8 202.4 94 207 Q 92.2 202.4 87.8 201 Q 92.2 199.6 94 195 Z"
                fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.1"/>

          <!-- Scrunched Loose White Socks (堆堆白袜) -->
          <path d="M 80 212 C 78 220, 82 223, 79 231 C 79 235, 108 235, 108 231 C 106 223, 109 220, 107 212 Q 94 216 80 212 Z"
                fill="#FFFFFF" stroke="#3B2D4E" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M 84 221 Q 94 224 104 221 M 83 227 Q 94 230 105 227" fill="none" stroke="#D5D2E6" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M 113 212 C 111 220, 114 223, 112 231 C 112 235, 141 235, 141 231 C 138 223, 142 220, 140 212 Q 126 216 113 212 Z"
                fill="#FFFFFF" stroke="#3B2D4E" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M 116 221 Q 126 224 136 221 M 115 227 Q 126 230 137 227" fill="none" stroke="#D5D2E6" stroke-width="1.5" stroke-linecap="round"/>
          <!-- Side Indigo Sock Bows -->
          <path d="M 79 222 L 73 218 L 74 227 L 79 224 L 74 234 L 78 235 L 81 226 Z" fill="#322C68" stroke="#3B2D4E" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M 141 222 L 147 218 L 146 227 L 141 224 L 146 234 L 142 235 L 139 226 Z" fill="#322C68" stroke="#3B2D4E" stroke-width="1.5" stroke-linejoin="round"/>

          <!-- Chunky Holographic Platform Mary-Jane Shoes -->
          <rect x="80" y="231" width="27" height="16" rx="8" fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="2.2"/>
          <path d="M 80 240 Q 93.5 245 107 240 L 107 245 Q 93.5 250 80 245 Z" fill="url(#gpHoloSole)" stroke="#3B2D4E" stroke-width="1.8"/>
          <path d="M 81 235 Q 93.5 231 106 235" fill="none" stroke="#A682F5" stroke-width="3.2" stroke-linecap="round"/>
          <rect x="113" y="231" width="27" height="16" rx="8" fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="2.2"/>
          <path d="M 113 240 Q 126.5 245 140 240 L 140 245 Q 126.5 250 113 245 Z" fill="url(#gpHoloSole)" stroke="#3B2D4E" stroke-width="1.8"/>
          <path d="M 114 235 Q 126.5 231 139 235" fill="none" stroke="#A682F5" stroke-width="3.2" stroke-linecap="round"/>
        </g>

        <!-- Neck & Bare Chibi Shoulders -->
        <path d="M 96 125 L 96 134 C 84 136, 78 142, 78 150 L 142 150 C 142 142, 136 136, 124 134 L 124 125 Z"
              fill="url(#gpSkinGrad)" stroke="#3B2D4E" stroke-width="2.1"/>

        <!-- White Ruffled Lace Underskirt -->
        <path d="M 76 174 C 72 184, 72 192, 80 194 C 86 196, 92 192, 97 195 C 103 198, 117 198, 123 195 C 128 192, 134 196, 140 194 C 148 192, 148 184, 144 174 Z"
              fill="#FFFFFF" stroke="#3B2D4E" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M 86 184 L 85 193 M 98 185 L 98 195 M 110 186 L 110 196 M 122 185 L 122 195 M 134 184 L 135 193"
              stroke="#D5D2E8" stroke-width="1.5" stroke-linecap="round"/>

        <!-- Exposed Cute Chibi Waist / Midriff -->
        <path d="M 88 154 L 84 174 L 136 174 L 132 154 Z" fill="url(#gpSkinGrad)" stroke="#3B2D4E" stroke-width="2"/>
        <path d="M 110 165 L 110 167" stroke="#E0B6A6" stroke-width="1.6" stroke-linecap="round"/>

        <!-- Starry Indigo Skirt Front Tab & Waist Chain -->
        <path d="M 83 171 Q 110 181 137 171 L 134 189 Q 110 197 86 189 Z"
              fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M 88 175 Q 110 189 132 175" fill="none" stroke="url(#gpGold)" stroke-width="1.7" stroke-dasharray="2.5 2"/>
        <!-- Waist Center & Right Hip Star Charms -->
        <path d="M 110 170 Q 112 175.5 117.5 177.5 Q 112 179.5 110 185 Q 108 179.5 102.5 177.5 Q 108 175.5 110 170 Z"
              fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.3"/>
        <path d="M 134 174 Q 136.5 180.5 143 183 Q 136.5 185.5 134 192 Q 131.5 185.5 125 183 Q 131.5 180.5 134 174 Z"
              fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.3"/>

        <!-- Starry Indigo Halter Top + White Diamond Cutout + Purple Cross Ribbons -->
        <path d="M 96 128 L 124 128 L 132 158 L 110 153 L 88 158 Z"
              fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="2.2" stroke-linejoin="round"/>
        <!-- White Chest Cutout Diamond -->
        <path d="M 110 135 L 121 144 L 110 151 L 99 144 Z" fill="#FFFFFF"/>
        <!-- Purple Crossed Star Ribbon Belt -->
        <path d="M 84 162 L 110 151 L 136 162 L 133 168 L 110 158 L 87 168 Z"
              fill="url(#gpRibbonPurple)" stroke="#3B2D4E" stroke-width="1.9" stroke-linejoin="round"/>
        <!-- Collar & Chest Stacked Iridescent Gemini Stars -->
        <path d="M 110 130 Q 112 135.5 117.5 137.5 Q 112 139.5 110 145 Q 108 139.5 102.5 137.5 Q 108 135.5 110 130 Z"
              fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.3"/>
        <path d="M 110 149 Q 112 154.5 117.5 156.5 Q 112 158.5 110 164 Q 108 158.5 102.5 156.5 Q 108 154.5 110 149 Z"
              fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.3"/>

        <!-- Left Puffy Idol Sleeve & Cute Raised Hand (Viewer Left) -->
        <g class="gp-arm-l">
          <path d="M 83 144 C 66 144, 58 156, 65 167 C 71 174, 83 172, 87 162 Z"
                fill="#FFFFFF" stroke="#3B2D4E" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Indigo Cuff + Mini Star -->
          <path d="M 67 146 C 72 154, 81 155, 87 149 L 84 140 C 78 145, 72 144, 69 139 Z"
                fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="2"/>
          <path d="M 73 146 Q 74.5 149.5 78 150.5 Q 74.5 151.5 73 155 Q 71.5 151.5 68 150.5 Q 71.5 149.5 73 146 Z" fill="url(#gpHoloCyanPink)"/>
          <!-- Cute Chibi Hand Pointing Near Cheek -->
          <path d="M 73 141 C 72 132, 79 124, 84 120 C 87 118, 90 121, 87 126 L 85 130 C 90 131, 91 139, 84 143 Z"
                fill="url(#gpSkinGrad)" stroke="#3B2D4E" stroke-width="2" stroke-linejoin="round"/>
        </g>

        <!-- Right Puffy Idol Sleeve & Playful Open Hand (Viewer Right) -->
        <g class="gp-arm-r">
          <path d="M 134 141 C 149 142, 161 154, 165 168 C 156 174, 143 170, 136 158 Z"
                fill="#FFFFFF" stroke="#3B2D4E" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Upper Arm Indigo Star Strap & Wrist Cuff -->
          <path d="M 136 148 Q 146 154 152 148 L 156 155 Q 147 161 139 156 Z" fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="1.9"/>
          <path d="M 150 165 L 164 160 L 169 169 L 156 174 Z" fill="url(#gpDressIndigo)" stroke="#3B2D4E" stroke-width="2" stroke-linejoin="round"/>
          <path d="M 159 163 Q 160.3 166.3 163.5 167.3 Q 160.3 168.3 159 171.5 Q 157.7 168.3 154.5 167.3 Q 157.7 166.3 159 163 Z" fill="url(#gpHoloCyanPink)"/>
          <!-- Open Cute Chibi Hand -->
          <path d="M 164 170 C 170 170, 178 171, 180 174 C 181 177, 174 177, 171 177 C 174 180, 174 184, 170 184 C 167 184, 165 180, 164 183 C 162 185, 159 182, 160 177 Z"
                fill="url(#gpSkinGrad)" stroke="#3B2D4E" stroke-width="1.9" stroke-linejoin="round"/>
        </g>
      </g>

      <!-- 5. Articulated Head, Plush Cat Ears, Bangs, Heterochromia Eyes & Oversized Gemini Star Hairpin -->
      <g class="gp-head-group">
        <!-- Iconic Bouncy Periwinkle Ahoge (呆毛) -->
        <path class="gp-ahoge" d="M 96 36 C 80 26, 82 8, 102 6 C 110 5, 114 10, 108 13 C 96 13, 92 24, 100 35 Z"
              fill="url(#gpHairFrontGrad)" stroke="#3B2D4E" stroke-width="2.4" stroke-linejoin="round"/>

        <!-- Plush Left Cat Ear -->
        <g class="gp-ear-l">
          <path d="M 52 74 C 41 53, 38 34, 42 29 C 52 28, 72 34, 83 45 Z"
                fill="url(#gpEarGrad)" stroke="#3B2D4E" stroke-width="2.6" stroke-linejoin="round"/>
          <path d="M 54 67 C 46 51, 44 39, 47 36 C 55 37, 68 43, 75 51 Z" fill="url(#gpInnerEarPink)"/>
          <!-- Fluffy White Inner Ear Fur Tufts -->
          <path d="M 55 68 L 51 58 L 58 58 L 53 48 L 62 50 L 60 42 L 73 53 Z"
                fill="#FFFFFF" stroke="#6E5A82" stroke-width="1.3" stroke-linejoin="round"/>
        </g>

        <!-- Plush Right Cat Ear -->
        <g class="gp-ear-r">
          <path d="M 168 74 C 179 53, 180 24, 174 19 C 162 21, 142 32, 132 45 Z"
                fill="url(#gpEarGrad)" stroke="#3B2D4E" stroke-width="2.6" stroke-linejoin="round"/>
          <path d="M 165 66 C 173 49, 174 33, 170 29 C 161 32, 148 41, 141 51 Z" fill="url(#gpInnerEarPink)"/>
          <!-- Fluffy White Inner Ear Fur Tufts -->
          <path d="M 163 66 L 169 55 L 162 55 L 167 45 L 158 47 L 160 39 L 146 53 Z"
                fill="#FFFFFF" stroke="#6E5A82" stroke-width="1.3" stroke-linejoin="round"/>
        </g>

        <!-- Soft Plump Chibi Face -->
        <path d="M 110 38 C 145 38, 166 60, 166 90 C 166 116, 142 131, 110 131 C 78 131, 54 116, 54 90 C 54 60, 75 38, 110 38 Z"
              fill="url(#gpSkinGrad)" stroke="#3B2D4E" stroke-width="2.5"/>

        <!-- Soft Rosy Anime Blush Cheeks -->
        <g class="gp-blush" opacity="0.62">
          <ellipse cx="75" cy="112" rx="11.5" ry="6" fill="#F59AB0"/>
          <ellipse cx="145" cy="112" rx="11.5" ry="6" fill="#F59AB0"/>
        </g>

        <!-- Delicate Eyebrows -->
        <path d="M 73 75 Q 84 70 94 74" fill="none" stroke="#685E99" stroke-width="2" stroke-linecap="round"/>
        <path d="M 126 74 Q 136 70 147 75" fill="none" stroke="#685E99" stroke-width="2" stroke-linecap="round"/>

        <!-- ===== EYE EXPRESSION LAYERS (HETEROCHROMIA: PINK LEFT / AMBER-GOLD RIGHT) ===== -->
        <!-- 1. Normal Iconic Heterochromia Eyes (Larger Glossy Star-Catchlight Irises) -->
        <g class="gp-eye-layer gp-eye-normal">
          <!-- Sclera -->
          <ellipse cx="84" cy="96" rx="15" ry="14" fill="#FFFFFF"/>
          <ellipse cx="136" cy="96" rx="15" ry="14" fill="#FFFFFF"/>
          <!-- Moving Pupils & Irises -->
          <g class="gp-pupils">
            <!-- Viewer Left: Vivid Magenta-Rose Iris -->
            <ellipse cx="86" cy="96.5" rx="10.8" ry="12" fill="url(#gpEyePink)"/>
            <ellipse cx="86" cy="95.8" rx="5" ry="5.8" fill="#460F3E"/>
            <path d="M 79.5 103.5 Q 86 108 92.5 103.5" fill="none" stroke="#FFD6EC" stroke-width="2.3" stroke-linecap="round"/>
            <circle cx="81.2" cy="90" r="3.6" fill="#FFFFFF"/>
            <path d="M 91.5 91 Q 92.3 93.2 94.5 94 Q 92.3 94.8 91.5 97 Q 90.7 94.8 88.5 94 Q 90.7 93.2 91.5 91 Z" fill="#FFFFFF"/>
            <circle cx="91.2" cy="102" r="1.6" fill="#FFFFFF"/>
            <!-- Viewer Right: Radiant Warm Amber-Gold Iris -->
            <ellipse cx="134" cy="96.5" rx="10.8" ry="12" fill="url(#gpEyeAmber)"/>
            <ellipse cx="134" cy="95.8" rx="5" ry="5.8" fill="#4E250B"/>
            <path d="M 127.5 103.5 Q 134 108 140.5 103.5" fill="none" stroke="#FFF6B8" stroke-width="2.3" stroke-linecap="round"/>
            <circle cx="129.2" cy="90" r="3.6" fill="#FFFFFF"/>
            <path d="M 139.5 91 Q 140.3 93.2 142.5 94 Q 140.3 94.8 139.5 97 Q 138.7 94.8 136.5 94 Q 138.7 93.2 139.5 91 Z" fill="#FFFFFF"/>
            <circle cx="139.2" cy="102" r="1.6" fill="#FFFFFF"/>
          </g>
          <!-- Sculpted Thick Anime Eyelashes -->
          <path d="M 65 93 C 71 81, 91 80, 99 88" fill="none" stroke="#38253C" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M 65 93 L 61 89 M 68 99 L 64 99" stroke="#38253C" stroke-width="2" stroke-linecap="round"/>
          <path d="M 155 93 C 149 81, 129 80, 121 88" fill="none" stroke="#38253C" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M 155 93 L 159 89 M 152 99 L 156 99" stroke="#38253C" stroke-width="2" stroke-linecap="round"/>
          <path d="M 74 108 Q 84 111 94 107" fill="none" stroke="#6E4E68" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>
          <path d="M 126 107 Q 136 111 146 108" fill="none" stroke="#6E4E68" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>
          <!-- Smooth Blink Eyelids -->
          <g class="gp-eyelids">
            <rect x="64" y="80" width="38" height="33" rx="14" fill="url(#gpSkinGrad)"/>
            <rect x="118" y="80" width="38" height="33" rx="14" fill="url(#gpSkinGrad)"/>
            <path d="M 68 97 Q 84 105 99 97" fill="none" stroke="#38253C" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M 121 97 Q 136 105 152 97" fill="none" stroke="#38253C" stroke-width="3.2" stroke-linecap="round"/>
          </g>
        </g>

        <!-- 2. Happy Curved Blush Eyes (^ ^) -->
        <g class="gp-eye-layer gp-eye-happy">
          <path d="M 69 98 Q 84 82 98 98" fill="none" stroke="#38253C" stroke-width="3.8" stroke-linecap="round"/>
          <path d="M 122 98 Q 136 82 151 98" fill="none" stroke="#38253C" stroke-width="3.8" stroke-linecap="round"/>
        </g>

        <!-- 3. Peaceful Sleeping Eyes (u u) -->
        <g class="gp-eye-layer gp-eye-sleep">
          <path d="M 70 96 Q 84 106 98 96" fill="none" stroke="#38253C" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M 122 96 Q 136 106 150 96" fill="none" stroke="#38253C" stroke-width="3.2" stroke-linecap="round"/>
        </g>

        <!-- 4. Dazzling Heterochromia 4-Point Star Eyes (Cheer) -->
        <g class="gp-eye-layer gp-eye-star">
          <path d="M 84 82 Q 87.2 92.8 98 96 Q 87.2 99.2 84 110 Q 80.8 99.2 70 96 Q 80.8 92.8 84 82 Z"
                fill="url(#gpEyePink)" stroke="#38253C" stroke-width="1.8"/>
          <circle cx="84" cy="96" r="3" fill="#FFFFFF"/>
          <path d="M 136 82 Q 139.2 92.8 150 96 Q 139.2 99.2 136 110 Q 132.8 99.2 122 96 Q 132.8 92.8 136 82 Z"
                fill="url(#gpEyeAmber)" stroke="#38253C" stroke-width="1.8"/>
          <circle cx="136" cy="96" r="3" fill="#FFFFFF"/>
        </g>

        <!-- 5. Focused Coding / Reading / Tool Heterochromia Eyes (Expressive Arched Lashes + Star Catchlights) -->
        <g class="gp-eye-layer gp-eye-focus">
          <ellipse cx="84" cy="96.5" rx="14.2" ry="12.6" fill="#FFFFFF"/>
          <ellipse cx="136" cy="96.5" rx="14.2" ry="12.6" fill="#FFFFFF"/>
          <g class="gp-pupils">
            <ellipse cx="86" cy="97" rx="10" ry="10.8" fill="url(#gpEyePink)"/>
            <ellipse cx="86" cy="96.8" rx="4.4" ry="5" fill="#460F3E"/>
            <path d="M 80 103.5 Q 86 107.2 92 103.5" fill="none" stroke="#FFD6EC" stroke-width="2" stroke-linecap="round"/>
            <circle cx="81.6" cy="91.8" r="3.1" fill="#FFFFFF"/>
            <path d="M 91.2 92 Q 91.9 94 93.9 94.7 Q 91.9 95.4 91.2 97.4 Q 90.5 95.4 88.5 94.7 Q 90.5 94 91.2 92 Z" fill="#FFFFFF"/>
            <ellipse cx="134" cy="97" rx="10" ry="10.8" fill="url(#gpEyeAmber)"/>
            <ellipse cx="134" cy="96.8" rx="4.4" ry="5" fill="#4E250B"/>
            <path d="M 128 103.5 Q 134 107.2 140 103.5" fill="none" stroke="#FFF6B8" stroke-width="2" stroke-linecap="round"/>
            <circle cx="129.6" cy="91.8" r="3.1" fill="#FFFFFF"/>
            <path d="M 139.2 92 Q 139.9 94 141.9 94.7 Q 139.9 95.4 139.2 97.4 Q 138.5 95.4 136.5 94.7 Q 138.5 94 139.2 92 Z" fill="#FFFFFF"/>
          </g>
          <path d="M 66 92 C 72 83, 90 83, 99 90" fill="none" stroke="#38253C" stroke-width="3.8" stroke-linecap="round"/>
          <path d="M 66 92 L 62 88" stroke="#38253C" stroke-width="1.9" stroke-linecap="round"/>
          <path d="M 154 92 C 148 83, 130 83, 121 90" fill="none" stroke="#38253C" stroke-width="3.8" stroke-linecap="round"/>
          <path d="M 154 92 L 158 88" stroke="#38253C" stroke-width="1.9" stroke-linecap="round"/>
        </g>

        <!-- 6. Dizzy Swirl Eyes (@ @) -->
        <g class="gp-eye-layer gp-eye-dizzy">
          <g class="gp-spiral-l" fill="none" stroke="#38253C" stroke-width="2.6" stroke-linecap="round">
            <path d="M 84 96 C 84 92, 89 92, 89 96 C 89 101, 79 102, 78 96 C 77 88, 92 86, 94 96"/>
          </g>
          <g class="gp-spiral-r" fill="none" stroke="#38253C" stroke-width="2.6" stroke-linecap="round">
            <path d="M 136 96 C 136 92, 131 92, 131 96 C 131 101, 141 102, 142 96 C 143 88, 128 86, 126 96"/>
          </g>
        </g>

        <!-- 7. Happy Squint Eyes (> <) -->
        <g class="gp-eye-layer gp-eye-squint">
          <path d="M 72 89 L 94 96 L 72 103" fill="none" stroke="#38253C" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M 148 89 L 126 96 L 148 103" fill="none" stroke="#38253C" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
        </g>

        <!-- 8. Wide Sparkly Pleading / Playful Heterochromia Eyes -->
        <g class="gp-eye-layer gp-eye-wide">
          <circle cx="84" cy="96" r="14" fill="#FFFFFF" stroke="#38253C" stroke-width="2.6"/>
          <circle cx="136" cy="96" r="14" fill="#FFFFFF" stroke="#38253C" stroke-width="2.6"/>
          <circle cx="85" cy="96.5" r="10.5" fill="url(#gpEyePink)"/>
          <circle cx="135" cy="96.5" r="10.5" fill="url(#gpEyeAmber)"/>
          <circle cx="80.5" cy="91" r="4" fill="#FFFFFF"/>
          <circle cx="90" cy="102" r="2" fill="#FFFFFF"/>
          <circle cx="130.5" cy="91" r="4" fill="#FFFFFF"/>
          <circle cx="140" cy="102" r="2" fill="#FFFFFF"/>
        </g>

        <!-- ===== MOUTH EXPRESSION LAYERS ===== -->
        <g class="gp-mouth-layer gp-mouth-cat">
          <path d="M 103 111.5 Q 106.5 115 110 111.8 Q 113.5 115 117 111.5" fill="none" stroke="#5E4054" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <g class="gp-mouth-layer gp-mouth-happy">
          <path d="M 102 110.5 Q 106 113.5 110 110.5 Q 114 113.5 118 110.5 Q 116 121 110 121 Q 104 121 102 110.5 Z"
                fill="#F07C98" stroke="#5E4054" stroke-width="1.9" stroke-linejoin="round"/>
          <ellipse cx="110" cy="118.2" rx="4" ry="2.2" fill="#FFB5C8"/>
        </g>
        <g class="gp-mouth-layer gp-mouth-o">
          <ellipse cx="110" cy="114" rx="3.8" ry="4.4" fill="#F28FA5" stroke="#5E4054" stroke-width="1.9"/>
        </g>
        <g class="gp-mouth-layer gp-mouth-wavy">
          <path d="M 101 114 Q 105.5 110 110 114 Q 114.5 118 119 114" fill="none" stroke="#5E4054" stroke-width="2.2" stroke-linecap="round"/>
        </g>
        <g class="gp-mouth-layer gp-mouth-munch">
          <ellipse class="gp-mouth-munch-el" cx="110" cy="114.5" rx="5.5" ry="4.8" fill="#F07C98" stroke="#5E4054" stroke-width="1.9"/>
        </g>

        <!-- Lush Layered Front Bangs & Face-Framing Sidelocks (Over Forehead & Ears Base) -->
        <path d="M 110 30
                 C 146 30, 174 58, 172 104
                 C 170 118, 162 126, 152 132
                 C 158 114, 158 92, 148 76
                 C 143 84, 134 90, 126 78
                 C 122 88, 114 96, 108 99
                 C 104 91, 102 84, 98 92
                 C 89 96, 82 86, 78 74
                 C 68 88, 63 108, 68 128
                 C 56 122, 48 110, 48 92
                 C 48 56, 74 30, 110 30 Z"
              fill="url(#gpHairFrontGrad)" stroke="#3B2D4E" stroke-width="2.5" stroke-linejoin="round"/>
        <!-- Glossy Anime Hair Highlights -->
        <path d="M 78 59 C 86 52, 95 58, 96 68 C 91 65, 84 65, 78 69 Z" fill="#C9D8FF" opacity="0.82"/>
        <path d="M 115 56 C 124 52, 134 57, 138 66 C 130 63, 122 63, 115 66 Z" fill="#D5D2FF" opacity="0.78"/>
        <path d="M 103 44 C 107 52, 112 64, 111 76 M 88 48 C 84 58, 82 70, 84 80 M 132 48 C 138 58, 142 70, 140 80"
              fill="none" stroke="#5A58B2" stroke-width="1.5" stroke-linecap="round" opacity="0.55"/>

        <!-- Signature Oversized Gold-Rimmed Holographic Gemini 4-Point Star Hairpin + Dangling Tassel -->
        <g class="gp-star-tassel">
          <line x1="163" y1="84" x2="163" y2="112" stroke="url(#gpGold)" stroke-width="1.7"/>
          <path d="M 163 86 Q 164.8 90.5 169 92 Q 164.8 93.5 163 98 Q 161.2 93.5 157 92 Q 161.2 90.5 163 86 Z"
                fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.3"/>
          <path d="M 163 106 Q 165.4 112.5 171.5 114.5 Q 165.4 116.5 163 123 Q 160.6 116.5 154.5 114.5 Q 160.6 112.5 163 106 Z"
                fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.4"/>
        </g>
        <g class="gp-star-clip">
          <!-- Big Faceted 4-Point Gemini Hairpin -->
          <path d="M 159 43 L 165 61 L 183 67 L 165 73 L 159 91 L 153 73 L 135 67 L 153 61 Z"
                fill="url(#gpHoloCyanPink)" stroke="url(#gpGold)" stroke-width="2.4" stroke-linejoin="round"/>
          <!-- Facet Inner Sheen Lines -->
          <path d="M 159 46 L 159 67 L 138 67 Z" fill="#C4FAFF" opacity="0.72"/>
          <path d="M 159 46 L 159 67 L 180 67 Z" fill="#FFCEEC" opacity="0.65"/>
          <path d="M 159 88 L 159 67 L 180 67 Z" fill="#B996FF" opacity="0.62"/>
          <path d="M 159 88 L 159 67 L 138 67 Z" fill="#89C4FF" opacity="0.62"/>
          <!-- Companion Mini Stars -->
          <path d="M 145 71 Q 147 76.5 152.5 78.5 Q 147 80.5 145 86 Q 143 80.5 137.5 78.5 Q 143 76.5 145 71 Z"
                fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.4"/>
          <path d="M 174 71 Q 175.4 74.8 179.2 76.2 Q 175.4 77.6 174 81.4 Q 172.6 77.6 168.8 76.2 Q 172.6 74.8 174 71 Z"
                fill="url(#gpHoloCyanPink)" stroke="#B5844A" stroke-width="1.2"/>
        </g>

        <!-- ===== HEAD-MOUNTED ACTION PROPS ===== -->
        <!-- Reading Gold Round Glasses -->
        <g class="gp-prop-layer gp-prop-book">
          <circle cx="84" cy="96" r="16.5" fill="rgba(160, 190, 255, 0.14)" stroke="#D97757" stroke-width="2.2"/>
          <circle cx="136" cy="96" r="16.5" fill="rgba(235, 190, 140, 0.14)" stroke="#D97757" stroke-width="2.2"/>
          <path d="M 100.5 96 Q 110 92.5 119.5 96" fill="none" stroke="#D97757" stroke-width="2.2"/>
        </g>

        <!-- Cyber Starlight Goggles (Tool Mode) -->
        <g class="gp-prop-layer gp-prop-goggles">
          <path d="M 52 90 L 66 91 M 154 91 L 168 90" stroke="#363268" stroke-width="4.5" stroke-linecap="round"/>
          <rect x="65" y="81" width="38" height="27" rx="10" fill="url(#gpGoggleLens)" stroke="#363268" stroke-width="2.6"/>
          <rect x="117" y="81" width="38" height="27" rx="10" fill="url(#gpGoggleLens)" stroke="#363268" stroke-width="2.6"/>
          <path d="M 103 94 Q 110 91 117 94" fill="none" stroke="#363268" stroke-width="3.2"/>
          <path d="M 73 87 L 82 87 L 75 101" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.78"/>
          <path d="M 125 87 L 134 87 L 127 101" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.78"/>
        </g>

        <!-- Sleep Zzz (wrapped with .gp-no-flip so facing=right never mirrors letters) -->
        <g class="gp-prop-layer gp-prop-zzz" fill="#7D86FA" font-weight="800" font-family="system-ui, sans-serif">
          <g class="gp-zzz-1"><text class="gp-no-flip" x="158" y="64" font-size="15">Z</text></g>
          <g class="gp-zzz-2"><text class="gp-no-flip" x="172" y="48" font-size="18" fill="#B57DF5">z</text></g>
          <g class="gp-zzz-3"><text class="gp-no-flip" x="186" y="34" font-size="13" fill="#6BB6FF">z</text></g>
        </g>

        <!-- Dizzy Orbit Stars & Sweat Drop -->
        <g class="gp-prop-layer gp-prop-alert">
          <g class="gp-dizzy-orbit">
            <ellipse cx="110" cy="36" rx="40" ry="8" fill="none" stroke="#F4A261" stroke-width="1.8" stroke-dasharray="5 5"/>
            <path d="M 70 31 Q 71.8 35.2 76 36.5 Q 71.8 37.8 70 42 Q 68.2 37.8 64 36.5 Q 68.2 35.2 70 31 Z" fill="#FFD166"/>
            <path d="M 150 31 Q 151.8 35.2 156 36.5 Q 151.8 37.8 150 42 Q 148.2 37.8 144 36.5 Q 148.2 35.2 150 31 Z" fill="#EC6888"/>
          </g>
          <path d="M 164 78 Q 170 88 164 93 Q 158 88 164 78 Z" fill="#78CEFF" stroke="#3B2D4E" stroke-width="1.5"/>
        </g>

        <!-- Curious Floating Sparkle Question -->
        <g class="gp-prop-layer gp-prop-curious">
          <text class="gp-no-flip" x="168" y="54" font-size="22" font-weight="800" fill="url(#gpHairBackGrad)">?</text>
        </g>

        <!-- Purr Floating Hearts -->
        <g class="gp-prop-layer gp-prop-hearts">
          <path class="gp-heart-1" d="M 52 58 C 52 53, 45 53, 45 58 C 45 63, 52 68, 52 68 C 52 68, 59 63, 59 58 C 59 53, 52 53, 52 58 Z" fill="#F26CA4"/>
          <path class="gp-heart-2" d="M 168 48 C 168 44, 162 44, 162 48 C 162 52, 168 56, 168 56 C 168 56, 174 52, 174 48 C 174 44, 168 44, 168 48 Z" fill="#A67CF5"/>
          <path class="gp-heart-3" d="M 136 28 C 136 25, 132 25, 132 28 C 132 31, 136 34, 136 34 C 136 34, 140 31, 140 28 C 140 25, 136 25, 136 28 Z" fill="#FF98BE"/>
        </g>

        <!-- Cheer Confetti Stars -->
        <g class="gp-prop-layer gp-prop-confetti">
          <path class="gp-confetti-el" d="M 38 56 Q 40.5 63 47.5 65.5 Q 40.5 68 38 75 Q 35.5 68 28.5 65.5 Q 35.5 63 38 56 Z" fill="#70A8FF"/>
          <path class="gp-confetti-el" d="M 184 52 Q 186.5 59 193.5 61.5 Q 186.5 64 184 71 Q 181.5 64 174.5 61.5 Q 181.5 59 184 52 Z" fill="#FFD166"/>
          <path class="gp-confetti-el" d="M 44 102 Q 46 107 51 108.5 Q 46 110 44 115 Q 42 110 37 108.5 Q 42 107 44 102 Z" fill="#F26CA4"/>
        </g>

        <!-- ===== FESTIVAL COSTUME HEAD OVERLAYS ===== -->
        <!-- 1. Christmas Plush Santa Hat + Snowflakes (perched cleanly between cat ears) -->
        <g class="gp-fest-layer gp-fest-christmas">
          <path d="M 74 37 C 82 8, 120 0, 149 18 C 138 20, 134 30, 144 38 Z" fill="#D94148" stroke="#3B2D4E" stroke-width="2.3" stroke-linejoin="round"/>
          <rect x="70" y="31" width="76" height="13" rx="6.5" fill="#FFFFFF" stroke="#3B2D4E" stroke-width="2.1" transform="rotate(-6 108 37)"/>
          <circle cx="151" cy="21" r="8" fill="#FFFFFF" stroke="#3B2D4E" stroke-width="2"/>
          <g fill="#FFFFFF" opacity="0.92">
            <text class="gp-snow-1" x="28" y="34" font-size="14">❄</text>
            <text class="gp-snow-2" x="190" y="30" font-size="12">❄</text>
            <text class="gp-snow-3" x="122" y="14" font-size="10">✦</text>
          </g>
        </g>

        <!-- 2. Halloween Starry Witch Hat + Floating Mini Pumpkin & Cute Ghost -->
        <g class="gp-fest-layer gp-fest-halloween">
          <ellipse cx="106" cy="34" rx="48" ry="11" fill="#2E2252" stroke="#3B2D4E" stroke-width="2.3" transform="rotate(-7 106 34)"/>
          <path d="M 78 32 L 106 -2 L 136 28 Z" fill="#3C296B" stroke="#3B2D4E" stroke-width="2.3" stroke-linejoin="round"/>
          <path d="M 83 27 Q 108 20 132 24" fill="none" stroke="#F49D37" stroke-width="4.6" stroke-linecap="round"/>
          <rect x="101" y="18" width="10" height="8.5" rx="2" fill="url(#gpGold)" stroke="#3B2D4E" stroke-width="1.5"/>
          <!-- Cute Floating Mini Ghost -->
          <g class="gp-ghost">
            <path d="M 184 44 C 184 33, 202 33, 202 44 L 202 58 L 197 54 L 193 58 L 189 54 L 184 58 Z"
                  fill="#FFFDF9" stroke="#3B2D4E" stroke-width="1.8" stroke-linejoin="round"/>
            <circle cx="190" cy="44" r="1.6" fill="#3B2D4E"/>
            <circle cx="196" cy="44" r="1.6" fill="#3B2D4E"/>
          </g>
        </g>

        <!-- 3. Spring Festival Red-Gold Lantern + Fireworks (shifted clear of left cat ear & bun) -->
        <g class="gp-fest-layer gp-fest-spring">
          <g class="gp-lantern">
            <line x1="19" y1="10" x2="19" y2="28" stroke="#E5B24C" stroke-width="2"/>
            <ellipse cx="19" cy="42" rx="13.5" ry="12.5" fill="#E03E36" stroke="#8C1D18" stroke-width="2"/>
            <path d="M 13 30 Q 10 42 13 54 M 25 30 Q 28 42 25 54" fill="none" stroke="#F6C85F" stroke-width="1.3"/>
            <rect x="13" y="27" width="12" height="3.8" rx="1.4" fill="#F6C85F"/>
            <rect x="13" y="53" width="12" height="3.8" rx="1.4" fill="#F6C85F"/>
            <line x1="19" y1="57" x2="19" y2="70" stroke="#E03E36" stroke-width="2.3" stroke-linecap="round"/>
            <text class="gp-no-flip" x="19" y="46" text-anchor="middle" font-size="10.5" font-weight="800" fill="#FFE699">福</text>
          </g>
          <path class="gp-confetti-el" d="M 192 22 Q 195 29 202 32 Q 195 35 192 42 Q 189 35 182 32 Q 189 29 192 22 Z" fill="#FFD166"/>
          <path class="gp-confetti-el" d="M 168 14 Q 170 19 175 21 Q 170 23 168 28 Q 166 23 161 21 Q 166 19 168 14 Z" fill="#FF6B6B"/>
        </g>

        <!-- 4. Birthday / Celebration Mini Crown -->
        <g class="gp-fest-layer gp-fest-birthday">
          <path d="M 86 38 L 82 18 L 96 28 L 106 12 L 116 28 L 130 18 L 126 38 Z"
                fill="url(#gpGold)" stroke="#6B4423" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="106" cy="27" r="3.5" fill="#F26CA4"/>
          <circle cx="92" cy="31" r="2.5" fill="#78C2FF"/>
          <circle cx="120" cy="31" r="2.5" fill="#C485FF"/>
        </g>
      </g>

      <!-- ===== FOREGROUND ACTION & FESTIVAL PROPS ===== -->
      <!-- Holographic Mini Keyboard (Typing — raised to meet both typing hands cleanly) -->
      <g class="gp-prop-layer gp-prop-keyboard">
        <path d="M 56 174 L 66 160 L 154 160 L 164 174 C 165 178, 161 181, 156 181 L 64 181 C 59 181, 55 178, 56 174 Z"
              fill="#262254" stroke="#7E86FA" stroke-width="2"/>
        <g class="gp-kbd-glow" fill="#9AE8FF">
          <rect x="70" y="164" width="9" height="4" rx="1.2"/>
          <rect x="82" y="164" width="9" height="4" rx="1.2" fill="#D59EFF"/>
          <rect x="94" y="164" width="9" height="4" rx="1.2"/>
          <rect x="106" y="164" width="9" height="4" rx="1.2" fill="#FFA6CC"/>
          <rect x="118" y="164" width="9" height="4" rx="1.2"/>
          <rect x="130" y="164" width="15" height="4" rx="1.2" fill="#B596FF"/>
          <rect x="76" y="171.5" width="12" height="4" rx="1.2" fill="#D59EFF"/>
          <rect x="92" y="171.5" width="36" height="4" rx="1.4" fill="#FFFFFF" opacity="0.92"/>
          <rect x="132" y="171.5" width="12" height="4" rx="1.2"/>
        </g>
      </g>

      <!-- Starlight Grimoire / Book (Reading) -->
      <g class="gp-prop-layer gp-prop-book">
        <path d="M 74 166 Q 92 159 110 167 Q 128 159 146 166 L 142 191 Q 125 185 110 192 Q 95 185 78 191 Z"
              fill="#FFFDF8" stroke="#4D4894" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M 110 167 L 110 192" stroke="#7C78C4" stroke-width="1.8"/>
        <path d="M 83 173 L 102 172 M 84 180 L 101 179 M 118 172 L 137 173 M 119 179 L 136 180"
              stroke="#9792D6" stroke-width="1.8" stroke-linecap="round"/>
      </g>

      <!-- Spinning Precision Gears + Star Magic Wand (Tool Mode) -->
      <g class="gp-prop-layer gp-prop-goggles">
        <g class="gp-gear-big" fill="url(#gpHoloCyanPink)" stroke="#3B2D4E" stroke-width="1.7">
          <path d="M 174 147 L 178 147 L 179 151 L 184 153 L 187 150 L 190 153 L 187 156 L 189 161 L 193 162 L 193 166 L 189 167 L 187 172 L 190 175 L 187 178 L 184 175 L 179 177 L 178 181 L 174 181 L 173 177 L 168 175 L 165 178 L 162 175 L 165 172 L 163 167 L 159 166 L 159 162 L 163 161 L 165 156 L 162 153 L 165 150 L 168 153 L 173 151 Z"/>
          <circle cx="176" cy="164" r="6" fill="#FAF9F5"/>
        </g>
        <g class="gp-gear-small" fill="url(#gpGold)" stroke="#3B2D4E" stroke-width="1.5">
          <circle cx="194" cy="179" r="9.2" stroke-dasharray="4 2.6"/>
          <circle cx="194" cy="179" r="3.8" fill="#FAF9F5"/>
        </g>
      </g>

      <!-- Starlight Dried Fish Snack (Feed) -->
      <g class="gp-prop-layer gp-prop-fish">
        <g class="gp-fish-item">
          <path d="M 88 144 C 96 133, 118 133, 128 144 C 118 155, 96 155, 88 144 Z"
                fill="url(#gpFishGrad)" stroke="#4C3529" stroke-width="2.1"/>
          <path d="M 126 144 L 139 135 L 136 144 L 139 153 Z"
                fill="#E89352" stroke="#4C3529" stroke-width="1.9" stroke-linejoin="round"/>
          <circle cx="97" cy="142" r="2.1" fill="#3B2920"/>
          <path d="M 108 139 Q 109.5 142.8 113.3 144 Q 109.5 145.2 108 149 Q 106.5 145.2 102.7 144 Q 106.5 142.8 108 139 Z" fill="#FFF8D6"/>
        </g>
      </g>

      <!-- Aurora Yarn Ball (Yarn Play) -->
      <g class="gp-prop-layer gp-prop-yarn">
        <path d="M 50 232 Q 66 239 76 234" fill="none" stroke="#9B7BF2" stroke-width="2.4" stroke-linecap="round"/>
        <g class="gp-yarn-ball">
          <circle cx="36" cy="222" r="16" fill="url(#gpYarnGrad)" stroke="#3B2D4E" stroke-width="2.3"/>
          <path d="M 24 216 Q 36 212 48 220 M 22 224 Q 36 221 50 228 M 30 208 Q 37 222 31 236 M 41 208 Q 46 221 39 236"
                fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1.8" stroke-linecap="round"/>
        </g>
      </g>

      <!-- Cozy Steaming Starlight Coffee Mug (Coffee Action & Late-Night Mode) -->
      <g class="gp-prop-layer gp-prop-coffee">
        <path class="gp-steam-1" d="M 140 144 Q 136 138 140 132" fill="none" stroke="#E8C89E" stroke-width="2" stroke-linecap="round"/>
        <path class="gp-steam-2" d="M 148 144 Q 152 137 148 130" fill="none" stroke="#E8C89E" stroke-width="2" stroke-linecap="round"/>
        <rect x="131" y="148" width="24" height="22" rx="5" fill="#FFF8EF" stroke="#4D3B32" stroke-width="2.1"/>
        <path d="M 155 153 C 162 153, 162 164, 155 164" fill="none" stroke="#4D3B32" stroke-width="2.1"/>
        <path d="M 143 154 Q 144.3 157.8 148 159 Q 144.3 160.2 143 164 Q 141.7 160.2 138 159 Q 141.7 157.8 143 154 Z" fill="#D97757"/>
      </g>

      <!-- Waiting Gemini Star Sign -->
      <g class="gp-prop-layer gp-prop-waiting">
        <g class="gp-wait-sign">
          <line x1="162" y1="174" x2="162" y2="140" stroke="#5A58A6" stroke-width="2.6" stroke-linecap="round"/>
          <rect x="145" y="114" width="34" height="26" rx="8" fill="url(#gpDressIndigo)" stroke="url(#gpGold)" stroke-width="2"/>
          <path d="M 162 119 Q 164 125.5 170.5 127.5 Q 164 129.5 162 136 Q 160 129.5 153.5 127.5 Q 160 125.5 162 119 Z" fill="url(#gpHoloCyanPink)"/>
        </g>
      </g>

      <!-- Festival Foreground Items (Halloween Pumpkin / Mid-Autumn Mooncake / Birthday Cake / Late-Night Mini Cup) -->
      <g class="gp-fest-layer gp-fest-halloween">
        <g class="gp-pumpkin">
          <ellipse cx="36" cy="218" rx="16" ry="13" fill="#F28524" stroke="#4A2711" stroke-width="2.1"/>
          <path d="M 36 205 L 38 199" stroke="#4D7C2C" stroke-width="3" stroke-linecap="round"/>
          <polygon points="29,215 33,212 33,217" fill="#FFE66D"/>
          <polygon points="43,215 39,212 39,217" fill="#FFE66D"/>
          <path d="M 29 222 L 32 225 L 36 222 L 40 225 L 43 222" fill="none" stroke="#FFE66D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>
      <g class="gp-fest-layer gp-fest-midautumn">
        <circle cx="38" cy="218" r="14" fill="#E6A141" stroke="#6E4418" stroke-width="2"/>
        <circle cx="38" cy="218" r="10.5" fill="none" stroke="#FFE29A" stroke-width="1.3" stroke-dasharray="3 2"/>
        <text class="gp-no-flip" x="38" y="222" text-anchor="middle" font-size="11" font-weight="800" fill="#6E4418">月</text>
      </g>
      <g class="gp-fest-layer gp-fest-birthday">
        <rect x="22" y="216" width="30" height="18" rx="4" fill="#FFF5F8" stroke="#5A3948" stroke-width="2"/>
        <path d="M 22 222 Q 29 227 37 222 Q 45 227 52 222" fill="none" stroke="#F26CA4" stroke-width="3"/>
        <line x1="37" y1="216" x2="37" y2="205" stroke="#78B4FF" stroke-width="2.6"/>
        <path d="M 37 198 Q 41 203 37 206 Q 33 203 37 198 Z" fill="#FFD166"/>
      </g>
      <!-- Cozy Warm Starlight Desk Lamp (Late-Night Theme — pairs naturally with held coffee mug, zero duplicate cups!) -->
      <g class="gp-fest-layer gp-fest-latenight">
        <ellipse cx="36" cy="222" rx="22" ry="18" fill="url(#gpWarmLamp)"/>
        <path d="M 25 215 L 30 202 L 42 202 L 47 215 Z" fill="#FFE6A3" stroke="#6B4A2E" stroke-width="2" stroke-linejoin="round"/>
        <line x1="36" y1="215" x2="36" y2="233" stroke="#8C6542" stroke-width="2.6" stroke-linecap="round"/>
        <ellipse cx="36" cy="235" rx="10" ry="3.4" fill="url(#gpGold)" stroke="#6B4A2E" stroke-width="1.8"/>
      </g>
    </svg>
  `;

  // ---- Build DOM (ALL nodes tagged data-ag-localization-skip="true") ----
  const root = document.createElement('div');
  root.id = 'agy-gemini-pet-root';
  root.setAttribute(SKIP_I18N_ATTR, 'true');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', t('Gemini 娘桌面宠物', 'Gemini Companion Pet'));
  root.dataset.mood = state.mood;
  root.dataset.facing = state.facing;
  root.dataset.eye = ACTIONS[state.mood].eye;
  root.dataset.mouth = ACTIONS[state.mood].mouth;
  root.dataset.prop = ACTIONS[state.mood].prop || '';
  root.dataset.festival = activeFestival;
  root.dataset.tucked = String(Boolean(prefs.tucked));
  root.dataset.dock = prefs.dockSide || 'right';
  root.dataset.dragging = 'false';
  root.dataset.hovered = 'false';
  root.dataset.blinking = 'false';

  const stage = document.createElement('div');
  stage.className = 'gp-stage';

  const bubble = document.createElement('div');
  bubble.className = 'gp-bubble';
  bubble.setAttribute('role', 'status');
  bubble.setAttribute('aria-live', 'polite');
  const bubbleBadge = document.createElement('span');
  bubbleBadge.className = 'gp-bubble-badge';
  bubbleBadge.textContent = '✦';
  const bubbleSpan = document.createElement('span');
  bubble.append(bubbleBadge, bubbleSpan);

  const svgWrap = document.createElement('div');
  svgWrap.className = 'gp-svg-wrap';
  const svgFlip = document.createElement('div');
  svgFlip.className = 'gp-svg-flip';
  svgFlip.innerHTML = GEMINI_CHAN_SVG;
  svgWrap.appendChild(svgFlip);

  const hit = document.createElement('div');
  hit.className = 'gp-hit';
  hit.tabIndex = 0;
  hit.setAttribute('role', 'button');
  hit.setAttribute('aria-label', t('与 Gemini 娘互动（点击摸头、双击投喂、拖拽移动、右键动作与节日菜单）', 'Interact with Gemini-chan (click to pat, double-click to feed, drag to move, right-click for actions & festivals)'));

  const peekTag = document.createElement('div');
  peekTag.className = 'gp-peek-tag';
  peekTag.textContent = t('点我出来 ✦', 'Pop out ✦');

  const quickbar = document.createElement('div');
  quickbar.className = 'gp-quickbar';

  function makeQuickBtn(icon, zhTitle, enTitle, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gp-qbtn';
    b.textContent = icon;
    b.dataset.zhTitle = zhTitle;
    b.dataset.enTitle = enTitle;
    b.title = t(zhTitle, enTitle);
    b.setAttribute('aria-label', t(zhTitle, enTitle));
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick(e);
    });
    return b;
  }

  const qPat = makeQuickBtn('♥', '摸头呼噜', 'Head Pat', () => playAction('pat'));
  const qFish = makeQuickBtn('🐟', '投喂星光小鱼干', 'Feed Starlight Snack', () => playAction('feed'));
  const qFest = makeQuickBtn('🎉', '切换节日装扮', 'Cycle Festival Theme', () => cycleFestival());
  const qHome = makeQuickBtn('⌖', '回正到输入框右上方', 'Dock Above Chat Box', () => resetPosition());
  const qTuck = makeQuickBtn('⇥', '贴边躲藏收起', 'Tuck to Edge', () => setTucked(true));
  const qMenu = makeQuickBtn('⋯', '全部动作与节日菜单', 'Actions & Festivals Menu', (e) => {
    const r = root.getBoundingClientRect();
    openMenu(e.clientX || r.left, e.clientY || r.top);
  });
  quickbar.append(qPat, qFish, qFest, qHome, qTuck, qMenu);

  stage.append(bubble, svgWrap, hit, peekTag, quickbar);
  root.appendChild(stage);

  const particleLayer = document.createElement('div');
  particleLayer.id = 'agy-gemini-pet-particles';
  particleLayer.setAttribute(SKIP_I18N_ATTR, 'true');

  (document.body || document.documentElement).append(root, particleLayer);

  const pupilGroups = [...root.querySelectorAll('.gp-pupils')];

  // ---- Positioning, Composer Perch & Viewport Clamping ----
  function applyScaleStyle() {
    const { width, height } = getPetSize();
    root.style.setProperty('--gp-w', width + 'px');
    root.style.setProperty('--gp-h', height + 'px');
  }

  function writePosition(x, y, persistFreeRatio = false) {
    const b = getViewportBounds();
    const cx = clamp(Number.isFinite(x) ? x : b.maxX - 12, b.minX, b.maxX);
    const cy = clamp(Number.isFinite(y) ? y : Math.max(b.minY, b.H - b.height - 96), b.minY, b.maxY);
    state.x = cx;
    state.y = cy;
    if (prefs.tucked) {
      const dockX = prefs.dockSide === 'left' ? 0 : b.W - b.width;
      root.style.transform = `translate3d(${Math.round(dockX)}px, ${Math.round(cy)}px, 0)`;
    } else {
      root.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(cy)}px, 0)`;
    }
    if (persistFreeRatio) {
      prefs.positionMode = 'free';
      state.dockedToComposer = false;
      prefs.rx = clamp((cx + b.width / 2) / b.W, 0.04, 0.96);
      prefs.ry = clamp((cy + b.height / 2) / b.H, 0.06, 0.94);
      savePrefs();
    }
    repositionBubble();
  }

  function syncDockedLayout() {
    layoutRaf = null;
    if (disposed || drag.active || throwState || state.mood === 'roam') return;
    applyScaleStyle();
    if (prefs.positionMode === 'composer' && !prefs.tucked) {
      const anchor = computeComposerAnchor();
      state.dockedToComposer = anchor.docked;
      observeComposer(anchor.composer || null);
      writePosition(anchor.x, anchor.y, false);
    } else {
      observeComposer(null);
      const b = getViewportBounds();
      if (typeof prefs.rx === 'number' && typeof prefs.ry === 'number' && Number.isFinite(prefs.rx) && Number.isFinite(prefs.ry)) {
        writePosition(prefs.rx * b.W - b.width / 2, prefs.ry * b.H - b.height / 2, false);
      } else {
        const anchor = computeComposerAnchor();
        writePosition(anchor.x, anchor.y, false);
      }
    }
  }

  function scheduleLayoutSync() {
    if (disposed || layoutRaf !== null) return;
    layoutRaf = safeRaf(syncDockedLayout);
  }

  function resetPosition() {
    stopAllMotion();
    prefs.tucked = false;
    prefs.positionMode = 'composer';
    prefs.rx = null;
    prefs.ry = null;
    root.dataset.tucked = 'false';
    savePrefs();
    syncDockedLayout();
    startSquash(0.76);
    setMood('wave', {
      text: state.dockedToComposer
        ? t('乖乖回到输入框右上方坐好啦 ✦', 'Perched right back above the chat box ✦')
        : t('回到熟悉的角落啦 ✦', 'Back in my cozy corner ✦')
    });
  }

  function repositionBubble() {
    if (!state.bubbleVisible) return;
    const b = getViewportBounds();
    const below = state.y < 116;
    bubble.dataset.pos = below ? 'below' : 'above';
    const centerX = prefs.tucked
      ? (prefs.dockSide === 'left' ? b.width * 0.3 : b.W - b.width * 0.3)
      : state.x + b.width / 2;
    const halfW = Math.min(136, (bubble.offsetWidth || 210) / 2);
    let minLeft = 12;
    let maxRight = b.W - 12;
    if (state.menuOpen && menuEl) {
      const mr = menuEl.getBoundingClientRect();
      if (mr.right <= centerX && mr.right + 8 < maxRight - halfW * 2) {
        minLeft = Math.max(minLeft, mr.right + 8);
      } else if (mr.left >= centerX && mr.left - 8 > minLeft + halfW * 2) {
        maxRight = Math.min(maxRight, mr.left - 8);
      }
    }
    let shiftPx = 0;
    if (centerX - halfW < minLeft) shiftPx = minLeft - (centerX - halfW);
    else if (centerX + halfW > maxRight) shiftPx = maxRight - (centerX + halfW);
    bubble.style.setProperty('--gp-shift-x', `calc(-50% + ${Math.round(shiftPx)}px)`);
    bubble.style.setProperty('--gp-tail-x', `calc(50% - ${Math.round(clamp(shiftPx, -halfW + 18, halfW - 18))}px)`);
  }

  // ---- Speech Bubble ----
  function say(message, opts = {}) {
    if (disposed) return;
    const str = String(message || '').trim();
    if (!str) return;
    if ((prefs.muted || prefs.quietMode) && !opts.force) return;
    safeClearTimeout(bubbleTimer);
    bubbleSpan.textContent = str;
    state.bubbleText = str;
    state.bubbleVisible = true;
    bubble.classList.add('is-on');
    repositionBubble();
    const duration = typeof opts.durationMs === 'number' ? opts.durationMs : 4200;
    if (duration > 0) {
      bubbleTimer = safeSetTimeout(() => clearBubble(), duration);
    }
  }

  function clearBubble() {
    safeClearTimeout(bubbleTimer);
    bubbleTimer = null;
    state.bubbleVisible = false;
    state.bubbleText = '';
    bubble.classList.remove('is-on');
  }

  // ---- Particles (Holographic Stars, Hearts, Crumbs, Festival Snow/Fireworks) ----
  function spawnParticles(kind, originX, originY, count = 12) {
    if (disposed || prefersReducedMotion()) return;
    const rect = root.getBoundingClientRect();
    const cx = originX ?? (rect.left + rect.width * 0.5);
    const cy = originY ?? (rect.top + rect.height * 0.38);
    const presets = {
      stars: { glyphs: ['✦', '✧', '★', '·'], colors: ['#7896FF', '#C485FF', '#F26CA4', '#FFD166', '#8AEFFF'] },
      hearts: { glyphs: ['♥', '✦', '♡'], colors: ['#F26CA4', '#B580F5', '#FF99C0', '#7B98FF'] },
      crumbs: { glyphs: ['✦', '•', '✧'], colors: ['#FFD166', '#F4A261', '#88B4FF', '#FFF3B0'] },
      soothe: { glyphs: ['✦', '♥', '✧'], colors: ['#7AA8FF', '#B282F2', '#F28BB2', '#48A868'] },
      spring: { glyphs: ['✦', '🧧', '✨', '★'], colors: ['#FF595E', '#FFD166', '#FF924C', '#F26CA4'] },
      christmas: { glyphs: ['❄', '✦', '✧'], colors: ['#FFFFFF', '#A8E6FF', '#FFD166', '#FF7B89'] },
      halloween: { glyphs: ['✦', '🎃', '★'], colors: ['#FF9233', '#B57DF5', '#FFE66D', '#F26CA4'] }
    };
    const cfg = presets[kind] || presets.stars;
    const parts = [];
    const t0 = performance.now();
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'gp-particle';
      el.textContent = cfg.glyphs[i % cfg.glyphs.length];
      el.style.color = cfg.colors[Math.floor(Math.random() * cfg.colors.length)];
      el.style.fontSize = (10 + Math.random() * 8).toFixed(1) + 'px';
      particleLayer.appendChild(el);
      const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7 + (kind === 'stars' || kind === 'spring' ? (Math.random() - 0.5) * 1.4 : 0);
      const speed = 70 + Math.random() * 195;
      parts.push({
        el,
        x0: cx + (Math.random() - 0.5) * 26,
        y0: cy + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (kind === 'hearts' ? 40 : 68),
        gravity: kind === 'hearts' || kind === 'christmas' ? 110 : 420,
        rot: (Math.random() - 0.5) * 240,
        life: 640 + Math.random() * 440
      });
    }
    const step = (now) => {
      let alive = false;
      for (const p of parts) {
        const elapsed = now - t0;
        const ratio = elapsed / p.life;
        if (ratio >= 1) {
          if (p.el.parentNode) p.el.remove();
          continue;
        }
        alive = true;
        const sec = elapsed / 1000;
        const x = p.x0 + p.vx * sec;
        const y = p.y0 + p.vy * sec + 0.5 * p.gravity * sec * sec;
        const scale = 1 - ratio * 0.32;
        p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${(p.rot * sec).toFixed(1)}deg) scale(${scale.toFixed(2)})`;
        p.el.style.opacity = String(Math.max(0, 1 - Math.pow(ratio, 1.5)));
      }
      if (alive && !disposed) safeRaf(step);
    };
    safeRaf(step);
  }

  // ---- Q-Bounce Squash & Stretch ----
  function startSquash(depth = SQ_SQUASH) {
    if (disposed || prefersReducedMotion() || prefs.tucked) return;
    safeCancelRaf(squashRaf);
    const t0 = performance.now();
    const step = (now) => {
      const u = clamp((now - t0) / SQ_DURATION_MS, 0, 1);
      const sy = squashScale(u, depth);
      const sx = 1 + (1 - sy) * 0.48;
      svgWrap.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      if (u < 1) {
        squashRaf = safeRaf(step);
      } else {
        squashRaf = null;
        svgWrap.style.transform = '';
      }
    };
    squashRaf = safeRaf(step);
  }

  function stopAllMotion() {
    safeCancelRaf(roamRaf); roamRaf = null;
    safeCancelRaf(dragFollowRaf); dragFollowRaf = null;
    safeCancelRaf(throwRaf); throwRaf = null;
    safeCancelRaf(squashRaf); squashRaf = null;
    throwState = null;
    svgWrap.style.transform = '';
  }

  // ---- Festival Switching ----
  function setFestival(mode, opts = {}) {
    if (disposed) return false;
    const valid = mode === 'auto' || Boolean(FESTIVALS[mode]);
    if (!valid) return false;
    prefs.festivalMode = mode;
    activeFestival = resolveFestival(mode, opts.date);
    root.dataset.festival = activeFestival;
    savePrefs();
    const def = FESTIVALS[activeFestival] || FESTIVALS.none;
    if (opts.silent !== true) {
      const particleKind = activeFestival === 'spring' ? 'spring'
        : activeFestival === 'christmas' ? 'christmas'
        : activeFestival === 'halloween' ? 'halloween'
        : 'stars';
      spawnParticles(particleKind, null, null, 14);
      startSquash(0.75);
      if (activeFestival === 'latenight') {
        setMood('coffee', { text: t(def.greetingZh, def.greetingEn), forceBubble: !prefs.muted, lockMs: 4200 });
      } else if (activeFestival !== 'none') {
        setMood('cheer', { text: t(def.greetingZh, def.greetingEn), forceBubble: !prefs.muted, durationMs: 3200, lockMs: 3200 });
      } else {
        say(t(def.greetingZh, def.greetingEn), { force: !prefs.muted, durationMs: 2800 });
      }
    }
    if (state.menuOpen) renderMenu();
    return true;
  }

  function cycleFestival() {
    const order = ['none', 'spring', 'christmas', 'midautumn', 'halloween', 'birthday', 'latenight'];
    const idx = order.indexOf(activeFestival);
    const next = order[(idx + 1) % order.length];
    setFestival(next);
  }

  // ---- State Machine ----
  function setFacing(dir) {
    if (dir !== 'left' && dir !== 'right') return;
    state.facing = dir;
    prefs.facing = dir;
    root.dataset.facing = dir;
  }

  function setMood(nextMood, opts = {}) {
    if (disposed) return false;
    const key = ACTIONS[nextMood] ? nextMood : 'idle';
    const def = ACTIONS[key];

    if (key !== 'peek' && prefs.tucked && opts.untuck !== false) {
      prefs.tucked = false;
      root.dataset.tucked = 'false';
      syncDockedLayout();
    }
    if (key === 'peek') {
      prefs.tucked = true;
      root.dataset.tucked = 'true';
      if (opts.side === 'left' || opts.side === 'right') {
        prefs.dockSide = opts.side;
        root.dataset.dock = opts.side;
      }
      writePosition(state.x, state.y, false);
    }

    safeClearTimeout(stateRevertTimer);
    stateRevertTimer = null;

    if (state.mood !== key) state.previousMood = state.mood;
    state.mood = key;
    root.dataset.mood = key;
    root.dataset.eye = def.eye;
    root.dataset.mouth = def.mouth;
    root.dataset.prop = def.prop || '';

    if (opts.lockMs && opts.lockMs > 0) {
      state.manualLockUntil = Date.now() + opts.lockMs;
    }

    if (key !== 'sleep' && key !== 'peek') {
      state.lastActivityAt = Date.now();
    }

    if (key === 'cheer') spawnParticles('stars', null, null, 18);
    else if (key === 'purr') spawnParticles('hearts', null, null, 11);
    else if (key === 'feed') spawnParticles('crumbs', null, null, 10);
    else if (key === 'curious' || key === 'wave') spawnParticles('stars', null, null, 6);

    if (opts.text) {
      say(opts.text, { force: Boolean(opts.forceBubble), durationMs: opts.bubbleMs });
    } else if (opts.silent !== true && key !== 'idle' && key !== 'drag') {
      const pool = isZh() ? def.bubblesZh : def.bubblesEn;
      if (pool && pool.length) {
        const line = pickRandom(pool, state.bubbleText);
        const persistWork = key === 'typing' || key === 'reading' || key === 'tool' || key === 'waiting';
        say(line, {
          force: Boolean(opts.forceBubble),
          durationMs: persistWork ? 0 : (opts.bubbleMs ?? 3800)
        });
      }
    } else if (key === 'idle' && !opts.keepBubble) {
      if (['typing', 'reading', 'tool', 'waiting'].includes(state.previousMood)) {
        clearBubble();
      }
    }

    const dur = typeof opts.durationMs === 'number' ? opts.durationMs : def.durationMs;
    if (!opts.sticky && !def.loop && dur > 0) {
      stateRevertTimer = safeSetTimeout(() => {
        if (state.mood !== key) return;
        resumeWorkOrIdle();
      }, dur);
    }

    if (state.menuOpen) renderMenu();
    return true;
  }

  function resumeWorkOrIdle() {
    if (prefs.tucked) {
      setMood('peek', { silent: true });
      return;
    }
    if (prefs.autoReact && state.generating) {
      setMood(state.activeTool ? 'tool' : 'typing', { silent: true });
      return;
    }
    setMood('idle', { silent: true, keepBubble: false });
  }

  function setTucked(tucked, side) {
    stopAllMotion();
    prefs.tucked = Boolean(tucked);
    if (side === 'left' || side === 'right') prefs.dockSide = side;
    else if (prefs.tucked) {
      const b = getViewportBounds();
      prefs.dockSide = state.x + b.width / 2 < b.W / 2 ? 'left' : 'right';
    }
    root.dataset.tucked = String(prefs.tucked);
    root.dataset.dock = prefs.dockSide;
    savePrefs();
    if (prefs.tucked) {
      writePosition(state.x, state.y, false);
      setMood('peek', { silent: false, bubbleMs: 2400 });
    } else {
      syncDockedLayout();
      startSquash(0.76);
      setMood('wave', { text: t('我探出头回来陪你啦 ✦', 'Popped right back out for you ✦'), bubbleMs: 2600 });
    }
    if (state.menuOpen) renderMenu();
  }

  function startRoam(preferredDir) {
    if (disposed || prefs.tucked || prefs.fixedMode || drag.active || throwState) return false;
    const b = getViewportBounds();
    const dir = preferredDir === 1 || preferredDir === -1 ? preferredDir : (Math.random() < 0.5 ? -1 : 1);
    const dist = 64 + Math.random() * 120;
    let targetX = state.x + dir * dist;
    let finalDir = dir;
    if (targetX < b.minX + 10 || targetX > b.maxX - 10) {
      finalDir = -dir;
      targetX = clamp(state.x + finalDir * dist, b.minX + 10, b.maxX - 10);
    }
    if (Math.abs(targetX - state.x) < 28) return false;
    stopAllMotion();
    setFacing(finalDir > 0 ? 'right' : 'left');
    const duration = clamp(Math.abs(targetX - state.x) * 14, 1400, 3000);
    setMood('roam', { durationMs: duration + 120, silent: Math.random() > 0.45 });
    const fromX = state.x;
    const t0 = performance.now();
    const step = (now) => {
      const p = clamp((now - t0) / duration, 0, 1);
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      writePosition(fromX + (targetX - fromX) * ease, state.y, false);
      if (p < 1 && state.mood === 'roam') {
        roamRaf = safeRaf(step);
      } else {
        roamRaf = null;
        writePosition(state.x, state.y, prefs.positionMode === 'free');
      }
    };
    roamRaf = safeRaf(step);
    return true;
  }

  function playAction(action, opts = {}) {
    if (disposed) return false;
    state.lastActivityAt = Date.now();
    if (typeof action === 'string' && action.startsWith('festival:')) {
      return setFestival(action.slice('festival:'.length), opts);
    }
    switch (action) {
      case 'pat':
      case 'soothe':
      case 'purr': {
        const wasDizzy = state.mood === 'dizzy';
        const now = Date.now();
        state.patCombo = now - state.lastPatAt < 2400 ? state.patCombo + 1 : 1;
        state.lastPatAt = now;
        prefs.pats = (prefs.pats || 0) + 1;
        prefs.affinity = (prefs.affinity || 0) + 1;
        savePrefs();
        startSquash(0.68);
        if (wasDizzy) {
          spawnParticles('soothe', null, null, 14);
          return setMood('purr', {
            ...opts,
            lockMs: 3000,
            text: opts.text || t('顺毛安抚成功！不晕啦，继续并肩作战 ♥', 'All soothed! No longer dizzy—let us keep going ♥')
          });
        }
        const comboMsg = state.patCombo >= 3
          ? t(`连摸 ${state.patCombo} 下！Gemini 娘害羞呼噜超频中 ♥✦`, `${state.patCombo}x pat combo! Purr-blush overclocked ♥✦`)
          : opts.text;
        return setMood('purr', { ...opts, lockMs: 2600, text: comboMsg });
      }
      case 'feed': {
        prefs.feeds = (prefs.feeds || 0) + 1;
        prefs.affinity = (prefs.affinity || 0) + 2;
        savePrefs();
        startSquash(0.76);
        return setMood('feed', { ...opts, lockMs: 3600 });
      }
      case 'yarn':
        startSquash(0.78);
        return setMood('yarn', { ...opts, lockMs: 4200 });
      case 'coffee':
        return setMood('coffee', { ...opts, lockMs: 4600 });
      case 'walk':
      case 'roam':
        return startRoam(opts.dir) || setMood('curious', opts);
      case 'tuck':
        setTucked(true, opts.side);
        return true;
      case 'untuck':
        setTucked(false);
        return true;
      case 'resetPosition':
      case 'dockComposer':
        resetPosition();
        return true;
      default:
        if (ACTIONS[action]) return setMood(action, opts);
        return false;
    }
  }

  // ---- Dragging & Throw Physics ----
  function startDragFollow() {
    if (dragFollowRaf !== null) return;
    let last = performance.now();
    const step = (now) => {
      if (!drag.active || !drag.dragging) {
        dragFollowRaf = null;
        return;
      }
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      drag.vx = springStep(drag.vx, state.x, drag.targetX, dt);
      drag.vy = springStep(drag.vy, state.y, drag.targetY, dt);
      writePosition(state.x + drag.vx * dt, state.y + drag.vy * dt, false);
      const tilt = clamp(drag.vx * 0.016, -16, 16);
      if (!prefersReducedMotion()) {
        svgWrap.style.transform = `rotate(${tilt.toFixed(1)}deg)`;
      }
      dragFollowRaf = safeRaf(step);
    };
    dragFollowRaf = safeRaf(step);
  }

  function startThrow(vx, vy) {
    stopAllMotion();
    const b = getViewportBounds();
    throwState = { x: state.x, y: state.y, vx, vy };
    let last = performance.now();
    let prevGrounded = false;
    if (Math.abs(vx) > 60) setFacing(vx > 0 ? 'right' : 'left');
    setMood('drag', { silent: true });

    const step = (now) => {
      if (!throwState) return;
      const dt = clamp((now - last) / 1000, 0, MAX_STEP_DT);
      last = now;
      const fallingVy = throwState.vy;
      throwState.vy += GRAVITY * dt;
      throwState.x += throwState.vx * dt;
      throwState.y += throwState.vy * dt;
      let bounced = false;
      if (throwState.x < b.minX) {
        throwState.x = b.minX;
        throwState.vx = Math.abs(throwState.vx) * RESTITUTION;
        bounced = true;
      } else if (throwState.x > b.maxX) {
        throwState.x = b.maxX;
        throwState.vx = -Math.abs(throwState.vx) * RESTITUTION;
        bounced = true;
      }
      if (throwState.y < b.minY) {
        throwState.y = b.minY;
        throwState.vy = Math.abs(throwState.vy) * RESTITUTION;
        bounced = true;
      } else if (throwState.y >= b.maxY) {
        throwState.y = b.maxY;
        throwState.vx *= Math.max(0, 1 - GROUND_FRICTION * dt);
        if (Math.abs(throwState.vy) < REST_VY) throwState.vy = 0;
        else throwState.vy = -Math.abs(throwState.vy) * RESTITUTION;
        bounced = true;
      }
      writePosition(throwState.x, throwState.y, false);
      const grounded = throwState.y >= b.maxY - 1;
      if (bounced && grounded && !prevGrounded) {
        startSquash(landingSquash(fallingVy));
        spawnParticles('stars', null, null, 7);
      }
      prevGrounded = grounded;
      const speed = Math.hypot(throwState.vx, throwState.vy);
      const atRest =
        (throwState.y >= b.maxY - 1 && Math.abs(throwState.vy) < 1 && Math.abs(throwState.vx) < REST_VX) ||
        (bounced && speed < REST_VY && Math.abs(throwState.vy) < 1);
      if (atRest) {
        throwRaf = null;
        throwState = null;
        writePosition(state.x, state.y, true);
        resumeWorkOrIdle();
        return;
      }
      throwRaf = safeRaf(step);
    };
    throwRaf = safeRaf(step);
  }

  function onHitPointerDown(e) {
    if (e.button === 2) return;
    closeMenu();
    state.lastActivityAt = Date.now();
    if (prefs.tucked) {
      setTucked(false);
      return;
    }

    if (throwState) {
      const airSpeed = Math.hypot(throwState.vx, throwState.vy);
      stopAllMotion();
      if (airSpeed > 260) {
        spawnParticles('stars', e.clientX, e.clientY, 16);
        startSquash(0.64);
        say(t('哇！空中精准接住 Gemini 娘 ✦', 'Whoa! Mid-air starlight catch ✦'), { durationMs: 2600 });
        setMood('cheer', { durationMs: 2000, silent: true });
        return;
      }
    }

    stopAllMotion();
    drag.active = true;
    drag.dragging = false;
    drag.pointerId = e.pointerId;
    drag.startX = e.clientX;
    drag.startY = e.clientY;
    drag.offsetX = e.clientX - state.x;
    drag.offsetY = e.clientY - state.y;
    drag.targetX = state.x;
    drag.targetY = state.y;
    drag.vx = 0;
    drag.vy = 0;
    drag.trail = [{ t: performance.now(), x: e.clientX, y: e.clientY }];
    try { hit.setPointerCapture(e.pointerId); } catch {}

    if (e.pointerType !== 'mouse') {
      safeClearTimeout(longPressTimer);
      longPressTimer = safeSetTimeout(() => {
        if (drag.active && !drag.dragging) {
          drag.active = false;
          openMenu(e.clientX, e.clientY);
        }
      }, 520);
    }
  }

  function onHitPointerMove(e) {
    if (!drag.active || e.pointerId !== drag.pointerId) return;
    const now = performance.now();
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.dragging && Math.hypot(dx, dy) > 6) {
      drag.dragging = true;
      safeClearTimeout(longPressTimer);
      root.dataset.dragging = 'true';
      setMood('drag', { silent: Math.random() > 0.65 });
      startDragFollow();
    }
    if (drag.dragging) {
      const b = getViewportBounds();
      drag.targetX = clamp(e.clientX - drag.offsetX, b.minX - 18, b.maxX + 18);
      drag.targetY = clamp(e.clientY - drag.offsetY, b.minY, b.maxY);
      drag.trail.push({ t: now, x: e.clientX, y: e.clientY });
      drag.trail = trimTrail(drag.trail, now);
    }
  }

  function finishDrag(e, cancelled = false) {
    if (!drag.active || (e && drag.pointerId !== null && e.pointerId !== drag.pointerId)) return;
    safeClearTimeout(longPressTimer);
    const wasDragging = drag.dragging;
    drag.active = false;
    drag.dragging = false;
    root.dataset.dragging = 'false';
    safeCancelRaf(dragFollowRaf);
    dragFollowRaf = null;
    svgWrap.style.transform = '';
    try { if (drag.pointerId != null) hit.releasePointerCapture(drag.pointerId); } catch {}
    drag.pointerId = null;

    if (!wasDragging) {
      if (!cancelled) playAction('pat');
      return;
    }

    const releaseVel = cancelled ? null : estimateReleaseVelocity(drag.trail, performance.now());
    drag.trail = [];
    if (releaseVel && !prefersReducedMotion()) {
      startThrow(releaseVel.vx, releaseVel.vy);
      return;
    }

    writePosition(state.x, state.y, true);
    startSquash(0.78);
    resumeWorkOrIdle();
  }

  function onHitDblClick(e) {
    e.preventDefault();
    e.stopPropagation();
    if (prefs.tucked) {
      setTucked(false);
      return;
    }
    playAction('feed');
  }

  function onHitContextMenu(e) {
    e.preventDefault();
    e.stopPropagation();
    openMenu(e.clientX, e.clientY);
  }

  function onHitKeyDown(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (prefs.tucked) setTucked(false);
      else playAction('pat');
    } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      const r = root.getBoundingClientRect();
      openMenu(r.left + r.width / 2, r.top + r.height / 2);
    }
  }

  // ---- Cursor Eye Tracking (1 frame per pointer move only, 0 idle rAF) ----
  function updatePupilsFromPointer() {
    eyeMoveRaf = null;
    if (disposed || !latestPointer || prefs.tucked || prefersReducedMotion()) return;
    if (state.mood === 'sleep' || state.mood === 'dizzy' || state.mood === 'purr') return;
    const rect = root.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.38;
    let dx = latestPointer.x - cx;
    const dy = latestPointer.y - cy;
    if (state.facing === 'right') dx = -dx;
    const dist = Math.hypot(dx, dy) || 1;
    const mag = Math.min(1, dist / 240);
    const tx = (dx / dist) * 3.4 * mag;
    const ty = (dy / dist) * 2.2 * mag;
    const tf = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px)`;
    for (const g of pupilGroups) g.style.transform = tf;
  }

  function onGlobalPointerMove(e) {
    if (disposed || prefs.tucked || prefersReducedMotion()) return;
    latestPointer = { x: e.clientX, y: e.clientY };
    if (eyeMoveRaf === null) {
      eyeMoveRaf = safeRaf(updatePupilsFromPointer);
    }
  }

  // ---- Organic Micro-Animations (Blink, Ear Twitch, Idle Life, Auto Festival Refresh) ----
  function scheduleBlink() {
    const delay = 2600 + Math.random() * 3400;
    blinkTimer = safeSetTimeout(() => {
      if (['idle', 'curious', 'roam', 'peek'].includes(state.mood)) {
        root.dataset.blinking = 'true';
        safeSetTimeout(() => {
          root.dataset.blinking = 'false';
          if (Math.random() < 0.22) {
            safeSetTimeout(() => {
              root.dataset.blinking = 'true';
              safeSetTimeout(() => { root.dataset.blinking = 'false'; }, 110);
            }, 140);
          }
        }, 125);
      }
      scheduleBlink();
    }, delay);
  }

  function scheduleEarTwitch() {
    const delay = 4800 + Math.random() * 6800;
    earTimer = safeSetTimeout(() => {
      if (['idle', 'curious', 'reading'].includes(state.mood) && !prefersReducedMotion()) {
        const side = Math.random() < 0.5 ? 'left' : 'right';
        root.dataset.twitch = side;
        safeSetTimeout(() => { delete root.dataset.twitch; }, 380);
      }
      scheduleEarTwitch();
    }, delay);
  }

  function scheduleIdleLife() {
    idleBehaviorTimer = safeSetInterval(() => {
      if (disposed || drag.active || throwState || prefs.tucked || state.generating) return;
      // Keep auto festival synced across midnight / late-night transitions
      if (prefs.festivalMode === 'auto') {
        const nextFest = detectAutoFestival(new Date());
        if (nextFest !== activeFestival) {
          activeFestival = nextFest;
          root.dataset.festival = activeFestival;
        }
      }
      if (Date.now() < state.manualLockUntil) return;
      const idleSec = (Date.now() - state.lastActivityAt) / 1000;
      if (state.mood === 'sleep') return;
      if (state.mood === 'dizzy') {
        if (idleSec > 14) setMood('idle', { silent: true });
        return;
      }
      if (state.mood !== 'idle') return;

      if (idleSec >= 120) {
        setMood('sleep', { silent: prefs.quietMode });
        return;
      }

      if (prefs.quietMode) return;
      if (idleSec >= 24) {
        const roll = Math.random();
        if (roll < 0.24) setMood('stretch', { silent: Math.random() > 0.5 });
        else if (roll < 0.46) setMood('curious', { silent: Math.random() > 0.55 });
        else if (roll < 0.58 && activeFestival === 'latenight') setMood('coffee', { silent: Math.random() > 0.5 });
        else if (roll < 0.72 && !prefs.fixedMode && prefs.positionMode === 'free') startRoam();
        else if (roll < 0.82) setMood('yarn', { silent: true });
      }
    }, 10000);
  }

  // ---- Real Antigravity DOM & Suite Event Sensing ----
  function isOwnNode(node) {
    if (!node || node.nodeType !== 1) return false;
    return Boolean(node.closest?.('#agy-gemini-pet-root, #agy-gemini-pet-menu, #agy-gemini-pet-particles'));
  }

  function detectAntigravityState() {
    const cancelSel = 'button[data-testid="input-cancel-button"], button[data-tooltip-id="input-send-button-cancel-tooltip"]';
    const hasCancelBtn = Boolean(document.querySelector(cancelSel));
    const msState = window.__AGY_MODEL_SWITCHER?.getState?.();
    const relaySending = Boolean(msState?.isSendingCustomChat) || relayActivePhase === 'start' || relayActivePhase === 'delta';
    const generating = hasCancelBtn || relaySending;

    const livePill = document.querySelector('.agy-ts-pill[data-live="true"]');
    const pillText = (livePill?.textContent || '').trim();
    const pillToolHint = /工具执行中|Tool step/i.test(pillText);
    const pillThinkingHint = /首字|TTFT/i.test(pillText);

    let toolActive = pillToolHint;
    let thinkingActive = pillThinkingHint || relayActivePhase === 'start';
    let waitingActive = false;

    if (generating) {
      const toolNodes = document.querySelectorAll('[data-testid="tool-group-collapsible"], [data-testid="worked-for-collapsible"]');
      const lastTool = toolNodes.length ? toolNodes[toolNodes.length - 1] : null;
      if (lastTool) {
        const txt = (lastTool.textContent || '').slice(0, 140);
        if (/Running|Executing|Searching|Reading|Writing|正在运行|正在执行|正在读取|正在搜索/i.test(txt) || lastTool.querySelector('[class*="animate-spin"], [role="progressbar"]')) {
          toolActive = true;
        }
      }
      if (relayActivePhase === 'delta' && relayLastDeltaAt > 0 && Date.now() - relayLastDeltaAt > 1800) {
        toolActive = true;
      }
    }

    const buttons = document.querySelectorAll('main button, [data-testid="conversation-view"] button');
    for (let i = buttons.length - 1; i >= Math.max(0, buttons.length - 24); i--) {
      const btn = buttons[i];
      if (btn.closest('#agy-suite-backdrop, #agy-gemini-pet-root, #agy-gemini-pet-menu')) continue;
      const txt = (btn.textContent || '').trim();
      if (/^(Proceed|Continue|Approve|Allow once|继续执行|允许|批准)$/i.test(txt) && btn.offsetParent !== null) {
        waitingActive = true;
        break;
      }
    }

    let errorSig = '';
    const alerts = document.querySelectorAll('[role="alert"]');
    for (let i = alerts.length - 1; i >= 0; i--) {
      const el = alerts[i];
      if (isOwnNode(el) || el.closest('#agy-suite-backdrop, #agy-suite-center')) continue;
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt && el.offsetParent !== null) {
        errorSig = txt.slice(0, 80);
        break;
      }
    }

    return { generating, toolActive, thinkingActive, waitingActive, errorSig };
  }

  function syncWithAntigravity() {
    if (disposed || !prefs.autoReact || drag.active || throwState) return;
    if (window.__agySuiteSettings?.geminiPet === false) {
      window.__agyGeminiPetCleanup?.();
      return;
    }

    if (prefs.positionMode === 'composer' && !prefs.tucked) {
      scheduleLayoutSync();
    }

    const snap = detectAntigravityState();
    const wasGenerating = state.generating;
    state.generating = snap.generating;
    state.activeTool = snap.toolActive;

    if (snap.errorSig && (snap.errorSig !== state.lastErrorSig || Date.now() - state.lastErrorAt > 20000)) {
      state.lastErrorSig = snap.errorSig;
      state.lastErrorAt = Date.now();
      if (!prefs.tucked) setMood('dizzy', { lockMs: 4000 });
      return;
    }

    if (wasGenerating && !snap.generating) {
      state.manualLockUntil = 0;
      const wasManuallyCancelled = Date.now() - state.manualCancelAt < 1800;
      if (!wasManuallyCancelled && !prefs.tucked && state.mood !== 'dizzy') {
        setMood('cheer');
      } else if (['typing', 'reading', 'tool', 'waiting'].includes(state.mood)) {
        setMood(prefs.tucked ? 'peek' : 'idle', { silent: true });
      }
      return;
    }

    if (Date.now() < state.manualLockUntil && !snap.generating) return;

    if (snap.waitingActive && !prefs.tucked) {
      if (state.mood !== 'waiting') setMood('waiting');
      return;
    }

    if (snap.generating) {
      state.manualLockUntil = 0;
      if (prefs.tucked) return;
      if (snap.toolActive) {
        if (state.mood !== 'tool') setMood('tool');
      } else if (snap.thinkingActive) {
        if (state.mood !== 'reading') setMood('reading');
      } else {
        if (state.mood !== 'typing') setMood('typing');
      }
      return;
    }

    if (state.mood === 'waiting' && !snap.waitingActive) {
      setMood(prefs.tucked ? 'peek' : 'idle', { silent: true });
    }
  }

  function scheduleDomSync() {
    if (disposed || domScanScheduled) return;
    domScanScheduled = true;
    domScanTimer = safeSetTimeout(() => {
      domScanScheduled = false;
      domScanTimer = null;
      syncWithAntigravity();
    }, 180);
  }

  function onRelayStream(e) {
    if (disposed || !prefs.autoReact) return;
    const d = e?.detail;
    if (!d) return;
    const phase = d.phase;
    if (phase === 'start') {
      relayActivePhase = 'start';
      relayLastDeltaAt = Date.now();
      state.generating = true;
      if (!prefs.tucked) setMood('reading');
    } else if (phase === 'delta') {
      relayActivePhase = 'delta';
      relayLastDeltaAt = Date.now();
      state.generating = true;
      if (!prefs.tucked) {
        if (d.kind === 'thinking') {
          if (state.mood !== 'reading') setMood('reading');
        } else if (d.kind === 'tool') {
          state.activeTool = true;
          if (state.mood !== 'tool') setMood('tool');
        } else {
          state.activeTool = false;
          if (state.mood !== 'typing') setMood('typing');
        }
      }
    } else if (phase === 'done') {
      relayActivePhase = null;
      state.generating = false;
      state.activeTool = false;
      if (!prefs.tucked) setMood('cheer');
    } else if (phase === 'abort') {
      relayActivePhase = null;
      state.generating = false;
      state.activeTool = false;
      state.manualCancelAt = Date.now();
      if (!prefs.tucked) setMood('idle', { text: t('已停下来休息啦～', 'Paused and resting~'), bubbleMs: 2200 });
    } else if (phase === 'error') {
      relayActivePhase = null;
      state.generating = false;
      state.activeTool = false;
      if (!prefs.tucked) setMood('dizzy', { lockMs: 4000 });
    }
  }

  function onGlobalClick(e) {
    const cancelBtn = e.target?.closest?.('button[data-testid="input-cancel-button"], button[data-tooltip-id="input-send-button-cancel-tooltip"]');
    if (cancelBtn) state.manualCancelAt = Date.now();
  }

  // ---- Rich Right-Click / Quick Menu (Actions + Festivals + Size + Docking) ----
  function closeMenu() {
    if (menuCloseFn) {
      const fn = menuCloseFn;
      menuCloseFn = null;
      fn();
    }
    state.menuOpen = false;
    repositionBubble();
  }

  function renderMenu() {
    if (!menuEl) return;
    menuEl.replaceChildren();

    const header = document.createElement('div');
    header.className = 'gp-m-header';
    const title = document.createElement('span');
    title.className = 'gp-m-title';
    title.textContent = t('✦ Gemini 娘桌面宠物', '✦ Gemini Companion Pet');
    const aff = document.createElement('span');
    aff.className = 'gp-m-affinity';
    aff.textContent = `♥ ${prefs.affinity || 0}`;
    header.append(title, aff);
    menuEl.appendChild(header);

    // 1. Quick Interactions
    const secInteract = document.createElement('div');
    secInteract.className = 'gp-m-sec';
    secInteract.textContent = t('趣味互动', 'INTERACT');
    menuEl.appendChild(secInteract);

    const quickItems = [
      ['♥', t('摸头呼噜冒爱心', 'Head Pat Blush'), () => playAction('pat')],
      ['🐟', t('投喂星光小鱼干', 'Feed Starlight Snack'), () => playAction('feed')],
      ['🧶', t('玩极光毛线球', 'Play Aurora Yarn'), () => playAction('yarn')],
      ['☕', t('端一杯热咖啡陪伴', 'Cozy Coffee Break'), () => playAction('coffee')]
    ];
    for (const [icon, label, fn] of quickItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gp-m-item';
      btn.textContent = `${icon} ${label}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeMenu();
        fn();
      });
      menuEl.appendChild(btn);
    }

    // 2. Festival & Special Scene Themes
    const sepFest = document.createElement('div');
    sepFest.className = 'gp-m-sep';
    menuEl.appendChild(sepFest);

    const secFest = document.createElement('div');
    secFest.className = 'gp-m-sec';
    secFest.textContent = t('节日与限定装扮', 'FESTIVALS & THEMES');
    menuEl.appendChild(secFest);

    const festGrid = document.createElement('div');
    festGrid.className = 'gp-m-grid';
    const festChoices = [
      ['auto', '🗓', '自动感知', 'Auto Date'],
      ['none', '✦', '星空日常', 'Default'],
      ['spring', '🏮', '春节灯笼', 'New Year'],
      ['christmas', '🎄', '圣诞飘雪', 'Christmas'],
      ['midautumn', '🥮', '中秋望月', 'Mid-Autumn'],
      ['halloween', '🎃', '万圣魔女', 'Halloween'],
      ['birthday', '🎂', '生日庆典', 'Birthday'],
      ['latenight', '☕', '深夜暖灯', 'Late Night']
    ];
    for (const [id, icon, zh, en] of festChoices) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'gp-m-chip';
      chip.dataset.active = String(prefs.festivalMode === id);
      chip.textContent = `${icon} ${t(zh, en)}`;
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        setFestival(id);
      });
      festGrid.appendChild(chip);
    }
    menuEl.appendChild(festGrid);

    // 3. Action & Mood Showcase
    const sepAct = document.createElement('div');
    sepAct.className = 'gp-m-sep';
    menuEl.appendChild(sepAct);

    const secMoods = document.createElement('div');
    secMoods.className = 'gp-m-sec';
    secMoods.textContent = t('动作点播预览', 'ACTIONS & MOODS');
    menuEl.appendChild(secMoods);

    const grid = document.createElement('div');
    grid.className = 'gp-m-grid';
    const moodChoices = [
      ['idle', '✦', '待机', 'Idle'],
      ['wave', '👋', '元气招手', 'Wave'],
      ['stretch', '〰', '伸懒腰', 'Stretch'],
      ['sleep', '💤', '打盹', 'Nap'],
      ['curious', '👀', '好奇歪头', 'Curious'],
      ['typing', '⌨', '敲键盘', 'Typing'],
      ['reading', '📖', '阅读思考', 'Reading'],
      ['tool', '⚙', '护目修齿轮', 'Tools'],
      ['cheer', '✨', '撒星欢呼', 'Cheer'],
      ['waiting', '🪧', '等确认', 'Waiting'],
      ['dizzy', '💫', '委屈晕乎', 'Dizzy'],
      ['roam', '🐾', '散步溜达', 'Stroll']
    ];
    for (const [id, icon, zh, en] of moodChoices) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'gp-m-chip';
      chip.dataset.active = String(state.mood === id);
      chip.textContent = `${icon} ${t(zh, en)}`;
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        closeMenu();
        if (id === 'roam') playAction('roam');
        else setMood(id, { lockMs: 5000, forceBubble: !prefs.muted });
      });
      grid.appendChild(chip);
    }
    menuEl.appendChild(grid);

    // 4. Size Presets
    const sepSize = document.createElement('div');
    sepSize.className = 'gp-m-sep';
    menuEl.appendChild(sepSize);

    const secScale = document.createElement('div');
    secScale.className = 'gp-m-sec';
    secScale.textContent = t('宠物大小', 'SIZE');
    menuEl.appendChild(secScale);

    const pills = document.createElement('div');
    pills.className = 'gp-m-pills';
    for (const [preset, zh, en] of [['small', '小号', 'Small'], ['medium', '标准', 'Medium'], ['large', '大号', 'Large']]) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'gp-m-pill';
      pBtn.dataset.active = String(prefs.scalePreset === preset);
      pBtn.textContent = t(zh, en);
      pBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setScale(preset);
        renderMenu();
      });
      pills.appendChild(pBtn);
    }
    menuEl.appendChild(pills);

    // 5. Preferences & Docking
    const sepOpts = document.createElement('div');
    sepOpts.className = 'gp-m-sep';
    menuEl.appendChild(sepOpts);

    const toggles = [
      [prefs.muted ? '🔇' : '💬', t('静音气泡', 'Mute Bubbles'), prefs.muted, () => setMuted(!prefs.muted)],
      ['🌙', t('安静陪伴模式', 'Quiet Companion'), prefs.quietMode, () => setQuietMode(!prefs.quietMode)],
      ['📌', t('原地固定不乱走', 'Stay in Place'), prefs.fixedMode, () => setFixedMode(!prefs.fixedMode)],
      ['⚡', t('跟随对话自动联动', 'Auto-Sync Status'), prefs.autoReact, () => setAutoReact(!prefs.autoReact)]
    ];
    for (const [icon, label, checked, fn] of toggles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gp-m-item';
      const left = document.createElement('span');
      left.textContent = `${icon} ${label}`;
      const right = document.createElement('span');
      right.className = 'gp-m-check';
      right.textContent = checked ? '✓' : '';
      btn.append(left, right);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
        renderMenu();
      });
      menuEl.appendChild(btn);
    }

    const sepUtil = document.createElement('div');
    sepUtil.className = 'gp-m-sep';
    menuEl.appendChild(sepUtil);

    const utilItems = [
      ['⌖', t('回正到输入框右上方', 'Dock Above Chat Input'), () => { closeMenu(); resetPosition(); }],
      [prefs.tucked ? '⇤' : '⇥', prefs.tucked ? t('从边缘唤出', 'Pop Out from Edge') : t('贴边躲藏收起', 'Tuck to Edge'), () => { closeMenu(); setTucked(!prefs.tucked); }]
    ];
    for (const [icon, label, fn] of utilItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gp-m-item';
      btn.textContent = `${icon} ${label}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
      menuEl.appendChild(btn);
    }
  }

  function openMenu(x, y) {
    closeMenu();
    const el = document.createElement('div');
    el.id = 'agy-gemini-pet-menu';
    el.setAttribute(SKIP_I18N_ATTR, 'true');
    el.setAttribute('role', 'menu');
    menuEl = el;
    state.menuOpen = true;
    renderMenu();
    (document.body || document.documentElement).appendChild(el);

    const w = el.offsetWidth || 244;
    const h = el.offsetHeight || 420;
    const vx = Math.max(320, window.innerWidth || 1024);
    const vy = Math.max(240, window.innerHeight || 768);
    const r = root.getBoundingClientRect();
    const petCenterX = r.left + r.width / 2;
    // Dodge the pet rectangle cleanly so live outfit & action previews are never obscured!
    const preferLeft = petCenterX >= vx / 2;
    let left;
    if (preferLeft) {
      left = r.left - w - 12;
      if (left < 8 && r.right + 12 + w <= vx - 8) left = r.right + 12;
    } else {
      left = r.right + 12;
      if (left + w > vx - 8 && r.left - w - 12 >= 8) left = r.left - w - 12;
    }
    left = clamp(left, 8, Math.max(8, vx - w - 8));
    const preferredTop = Number.isFinite(y) ? Math.min(y, r.top + r.height - h) : (r.top + r.height / 2 - h / 2);
    const top = clamp(preferredTop, 8, Math.max(8, vy - h - 8));
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
    repositionBubble();

    const HIGHER_OVERLAY_SELECTOR = [
      '#agy-command-palette-backdrop',
      '#agy-suite-backdrop',
      '#agy-suite-center',
      '#agy-mermaid-lightbox',
      '.agy-ms-image-preview-overlay',
      '#agy-reverse-proxy-backdrop',
      '#agy-token-stats-backdrop',
      '#agy-history-backdrop',
      '#agy-context-health-backdrop',
      '#agy-notifier-backdrop',
      '#agy-network-doctor-backdrop',
      '#agy-prompt-vault-backdrop',
      '#agy-pinboard-backdrop',
      '#agy-account-menu',
      '#agy-token-speed-popover',
      '#agy-outline-drawer',
      '.agy-ms-modal-backdrop',
      '[role="dialog"][aria-modal="true"]'
    ].join(', ');

    const isVisibleOverlay = (node) => {
      if (!node || node === el || node === root || node === particleLayer) return false;
      if (node.getAttribute?.('role') === 'status') return false;
      try {
        const cs = window.getComputedStyle(node);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0;
      } catch {
        return true;
      }
    };

    const hasHigherOverlay = () => {
      try {
        for (const node of document.querySelectorAll(HIGHER_OVERLAY_SELECTOR)) {
          if (isVisibleOverlay(node)) return true;
        }
        const bodyChildren = document.body?.children || [];
        for (let i = 0; i < bodyChildren.length; i++) {
          const child = bodyChildren[i];
          if (!isVisibleOverlay(child)) continue;
          const cs = window.getComputedStyle(child);
          const zi = parseInt(cs.zIndex, 10);
          if (Number.isFinite(zi) && zi >= 9950 && cs.pointerEvents !== 'none') {
            return true;
          }
        }
      } catch {}
      return false;
    };

    const onDocMouseDown = (ev) => {
      if (!el.contains(ev.target)) closeMenu();
    };
    const onDocKeyDown = (ev) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented || !state.menuOpen || !menuEl) return;
      if (hasHigherOverlay()) return;
      ev.preventDefault();
      ev.stopPropagation();
      closeMenu();
    };
    document.addEventListener('mousedown', onDocMouseDown, true);
    document.addEventListener('keydown', onDocKeyDown, false);
    menuCloseFn = () => {
      document.removeEventListener('mousedown', onDocMouseDown, true);
      document.removeEventListener('keydown', onDocKeyDown, false);
      el.remove();
      if (menuEl === el) menuEl = null;
    };
  }

  // ---- Preference Setters ----
  function setScale(input) {
    if (typeof input === 'string' && SCALE_PRESETS[input]) {
      prefs.scalePreset = input;
      prefs.scale = SCALE_PRESETS[input];
    } else if (typeof input === 'number' && Number.isFinite(input)) {
      prefs.scale = clamp(input, 0.65, 1.45);
      prefs.scalePreset = prefs.scale <= 0.85 ? 'small' : prefs.scale >= 1.15 ? 'large' : 'medium';
    }
    savePrefs();
    syncDockedLayout();
  }

  function setMuted(val) {
    prefs.muted = Boolean(val);
    savePrefs();
    if (prefs.muted) clearBubble();
    else say(t('气泡提示已开启 ✦', 'Speech bubbles enabled ✦'), { durationMs: 2200 });
  }

  function setQuietMode(val) {
    prefs.quietMode = Boolean(val);
    savePrefs();
    if (prefs.quietMode) {
      clearBubble();
      if (state.mood === 'roam') stopAllMotion();
    } else {
      say(t('恢复元气陪伴模式 ✦', 'Lively companion mode restored ✦'), { durationMs: 2400 });
    }
  }

  function setFixedMode(val) {
    prefs.fixedMode = Boolean(val);
    savePrefs();
    if (prefs.fixedMode && state.mood === 'roam') {
      stopAllMotion();
      setMood('idle', { silent: true });
    }
  }

  function setAutoReact(val) {
    prefs.autoReact = Boolean(val);
    savePrefs();
    if (prefs.autoReact) syncWithAntigravity();
  }

  function refreshLocaleLabels() {
    root.setAttribute('aria-label', t('Gemini 娘桌面宠物', 'Gemini Companion Pet'));
    hit.setAttribute('aria-label', t('与 Gemini 娘互动（点击摸头、双击投喂、拖拽移动、右键动作与节日菜单）', 'Interact with Gemini-chan (click to pat, double-click to feed, drag to move, right-click for actions & festivals)'));
    peekTag.textContent = t('点我出来 ✦', 'Pop out ✦');
    for (const btn of quickbar.querySelectorAll('.gp-qbtn')) {
      const label = t(btn.dataset.zhTitle, btn.dataset.enTitle);
      btn.title = label;
      btn.setAttribute('aria-label', label);
    }
    if (state.menuOpen) renderMenu();
  }

  function onSettingsUpdated() {
    if (disposed) return;
    if (window.__agySuiteSettings?.geminiPet === false) {
      window.__agyGeminiPetCleanup?.();
      return;
    }
    refreshLocaleLabels();
  }

  function onResize() {
    if (disposed) return;
    scheduleLayoutSync();
    if (state.menuOpen) closeMenu();
  }

  function onRootEnter() {
    safeClearTimeout(hoverLeaveTimer);
    root.dataset.hovered = 'true';
  }

  function onRootLeave() {
    safeClearTimeout(hoverLeaveTimer);
    hoverLeaveTimer = safeSetTimeout(() => {
      root.dataset.hovered = 'false';
    }, 200);
  }

  // ---- Wire Events & Observer ----
  hit.addEventListener('pointerdown', onHitPointerDown);
  hit.addEventListener('pointermove', onHitPointerMove);
  hit.addEventListener('pointerup', (e) => finishDrag(e, false));
  hit.addEventListener('pointercancel', (e) => finishDrag(e, true));
  hit.addEventListener('dblclick', onHitDblClick);
  hit.addEventListener('contextmenu', onHitContextMenu);
  hit.addEventListener('keydown', onHitKeyDown);
  root.addEventListener('pointerenter', onRootEnter);
  root.addEventListener('pointerleave', onRootLeave);

  window.addEventListener('pointermove', onGlobalPointerMove, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('scroll', scheduleLayoutSync, { passive: true, capture: true });
  window.addEventListener('click', onGlobalClick, true);
  window.addEventListener('agy-token-stream', onRelayStream);
  window.addEventListener('agy-suite-settings-updated', onSettingsUpdated);

  const observer = new MutationObserver((mutations) => {
    if (disposed) return;
    for (const m of mutations) {
      if (isOwnNode(m.target)) continue;
      if (m.target?.closest?.('#agy-suite-backdrop, #agy-command-palette-backdrop, #agy-prompt-vault-backdrop')) continue;
      if (prefs.positionMode === 'composer' && !prefs.tucked) scheduleLayoutSync();
      if (prefs.autoReact) scheduleDomSync();
      break;
    }
  });
  observer.observe(document.body || document.documentElement, { childList: true, subtree: true });

  // ---- Bootstrap ----
  syncDockedLayout();
  scheduleBlink();
  scheduleEarTwitch();
  scheduleIdleLife();
  syncWithAntigravity();

  if (!prefs.tucked && !prefs.muted && !prefs.quietMode) {
    safeSetTimeout(() => {
      if (state.mood === 'idle') {
        const festDef = FESTIVALS[activeFestival];
        const msg = activeFestival !== 'none' && festDef
          ? t(festDef.greetingZh, festDef.greetingEn)
          : t('Gemini 娘在输入框右上方就位！右键点播 18 种动作与节日装扮 ✦', 'Gemini-chan perched above the chat box! Right-click for 18 actions & festivals ✦');
        say(msg, { durationMs: 3600 });
      }
    }, 600);
  }

  // ---- Public API ----
  window.__agyGeminiPet = {
    version: VERSION,
    setMood,
    playAction,
    setFestival,
    cycleFestival,
    detectAutoFestival,
    say,
    clearBubble,
    setScale,
    setMuted,
    setQuietMode,
    setFixedMode,
    setAutoReact,
    setTucked,
    setFacing,
    setPosition: (x, y) => writePosition(x, y, true),
    dockToComposer: resetPosition,
    resetPosition,
    openMenu,
    closeMenu,
    refresh: () => {
      syncDockedLayout();
      syncWithAntigravity();
    },
    getActions: () => Object.entries(ACTIONS).map(([id, def]) => ({
      id,
      category: def.category,
      label: t(def.zh, def.en),
      zh: def.zh,
      en: def.en,
      loop: def.loop
    })),
    getFestivals: () => Object.values(FESTIVALS).map((f) => ({
      id: f.id,
      icon: f.icon,
      label: t(f.zh, f.en),
      zh: f.zh,
      en: f.en
    })),
    getState: () => {
      const { width, height } = getPetSize();
      return {
        version: VERSION,
        displayName: t('Gemini 娘桌面宠物', 'Gemini Companion Pet'),
        mood: state.mood,
        previousMood: state.previousMood,
        festivalMode: prefs.festivalMode,
        activeFestival,
        facing: state.facing,
        scale: prefs.scale,
        scalePreset: prefs.scalePreset,
        widthPx: width,
        heightPx: height,
        positionMode: prefs.positionMode,
        dockedToComposer: state.dockedToComposer,
        x: Math.round(state.x),
        y: Math.round(state.y),
        tucked: Boolean(prefs.tucked),
        dockSide: prefs.dockSide,
        muted: Boolean(prefs.muted),
        quietMode: Boolean(prefs.quietMode),
        fixedMode: Boolean(prefs.fixedMode),
        autoReact: Boolean(prefs.autoReact),
        affinity: prefs.affinity || 0,
        pats: prefs.pats || 0,
        feeds: prefs.feeds || 0,
        bubbleText: state.bubbleText,
        bubbleVisible: state.bubbleVisible,
        menuOpen: state.menuOpen,
        generating: state.generating,
        activeTool: state.activeTool,
        availableActions: Object.keys(ACTIONS),
        availableFestivals: Object.keys(FESTIVALS)
      };
    },
    destroy: () => window.__agyGeminiPetCleanup?.()
  };

  window.__agyGeminiPetCleanup = () => {
    if (disposed) return;
    disposed = true;
    for (const id of timeouts) window.clearTimeout(id);
    timeouts.clear();
    for (const id of intervals) window.clearInterval(id);
    intervals.clear();
    for (const id of rafIds) window.cancelAnimationFrame(id);
    rafIds.clear();
    stateRevertTimer = null;
    bubbleTimer = null;
    blinkTimer = null;
    earTimer = null;
    idleBehaviorTimer = null;
    domScanTimer = null;
    layoutRaf = null;
    eyeMoveRaf = null;
    roamRaf = null;
    dragFollowRaf = null;
    throwRaf = null;
    squashRaf = null;
    hoverLeaveTimer = null;
    longPressTimer = null;
    if (composerResizeObserver) {
      try { composerResizeObserver.disconnect(); } catch {}
      composerResizeObserver = null;
    }
    observedComposerEl = null;
    try { observer.disconnect(); } catch {}
    window.removeEventListener('pointermove', onGlobalPointerMove);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', scheduleLayoutSync, true);
    window.removeEventListener('click', onGlobalClick, true);
    window.removeEventListener('agy-token-stream', onRelayStream);
    window.removeEventListener('agy-suite-settings-updated', onSettingsUpdated);
    closeMenu();
    root.remove();
    particleLayer.remove();
    style.remove();
    delete window.__agyGeminiPet;
  };
})();
