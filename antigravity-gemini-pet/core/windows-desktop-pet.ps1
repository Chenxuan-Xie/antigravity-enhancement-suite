param(
  [int]$Port = 19823,
  [int]$Width = 340,
  [int]$Height = 320,
  [int]$AlwaysOnTop = 1,
  [string]$PosX = 'auto',
  [string]$PosY = 'auto',
  [string]$UserDataDir = ''
)

$ErrorActionPreference = 'Stop'

# 查找系统内置 Microsoft Edge WebView2 Runtime 的 EmbeddedBrowserWebView.dll（零 npm 依赖）
$dllPath = $null
$wv2Roots = @(
  'C:\Program Files (x86)\Microsoft\EdgeWebView\Application',
  'C:\Program Files\Microsoft\EdgeWebView\Application'
)
foreach ($root in $wv2Roots) {
  if (Test-Path -LiteralPath $root) {
    $found = Get-ChildItem -LiteralPath $root -Recurse -Filter 'EmbeddedBrowserWebView.dll' -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match '\\x64\\' } |
      Sort-Object FullName -Descending |
      Select-Object -First 1
    if ($found) {
      $dllPath = $found.FullName
      break
    }
  }
}
if (-not $dllPath) {
  exit 2
}

if ([string]::IsNullOrWhiteSpace($UserDataDir)) {
  $UserDataDir = Join-Path $env:TEMP 'agy-desktop-pet-wv2'
}
New-Item -ItemType Directory -Force -Path $UserDataDir | Out-Null

Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing, System.Web.Extensions -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace AgyDesktopPetHost {
  [StructLayout(LayoutKind.Sequential)] public struct COREWEBVIEW2_COLOR { public byte A, R, G, B; }
  [StructLayout(LayoutKind.Sequential)] public struct tagRECT { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct EventRegistrationToken { public long value; }
  [StructLayout(LayoutKind.Sequential)] public struct MARGINS { public int cxLeftWidth, cxRightWidth, cyTopHeight, cyBottomHeight; }
  [StructLayout(LayoutKind.Sequential)] public struct DWM_BLURBEHIND {
    public uint dwFlags;
    [MarshalAs(UnmanagedType.Bool)] public bool fEnable;
    public IntPtr hRgnBlur;
    [MarshalAs(UnmanagedType.Bool)] public bool fTransitionOnMaximized;
  }

  [ComImport, Guid("2fde08a8-1e9a-4766-8c05-95a9ceb9d1c5"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2EnvironmentOptions {
    [return: MarshalAs(UnmanagedType.LPWStr)] string get_AdditionalBrowserArguments();
    void set_AdditionalBrowserArguments([MarshalAs(UnmanagedType.LPWStr)] string v);
    [return: MarshalAs(UnmanagedType.LPWStr)] string get_Language();
    void set_Language([MarshalAs(UnmanagedType.LPWStr)] string v);
    [return: MarshalAs(UnmanagedType.LPWStr)] string get_TargetCompatibleBrowserVersion();
    void set_TargetCompatibleBrowserVersion([MarshalAs(UnmanagedType.LPWStr)] string v);
    int get_AllowSingleSignOnUsingOSPrimaryAccount();
    void set_AllowSingleSignOnUsingOSPrimaryAccount(int a);
  }

  public class EnvOptions : ICoreWebView2EnvironmentOptions {
    private string _args = "--autoplay-policy=no-user-gesture-required --proxy-bypass-list=127.0.0.1;localhost;<-loopback>";
    private string _lang = "zh-CN";
    private string _ver = "99.0.1150.30";
    private int _sso = 0;
    public string get_AdditionalBrowserArguments() { return _args; }
    public void set_AdditionalBrowserArguments(string v) { _args = v; }
    public string get_Language() { return _lang; }
    public void set_Language(string v) { _lang = v; }
    public string get_TargetCompatibleBrowserVersion() { return _ver; }
    public void set_TargetCompatibleBrowserVersion(string v) { _ver = v; }
    public int get_AllowSingleSignOnUsingOSPrimaryAccount() { return _sso; }
    public void set_AllowSingleSignOnUsingOSPrimaryAccount(int a) { _sso = a; }
  }

  [ComImport, Guid("4e8a3389-c9d8-4bd2-b6b5-124fee6cc14d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler { void Invoke([MarshalAs(UnmanagedType.Error)] int err, ICoreWebView2Environment env); }
  [ComImport, Guid("6c4819f3-c9b7-4260-8127-c9f5bde7f68c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2CreateCoreWebView2ControllerCompletedHandler { void Invoke([MarshalAs(UnmanagedType.Error)] int err, ICoreWebView2Controller ctrl); }
  [ComImport, Guid("b99369f3-9b11-47b5-bc6f-8e7895fcea17"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler { void Invoke([MarshalAs(UnmanagedType.Error)] int err, [MarshalAs(UnmanagedType.LPWStr)] string id); }
  [ComImport, Guid("49511172-cc67-4bca-9923-137112f4c4cc"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2ExecuteScriptCompletedHandler { void Invoke([MarshalAs(UnmanagedType.Error)] int err, [MarshalAs(UnmanagedType.LPWStr)] string resultObjectAsJson); }
  [ComImport, Guid("0f99a40c-e962-4207-9e92-e3d542eff849"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2WebMessageReceivedEventArgs {
    [return: MarshalAs(UnmanagedType.LPWStr)] string get_Source();
    [return: MarshalAs(UnmanagedType.LPWStr)] string get_webMessageAsJson();
    [return: MarshalAs(UnmanagedType.LPWStr)] string TryGetWebMessageAsString();
  }
  [ComImport, Guid("57213f19-00e6-49fa-8e07-898ea01ecbd2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2WebMessageReceivedEventHandler { void Invoke(ICoreWebView2 sender, ICoreWebView2WebMessageReceivedEventArgs args); }
  [ComImport, Guid("b96d755e-0319-4e92-a296-23436f46a1fc"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2Environment { void CreateCoreWebView2Controller(IntPtr ParentWindow, ICoreWebView2CreateCoreWebView2ControllerCompletedHandler handler); }

  [ComImport, Guid("4d00c0d1-9434-4eb6-8078-8697a560334f"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2Controller {
    int get_IsVisible(); void set_IsVisible(int v);
    tagRECT get_Bounds(); void set_Bounds(tagRECT b);
    double get_ZoomFactor(); void set_ZoomFactor(double z);
    void add_ZoomFactorChanged(IntPtr h, out EventRegistrationToken t); void remove_ZoomFactorChanged(EventRegistrationToken t);
    void SetBoundsAndZoomFactor(tagRECT b, double z); void MoveFocus(int r);
    void add_MoveFocusRequested(IntPtr h, out EventRegistrationToken t); void remove_MoveFocusRequested(EventRegistrationToken t);
    void add_GotFocus(IntPtr h, out EventRegistrationToken t); void remove_GotFocus(EventRegistrationToken t);
    void add_LostFocus(IntPtr h, out EventRegistrationToken t); void remove_LostFocus(EventRegistrationToken t);
    void add_AcceleratorKeyPressed(IntPtr h, out EventRegistrationToken t); void remove_AcceleratorKeyPressed(EventRegistrationToken t);
    IntPtr get_ParentWindow(); void set_ParentWindow(IntPtr p);
    void NotifyParentWindowPositionChanged(); void Close();
    ICoreWebView2 get_CoreWebView2();
  }

  [ComImport, Guid("c979903e-d4ca-4228-92eb-47ee3fa96eab"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2Controller2 {
    int get_IsVisible(); void set_IsVisible(int v);
    tagRECT get_Bounds(); void set_Bounds(tagRECT b);
    double get_ZoomFactor(); void set_ZoomFactor(double z);
    void add_ZoomFactorChanged(IntPtr h, out EventRegistrationToken t); void remove_ZoomFactorChanged(EventRegistrationToken t);
    void SetBoundsAndZoomFactor(tagRECT b, double z); void MoveFocus(int r);
    void add_MoveFocusRequested(IntPtr h, out EventRegistrationToken t); void remove_MoveFocusRequested(EventRegistrationToken t);
    void add_GotFocus(IntPtr h, out EventRegistrationToken t); void remove_GotFocus(EventRegistrationToken t);
    void add_LostFocus(IntPtr h, out EventRegistrationToken t); void remove_LostFocus(EventRegistrationToken t);
    void add_AcceleratorKeyPressed(IntPtr h, out EventRegistrationToken t); void remove_AcceleratorKeyPressed(EventRegistrationToken t);
    IntPtr get_ParentWindow(); void set_ParentWindow(IntPtr p);
    void NotifyParentWindowPositionChanged(); void Close();
    ICoreWebView2 get_CoreWebView2();
    COREWEBVIEW2_COLOR get_DefaultBackgroundColor();
    void set_DefaultBackgroundColor(COREWEBVIEW2_COLOR c);
  }

  [ComImport, Guid("76eceacb-0462-4d94-ac83-423a6793775e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ICoreWebView2 {
    IntPtr get_Settings();
    [return: MarshalAs(UnmanagedType.LPWStr)] string get_Source();
    void Navigate([MarshalAs(UnmanagedType.LPWStr)] string uri);
    void NavigateToString([MarshalAs(UnmanagedType.LPWStr)] string html);
    void add_NavigationStarting(IntPtr h, out EventRegistrationToken t); void remove_NavigationStarting(EventRegistrationToken t);
    void add_ContentLoading(IntPtr h, out EventRegistrationToken t); void remove_ContentLoading(EventRegistrationToken t);
    void add_SourceChanged(IntPtr h, out EventRegistrationToken t); void remove_SourceChanged(EventRegistrationToken t);
    void add_HistoryChanged(IntPtr h, out EventRegistrationToken t); void remove_HistoryChanged(EventRegistrationToken t);
    void add_NavigationCompleted(IntPtr h, out EventRegistrationToken t); void remove_NavigationCompleted(EventRegistrationToken t);
    void add_FrameNavigationStarting(IntPtr h, out EventRegistrationToken t); void remove_FrameNavigationStarting(EventRegistrationToken t);
    void add_FrameNavigationCompleted(IntPtr h, out EventRegistrationToken t); void remove_FrameNavigationCompleted(EventRegistrationToken t);
    void add_ScriptDialogOpening(IntPtr h, out EventRegistrationToken t); void remove_ScriptDialogOpening(EventRegistrationToken t);
    void add_PermissionRequested(IntPtr h, out EventRegistrationToken t); void remove_PermissionRequested(EventRegistrationToken t);
    void add_ProcessFailed(IntPtr h, out EventRegistrationToken t); void remove_ProcessFailed(EventRegistrationToken t);
    void AddScriptToExecuteOnDocumentCreated([MarshalAs(UnmanagedType.LPWStr)] string js, ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler h);
    void RemoveScriptToExecuteOnDocumentCreated([MarshalAs(UnmanagedType.LPWStr)] string id);
    void ExecuteScript([MarshalAs(UnmanagedType.LPWStr)] string js, ICoreWebView2ExecuteScriptCompletedHandler h);
    void CapturePreview(int fmt, IntPtr stream, IntPtr h);
    void Reload();
    void PostWebMessageAsJson([MarshalAs(UnmanagedType.LPWStr)] string json);
    void PostWebMessageAsString([MarshalAs(UnmanagedType.LPWStr)] string s);
    void add_WebMessageReceived(ICoreWebView2WebMessageReceivedEventHandler h, out EventRegistrationToken t);
    void remove_WebMessageReceived(EventRegistrationToken t);
  }

  public class EnvHandler : ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler {
    private Action<int, ICoreWebView2Environment> _cb;
    public EnvHandler(Action<int, ICoreWebView2Environment> cb) { _cb = cb; }
    public void Invoke(int err, ICoreWebView2Environment env) { _cb(err, env); }
  }
  public class CtrlHandler : ICoreWebView2CreateCoreWebView2ControllerCompletedHandler {
    private Action<int, ICoreWebView2Controller> _cb;
    public CtrlHandler(Action<int, ICoreWebView2Controller> cb) { _cb = cb; }
    public void Invoke(int err, ICoreWebView2Controller ctrl) { _cb(err, ctrl); }
  }
  public class MsgHandler : ICoreWebView2WebMessageReceivedEventHandler {
    private Action<string> _cb;
    public MsgHandler(Action<string> cb) { _cb = cb; }
    public void Invoke(ICoreWebView2 sender, ICoreWebView2WebMessageReceivedEventArgs args) {
      try {
        string raw = args.TryGetWebMessageAsString();
        if (string.IsNullOrEmpty(raw)) raw = args.get_webMessageAsJson();
        _cb(raw);
      } catch {}
    }
  }

  public class PetForm : Form {
    protected override CreateParams CreateParams {
      get {
        var cp = base.CreateParams;
        cp.ExStyle |= 0x00000080; // WS_EX_TOOLWINDOW (hide from Alt+Tab & taskbar)
        return cp;
      }
    }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override void OnPaintBackground(PaintEventArgs e) {
      e.Graphics.Clear(Color.FromArgb(0, 0, 0, 0));
    }
  }

  public static class Host {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr LoadLibrary(string lpFileName);
    [DllImport("kernel32.dll", CharSet = CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr hModule, string procName);
    [DllImport("dwmapi.dll")] static extern int DwmExtendFrameIntoClientArea(IntPtr hWnd, ref MARGINS pMarInset);
    [DllImport("dwmapi.dll")] static extern int DwmEnableBlurBehindWindow(IntPtr hWnd, ref DWM_BLURBEHIND pBlurBehind);
    [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int x1, int y1, int x2, int y2);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr hObject);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
    [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT lpPoint);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vKey);

    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    delegate int CreateEnvDel(
      [MarshalAs(UnmanagedType.Bool)] bool checkRunning,
      int runtimeType,
      [MarshalAs(UnmanagedType.LPWStr)] string userDataFolder,
      ICoreWebView2EnvironmentOptions options,
      ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler handler
    );

    const int GWL_EXSTYLE = -20;
    const int WS_EX_LAYERED = 0x00080000;
    const int WS_EX_TRANSPARENT = 0x00000020;
    const uint LWA_ALPHA = 0x02;
    const int VK_LBUTTON = 0x01;

    static ICoreWebView2Environment _env;
    static ICoreWebView2Controller _ctrl;
    static ICoreWebView2 _wv;
    static EnvHandler _envH;
    static CtrlHandler _ctrlH;
    static MsgHandler _msgH;
    static EnvOptions _opts;
    static PetForm _form;
    static JavaScriptSerializer _json = new JavaScriptSerializer();
    static List<Rectangle> _hitRects = new List<Rectangle>();
    static bool _ignoring = false;
    static bool _dragging = false;
    static bool _dragMoved = false;
    static POINT _dragCursorStart;
    static Point _dragWinStart;
    static int _port;
    static Timer _hoverTimer;
    static Timer _dragTimer;
    static ContextMenuStrip _menu;

    static void SetIgnoreMouse(bool ignore) {
      if (_form == null || _form.IsDisposed || _ignoring == ignore) return;
      _ignoring = ignore;
      int ex = GetWindowLong(_form.Handle, GWL_EXSTYLE);
      if (ignore) {
        SetWindowLong(_form.Handle, GWL_EXSTYLE, ex | WS_EX_LAYERED | WS_EX_TRANSPARENT);
        SetLayeredWindowAttributes(_form.Handle, 0, 255, LWA_ALPHA);
      } else {
        SetWindowLong(_form.Handle, GWL_EXSTYLE, (ex | WS_EX_LAYERED) & ~WS_EX_TRANSPARENT);
        SetLayeredWindowAttributes(_form.Handle, 0, 255, LWA_ALPHA);
      }
    }

    static void PostPrefs(Dictionary<string, object> patch) {
      try {
        string body = _json.Serialize(new Dictionary<string, object> { { "prefs", patch } });
        byte[] bytes = Encoding.UTF8.GetBytes(body);
        var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + _port + "/api/suite/pet-prefs");
        req.Method = "POST";
        req.Proxy = null;
        req.ContentType = "application/json";
        req.Timeout = 2000;
        req.ContentLength = bytes.Length;
        using (var st = req.GetRequestStream()) st.Write(bytes, 0, bytes.Length);
        using (var resp = req.GetResponse()) {}
      } catch {}
    }

    static void SendMenuAction(string jsonPayload) {
      if (_wv == null) return;
      try {
        _wv.ExecuteScript("window.__agyMenuAction && window.__agyMenuAction(" + jsonPayload + ");", null);
      } catch {}
    }

    static void ComputeWindowSize(int sizePx, bool showBubbles, out int w, out int h) {
      int sz = Math.Max(64, Math.Min(320, sizePx));
      int wideW = (int)Math.Ceiling(sz * 2.42) + 28;
      int wideH = (int)Math.Ceiling(sz * 1.36);
      if (showBubbles) {
        w = Math.Max(280, sz + 160, wideW);
        h = Math.Max(wideH, sz + 114);
      } else {
        w = Math.Max(160, wideW);
        h = Math.Max(150, wideH);
      }
    }

    static void ClampAndMove(int nextX, int nextY, int w, int h) {
      var vs = SystemInformation.VirtualScreen;
      int keep = 56;
      int minX = vs.Left - Math.Max(0, w - keep);
      int maxX = vs.Right - keep;
      int minY = vs.Top - Math.Max(0, (int)(h * 0.35));
      int maxY = vs.Bottom - keep;
      int cx = Math.Max(minX, Math.Min(maxX, nextX));
      int cy = Math.Max(minY, Math.Min(maxY, nextY));
      _form.Bounds = new Rectangle(cx, cy, w, h);
      if (_ctrl != null) {
        _ctrl.set_Bounds(new tagRECT { left = 0, top = 0, right = w, bottom = h });
        _ctrl.NotifyParentWindowPositionChanged();
      }
    }

    static void BuildContextMenu() {
      _menu = new ContextMenuStrip();
      _menu.Items.Add("♥ 随机互动", null, (s, e) => SendMenuAction("{\"type\":\"pat\"}"));
      _menu.Items.Add("⭐ 喂食 Token", null, (s, e) => SendMenuAction("{\"type\":\"feed\"}"));
      _menu.Items.Add("🎲 随机播放动作", null, (s, e) => SendMenuAction("{\"type\":\"roll\"}"));
      _menu.Items.Add("🎆 放烟花", null, (s, e) => SendMenuAction("{\"type\":\"fireworks\"}"));
      _menu.Items.Add(new ToolStripSeparator());
      var sizeMenu = new ToolStripMenuItem("📏 人物大小");
      int[] presets = new int[] { 72, 96, 122, 152, 200, 260 };
      string[] names = new string[] { "迷你 72px", "精致 96px", "标准 122px", "大图 152px", "超大 200px", "巨无霸 260px" };
      string[] keys = new string[] { "mini", "compact", "standard", "large", "xlarge", "xxlarge" };
      for (int i = 0; i < presets.Length; i++) {
        int px = presets[i];
        string pk = keys[i];
        sizeMenu.DropDownItems.Add(names[i], null, (s, e) => {
          SendMenuAction("{\"type\":\"setSize\",\"sizePx\":" + px + ",\"preset\":\"" + pk + "\"}");
        });
      }
      _menu.Items.Add(sizeMenu);
      _menu.Items.Add("📌 切换置顶", null, (s, e) => {
        bool next = !_form.TopMost;
        _form.TopMost = next;
        PostPrefs(new Dictionary<string, object> { { "desktopAlwaysOnTop", next } });
      });
      _menu.Items.Add(new ToolStripSeparator());
      _menu.Items.Add("🏠 回到应用内（关闭桌面悬浮）", null, (s, e) => {
        PostPrefs(new Dictionary<string, object> { { "desktopFloat", false } });
        CloseHost();
      });
    }

    static void CloseHost() {
      try { if (_hoverTimer != null) _hoverTimer.Stop(); } catch {}
      try { if (_dragTimer != null) _dragTimer.Stop(); } catch {}
      try { if (_ctrl != null) _ctrl.Close(); } catch {}
      try { if (_form != null && !_form.IsDisposed) _form.Close(); } catch {}
    }

    static void HandleMessage(string raw) {
      if (string.IsNullOrEmpty(raw)) return;
      try {
        var msg = _json.Deserialize<Dictionary<string, object>>(raw);
        if (msg == null || !msg.ContainsKey("type")) return;
        string type = Convert.ToString(msg["type"]);
        if (type == "ignoreMouse") {
          bool ig = msg.ContainsKey("value") && Convert.ToBoolean(msg["value"]);
          if (!_dragging) SetIgnoreMouse(ig);
        } else if (type == "hitRects") {
          var next = new List<Rectangle>();
          var arr = msg.ContainsKey("rects") ? msg["rects"] as System.Collections.ArrayList : null;
          if (arr != null) {
            foreach (var item in arr) {
              var d = item as Dictionary<string, object>;
              if (d == null) continue;
              int l = Convert.ToInt32(d["left"]);
              int t = Convert.ToInt32(d["top"]);
              int r = Convert.ToInt32(d["right"]);
              int b = Convert.ToInt32(d["bottom"]);
              if (r > l && b > t) next.Add(Rectangle.FromLTRB(l - 4, t - 4, r + 4, b + 4));
            }
          }
          _hitRects = next;
        } else if (type == "dragStart") {
          GetCursorPos(out _dragCursorStart);
          _dragWinStart = _form.Location;
          _dragging = true;
          _dragMoved = false;
          SetIgnoreMouse(false);
          _dragTimer.Start();
        } else if (type == "dragMove") {
          if (_dragging) {
            POINT cur;
            GetCursorPos(out cur);
            int dx = cur.X - _dragCursorStart.X;
            int dy = cur.Y - _dragCursorStart.Y;
            if (!_dragMoved && (Math.Abs(dx) > 3 || Math.Abs(dy) > 3)) _dragMoved = true;
            if (_dragMoved) ClampAndMove(_dragWinStart.X + dx, _dragWinStart.Y + dy, _form.Width, _form.Height);
          }
        } else if (type == "dragEnd") {
          if (_dragging) {
            _dragging = false;
            _dragTimer.Stop();
            if (_dragMoved) {
              PostPrefs(new Dictionary<string, object> { { "desktopX", _form.Left }, { "desktopY", _form.Top } });
            }
          }
        } else if (type == "resize") {
          int sz = msg.ContainsKey("sizePx") ? Convert.ToInt32(msg["sizePx"]) : 96;
          bool sb = !msg.ContainsKey("showBubbles") || Convert.ToBoolean(msg["showBubbles"]);
          int w, h;
          ComputeWindowSize(sz, sb, out w, out h);
          int cx = _form.Left + _form.Width / 2;
          int by = _form.Top + _form.Height;
          ClampAndMove(cx - w / 2, by - h, w, h);
        } else if (type == "setAlwaysOnTop") {
          _form.TopMost = !msg.ContainsKey("value") || Convert.ToBoolean(msg["value"]);
        } else if (type == "returnToApp") {
          PostPrefs(new Dictionary<string, object> { { "desktopFloat", false } });
          CloseHost();
        } else if (type == "contextMenu") {
          POINT pt;
          GetCursorPos(out pt);
          SetIgnoreMouse(false);
          _menu.Show(pt.X, pt.Y);
        }
      } catch {}
    }

    static string BuildBridgeScript() {
      return @"(() => {
        if (window.agyDesktopPet) return;
        const post = (obj) => { try { window.chrome?.webview?.postMessage(JSON.stringify(obj)); } catch {} };
        const menuHandlers = [];
        window.__agyMenuAction = (act) => { for (const fn of menuHandlers) { try { fn(act); } catch {} } };
        window.agyDesktopPet = {
          platform: 'win32',
          setIgnoreMouse: (v) => post({ type: 'ignoreMouse', value: Boolean(v) }),
          setHitRects: (rects) => post({ type: 'hitRects', rects: Array.isArray(rects) ? rects : [] }),
          startDrag: () => post({ type: 'dragStart' }),
          moveDrag: () => post({ type: 'dragMove' }),
          endDrag: () => post({ type: 'dragEnd' }),
          resizeWindow: (opts) => post({ type: 'resize', ...(opts || {}) }),
          setAlwaysOnTop: (v) => post({ type: 'setAlwaysOnTop', value: Boolean(v) }),
          showContextMenu: (opts) => post({ type: 'contextMenu', ...(opts || {}) }),
          returnToApp: () => post({ type: 'returnToApp' }),
          onMenuAction: (fn) => {
            if (typeof fn !== 'function') return () => {};
            menuHandlers.push(fn);
            return () => { const i = menuHandlers.indexOf(fn); if (i >= 0) menuHandlers.splice(i, 1); };
          },
        };
      })();";
    }

    public static int Run(string dllPath, string userDataDir, int port, int width, int height, bool alwaysOnTop, string posX, string posY) {
      _port = port;
      IntPtr hMod = LoadLibrary(dllPath);
      if (hMod == IntPtr.Zero) return 3;
      IntPtr proc = GetProcAddress(hMod, "CreateWebViewEnvironmentWithOptionsInternal");
      if (proc == IntPtr.Zero) return 4;
      var createEnv = (CreateEnvDel)Marshal.GetDelegateForFunctionPointer(proc, typeof(CreateEnvDel));

      var wa = Screen.PrimaryScreen.WorkingArea;
      int startX = wa.Right - width - 28;
      int startY = wa.Bottom - height - 24;
      int parsedX, parsedY;
      if (posX != "auto" && int.TryParse(posX, out parsedX)) startX = parsedX;
      if (posY != "auto" && int.TryParse(posY, out parsedY)) startY = parsedY;

      _form = new PetForm {
        Text = "__AGY_DESKTOP_PET__",
        FormBorderStyle = FormBorderStyle.None,
        StartPosition = FormStartPosition.Manual,
        Bounds = new Rectangle(startX, startY, width, height),
        BackColor = Color.Black,
        TopMost = alwaysOnTop,
        ShowInTaskbar = false,
      };
      BuildContextMenu();
      _form.Show();

      var margins = new MARGINS { cxLeftWidth = -1, cxRightWidth = -1, cyTopHeight = -1, cyBottomHeight = -1 };
      DwmExtendFrameIntoClientArea(_form.Handle, ref margins);
      IntPtr rgn = CreateRectRgn(0, 0, -1, -1);
      var bb = new DWM_BLURBEHIND { dwFlags = 3, fEnable = true, hRgnBlur = rgn, fTransitionOnMaximized = false };
      DwmEnableBlurBehindWindow(_form.Handle, ref bb);
      DeleteObject(rgn);
      SetIgnoreMouse(true);

      _dragTimer = new Timer { Interval = 16 };
      _dragTimer.Tick += (s, e) => {
        if (!_dragging) { _dragTimer.Stop(); return; }
        if ((GetAsyncKeyState(VK_LBUTTON) & 0x8000) == 0) {
          _dragging = false;
          _dragTimer.Stop();
          if (_dragMoved) {
            PostPrefs(new Dictionary<string, object> { { "desktopX", _form.Left }, { "desktopY", _form.Top } });
          }
          try { _wv?.ExecuteScript("window.__agyMacDragEnd && window.__agyMacDragEnd(" + _form.Left + "," + _form.Top + "," + (_dragMoved ? "true" : "false") + ");", null); } catch {}
          return;
        }
        POINT cur;
        GetCursorPos(out cur);
        int dx = cur.X - _dragCursorStart.X;
        int dy = cur.Y - _dragCursorStart.Y;
        if (!_dragMoved && (Math.Abs(dx) > 3 || Math.Abs(dy) > 3)) _dragMoved = true;
        if (_dragMoved) ClampAndMove(_dragWinStart.X + dx, _dragWinStart.Y + dy, _form.Width, _form.Height);
      };

      _hoverTimer = new Timer { Interval = 60 };
      _hoverTimer.Tick += (s, e) => {
        if (_dragging || _menu.Visible || _form.IsDisposed) return;
        POINT pt;
        GetCursorPos(out pt);
        int lx = pt.X - _form.Left;
        int ly = pt.Y - _form.Top;
        bool hit = false;
        var snapshot = _hitRects;
        for (int i = 0; i < snapshot.Count; i++) {
          if (snapshot[i].Contains(lx, ly)) { hit = true; break; }
        }
        if (snapshot.Count == 0) hit = (lx >= 0 && ly >= 0 && lx <= _form.Width && ly <= _form.Height);
        SetIgnoreMouse(!hit);
      };
      _hoverTimer.Start();

      _opts = new EnvOptions();
      _msgH = new MsgHandler(HandleMessage);
      _envH = new EnvHandler((err, env) => {
        if (err != 0 || env == null) { CloseHost(); return; }
        _env = env;
        _ctrlH = new CtrlHandler((cerr, ctrl) => {
          if (cerr != 0 || ctrl == null) { CloseHost(); return; }
          _ctrl = ctrl;
          ((ICoreWebView2Controller2)ctrl).set_DefaultBackgroundColor(new COREWEBVIEW2_COLOR { A = 0, R = 0, G = 0, B = 0 });
          ctrl.set_Bounds(new tagRECT { left = 0, top = 0, right = _form.Width, bottom = _form.Height });
          ctrl.set_IsVisible(1);
          _wv = ctrl.get_CoreWebView2();
          EventRegistrationToken tok;
          _wv.add_WebMessageReceived(_msgH, out tok);
          _wv.AddScriptToExecuteOnDocumentCreated(BuildBridgeScript(), null);
          _wv.Navigate("http://127.0.0.1:" + _port + "/api/suite/pet-desktop-html?platform=win32");
        });
        env.CreateCoreWebView2Controller(_form.Handle, _ctrlH);
      });

      int hr = createEnv(true, 0, userDataDir, _opts, _envH);
      if (hr != 0) { CloseHost(); return 5; }
      Application.Run(_form);
      return 0;
    }
  }
}
"@

$exitCode = [AgyDesktopPetHost.Host]::Run($dllPath, $UserDataDir, $Port, $Width, $Height, ($AlwaysOnTop -ne 0), $PosX, $PosY)
exit $exitCode
