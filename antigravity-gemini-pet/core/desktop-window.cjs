'use strict';

/**
 * Gemini 娘独立透明桌面悬浮窗控制器（Windows Electron 主进程原生承载，默认关闭）
 * -----------------------------------------------------------------------------
 * - 零修改 app.asar，由 native-bootstrap.cjs 在主进程按需加载；
 * - 默认 desktopFloat = false：不创建任何额外窗口，0 额外内存与 CPU 开销；
 * - 开启后创建 100% 透明无边框置顶窗口，支持跨屏自由拖出 Antigravity 应用区域、
 *   透明边缘点击穿透（setIgnoreMouseEvents forward）与原生右键菜单一键收回应用内。
 */

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_DAEMON_PORT = Number(process.env.AGY_SWITCHER_PORT || 19823);

function computeWindowDims(prefs = {}) {
  const sizePx = Math.max(64, Math.min(320, Math.round(Number(prefs.sizePx) || 96)));
  const showBubbles = prefs.showBubbles !== false;
  const wideWidth = Math.ceil(sizePx * 2.42) + 28;
  const wideHeight = Math.ceil(sizePx * 1.36);
  if (showBubbles) {
    return {
      sizePx,
      width: Math.max(280, sizePx + 160, wideWidth),
      height: Math.max(wideHeight, sizePx + 114),
      bottomMargin: 14,
    };
  }
  return {
    sizePx,
    width: Math.max(160, wideWidth),
    height: Math.max(150, wideHeight),
    bottomMargin: 12,
  };
}

function getVirtualDisplayBounds(screen) {
  try {
    const displays = typeof screen?.getAllDisplays === 'function' ? screen.getAllDisplays() : [];
    if (Array.isArray(displays) && displays.length > 0) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const d of displays) {
        const b = d?.workArea || d?.bounds;
        if (!b) continue;
        if (b.x < minX) minX = b.x;
        if (b.y < minY) minY = b.y;
        if (b.x + b.width > maxX) maxX = b.x + b.width;
        if (b.y + b.height > maxY) maxY = b.y + b.height;
      }
      if (Number.isFinite(minX) && Number.isFinite(maxX)) {
        return { x: minX, y: minY, width: Math.max(320, maxX - minX), height: Math.max(240, maxY - minY) };
      }
    }
    const primary = screen?.getPrimaryDisplay?.();
    const wa = primary?.workArea || primary?.bounds;
    if (wa) return { x: wa.x, y: wa.y, width: wa.width, height: wa.height };
  } catch {}
  return { x: 0, y: 0, width: 1920, height: 1080 };
}

function clampToDisplays(x, y, width, height, screen) {
  const v = getVirtualDisplayBounds(screen);
  const keepVisible = 56;
  const minX = v.x - Math.max(0, width - keepVisible);
  const maxX = v.x + v.width - keepVisible;
  const minY = v.y - Math.max(0, Math.floor(height * 0.35));
  const maxY = v.y + v.height - keepVisible;
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, x))),
    y: Math.round(Math.max(minY, Math.min(maxY, y))),
  };
}

function defaultDesktopPosition(width, height, screen) {
  try {
    const primary = screen?.getPrimaryDisplay?.();
    const wa = primary?.workArea || primary?.bounds;
    if (wa) {
      return {
        x: Math.round(wa.x + wa.width - width - 28),
        y: Math.round(wa.y + wa.height - height - 24),
      };
    }
  } catch {}
  return { x: 1400, y: 760 };
}

function createDesktopPetManager(options = {}) {
  const electron = options.electron;
  const suiteRoot = options.suiteRoot;
  const daemonPort = Number(options.daemonPort || DEFAULT_DAEMON_PORT);
  const daemonOrigin = `http://127.0.0.1:${daemonPort}`;
  const petPrefsFile = options.petPrefsFile || path.join(suiteRoot, 'data', 'pet-prefs.json');
  const settingsFile = options.settingsFile || path.join(suiteRoot, 'data', 'suite-settings.json');
  const preloadPath = options.preloadPath || path.join(__dirname, 'desktop-preload.cjs');
  const readSettings = options.readSettings || (() => {
    try {
      const raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8').replace(/^\uFEFF/, ''));
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  });
  const readPetPrefs = options.readPetPrefs || (() => {
    try {
      if (!fs.existsSync(petPrefsFile)) return {};
      const raw = JSON.parse(fs.readFileSync(petPrefsFile, 'utf8').replace(/^\uFEFF/, ''));
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  });
  const writePetPrefsPatch = options.writePetPrefsPatch || ((patch) => {
    try {
      const prev = readPetPrefs();
      const next = { ...prev, ...patch };
      fs.mkdirSync(path.dirname(petPrefsFile), { recursive: true });
      const tmp = `${petPrefsFile}.tmp-${process.pid}-${Date.now()}`;
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8');
      fs.renameSync(tmp, petPrefsFile);
      return next;
    } catch {
      return null;
    }
  });
  const postJson = options.postJson || ((urlPath, payload) => {
    if (typeof fetch !== 'function') return Promise.resolve();
    return fetch(`${daemonOrigin}${urlPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(2000) : undefined,
    }).catch(() => {});
  });

  let petWin = null;
  let disposed = false;
  let ipcBound = false;
  let dragState = null;
  let lastDims = null;
  let lastAlwaysOnTop = null;
  let lastPrefsMtime = -1;
  let lastSettingsMtime = -1;
  let watcher = null;
  let pollTimer = null;
  let hostHeartbeatTimer = null;

  function isPetWinAlive() {
    return Boolean(petWin && !petWin.isDestroyed?.());
  }

  function isEnabledByConfig() {
    const s = readSettings() || {};
    if (s.geminiPet === false) return false;
    if (Array.isArray(s.installedModules) && !s.installedModules.includes('geminiPet')) return false;
    const p = readPetPrefs() || {};
    return p.desktopFloat === true;
  }

  function persistPrefs(patch) {
    writePetPrefsPatch(patch);
    postJson('/api/suite/pet-prefs', { prefs: patch });
  }

  function sendMenuAction(action) {
    if (!isPetWinAlive()) return;
    try {
      petWin.webContents?.send?.('agy-pet-menu-action', action);
    } catch {}
  }

  function bindIpcHandlers() {
    if (ipcBound || !electron?.ipcMain?.on) return;
    ipcBound = true;

    electron.ipcMain.on('agy-pet-ignore-mouse', (event, ignore) => {
      if (!isPetWinAlive() || event.sender !== petWin.webContents) return;
      try {
        if (ignore && !dragState) {
          petWin.setIgnoreMouseEvents(true, { forward: true });
        } else {
          petWin.setIgnoreMouseEvents(false);
        }
      } catch {}
    });

    electron.ipcMain.on('agy-pet-drag-start', (event) => {
      if (!isPetWinAlive() || event.sender !== petWin.webContents) return;
      try {
        petWin.setIgnoreMouseEvents(false);
        const cursor = electron.screen.getCursorScreenPoint();
        const bounds = petWin.getBounds();
        dragState = {
          cursorX: cursor.x,
          cursorY: cursor.y,
          winX: bounds.x,
          winY: bounds.y,
          width: bounds.width,
          height: bounds.height,
        };
      } catch {
        dragState = null;
      }
    });

    electron.ipcMain.on('agy-pet-drag-move', (event) => {
      if (!isPetWinAlive() || !dragState || event.sender !== petWin.webContents) return;
      try {
        const cursor = electron.screen.getCursorScreenPoint();
        const nextX = dragState.winX + (cursor.x - dragState.cursorX);
        const nextY = dragState.winY + (cursor.y - dragState.cursorY);
        const clamped = clampToDisplays(nextX, nextY, dragState.width, dragState.height, electron.screen);
        petWin.setBounds({
          x: clamped.x,
          y: clamped.y,
          width: dragState.width,
          height: dragState.height,
        });
      } catch {}
    });

    electron.ipcMain.on('agy-pet-drag-end', (event) => {
      if (!isPetWinAlive() || event.sender !== petWin.webContents) return;
      dragState = null;
      try {
        const b = petWin.getBounds();
        persistPrefs({ desktopX: Math.round(b.x), desktopY: Math.round(b.y) });
      } catch {}
    });

    electron.ipcMain.on('agy-pet-resize', (event, opts) => {
      if (!isPetWinAlive() || event.sender !== petWin.webContents) return;
      applyWindowPrefs(opts || readPetPrefs());
    });

    electron.ipcMain.on('agy-pet-return-to-app', (event) => {
      if (!isPetWinAlive() || event.sender !== petWin.webContents) return;
      persistPrefs({ desktopFloat: false });
      destroyWindow();
    });

    electron.ipcMain.on('agy-pet-context-menu', (event, payload = {}) => {
      if (!isPetWinAlive() || event.sender !== petWin.webContents || !electron.Menu?.buildFromTemplate) return;
      const cn = payload.lang !== 'en';
      const curSize = Number(payload.sizePx) || 96;
      const showBubbles = payload.showBubbles !== false;
      const dndMode = Boolean(payload.dndMode);
      const alwaysOnTop = payload.desktopAlwaysOnTop !== false;
      const template = [
        { label: cn ? '♥ 随机互动' : '♥ Interact', click: () => sendMenuAction({ type: 'pat' }) },
        { label: cn ? '⭐ 喂食 Token' : '⭐ Feed Tokens', click: () => sendMenuAction({ type: 'feed' }) },
        { label: cn ? '🎲 随机播放动作' : '🎲 Random Action', click: () => sendMenuAction({ type: 'roll' }) },
        { label: cn ? '🎆 放烟花' : '🎆 Fireworks', click: () => sendMenuAction({ type: 'fireworks' }) },
        { type: 'separator' },
        {
          label: cn ? '📏 人物大小' : '📏 Pet Size',
          submenu: [
            { label: cn ? '迷你 72px' : 'Mini 72px', type: 'radio', checked: curSize === 72, click: () => sendMenuAction({ type: 'setSize', sizePx: 72, preset: 'mini' }) },
            { label: cn ? '精致 96px' : 'Compact 96px', type: 'radio', checked: curSize === 96, click: () => sendMenuAction({ type: 'setSize', sizePx: 96, preset: 'compact' }) },
            { label: cn ? '标准 122px' : 'Standard 122px', type: 'radio', checked: curSize === 122, click: () => sendMenuAction({ type: 'setSize', sizePx: 122, preset: 'standard' }) },
            { label: cn ? '大图 152px' : 'Large 152px', type: 'radio', checked: curSize === 152, click: () => sendMenuAction({ type: 'setSize', sizePx: 152, preset: 'large' }) },
            { label: cn ? '超大 200px' : 'X-Large 200px', type: 'radio', checked: curSize === 200, click: () => sendMenuAction({ type: 'setSize', sizePx: 200, preset: 'xlarge' }) },
            { label: cn ? '巨无霸 260px' : 'XX-Large 260px', type: 'radio', checked: curSize === 260, click: () => sendMenuAction({ type: 'setSize', sizePx: 260, preset: 'xxlarge' }) },
          ],
        },
        {
          label: cn ? '💬 显示文字气泡' : '💬 Show Text Bubbles',
          type: 'checkbox',
          checked: showBubbles,
          click: () => sendMenuAction({ type: 'toggleBubbles', value: !showBubbles }),
        },
        {
          label: cn ? '🌙 专注免打扰' : '🌙 Focus DND',
          type: 'checkbox',
          checked: dndMode,
          click: () => sendMenuAction({ type: 'toggleDnd', value: !dndMode }),
        },
        {
          label: cn ? '📌 始终置顶' : '📌 Always On Top',
          type: 'checkbox',
          checked: alwaysOnTop,
          click: () => {
            const next = !alwaysOnTop;
            persistPrefs({ desktopAlwaysOnTop: next });
            applyWindowPrefs({ ...readPetPrefs(), desktopAlwaysOnTop: next });
          },
        },
        { type: 'separator' },
        {
          label: cn ? '🏠 回到应用内（关闭桌面悬浮）' : '🏠 Return Inside App (Turn Off Float)',
          click: () => {
            persistPrefs({ desktopFloat: false });
            destroyWindow();
          },
        },
      ];
      try {
        const menu = electron.Menu.buildFromTemplate(template);
        menu.popup({ window: petWin });
      } catch {}
    });
  }

  function applyWindowPrefs(prefs = {}) {
    if (!isPetWinAlive()) return;
    const dims = computeWindowDims(prefs);
    const alwaysOnTop = prefs.desktopAlwaysOnTop !== false;
    if (lastAlwaysOnTop !== alwaysOnTop) {
      lastAlwaysOnTop = alwaysOnTop;
      try {
        petWin.setAlwaysOnTop(alwaysOnTop, alwaysOnTop ? 'screen-saver' : 'normal');
      } catch {}
    }
    if (!lastDims || lastDims.width !== dims.width || lastDims.height !== dims.height) {
      try {
        const oldBounds = petWin.getBounds();
        // 保持人物脚底中心点锚定不变，缩放时不漂移
        const centerX = oldBounds.x + oldBounds.width / 2;
        const bottomY = oldBounds.y + oldBounds.height;
        const nextX = centerX - dims.width / 2;
        const nextY = bottomY - dims.height;
        const clamped = clampToDisplays(nextX, nextY, dims.width, dims.height, electron.screen);
        petWin.setBounds({ x: clamped.x, y: clamped.y, width: dims.width, height: dims.height });
      } catch {}
      lastDims = dims;
    }
  }

  function ensureWindow() {
    if (disposed || isPetWinAlive() || !electron?.BrowserWindow) return petWin;
    if (electron.app && typeof electron.app.isReady === 'function' && !electron.app.isReady()) {
      electron.app.whenReady().then(() => {
        if (!disposed && isEnabledByConfig()) ensureWindow();
      }).catch(() => {});
      return null;
    }
    bindIpcHandlers();
    const prefs = readPetPrefs() || {};
    const dims = computeWindowDims(prefs);
    const fallback = defaultDesktopPosition(dims.width, dims.height, electron.screen);
    const rawX = Number.isFinite(Number(prefs.desktopX)) ? Number(prefs.desktopX) : fallback.x;
    const rawY = Number.isFinite(Number(prefs.desktopY)) ? Number(prefs.desktopY) : fallback.y;
    const pos = clampToDisplays(rawX, rawY, dims.width, dims.height, electron.screen);
    const alwaysOnTop = prefs.desktopAlwaysOnTop !== false;

    const win = new electron.BrowserWindow({
      title: '__AGY_DESKTOP_PET__',
      width: dims.width,
      height: dims.height,
      x: pos.x,
      y: pos.y,
      transparent: true,
      frame: false,
      alwaysOnTop,
      skipTaskbar: true,
      hasShadow: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      show: false,
      backgroundColor: '#00000000',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        preload: preloadPath,
        backgroundThrottling: false,
      },
    });
    win.__agyDesktopPetWindow = true;
    petWin = win;
    lastDims = dims;
    lastAlwaysOnTop = alwaysOnTop;

    try {
      win.setAlwaysOnTop(alwaysOnTop, alwaysOnTop ? 'screen-saver' : 'normal');
      win.setVisibleOnAllWorkspaces?.(true, { visibleOnFullScreen: true });
      win.setIgnoreMouseEvents(true, { forward: true });
    } catch {}

    win.once('ready-to-show', () => {
      if (win === petWin && !win.isDestroyed()) {
        try { win.showInactive?.() ?? win.show(); } catch {}
      }
    });
    win.on('closed', () => {
      if (petWin === win) {
        petWin = null;
        dragState = null;
        lastDims = null;
        lastAlwaysOnTop = null;
      }
      postJson('/api/suite/pet-state', { role: 'desktop', desktopActive: false });
    });

    const url = `${daemonOrigin}/api/suite/pet-desktop-html?platform=${encodeURIComponent(process.platform)}`;
    try {
      const p = win.loadURL(url);
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          setTimeout(() => {
            if (win === petWin && !win.isDestroyed()) win.loadURL(url).catch(() => {});
          }, 1500);
        });
      }
    } catch {}
    return win;
  }

  function destroyWindow() {
    dragState = null;
    lastDims = null;
    lastAlwaysOnTop = null;
    if (isPetWinAlive()) {
      const target = petWin;
      petWin = null;
      try { target.destroy(); } catch { try { target.close(); } catch {} }
    }
    postJson('/api/suite/pet-state', { role: 'desktop', desktopActive: false });
  }

  function sync(force = false) {
    if (disposed) return;
    if (!force) {
      let pm = -1;
      let sm = -1;
      try { pm = fs.statSync(petPrefsFile).mtimeMs; } catch {}
      try { sm = fs.statSync(settingsFile).mtimeMs; } catch {}
      if (pm === lastPrefsMtime && sm === lastSettingsMtime) return;
      lastPrefsMtime = pm;
      lastSettingsMtime = sm;
    }
    if (isEnabledByConfig()) {
      if (isPetWinAlive()) applyWindowPrefs(readPetPrefs());
      else ensureWindow();
    } else if (isPetWinAlive()) {
      destroyWindow();
    }
  }

  function announceHost() {
    if (disposed) return;
    postJson('/api/suite/pet-state', { role: 'host', hostReady: true, platform: process.platform });
  }

  function start() {
    if (disposed) return;
    sync(true);
    announceHost();

    // 监听主窗口关闭：当所有 Antigravity 主窗口关闭时立即销毁悬浮窗，绝不阻止应用正常退出
    if (electron?.app?.on) {
      electron.app.on('browser-window-created', (_event, win) => {
        if (!win || win.__agyDesktopPetWindow) return;
        win.on?.('closed', () => {
          if (!isPetWinAlive()) return;
          const remaining = (electron.BrowserWindow?.getAllWindows?.() || []).filter(
            (w) => w && !w.isDestroyed?.() && !w.__agyDesktopPetWindow
          );
          if (remaining.length === 0) destroyWindow();
        });
      });
      electron.app.on('before-quit', () => {
        disposed = true;
        destroyWindow();
      });
    }

    try {
      const dataDir = path.dirname(petPrefsFile);
      fs.mkdirSync(dataDir, { recursive: true });
      watcher = fs.watch(dataDir, (_eventType, filename) => {
        if (!filename || /pet-prefs\.json|suite-settings\.json/i.test(String(filename))) {
          setTimeout(() => sync(true), 40);
        }
      });
      watcher.unref?.();
    } catch {}

    pollTimer = setInterval(() => sync(false), 900);
    pollTimer.unref?.();

    hostHeartbeatTimer = setInterval(announceHost, 5000);
    hostHeartbeatTimer.unref?.();
  }

  function dispose() {
    disposed = true;
    try { watcher?.close?.(); } catch {}
    watcher = null;
    clearInterval(pollTimer);
    pollTimer = null;
    clearInterval(hostHeartbeatTimer);
    hostHeartbeatTimer = null;
    destroyWindow();
  }

  return {
    start,
    sync,
    dispose,
    ensureWindow,
    destroyWindow,
    isEnabledByConfig,
    getWindow: () => petWin,
    computeWindowDims,
    clampToDisplays,
  };
}

module.exports = {
  createDesktopPetManager,
  computeWindowDims,
  clampToDisplays,
  defaultDesktopPosition,
  getVirtualDisplayBounds,
};
