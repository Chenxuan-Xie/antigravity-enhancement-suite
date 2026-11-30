param([switch]$Disable, [switch]$Elevated)
$ErrorActionPreference = 'Stop'
$vbsPath = Join-Path $PSScriptRoot 'start-auto-heal.vbs'
$regPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$name = 'AntigravityClaudeSkinAutoHeal'
$taskName = 'Antigravity Claude Skin Guardian'

function Test-IsAdmin {
    try { return ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) } catch { return $false }
}

# Task Scheduler denies task changes to a UAC-filtered administrator token on
# some systems (0x80070005). Retry the same request elevated through UAC.
function Invoke-ElevatedSelf {
    $argList = @('-NoProfile','-ExecutionPolicy','Bypass','-File','"' + $PSCommandPath + '"')
    if ($Disable) { $argList += '-Disable' }
    $argList += '-Elevated'
    $exe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    try {
        $process = Start-Process -FilePath $exe -Verb RunAs -ArgumentList $argList -Wait -PassThru
        return $process.ExitCode
    } catch {
        Write-Error '需要管理员授权才能更新自愈计划任务；取消后未做任何更改。 / Administrator approval is required to update the recovery task.'
        return 1
    }
}

function Stop-GuardianProcesses {
    $guardianScript = Join-Path $PSScriptRoot 'auto-heal-daemon.js'
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($guardianScript) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

if ($Disable) {
    try {
        if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
            Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
            Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
        }
        if (Get-ItemProperty -Path $regPath -Name $name -ErrorAction SilentlyContinue) { Remove-ItemProperty -Path $regPath -Name $name }
        Stop-GuardianProcesses
        exit 0
    } catch {
        if (-not $Elevated -and -not (Test-IsAdmin)) { exit (Invoke-ElevatedSelf) }
        throw
    }
}

$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
$needsRegistration = -not $existing
if ($existing) {
    $existingAction = $existing.Actions | Select-Object -First 1
    if (-not ($existingAction.Arguments -and $existingAction.Arguments.Contains($vbsPath))) { $needsRegistration = $true }
}
if ($needsRegistration) {
    try {
        $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\wscript.exe" -Argument "//B //Nologo `"$vbsPath`""
        $triggers = @(
            (New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)),
            (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1))
        )
        $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
        $principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
        Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Force | Out-Null
    } catch {
        if (-not $Elevated -and -not (Test-IsAdmin)) {
            $code = Invoke-ElevatedSelf
            if ($code -eq 0) { Get-ScheduledTask -TaskName $taskName | Select-Object TaskName,State }
            exit $code
        }
        throw
    }
}
Set-ItemProperty -Path $regPath -Name $name -Value "wscript.exe //B //Nologo `"$vbsPath`""
Start-ScheduledTask -TaskName $taskName
Get-ScheduledTask -TaskName $taskName | Select-Object TaskName,State