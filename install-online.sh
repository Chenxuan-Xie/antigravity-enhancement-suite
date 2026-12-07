#!/usr/bin/env bash
# Antigravity Enhancement Suite — macOS 在线一行安装脚本（兼容 Bash 3.2+）
# 用法 / Usage:
#   curl -fsSL https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.sh | bash
#   curl -fsSL https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/install-online.sh | bash -s -- --preset minimal --no-ui
set -euo pipefail

REPO_URL="${AGY_SUITE_ZIP_URL:-https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/archive/refs/heads/main.zip}"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/antigravity-suite-download.XXXXXX")"

cleanup() {
  rm -rf "$TMP_DIR" >/dev/null 2>&1 || true
}
trap cleanup EXIT

ARCHIVE="$TMP_DIR/suite.zip"
echo "正在下载 Antigravity Enhancement Suite（macOS 版）..."
echo "来源：$REPO_URL"
curl -fsSL --retry 2 --connect-timeout 15 -o "$ARCHIVE" "$REPO_URL"

echo "正在解压安装包..."
if command -v ditto >/dev/null 2>&1; then
  # macOS 原生 ditto 完整保留 UTF-8 中文文件名（避免旧版 unzip 乱码）
  ditto -x -k "$ARCHIVE" "$TMP_DIR"
elif command -v unzip >/dev/null 2>&1; then
  unzip -q -o "$ARCHIVE" -d "$TMP_DIR"
else
  echo "❌ 未找到 ditto 或 unzip，无法解压安装包。" >&2
  exit 1
fi

SRC_DIR="$TMP_DIR/antigravity-enhancement-suite-main"
if [ ! -f "$SRC_DIR/install.sh" ]; then
  SRC_DIR="$(find "$TMP_DIR" -maxdepth 2 -name 'install.sh' -exec dirname {} \; | head -n 1)"
fi
if [ -z "$SRC_DIR" ] || [ ! -f "$SRC_DIR/install.sh" ]; then
  echo "❌ 解压后的安装包中未找到 install.sh。" >&2
  exit 1
fi

chmod +x "$SRC_DIR/install.sh"
bash "$SRC_DIR/install.sh" "$@"
