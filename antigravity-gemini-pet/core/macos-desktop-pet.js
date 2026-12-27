// macOS 原生透明桌面悬浮窗（JXA + Cocoa NSWindow + WKWebView + WKScriptMessageHandler）
// 零外部依赖、零编译需求、绝不触碰 Antigravity.app 代码签名；
// 仅在用户主动开启「桌面自由悬浮（允许拖出应用区域）」时由本地守护进程拉起，关闭即立即退出。
//
// 核心能力：
// 1. 通过 WKUserScript 注入与 Windows Electron 对齐的 window.agyDesktopPet 桥接 API；
// 2. 通过 Cocoa NSEvent.mouseLocation + 60fps NSTimer 驱动多屏无漂移自由拖拽（彻底绕开 WKWebView 吞掉 mouseDown 导致 setMovableByWindowBackground 失效的问题）；
// 3. 通过 hitRects + 80ms 悬停轮询切换 NSWindow.ignoresMouseEvents，实现透明边缘点击穿透、本体与气泡即时可交互；
// 4. 支持热更新尺寸（脚底居中锚定）与始终置顶层级，无需重启窗口。

ObjC.import('Cocoa');
ObjC.import('WebKit');
ObjC.import('Foundation');

function getVirtualScreenBounds() {
  var screens = $.NSScreen.screens;
  var count = screens ? Number(screens.count) : 0;
  if (count > 0) {
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < count; i += 1) {
      var vf = screens.objectAtIndex(i).visibleFrame;
      var x = Number(vf.origin.x);
      var y = Number(vf.origin.y);
      var w = Number(vf.size.width);
      var h = Number(vf.size.height);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x + w > maxX) maxX = x + w;
      if (y + h > maxY) maxY = y + h;
    }
    if (isFinite(minX) && isFinite(maxX)) {
      return { x: minX, y: minY, width: Math.max(320, maxX - minX), height: Math.max(240, maxY - minY) };
    }
  }
  var main = $.NSScreen.mainScreen;
  var mvf = main ? main.visibleFrame : $.NSMakeRect(0, 0, 1440, 900);
  return {
    x: Number(mvf.origin.x),
    y: Number(mvf.origin.y),
    width: Number(mvf.size.width),
    height: Number(mvf.size.height),
  };
}

function clampOriginToScreens(x, y, width, height) {
  var v = getVirtualScreenBounds();
  var keepVisible = 56;
  var minX = v.x - Math.max(0, width - keepVisible);
  var maxX = v.x + v.width - keepVisible;
  var minY = v.y - Math.max(0, Math.floor(height * 0.35));
  var maxY = v.y + v.height - keepVisible;
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, x))),
    y: Math.round(Math.max(minY, Math.min(maxY, y))),
  };
}

function computeWindowDims(opts) {
  var sizePx = Math.max(64, Math.min(320, Math.round(Number(opts && opts.sizePx) || 96)));
  var showBubbles = !opts || opts.showBubbles !== false;
  // 预留 16:9 宽画幅动画宽度与高度，防止 WebGL 宽幅动作被窗口裁切
  var wideWidth = Math.ceil(sizePx * 2.42) + 28;
  var wideHeight = Math.ceil(sizePx * 1.36);
  if (showBubbles) {
    return {
      width: Math.max(280, sizePx + 160, wideWidth),
      height: Math.max(wideHeight, sizePx + 114),
    };
  }
  return {
    width: Math.max(160, wideWidth),
    height: Math.max(150, wideHeight),
  };
}

function buildBridgeUserScript() {
  return [
    '(function(){',
    '  function post(payload){',
    '    try { window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.agyPet && window.webkit.messageHandlers.agyPet.postMessage(JSON.stringify(payload)); } catch(e) {}',
    '  }',
    '  window.agyDesktopPet = {',
    '    platform: "darwin",',
    '    setIgnoreMouse: function(ignore){ post({ type: "ignoreMouse", ignore: !!ignore }); },',
    '    setHitRects: function(rects){ post({ type: "hitRects", rects: Array.isArray(rects) ? rects : [] }); },',
    '    startDrag: function(){ post({ type: "startDrag" }); },',
    '    moveDrag: function(){ post({ type: "moveDrag" }); },',
    '    endDrag: function(){ post({ type: "endDrag" }); },',
    '    resizeWindow: function(opts){ post({ type: "resize", opts: opts || {} }); },',
    '    setAlwaysOnTop: function(enabled){ post({ type: "alwaysOnTop", enabled: !!enabled }); },',
    '    returnToApp: function(){ post({ type: "returnToApp" }); },',
    '    reportSelftest: function(data){ post({ type: "selftestReport", data: data || {} }); }',
    '  };',
    '})();',
  ].join('\n');
}

function run(argv) {
  var daemonPort = (argv && argv[0]) ? String(argv[0]) : '19823';
  var width = (argv && argv[1]) ? Math.max(120, Math.min(480, parseInt(argv[1], 10) || 260)) : 260;
  var height = (argv && argv[2]) ? Math.max(120, Math.min(380, parseInt(argv[2], 10) || 214)) : 214;
  var alwaysOnTop = (argv && argv[3]) !== '0';

  var env = $.NSProcessInfo.processInfo.environment;
  var selftestOutObj = env.objectForKey('AGY_MAC_PET_SELFTEST_OUT');
  var selftestOut = selftestOutObj && !selftestOutObj.isNil() ? ObjC.unwrap(selftestOutObj) : '';

  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);

  function trace(msg) {
    if (selftestOut) {
      try { console.log('[mac-pet] ' + msg); } catch (e) {}
    }
  }
  trace('boot port=' + daemonPort + ' size=' + width + 'x' + height);

  var mainScreen = $.NSScreen.mainScreen;
  var vf = mainScreen ? mainScreen.visibleFrame : $.NSMakeRect(0, 0, 1440, 900);
  var startX = Number(vf.origin.x) + Number(vf.size.width) - width - 28;
  var startY = Number(vf.origin.y) + 36;
  if (argv && argv[4] && argv[4] !== 'auto' && !isNaN(Number(argv[4]))) startX = Number(argv[4]);
  if (argv && argv[5] && argv[5] !== 'auto' && !isNaN(Number(argv[5]))) startY = Number(argv[5]);
  var clampedStart = clampOriginToScreens(startX, startY, width, height);

  var win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(clampedStart.x, clampedStart.y, width, height),
    $.NSWindowStyleMaskBorderless,
    $.NSBackingStoreBuffered,
    false
  );
  win.setOpaque(false);
  win.setBackgroundColor($.NSColor.clearColor);
  win.setHasShadow(false);
  win.setMovableByWindowBackground(false);
  win.setIgnoresMouseEvents(false);
  win.setLevel(alwaysOnTop ? $.NSFloatingWindowLevel : $.NSNormalWindowLevel);
  win.setCollectionBehavior(
    $.NSWindowCollectionBehaviorCanJoinAllSpaces |
    $.NSWindowCollectionBehaviorFullScreenAuxiliary |
    $.NSWindowCollectionBehaviorStationary
  );
  trace('window created');

  var dragActive = false;
  var dragMoved = false;
  var dragStartMouse = { x: 0, y: 0 };
  var dragStartOrigin = { x: clampedStart.x, y: clampedStart.y };
  var dragTimer = null;
  var hitRects = null;
  var lastIgnoreMouse = false;
  var webView = null;
  var controller = null;
  var selftestStarted = false;
  var selftestPayload = null;

  function applyIgnoreMouse(ignore) {
    var flag = Boolean(ignore) && !dragActive;
    if (flag === lastIgnoreMouse) return;
    lastIgnoreMouse = flag;
    try { win.setIgnoresMouseEvents(flag); } catch (e) {}
  }

  function applyDragPosition(curMouseX, curMouseY) {
    var dx = curMouseX - dragStartMouse.x;
    var dy = curMouseY - dragStartMouse.y;
    if (!dragMoved && Math.hypot(dx, dy) > 4) {
      dragMoved = true;
    }
    if (!dragMoved) return;
    var f = win.frame;
    var next = clampOriginToScreens(
      dragStartOrigin.x + dx,
      dragStartOrigin.y + dy,
      Number(f.size.width),
      Number(f.size.height)
    );
    win.setFrameOrigin($.NSMakePoint(next.x, next.y));
  }

  function finishDrag(notifyJs) {
    if (!dragActive) return;
    dragActive = false;
    if (dragTimer) {
      try { dragTimer.invalidate; } catch (e) {}
      dragTimer = null;
    }
    var o = win.frame.origin;
    var ox = Math.round(Number(o.x));
    var oy = Math.round(Number(o.y));
    if (notifyJs && webView) {
      var js = 'window.__agyMacDragEnd && window.__agyMacDragEnd(' + ox + ',' + oy + ',' + (dragMoved ? 'true' : 'false') + ');';
      // 关键：JXA 中传 JS null 给 ObjC block 参数会在回调时抛 NSInternalInconsistencyException，必须传 $()（ObjC nil）
      try { webView.evaluateJavaScriptCompletionHandler(js, $()); } catch (e) {}
    }
  }

  function startDrag() {
    if (dragActive) return;
    dragActive = true;
    dragMoved = false;
    applyIgnoreMouse(false);
    var m = $.NSEvent.mouseLocation;
    var o = win.frame.origin;
    dragStartMouse = { x: Number(m.x), y: Number(m.y) };
    dragStartOrigin = { x: Number(o.x), y: Number(o.y) };
    if (dragTimer) {
      try { dragTimer.invalidate; } catch (e) {}
    }
    dragTimer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(
      0.016,
      controller,
      'onDragTick:',
      $(),
      true
    );
  }

  function checkMouseHitAt(screenX, screenY) {
    if (!Array.isArray(hitRects) || hitRects.length === 0) return true;
    var f = win.frame;
    var fx = Number(f.origin.x);
    var fy = Number(f.origin.y);
    var fw = Number(f.size.width);
    var fh = Number(f.size.height);
    if (screenX < fx || screenX > fx + fw || screenY < fy || screenY > fy + fh) return false;
    // AppKit 左下角原点转换为 CSS 视口左上角原点
    var localX = screenX - fx;
    var localY = fh - (screenY - fy);
    for (var i = 0; i < hitRects.length; i += 1) {
      var r = hitRects[i];
      if (!r) continue;
      if (localX >= (Number(r.left) - 6) && localX <= (Number(r.right) + 6) &&
          localY >= (Number(r.top) - 6) && localY <= (Number(r.bottom) + 6)) {
        return true;
      }
    }
    return false;
  }

  function writeTextFile(filePath, content) {
    $(String(content)).writeToFileAtomicallyEncodingError(filePath, true, $.NSUTF8StringEncoding, $());
  }

  function runSelftestVerification(pageReport) {
    if (!selftestOut) return;
    try {
      $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(
        selftestOut, true, $(), $()
      );
      var before = win.frame.origin;
      var beforeOrigin = { x: Math.round(Number(before.x)), y: Math.round(Number(before.y)) };

      // 1. 验证 Cocoa 真实拖拽路径（与用户左键拖出完全一致的 startDrag -> applyDragPosition -> finishDrag(true)）
      dragActive = true;
      dragMoved = false;
      dragStartMouse = { x: 800, y: 500 };
      dragStartOrigin = { x: beforeOrigin.x, y: beforeOrigin.y };
      applyDragPosition(640, 610);
      finishDrag(true);
      var after = win.frame.origin;
      var afterOrigin = { x: Math.round(Number(after.x)), y: Math.round(Number(after.y)) };

      // 2. 验证 hitRects 透明边缘穿透 vs 人物主体命中
      var f = win.frame;
      var cornerHit = checkMouseHitAt(Number(f.origin.x) + 4, Number(f.origin.y) + Number(f.size.height) - 4);
      var centerHit = checkMouseHitAt(Number(f.origin.x) + Number(f.size.width) / 2, Number(f.origin.y) + 60);
      applyIgnoreMouse(!cornerHit);
      var cornerIgnored = Boolean(win.ignoresMouseEvents);
      applyIgnoreMouse(!centerHit);
      var centerIgnored = Boolean(win.ignoresMouseEvents);

      // 3. 验证窗口透明度属性与实时窗口号
      var report = {
        ok: true,
        windowNumber: Number(win.windowNumber),
        windowOpaque: Boolean(win.isOpaque),
        hasShadow: Boolean(win.hasShadow),
        beforeOrigin: beforeOrigin,
        afterOrigin: afterOrigin,
        dragDelta: { dx: afterOrigin.x - beforeOrigin.x, dy: afterOrigin.y - beforeOrigin.y },
        dragMoved: dragMoved,
        hitRectsCount: Array.isArray(hitRects) ? hitRects.length : 0,
        cornerHit: cornerHit,
        centerHit: centerHit,
        cornerIgnored: cornerIgnored,
        centerIgnored: centerIgnored,
        pageReport: pageReport || null,
      };
      writeTextFile(selftestOut + '/report.json', JSON.stringify(report, null, 2));
    } catch (e) {
      writeTextFile(selftestOut + '/report.json', JSON.stringify({ ok: false, error: String(e), pageReport: pageReport || null }, null, 2));
    }
    $.NSApplication.sharedApplication.terminate($());
  }

  // 注意：JXA 的 ObjC.registerSubclass 若声明 WebKit 协议名可能报 protocol does not exist (-2700)，
  // 而 WKUserContentController.addScriptMessageHandler:name: 仅校验方法签名，无需声明 protocols。
  ObjC.registerSubclass({
    name: 'AgyPetController',
    superclass: 'NSObject',
    methods: {
      'userContentController:didReceiveScriptMessage:': {
        types: ['void', ['id', 'id']],
        implementation: function (_ucc, message) {
          var body = null;
          try {
            var raw = ObjC.unwrap(message.body);
            body = typeof raw === 'string' ? JSON.parse(raw) : ObjC.deepUnwrap(message.body);
          } catch (e) { return; }
          if (!body || typeof body !== 'object') return;
          var type = body.type;
          if (type === 'startDrag') {
            startDrag();
          } else if (type === 'moveDrag') {
            if (!dragActive) return;
            var m = $.NSEvent.mouseLocation;
            applyDragPosition(Number(m.x), Number(m.y));
          } else if (type === 'endDrag') {
            finishDrag(true);
          } else if (type === 'ignoreMouse') {
            applyIgnoreMouse(Boolean(body.ignore));
          } else if (type === 'hitRects') {
            hitRects = Array.isArray(body.rects) ? body.rects : null;
          } else if (type === 'alwaysOnTop') {
            var onTop = body.enabled !== false;
            win.setLevel(onTop ? $.NSFloatingWindowLevel : $.NSNormalWindowLevel);
          } else if (type === 'resize') {
            var dims = computeWindowDims(body.opts || {});
            var f = win.frame;
            var curW = Number(f.size.width);
            var curH = Number(f.size.height);
            if (Math.abs(curW - dims.width) > 1 || Math.abs(curH - dims.height) > 1) {
              var centerX = Number(f.origin.x) + curW / 2;
              var bottomY = Number(f.origin.y);
              var clamped = clampOriginToScreens(centerX - dims.width / 2, bottomY, dims.width, dims.height);
              win.setFrameDisplay($.NSMakeRect(clamped.x, clamped.y, dims.width, dims.height), true);
            }
          } else if (type === 'returnToApp') {
            $.NSApplication.sharedApplication.terminate($());
          } else if (type === 'selftestReport') {
            selftestPayload = body.data || {};
            runSelftestVerification(selftestPayload);
          }
        },
      },
      'onDragTick:': {
        types: ['void', ['id']],
        implementation: function () {
          if (!dragActive) return;
          var buttons = Number($.NSEvent.pressedMouseButtons);
          if ((buttons & 1) === 0) {
            finishDrag(true);
            return;
          }
          var m = $.NSEvent.mouseLocation;
          applyDragPosition(Number(m.x), Number(m.y));
        },
      },
      'onHoverTick:': {
        types: ['void', ['id']],
        implementation: function () {
          if (dragActive || !hitRects || hitRects.length === 0) return;
          var m = $.NSEvent.mouseLocation;
          var hit = checkMouseHitAt(Number(m.x), Number(m.y));
          applyIgnoreMouse(!hit);
        },
      },
      'onSelfTestTick:': {
        types: ['void', ['id']],
        implementation: function () {
          if (selftestStarted || selftestPayload) return;
          selftestStarted = true;
          if (webView) {
            try {
              webView.evaluateJavaScriptCompletionHandler('window.__agyRunDesktopSelftest && window.__agyRunDesktopSelftest();', $());
            } catch (e) {
              runSelftestVerification({ error: String(e) });
            }
          } else {
            runSelftestVerification({ error: 'webView missing' });
          }
        },
      },
      'onSelfTestTimeout:': {
        types: ['void', ['id']],
        implementation: function () {
          if (!selftestPayload) {
            runSelftestVerification({ error: 'selftest timeout waiting for WebView' });
          }
        },
      },
    },
  });

  controller = $.AgyPetController.alloc.init;
  trace('controller created');

  var ucc = $.WKUserContentController.alloc.init;
  var bridgeScript = $.WKUserScript.alloc.initWithSourceInjectionTimeForMainFrameOnly(
    buildBridgeUserScript(),
    $.WKUserScriptInjectionTimeAtDocumentStart,
    true
  );
  ucc.addUserScript(bridgeScript);
  ucc.addScriptMessageHandlerName(controller, 'agyPet');
  trace('ucc configured');

  var cfg = $.WKWebViewConfiguration.alloc.init;
  cfg.setUserContentController(ucc);
  try { cfg.mediaTypesRequiringUserActionForPlayback = 0; } catch (e) {}

  webView = $.WKWebView.alloc.initWithFrameConfiguration($.NSMakeRect(0, 0, width, height), cfg);
  webView.setValueForKey($.NSNumber.numberWithBool(false), 'drawsBackground');
  webView.setAutoresizingMask($.NSViewWidthSizable | $.NSViewHeightSizable);
  trace('webView created');

  var urlStr = 'http://127.0.0.1:' + daemonPort + '/api/suite/pet-desktop-html?platform=darwin' + (selftestOut ? '&selftest=1' : '');
  var url = $.NSURL.URLWithString(urlStr);
  var req = $.NSURLRequest.requestWithURL(url);
  webView.loadRequest(req);

  win.setContentView(webView);
  win.orderFrontRegardless;
  trace('window shown, starting runloop');

  var hoverTimer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(
    0.08,
    controller,
    'onHoverTick:',
    $(),
    true
  );

  var selftestTimer = null;
  var selftestTimeoutTimer = null;
  if (selftestOut) {
    // 正常情况下由页面在资源加载与首帧渲染完成后主动上报；此处作为 12s/20s 兜底触发
    selftestTimer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(
      12.0,
      controller,
      'onSelfTestTick:',
      $(),
      false
    );
    selftestTimeoutTimer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(
      20.0,
      controller,
      'onSelfTestTimeout:',
      $(),
      false
    );
  }

  // 持有定时器引用，避免 ObjC ARC 在 app.run 期间提前回收
  void hoverTimer;
  void selftestTimer;
  void selftestTimeoutTimer;

  app.run;
}
