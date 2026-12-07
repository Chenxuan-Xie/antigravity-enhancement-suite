#!/usr/bin/env bash
# 一键安装 Gemini 娘桌宠 v4.0 全量 106 款原生 720p 24fps VP9-Alpha 透明动画扩展包（~356 MB）
# 同时兼容完整增强套件 (~/.gemini/antigravity-suite) 与独立桌宠仓库 (~/.gemini/antigravity-gemini-pet)。
#
# 用法 / Usage:
#   curl -fsSL https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/antigravity-gemini-pet/install-full-pack.sh | bash
#   bash ./antigravity-gemini-pet/install-full-pack.sh --zip ~/Downloads/gemini-pet-v4-106-hd-pack.zip
set -euo pipefail

RUNTIME_DIR=""
ZIP_PATH=""
RELEASE_TAG="pet-pack-v4.0"
DOWNLOAD_URL=""

while [ $# -gt 0 ]; do
  case "$1" in
    --runtime) RUNTIME_DIR="${2:-}"; shift 2 ;;
    --runtime=*) RUNTIME_DIR="${1#*=}"; shift ;;
    --zip) ZIP_PATH="${2:-}"; shift 2 ;;
    --zip=*) ZIP_PATH="${1#*=}"; shift ;;
    --tag) RELEASE_TAG="${2:-}"; shift 2 ;;
    --tag=*) RELEASE_TAG="${1#*=}"; shift ;;
    --url) DOWNLOAD_URL="${2:-}"; shift 2 ;;
    --url=*) DOWNLOAD_URL="${1#*=}"; shift ;;
    -h|--help)
      echo "用法: $0 [--runtime <dir>] [--zip <local.zip>] [--tag <release-tag>] [--url <zip-url>]"
      exit 0 ;;
    *)
      echo "未知参数: $1" >&2; exit 1 ;;
  esac
done

if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
else
  SCRIPT_DIR="$(pwd)"
fi

resolve_assets_root() {
  if [ -n "$RUNTIME_DIR" ]; then
    if [ ! -d "$RUNTIME_DIR" ]; then
      echo "❌ 指定的目录不存在：$RUNTIME_DIR" >&2; exit 1
    fi
    if [ -d "$RUNTIME_DIR/antigravity-gemini-pet" ]; then
      printf '%s/antigravity-gemini-pet/assets\n' "$RUNTIME_DIR"; return
    fi
    if [ "$(basename "$RUNTIME_DIR")" = "assets" ]; then
      printf '%s\n' "$RUNTIME_DIR"; return
    fi
    printf '%s/assets\n' "$RUNTIME_DIR"; return
  fi

  if [ -n "${AGY_SUITE_RUNTIME_DIR:-}" ] && [ -d "$AGY_SUITE_RUNTIME_DIR/antigravity-gemini-pet" ]; then
    printf '%s/antigravity-gemini-pet/assets\n' "$AGY_SUITE_RUNTIME_DIR"; return
  fi
  if [ -n "${AGY_PET_RUNTIME_DIR:-}" ] && [ -d "$AGY_PET_RUNTIME_DIR" ]; then
    printf '%s/assets\n' "$AGY_PET_RUNTIME_DIR"; return
  fi
  if [ -d "$HOME/.gemini/antigravity-suite/antigravity-gemini-pet" ]; then
    printf '%s/.gemini/antigravity-suite/antigravity-gemini-pet/assets\n' "$HOME"; return
  fi
  if [ -d "$HOME/.gemini/antigravity-gemini-pet/core" ]; then
    printf '%s/.gemini/antigravity-gemini-pet/assets\n' "$HOME"; return
  fi
  if [ -f "$SCRIPT_DIR/core/pet-widget.js" ]; then
    printf '%s/assets\n' "$SCRIPT_DIR"; return
  fi
  echo "❌ 未找到已安装的 Antigravity Enhancement Suite 或 Gemini 娘桌宠目录，请先运行 ./install.sh 或使用 --runtime 指定。" >&2
  exit 1
}

ASSETS_ROOT="$(resolve_assets_root)"
WEBM_DIR="$ASSETS_ROOT/webm"
SPRITES_DIR="$ASSETS_ROOT/sprites"
mkdir -p "$WEBM_DIR" "$SPRITES_DIR"

TEMP_ZIP=""
cleanup() {
  if [ -n "$TEMP_ZIP" ] && [ -f "$TEMP_ZIP" ]; then
    rm -f "$TEMP_ZIP" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if [ -n "$ZIP_PATH" ]; then
  if [ ! -f "$ZIP_PATH" ]; then
    echo "❌ 找不到本地压缩包：$ZIP_PATH" >&2; exit 1
  fi
  ARCHIVE_PATH="$ZIP_PATH"
  echo "[1/3] 使用本地全量动画包：$ARCHIVE_PATH"
else
  if [ -z "$DOWNLOAD_URL" ]; then
    DOWNLOAD_URL="https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/releases/download/${RELEASE_TAG}/gemini-pet-v4-106-hd-pack.zip"
  fi
  TEMP_ZIP="$(mktemp "${TMPDIR:-/tmp}/gemini-pet-v4-106-hd-pack.XXXXXX")"
  echo "[1/3] 正在下载 Gemini 娘 v4.0 全量 106 动作高清包 (~356 MB)..."
  echo "      来源：$DOWNLOAD_URL"
  if ! curl -fL --progress-bar --retry 2 --connect-timeout 15 -o "$TEMP_ZIP" "$DOWNLOAD_URL"; then
    echo "" >&2
    echo "❌ 下载失败！若网络受限，可先在浏览器手动下载 gemini-pet-v4-106-hd-pack.zip，" >&2
    echo "   再执行：bash ./antigravity-gemini-pet/install-full-pack.sh --zip <压缩包路径>" >&2
    exit 1
  fi
  ARCHIVE_PATH="$TEMP_ZIP"
fi

echo "[2/3] 正在安全校验并解压至：$ASSETS_ROOT"
# 严格白名单提取：仅允许 webm/<id>.webm 与 sprites/idle.png，彻底阻断 Zip-Slip 路径穿越
if command -v python3 >/dev/null 2>&1; then
  COUNTS="$(python3 - "$ARCHIVE_PATH" "$WEBM_DIR" "$SPRITES_DIR" <<'PYEOF'
import os, re, shutil, sys, zipfile

archive_path, webm_dir, sprites_dir = sys.argv[1], sys.argv[2], sys.argv[3]
webm_re = re.compile(r'^(?:assets/)?webm/([a-z0-9_]{1,40}\.webm)$')
sprite_re = re.compile(r'^(?:assets/)?sprites/(idle\.png)$')

extracted_webm = 0
extracted_sprite = 0
with zipfile.ZipFile(archive_path, 'r') as zf:
    for info in zf.infolist():
        if info.is_dir():
            continue
        norm = info.filename.replace('\\', '/').lstrip('/')
        if '..' in norm.split('/'):
            continue
        m_w = webm_re.match(norm)
        m_s = sprite_re.match(norm)
        if m_w:
            dest = os.path.join(webm_dir, m_w.group(1))
            with zf.open(info, 'r') as src, open(dest, 'wb') as dst:
                shutil.copyfileobj(src, dst)
            extracted_webm += 1
        elif m_s:
            dest = os.path.join(sprites_dir, m_s.group(1))
            with zf.open(info, 'r') as src, open(dest, 'wb') as dst:
                shutil.copyfileobj(src, dst)
            extracted_sprite += 1

print(f"{extracted_webm} {extracted_sprite}")
PYEOF
)"
  EXTRACTED_WEBM="$(printf '%s' "$COUNTS" | awk '{print $1}')"
  EXTRACTED_SPRITE="$(printf '%s' "$COUNTS" | awk '{print $2}')"
elif command -v unzip >/dev/null 2>&1; then
  EXTRACTED_WEBM=0
  EXTRACTED_SPRITE=0
  while IFS= read -r entry; do
    norm="$(printf '%s' "$entry" | tr '\\' '/' | sed 's|^/*||')"
    case "$norm" in
      *..*) continue ;;
    esac
    if printf '%s' "$norm" | grep -Eq '^(assets/)?webm/[a-z0-9_]{1,40}\.webm$'; then
      base="$(basename "$norm")"
      unzip -p "$ARCHIVE_PATH" "$entry" > "$WEBM_DIR/$base"
      EXTRACTED_WEBM=$((EXTRACTED_WEBM + 1))
    elif printf '%s' "$norm" | grep -Eq '^(assets/)?sprites/idle\.png$'; then
      unzip -p "$ARCHIVE_PATH" "$entry" > "$SPRITES_DIR/idle.png"
      EXTRACTED_SPRITE=$((EXTRACTED_SPRITE + 1))
    fi
  done < <(unzip -Z1 "$ARCHIVE_PATH")
else
  echo "❌ 未找到 python3 或 unzip，无法解压动画包。" >&2
  exit 1
fi

TOTAL_WEBM="$(find "$WEBM_DIR" -maxdepth 1 -type f -name '*.webm' | wc -l | tr -d '[:space:]')"
echo "[3/3] 安装完成！本次解压 ${EXTRACTED_WEBM} 个 720p 透明动画（含 ${EXTRACTED_SPRITE} 张首帧海报），当前共 ${TOTAL_WEBM} / 106 个动画。"

# 若本机套件服务正在运行，静默触发一次清单核验
if curl -fsS --max-time 2 http://127.0.0.1:19823/api/suite/pet-assets >/dev/null 2>&1; then
  echo "      ✓ 已检测到本机桌宠接口 (:19823) 在线：45 秒内自动热生效，或在桌宠右键菜单点击「重新扫描素材」立即刷新！"
elif curl -fsS --max-time 2 http://127.0.0.1:19829/api/suite/pet-assets >/dev/null 2>&1; then
  echo "      ✓ 已检测到本机独立桌宠接口 (:19829) 在线：45 秒内自动热生效，或在桌宠右键菜单点击「重新扫描素材」立即刷新！"
else
  echo "      启动或重启 Antigravity Enhanced.app 后，全量 ${TOTAL_WEBM} 个动作将自动纳入菜单与随机播放池。"
fi
