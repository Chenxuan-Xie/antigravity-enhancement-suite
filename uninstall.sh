#!/usr/bin/env bash
# Antigravity Enhancement Suite — macOS 一键无损卸载脚本（兼容 Bash 3.2+）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUNTIME_DIR="${AGY_SUITE_RUNTIME_DIR:-$HOME/.gemini/antigravity-suite}"

while [ $# -gt 0 ]; do
  case "$1" in
    --runtime)
      RUNTIME_DIR="${2:-}"; shift 2 ;;
    --runtime=*)
      RUNTIME_DIR="${1#*=}"; shift ;;
    -h|--help)
      echo "用法: ./uninstall.sh [--runtime <dir>]"
      exit 0 ;;
    *)
      echo "未知参数: $1" >&2
      exit 1 ;;
  esac
done

NODE_BIN="${AGY_NODE_BIN:-}"
if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  for cand in "$(command -v node 2>/dev/null || true)" /opt/homebrew/bin/node /usr/local/bin/node /opt/local/bin/node "$HOME/.nvm/current/bin/node"; do
    if [ -n "$cand" ] && [ -x "$cand" ]; then
      NODE_BIN="$cand"
      break
    fi
  done
fi

if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  echo "❌ 未找到 Node.js，无法执行卸载脚本。" >&2
  exit 1
fi

INSTALL_CJS="$RUNTIME_DIR/suite/install.cjs"
if [ ! -f "$INSTALL_CJS" ]; then
  INSTALL_CJS="$SCRIPT_DIR/suite/install.cjs"
fi

"$NODE_BIN" "$INSTALL_CJS" --runtime "$RUNTIME_DIR" --uninstall true
echo "✅ macOS 卸载完成（官方 Antigravity.app 未曾被修改；个人账号、模型配置与用量记录已保留在 ${RUNTIME_DIR}）。"
