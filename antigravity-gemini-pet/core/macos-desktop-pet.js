// macOS 原生透明桌面悬浮窗（JXA + Cocoa NSWindow + WKWebView，零额外依赖、不触碰 Antigravity.app 代码签名）
// 仅在用户主动开启「桌面自由悬浮（允许拖出应用区域）」时由本地守护进程拉起；关闭即立即退出。
ObjC.import('Cocoa');
ObjC.import('WebKit');
ObjC.import('Foundation');

function run(argv) {
  var daemonPort = (argv && argv[0]) ? String(argv[0]) : '19823';
  var width = (argv && argv[1]) ? Math.max(112, Math.min(460, parseInt(argv[1], 10) || 260)) : 260;
  var height = (argv && argv[2]) ? Math.max(112, Math.min(360, parseInt(argv[2], 10) || 210)) : 210;
  var alwaysOnTop = (argv && argv[3]) !== '0';

  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);

  var screen = $.NSScreen.mainScreen;
  var vf = screen ? screen.visibleFrame : $.NSMakeRect(0, 0, 1440, 900);
  var startX = vf.origin.x + vf.size.width - width - 28;
  var startY = vf.origin.y + 36;
  if (argv && argv[4] && argv[4] !== 'auto' && !isNaN(Number(argv[4]))) startX = Number(argv[4]);
  if (argv && argv[5] && argv[5] !== 'auto' && !isNaN(Number(argv[5]))) startY = Number(argv[5]);

  var rect = $.NSMakeRect(startX, startY, width, height);
  var style = $.NSWindowStyleMaskBorderless;
  var win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
    rect,
    style,
    $.NSBackingStoreBuffered,
    false
  );
  win.setOpaque(false);
  win.setBackgroundColor($.NSColor.clearColor);
  win.setHasShadow(false);
  win.setMovableByWindowBackground(true);
  win.setLevel(alwaysOnTop ? $.NSFloatingWindowLevel : $.NSNormalWindowLevel);
  win.setCollectionBehavior(
    $.NSWindowCollectionBehaviorCanJoinAllSpaces |
    $.NSWindowCollectionBehaviorStationary
  );

  var cfg = $.WKWebViewConfiguration.alloc.init;
  var webView = $.WKWebView.alloc.initWithFrameConfiguration($.NSMakeRect(0, 0, width, height), cfg);
  webView.setValueForKey(false, 'drawsBackground');
  webView.setAutoresizingMask($.NSViewWidthSizable | $.NSViewHeightSizable);

  var urlStr = 'http://127.0.0.1:' + daemonPort + '/api/suite/pet-desktop-html?platform=darwin';
  var url = $.NSURL.URLWithString(urlStr);
  var req = $.NSURLRequest.requestWithURL(url);
  webView.loadRequest(req);

  win.setContentView(webView);
  win.orderFrontRegardless;
  app.run;
}
