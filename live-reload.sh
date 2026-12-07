#!/usr/bin/env bash
# Antigravity Enhancement Suite — macOS 免重启热重载脚本（重建主题/汉化并经本地 CDP 注入）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUNTIME_DIR="${AGY_SUITE_RUNTIME_DIR:-$SCRIPT_DIR}"
if [ ! -f "$RUNTIME_DIR/suite/settings.cjs" ] && [ -f "$HOME/.gemini/antigravity-suite/suite/settings.cjs" ]; then
  RUNTIME_DIR="$HOME/.gemini/antigravity-suite"
fi

NODE_BIN="${AGY_NODE_BIN:-}"
if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  for cand in "$(command -v node 2>/dev/null || true)" /opt/homebrew/bin/node /usr/local/bin/node; do
    if [ -n "$cand" ] && [ -x "$cand" ]; then NODE_BIN="$cand"; break; fi
  done
fi

if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  echo "❌ 未找到 Node.js 22+。" >&2
  exit 1
fi

TOOLS_DIR="$RUNTIME_DIR/antigravity-claude-skin/tools"
SETTINGS_FILE="$RUNTIME_DIR/data/suite-settings.json"

echo "[1/3] 重建主题样式..."
AGY_SUITE_SETTINGS_FILE="$SETTINGS_FILE" "$NODE_BIN" "$TOOLS_DIR/build-theme.js"

echo "[2/3] 重建渲染层合包..."
MODULES_ARG="$("$NODE_BIN" -e "const fs=require('fs'); try{const s=JSON.parse(fs.readFileSync(process.argv[1],'utf8')); console.log(Array.isArray(s.installedModules)&&s.installedModules.length?s.installedModules.join(','):'');}catch{}" "$SETTINGS_FILE")"
if [ -n "$MODULES_ARG" ]; then
  AGY_SUITE_SETTINGS_FILE="$SETTINGS_FILE" "$NODE_BIN" "$TOOLS_DIR/build-i18n.js" --modules "$MODULES_ARG"
else
  AGY_SUITE_SETTINGS_FILE="$SETTINGS_FILE" "$NODE_BIN" "$TOOLS_DIR/build-i18n.js"
fi

echo "[3/3] 确认后台服务并热注入当前 Antigravity 窗口..."
"$NODE_BIN" -e "
  const gr = require(process.argv[1]);
  const core = require(process.argv[2]);
  (async () => {
    await gr.ensureSwitcherDaemon();
    const res = await core.injectLiveViaCdp();
    console.log('✅ 热重载成功：', JSON.stringify(res));
  })().catch(err => {
    console.error('❌ 热重载失败：' + err.message);
    console.error('   提示：请先退出 Antigravity，再通过 ~/Applications/Antigravity Enhanced.app 启动。');
    process.exit(1);
  });
" "$TOOLS_DIR/guardian-runtime.cjs" "$TOOLS_DIR/install-core.js"
