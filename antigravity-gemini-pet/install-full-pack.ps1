<#
.SYNOPSIS
  一键安装 Antigravity Gemini 娘桌宠 v4.0 全量 106 款原生 720p 24fps 透明动画扩展包。
  One-click installer for the Gemini-chan Desktop Pet v4.0 Full 106-Action HD Pack (720p 24fps VP9-Alpha).

.EXAMPLE
  # 方式 1：从 GitHub Release 在线一键安装（推荐）
  irm https://raw.githubusercontent.com/Chenxuan-Xie/antigravity-enhancement-suite/main/antigravity-gemini-pet/install-full-pack.ps1 | iex

.EXAMPLE
  # 方式 2：离线安装已手动下载的 gemini-pet-v4-106-hd-pack.zip
  powershell -ExecutionPolicy Bypass -File .\antigravity-gemini-pet\install-full-pack.ps1 -ZipPath "D:\Downloads\gemini-pet-v4-106-hd-pack.zip"
#>
param(
    [string]$RuntimeDir = '',
    [string]$ZipPath = '',
    [string]$ReleaseTag = 'pet-pack-v4.0',
    [string]$Url = ''
)

$ErrorActionPreference = 'Stop'

# Windows PowerShell 5.1 默认未启用 TLS 1.2，强制开启以兼容 GitHub HTTPS
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {}

Add-Type -AssemblyName System.IO.Compression.FileSystem

function Resolve-TargetRuntimeDir([string]$Explicit) {
    if ($Explicit -and (Test-Path -LiteralPath $Explicit)) {
        return (Resolve-Path -LiteralPath $Explicit).Path
    }
    if ($env:AGY_SUITE_RUNTIME_DIR -and (Test-Path -LiteralPath $env:AGY_SUITE_RUNTIME_DIR)) {
        return (Resolve-Path -LiteralPath $env:AGY_SUITE_RUNTIME_DIR).Path
    }
    $candidates = @(
        (Join-Path $HOME '.gemini\antigravity-suite'),
        (Join-Path $env:USERPROFILE '.gemini\antigravity-suite')
    )
    if ($PSScriptRoot) {
        $repoParent = Split-Path -Parent $PSScriptRoot
        if (Test-Path -LiteralPath (Join-Path $repoParent 'antigravity-gemini-pet\assets')) {
            $candidates += $repoParent
        }
    }
    foreach ($dir in ($candidates | Select-Object -Unique)) {
        if ($dir -and (Test-Path -LiteralPath (Join-Path $dir 'antigravity-gemini-pet'))) {
            return (Resolve-Path -LiteralPath $dir).Path
        }
    }
    $defaultDir = Join-Path $HOME '.gemini\antigravity-suite'
    if (Test-Path -LiteralPath $defaultDir) {
        return (Resolve-Path -LiteralPath $defaultDir).Path
    }
    throw "未找到已安装的 Antigravity Enhancement Suite 运行目录，请先运行主安装器，或通过 -RuntimeDir 指定目录。"
}

$targetRoot = Resolve-TargetRuntimeDir $RuntimeDir
$assetsRoot = Join-Path $targetRoot 'antigravity-gemini-pet\assets'
$webmDir    = Join-Path $assetsRoot 'webm'
$spritesDir = Join-Path $assetsRoot 'sprites'

New-Item -ItemType Directory -Path $webmDir -Force | Out-Null
New-Item -ItemType Directory -Path $spritesDir -Force | Out-Null

$tempZip = ''
try {
    if ($ZipPath) {
        if (-not (Test-Path -LiteralPath $ZipPath)) {
            throw "找不到本地压缩包：$ZipPath"
        }
        $archivePath = (Resolve-Path -LiteralPath $ZipPath).Path
        Write-Host "[1/3] 使用本地全量动画包：$archivePath" -ForegroundColor Cyan
    } else {
        $downloadUrl = if ($Url) {
            $Url
        } else {
            "https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/releases/download/$ReleaseTag/gemini-pet-v4-106-hd-pack.zip"
        }
        $tempZip = Join-Path ([IO.Path]::GetTempPath()) ("gemini-pet-v4-106-hd-pack-" + [Guid]::NewGuid().ToString('N').Substring(0, 8) + ".zip")
        Write-Host "[1/3] 正在下载 Gemini 娘 v4.0 全量 106 动作高清包 (~356 MB)..." -ForegroundColor Cyan
        Write-Host "      来源：$downloadUrl" -ForegroundColor DarkGray
        try {
            Invoke-WebRequest -Uri $downloadUrl -OutFile $tempZip -UseBasicParsing
        } catch {
            Write-Host ""
            Write-Host "下载失败：$($_.Exception.Message)" -ForegroundColor Red
            Write-Host "提示：若网络受限，可先在浏览器手动从 GitHub Releases 下载 gemini-pet-v4-106-hd-pack.zip，" -ForegroundColor Yellow
            Write-Host "      再执行：powershell -ExecutionPolicy Bypass -File .\antigravity-gemini-pet\install-full-pack.ps1 -ZipPath <压缩包路径>" -ForegroundColor Yellow
            throw
        }
        $archivePath = $tempZip
    }

    Write-Host "[2/3] 正在安全校验并解压至：$assetsRoot" -ForegroundColor Cyan
    $extractedWebm = 0
    $extractedSprite = 0
    $zip = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
    try {
        foreach ($entry in $zip.Entries) {
            $norm = ($entry.FullName -replace '\\', '/').TrimStart('/')
            if (-not $norm -or $norm.EndsWith('/')) { continue }

            # 严格白名单：仅允许 webm/<id>.webm 与 sprites/idle.png，彻底阻断路径穿越
            if ($norm -match '^(?:assets/)?webm/([a-z0-9_]{1,40}\.webm)$') {
                $dest = Join-Path $webmDir $Matches[1]
                [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true)
                $extractedWebm++
            } elseif ($norm -match '^(?:assets/)?sprites/(idle\.png)$') {
                $dest = Join-Path $spritesDir $Matches[1]
                [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true)
                $extractedSprite++
            }
        }
    } finally {
        $zip.Dispose()
    }

    $totalWebm = (Get-ChildItem -LiteralPath $webmDir -Filter '*.webm' -File).Count
    Write-Host "[3/3] 安装完成！本次解压 $extractedWebm 个 720p 透明动画（含 $extractedSprite 张首帧海报），当前运行目录共 $totalWebm / 106 个动画。" -ForegroundColor Green

    # 若本机套件服务正在运行，静默触发一次清单核验
    try {
        $resp = Invoke-RestMethod -Uri 'http://127.0.0.1:19823/api/suite/pet-assets' -Method Get -TimeoutSec 3
        $liveCount = @($resp.assets.webm.PSObject.Properties).Count
        Write-Host "      已实时验证本机接口：Antigravity 桌宠已识别 $liveCount 个 24fps 透明动画（45 秒内自动热生效，或在桌宠右键菜单点击「重新扫描素材」立即刷新）！" -ForegroundColor Green
    } catch {
        Write-Host "      启动或重启 Antigravity 后，全量 $totalWebm 个动作将自动纳入菜单与默认全量随机播放池。" -ForegroundColor Cyan
    }
} finally {
    if ($tempZip -and (Test-Path -LiteralPath $tempZip)) {
        Remove-Item -LiteralPath $tempZip -Force -ErrorAction SilentlyContinue
    }
}
