param(
    [string]$DownloadDir = (Join-Path $env:TEMP 'antigravity-suite-download'),
    [string]$Preset = '',
    [string]$Modules = '',
    [string]$AntigravityDir = '',
    [string]$RuntimeDir = '',
    [string]$ConfigDir = '',
    [switch]$EnableGuardian,
    [switch]$NoUi
)
$ErrorActionPreference = 'Stop'
# Ensure Windows PowerShell 5.1 uses TLS 1.2 for GitHub HTTPS downloads.
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {}

if (Test-Path -LiteralPath $DownloadDir) {
    Remove-Item -LiteralPath $DownloadDir -Recurse -Force -ErrorAction SilentlyContinue
}
New-Item -ItemType Directory -Path $DownloadDir -Force | Out-Null
$zip = Join-Path $DownloadDir 'suite.zip'
Invoke-WebRequest 'https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/archive/refs/heads/main.zip' -OutFile $zip -UseBasicParsing
Expand-Archive -LiteralPath $zip -DestinationPath $DownloadDir -Force

$installer = Join-Path $DownloadDir 'antigravity-enhancement-suite-main\install-all.ps1'
$forward = @{}
if ($Preset) { $forward['Preset'] = $Preset }
if ($Modules) { $forward['Modules'] = $Modules }
if ($AntigravityDir) { $forward['AntigravityDir'] = $AntigravityDir }
if ($RuntimeDir) { $forward['RuntimeDir'] = $RuntimeDir }
if ($ConfigDir) { $forward['ConfigDir'] = $ConfigDir }
if ($EnableGuardian) { $forward['EnableGuardian'] = $true }
if ($NoUi) { $forward['NoUi'] = $true }
& $installer @forward
