(() => {
  window.__agyGeminiPetCleanup?.();

  const SKIP_I18N_ATTR = 'data-ag-localization-skip';
  const STORAGE_KEY = '__agy_gemini_pet_v3__';
  const LEGACY_STORAGE_KEY = '__agy_gemini_pet_v2__';
  const VERSION = '3.0.0';
  const LOOPBACK_API = 'http://127.0.0.1:19823';

  // 默认精致紧凑尺寸（96px，贴合聊天输入框右上角不遮挡正文；支持 64-180px 自由缩放）
  const MIN_SIZE_PX = 64;
  const MAX_SIZE_PX = 180;
  const DEFAULT_SIZE_PX = 96;
  const SIZE_PRESETS = {
    mini: 72,
    compact: 96,
    standard: 122,
    large: 152,
  };

  // 物理参数（融合 dsh-pet 临界阻尼拖拽抛掷 + antigravity-pet 慢拖停驻/快拖甩抛与 Q 弹挤压）
  const THROW_SPEED_THRESHOLD = 460;
  const MAX_THROW_SPEED = 2400;
  const GRAVITY = 1550;
  const RESTITUTION = 0.56;
  const GROUND_FRICTION = 0.92;
  const MAX_STEP_DT = 0.05;
  const FEET_RATIO = 490 / 512; // 全部 512x512 立绘统一鞋底基线 y=490

  // 默认随机自主动作池（用户可在面板中逐项勾选/取消）
  const DEFAULT_RANDOM_POOL = {
    eat_token: true,
    walk: true,
    toast: true,
    bonk: true,
    sign_qu: true,
    sleep: true,
    happy: true,
    think: true,
    festival: true,
    wu_palm: false, // 终极彩蛋默认不自动随机触发，避免打扰；支持 5 连戳 / 手动勾选 / 点播
  };

  const DEFAULT_PREFS = {
    version: 3,
    sizePx: DEFAULT_SIZE_PX,
    scalePreset: 'compact',
    positionMode: 'composer', // 'composer' | 'free'
    composerOffsetRight: null, // null = 自动按 512x512 立绘透明留白补偿贴紧输入框最右上角；支持沿顶边拖拽微调
    rx: null,
    ry: null,
    facing: 1, // 1 = 默认面向, -1 = 镜像
    useWebm: true,
    showBubbles: true, // false = 零文字气泡模式（动作、工具道具与节日装扮照常演绎，彻底不弹文字框不挡内容）
    soundEnabled: true,
    soundVolume: 0.32,
    dndMode: false,
    quietMode: false,
    autoReact: true,
    randomEnabled: true,
    roamEnabled: true,
    fixedMode: false,
    randomIntervalSec: 48,
    randomPool: { ...DEFAULT_RANDOM_POOL },
    festivalMode: 'auto',
    bubbleOpacity: 0.86,
    tucked: false,
    dockSide: 'right',
    affinity: 0,
    pats: 0,
    feeds: 0,
    todos: [],
  };

  // ---- 节日与时段装扮注册表（支持公历 + 零依赖 ICU 中国农历自动感知 + 手动一键预览） ----
  const FESTIVALS = {
    none: {
      id: 'none',
      icon: '✦',
      zh: '星空日常装',
      en: 'Starlight Daily',
      greetingZh: '换回经典粉金异瞳星空装啦，闪闪发光 ✦',
      greetingEn: 'Back in classic starlight idol outfit ✦',
      randomLinesZh: ['星光发卡闪闪发亮，今天也要写出零 Bug 好代码喵 ✦', '异瞳星辰蓄能完毕，随时听候主人差遣~'],
      randomLinesEn: ['Starlight hairpin gleaming—ready for zero-bug code ✦', 'Heterochromia stars charged and ready!'],
    },
    spring: {
      id: 'spring',
      icon: '🏮',
      zh: '春节灯笼烟花',
      en: 'Lunar New Year',
      greetingZh: '新春快乐！挂起红灯笼、放星光烟花，祝主人代码零 Bug 🧧✨',
      greetingEn: 'Happy Lunar New Year! Red lanterns & starlight fireworks 🧧✨',
      randomLinesZh: ['咚咚锵~ 挂上小福灯笼，给主人放一朵星光小烟花 🏮✨', '新年发大财，免费额度涨不停喵 🧧'],
      randomLinesEn: ['Lighting red lanterns and tiny starlight fireworks 🏮✨', 'Wishing you endless quota & bug-free builds 🧧'],
    },
    christmas: {
      id: 'christmas',
      icon: '🎄',
      zh: '圣诞帽与飘雪',
      en: 'Christmas Snow',
      greetingZh: '圣诞快乐喵！戴上绒球圣诞帽，陪你看星光飘雪 ❄️🎄',
      greetingEn: 'Merry Christmas! Fluffy Santa hat & falling starlight snow ❄️🎄',
      randomLinesZh: ['下星光雪花啦~ 圣诞帽的绒球软乎乎的 ❄️🎄', '叮叮当！圣诞猫娘派送今日份零报错祝福 🎁'],
      randomLinesEn: ['Catching falling starlight snowflakes ❄️🎄', 'Jingle bells—Santa Gemini-chan delivers bug-free cheer 🎁'],
    },
    midautumn: {
      id: 'midautumn',
      icon: '🥮',
      zh: '中秋望月月饼',
      en: 'Mid-Autumn Moon',
      greetingZh: '中秋团圆夜！一起赏满月、分一块星光流心月饼吧 🌕🥮',
      greetingEn: 'Happy Mid-Autumn! Full moon & starlight mooncake 🌕🥮',
      randomLinesZh: ['今晚月亮好圆，要不要一起啃星光莲蓉月饼喵 🌕🥮', '桂花飘香，猫娘在月光下陪主人写代码~'],
      randomLinesEn: ['Admiring the glowing full moon with golden mooncakes 🌕🥮', 'Sweet osmanthus breeze under the autumn moon~'],
    },
    halloween: {
      id: 'halloween',
      icon: '🎃',
      zh: '万圣魔女南瓜',
      en: 'Halloween Witch',
      greetingZh: '不给 Token 就捣蛋！星空小魔女带着南瓜灯与萌幽灵来啦 🎃👻',
      greetingEn: 'Trick or Token! Starry witch hat & floating pumpkin ready 🎃👻',
      randomLinesZh: ['Boo! 不给小鱼干和 Token 就要施展星空恶作剧喵 🎃👻', '小幽灵帮我一起巡逻 Bug，吓跑所有报错！'],
      randomLinesEn: ['Boo! Trick or Token—casting starry anti-bug spells 🎃👻', 'Tiny ghost buddy scaring runtime bugs away!'],
    },
    dragonboat: {
      id: 'dragonboat',
      icon: '🐉',
      zh: '端午粽香竹叶',
      en: 'Dragon Boat',
      greetingZh: '端午安康！翠竹飘香，要不要来一口星光甜咸双拼粽喵 🐉🎋',
      greetingEn: 'Happy Dragon Boat Festival! Fragrant bamboo leaves & zongzi 🐉🎋',
      randomLinesZh: ['剥一颗热腾腾的星光粽子，主人是甜党还是咸党喵 🎋', '端午安康，愿你的工程如龙舟般顺风破浪 🐉'],
      randomLinesEn: ['Unwrapping a warm starlight zongzi 🎋', 'Smooth sailing like a dragon boat through every build 🐉'],
    },
    valentine: {
      id: 'valentine',
      icon: '💖',
      zh: '情人节 / 七夕心动',
      en: 'Valentine / Qixi',
      greetingZh: '粉金星河亮起心动信号！送你一颗亲手折的星光爱心 💖✨',
      greetingEn: 'Pink-gold stardust glowing—sending you a starry heart 💖✨',
      randomLinesZh: ['哔哔~ 心动信号满格！主人今天也要被猫娘温柔守护 💖', '折一颗星光纸鹤放进输入框，祝你心情甜甜的 ✨'],
      randomLinesEn: ['Starlight heart signal at 100%! Watching over you 💖', 'Dropping pink-gold sparkles into your workspace ✨'],
    },
    birthday: {
      id: 'birthday',
      icon: '🎂',
      zh: '生日庆典蛋糕',
      en: 'Celebration Cake',
      greetingZh: '庆典时刻！戴上闪亮小王冠，切开草莓星光蛋糕一起庆祝吧 🎂🎉',
      greetingEn: 'Celebration time! Party crown & starlight strawberry cake 🎂🎉',
      randomLinesZh: ['吹蜡烛许个愿：永远 0 报错、100% 缓存命中 🎂🎉', '拉响星光礼花，给认真努力的主人颁奖！'],
      randomLinesEn: ['Making a birthday wish: zero bugs & 100% cache hits 🎂🎉', 'Popping starlight confetti for your awesome work!'],
    },
    latenight: {
      id: 'latenight',
      icon: '☕',
      zh: '深夜暖灯咖啡',
      en: 'Late-Night Lamp',
      greetingZh: '夜深啦，点一盏护眼暖灯端杯热拿铁陪你，忙完早点休息哦 ☕🌙',
      greetingEn: 'Late night shift! Warm lamp & hot latte—remember to rest ☕🌙',
      randomLinesZh: ['已经很晚啦，喝口暖呼呼的星光拿铁，写完这段就去睡吧 ☕🌙', '暖灯柔柔亮着，猫娘静静守在输入框旁陪你熬夜~'],
      randomLinesEn: ['Sipping warm starlight latte—take a break soon ☕🌙', 'Soft warm desk lamp on while keeping you company~'],
    },
  };

  // ---- 全套 22 种动作定义（覆盖 oliverpan0755/antigravity-pet 全动作 + 扩展互动与节日彩蛋） ----
  const ACTIONS = {
    idle: {
      id: 'idle', sprite: 'idle', webm: 'idle', animClass: 'anim-idle',
      zh: '日常待机', en: 'Idle', icon: '✦', randomEligible: false,
      linesZh: ['今天也要一起写代码吗喵？', '检测到主人正在摸鱼……才怪，我在认真待机！', '把鼠标点我两下可以摸摸头哦~', '呼呼~ 要不要炫点 Token 补充能量？'],
      linesEn: ['Ready to code together today? ✦', 'Standing by above your composer~', 'Click me gently for headpats!'],
    },
    think: {
      id: 'think', sprite: 'think', webm: 'think', animClass: 'anim-think',
      zh: '托腮思考', en: 'Thinking', icon: '🧠', randomEligible: true, durationMs: 4600,
      descZh: '举起星光全息面板托腮推演逻辑', descEn: 'Pondering with a holographic starlight panel',
      linesZh: ['大脑超频运转中…别催我呀！', '正在翻阅星光上下文面板，马上给你答案！', '喵呜…这个架构让我再推演一下…'],
      linesEn: ['Overclocking starlight brain…', 'Inspecting context panel carefully…'],
    },
    wait: {
      id: 'wait', sprite: 'wait', webm: 'wait', animClass: 'anim-wait',
      zh: '举牌等确认', en: 'Waiting Approval', icon: '❗', randomEligible: false, sound: 'alert', durationMs: 5200,
      linesZh: ['主人！这边有操作等你确认啦！', '举牌提醒：快去点一下允许或回复问题呀！', '卡在确认步骤了喵，主人快看 Antigravity！'],
      linesEn: ['Heads up! Action awaiting your approval!', 'Holding up the !? sign—needs your input!'],
    },
    happy: {
      id: 'happy', sprite: 'happy', webm: 'happy', animClass: 'anim-wait',
      zh: '开心欢呼', en: 'Happy Cheer', icon: '🌟', randomEligible: true, sound: 'nya', durationMs: 3600,
      descZh: '双手举高高眯眼大笑并撒落星光', descEn: 'Cheerful jump with sparkling stars',
      linesZh: ['搞定啦！快夸夸我喵！✨', '耶！又一次零失误通关！', '任务完成~ 奖励自己一顿星光大餐！'],
      linesEn: ['All done! Praise me nya~ ✨', 'Yay! Another clean run!'],
    },
    angry: {
      id: 'angry', sprite: 'angry', webm: 'angry', animClass: 'anim-angry',
      zh: '炸毛哈气', en: 'Hiss Angry', icon: '💢', randomEligible: false, sound: 'hiss', durationMs: 3000,
      linesZh: ['哈——！不要乱戳猫耳啦！', '再戳我就咬你袖子了喵！！', '不许欺负粉金异瞳小猫咪！💢'],
      linesEn: ['Hiss—! Hands off the cat ears!', 'Poke again and I might unleash the palm! 💢'],
    },
    drag: {
      id: 'drag', sprite: 'drag', webm: 'drag', animClass: '',
      zh: '拎起晃动', en: 'Being Dragged', icon: '🖐️', randomEligible: false,
      linesZh: ['呜哇！被拎起来了！快放我下去！', '救命——失重了失重了！', '衣领要被拉长了啦 QAQ'],
      linesEn: ['Whoa! Floating in zero gravity!', 'Put me down gently please~'],
    },
    sleep: {
      id: 'sleep', sprite: 'sleep', webm: 'sleep', animClass: 'anim-sleep',
      zh: '蜷缩打盹', en: 'Cozy Nap', icon: '💤', randomEligible: true, durationMs: 6500,
      descZh: '卷起渐变大猫尾在角落呼呼小睡', descEn: 'Curled up napping on fluffy gradient tail',
      linesZh: ['Zzz… 梦里全是无限免费额度…', '呼噜呼噜… 吐司鞋垫好软…', 'Zzz… 再打个五分钟小盹…'],
      linesEn: ['Zzz… dreaming of infinite quota…', 'Purr… cozy catnap mode…'],
    },
    bonk: {
      id: 'bonk', sprite: 'bonk', webm: 'bonk', animClass: 'anim-angry',
      zh: '金锤 BONK', en: 'Golden BONK', icon: '🔨', randomEligible: true, sound: 'bonk', durationMs: 4200,
      descZh: '社区名场面：天降黄金小锤子 BONK 敲头', descEn: 'Classic golden hammer BONK meme scene',
      linesZh: ['呜哇！谁拿金锤子 BONK 我头！！', '好痛喵…脑袋要冒烟了…', '不许敲猫娘头，会变笨发动智障危机的！'],
      linesEn: ['BONK! Who swung the golden hammer?!', 'Ow—stars spinning around my ears!'],
    },
    eat_token: {
      id: 'eat_token', sprite: 'eat_token', webm: 'eat_token', animClass: 'anim-eat',
      zh: '狂炫 Token', en: 'Munch Tokens', icon: '⭐', randomEligible: true, sound: 'nom', durationMs: 5200,
      descZh: '24fps 透明动画：捧着星光 Token 咔哧咔哧炫', descEn: '24fps transparent WebM munching glowing starlight tokens',
      linesZh: ['咔哧咔哧~ 今天的 Token 好香喵！✨', '正在狂炫星光上下文大餐，勿扰！', '嚼嚼嚼…再来十万 Token 也能吃下！'],
      linesEn: ['Nom nom~ Crispy starlight tokens! ✨', 'Munching context snacks happily!'],
    },
    sign_qu: {
      id: 'sign_qu', sprite: 'sign_qu', webm: 'sign_qu', animClass: 'anim-wait',
      zh: '举「区」牌', en: 'Hold Qu Sign', icon: '🪧', randomEligible: true, durationMs: 4800,
      descZh: '社区热梗：举起大字牌发问「大师，这个凶是什么意思啊？」', descEn: 'Meme scene holding up the sign questioning buggy code',
      linesZh: ['大师，这个「凶」是什么意思啊？🐱', '举牌发问：这行报错到底是谁写的区代码！', '大师快帮我算一卦，今天能不能零 Bug！'],
      linesEn: ['Master, what does this ominous sign mean? 🐱', 'Asking politely who wrote this bug!'],
    },
    toast: {
      id: 'toast', sprite: 'toast', webm: 'toast', animClass: 'anim-wait',
      zh: '吐司鞋垫', en: 'Toast Insole', icon: '🍞', randomEligible: true, durationMs: 4800,
      descZh: '名场面整活：竖大拇指炫耀吐司面包鞋垫', descEn: 'Showing off soft breathable toast shoe insoles',
      linesZh: ['夏天的鞋垫，要软，还得吸汗——比如两片吐司！👍', '天才发明！写代码饿了还能直接拿出来啃！', '这波工业设计猫娘给自己打满分喵~'],
      linesEn: ['Soft & absorbent summer insoles: two slices of toast! 👍', 'Peak industrial design—snackable too!'],
    },
    walk: {
      id: 'walk', sprite: 'walk', webm: 'walk', animClass: '',
      zh: '反重力星辰滑行', en: 'Starlight Glide', icon: '🌌', randomEligible: true, durationMs: 4600,
      descZh: '脚底亮起紫金双星轨道环，拖着星河彩带优雅巡游', descEn: 'Anti-gravity orbit halo & twin starlight comet ribbons glide',
      linesZh: ['启动反重力星辰靴！在输入框上方巡逻一圈 🌌', '紫金轨道环就绪，拖着星河彩带滑行喵 ✨'],
      linesEn: ['Anti-gravity orbit halo engaged—starlight patrol! 🌌', 'Gliding smoothly on twin stardust ribbons ✨'],
    },
    wu_palm: {
      id: 'wu_palm', sprite: 'wu_palm', webm: 'wu_palm', animClass: 'anim-palm',
      zh: '老吴撼地掌', en: 'Earthshaker Palm', icon: '💥', randomEligible: true, sound: 'palm', durationMs: 4200,
      descZh: '五连戳终极奥义：金紫冲击波 + 震动重击（默认需手动勾选加入随机）', descEn: '5-poke ultimate shockwave strike (opt-in for random pool)',
      linesZh: ['哈——！！吃我一记【老吴撼地掌】！！💥', '叫你连戳五下！！老吴撼地掌——碎屏警告！！⚡', '猫娘发威了喵！！哈——！老吴撼地掌！！💢💥'],
      linesEn: ['HAA!! Feel the Earthshaker Palm shockwave!! 💥', '5-poke combo unleashed!! ⚡💥'],
    },
    festival: {
      id: 'festival', sprite: 'happy', webm: 'happy', animClass: 'anim-wait',
      zh: '节日专属彩蛋', en: 'Festival Special', icon: '🏮', randomEligible: true, sound: 'nya', durationMs: 5000,
      descZh: '按当前日历/手动节日触发专属装扮粒子与祝福台词', descEn: 'Plays active holiday props, particles & seasonal greeting',
      linesZh: ['星光节日彩蛋时间到！✨'],
      linesEn: ['Seasonal starlight surprise! ✨'],
    },
    pat: {
      id: 'pat', sprite: 'happy', webm: 'happy', animClass: 'anim-wait',
      zh: '摸头呼噜', en: 'Headpat Purr', icon: '♥', randomEligible: false, sound: 'nya', durationMs: 2600,
      linesZh: ['呼噜噜~ 最喜欢主人摸摸头了 ♥', '耳朵舒服得要晃起来啦 ✦'],
      linesEn: ['Purrr~ Loves gentle headpats ♥', 'Ears wiggling happily ✦'],
    },
    feed: {
      id: 'feed', sprite: 'eat_token', webm: 'eat_token', animClass: 'anim-eat',
      zh: '投喂星光零食', en: 'Feed Starlight Snack', icon: '🐟', randomEligible: false, sound: 'nom', durationMs: 4800,
      linesZh: ['啊呜！香脆星光小鱼干 + Token 双拼最棒啦 ✨', '谢谢投喂！猫娘能量满格！'],
      linesEn: ['Nom nom! Crispy starlight snacks! ✨'],
    },
    play: {
      id: 'play', sprite: 'walk', webm: 'walk', animClass: '',
      zh: '追逐星辰光球', en: 'Chase Starlight', icon: '🧶', randomEligible: false, sound: 'nya', durationMs: 4200,
      linesZh: ['抓住那颗极光毛线星球啦！喵呜~ ✨'],
      linesEn: ['Caught the aurora star yarn ball! ✨'],
    },
    coffee: {
      id: 'coffee', sprite: 'think', webm: 'think', animClass: 'anim-think',
      zh: '咖啡陪伴', en: 'Coffee Break', icon: '☕', randomEligible: false, durationMs: 4200,
      linesZh: ['端来一杯热气腾腾的星光拿铁，陪你慢慢调代码 ☕'],
      linesEn: ['Warm starlight latte ready for your coding break ☕'],
    },
    cheer: {
      id: 'cheer', sprite: 'happy', webm: 'happy', animClass: 'anim-wait',
      zh: '撒花庆祝', en: 'Celebrate', icon: '🎉', randomEligible: false, sound: 'nya', durationMs: 3600,
      linesZh: ['太棒啦！星光礼花为这次成功绽放 🎉✨'],
      linesEn: ['Woohoo! Starlight confetti for the win 🎉✨'],
    },
    tool: {
      id: 'tool', sprite: 'think', webm: 'think', animClass: 'anim-tool',
      zh: '工具百宝箱运行', en: 'Toolkit Busy', icon: '🔧', randomEligible: false, durationMs: 4200,
      linesZh: ['掏出扳手、螺丝刀与星光齿轮全力运行工具中！'],
      linesEn: ['Wrench, screwdriver & gears spinning—running tools!'],
    },
    tool_search: {
      id: 'tool_search', sprite: 'think', webm: 'think', animClass: 'anim-think',
      zh: '星光检索查资料', en: 'Searching Docs', icon: '🔍', randomEligible: false, durationMs: 4200,
      linesZh: ['举起星光放大镜翻阅文件与检索资料中…'],
      linesEn: ['Scanning files and docs with starlight lens…'],
    },
    tool_code: {
      id: 'tool_code', sprite: 'think', webm: 'think', animClass: 'anim-tool',
      zh: '编辑读写代码', en: 'Editing Code', icon: '📝', randomEligible: false, durationMs: 4200,
      linesZh: ['挥动星光笔修改代码与补丁文件中…'],
      linesEn: ['Writing clean patches with starlight quill…'],
    },
    writing: {
      id: 'writing', sprite: 'eat_token', webm: 'eat_token', animClass: 'anim-eat',
      zh: '流式敲字输出', en: 'Streaming Reply', icon: '⌨️', randomEligible: false, durationMs: 4200,
      linesZh: ['星光小键盘全速敲击回复中 ✨'],
      linesEn: ['Typing out your reply on the starlight mini-keyboard ✨'],
    },
    alert: {
      id: 'alert', sprite: 'bonk', webm: 'bonk', animClass: 'anim-angry',
      zh: '异常提醒', en: 'Alert Notice', icon: '⚠️', randomEligible: false, sound: 'alert', durationMs: 4600,
      linesZh: ['喵呜！检测到异常或低配额，主人快检查一下！'],
      linesEn: ['Meow! Spotted an error or low quota—take a look!'],
    },
    peek: {
      id: 'peek', sprite: 'idle', webm: 'idle', animClass: 'anim-idle',
      zh: '探头偷看', en: 'Peek Out', icon: '👀', randomEligible: false, durationMs: 2600,
      linesZh: ['悄悄探出猫耳看看主人写得顺不顺利~'],
      linesEn: ['Peeking over the composer rim to cheer you on~'],
    },
  };

  const RANDOM_ACTION_IDS = Object.values(ACTIONS)
    .filter((a) => a.randomEligible)
    .map((a) => a.id);

  // ---- 零依赖公历 + ICU 中国农历节日自动检测（融合 dsh-pet time-context 优先级） ----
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

    if (m === 2 && d === 14) return 'valentine';
    const lunar = getLunarParts(date);
    if (lunar && lunar.month > 0) {
      if ((lunar.month === 12 && lunar.day >= 28) || (lunar.month === 1 && lunar.day <= 15)) return 'spring';
      if (lunar.month === 5 && lunar.day >= 4 && lunar.day <= 6) return 'dragonboat';
      if (lunar.month === 7 && lunar.day === 7) return 'valentine';
      if (lunar.month === 8 && lunar.day >= 13 && lunar.day <= 16) return 'midautumn';
    }
    if (m === 12 && d >= 23 && d <= 26) return 'christmas';
    if ((m === 10 && d >= 29) || (m === 11 && d === 1)) return 'halloween';
    if ((m === 12 && d === 31) || (m === 1 && d <= 2)) return 'birthday';
    if (h >= 23 || h < 5) return 'latenight';
    return 'none';
  }

  // ---- 状态与持久化 ----
  let disposed = false;
  let prefs = loadPrefs();
  let assetManifest = { sprites: {}, webm: {}, sounds: {} };
  const blobCache = new Map();
  const pendingBlobs = new Map();
  const audioBufferCache = new Map();
  let assetsReady = false;
  let audioCtx = null;

  let currentAction = 'idle';
  let overrideAction = null;
  let overrideUntil = 0;
  let workState = 'idle'; // 'idle' | 'think' | 'wait'
  let sleeping = false;
  let activeMenuTab = 'random'; // 'random' | 'actions' | 'settings'
  let menuOpen = false;
  let todoBoxOpen = false;

  // 几何与物理状态
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let facing = 1;
  let isDragging = false;
  let pointerMoved = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let dragLastX = 0;
  let velSamples = [];
  let isFalling = false;
  let tiltDeg = 0;
  let squashX = 1;
  let squashY = 1;
  let roamMode = 'idle'; // 'idle' | 'walk'
  let roamDir = -1;
  let roamEndAt = 0;
  let roamAnchorX = 0;
  let shakeUntil = 0;
  let shakeOriginX = 0;
  let shakeOriginY = 0;
  let pokeCount = 0;
  let lastPokeAt = 0;
  let nextBlinkAt = Date.now() + 3600;
  let blinkUntil = 0;
  let nextRandomAt = Date.now() + 26000;
  let bubbleTimer = null;
  let lastQuotaTier = '';
  let lastQuotaInfo = null;
  let activeSlot = 0; // A/B 双缓冲槽位 0 | 1
  let shownMediaKey = '';

  // FX 60fps 反重力星辰粒子与彩带
  const fxParticles = [];
  const trailRibbonA = [];
  const trailRibbonB = [];
  const shockwaves = [];
  let fxGlowAlpha = 0;
  let fxSpawnAcc = 0;
  let rafId = 0;
  let lastTickMs = 0;

  // DOM 引用与清理句柄
  let styleEl = null;
  let fxCanvas = null;
  let fxCtx = null;
  let rootEl = null;
  let stageEl = null;
  let visualEl = null;
  let shadowEl = null;
  let slotEls = [];
  let festivalOverlayEl = null;
  let workOverlayEl = null;
  let shownWorkOverlay = '';
  let lastPlannerTextLen = 0;
  let lastPlannerGrowAt = 0;
  let relayStreamState = 'idle';
  let relayStreamAt = 0;
  let wasDomGenerating = false;
  let fallbackSvgEl = null;
  let bubbleEl = null;
  let statusPillEl = null;
  let particlesLayerEl = null;
  let menuEl = null;
  let embeddedHostEl = null;
  let embeddedTab = 'settings';
  let observer = null;
  let composerResizeObserver = null;
  let observedComposerEls = [];
  let alignQueued = false;
  let periodicTimer = null;
  let quotaPollTimer = null;
  const cleanups = [];

  function isZh() {
    const s = window.__agySuiteSettings;
    if (s && s.i18n === false) return false;
    return true;
  }

  function t(zh, en) {
    return isZh() ? zh : en;
  }

  function isDarkTheme() {
    const root = document.documentElement;
    const body = document.body;
    const cls = `${root?.className || ''} ${body?.className || ''}`;
    if (/\b(dark|vscode-dark|claude-dark)\b/i.test(cls)) return true;
    const dt = root?.getAttribute('data-theme') || root?.getAttribute('data-claude-theme') || '';
    if (/dark/i.test(dt)) return true;
    try {
      const bg = getComputedStyle(body || root).backgroundColor || '';
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (m) {
        const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
        return lum < 120;
      }
    } catch {}
    return false;
  }

  function clampSize(val) {
    const n = Math.round(Number(val) || DEFAULT_SIZE_PX);
    return Math.max(MIN_SIZE_PX, Math.min(MAX_SIZE_PX, n));
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const mergedPool = { ...DEFAULT_RANDOM_POOL, ...(parsed.randomPool || {}) };
          const migratedOffset =
            parsed.composerOffsetRight === 12 || parsed.composerOffsetRight === undefined
              ? null
              : parsed.composerOffsetRight;
          return {
            ...DEFAULT_PREFS,
            ...parsed,
            composerOffsetRight: migratedOffset,
            sizePx: clampSize(parsed.sizePx ?? DEFAULT_SIZE_PX),
            randomPool: mergedPool,
            todos: Array.isArray(parsed.todos) ? parsed.todos.slice(0, 12) : [],
          };
        }
      }
      // 迁移旧版 v2 亲密度/节日设置，但统一采用新版精致默认尺寸 96px
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const old = JSON.parse(legacyRaw);
        if (old && typeof old === 'object') {
          return {
            ...DEFAULT_PREFS,
            festivalMode: old.festivalMode && (old.festivalMode === 'auto' || FESTIVALS[old.festivalMode]) ? old.festivalMode : 'auto',
            affinity: Number(old.affinity) || 0,
            pats: Number(old.pats) || 0,
            feeds: Number(old.feeds) || 0,
            quietMode: !!old.quietMode,
            soundEnabled: old.muted === true ? false : true,
          };
        }
      }
    } catch {}
    return { ...DEFAULT_PREFS, randomPool: { ...DEFAULT_RANDOM_POOL }, todos: [] };
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function getActiveFestivalId() {
    if (prefs.festivalMode && prefs.festivalMode !== 'auto' && FESTIVALS[prefs.festivalMode]) {
      return prefs.festivalMode;
    }
    return detectAutoFestival(new Date());
  }

  function getAssetApiBase() {
    if (typeof window.__agyPetAssetBase === 'string' && window.__agyPetAssetBase.trim()) {
      return window.__agyPetAssetBase.replace(/\/+$/, '');
    }
    return `${LOOPBACK_API}/api/suite/pet-assets`;
  }

  // ---- 素材清单扫描 + fetch->Blob URL 预加载缓存（复刻 dsh-pet 零闪烁双缓冲秘诀） ----
  async function fetchAssetBlobUrl(relOrUrl) {
    if (!relOrUrl) return '';
    if (blobCache.has(relOrUrl)) return blobCache.get(relOrUrl);
    if (pendingBlobs.has(relOrUrl)) return pendingBlobs.get(relOrUrl);
    const fullUrl = relOrUrl.startsWith('http') || relOrUrl.startsWith('blob:') || relOrUrl.startsWith('data:')
      ? relOrUrl
      : `${LOOPBACK_API}${relOrUrl}`;
    const job = fetch(fullUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (disposed) return '';
        const url = URL.createObjectURL(blob);
        blobCache.set(relOrUrl, url);
        return url;
      })
      .catch(() => '')
      .finally(() => {
        pendingBlobs.delete(relOrUrl);
      });
    pendingBlobs.set(relOrUrl, job);
    return job;
  }

  async function scanAssets(showToast = false) {
    const base = getAssetApiBase();
    try {
      const res = await fetch(base);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data?.ok && data.assets) {
        assetManifest = {
          sprites: data.assets.sprites || {},
          webm: data.assets.webm || {},
          sounds: data.assets.sounds || {},
        };
        assetsReady = Object.keys(assetManifest.sprites).length > 0 || Object.keys(assetManifest.webm).length > 0;
        // 优先预热待机、眨眼、思考与狂炫 Token 素材，首帧零白闪
        const warmup = [
          assetManifest.sprites.idle,
          assetManifest.sprites.idle_blink,
          assetManifest.sprites.think,
          assetManifest.sprites.happy,
          prefs.useWebm ? assetManifest.webm.idle : '',
          prefs.useWebm ? assetManifest.webm.eat_token : '',
        ].filter(Boolean);
        await Promise.all(warmup.map((u) => fetchAssetBlobUrl(u)));
        if (!disposed) {
          shownMediaKey = '';
          syncVisualMedia(true);
          if (showToast) {
            const sc = Object.keys(assetManifest.sprites).length;
            const wc = Object.keys(assetManifest.webm).length;
            showBubble(t(`✨ 已重新扫描素材：${sc} 帧高清立绘 · ${wc} 个 24fps 透明动画`, `✨ Rescanned: ${sc} HD sprites · ${wc} 24fps WebMs`), 3600);
          }
        }
        return true;
      }
    } catch {
      assetsReady = false;
    }
    return false;
  }

  // ---- 音效引擎（优先播放定制 WAV，离线/加载失败自动降级柔和 Web Audio 合成音） ----
  function getAudioCtx() {
    if (!audioCtx && typeof (window.AudioContext || window.webkitAudioContext) === 'function') {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AC();
      } catch {}
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSynthTone(freqStart, freqEnd, durSec = 0.12, type = 'sine', volScale = 0.25) {
    if (!prefs.soundEnabled || prefs.dndMode || prefs.quietMode) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durSec);
      const vol = Math.max(0.01, Math.min(0.45, (prefs.soundVolume ?? 0.32) * volScale));
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + durSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durSec + 0.02);
    } catch {}
  }

  async function playSound(name) {
    if (!prefs.soundEnabled || prefs.dndMode || prefs.quietMode || !name) return;
    const fallbackMap = {
      nya: () => playSynthTone(580, 860, 0.11, 'sine', 0.24),
      nom: () => playSynthTone(380, 520, 0.09, 'triangle', 0.22),
      hiss: () => playSynthTone(720, 260, 0.16, 'sawtooth', 0.16),
      bonk: () => playSynthTone(460, 150, 0.14, 'triangle', 0.28),
      palm: () => {
        playSynthTone(180, 55, 0.34, 'sawtooth', 0.35);
        setTimeout(() => playSynthTone(120, 42, 0.28, 'sine', 0.4), 70);
      },
      alert: () => {
        playSynthTone(660, 880, 0.12, 'sine', 0.22);
        setTimeout(() => playSynthTone(880, 1046, 0.14, 'sine', 0.2), 110);
      },
      land: () => playSynthTone(220, 120, 0.08, 'sine', 0.18),
    };
    const rel = assetManifest.sounds[name];
    if (!rel) {
      fallbackMap[name]?.();
      return;
    }
    try {
      const ctx = getAudioCtx();
      if (!ctx) {
        fallbackMap[name]?.();
        return;
      }
      let buf = audioBufferCache.get(name);
      if (!buf) {
        const blobUrl = await fetchAssetBlobUrl(rel);
        if (!blobUrl || disposed) return;
        const arr = await fetch(blobUrl).then((r) => r.arrayBuffer());
        buf = await ctx.decodeAudioData(arr);
        audioBufferCache.set(name, buf);
      }
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      gain.gain.value = Math.max(0.02, Math.min(1, Number(prefs.soundVolume) || 0.32));
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
    } catch {
      fallbackMap[name]?.();
    }
  }

  // ---- 离线纯矢量兜底 SVG（仅当本地守护服务离线时兜底显示，0 外链） ----
  function buildOfflineFallbackSvg() {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true">
        <defs>
          <linearGradient id="agpHair" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#6b82f6"/>
            <stop offset="55%" stop-color="#9872f5"/>
            <stop offset="100%" stop-color="#e78ce4"/>
          </linearGradient>
          <linearGradient id="agpStar" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#8be9fd"/>
            <stop offset="50%" stop-color="#c084fc"/>
            <stop offset="100%" stop-color="#f472b6"/>
          </linearGradient>
        </defs>
        <path d="M24 48 C18 72 22 96 36 102 C50 108 70 108 84 102 C98 96 102 72 96 48 C90 24 30 24 24 48 Z" fill="url(#agpHair)" stroke="#3b2c68" stroke-width="2.4"/>
        <polygon points="34,36 27,14 48,25" fill="#7c87f7" stroke="#3b2c68" stroke-width="2.2"/>
        <polygon points="86,36 93,14 72,25" fill="#7c87f7" stroke="#3b2c68" stroke-width="2.2"/>
        <polygon points="35,32 31,20 43,27" fill="#fbcfe8"/>
        <polygon points="85,32 89,20 77,27" fill="#fbcfe8"/>
        <path d="M58 18 C54 6 69 4 68 14 C65 10 60 12 61 19" fill="none" stroke="#6b82f6" stroke-width="3" stroke-linecap="round"/>
        <circle cx="60" cy="54" r="24" fill="#fff3ee" stroke="#473360" stroke-width="2"/>
        <path d="M36 46 C42 28 78 28 84 46 C76 38 66 42 60 48 C54 42 44 38 36 46 Z" fill="url(#agpHair)" stroke="#3b2c68" stroke-width="1.8"/>
        <circle cx="49" cy="56" r="5.6" fill="#d9468f"/>
        <circle cx="47.5" cy="54" r="2" fill="#fff"/>
        <circle cx="71" cy="56" r="5.6" fill="#f59e0b"/>
        <circle cx="69.5" cy="54" r="2" fill="#fff"/>
        <path d="M56 64 Q58 67 60 64 Q62 67 64 64" fill="none" stroke="#6b4456" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M82 28 L85 37 L94 40 L85 43 L82 52 L79 43 L70 40 L79 37 Z" fill="url(#agpStar)" stroke="#f5c96b" stroke-width="1.5"/>
        <path d="M44 79 L76 79 L82 108 L38 108 Z" fill="#2c2459" stroke="#3b2c68" stroke-width="2"/>
        <path d="M60 82 L63 89 L70 92 L63 95 L60 102 L57 95 L50 92 L57 89 Z" fill="url(#agpStar)"/>
      </svg>`;
  }

  // ---- 节日专属叠层矢量饰品（精准贴合高清动漫立绘头顶/四周，绝不破坏立绘锐度） ----
  function buildFestivalOverlaySvg(festId) {
    if (!festId || festId === 'none') return '';
    if (festId === 'spring') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-fest-svg agp-fest-spring">
        <g class="agp-sway" style="transform-origin:16px 10px">
          <line x1="16" y1="4" x2="16" y2="16" stroke="#f59e0b" stroke-width="1.6"/>
          <ellipse cx="16" cy="24" rx="9" ry="10.5" fill="#e11d48" stroke="#fbbf24" stroke-width="1.4"/>
          <rect x="11" y="13" width="10" height="3" rx="1" fill="#fbbf24"/>
          <rect x="12" y="34" width="8" height="2.6" rx="1" fill="#fbbf24"/>
          <line x1="16" y1="37" x2="16" y2="45" stroke="#fbbf24" stroke-width="1.5"/>
          <text x="16" y="27.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fef08a">福</text>
        </g>
        <g class="agp-twinkle">
          <path d="M104 18 L106 23 L111 25 L106 27 L104 32 L102 27 L97 25 L102 23 Z" fill="#fbbf24"/>
          <circle cx="96" cy="14" r="2" fill="#f43f5e"/>
          <circle cx="111" cy="34" r="1.8" fill="#fde047"/>
        </g>
      </svg>`;
    }
    if (festId === 'christmas') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-fest-svg agp-fest-christmas">
        <g transform="translate(56, 7) rotate(-8)">
          <path d="M-19 14 C-14 -4 8 -10 22 4 C14 3 10 9 14 14 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.3"/>
          <rect x="-21" y="11" width="38" height="7" rx="3.5" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
          <circle cx="22" cy="5" r="4.5" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
        </g>
        <g class="agp-snow" fill="#ffffff" opacity="0.92">
          <circle cx="15" cy="24" r="2.2"/>
          <circle cx="104" cy="20" r="2.5"/>
          <circle cx="22" cy="56" r="1.7"/>
          <circle cx="102" cy="64" r="2.0"/>
          <circle cx="88" cy="12" r="1.5"/>
        </g>
      </svg>`;
    }
    if (festId === 'midautumn') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-fest-svg agp-fest-midautumn">
        <defs>
          <radialGradient id="agpMoon" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fef9c3"/>
            <stop offset="68%" stop-color="#fde047" stop-opacity="0.9"/>
            <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="100" cy="20" r="16" fill="url(#agpMoon)"/>
        <circle cx="100" cy="20" r="9.5" fill="#fef08a" stroke="#f59e0b" stroke-width="1"/>
        <g transform="translate(15, 84)">
          <g class="agp-float-slow">
            <circle cx="0" cy="0" r="8.5" fill="#d97706" stroke="#fde68a" stroke-width="1.4"/>
            <circle cx="0" cy="0" r="5.5" fill="none" stroke="#fef3c7" stroke-width="0.9" stroke-dasharray="2 1.5"/>
          </g>
        </g>
      </svg>`;
    }
    if (festId === 'halloween') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-fest-svg agp-fest-halloween">
        <g transform="translate(58, 5) rotate(-6)">
          <ellipse cx="0" cy="15" rx="23" ry="5" fill="#312e81" stroke="#c084fc" stroke-width="1.2"/>
          <path d="M-13 14 L-2 -6 L13 14 Z" fill="#1e1b4b" stroke="#c084fc" stroke-width="1.2"/>
          <path d="M-11 11 Q0 14 11 11" fill="none" stroke="#f59e0b" stroke-width="2.4"/>
        </g>
        <g transform="translate(102, 34)">
          <g class="agp-float-slow">
            <path d="M-7 6 C-7 -4 7 -4 7 6 L7 11 L4 8 L0 11 L-4 8 L-7 11 Z" fill="#ffffff" stroke="#c4b5fd" stroke-width="1"/>
            <circle cx="-2.5" cy="3" r="1.1" fill="#312e81"/>
            <circle cx="2.5" cy="3" r="1.1" fill="#312e81"/>
          </g>
        </g>
        <g transform="translate(17, 94)">
          <ellipse cx="0" cy="0" rx="8.5" ry="7" fill="#f97316" stroke="#9a3412" stroke-width="1.2"/>
          <rect x="-1.5" y="-10" width="3" height="4" rx="1" fill="#15803d"/>
          <polygon points="-4,-1 -2,-3 -1,-1" fill="#fef08a"/>
          <polygon points="1,-1 2,-3 4,-1" fill="#fef08a"/>
          <path d="M-3.5 2 Q0 5 3.5 2" fill="none" stroke="#fef08a" stroke-width="1.2"/>
        </g>
      </svg>`;
    }
    if (festId === 'dragonboat') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-fest-svg agp-fest-dragonboat">
        <g transform="translate(18, 88) rotate(-8)">
          <g class="agp-float-slow">
            <polygon points="0,-10 10,8 -10,8" fill="#16a34a" stroke="#dcfce7" stroke-width="1.3"/>
            <line x1="-6" y1="2" x2="6" y2="2" stroke="#facc15" stroke-width="1.3"/>
            <line x1="0" y1="-8" x2="0" y2="8" stroke="#facc15" stroke-width="1.1"/>
          </g>
        </g>
        <g class="agp-sway" style="transform-origin:104px 18px">
          <path d="M104 12 C98 18 96 26 98 34 C104 28 108 20 104 12 Z" fill="#22c55e" opacity="0.88"/>
          <path d="M106 16 C112 21 114 28 112 35 C107 30 104 23 106 16 Z" fill="#15803d" opacity="0.82"/>
        </g>
      </svg>`;
    }
    if (festId === 'valentine') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-fest-svg agp-fest-valentine">
        <g class="agp-float-slow">
          <path d="M18 30 C18 25 11 25 11 30 C11 35 18 39 18 39 C18 39 25 35 25 30 C25 25 18 25 18 30 Z" fill="#f472b6" opacity="0.92"/>
          <path d="M102 22 C102 18 97 18 97 22 C97 26 102 29 102 29 C102 29 107 26 107 22 C107 18 102 18 102 22 Z" fill="#fb7185" opacity="0.9"/>
          <path d="M105 78 C105 75 101 75 101 78 C101 81 105 83.5 105 83.5 C105 83.5 109 81 109 78 C109 75 105 75 105 78 Z" fill="#fbbf24" opacity="0.88"/>
        </g>
      </svg>`;
    }
    if (festId === 'birthday') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-fest-svg agp-fest-birthday">
        <g transform="translate(58, 6) rotate(-5)">
          <polygon points="-13,14 -15,2 -5,8 0,-2 5,8 15,2 13,14" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/>
          <circle cx="0" cy="7" r="2" fill="#f43f5e"/>
          <circle cx="-7" cy="9" r="1.6" fill="#60a5fa"/>
          <circle cx="7" cy="9" r="1.6" fill="#c084fc"/>
        </g>
        <g transform="translate(102, 88)">
          <g class="agp-float-slow">
            <rect x="-9" y="-2" width="18" height="10" rx="2" fill="#fce7f3" stroke="#ec4899" stroke-width="1.2"/>
            <rect x="-9" y="-5" width="18" height="4" rx="2" fill="#f472b6"/>
            <rect x="-1.2" y="-12" width="2.4" height="7" fill="#fef08a"/>
            <circle cx="0" cy="-14" r="2.2" fill="#fb923c"/>
          </g>
        </g>
      </svg>`;
    }
    if (festId === 'latenight') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-fest-svg agp-fest-latenight">
        <defs>
          <radialGradient id="agpLamp" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fde68a" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="20" cy="20" r="16" fill="url(#agpLamp)"/>
        <path d="M23 13 A7.5 7.5 0 1 0 26 25 A5.8 5.8 0 1 1 23 13 Z" fill="#fef08a" stroke="#f59e0b" stroke-width="0.9"/>
        <g transform="translate(103, 90)">
          <g class="agp-float-slow">
            <rect x="-7" y="-4" width="13" height="11" rx="2.5" fill="#fffbeb" stroke="#b45309" stroke-width="1.2"/>
            <path d="M6 -2 C10 -2 10 5 6 5" fill="none" stroke="#b45309" stroke-width="1.3"/>
            <path d="M-3 -7 Q-4 -11 -2 -14 M2 -7 Q1 -11 3 -14" fill="none" stroke="#fde68a" stroke-width="1.2" stroke-linecap="round"/>
          </g>
        </g>
      </svg>`;
    }
    return '';
  }

  // ---- 场景专属动态道具叠层（纯视觉零文字：思考云泡 / 满手工具百宝箱 / 搜索放大镜 / 写代码光笔 / 流式小键盘 / 审批脉冲环） ----
  function buildWorkOverlaySvg(actionId) {
    if (actionId === 'think') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-work-svg">
        <g class="agp-float-slow">
          <circle cx="95" cy="34" r="3" fill="#e9d5ff" stroke="#7c3aed" stroke-width="1.1"/>
          <circle cx="101" cy="25" r="4.8" fill="#f3e8ff" stroke="#7c3aed" stroke-width="1.2"/>
          <path d="M97 13 C95 6 105 3 110 8 C116 6 121 13 116 18 C117 22 111 24 107 22 C102 24 96 20 97 13 Z" fill="#ffffff" stroke="#8b5cf6" stroke-width="1.3"/>
          <path d="M107 10 L108.4 13.6 L112 15 L108.4 16.4 L107 20 L105.6 16.4 L102 15 L105.6 13.6 Z" fill="#f59e0b" class="agp-twinkle"/>
        </g>
        <g class="agp-twinkle">
          <path d="M16 26 L17.8 30.2 L22 32 L17.8 33.8 L16 38 L14.2 33.8 L10 32 L14.2 30.2 Z" fill="#c084fc"/>
          <circle cx="24" cy="22" r="1.8" fill="#fbbf24"/>
        </g>
      </svg>`;
    }
    if (actionId === 'tool') {
      // 拿一堆工具：旋转紫金双齿轮 + 挥舞扳手 + 浮空螺丝刀 + 发光终端小窗 + 飞舞火星
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-work-svg">
        <!-- 左手边：挥舞的小扳手 + 螺丝刀 -->
        <g class="agp-wrench-swing" style="transform-origin:19px 76px">
          <path d="M11 60 C6 55 8 47 14 46 L15 51 L19 52 L20 47 C25 50 25 58 20 62 L24 81 C25 84 21 86 19 83 L14 63 Z" fill="#e2e8f0" stroke="#4c1d95" stroke-width="1.5" stroke-linejoin="round"/>
          <circle cx="15.5" cy="54" r="2.1" fill="#c084fc"/>
        </g>
        <g transform="translate(5, 22) rotate(-32)">
          <g class="agp-float-slow">
            <rect x="0" y="0" width="5.5" height="12" rx="2.2" fill="#f59e0b" stroke="#78350f" stroke-width="1.1"/>
            <rect x="1.8" y="12" width="2" height="11" fill="#cbd5e1" stroke="#475569" stroke-width="0.8"/>
            <polygon points="1.3,23 4.3,23 3.4,26 2.2,26" fill="#94a3b8"/>
          </g>
        </g>
        <!-- 右手边：互锁反旋紫金双齿轮 -->
        <g class="agp-spin-cw" style="transform-origin:103px 56px">
          <circle cx="103" cy="56" r="8.5" fill="#a78bfa" stroke="#3b0764" stroke-width="1.3"/>
          <path d="M103 44 L105 47 L101 47 Z M103 68 L105 65 L101 65 Z M91 56 L94 54 L94 58 Z M115 56 L112 54 L112 58 Z M94.5 47.5 L97.5 49 L95.5 51 Z M111.5 64.5 L108.5 63 L110.5 61 Z M111.5 47.5 L109.5 50.5 L107.5 48.5 Z M94.5 64.5 L96.5 61.5 L98.5 63.5 Z" fill="#a78bfa" stroke="#3b0764" stroke-width="1"/>
          <circle cx="103" cy="56" r="3.6" fill="#fef3c7" stroke="#3b0764" stroke-width="1.1"/>
        </g>
        <g class="agp-spin-ccw" style="transform-origin:94px 72px">
          <circle cx="94" cy="72" r="5.6" fill="#fbbf24" stroke="#78350f" stroke-width="1.2"/>
          <path d="M94 64 L95.5 66.5 L92.5 66.5 Z M94 80 L95.5 77.5 L92.5 77.5 Z M86 72 L88.5 70.5 L88.5 73.5 Z M102 72 L99.5 70.5 L99.5 73.5 Z" fill="#fbbf24" stroke="#78350f" stroke-width="0.9"/>
          <circle cx="94" cy="72" r="2.2" fill="#312e81"/>
        </g>
        <!-- 右上方悬浮终端全息小窗 (>_) -->
        <g transform="translate(88, 16)">
          <g class="agp-float-slow">
            <rect x="0" y="0" width="26" height="18" rx="4" fill="#1e1b4b" fill-opacity="0.92" stroke="#c084fc" stroke-width="1.2"/>
            <circle cx="4.5" cy="4.2" r="1.2" fill="#f87171"/>
            <circle cx="8.2" cy="4.2" r="1.2" fill="#fbbf24"/>
            <circle cx="11.9" cy="4.2" r="1.2" fill="#4ade80"/>
            <polyline points="5,10 8.5,12.2 5,14.4" fill="none" stroke="#67e8f9" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
            <line x1="11" y1="14.2" x2="18" y2="14.2" stroke="#f9a8d4" stroke-width="1.4" stroke-linecap="round"/>
          </g>
        </g>
        <!-- 星光小火星 -->
        <g class="agp-twinkle">
          <path d="M108 77 L109.5 80.5 L113 82 L109.5 83.5 L108 87 L106.5 83.5 L103 82 L106.5 80.5 Z" fill="#fde047"/>
          <circle cx="24" cy="41" r="1.7" fill="#f472b6"/>
        </g>
      </svg>`;
    }
    if (actionId === 'tool_search') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-work-svg">
        <!-- 晃动星光放大镜 -->
        <g class="agp-lens-scan" style="transform-origin:98px 56px">
          <line x1="103" y1="62" x2="112" y2="73" stroke="#92400e" stroke-width="3.2" stroke-linecap="round"/>
          <line x1="103" y1="62" x2="112" y2="73" stroke="#fbbf24" stroke-width="1.4" stroke-linecap="round"/>
          <circle cx="96" cy="54" r="10.5" fill="#e0f2fe" fill-opacity="0.72" stroke="#7c3aed" stroke-width="2.2"/>
          <path d="M91 49 Q94 46 99 48" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
        </g>
        <!-- 左侧悬浮星光书页 -->
        <g transform="translate(8, 38) rotate(-10)">
          <g class="agp-float-slow">
            <rect x="0" y="0" width="17" height="22" rx="3" fill="#ffffff" stroke="#8b5cf6" stroke-width="1.2"/>
            <line x1="3.5" y1="6" x2="13.5" y2="6" stroke="#a78bfa" stroke-width="1.4" stroke-linecap="round"/>
            <line x1="3.5" y1="10.5" x2="12" y2="10.5" stroke="#c4b5fd" stroke-width="1.3" stroke-linecap="round"/>
            <line x1="3.5" y1="15" x2="13.5" y2="15" stroke="#f472b6" stroke-width="1.3" stroke-linecap="round"/>
          </g>
        </g>
      </svg>`;
    }
    if (actionId === 'tool_code') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-work-svg">
        <!-- 左侧悬浮发光代码卡 -->
        <g transform="translate(4, 42) rotate(-6)">
          <g class="agp-float-slow">
            <rect x="0" y="0" width="26" height="22" rx="4.5" fill="#1e1b4b" fill-opacity="0.92" stroke="#a78bfa" stroke-width="1.2"/>
            <line x1="4" y1="6" x2="15" y2="6" stroke="#f472b6" stroke-width="1.6" stroke-linecap="round"/>
            <line x1="6" y1="11" x2="21" y2="11" stroke="#67e8f9" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="6" y1="16" x2="17" y2="16" stroke="#fde047" stroke-width="1.5" stroke-linecap="round"/>
          </g>
        </g>
        <!-- 右侧星光魔法光笔 + 旋转小齿轮 -->
        <g class="agp-wrench-swing" style="transform-origin:98px 66px">
          <path d="M92 68 L108 42 L113 45 L97 71 L90 74 Z" fill="#f472b6" stroke="#581c87" stroke-width="1.2" stroke-linejoin="round"/>
          <polygon points="90,74 92,68 97,71" fill="#fef08a"/>
        </g>
        <g class="agp-spin-cw" style="transform-origin:104px 28px">
          <circle cx="104" cy="28" r="5.5" fill="#c084fc" stroke="#4c1d95" stroke-width="1.1"/>
          <path d="M104 20 L105.5 22.5 L102.5 22.5 Z M104 36 L105.5 33.5 L102.5 33.5 Z M96 28 L98.5 26.5 L98.5 29.5 Z M112 28 L109.5 26.5 L109.5 29.5 Z" fill="#c084fc" stroke="#4c1d95" stroke-width="0.85"/>
          <circle cx="104" cy="28" r="2.2" fill="#fef3c7" stroke="#4c1d95" stroke-width="0.9"/>
        </g>
      </svg>`;
    }
    if (actionId === 'writing') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-work-svg">
        <!-- 前方悬浮霓虹星光迷你键盘 -->
        <g transform="translate(27, 78)">
          <g class="agp-float-slow">
            <rect x="0" y="0" width="66" height="16" rx="4.5" fill="#1e1b4b" fill-opacity="0.88" stroke="#c084fc" stroke-width="1.3"/>
            <rect x="5" y="3.5" width="7" height="3.5" rx="1" fill="#f472b6"/>
            <rect x="14" y="3.5" width="7" height="3.5" rx="1" fill="#a78bfa"/>
            <rect x="23" y="3.5" width="7" height="3.5" rx="1" fill="#67e8f9"/>
            <rect x="32" y="3.5" width="7" height="3.5" rx="1" fill="#fde047"/>
            <rect x="41" y="3.5" width="7" height="3.5" rx="1" fill="#a78bfa"/>
            <rect x="50" y="3.5" width="11" height="3.5" rx="1" fill="#f472b6"/>
            <rect x="7" y="9.2" width="10" height="3.5" rx="1" fill="#818cf8"/>
            <rect x="19" y="9.2" width="28" height="3.5" rx="1" fill="#e9d5ff"/>
            <rect x="49" y="9.2" width="10" height="3.5" rx="1" fill="#67e8f9"/>
          </g>
        </g>
        <g class="agp-twinkle">
          <path d="M18 46 L19.6 49.6 L23 51 L19.6 52.4 L18 56 L16.4 52.4 L13 51 L16.4 49.6 Z" fill="#67e8f9"/>
          <path d="M103 42 L104.5 45.5 L108 47 L104.5 48.5 L103 52 L101.5 48.5 L98 47 L101.5 45.5 Z" fill="#f472b6"/>
        </g>
      </svg>`;
    }
    if (actionId === 'wait') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-work-svg">
        <circle cx="60" cy="60" r="46" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="6 5" opacity="0.72" class="agp-spin-cw" style="transform-origin:60px 60px"/>
      </svg>`;
    }
    if (actionId === 'alert') {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="agp-work-svg">
        <g transform="translate(88, 12)">
          <g class="agp-float-slow">
            <path d="M6 16 C2 16 1 10 5 9 C6 4 14 4 16 8 C21 8 23 14 19 16 Z" fill="#6d28d9" stroke="#e9d5ff" stroke-width="1.1"/>
            <polygon points="12,16 9,23 13,23 11,29 18,20 14,20" fill="#facc15" stroke="#92400e" stroke-width="0.7"/>
          </g>
        </g>
      </svg>`;
    }
    return '';
  }

  // ---- 样式注入（双主题自适应 + dsh-pet A/B 双缓冲平滑过渡 + 立体阴影质感 + 统一 z-index 9920-9940） ----
  function injectStyles() {
    if (document.getElementById('agy-gemini-pet-style')) return;
    styleEl = document.createElement('style');
    styleEl.id = 'agy-gemini-pet-style';
    styleEl.setAttribute(SKIP_I18N_ATTR, 'true');
    styleEl.textContent = `
      #agy-gemini-pet-fx {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
        z-index: 9920;
      }

      #agy-gemini-pet-root {
        position: fixed;
        left: 0;
        top: 0;
        width: ${DEFAULT_SIZE_PX}px;
        height: ${DEFAULT_SIZE_PX}px;
        z-index: 9924;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        cursor: grab;
        overflow: visible;
        will-change: transform, opacity;
        transition: opacity 0.25s ease;
      }
      #agy-gemini-pet-root.dragging { cursor: grabbing; }
      #agy-gemini-pet-root.dnd-mode { opacity: 0.56; }
      #agy-gemini-pet-root.tucked .agp-stage { opacity: 0.72; }

      #agy-gemini-pet-root .agp-stage {
        position: relative;
        width: 100%;
        height: 100%;
        pointer-events: auto;
        transform-origin: center bottom;
      }

      /* 真实物理接地投影：贴合输入框顶边，随浮空/跳跃动态缩放淡出 */
      #agy-gemini-pet-root .agp-shadow {
        position: absolute;
        left: 50%;
        bottom: 2%;
        width: 56%;
        height: 10%;
        transform: translateX(-50%);
        border-radius: 50%;
        background: radial-gradient(ellipse at center, rgba(42, 24, 78, 0.28) 0%, rgba(76, 48, 128, 0.12) 55%, transparent 76%);
        filter: blur(2.5px);
        pointer-events: none;
        transition: opacity 0.22s ease, transform 0.22s ease;
        z-index: 1;
      }
      #agy-gemini-pet-root.is-dark .agp-shadow {
        background: radial-gradient(ellipse at center, rgba(168, 134, 255, 0.34) 0%, rgba(120, 82, 220, 0.14) 58%, transparent 78%);
      }

      /* 质感立绘容器：多层次柔光描边投影（浅色立体通透，深色星光背光防融底） */
      #agy-gemini-pet-root .agp-visual {
        position: relative;
        width: 100%;
        height: 100%;
        transform-origin: center bottom;
        pointer-events: none;
        z-index: 2;
        will-change: transform;
        filter:
          drop-shadow(0 5px 10px rgba(36, 20, 68, 0.18))
          drop-shadow(0 1px 2px rgba(132, 92, 224, 0.14));
      }
      #agy-gemini-pet-root.is-dark .agp-visual {
        filter:
          drop-shadow(0 6px 14px rgba(12, 8, 28, 0.56))
          drop-shadow(0 0 8px rgba(186, 152, 255, 0.24));
      }

      /* dsh-pet A/B 双缓冲切换层：平滑淡入淡出 0 闪烁 */
      #agy-gemini-pet-root .agp-slot {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        opacity: 0;
        transition: opacity 0.18s cubic-bezier(0.22, 1, 0.36, 1);
        pointer-events: none;
      }
      #agy-gemini-pet-root .agp-slot.is-front { opacity: 1; }
      #agy-gemini-pet-root .agp-media {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        image-rendering: auto;
        -webkit-user-drag: none;
        pointer-events: none;
        display: none;
        transform: translateZ(0);
      }
      #agy-gemini-pet-root .agp-media.is-active { display: block; }

      #agy-gemini-pet-root .agp-fallback {
        position: absolute;
        inset: 4%;
        width: 92%;
        height: 92%;
        pointer-events: none;
        display: none;
      }
      #agy-gemini-pet-root.use-fallback .agp-fallback { display: block; }

      #agy-gemini-pet-root .agp-fest-overlay,
      #agy-gemini-pet-root .agp-work-overlay {
        position: absolute;
        inset: -8% -8% -4% -8%;
        pointer-events: none;
        z-index: 4;
      }
      #agy-gemini-pet-root .agp-work-overlay { z-index: 5; }
      #agy-gemini-pet-root .agp-fest-svg,
      #agy-gemini-pet-root .agp-work-svg { width: 100%; height: 100%; overflow: visible; }

      @keyframes agpToolWork {
        0%, 100% { transform: translateY(0px) rotate(-1.5deg); }
        35% { transform: translateY(-3px) rotate(1.8deg); }
        70% { transform: translateY(-1px) rotate(-1.2deg); }
      }
      @keyframes agpSpinCw {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      @keyframes agpSpinCcw {
        from { transform: rotate(360deg); }
        to { transform: rotate(0deg); }
      }
      @keyframes agpWrenchSwing {
        0%, 100% { transform: rotate(-16deg); }
        50% { transform: rotate(18deg); }
      }
      @keyframes agpLensScan {
        0%, 100% { transform: translate(0px, 0px) rotate(-6deg); }
        50% { transform: translate(-6px, -3px) rotate(8deg); }
      }

      @keyframes agpBreathe {
        0%, 100% { transform: translateY(0px) scaleY(1); }
        50% { transform: translateY(-1.8px) scaleY(1.012); }
      }
      @keyframes agpThink {
        0%, 100% { transform: translateY(0px) rotate(-1deg); }
        50% { transform: translateY(-4.5px) rotate(1.4deg); }
      }
      @keyframes agpWait {
        0%, 100% { transform: translateY(0px) scale(1); }
        42% { transform: translateY(-5.5px) scale(1.028); }
      }
      @keyframes agpSleep {
        0%, 100% { transform: scaleY(1) scaleX(1); }
        50% { transform: scaleY(1.035) scaleX(0.985); }
      }
      @keyframes agpAngry {
        0%, 100% { transform: translateX(0) rotate(0deg); }
        25% { transform: translateX(-3px) rotate(-2.4deg); }
        75% { transform: translateX(3px) rotate(2.4deg); }
      }
      @keyframes agpPalm {
        0% { transform: translateY(-8px) scale(1.06); }
        20% { transform: translateY(4px) scale(1.13, 0.87); }
        38% { transform: translate(-5px, 1px) rotate(-3.5deg); }
        56% { transform: translate(5px, -1px) rotate(3.5deg); }
        76% { transform: translate(-3px, 1px) rotate(-1.8deg); }
        100% { transform: translate(0, 0) scale(1); }
      }
      @keyframes agpEat {
        0%, 100% { transform: translateY(0px) rotate(0deg); }
        50% { transform: translateY(-2px) rotate(1.4deg); }
      }
      @keyframes agpSway {
        0%, 100% { transform: rotate(-6deg); }
        50% { transform: rotate(6deg); }
      }
      @keyframes agpFloatSlow {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-4px); }
      }
      @keyframes agpTwinkle {
        0%, 100% { opacity: 0.72; transform: scale(0.95); }
        50% { opacity: 1; transform: scale(1.08); }
      }

      #agy-gemini-pet-root .agp-visual.anim-idle { animation: agpBreathe 3.0s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-visual.anim-think { animation: agpThink 2.2s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-visual.anim-wait { animation: agpWait 1.15s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-visual.anim-sleep { animation: agpSleep 3.5s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-visual.anim-angry { animation: agpAngry 0.24s ease-in-out 4; }
      #agy-gemini-pet-root .agp-visual.anim-palm { animation: agpPalm 0.55s cubic-bezier(0.22, 1, 0.36, 1) 2; }
      #agy-gemini-pet-root .agp-visual.anim-eat { animation: agpEat 0.58s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-visual.anim-tool { animation: agpToolWork 0.9s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-sway { animation: agpSway 2.8s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-float-slow { animation: agpFloatSlow 2.6s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-twinkle { animation: agpTwinkle 2.1s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      #agy-gemini-pet-root .agp-spin-cw { animation: agpSpinCw 4.2s linear infinite; }
      #agy-gemini-pet-root .agp-spin-ccw { animation: agpSpinCcw 3.1s linear infinite; }
      #agy-gemini-pet-root .agp-wrench-swing { animation: agpWrenchSwing 1.15s ease-in-out infinite; }
      #agy-gemini-pet-root .agp-lens-scan { animation: agpLensScan 1.8s ease-in-out infinite; }
      #agy-gemini-pet-root.bubbles-off .agp-bubble,
      #agy-gemini-pet-root.bubbles-off .agp-status-pill { display: none !important; }

      /* 状态徽章 */
      #agy-gemini-pet-root .agp-status-pill {
        position: absolute;
        right: -4px;
        top: -4px;
        padding: 1px 6px;
        border-radius: 999px;
        font-size: 9.5px;
        font-weight: 600;
        color: #f8f4ff;
        background: linear-gradient(145deg, rgba(108, 76, 198, 0.88), rgba(66, 44, 134, 0.88));
        border: 1px solid rgba(212, 190, 255, 0.56);
        box-shadow: 0 2px 8px rgba(34, 18, 76, 0.28);
        opacity: 0;
        transform: scale(0.85);
        transition: opacity 0.18s ease, transform 0.18s ease;
        pointer-events: none;
        z-index: 6;
        white-space: nowrap;
      }
      #agy-gemini-pet-root .agp-status-pill.show { opacity: 1; transform: scale(1); }
      #agy-gemini-pet-root .agp-status-pill.is-alert {
        color: #fff3d6;
        border-color: rgba(246, 206, 126, 0.82);
        background: linear-gradient(145deg, rgba(176, 98, 44, 0.92), rgba(114, 54, 42, 0.92));
      }

      /* 紫水晶磨砂对话气泡（浅/深双主题优雅自适应，锚定头顶并动态防右边界裁切） */
      #agy-gemini-pet-root .agp-bubble {
        position: absolute;
        left: calc(50% + var(--agp-bubble-shift-x, 0px));
        bottom: calc(100% + 10px);
        transform: translateX(-50%) translateY(6px) scale(0.94);
        width: max-content;
        min-width: 92px;
        max-width: 224px;
        box-sizing: content-box;
        padding: 6px 11px 7px;
        border-radius: 13px;
        background: rgba(255, 252, 255, 0.94);
        color: #2b2144;
        border: 1px solid rgba(154, 122, 232, 0.36);
        box-shadow: 0 6px 18px rgba(54, 34, 108, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.85);
        backdrop-filter: blur(10px);
        font-family: "Microsoft YaHei UI", "PingFang SC", "Segoe UI", system-ui, sans-serif;
        font-size: 11.5px;
        font-weight: 500;
        line-height: 1.48;
        text-align: center;
        overflow-wrap: break-word;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        z-index: 7;
      }
      #agy-gemini-pet-root.is-dark .agp-bubble {
        background:
          radial-gradient(100% 80% at 18% 0%, rgba(196, 162, 255, 0.24), transparent 62%),
          linear-gradient(150deg, rgba(64, 44, 118, var(--agp-bubble-alpha, 0.84)), rgba(36, 24, 74, var(--agp-bubble-alpha, 0.86)));
        color: #f7f2ff;
        border-color: rgba(202, 178, 255, 0.52);
        box-shadow: 0 6px 20px rgba(18, 10, 44, 0.44), inset 0 1px 0 rgba(244, 232, 255, 0.26);
        text-shadow: 0 1px 2px rgba(20, 10, 48, 0.5);
      }
      #agy-gemini-pet-root .agp-bubble::before {
        content: "✦";
        position: absolute;
        top: -7px;
        left: 50%;
        transform: translateX(-50%);
        font-size: 9px;
        line-height: 12px;
        color: #d97706;
        text-shadow: 0 0 6px rgba(217, 119, 6, 0.45);
      }
      #agy-gemini-pet-root.is-dark .agp-bubble::before {
        color: #f6e2b4;
        text-shadow: 0 0 8px rgba(196, 162, 255, 0.85);
      }
      #agy-gemini-pet-root .agp-bubble.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0) scale(1);
      }
      #agy-gemini-pet-root .agp-bubble.is-alert {
        border-color: rgba(235, 166, 74, 0.82);
        box-shadow: 0 6px 20px rgba(217, 119, 6, 0.24);
      }

      /* 增强套件控制中心嵌入式桌宠设置面板 */
      .agp-embed-panel {
        border-radius: 12px;
        border: 1px solid rgba(148, 118, 224, 0.24);
        background: rgba(148, 118, 224, 0.04);
        overflow: hidden;
      }
      .agp-embed-panel * { box-sizing: border-box; }
      .agp-embed-panel .agp-m-tabs {
        padding: 7px 10px;
      }
      .agp-embed-panel.is-dark .agp-m-tab.active {
        color: #e2d4ff;
        background: rgba(167, 139, 250, 0.22);
      }
      .agp-embed-panel .agp-m-body {
        max-height: none;
        overflow: visible;
        padding: 10px 12px 12px;
      }
      .agp-embed-panel .agp-pool-list {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
      }
      .agp-embed-panel .agp-pool-item input[type="checkbox"] {
        appearance: auto !important;
        -webkit-appearance: checkbox !important;
        width: 15px !important;
        height: 15px !important;
        border-radius: 4px !important;
        background: transparent !important;
        accent-color: #7c3aed;
      }
      .agp-embed-panel .agp-pool-item input[type="checkbox"]::after {
        display: none !important;
        content: none !important;
      }
      .agp-embed-panel .agp-switch-row {
        padding: 7px 10px;
      }
      .agp-embed-panel .agp-switch-row input[type="checkbox"] {
        width: 38px;
        height: 22px;
      }
      .agp-embed-quickstrip {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding: 8px 10px 0;
      }
      @media (max-width: 600px) {
        .agp-embed-panel .agp-pool-list { grid-template-columns: 1fr; }
      }

      /* 飘浮表情粒子层 */
      #agy-gemini-pet-particles {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 9930;
        overflow: hidden;
      }
      .agp-particle {
        position: fixed;
        pointer-events: none;
        font-size: 14px;
        font-weight: 700;
        will-change: transform, opacity;
        animation: agpParticleFly 0.88s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      @keyframes agpParticleFly {
        0% { opacity: 1; transform: translate(0, 0) scale(0.72); }
        100% { opacity: 0; transform: translate(var(--dx, 0px), var(--dy, -46px)) scale(1.22); }
      }

      /* 全能互动、随机动作池与设置浮层菜单（z-index: 9940，侧向避让绝不盖住猫娘） */
      #agy-gemini-pet-menu {
        position: fixed;
        width: 316px;
        max-width: calc(100vw - 24px);
        max-height: min(520px, calc(100vh - 28px));
        display: none;
        flex-direction: column;
        border-radius: 16px;
        background: rgba(252, 250, 247, 0.97);
        color: #241d36;
        border: 1px solid rgba(154, 122, 232, 0.34);
        box-shadow: 0 18px 46px rgba(34, 20, 68, 0.22), 0 2px 8px rgba(34, 20, 68, 0.08);
        backdrop-filter: blur(14px);
        font-family: "Microsoft YaHei UI", "PingFang SC", "Segoe UI", system-ui, sans-serif;
        font-size: 12px;
        z-index: 9940;
        overflow: hidden;
      }
      #agy-gemini-pet-menu.open { display: flex; }
      #agy-gemini-pet-menu.is-dark {
        background: rgba(28, 24, 44, 0.97);
        color: #f3eeff;
        border-color: rgba(188, 162, 255, 0.36);
        box-shadow: 0 18px 50px rgba(0, 0, 0, 0.56);
        color-scheme: dark;
      }
      #agy-gemini-pet-menu * { box-sizing: border-box; }
      .agp-m-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 12px 8px;
        border-bottom: 1px solid rgba(148, 118, 224, 0.16);
      }
      .agp-m-title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 700;
        font-size: 13px;
      }
      .agp-m-aff {
        font-size: 11px;
        font-weight: 600;
        color: #d9468f;
        background: rgba(217, 70, 143, 0.12);
        padding: 2px 7px;
        border-radius: 999px;
      }
      .agp-m-close {
        border: none;
        background: transparent;
        color: inherit;
        opacity: 0.65;
        cursor: pointer;
        font-size: 15px;
        width: 24px;
        height: 24px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .agp-m-close:hover { opacity: 1; background: rgba(148, 118, 224, 0.14); }
      .agp-m-tabs {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 4px;
        padding: 7px 10px;
        border-bottom: 1px solid rgba(148, 118, 224, 0.14);
      }
      .agp-m-tab {
        border: 1px solid transparent;
        background: transparent;
        color: inherit;
        opacity: 0.72;
        padding: 5px 4px;
        border-radius: 9px;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .agp-m-tab.active {
        opacity: 1;
        background: rgba(139, 92, 246, 0.16);
        border-color: rgba(139, 92, 246, 0.42);
        color: #6d28d9;
      }
      #agy-gemini-pet-menu.is-dark .agp-m-tab.active {
        color: #e2d4ff;
        background: rgba(167, 139, 250, 0.22);
      }
      .agp-m-body {
        padding: 10px 12px 12px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .agp-m-section-label {
        font-size: 11px;
        font-weight: 700;
        opacity: 0.68;
        letter-spacing: 0.02em;
        margin-top: 2px;
      }
      .agp-m-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .agp-m-chip-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .agp-chip {
        border: 1px solid rgba(148, 118, 224, 0.26);
        background: rgba(148, 118, 224, 0.07);
        color: inherit;
        border-radius: 999px;
        padding: 4px 9px;
        font-size: 11px;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .agp-chip:hover {
        background: rgba(148, 118, 224, 0.18);
        border-color: rgba(148, 118, 224, 0.5);
      }
      .agp-chip.active {
        background: linear-gradient(135deg, #7c3aed, #db2777);
        border-color: transparent;
        color: #fff;
        font-weight: 600;
      }
      .agp-pool-list {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .agp-pool-item {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 6px 8px;
        border-radius: 10px;
        border: 1px solid rgba(148, 118, 224, 0.18);
        background: rgba(148, 118, 224, 0.05);
      }
      .agp-pool-item label {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 7px;
        cursor: pointer;
      }
      .agp-pool-item input[type="checkbox"] {
        accent-color: #7c3aed;
        width: 14px;
        height: 14px;
        cursor: pointer;
        flex: none;
      }
      .agp-pool-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .agp-pool-name {
        font-weight: 600;
        font-size: 11.5px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .agp-pool-desc {
        font-size: 10px;
        opacity: 0.68;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .agp-try-btn {
        flex: none;
        border: 1px solid rgba(148, 118, 224, 0.34);
        background: rgba(148, 118, 224, 0.12);
        color: inherit;
        border-radius: 8px;
        padding: 3px 7px;
        font-size: 10.5px;
        cursor: pointer;
      }
      .agp-try-btn:hover {
        background: #7c3aed;
        border-color: #7c3aed;
        color: #fff;
      }
      .agp-btn-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 6px;
      }
      .agp-action-btn {
        border: 1px solid rgba(148, 118, 224, 0.24);
        background: rgba(148, 118, 224, 0.08);
        color: inherit;
        border-radius: 10px;
        padding: 6px 8px;
        font-size: 11.5px;
        font-weight: 500;
        text-align: left;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .agp-action-btn:hover {
        background: rgba(139, 92, 246, 0.18);
        border-color: rgba(139, 92, 246, 0.48);
      }
      .agp-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 5px 8px;
        border-radius: 10px;
        background: rgba(148, 118, 224, 0.06);
      }
      .agp-switch-row input[type="checkbox"] {
        accent-color: #7c3aed;
        width: 15px;
        height: 15px;
        cursor: pointer;
      }
      .agp-range-box {
        display: flex;
        flex-direction: column;
        gap: 5px;
        padding: 7px 9px;
        border-radius: 10px;
        background: rgba(148, 118, 224, 0.06);
      }
      .agp-range-box input[type="range"] {
        width: 100%;
        accent-color: #7c3aed;
        cursor: pointer;
      }
      .agp-todo-form {
        display: flex;
        gap: 5px;
      }
      .agp-todo-input {
        flex: 1;
        min-width: 0;
        padding: 5px 8px;
        border-radius: 8px;
        border: 1px solid rgba(148, 118, 224, 0.34);
        background: rgba(255, 255, 255, 0.72);
        color: inherit;
        font-size: 11.5px;
        outline: none;
      }
      #agy-gemini-pet-menu.is-dark .agp-todo-input {
        background: rgba(16, 12, 32, 0.65);
      }
      .agp-todo-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .agp-todo-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 4px 8px;
        border-radius: 8px;
        background: rgba(148, 118, 224, 0.1);
        font-size: 11px;
        cursor: pointer;
      }
      .agp-todo-item:hover { text-decoration: line-through; opacity: 0.8; }

      @media (prefers-reduced-motion: reduce) {
        #agy-gemini-pet-root .agp-slot { transition: none; }
        #agy-gemini-pet-root .agp-visual { animation: none !important; }
      }
    `;
    document.head.appendChild(styleEl);
  }

  // ---- A/B 双缓冲渲染切换（复刻 dsh-pet 零闪烁质感核心） ----
  function resolveVisualAction() {
    const now = Date.now();
    let desired = 'idle';
    if (sleeping) desired = 'sleep';
    else if (overrideAction && now < overrideUntil) desired = overrideAction;
    else if (isDragging) desired = 'drag';
    else if (workState !== 'idle') desired = workState;
    else if (isFalling && Math.abs(vy) > 130) desired = 'drag';
    else if (roamMode === 'walk') desired = 'walk';
    else desired = 'idle';

    // 省电静帧或无待机 WebM 时自然眨眼
    const hasIdleWebm = prefs.useWebm && !!assetManifest.webm.idle;
    if (desired === 'idle' && !hasIdleWebm && assetManifest.sprites.idle_blink) {
      if (now >= nextBlinkAt) {
        blinkUntil = now + 140;
        nextBlinkAt = now + (Math.random() < 0.22 ? 320 : 3200 + Math.random() * 2800);
      }
      if (now < blinkUntil) return { actionId: 'idle', spriteKey: 'idle_blink', preferWebm: false };
    }

    const actDef = ACTIONS[desired] || ACTIONS.idle;
    return {
      actionId: desired,
      spriteKey: actDef.sprite || 'idle',
      webmKey: actDef.webm || actDef.sprite || 'idle',
      preferWebm: !!(prefs.useWebm && assetManifest.webm[actDef.webm || actDef.sprite || 'idle']),
    };
  }

  async function syncVisualMedia(force = false) {
    if (disposed || !rootEl || !visualEl) return;
    const plan = resolveVisualAction();
    currentAction = plan.actionId;

    const actDef = ACTIONS[plan.actionId] || ACTIONS.idle;
    const animClass = plan.preferWebm ? '' : (actDef.animClass || '');
    visualEl.className = `agp-visual${animClass ? ' ' + animClass : ''}`;

    // 同步场景专属动态道具叠层（思考云泡 / 拿一堆工具 / 检索放大镜 / 代码光笔 / 流式小键盘等）
    if (workOverlayEl && shownWorkOverlay !== plan.actionId) {
      shownWorkOverlay = plan.actionId;
      workOverlayEl.innerHTML = buildWorkOverlaySvg(plan.actionId);
    }

    const webmRel = plan.preferWebm ? assetManifest.webm[plan.webmKey] : '';
    const spriteRel = assetManifest.sprites[plan.spriteKey] || assetManifest.sprites.idle || '';
    const mediaRel = webmRel || spriteRel;

    if (!mediaRel) {
      rootEl.classList.add('use-fallback');
      return;
    }
    rootEl.classList.remove('use-fallback');

    const mediaKey = `${webmRel ? 'v' : 'i'}:${mediaRel}`;
    if (!force && mediaKey === shownMediaKey) return;
    shownMediaKey = mediaKey;

    const blobUrl = await fetchAssetBlobUrl(mediaRel);
    if (disposed || !blobUrl || mediaKey !== shownMediaKey) return;

    const nextIdx = activeSlot === 0 ? 1 : 0;
    const nextSlot = slotEls[nextIdx];
    const prevSlot = slotEls[activeSlot];
    if (!nextSlot) return;

    const commitSwap = () => {
      if (disposed || mediaKey !== shownMediaKey) return;
      nextSlot.wrap.classList.add('is-front');
      if (prevSlot && prevSlot !== nextSlot) {
        prevSlot.wrap.classList.remove('is-front');
        setTimeout(() => {
          if (prevSlot && !prevSlot.wrap.classList.contains('is-front')) {
            try { prevSlot.video.pause(); } catch {}
          }
        }, 210);
      }
      activeSlot = nextIdx;
    };

    if (webmRel) {
      nextSlot.img.classList.remove('is-active');
      nextSlot.video.classList.add('is-active');
      nextSlot.video.loop = true;
      nextSlot.video.muted = true;
      nextSlot.video.playsInline = true;
      if (nextSlot.video.src !== blobUrl) {
        nextSlot.video.src = blobUrl;
        nextSlot.video.load();
      }
      const tryPlay = () => {
        nextSlot.video.play().then(commitSwap).catch(commitSwap);
      };
      if (nextSlot.video.readyState >= 2) tryPlay();
      else nextSlot.video.addEventListener('canplay', tryPlay, { once: true });
    } else {
      try { nextSlot.video.pause(); } catch {}
      nextSlot.video.classList.remove('is-active');
      nextSlot.img.classList.add('is-active');
      if (nextSlot.img.src !== blobUrl) {
        nextSlot.img.onload = commitSwap;
        nextSlot.img.src = blobUrl;
        if (nextSlot.img.complete) commitSwap();
      } else {
        commitSwap();
      }
    }
  }

  // ---- 对话气泡 & 表情粒子 ----
  function pickLine(actionId) {
    const act = ACTIONS[actionId] || ACTIONS.idle;
    if (actionId === 'festival') {
      const fid = getActiveFestivalId();
      const f = FESTIVALS[fid] || FESTIVALS.none;
      const arr = isZh() ? f.randomLinesZh : f.randomLinesEn;
      return arr[Math.floor(Math.random() * arr.length)] || (isZh() ? f.greetingZh : f.greetingEn);
    }
    const list = isZh() ? act.linesZh : act.linesEn;
    if (!Array.isArray(list) || !list.length) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  function positionBubbleSafe() {
    if (disposed || !bubbleEl || !rootEl || prefs.showBubbles === false) return;
    const sz = prefs.sizePx;
    const cr = prefs.positionMode === 'composer' ? findComposerRect() : null;
    // 右边界严格收在聊天框右圆角之内与视口右沿之内，避免紧挨侧栏分隔线造成字符裁切
    const safeRight = cr
      ? Math.min(window.innerWidth - 12, cr.right - 2)
      : window.innerWidth - 12;
    const safeLeft = cr
      ? Math.max(10, cr.left + 4)
      : 10;
    const bw = Math.min(252, Math.max(96, bubbleEl.offsetWidth || 184));
    const centerX = x + sz * 0.5;
    let shiftX = 0;
    if (centerX + bw * 0.5 > safeRight) {
      shiftX = safeRight - (centerX + bw * 0.5);
    }
    if (centerX + shiftX - bw * 0.5 < safeLeft) {
      shiftX = safeLeft - (centerX - bw * 0.5);
    }
    bubbleEl.style.setProperty('--agp-bubble-shift-x', `${Math.round(shiftX)}px`);
  }

  function showBubble(text, durationMs = 4200, isAlert = false) {
    if (disposed || !bubbleEl || !text) return;
    if (prefs.showBubbles === false) {
      bubbleEl.classList.remove('show');
      return;
    }
    if ((prefs.dndMode || prefs.quietMode) && !isAlert) return;
    bubbleEl.textContent = text;
    bubbleEl.classList.toggle('is-alert', !!isAlert);
    positionBubbleSafe();
    bubbleEl.classList.add('show');
    requestAnimationFrame(() => positionBubbleSafe());
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      if (bubbleEl) bubbleEl.classList.remove('show');
    }, Math.max(1600, durationMs));
  }

  function setStatusPill(text, isAlert = false) {
    if (!statusPillEl) return;
    if (!text || prefs.showBubbles === false) {
      statusPillEl.classList.remove('show', 'is-alert');
      statusPillEl.textContent = '';
      return;
    }
    statusPillEl.textContent = text;
    statusPillEl.classList.toggle('is-alert', !!isAlert);
    statusPillEl.classList.add('show');
  }

  function syncBubbleToggleUi() {
    const on = prefs.showBubbles !== false;
    rootEl?.classList.toggle('bubbles-off', !on);
    if (!on) {
      clearTimeout(bubbleTimer);
      bubbleEl?.classList.remove('show');
      statusPillEl?.classList.remove('show');
    }
  }

  function setBubblesEnabled(enabled) {
    prefs.showBubbles = !!enabled;
    savePrefs();
    syncBubbleToggleUi();
    // 切换气泡显隐时立即自适应重新对齐：关闭文字框时尽量贴右，开启文字框时保证不遮挡前提下尽量靠右
    if (prefs.positionMode === 'composer' && !isDragging && !isFalling) {
      syncPositionForResize();
    }
    if (prefs.showBubbles !== false) positionBubbleSafe();
    refreshAllControlPanels();
    return prefs.showBubbles;
  }

  function spawnParticles(emojis = ['✦', '★', '♥'], count = 5) {
    if (disposed || !particlesLayerEl || !rootEl) return;
    const rect = rootEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.35;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'agp-particle';
      p.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      p.style.left = `${(cx + (Math.random() * 44 - 22)).toFixed(1)}px`;
      p.style.top = `${(cy + (Math.random() * 20 - 10)).toFixed(1)}px`;
      p.style.color = i % 2 === 0 ? '#f472b6' : '#fbbf24';
      p.style.setProperty('--dx', `${((Math.random() - 0.5) * 76).toFixed(1)}px`);
      p.style.setProperty('--dy', `${(-34 - Math.random() * 42).toFixed(1)}px`);
      particlesLayerEl.appendChild(p);
      setTimeout(() => p.remove(), 900);
    }
  }

  // ---- 60fps 反重力星辰拖尾与冲击波 Canvas（空闲自动休眠 0% CPU） ----
  function resizeFxCanvas() {
    if (!fxCanvas || !fxCtx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const tw = Math.round(w * dpr);
    const th = Math.round(h * dpr);
    if (fxCanvas.width !== tw || fxCanvas.height !== th) {
      fxCanvas.width = tw;
      fxCanvas.height = th;
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function drawFourPointStar(ctx, cx, cy, r, color, alpha, rot) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = r * 2.2;
    ctx.beginPath();
    const inner = r * 0.26;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : inner;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function spawnFxStar(originX, originY, dirX, dirY, intense = false) {
    const palette = ['#b79dff', '#f497d0', '#fce5a8', '#8db6ff', '#e7c6ff', '#ffffff'];
    const color = palette[Math.floor(Math.random() * palette.length)];
    const roll = Math.random();
    const kind = roll < (intense ? 0.45 : 0.3) ? 'star' : (roll < 0.58 ? 'ring' : 'dot');
    fxParticles.push({
      x: originX + (Math.random() - 0.5) * 32,
      y: originY + (Math.random() - 0.5) * 36,
      vx: dirX * (42 + Math.random() * 64) + (Math.random() - 0.5) * 26,
      vy: dirY * (20 + Math.random() * 30) - (14 + Math.random() * 24),
      size: kind === 'star' ? (intense ? 4.8 + Math.random() * 4.8 : 3.4 + Math.random() * 3.2) : (kind === 'ring' ? 2.8 + Math.random() * 2.8 : 1.8 + Math.random() * 2.4),
      life: 0,
      maxLife: 0.58 + Math.random() * 0.55,
      color,
      kind,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 3.4,
    });
    if (fxParticles.length > 100) fxParticles.shift();
  }

  function spawnShockwave(cx, cy) {
    shockwaves.push({ x: cx, y: cy, r: 10, maxR: Math.max(85, prefs.sizePx * 1.35), life: 0, maxLife: 0.52, color: '#fbbf24' });
    shockwaves.push({ x: cx, y: cy, r: 6, maxR: Math.max(66, prefs.sizePx * 1.05), life: 0, maxLife: 0.44, color: '#c084fc' });
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16;
      spawnFxStar(cx, cy, Math.cos(ang) * 2.2, Math.sin(ang) * 1.8, true);
    }
    ensureLoop();
  }

  function drawRibbon(ctx, pts, colorRgbaFn, baseWidth) {
    if (pts.length < 2) return;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const frac = i / pts.length;
      const alpha = frac * Math.max(0, 1 - b.life / 0.5) * 0.66;
      if (alpha <= 0.01) continue;
      ctx.save();
      const col = colorRgbaFn(alpha);
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 1.4 + frac * baseWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  function renderFx(dt, nowSec) {
    if (!fxCtx || !fxCanvas) return false;
    resizeFxCanvas();
    const w = window.innerWidth;
    const h = window.innerHeight;
    fxCtx.clearRect(0, 0, w, h);

    const sz = prefs.sizePx;
    const cx = x + sz * 0.5;
    const cy = y + sz * 0.54;
    const footY = y + sz * FEET_RATIO;

    const gliding = roamMode === 'walk' && !sleeping && !isDragging;
    const flying = isFalling && Math.hypot(vx, vy) > 120;
    const activeAura = gliding || flying || isDragging;

    fxGlowAlpha += ((activeAura ? 1 : 0) - fxGlowAlpha) * Math.min(1, dt * 7);

    if (fxGlowAlpha > 0.02) {
      fxCtx.save();
      const pulse = 1 + Math.sin(nowSec * 5.2) * 0.06;
      const rx = sz * 0.42 * pulse;
      const ry = sz * 0.125 * pulse;

      const grad = fxCtx.createRadialGradient(cx, footY, 2, cx, footY, rx * 1.45);
      grad.addColorStop(0, `rgba(192, 156, 255, ${(0.44 * fxGlowAlpha).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(244, 151, 208, ${(0.22 * fxGlowAlpha).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(130, 100, 255, 0)');
      fxCtx.fillStyle = grad;
      fxCtx.beginPath();
      fxCtx.ellipse(cx, footY, rx * 1.45, ry * 2.0, 0, 0, Math.PI * 2);
      fxCtx.fill();

      fxCtx.shadowColor = 'rgba(196, 168, 255, 0.85)';
      fxCtx.shadowBlur = 8;
      fxCtx.strokeStyle = `rgba(208, 184, 255, ${(0.84 * fxGlowAlpha).toFixed(3)})`;
      fxCtx.lineWidth = 1.6;
      fxCtx.beginPath();
      fxCtx.ellipse(cx, footY, rx, ry, 0, 0, Math.PI * 2);
      fxCtx.stroke();

      fxCtx.setLineDash([5, 5]);
      fxCtx.lineDashOffset = -nowSec * 38;
      fxCtx.shadowColor = 'rgba(250, 224, 150, 0.8)';
      fxCtx.strokeStyle = `rgba(252, 228, 164, ${(0.82 * fxGlowAlpha).toFixed(3)})`;
      fxCtx.lineWidth = 1.3;
      fxCtx.beginPath();
      fxCtx.ellipse(cx, footY, rx * 0.7, ry * 0.7, 0, 0, Math.PI * 2);
      fxCtx.stroke();
      fxCtx.setLineDash([]);

      for (let k = 0; k < 2; k++) {
        const ang = nowSec * 3.4 + k * Math.PI;
        drawFourPointStar(fxCtx, cx + Math.cos(ang) * rx, footY + Math.sin(ang) * ry, Math.max(4, sz * 0.048), k === 0 ? '#fce6a6' : '#f4a2d8', fxGlowAlpha * 0.95, nowSec * 2);
      }

      for (let s = 0; s < 4; s++) {
        const phase = (nowSec * 1.4 + s * 0.25) % 1;
        const offsetX = Math.sin(s * 2.1 + nowSec * 0.9) * rx * 0.76;
        const sy0 = footY - phase * (sz * 0.44);
        const streakLen = 10 + (1 - phase) * 12;
        const sa = Math.sin(phase * Math.PI) * 0.55 * fxGlowAlpha;
        fxCtx.strokeStyle = s % 2 === 0 ? `rgba(206, 182, 255, ${sa.toFixed(3)})` : `rgba(250, 224, 164, ${sa.toFixed(3)})`;
        fxCtx.lineWidth = 1.2;
        fxCtx.beginPath();
        fxCtx.moveTo(cx + offsetX, sy0);
        fxCtx.lineTo(cx + offsetX, sy0 - streakLen);
        fxCtx.stroke();
      }
      fxCtx.restore();
    }

    if (gliding || flying) {
      const trailDir = gliding ? -roamDir : (vx >= 0 ? -1 : 1);
      const waveA = Math.sin(nowSec * 7.5) * 8;
      const waveB = Math.cos(nowSec * 7.5) * 8;
      trailRibbonA.push({ x: cx + trailDir * 10, y: cy + 6 + waveA, life: 0 });
      trailRibbonB.push({ x: cx + trailDir * 10, y: cy + 12 + waveB, life: 0 });
      if (trailRibbonA.length > 22) trailRibbonA.shift();
      if (trailRibbonB.length > 22) trailRibbonB.shift();
    }
    for (const arr of [trailRibbonA, trailRibbonB]) {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].life += dt;
        if (arr[i].life > 0.5) arr.splice(i, 1);
      }
    }
    drawRibbon(fxCtx, trailRibbonA, (a) => `rgba(184, 152, 255, ${a.toFixed(3)})`, 5.0);
    drawRibbon(fxCtx, trailRibbonB, (a) => `rgba(246, 168, 222, ${(a * 0.85).toFixed(3)})`, 3.6);

    const spawnRate = flying ? 44 : gliding ? 30 : (isDragging ? 20 : 0);
    fxSpawnAcc += spawnRate * dt;
    while (fxSpawnAcc >= 1) {
      fxSpawnAcc -= 1;
      if (gliding) spawnFxStar(cx - roamDir * 12, cy + 8, -roamDir, 0, true);
      else if (flying) {
        const spd = Math.hypot(vx, vy) || 1;
        spawnFxStar(cx, cy, -vx / spd, -vy / spd, true);
      } else if (isDragging) spawnFxStar(cx, footY - 8, 0, 0.5, true);
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        shockwaves.splice(i, 1);
        continue;
      }
      const p = sw.life / sw.maxLife;
      const rad = sw.r + (sw.maxR - sw.r) * (1 - Math.pow(1 - p, 3));
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, (1 - p) * 0.85);
      fxCtx.strokeStyle = sw.color;
      fxCtx.shadowColor = sw.color;
      fxCtx.shadowBlur = 12;
      fxCtx.lineWidth = 3.2 * (1 - p * 0.65);
      fxCtx.beginPath();
      fxCtx.arc(sw.x, sw.y, rad, 0, Math.PI * 2);
      fxCtx.stroke();
      fxCtx.restore();
    }

    for (let i = fxParticles.length - 1; i >= 0; i--) {
      const p = fxParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        fxParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.94, dt * 60);
      p.vy -= 16 * dt;
      p.rot += p.vrot * dt;
      const prog = p.life / p.maxLife;
      const alpha = prog < 0.18 ? (prog / 0.18) : (1 - (prog - 0.18) / 0.82);
      const psz = p.size * (1 - prog * 0.28);
      if (p.kind === 'star') drawFourPointStar(fxCtx, p.x, p.y, psz, p.color, alpha * 0.95, p.rot);
      else if (p.kind === 'ring') {
        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, alpha * 0.78);
        fxCtx.strokeStyle = p.color;
        fxCtx.lineWidth = 1.2;
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, psz, 0, Math.PI * 2);
        fxCtx.stroke();
        fxCtx.restore();
      } else {
        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, alpha * 0.88);
        fxCtx.fillStyle = p.color;
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, psz, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();
      }
    }

    return activeAura || fxGlowAlpha > 0.02 || fxParticles.length > 0 || trailRibbonA.length > 0 || shockwaves.length > 0;
  }

  // ---- 停靠定位（始终自动贴合聊天输入框顶边：粘贴图片/多行输入变高/侧栏伸缩时零延迟跟随对齐） ----
  function findComposerTarget() {
    const selectors = [
      '[data-testid="agent-input-box"]',
      '#antigravity\\.agentSidePanelInputBox',
      '.surface-composer',
      'form textarea[placeholder]',
      '[contenteditable="true"][role="textbox"]',
      '.chat-input-box',
      'textarea',
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const el of nodes) {
        const r = el.getBoundingClientRect();
        if (r.width >= 200 && r.height >= 26 && r.bottom > 100 && r.top < window.innerHeight) {
          const boxEl = el.closest('[data-testid="agent-input-box"]') || el.closest('form, .surface-composer, .rounded-2xl, .rounded-xl') || el;
          const cardEl =
            boxEl.querySelector?.('.surface-composer, [id="antigravity.agentSidePanelInputBox"]') ||
            (boxEl.matches?.('.surface-composer') ? boxEl : null);
          const br = boxEl.getBoundingClientRect();
          const cr = cardEl ? cardEl.getBoundingClientRect() : null;
          const validBox = br.width >= 200 && br.width <= window.innerWidth * 0.98 && br.height <= window.innerHeight * 0.88;
          const validCard = cr && cr.width >= 200 && cr.height >= 26 && cr.height <= window.innerHeight * 0.88;
          if (validBox || validCard) {
            // 取整体外框与输入卡片两者更靠上的顶边，避免图片预览条/附件条展开时遮住内容
            const top = validBox && validCard ? Math.min(br.top, cr.top) : (validBox ? br.top : cr.top);
            const left = validCard ? cr.left : br.left;
            const right = validCard ? cr.right : br.right;
            const bottom = validCard ? cr.bottom : br.bottom;
            const hostEl = boxEl.closest?.('[data-testid="conversation-view"]') || boxEl.parentElement || null;
            return {
              boxEl,
              cardEl,
              hostEl,
              rect: { left, top, right, bottom, width: right - left, height: bottom - top },
            };
          }
          return {
            boxEl: el,
            cardEl: null,
            hostEl: el.parentElement || null,
            rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
          };
        }
      }
    }
    return null;
  }

  function findComposerRect() {
    return findComposerTarget()?.rect || null;
  }

  function defaultComposerOffsetRight(sz = prefs.sizePx) {
    // 512x512 透明立绘右侧约有 21.5% 透明留白：
    // - 关闭文字气泡（不要字）：负偏移补偿透明留白，角色实体尽量贴紧输入框最右角，最大化阅读空间
    // - 开启文字气泡（默认要字）：保留安全右边距并配合气泡防裁切钳位，在不遮挡对话与气泡字的前提下尽量靠右
    if (prefs.showBubbles === false) {
      return -Math.round(sz * 0.16);
    }
    return Math.max(10, Math.round(sz * 0.14));
  }

  function computeComposerCoords(cr) {
    const sz = prefs.sizePx;
    if (!cr) {
      return clampCoords(window.innerWidth - sz - 12, window.innerHeight - sz - 116);
    }
    const minOffset = -Math.round(sz * 0.22);
    const maxOffset = Math.max(12, cr.width - sz + Math.round(sz * 0.16));
    const rawOffset =
      prefs.composerOffsetRight !== null &&
      prefs.composerOffsetRight !== undefined &&
      Number.isFinite(Number(prefs.composerOffsetRight))
        ? Number(prefs.composerOffsetRight)
        : defaultComposerOffsetRight(sz);
    const offsetR = Math.max(minOffset, Math.min(maxOffset, rawOffset));
    // 鞋底基线精确贴合输入框最顶沿（含粘贴图片/附件条扩展后的新顶沿）
    return clampCoords(cr.right - sz - offsetR, cr.top - sz * FEET_RATIO + 4);
  }

  function scheduleComposerAlign() {
    if (disposed || alignQueued) return;
    alignQueued = true;
    queueMicrotask(() => {
      alignQueued = false;
      if (disposed) return;
      syncPositionForResize();
    });
  }

  function ensureComposerObserver() {
    if (disposed || typeof ResizeObserver !== 'function') return;
    const target = findComposerTarget();
    if (!target) return;
    const nextEls = [target.boxEl, target.cardEl, target.hostEl].filter(Boolean);
    const unchanged =
      nextEls.length === observedComposerEls.length &&
      nextEls.every((el, idx) => el === observedComposerEls[idx] && el.isConnected);
    if (unchanged && composerResizeObserver) return;

    try { composerResizeObserver?.disconnect(); } catch {}
    composerResizeObserver = new ResizeObserver(() => {
      if (disposed) return;
      scheduleComposerAlign();
    });
    observedComposerEls = [];
    for (const el of nextEls) {
      try {
        composerResizeObserver.observe(el);
        observedComposerEls.push(el);
      } catch {}
    }
  }

  function clampCoords(nx, ny) {
    const sz = prefs.sizePx;
    const pad = 6;
    // 无文字气泡时允许利用透明画布右侧留白贴近窗口右边缘；有文字气泡时保留右边安全间距防止气泡与状态徽章被遮挡
    const rightAllow = prefs.showBubbles === false ? Math.round(sz * 0.12) : -8;
    const maxX = Math.max(pad, window.innerWidth - sz + rightAllow);
    const maxY = Math.max(pad, window.innerHeight - sz - pad);
    return {
      x: Math.max(pad, Math.min(maxX, nx)),
      y: Math.max(pad, Math.min(maxY, ny)),
    };
  }

  function applyRootPosition() {
    if (!rootEl) return;
    const sz = prefs.sizePx;
    rootEl.style.width = `${sz}px`;
    rootEl.style.height = `${sz}px`;
    rootEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    if (bubbleEl && bubbleEl.classList.contains('show')) {
      positionBubbleSafe();
    }
    if (shadowEl) {
      const airborne = isDragging || isFalling || roamMode === 'walk';
      shadowEl.style.opacity = airborne ? '0.35' : '0.92';
      shadowEl.style.transform = airborne ? 'translateX(-50%) scale(0.74)' : 'translateX(-50%) scale(1)';
    }
  }

  function dockToComposer(announce = false) {
    prefs.positionMode = 'composer';
    prefs.composerOffsetRight = null;
    prefs.rx = null;
    prefs.ry = null;
    vx = 0;
    vy = 0;
    isFalling = false;
    roamMode = 'idle';
    ensureComposerObserver();
    const cr = findComposerRect();
    const clamped = computeComposerCoords(cr);
    x = clamped.x;
    y = clamped.y;
    applyRootPosition();
    if (menuOpen) positionMenu();
    savePrefs();
    if (announce) {
      squashX = 1.15;
      squashY = 0.86;
      ensureLoop();
      showBubble(t('咻~ 稳稳停回输入框右上角啦 ✦', 'Snapped neatly back above the composer ✦'), 2600);
    }
  }

  function syncPositionForResize() {
    if (isDragging || isFalling) return;
    if (prefs.positionMode === 'composer') {
      ensureComposerObserver();
      const cr = findComposerRect();
      if (roamMode === 'walk') {
        // 巡游滑行期间同样实时贴紧输入框顶边高度（粘贴图片变高时同步上浮）
        if (cr) {
          const sz = prefs.sizePx;
          const ny = clampCoords(x, cr.top - sz * FEET_RATIO + 4).y;
          if (Math.abs(ny - y) > 0.5) {
            y = ny;
            applyRootPosition();
          }
        }
        return;
      }
      const c = computeComposerCoords(cr);
      if (Math.abs(c.x - x) > 0.4 || Math.abs(c.y - y) > 0.4) {
        x = c.x;
        y = c.y;
        applyRootPosition();
        if (menuOpen) positionMenu();
      }
    } else if (roamMode !== 'walk' && typeof prefs.rx === 'number' && typeof prefs.ry === 'number') {
      const c = clampCoords(prefs.rx * window.innerWidth, prefs.ry * window.innerHeight);
      if (Math.abs(c.x - x) > 0.4 || Math.abs(c.y - y) > 0.4) {
        x = c.x;
        y = c.y;
        applyRootPosition();
        if (menuOpen) positionMenu();
      }
    }
  }

  // ---- 主动画帧循环（动态休眠机制：静止无特效时自动停帧，保证 0% 空闲 CPU） ----
  function needsActiveLoop() {
    const now = Date.now();
    return (
      isDragging ||
      isFalling ||
      roamMode === 'walk' ||
      now < shakeUntil ||
      Math.abs(squashX - 1) > 0.005 ||
      Math.abs(squashY - 1) > 0.005 ||
      Math.abs(tiltDeg) > 0.1 ||
      fxGlowAlpha > 0.02 ||
      fxParticles.length > 0 ||
      trailRibbonA.length > 0 ||
      shockwaves.length > 0
    );
  }

  function ensureLoop() {
    if (disposed || rafId) return;
    lastTickMs = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function tick(now) {
    rafId = 0;
    if (disposed) return;
    const dt = Math.min(MAX_STEP_DT, Math.max(0.001, (now - lastTickMs) / 1000));
    lastTickMs = now;
    const nowMs = Date.now();
    const sz = prefs.sizePx;

    squashX += (1 - squashX) * Math.min(1, dt * 13);
    squashY += (1 - squashY) * Math.min(1, dt * 13);
    if (!isDragging) tiltDeg += (0 - tiltDeg) * Math.min(1, dt * 10);

    // 抛掷重力与反弹物理
    if (!isDragging && isFalling) {
      const floorY = Math.max(8, window.innerHeight - sz - 8);
      const minX = 6;
      const maxX = Math.max(6, window.innerWidth - sz - 6);
      vy += GRAVITY * dt;
      x += vx * dt;
      y += vy * dt;

      if (x <= minX) {
        x = minX;
        vx = Math.abs(vx) * RESTITUTION;
        squashX = 0.85;
        squashY = 1.15;
      } else if (x >= maxX) {
        x = maxX;
        vx = -Math.abs(vx) * RESTITUTION;
        squashX = 0.85;
        squashY = 1.15;
      }
      if (y <= 6) {
        y = 6;
        vy = Math.abs(vy) * 0.35;
      }
      if (y >= floorY) {
        y = floorY;
        if (Math.abs(vy) > 190) {
          vy = -Math.abs(vy) * RESTITUTION;
          squashX = 1.22;
          squashY = 0.78;
          playSound('land');
        } else {
          vy = 0;
        }
        vx *= Math.pow(GROUND_FRICTION, dt * 60);
        if (vy === 0 && Math.abs(vx) < 16) {
          vx = 0;
          isFalling = false;
          prefs.positionMode = 'free';
          prefs.rx = x / Math.max(1, window.innerWidth);
          prefs.ry = y / Math.max(1, window.innerHeight);
          savePrefs();
          syncVisualMedia();
        }
      }
    }

    // 反重力星辰滑行巡游（沿输入框顶边或当前水平线优雅滑行一段再稳稳停驻）
    if (!isDragging && !isFalling && roamMode === 'walk') {
      if (nowMs >= roamEndAt || sleeping || workState !== 'idle' || prefs.fixedMode) {
        roamMode = 'idle';
        facing = 1;
        if (prefs.positionMode === 'composer') syncPositionForResize();
        syncVisualMedia();
      } else {
        const cr = prefs.positionMode === 'composer' ? findComposerRect() : null;
        const rightPadComp = Math.round(sz * 0.14);
        const leftLimit = cr ? Math.max(6, cr.left - rightPadComp) : 12;
        const rightLimit = cr ? Math.min(window.innerWidth - sz - 6, cr.right - sz + rightPadComp) : Math.max(12, window.innerWidth - sz - 12);
        const speed = Math.max(48, sz * 0.62);
        x += roamDir * speed * dt;
        if (cr) {
          y = clampCoords(x, cr.top - sz * FEET_RATIO + 4).y;
        }
        if (x <= leftLimit) {
          x = leftLimit;
          roamDir = 1;
          facing = 1;
        } else if (x >= rightLimit) {
          x = rightLimit;
          roamDir = -1;
          facing = -1;
        }
      }
    }

    // 五连戳「老吴撼地掌」局部震屏
    if (nowMs < shakeUntil) {
      const amp = 8 * ((shakeUntil - nowMs) / 480);
      x = shakeOriginX + (Math.random() - 0.5) * 2 * amp;
      y = shakeOriginY + (Math.random() - 0.5) * 2 * amp;
    } else if (shakeUntil > 0) {
      shakeUntil = 0;
      x = shakeOriginX;
      y = shakeOriginY;
    }

    applyRootPosition();

    // 视觉变形（仅在需要时写 transform，不干扰 CSS 待机关键帧）
    const nowSec = now / 1000;
    const isGliding = roamMode === 'walk' && !isDragging && !sleeping;
    const glideBobY = isGliding ? (-6 + Math.sin(nowSec * 4.4) * 4.5) : 0;
    const glideTilt = isGliding ? roamDir * 5.5 : 0;
    const activeTilt = isDragging ? tiltDeg : glideTilt;
    const flip = isGliding ? facing : 1;

    if (visualEl) {
      const neutral =
        flip === 1 &&
        Math.abs(glideBobY) < 0.15 &&
        Math.abs(squashX - 1) < 0.005 &&
        Math.abs(squashY - 1) < 0.005 &&
        Math.abs(activeTilt) < 0.1;
      if (neutral) {
        if (visualEl.style.transform) visualEl.style.transform = '';
      } else {
        visualEl.style.transform = `translateY(${glideBobY.toFixed(1)}px) rotate(${activeTilt.toFixed(1)}deg) scaleX(${(flip * squashX).toFixed(3)}) scaleY(${squashY.toFixed(3)})`;
      }
    }

    const fxBusy = renderFx(dt, nowSec);
    if (fxBusy || needsActiveLoop()) {
      rafId = requestAnimationFrame(tick);
    }
  }

  // ---- 动作触发、五连戳老吴撼地掌、随机动作池调度 ----
  function playAction(actionId, opts = {}) {
    if (disposed) return false;
    const id = ACTIONS[actionId] ? actionId : 'idle';
    const act = ACTIONS[id];
    const durationMs = Number(opts.durationMs) || act.durationMs || 4200;

    if (id === 'sleep') {
      sleeping = true;
      overrideAction = null;
      roamMode = 'idle';
      setStatusPill('Zzz', false);
    } else {
      sleeping = false;
      setStatusPill('', false);
      if (id === 'walk') {
        if (prefs.fixedMode && !opts.forceGlide) {
          overrideAction = 'happy';
          overrideUntil = Date.now() + 2600;
        } else {
          overrideAction = null;
          roamMode = 'walk';
          roamAnchorX = x;
          roamDir = x > window.innerWidth * 0.5 ? -1 : 1;
          facing = roamDir;
          roamEndAt = Date.now() + durationMs;
          ensureLoop();
        }
      } else if (id === 'idle') {
        overrideAction = null;
        roamMode = 'idle';
      } else {
        roamMode = 'idle';
        overrideAction = id;
        overrideUntil = Date.now() + durationMs;
      }
    }

    if (id === 'wu_palm') {
      squashX = 1.3;
      squashY = 0.74;
      shakeOriginX = x;
      shakeOriginY = y;
      shakeUntil = Date.now() + 480;
      spawnShockwave(x + prefs.sizePx * 0.5, y + prefs.sizePx * 0.54);
      spawnParticles(['💥', '⚡', '💢', '✦'], 10);
    } else if (id === 'happy' || id === 'cheer' || id === 'pat' || id === 'festival') {
      squashX = 1.16;
      squashY = 0.86;
      const festIcon = FESTIVALS[getActiveFestivalId()]?.icon || '✦';
      spawnParticles(id === 'festival' ? [festIcon, '✨', '✦'] : ['✦', '★', '♥'], 6);
      ensureLoop();
    } else if (id === 'bonk') {
      squashX = 1.24;
      squashY = 0.76;
      spawnParticles(['💫', '🔨', '✦'], 6);
      ensureLoop();
    } else if (id === 'eat_token' || id === 'feed') {
      prefs.feeds = (Number(prefs.feeds) || 0) + (id === 'feed' ? 1 : 0);
      if (id === 'feed') {
        prefs.affinity = (Number(prefs.affinity) || 0) + 2;
        savePrefs();
      }
      spawnParticles(['⭐', '✦', '✨'], 5);
    }

    if (act.sound && !opts.silentSound) playSound(act.sound);
    const msg = opts.bubbleText !== undefined ? opts.bubbleText : pickLine(id);
    if (msg) showBubble(msg, Math.min(5600, Math.max(2800, durationMs)), id === 'wu_palm' || id === 'wait' || id === 'alert');
    syncVisualMedia();
    return true;
  }

  function handlePoke() {
    const now = Date.now();
    if (sleeping) {
      sleeping = false;
      setStatusPill('', false);
      squashX = 1.16;
      squashY = 0.85;
      ensureLoop();
      playAction('happy', { bubbleText: t('唔姆…被主人叫醒啦！满血复活 ✦', 'Woke up refreshed! Ready to help ✦'), durationMs: 2400 });
      return;
    }

    if (now - lastPokeAt < 2300) pokeCount += 1;
    else pokeCount = 1;
    lastPokeAt = now;

    prefs.pats = (Number(prefs.pats) || 0) + 1;
    prefs.affinity = (Number(prefs.affinity) || 0) + 1;
    savePrefs();

    squashX = 1.22;
    squashY = 0.8;
    ensureLoop();

    if (pokeCount >= 5) {
      pokeCount = 0;
      playAction('wu_palm');
    } else if (pokeCount === 4) {
      playAction('angry', {
        bubbleText: t('再戳一下…我真的要使出【老吴撼地掌】了喵！！💢', 'One more poke and I unleash the Earthshaker Palm!! 💢'),
        durationMs: 2600,
      });
    } else if (pokeCount === 3) {
      playAction('angry', { durationMs: 2800 });
    } else {
      playAction('pat', {
        bubbleText: workState === 'idle' ? pickLine('pat') : pickLine(workState),
        durationMs: 2200,
      });
    }
    refreshAllControlPanels();
  }

  function getEnabledRandomActions() {
    return RANDOM_ACTION_IDS.filter((id) => {
      if (!prefs.randomPool?.[id]) return false;
      if (id === 'walk' && (!prefs.roamEnabled || prefs.fixedMode)) return false;
      return true;
    });
  }

  function triggerRandomAction(force = false) {
    const pool = getEnabledRandomActions();
    if (!pool.length) {
      if (force) showBubble(t('请先在随机动作池里勾选至少 1 个动作喵~', 'Select at least one action in the Random Pool first~'), 3000);
      return null;
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    playAction(picked);
    return picked;
  }

  // ---- 节日换装与实时刷新 ----
  function applyFestivalVisual(announce = false) {
    const fid = getActiveFestivalId();
    if (festivalOverlayEl) {
      festivalOverlayEl.innerHTML = buildFestivalOverlaySvg(fid);
    }
    if (announce) {
      const f = FESTIVALS[fid] || FESTIVALS.none;
      showBubble(isZh() ? f.greetingZh : f.greetingEn, 4200);
      spawnParticles([f.icon || '✦', '✨', '★'], 6);
    }
  }

  function setFestival(mode, announce = true) {
    const next = mode === 'auto' || FESTIVALS[mode] ? mode : 'auto';
    prefs.festivalMode = next;
    savePrefs();
    applyFestivalVisual(announce);
    refreshAllControlPanels();
  }

  // ---- 额度与 Antigravity 运行态联动 ----
  async function checkQuota(manual = false) {
    if (disposed) return null;
    try {
      const res = await fetch(`${LOOPBACK_API}/api/accounts`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const accounts = Array.isArray(data?.accounts) ? data.accounts : [];
      const active = accounts.find((a) => a.active || a.isCurrent) || accounts[0];
      const buckets = active?.quota?.buckets || active?.buckets || [];
      let minPct = null;
      for (const b of buckets) {
        const pct = typeof b.remainingPct === 'number' ? b.remainingPct : (typeof b.remainingFraction === 'number' ? Math.round(b.remainingFraction * 100) : null);
        if (pct !== null && (minPct === null || pct < minPct)) minPct = Math.round(pct);
      }
      if (minPct === null) {
        if (manual) showBubble(t('当前未读到账号额度（开启多账号模块后可实时洞察）', 'No quota data yet (enable Multi-Account module to inspect)'), 3800);
        return null;
      }
      lastQuotaInfo = { remainingPct: minPct, updatedAt: Date.now() };
      let tier = 'normal';
      let act = 'happy';
      let msg = t(`📊 当前模型剩余额度 ${minPct}%，状态良好~`, `📊 Model quota at ${minPct}% — looking good~`);
      let isAlert = false;
      if (minPct >= 70) {
        tier = 'rich';
        act = 'eat_token';
        msg = t(`✨ 额度满满（剩余 ${minPct}%），放开狂炫 Token 喵~`, `✨ Quota rich (${minPct}%) — munch tokens freely~`);
      } else if (minPct < 10) {
        tier = 'empty';
        act = 'bonk';
        isAlert = true;
        msg = t(`💦 额度告急！仅剩 ${minPct}%，猫娘要饿晕啦 QAQ`, `💦 Quota critical (${minPct}%)! Switch account soon!`);
      } else if (minPct < 25) {
        tier = 'low';
        act = 'wait';
        isAlert = true;
        msg = t(`⚠️ 额度偏低（仅剩 ${minPct}%），省着点用或切个号喵！`, `⚠️ Quota low (${minPct}%) — consider switching account!`);
      }
      if (manual || (tier !== lastQuotaTier && (tier === 'low' || tier === 'empty'))) {
        lastQuotaTier = tier;
        playAction(act, { bubbleText: msg, durationMs: 4600 });
        if (isAlert) setStatusPill(`${minPct}%`, true);
      } else {
        lastQuotaTier = tier;
      }
      return lastQuotaInfo;
    } catch {
      if (manual) showBubble(t('暂未读到额度数据，先陪你写代码喵~', 'Quota endpoint unavailable right now~'), 3200);
      return null;
    }
  }

  // 轻量待办解析（复刻 antigravity-pet 的 "25m 喝水" 倒计时提醒）
  function parseTodoInput(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    const m = text.match(/^(\d+(?:\.\d+)?)\s*(m|min|分钟|h|hr|小时)\s+(.+)$/i);
    let dueAt = null;
    let body = text;
    if (m) {
      const val = Number(m[1]);
      const unit = m[2].toLowerCase();
      const ms = unit.startsWith('h') || unit.includes('小') ? val * 3600000 : val * 60000;
      if (Number.isFinite(ms) && ms > 0) {
        dueAt = Date.now() + ms;
        body = m[3].trim();
      }
    }
    return { id: `td_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: body.slice(0, 60), dueAt, notified: false };
  }

  function formatTodoRemaining(dueAt) {
    if (!dueAt) return '';
    const diffMin = Math.ceil((dueAt - Date.now()) / 60000);
    if (diffMin <= 0) return t('到期!', 'Due!');
    if (diffMin < 60) return `${diffMin}m`;
    return `${(diffMin / 60).toFixed(1)}h`;
  }

  function checkTodosDue() {
    const now = Date.now();
    let dirty = false;
    for (const item of prefs.todos || []) {
      if (item.dueAt && item.dueAt <= now && !item.notified) {
        item.notified = true;
        dirty = true;
        playAction('wait', {
          bubbleText: t(`⏰ 待办到期啦：${item.text}！`, `⏰ Todo due: ${item.text}!`),
          durationMs: 6000,
        });
      }
    }
    if (dirty) {
      savePrefs();
      refreshAllControlPanels();
    }
  }

  // ---- 侧向智能避让弹窗菜单（包含「随机动作池」「节日与点播」「尺寸与外观」） ----
  function positionMenu() {
    if (!menuEl || !rootEl) return;
    const r = rootEl.getBoundingClientRect();
    const mw = 316;
    const mh = Math.min(500, window.innerHeight - 28);
    // 优先放在宠物左侧，避免盖住右侧边缘或猫娘本体
    let left = r.left - mw - 12;
    if (left < 10) left = r.right + 12;
    if (left + mw > window.innerWidth - 10) left = Math.max(10, window.innerWidth - mw - 10);
    let top = r.bottom - mh;
    if (top < 12) top = 12;
    if (top + mh > window.innerHeight - 12) top = Math.max(12, window.innerHeight - mh - 12);
    menuEl.style.left = `${Math.round(left)}px`;
    menuEl.style.top = `${Math.round(top)}px`;
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderStudioTabInto(body, tabName, rerender) {
    if (!body) return;
    if (tabName === 'random') {
      const enabledCount = getEnabledRandomActions().length;
      const rows = RANDOM_ACTION_IDS.map((id) => {
        const a = ACTIONS[id];
        const checked = !!prefs.randomPool?.[id];
        return `
          <div class="agp-pool-item">
            <label>
              <input type="checkbox" data-pool-id="${id}" ${checked ? 'checked' : ''} />
              <span class="agp-pool-text">
                <span class="agp-pool-name">${a.icon} ${escHtml(isZh() ? a.zh : a.en)}</span>
                <span class="agp-pool-desc">${escHtml(isZh() ? (a.descZh || '') : (a.descEn || ''))}</span>
              </span>
            </label>
            <button type="button" class="agp-try-btn" data-try-action="${id}" title="${escHtml(t('立即试演此动作', 'Preview action'))}">▶</button>
          </div>`;
      }).join('');

      body.innerHTML = `
        <div class="agp-switch-row">
          <span>🎲 ${escHtml(t(`启用随机自主动作（已选 ${enabledCount} 项）`, `Random idle actions (${enabledCount} active)`))}</span>
          <input type="checkbox" data-agp-opt="random" ${prefs.randomEnabled ? 'checked' : ''} />
        </div>
        <div class="agp-switch-row">
          <span>🌌 ${escHtml(t('允许反重力星辰自由滑行', 'Allow anti-gravity starlight glide'))}</span>
          <input type="checkbox" data-agp-opt="roam" ${prefs.roamEnabled && !prefs.fixedMode ? 'checked' : ''} />
        </div>
        <div class="agp-m-row">
          <span class="agp-m-section-label">${escHtml(t('随机触发频率', 'Interval'))}</span>
          <div class="agp-m-chip-bar">
            ${[
              [25, t('活跃 25s', '25s')],
              [48, t('舒适 48s', '48s')],
              [105, t('佛系 105s', '105s')],
            ].map(([sec, label]) => `<button type="button" class="agp-chip ${prefs.randomIntervalSec === sec ? 'active' : ''}" data-interval="${sec}">${label}</button>`).join('')}
          </div>
        </div>
        <div class="agp-m-chip-bar">
          <button type="button" class="agp-chip" data-pool-preset="all">${escHtml(t('全选', 'All'))}</button>
          <button type="button" class="agp-chip" data-pool-preset="calm">${escHtml(t('仅安静动作', 'Calm Only'))}</button>
          <button type="button" class="agp-chip" data-pool-preset="meme">${escHtml(t('社区整活', 'Meme Pack'))}</button>
          <button type="button" class="agp-chip active" data-pool-preset="roll">✨ ${escHtml(t('立刻随机来一个', 'Roll Now'))}</button>
        </div>
        <div class="agp-pool-list">${rows}</div>
      `;

      body.querySelector('[data-agp-opt="random"]')?.addEventListener('change', (e) => {
        prefs.randomEnabled = !!e.target.checked;
        savePrefs();
      });
      body.querySelector('[data-agp-opt="roam"]')?.addEventListener('change', (e) => {
        prefs.roamEnabled = !!e.target.checked;
        prefs.fixedMode = !e.target.checked;
        if (!prefs.roamEnabled) roamMode = 'idle';
        savePrefs();
        rerender();
      });
      body.querySelectorAll('[data-interval]').forEach((btn) => {
        btn.addEventListener('click', () => {
          prefs.randomIntervalSec = Number(btn.dataset.interval) || 48;
          nextRandomAt = Date.now() + prefs.randomIntervalSec * 1000;
          savePrefs();
          rerender();
        });
      });
      body.querySelectorAll('[data-pool-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.poolPreset;
          if (mode === 'roll') {
            triggerRandomAction(true);
            return;
          }
          if (mode === 'all') {
            for (const id of RANDOM_ACTION_IDS) prefs.randomPool[id] = true;
          } else if (mode === 'calm') {
            const calm = new Set(['eat_token', 'sleep', 'think', 'happy', 'festival']);
            for (const id of RANDOM_ACTION_IDS) prefs.randomPool[id] = calm.has(id);
          } else if (mode === 'meme') {
            const meme = new Set(['eat_token', 'toast', 'bonk', 'sign_qu', 'wu_palm', 'walk']);
            for (const id of RANDOM_ACTION_IDS) prefs.randomPool[id] = meme.has(id);
          }
          savePrefs();
          rerender();
        });
      });
      body.querySelectorAll('input[data-pool-id]').forEach((cb) => {
        cb.addEventListener('change', () => {
          prefs.randomPool[cb.dataset.poolId] = !!cb.checked;
          savePrefs();
          const titleSpan = body.querySelector('.agp-switch-row span');
          if (titleSpan) {
            const c = getEnabledRandomActions().length;
            titleSpan.textContent = `🎲 ${t(`启用随机自主动作（已选 ${c} 项）`, `Random idle actions (${c} active)`)}`;
          }
        });
      });
      body.querySelectorAll('[data-try-action]').forEach((btn) => {
        btn.addEventListener('click', () => playAction(btn.dataset.tryAction, { forceGlide: true }));
      });
      return;
    }

    if (tabName === 'actions') {
      const activeFest = getActiveFestivalId();
      const festChips = [
        `<button type="button" class="agp-chip ${prefs.festivalMode === 'auto' ? 'active' : ''}" data-fest="auto">📅 ${escHtml(t(`自动(${FESTIVALS[detectAutoFestival()]?.zh || '日常'})`, 'Auto'))}</button>`,
        ...Object.values(FESTIVALS).map((f) => `<button type="button" class="agp-chip ${prefs.festivalMode === f.id ? 'active' : ''}" data-fest="${f.id}">${f.icon} ${escHtml(isZh() ? f.zh : f.en)}</button>`),
      ].join('');

      const todoRows = (prefs.todos || []).map((item) => `
        <div class="agp-todo-item" data-todo-del="${escHtml(item.id)}" title="${escHtml(t('点击完成并移除', 'Click to complete'))}">
          <span>📌 ${escHtml(item.text)}</span>
          <span>${escHtml(formatTodoRemaining(item.dueAt))}</span>
        </div>`).join('');

      body.innerHTML = `
        <div class="agp-m-section-label">${escHtml(t('🧰 场景联动动作即时试演（思考 / 拿工具 / 敲字）', '🧰 Live State Action Preview'))}</div>
        <div class="agp-m-chip-bar">
          <button type="button" class="agp-chip" data-act="think">🧠 ${escHtml(t('思考态', 'Think'))}</button>
          <button type="button" class="agp-chip" data-act="tool">🔧 ${escHtml(t('拿一堆工具', 'Toolkit'))}</button>
          <button type="button" class="agp-chip" data-act="tool_search">🔍 ${escHtml(t('检索资料', 'Search'))}</button>
          <button type="button" class="agp-chip" data-act="tool_code">📝 ${escHtml(t('改代码', 'Code'))}</button>
          <button type="button" class="agp-chip" data-act="writing">⌨️ ${escHtml(t('流式打字', 'Typing'))}</button>
          <button type="button" class="agp-chip" data-act="wait">❗ ${escHtml(t('等审批', 'Approve'))}</button>
        </div>

        <div class="agp-m-section-label">${escHtml(t('快捷互动与名场面点播', 'Quick Interactions'))}</div>
        <div class="agp-btn-grid">
          <button type="button" class="agp-action-btn" data-act="pat">♥ ${escHtml(t('摸头呼噜', 'Headpat'))}</button>
          <button type="button" class="agp-action-btn" data-act="feed">⭐ ${escHtml(t('投喂 Token', 'Feed Token'))}</button>
          <button type="button" class="agp-action-btn" data-act="walk">🌌 ${escHtml(t('星辰滑行', 'Star Glide'))}</button>
          <button type="button" class="agp-action-btn" data-act="wu_palm">💥 ${escHtml(t('老吴撼地掌', 'Earthshaker'))}</button>
          <button type="button" class="agp-action-btn" data-act="quota">📊 ${escHtml(t('查看当前额度', 'Check Quota'))}</button>
          <button type="button" class="agp-action-btn" data-act="sleep">💤 ${escHtml(sleeping ? t('叫醒猫娘', 'Wake Up') : t('呼呼睡觉', 'Nap'))}</button>
          <button type="button" class="agp-action-btn" data-act="dock">📌 ${escHtml(t('贴回输入框右上角', 'Dock Composer'))}</button>
          <button type="button" class="agp-action-btn" data-act="festival">🎉 ${escHtml(t(`演绎节日彩蛋(${FESTIVALS[activeFest]?.icon || '✦'})`, 'Play Holiday'))}</button>
        </div>

        <div class="agp-m-section-label">${escHtml(t('公历 / 农历节日装扮（随时可预览）', 'Solar & Lunar Festivals'))}</div>
        <div class="agp-m-chip-bar">${festChips}</div>

        <div class="agp-m-section-label">${escHtml(t('轻量倒计时待办（如：25m 喝水）', 'Quick Reminder Todo'))}</div>
        <form class="agp-todo-form" data-agp-form="todo">
          <input type="text" class="agp-todo-input" data-agp-opt="todo-input" placeholder="${escHtml(t('输入 25m 喝水 或 直接记待办…', 'e.g. 25m Stretch or task…'))}" />
          <button type="submit" class="agp-try-btn">${escHtml(t('添加', 'Add'))}</button>
        </form>
        ${todoRows ? `<div class="agp-todo-list">${todoRows}</div>` : ''}
      `;

      body.querySelectorAll('[data-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.act;
          if (act === 'quota') checkQuota(true);
          else if (act === 'dock') dockToComposer(true);
          else if (act === 'sleep') {
            if (sleeping) {
              sleeping = false;
              setStatusPill('', false);
              playAction('happy', { bubbleText: t('早安！满血复活啦 ✦', 'Good morning! Back at 100% ✦'), durationMs: 2400 });
            } else {
              playAction('sleep');
            }
            rerender();
          } else {
            playAction(act, { forceGlide: true });
          }
        });
      });

      body.querySelectorAll('[data-fest]').forEach((btn) => {
        btn.addEventListener('click', () => setFestival(btn.dataset.fest, true));
      });

      body.querySelector('[data-agp-form="todo"]')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const inp = body.querySelector('[data-agp-opt="todo-input"]');
        const parsed = parseTodoInput(inp?.value || '');
        if (!parsed) return;
        prefs.todos = [parsed, ...(prefs.todos || [])].slice(0, 10);
        savePrefs();
        showBubble(t(`📌 已记下待办：${parsed.text}`, `📌 Saved reminder: ${parsed.text}`), 3400);
        playSound('nya');
        rerender();
      });

      body.querySelectorAll('[data-todo-del]').forEach((el) => {
        el.addEventListener('click', () => {
          const id = el.dataset.todoDel;
          prefs.todos = (prefs.todos || []).filter((item) => item.id !== id);
          savePrefs();
          playAction('happy', { bubbleText: t('✅ 完成一项待办！主人真棒喵~', '✅ Todo completed! Great job~'), durationMs: 2600 });
          rerender();
        });
      });
      return;
    }

    // Tab 3: 尺寸、文字气泡、动画与声音质感设置
    body.innerHTML = `
      <div class="agp-range-box">
        <div class="agp-m-row">
          <span>📏 ${escHtml(t('人物大小', 'Pet Size'))}</span>
          <strong data-agp-val="size">${prefs.sizePx} px</strong>
        </div>
        <input type="range" data-agp-opt="size" min="${MIN_SIZE_PX}" max="${MAX_SIZE_PX}" step="2" value="${prefs.sizePx}" />
        <div class="agp-m-chip-bar">
          ${[
            ['mini', t('迷你 72', 'Mini 72')],
            ['compact', t('精致 96', 'Compact 96')],
            ['standard', t('标准 122', 'Std 122')],
            ['large', t('大图 152', 'Large 152')],
          ].map(([key, label]) => `<button type="button" class="agp-chip ${prefs.sizePx === SIZE_PRESETS[key] ? 'active' : ''}" data-size-preset="${key}">${label}</button>`).join('')}
        </div>
      </div>

      <div class="agp-switch-row">
        <span>💬 ${escHtml(t('显示文字气泡框（关闭后自动贴右、动作照做不挡内容）', 'Show text bubbles (off = hug right, animations only)'))}</span>
        <input type="checkbox" data-agp-opt="bubbles" ${prefs.showBubbles !== false ? 'checked' : ''} />
      </div>

      <div class="agp-switch-row">
        <span>🎬 ${escHtml(t('24fps 透明 WebM 流畅动画', '24fps Transparent WebM'))}</span>
        <input type="checkbox" data-agp-opt="webm" ${prefs.useWebm ? 'checked' : ''} />
      </div>

      <div class="agp-switch-row">
        <span>🔊 ${escHtml(t('定制萌音 WAV 音效', 'Custom WAV Sound FX'))}</span>
        <input type="checkbox" data-agp-opt="sound" ${prefs.soundEnabled ? 'checked' : ''} />
      </div>

      <div class="agp-range-box">
        <div class="agp-m-row">
          <span>🔉 ${escHtml(t('音效音量', 'Sound Volume'))}</span>
          <strong data-agp-val="vol">${Math.round((prefs.soundVolume ?? 0.32) * 100)}%</strong>
        </div>
        <input type="range" data-agp-opt="vol" min="5" max="100" step="5" value="${Math.round((prefs.soundVolume ?? 0.32) * 100)}" />
      </div>

      <div class="agp-switch-row">
        <span>⚡ ${escHtml(t('思考 / 工具 / 审批 / 额度实时联动', 'Live Agent & Quota Sync'))}</span>
        <input type="checkbox" data-agp-opt="react" ${prefs.autoReact ? 'checked' : ''} />
      </div>

      <div class="agp-switch-row">
        <span>🌙 ${escHtml(t('专注免打扰（半透明静音）', 'Focus DND (Dim & Mute)'))}</span>
        <input type="checkbox" data-agp-opt="dnd" ${prefs.dndMode ? 'checked' : ''} />
      </div>

      <button type="button" class="agp-action-btn" data-agp-opt="rescan" style="text-align:center">🔄 ${escHtml(t('重新扫描立绘与自定义 .webm 素材', 'Rescan Sprites & Custom .webm'))}</button>
    `;

    const sizeInput = body.querySelector('[data-agp-opt="size"]');
    const sizeVal = body.querySelector('[data-agp-val="size"]');
    sizeInput?.addEventListener('input', () => {
      setSizePx(Number(sizeInput.value));
      if (sizeVal) sizeVal.textContent = `${prefs.sizePx} px`;
    });
    sizeInput?.addEventListener('change', () => rerender());

    body.querySelectorAll('[data-size-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.sizePreset;
        setSizePx(SIZE_PRESETS[key] || DEFAULT_SIZE_PX, key);
        rerender();
      });
    });

    body.querySelector('[data-agp-opt="bubbles"]')?.addEventListener('change', (e) => {
      setBubblesEnabled(!!e.target.checked);
    });
    body.querySelector('[data-agp-opt="webm"]')?.addEventListener('change', (e) => {
      prefs.useWebm = !!e.target.checked;
      savePrefs();
      shownMediaKey = '';
      syncVisualMedia(true);
    });
    body.querySelector('[data-agp-opt="sound"]')?.addEventListener('change', (e) => {
      prefs.soundEnabled = !!e.target.checked;
      savePrefs();
      if (prefs.soundEnabled) playSound('nya');
    });
    const volInput = body.querySelector('[data-agp-opt="vol"]');
    const volVal = body.querySelector('[data-agp-val="vol"]');
    volInput?.addEventListener('input', () => {
      prefs.soundVolume = Math.max(0.05, Math.min(1, Number(volInput.value) / 100));
      if (volVal) volVal.textContent = `${Math.round(prefs.soundVolume * 100)}%`;
      savePrefs();
    });
    body.querySelector('[data-agp-opt="react"]')?.addEventListener('change', (e) => {
      prefs.autoReact = !!e.target.checked;
      savePrefs();
    });
    body.querySelector('[data-agp-opt="dnd"]')?.addEventListener('change', (e) => {
      prefs.dndMode = !!e.target.checked;
      rootEl?.classList.toggle('dnd-mode', prefs.dndMode);
      if (prefs.dndMode && bubbleEl) bubbleEl.classList.remove('show');
      savePrefs();
    });
    body.querySelector('[data-agp-opt="rescan"]')?.addEventListener('click', () => scanAssets(true));
  }

  function renderEmbeddedPanel() {
    if (!embeddedHostEl || !embeddedHostEl.isConnected) return;
    embeddedHostEl.innerHTML = `
      <div class="agp-embed-panel ${isDarkTheme() ? 'is-dark' : ''}">
        <div class="agp-embed-quickstrip">
          <button type="button" class="agp-chip" data-eq="pat">♥ ${escHtml(t('摸头', 'Pet'))}</button>
          <button type="button" class="agp-chip" data-eq="feed">⭐ ${escHtml(t('炫 Token', 'Feed'))}</button>
          <button type="button" class="agp-chip" data-eq="roll">🎲 ${escHtml(t('随机动作', 'Roll'))}</button>
          <button type="button" class="agp-chip" data-eq="wu_palm">💥 ${escHtml(t('老吴撼地掌', 'Palm'))}</button>
          <button type="button" class="agp-chip" data-eq="dock">📌 ${escHtml(t('贴回输入框', 'Dock'))}</button>
        </div>
        <div class="agp-m-tabs">
          <button type="button" class="agp-m-tab ${embeddedTab === 'settings' ? 'active' : ''}" data-etab="settings">📏 ${escHtml(t('尺寸与气泡', 'Size & Bubbles'))}</button>
          <button type="button" class="agp-m-tab ${embeddedTab === 'random' ? 'active' : ''}" data-etab="random">🎲 ${escHtml(t('随机动作池', 'Random Pool'))}</button>
          <button type="button" class="agp-m-tab ${embeddedTab === 'actions' ? 'active' : ''}" data-etab="actions">🏮 ${escHtml(t('互动与节日', 'Festivals'))}</button>
        </div>
        <div class="agp-m-body"></div>
      </div>
    `;
    embeddedHostEl.querySelectorAll('[data-eq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cmd = btn.dataset.eq;
        if (cmd === 'pat') handlePoke();
        else if (cmd === 'feed') playAction('feed');
        else if (cmd === 'roll') triggerRandomAction(true);
        else if (cmd === 'wu_palm') playAction('wu_palm');
        else if (cmd === 'dock') dockToComposer(true);
      });
    });
    embeddedHostEl.querySelectorAll('[data-etab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        embeddedTab = tabBtn.dataset.etab || 'settings';
        renderEmbeddedPanel();
      });
    });
    renderStudioTabInto(embeddedHostEl.querySelector('.agp-m-body'), embeddedTab, refreshAllControlPanels);
  }

  function mountSettingsPanel(hostEl, initialTab = 'settings') {
    if (disposed || !hostEl) return false;
    embeddedHostEl = hostEl;
    if (initialTab && ['settings', 'random', 'actions'].includes(initialTab)) embeddedTab = initialTab;
    renderEmbeddedPanel();
    return true;
  }

  function unmountSettingsPanel() {
    if (embeddedHostEl) embeddedHostEl.innerHTML = '';
    embeddedHostEl = null;
  }

  function renderMenuBody() {
    if (menuEl) {
      menuEl.classList.toggle('is-dark', isDarkTheme());
      const affEl = menuEl.querySelector('.agp-m-aff');
      if (affEl) affEl.textContent = `♥ ${prefs.affinity || 0}`;
      menuEl.querySelectorAll('.agp-m-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === activeMenuTab);
      });
      if (menuOpen) {
        renderStudioTabInto(menuEl.querySelector('.agp-m-body'), activeMenuTab, refreshAllControlPanels);
      }
    }
    if (embeddedHostEl && embeddedHostEl.isConnected) {
      renderEmbeddedPanel();
    }
  }

  function refreshAllControlPanels() {
    renderMenuBody();
  }

  function setSizePx(px, presetKey = null) {
    prefs.sizePx = clampSize(px);
    if (presetKey && SIZE_PRESETS[presetKey]) prefs.scalePreset = presetKey;
    else {
      const matched = Object.entries(SIZE_PRESETS).find(([, v]) => v === prefs.sizePx);
      prefs.scalePreset = matched ? matched[0] : 'custom';
    }
    savePrefs();
    if (prefs.positionMode === 'composer') syncPositionForResize();
    else {
      const c = clampCoords(x, y);
      x = c.x;
      y = c.y;
      applyRootPosition();
    }
    if (menuOpen) positionMenu();
  }

  function openMenu(tab = null) {
    if (disposed || !menuEl) return;
    if (tab && ['random', 'actions', 'settings'].includes(tab)) activeMenuTab = tab;
    menuOpen = true;
    renderMenuBody();
    menuEl.classList.add('open');
    positionMenu();
  }

  function closeMenu() {
    menuOpen = false;
    menuEl?.classList.remove('open');
  }

  function hasHigherOverlay() {
    const highSelectors = [
      '#agy-command-palette-backdrop.open',
      '#agy-command-palette-backdrop[data-open="true"]',
      '#agy-suite-center.open',
      '#agy-mermaid-lightbox',
      '.agy-ms-image-preview-overlay',
      '.agy-ms-modal-backdrop',
      '#agy-token-stats-backdrop.open',
      '#agy-history-search-backdrop.open',
      '#agy-context-health-backdrop.open',
      '#agy-notifier-backdrop.open',
      '#agy-network-doctor-backdrop.open',
      '#agy-reverse-proxy-backdrop.open',
    ];
    for (const sel of highSelectors) {
      const el = document.querySelector(sel);
      if (el && el.offsetParent !== null) return true;
    }
    const all = document.querySelectorAll('body > div, body > section, body > aside');
    for (const el of all) {
      if (el === rootEl || el === menuEl || el === fxCanvas || el === particlesLayerEl) continue;
      if (el.getAttribute('role') === 'status') continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const z = parseInt(cs.zIndex, 10);
      if (Number.isFinite(z) && z >= 9950) return true;
    }
    return false;
  }

  // ---- Antigravity 实时场景感知（深度思考 / 拿一堆工具 / 搜索查资料 / 编辑代码 / 流式打字 / 等待审批 / 完成庆祝） ----
  function detectLiveWorkState() {
    if (disposed || !prefs.autoReact) return 'idle';
    const now = Date.now();

    // 1. 最高优先级：等待人工审批 / 允许执行按钮
    const directApprove = document.querySelector(
      'button[data-testid*="approve" i], button[data-testid*="accept" i], button[data-testid*="allow" i], button[aria-label*="Accept" i], button[aria-label*="Allow" i], button[aria-label*="Approve" i]'
    );
    if (directApprove && directApprove.offsetParent !== null) return 'wait';

    const agentResps = document.querySelectorAll('[data-testid="agent-response"]');
    const lastResp = agentResps.length ? agentResps[agentResps.length - 1] : null;
    if (lastResp) {
      const respBtns = lastResp.querySelectorAll('button');
      for (const b of respBtns) {
        if (b.offsetParent === null) continue;
        const bt = `${b.textContent || ''} ${b.getAttribute('aria-label') || ''}`.trim();
        if (/^(允许|批准|同意|接受|继续执行|运行命令|Allow|Accept|Approve|Run command|Proceed)\b/i.test(bt)) {
          return 'wait';
        }
      }
    }

    // 2. 第三方中转流式事件（最近 4 秒活跃）
    if (relayStreamState !== 'idle' && now - relayStreamAt < 4500) {
      return relayStreamState;
    }

    // 3. 官方 Antigravity 是否处于活跃运行中（精准识别 input-cancel-button 与 agent-response sr-only 状态）
    const cancelBtn = document.querySelector(
      'button[data-testid="input-cancel-button"], button[data-tooltip-id="input-send-button-cancel-tooltip"], button[aria-label*="Stop" i], button[aria-label*="停止"], button[aria-label*="取消 (Ctrl+D)"]'
    );
    const srStatus = (lastResp?.querySelector('h6.sr-only')?.textContent || '').trim();
    const isRunning =
      (!!cancelBtn && cancelBtn.offsetParent !== null) ||
      !!window.__AGY_MODEL_SWITCHER?.getState?.()?.isSendingCustomChat ||
      /(运行中|running|working)/i.test(srStatus);

    if (!isRunning) {
      lastPlannerTextLen = 0;
      lastPlannerGrowAt = 0;
      return 'idle';
    }

    // 4. 在活跃运行中进一步区分具体场景（流式敲字 / 检索搜索 / 读写代码 / 命令与综合工具 / 深度思考）
    if (lastResp) {
      const plannerNodes = lastResp.querySelectorAll('[data-testid="planner-response-text"]');
      const lastPlanner = plannerNodes.length ? plannerNodes[plannerNodes.length - 1] : null;
      const pLen = (lastPlanner?.textContent || '').length;
      if (pLen > lastPlannerTextLen) {
        lastPlannerGrowAt = now;
      }
      lastPlannerTextLen = pLen;
      if (pLen > 0 && now - lastPlannerGrowAt < 1800) {
        return 'writing';
      }

      // 读取最新一轮活动尾段（精准捕获当前正在执行的工具卡片，即使本轮之前已输出过阶段性文字）
      const activeText = (lastResp.textContent || '').trim().slice(-240);
      const hasToolIndicator =
        /(运行中|Running|Executing|Command|Terminal|PowerShell|Shell|Checking|Verifying|Building|Testing|Installing|Downloading|Syncing|Cloning|执行|命令|终端|验证|构建|安装|测试|下载|检查|热重载|run_command)/i.test(activeText) ||
        !!lastResp.querySelector('[data-testid="changed-files-card"], [data-testid="step-plan-chip"]');

      if (/(Searching|Search|Web|Browsing|Grep|Finding|Reading|Inspecting|Listing|Locate|read_file|搜索|检索|查询|查找|浏览|读取|查看)/i.test(activeText)) {
        return 'tool_search';
      }
      if (/(Editing|Writing|Creating|Updating|Patching|Modifying|Refactoring|Diff|edit_file|write_file|编辑|修改|写入|创建文件|更新文件|重构|补丁)/i.test(activeText)) {
        return 'tool_code';
      }
      if (hasToolIndicator) {
        return 'tool';
      }
    }

    return 'think';
  }

  function syncLiveWorkState() {
    if (disposed || !prefs.autoReact) return;
    const nextState = detectLiveWorkState();
    const isNowActive = nextState !== 'idle';

    if (nextState === 'wait' && workState !== 'wait') {
      workState = 'wait';
      sleeping = false;
      roamMode = 'idle';
      setStatusPill(t('待确认', 'Wait'), true);
      playAction('wait', { durationMs: 4800 });
      wasDomGenerating = true;
      return;
    }

    if (isNowActive) {
      wasDomGenerating = true;
      if (workState !== nextState) {
        workState = nextState;
        sleeping = false;
        roamMode = 'idle';
        overrideAction = null;
        const labelMap = {
          think: t('思考中', 'Thinking'),
          tool: t('工具中', 'Tools'),
          tool_search: t('检索中', 'Search'),
          tool_code: t('写代码', 'Coding'),
          writing: t('输出中', 'Typing'),
          wait: t('待确认', 'Wait'),
        };
        setStatusPill(labelMap[nextState] || '', nextState === 'wait');
        syncVisualMedia();
      }
    } else if (wasDomGenerating || workState !== 'idle') {
      const wasActive = workState !== 'idle';
      wasDomGenerating = false;
      workState = 'idle';
      setStatusPill('', false);
      if (wasActive) playAction('happy', { durationMs: 2800 });
      else syncVisualMedia();
    }
  }

  function bindAgentLinkage() {
    const onStream = (ev) => {
      if (disposed || !prefs.autoReact) return;
      const d = ev?.detail || {};
      const phase = String(d.phase || '').toLowerCase();
      const kind = String(d.kind || '').toLowerCase();
      if (phase === 'start' || phase === 'chunk' || phase === 'delta') {
        relayStreamAt = Date.now();
        if (kind === 'tool') relayStreamState = 'tool';
        else if (kind === 'text' || (d.tokens && d.tokens > 40)) relayStreamState = 'writing';
        else relayStreamState = 'think';
        syncLiveWorkState();
      } else if (phase === 'done' || phase === 'complete') {
        relayStreamState = 'idle';
        relayStreamAt = 0;
        wasDomGenerating = false;
        workState = 'idle';
        setStatusPill('', false);
        playAction('happy', { durationMs: 3200 });
      } else if (phase === 'error' || phase === 'abort') {
        relayStreamState = 'idle';
        relayStreamAt = 0;
        wasDomGenerating = false;
        workState = 'idle';
        setStatusPill('', false);
        if (phase === 'error') playAction('alert', { durationMs: 3600 });
        else syncVisualMedia();
      }
    };
    window.addEventListener('agy-token-stream', onStream);
    cleanups.push(() => window.removeEventListener('agy-token-stream', onStream));

    const onNotifierEvent = (ev) => {
      if (disposed || !prefs.autoReact) return;
      const type = String(ev?.detail?.type || '').toLowerCase();
      if (type === 'approval' || type === 'waiting') {
        workState = 'wait';
        setStatusPill(t('待确认', 'Wait'), true);
        playAction('wait', { durationMs: 5200 });
      } else if (type === 'error') {
        playAction('alert', { durationMs: 4200 });
      } else if (type === 'completed') {
        relayStreamState = 'idle';
        wasDomGenerating = false;
        workState = 'idle';
        setStatusPill('', false);
        playAction('happy', { durationMs: 3200 });
      } else if (type === 'quota_recovered') {
        playAction('eat_token', { bubbleText: t('✨ 配额恢复充足啦！继续开干喵~', '✨ Quota recovered! Ready to roll~'), durationMs: 4200 });
      }
    };
    window.addEventListener('agy-notifier-event', onNotifierEvent);
    cleanups.push(() => window.removeEventListener('agy-notifier-event', onNotifierEvent));

    const onSettingsSync = () => {
      if (disposed) return;
      rootEl?.classList.toggle('is-dark', isDarkTheme());
      refreshAllControlPanels();
    };
    window.addEventListener('agy-suite-settings-updated', onSettingsSync);
    cleanups.push(() => window.removeEventListener('agy-suite-settings-updated', onSettingsSync));

    // 轻量节流 DOM 监听（感知浅/深主题切换、输入框位置变化与实时思考/工具/输出/审批阶段）
    let mutTimer = null;
    observer = new MutationObserver((mutations) => {
      if (disposed) return;
      const onlySelf = mutations.every((m) => {
        const tNode = m.target;
        return (
          (rootEl && rootEl.contains(tNode)) ||
          (menuEl && menuEl.contains(tNode)) ||
          (particlesLayerEl && particlesLayerEl.contains(tNode))
        );
      });
      if (onlySelf) return;
      // 聊天输入框内部变化（如粘贴/删除图片、附件展开）立即微任务对齐，零延迟跟随顶沿
      if (prefs.positionMode === 'composer' && !isDragging && !isFalling && observedComposerEls.length) {
        const composerRoot = observedComposerEls[0];
        if (composerRoot && mutations.some((m) => composerRoot === m.target || composerRoot.contains(m.target))) {
          scheduleComposerAlign();
        }
      }
      if (mutTimer) return;
      mutTimer = setTimeout(() => {
        mutTimer = null;
        if (disposed) return;
        rootEl?.classList.toggle('is-dark', isDarkTheme());
        if (prefs.positionMode === 'composer' && !isDragging && !isFalling && roamMode !== 'walk') {
          syncPositionForResize();
        }
        syncLiveWorkState();
      }, 220);
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-theme', 'data-claude-theme'] });
    }
    cleanups.push(() => {
      if (mutTimer) clearTimeout(mutTimer);
      observer?.disconnect();
    });
  }

  // ---- DOM 构建与事件绑定 ----
  function mount() {
    if (disposed || !document.body) return;
    injectStyles();

    fxCanvas = document.createElement('canvas');
    fxCanvas.id = 'agy-gemini-pet-fx';
    fxCanvas.setAttribute(SKIP_I18N_ATTR, 'true');
    document.body.appendChild(fxCanvas);
    fxCtx = fxCanvas.getContext('2d');
    resizeFxCanvas();

    particlesLayerEl = document.createElement('div');
    particlesLayerEl.id = 'agy-gemini-pet-particles';
    particlesLayerEl.setAttribute(SKIP_I18N_ATTR, 'true');
    document.body.appendChild(particlesLayerEl);

    rootEl = document.createElement('div');
    rootEl.id = 'agy-gemini-pet-root';
    rootEl.setAttribute(SKIP_I18N_ATTR, 'true');
    rootEl.setAttribute('data-pet-version', VERSION);
    rootEl.classList.toggle('is-dark', isDarkTheme());
    rootEl.classList.toggle('dnd-mode', !!prefs.dndMode);
    rootEl.style.setProperty('--agp-bubble-alpha', String(prefs.bubbleOpacity ?? 0.86));

    rootEl.innerHTML = `
      <div class="agp-bubble" role="status" aria-live="polite"></div>
      <div class="agp-status-pill"></div>
      <div class="agp-stage">
        <div class="agp-shadow"></div>
        <div class="agp-visual anim-idle">
          <div class="agp-slot is-front" data-slot="0">
            <img class="agp-media" alt="Gemini-chan" draggable="false" />
            <video class="agp-media" muted loop playsinline preload="auto"></video>
          </div>
          <div class="agp-slot" data-slot="1">
            <img class="agp-media" alt="Gemini-chan" draggable="false" />
            <video class="agp-media" muted loop playsinline preload="auto"></video>
          </div>
          <div class="agp-fallback">${buildOfflineFallbackSvg()}</div>
        </div>
        <div class="agp-fest-overlay"></div>
        <div class="agp-work-overlay"></div>
      </div>
    `;
    document.body.appendChild(rootEl);

    stageEl = rootEl.querySelector('.agp-stage');
    shadowEl = rootEl.querySelector('.agp-shadow');
    visualEl = rootEl.querySelector('.agp-visual');
    festivalOverlayEl = rootEl.querySelector('.agp-fest-overlay');
    workOverlayEl = rootEl.querySelector('.agp-work-overlay');
    fallbackSvgEl = rootEl.querySelector('.agp-fallback');
    bubbleEl = rootEl.querySelector('.agp-bubble');
    statusPillEl = rootEl.querySelector('.agp-status-pill');
    syncBubbleToggleUi();
    slotEls = [...rootEl.querySelectorAll('.agp-slot')].map((wrap) => ({
      wrap,
      img: wrap.querySelector('img'),
      video: wrap.querySelector('video'),
    }));

    // 浮层自定义菜单
    menuEl = document.createElement('div');
    menuEl.id = 'agy-gemini-pet-menu';
    menuEl.setAttribute(SKIP_I18N_ATTR, 'true');
    menuEl.innerHTML = `
      <div class="agp-m-head">
        <span class="agp-m-title">✦ ${escHtml(t('Gemini 娘伴生控制', 'Gemini-chan Studio'))} <span class="agp-m-aff">♥ 0</span></span>
        <button type="button" class="agp-m-close" aria-label="Close">✕</button>
      </div>
      <div class="agp-m-tabs">
        <button type="button" class="agp-m-tab active" data-tab="random">🎲 ${escHtml(t('随机动作池', 'Random Pool'))}</button>
        <button type="button" class="agp-m-tab" data-tab="actions">🏮 ${escHtml(t('互动与节日', 'Festivals'))}</button>
        <button type="button" class="agp-m-tab" data-tab="settings">📏 ${escHtml(t('尺寸与质感', 'Size & FX'))}</button>
      </div>
      <div class="agp-m-body"></div>
    `;
    document.body.appendChild(menuEl);

    menuEl.querySelector('.agp-m-close')?.addEventListener('click', closeMenu);
    menuEl.querySelectorAll('.agp-m-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        activeMenuTab = tabBtn.dataset.tab || 'random';
        renderMenuBody();
      });
    });

    // 指针拖拽（慢拖精准停靠 / 快拖抛掷反弹 / 轻点连戳触发哈气与老吴撼地掌；右键保留快捷菜单）
    const onPointerDown = (e) => {
      if (e.button === 2) return;
      e.preventDefault();
      isDragging = true;
      isFalling = false;
      roamMode = 'idle';
      pointerMoved = false;
      dragOffsetX = e.clientX - x;
      dragOffsetY = e.clientY - y;
      dragLastX = x;
      vx = 0;
      vy = 0;
      velSamples = [];
      rootEl.classList.add('dragging');
      closeMenu();
      ensureLoop();
    };
    stageEl.addEventListener('pointerdown', onPointerDown);
    cleanups.push(() => stageEl?.removeEventListener('pointerdown', onPointerDown));

    const onPointerMove = (e) => {
      if (!isDragging || disposed) return;
      const nx = e.clientX - dragOffsetX;
      const ny = e.clientY - dragOffsetY;
      if (!pointerMoved && Math.hypot(nx - x, ny - y) > 5) {
        pointerMoved = true;
        if (sleeping) {
          sleeping = false;
          setStatusPill('', false);
        }
        syncVisualMedia();
        if (Math.random() < 0.65) showBubble(pickLine('drag'), 2800);
      }
      if (pointerMoved) {
        const clamped = clampCoords(nx, ny);
        tiltDeg = Math.max(-20, Math.min(20, (clamped.x - dragLastX) * 1.5));
        dragLastX = clamped.x;
        x = clamped.x;
        y = clamped.y;
        const now = performance.now();
        velSamples.push({ x, y, t: now });
        if (velSamples.length > 6) velSamples.shift();
        applyRootPosition();
      }
    };
    window.addEventListener('pointermove', onPointerMove);
    cleanups.push(() => window.removeEventListener('pointermove', onPointerMove));

    const onPointerUp = () => {
      if (!isDragging || disposed) return;
      isDragging = false;
      rootEl?.classList.remove('dragging');
      if (!pointerMoved) {
        handlePoke();
        return;
      }
      let thrown = false;
      if (velSamples.length >= 2) {
        const first = velSamples[0];
        const last = velSamples[velSamples.length - 1];
        const dtSec = Math.max(0.016, (last.t - first.t) / 1000);
        const rvx = (last.x - first.x) / dtSec;
        const rvy = (last.y - first.y) / dtSec;
        if (Math.hypot(rvx, rvy) >= THROW_SPEED_THRESHOLD) {
          vx = Math.max(-MAX_THROW_SPEED, Math.min(MAX_THROW_SPEED, rvx));
          vy = Math.max(-MAX_THROW_SPEED, Math.min(MAX_THROW_SPEED, rvy));
          isFalling = true;
          thrown = true;
          ensureLoop();
        }
      }
      if (!thrown) {
        // 轻拖放哪停哪；若停在输入框顶边附近则保持 composer 自动高度跟随并记住相对水平位置
        const cr = findComposerRect();
        const dockY = cr ? cr.top - prefs.sizePx * FEET_RATIO + 4 : -9999;
        const onComposerRim =
          cr &&
          Math.abs(y - dockY) <= 44 &&
          x >= cr.left - 24 &&
          x <= cr.right - prefs.sizePx + 24;
        if (onComposerRim) {
          const minOffset = -Math.round(prefs.sizePx * 0.22);
          const maxOffset = Math.max(12, cr.width - prefs.sizePx + Math.round(prefs.sizePx * 0.16));
          prefs.positionMode = 'composer';
          prefs.composerOffsetRight = Math.max(minOffset, Math.min(maxOffset, Math.round(cr.right - prefs.sizePx - x)));
          prefs.rx = null;
          prefs.ry = null;
          const snapped = computeComposerCoords(cr);
          x = snapped.x;
          y = snapped.y;
          applyRootPosition();
          savePrefs();
        } else {
          prefs.positionMode = 'free';
          prefs.rx = x / Math.max(1, window.innerWidth);
          prefs.ry = y / Math.max(1, window.innerHeight);
          savePrefs();
        }
        squashX = 1.14;
        squashY = 0.88;
        ensureLoop();
      }
      syncVisualMedia();
    };
    window.addEventListener('pointerup', onPointerUp);
    cleanups.push(() => window.removeEventListener('pointerup', onPointerUp));

    // 右键呼出自定义面板
    const onContextMenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (menuOpen) closeMenu();
      else openMenu();
    };
    rootEl.addEventListener('contextmenu', onContextMenu);
    cleanups.push(() => rootEl?.removeEventListener('contextmenu', onContextMenu));

    // Ctrl + 滚轮快速微调人物尺寸
    const onWheel = (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setSizePx(prefs.sizePx + (e.deltaY < 0 ? 6 : -6));
    };
    rootEl.addEventListener('wheel', onWheel, { passive: false });
    cleanups.push(() => rootEl?.removeEventListener('wheel', onWheel));

    // 点击外部关闭菜单
    const onDocDown = (e) => {
      if (!menuOpen) return;
      if (menuEl?.contains(e.target) || rootEl?.contains(e.target)) return;
      closeMenu();
    };
    document.addEventListener('pointerdown', onDocDown);
    cleanups.push(() => document.removeEventListener('pointerdown', onDocDown));

    // 冒泡阶段顶层 Escape 守卫（绝不越级误关更高层级弹窗）
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (!menuOpen) return;
      if (hasHigherOverlay()) return;
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    };
    document.addEventListener('keydown', onKeyDown, false);
    cleanups.push(() => document.removeEventListener('keydown', onKeyDown, false));

    const onResize = () => {
      resizeFxCanvas();
      syncPositionForResize();
      if (menuOpen) positionMenu();
    };
    window.addEventListener('resize', onResize);
    cleanups.push(() => window.removeEventListener('resize', onResize));

    // 输入/粘贴图片/拖拽附件/图片加载完成/布局过渡时立即对齐聊天框顶边
    const onComposerLayoutSignal = () => {
      if (disposed || prefs.positionMode !== 'composer') return;
      scheduleComposerAlign();
      setTimeout(() => {
        if (!disposed && prefs.positionMode === 'composer') scheduleComposerAlign();
      }, 120);
    };
    for (const evtName of ['input', 'paste', 'drop', 'transitionend']) {
      document.addEventListener(evtName, onComposerLayoutSignal, true);
      cleanups.push(() => document.removeEventListener(evtName, onComposerLayoutSignal, true));
    }
    const onImgLoad = (e) => {
      if (disposed || prefs.positionMode !== 'composer') return;
      const target = e?.target;
      if (target && target.tagName === 'IMG' && (!rootEl || !rootEl.contains(target))) {
        scheduleComposerAlign();
      }
    };
    document.addEventListener('load', onImgLoad, true);
    cleanups.push(() => document.removeEventListener('load', onImgLoad, true));

    // 初始定位与节日饰品
    if (prefs.positionMode === 'free' && typeof prefs.rx === 'number' && typeof prefs.ry === 'number') {
      const c = clampCoords(prefs.rx * window.innerWidth, prefs.ry * window.innerHeight);
      x = c.x;
      y = c.y;
      applyRootPosition();
    } else {
      dockToComposer(false);
    }
    ensureComposerObserver();
    applyFestivalVisual(false);
    bindAgentLinkage();

    // 后台低频定时器（持续保障输入框对齐 + 眨眼 + 用户自定义随机动作池调度 + 待办到期检测）
    periodicTimer = setInterval(() => {
      if (disposed) return;
      const now = Date.now();
      if (prefs.positionMode === 'composer' && !isDragging && !isFalling) {
        syncPositionForResize();
      }
      syncLiveWorkState();
      if (overrideAction && now >= overrideUntil) {
        overrideAction = null;
        syncVisualMedia();
      }
      // 静帧自然眨眼刷新
      if (!sleeping && !overrideAction && workState === 'idle' && roamMode === 'idle' && !isDragging) {
        syncVisualMedia();
      }
      // 按用户自定义随机池调度自主小动作
      if (
        prefs.randomEnabled &&
        !prefs.dndMode &&
        !sleeping &&
        !isDragging &&
        !isFalling &&
        workState === 'idle' &&
        roamMode === 'idle' &&
        (!overrideAction || now >= overrideUntil) &&
        now >= nextRandomAt
      ) {
        const baseMs = Math.max(18, Number(prefs.randomIntervalSec) || 48) * 1000;
        nextRandomAt = now + baseMs * (0.75 + Math.random() * 0.55);
        if (Math.random() < 0.78) triggerRandomAction(false);
      }
      checkTodosDue();
    }, 360);
    cleanups.push(() => clearInterval(periodicTimer));

    // 低频额度感知（每 5 分钟静默同步一次，仅在跌入低额度档位时自动提醒）
    quotaPollTimer = setInterval(() => {
      if (!disposed && prefs.autoReact && !prefs.dndMode) checkQuota(false);
    }, 300000);
    cleanups.push(() => clearInterval(quotaPollTimer));

    // 异步拉取本地 MIT 高清立绘与 24fps 透明 WebM 清单
    scanAssets(false);
  }

  // ---- 对外公开控制 API & 零残留卸载钩子 ----
  window.__agyGeminiPet = {
    version: VERSION,
    getActions: () => Object.values(ACTIONS).map((a) => ({ id: a.id, zh: a.zh, en: a.en, icon: a.icon, randomEligible: !!a.randomEligible })),
    getRandomEligibleActions: () => RANDOM_ACTION_IDS.map((id) => ({ id, zh: ACTIONS[id].zh, en: ACTIONS[id].en, enabled: !!prefs.randomPool?.[id] })),
    getRandomPool: () => ({ ...prefs.randomPool }),
    setRandomPool: (patch) => {
      if (!patch || typeof patch !== 'object') return { ...prefs.randomPool };
      for (const id of RANDOM_ACTION_IDS) {
        if (typeof patch[id] === 'boolean') prefs.randomPool[id] = patch[id];
      }
      savePrefs();
      refreshAllControlPanels();
      return { ...prefs.randomPool };
    },
    getFestivals: () => Object.values(FESTIVALS).map((f) => ({ id: f.id, zh: f.zh, en: f.en, icon: f.icon })),
    playAction,
    triggerRandomAction,
    triggerWuPalm: () => playAction('wu_palm'),
    setFestival,
    setSizePx,
    setScale: (scale) => setSizePx(Math.round(DEFAULT_SIZE_PX * Number(scale || 1))),
    setBubblesEnabled,
    dockToComposer,
    openMenu,
    closeMenu,
    mountSettingsPanel,
    unmountSettingsPanel,
    checkQuota,
    rescanAssets: () => scanAssets(true),
    showBubble,
    getState: () => ({
      version: VERSION,
      sizePx: prefs.sizePx,
      showBubbles: prefs.showBubbles !== false,
      currentAction,
      workState,
      sleeping,
      activeFestival: getActiveFestivalId(),
      festivalMode: prefs.festivalMode,
      positionMode: prefs.positionMode,
      randomEnabled: prefs.randomEnabled,
      randomPool: { ...prefs.randomPool },
      roamEnabled: prefs.roamEnabled,
      useWebm: prefs.useWebm,
      assetsReady,
      affinity: prefs.affinity,
      menuOpen,
      x: Math.round(x),
      y: Math.round(y),
    }),
  };

  window.__agyGeminiPetCleanup = () => {
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    alignQueued = false;
    try { composerResizeObserver?.disconnect(); } catch {}
    composerResizeObserver = null;
    observedComposerEls = [];
    clearTimeout(bubbleTimer);
    while (cleanups.length) {
      try { cleanups.pop()?.(); } catch {}
    }
    for (const url of blobCache.values()) {
      try { URL.revokeObjectURL(url); } catch {}
    }
    blobCache.clear();
    pendingBlobs.clear();
    audioBufferCache.clear();
    try { audioCtx?.close?.(); } catch {}
    audioCtx = null;
    rootEl?.remove();
    menuEl?.remove();
    unmountSettingsPanel();
    fxCanvas?.remove();
    particlesLayerEl?.remove();
    styleEl?.remove();
    document.getElementById('agy-gemini-pet-root')?.remove();
    document.getElementById('agy-gemini-pet-menu')?.remove();
    document.getElementById('agy-gemini-pet-fx')?.remove();
    document.getElementById('agy-gemini-pet-particles')?.remove();
    document.getElementById('agy-gemini-pet-style')?.remove();
    delete window.__agyGeminiPet;
    delete window.__agyGeminiPetCleanup;
  };

  // 尊重套件控制中心开关
  if (window.__agySuiteSettings && window.__agySuiteSettings.geminiPet === false) {
    window.__agyGeminiPetCleanup?.();
    return;
  }

  if (document.body) mount();
  else window.addEventListener('DOMContentLoaded', mount, { once: true });
})();
