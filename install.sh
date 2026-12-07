#!/usr/bin/env bash
# Antigravity Enhancement Suite — macOS 一键模块化安装脚本（兼容 Bash 3.2+）
# 严格零改写官方 Antigravity.app 代码签名与 app.asar，通过独立用户态启动器加载。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

PRESET=""
MODULES=""
APP_DIR=""
RUNTIME_DIR="${AGY_SUITE_RUNTIME_DIR:-$HOME/.gemini/antigravity-suite}"
CONFIG_DIR="$HOME/.gemini/config"
ENABLE_GUARDIAN=""
NO_UI="0"
WITH_FULL_PET_PACK="0"
TEST_MODE="0"

usage() {
  cat <<'EOF'
用法 / Usage:
  ./install.sh [选项]

选项 / Options:
  --preset <minimal|recommended|full>  按预设安装（minimal=3项 / recommended=17项 / full=18项）
  --modules <id1,id2,...>              自定义逗号分隔模块列表（自动补全依赖）
  --app <path>                         指定 Antigravity.app 路径（默认自动探测 /Applications/Antigravity.app）
  --runtime <dir>                      指定独立运行目录（默认 ~/.gemini/antigravity-suite）
  --config <dir>                       指定插件配置目录（默认 ~/.gemini/config）
  --enable-guardian                    启用可选 macOS LaunchAgent 自愈守护（默认关闭）
  --with-full-pet-pack                 同时下载 Gemini 娘全量 106 款 720p 透明动画包 (~356 MB)
  --no-ui                              跳过交互菜单直接安装（未指定预设时默认 recommended）
  -h, --help                           显示本帮助
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --preset)
      PRESET="${2:-}"; shift 2 ;;
    --preset=*)
      PRESET="${1#*=}"; shift ;;
    --modules)
      MODULES="${2:-}"; shift 2 ;;
    --modules=*)
      MODULES="${1#*=}"; shift ;;
    --app)
      APP_DIR="${2:-}"; shift 2 ;;
    --app=*)
      APP_DIR="${1#*=}"; shift ;;
    --runtime)
      RUNTIME_DIR="${2:-}"; shift 2 ;;
    --runtime=*)
      RUNTIME_DIR="${1#*=}"; shift ;;
    --config)
      CONFIG_DIR="${2:-}"; shift 2 ;;
    --config=*)
      CONFIG_DIR="${1#*=}"; shift ;;
    --enable-guardian)
      ENABLE_GUARDIAN="true"; shift ;;
    --disable-guardian)
      ENABLE_GUARDIAN="false"; shift ;;
    --with-full-pet-pack)
      WITH_FULL_PET_PACK="1"; shift ;;
    --no-ui)
      NO_UI="1"; shift ;;
    --test)
      TEST_MODE="1"; shift ;;
    -h|--help)
      usage; exit 0 ;;
    *)
      echo "未知参数: $1" >&2
      usage >&2
      exit 1 ;;
  esac
done

echo ""
echo "================================================================"
echo "  Antigravity 2.0 增强套件 · macOS 模块化安装器 (零改写 .app)"
echo "================================================================"
echo ""

# 1. 查找 Node.js 22+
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
  echo "❌ 未检测到 Node.js！本套件需要 Node.js 22+（零第三方 npm 依赖）。" >&2
  echo "   请先通过 Homebrew 安装：brew install node@22" >&2
  echo "   或前往官方下载安装包：https://nodejs.org/" >&2
  exit 1
fi

NODE_VER="$("$NODE_BIN" -v | tr -d '[:space:]')"
NODE_MAJOR="$(printf '%s' "$NODE_VER" | sed -E 's/^v([0-9]+).*/\1/')"
if [ -z "$NODE_MAJOR" ] || [ "$NODE_MAJOR" -lt 22 ]; then
  echo "❌ 当前 Node.js 版本为 ${NODE_VER}，需要 Node.js 22 或更高版本（内置 WebSocket 与 node:sqlite）。" >&2
  echo "   可通过 Homebrew 升级：brew install node@22 && brew link --overwrite node@22" >&2
  exit 1
fi
echo "✓ 检测到 Node.js $NODE_VER ($NODE_BIN)"

# 2. 交互式终端菜单（仅在未传 --no-ui / --preset / --modules 且存在 TTY 时弹出）
if [ "$NO_UI" = "0" ] && [ -z "$PRESET" ] && [ -z "$MODULES" ]; then
  TTY_IN=""
  if [ -t 0 ]; then
    TTY_IN="/dev/stdin"
  elif [ -r /dev/tty ]; then
    TTY_IN="/dev/tty"
  fi
  if [ -n "$TTY_IN" ]; then
    echo ""
    echo "请选择安装预设（全部零改写官方 Antigravity.app，未选模块零捆绑）："
    echo "  1) recommended — 默认推荐（17 项：皮肤、汉化、Gemini 娘桌宠、多账号、API 中转、Token 统计与效率工具）"
    echo "  2) minimal     — 轻量精简（3 项：Claude 双色皮肤 + 中文汉化 + 命令面板）"
    echo "  3) full        — 极客全开（18 项：在推荐版基础上额外开启 LaunchAgent 自愈守护）"
    echo "  4) custom      — 自定义输入模块 ID（例如：skin,i18n,geminiPet）"
    echo ""
    printf "请输入序号 [1-4，默认 1]: "
    CHOICE=""
    read -r CHOICE < "$TTY_IN" || CHOICE="1"
    case "${CHOICE:-1}" in
      1) PRESET="recommended" ;;
      2) PRESET="minimal" ;;
      3) PRESET="full" ;;
      4)
        echo ""
        echo "可用模块 ID："
        "$NODE_BIN" -e "const m=require(process.argv[1]); console.log(m.MODULES.map(x=>'  - '+x.id+': '+x.nameZh).join('\n'));" "$SCRIPT_DIR/suite/modules.cjs"
        echo ""
        printf "请输入逗号分隔的模块 ID（例：skin,i18n,geminiPet）: "
        read -r MODULES < "$TTY_IN" || true
        if [ -z "$MODULES" ]; then
          echo "未输入模块，回退为 recommended 预设。"
          PRESET="recommended"
        fi
        ;;
      *)
        echo "无效选项，使用默认推荐预设 (recommended)。"
        PRESET="recommended"
        ;;
    esac
  else
    PRESET="recommended"
  fi
fi

# 3. 检查 Antigravity.app（提示清晰）
if [ -n "$APP_DIR" ] && [ ! -e "$APP_DIR" ]; then
  echo "❌ 指定的 Antigravity 路径不存在：$APP_DIR" >&2
  exit 1
fi

# 4. 组装参数调用核心安装器 suite/install.cjs
INSTALL_ARGS=("$SCRIPT_DIR/suite/install.cjs" "--runtime" "$RUNTIME_DIR" "--config" "$CONFIG_DIR")
if [ -n "$MODULES" ]; then
  INSTALL_ARGS+=("--modules" "$MODULES")
elif [ -n "$PRESET" ]; then
  INSTALL_ARGS+=("--preset" "$PRESET")
fi
if [ -n "$APP_DIR" ]; then
  INSTALL_ARGS+=("--app" "$APP_DIR")
fi
if [ -n "$ENABLE_GUARDIAN" ]; then
  INSTALL_ARGS+=("--guardian" "$ENABLE_GUARDIAN")
fi
if [ "$TEST_MODE" = "1" ]; then
  INSTALL_ARGS+=("--test" "true")
fi

echo ""
echo "[Install] 正在安装到独立目录：$RUNTIME_DIR"
"$NODE_BIN" "${INSTALL_ARGS[@]}"

# 5. 可选下载 Gemini 娘全量 106 动作高清包
if [ "$WITH_FULL_PET_PACK" = "1" ] && [ -f "$SCRIPT_DIR/antigravity-gemini-pet/install-full-pack.sh" ]; then
  echo ""
  bash "$SCRIPT_DIR/antigravity-gemini-pet/install-full-pack.sh" --runtime "$RUNTIME_DIR"
fi

LAUNCHER_APP="${AGY_MAC_LAUNCHER_APP:-$HOME/Applications/Antigravity Enhanced.app}"
echo ""
echo "================================================================"
echo "  ✅ macOS 安装完成！（官方 Antigravity.app 代码签名 100% 完好）"
echo "================================================================"
echo "  启动方式（任选其一，可拖到程序坞 Dock 常驻）："
echo "    • Spotlight / 访达打开：$LAUNCHER_APP"
echo "    • 双击脚本：$RUNTIME_DIR/launch-antigravity.command"
echo "    • 终端命令：open \"$LAUNCHER_APP\""
echo ""
echo "  常用快捷键（macOS 使用 Option 键）："
echo "    • Option+K 命令面板 · Option+T Token 统计 · Option+H 上下文健康"
echo "    • Option+F 历史检索 · Option+O 目录大纲 · Option+Z 专注模式"
echo ""
echo "  ⚠️  若官方 Antigravity 当前正在运行，请先完全退出 (Cmd+Q)，"
echo "     再通过 Antigravity Enhanced.app 启动即可生效。"
echo "  📦 解锁 Gemini 娘全部 106 款高清动画："
echo "     bash \"$RUNTIME_DIR/antigravity-gemini-pet/install-full-pack.sh\""
echo "  🧹 无损卸载："
echo "     bash \"$RUNTIME_DIR/uninstall.sh\""
echo ""
