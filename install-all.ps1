param(
    [string]$AntigravityDir = '',
    [string]$RuntimeDir = '',
    [string]$ConfigDir = '',
    [string]$Preset = '',
    [string]$Modules = '',
    [switch]$EnableGuardian,
    [switch]$NoUi
)
$ErrorActionPreference = 'Stop'
$nodeBin = (Get-Command node -ErrorAction Stop).Source
if (([version]((& $nodeBin --version).Trim().TrimStart('v'))).Major -lt 22) {
    throw 'Please install Node.js 22 or later / 请先安装 Node.js 22 或更高版本: https://nodejs.org/'
}

$presetMinimal = @('skin', 'i18n', 'commandPalette')
$presetRecommended = @(
    'skin', 'i18n', 'geminiPet',
    'accounts', 'api',
    'outline', 'prompts', 'pinboard', 'secretShield', 'sidePreview',
    'tokenSpeed', 'tokenStats', 'historySearch', 'contextHealth',
    'notifier', 'networkDoctor', 'commandPalette'
)
$presetFull = @($presetRecommended + @('guardian'))
$usedUi = $false

if (-not $Modules -and -not $Preset -and -not $NoUi) {
    $usedUi = $true
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    [System.Windows.Forms.Application]::EnableVisualStyles()

    $form = New-Object System.Windows.Forms.Form
    $form.Text = 'Antigravity 增强套件 · 按需模块化安装向导'
    $form.ClientSize = New-Object System.Drawing.Size(650, 640)
    $form.StartPosition = 'CenterScreen'
    $form.FormBorderStyle = 'FixedDialog'
    $form.MaximizeBox = $false
    $form.BackColor = [System.Drawing.Color]::FromArgb(250, 249, 245)
    $form.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9)

    $headerTitle = New-Object System.Windows.Forms.Label
    $headerTitle.Text = '零捆绑按需安装 · 自由勾选你需要的功能模块'
    $headerTitle.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 11, [System.Drawing.FontStyle]::Bold)
    $headerTitle.ForeColor = [System.Drawing.Color]::FromArgb(20, 20, 19)
    $headerTitle.Location = New-Object System.Drawing.Point(18, 12)
    $headerTitle.Size = New-Object System.Drawing.Size(610, 24)
    $form.Controls.Add($headerTitle)

    $presetHint = New-Object System.Windows.Forms.Label
    $presetHint.Text = '一键预设方案（选中后仍可在下方逐项增减）：'
    $presetHint.ForeColor = [System.Drawing.Color]::FromArgb(102, 100, 94)
    $presetHint.Location = New-Object System.Drawing.Point(18, 40)
    $presetHint.Size = New-Object System.Drawing.Size(340, 20)
    $form.Controls.Add($presetHint)

    $countLabel = New-Object System.Windows.Forms.Label
    $countLabel.Text = ''
    $countLabel.TextAlign = 'MiddleRight'
    $countLabel.ForeColor = [System.Drawing.Color]::FromArgb(180, 90, 56)
    $countLabel.Location = New-Object System.Drawing.Point(400, 40)
    $countLabel.Size = New-Object System.Drawing.Size(230, 20)
    $form.Controls.Add($countLabel)

    $btnMinimal = New-Object System.Windows.Forms.Button
    $btnMinimal.Text = '轻量精简（皮肤+汉化+命令面板）'
    $btnMinimal.Location = New-Object System.Drawing.Point(18, 64)
    $btnMinimal.Size = New-Object System.Drawing.Size(200, 32)
    $btnMinimal.BackColor = [System.Drawing.Color]::White
    $form.Controls.Add($btnMinimal)

    $btnRecommended = New-Object System.Windows.Forms.Button
    $btnRecommended.Text = '全能推荐（默认 · 17 项安全组件）'
    $btnRecommended.Location = New-Object System.Drawing.Point(226, 64)
    $btnRecommended.Size = New-Object System.Drawing.Size(214, 32)
    $btnRecommended.BackColor = [System.Drawing.Color]::FromArgb(255, 242, 236)
    $form.Controls.Add($btnRecommended)

    $btnFull = New-Object System.Windows.Forms.Button
    $btnFull.Text = '极客全开（含更新自愈守护）'
    $btnFull.Location = New-Object System.Drawing.Point(448, 64)
    $btnFull.Size = New-Object System.Drawing.Size(184, 32)
    $btnFull.BackColor = [System.Drawing.Color]::White
    $form.Controls.Add($btnFull)

    $scrollPanel = New-Object System.Windows.Forms.Panel
    $scrollPanel.Location = New-Object System.Drawing.Point(18, 106)
    $scrollPanel.Size = New-Object System.Drawing.Size(614, 466)
    $scrollPanel.AutoScroll = $true
    $scrollPanel.BorderStyle = 'FixedSingle'
    $scrollPanel.BackColor = [System.Drawing.Color]::White
    $form.Controls.Add($scrollPanel)

    $groups = @(
        @{
            Title = '一、外观与陪伴'
            Items = @(
                @{ Key = 'skin'; Label = 'Claude 书卷双色皮肤（暖白/暖炭黑/离线衬线与三档阅读宽度）'; Default = $true }
                @{ Key = 'i18n'; Label = '简体中文全量汉化引擎（主界面/设置/插件市场/原生菜单）'; Default = $true }
                @{ Key = 'geminiPet'; Label = 'Q 版 Gemini 娘桌面宠物（输入框右上方伴侣/状态联动/节日装扮）'; Default = $true }
            )
        },
        @{
            Title = '二、账号与模型'
            Items = @(
                @{ Key = 'accounts'; Label = 'Google 多账号无缝热切与额度监控（仅选此项才安装账号插件）'; Default = $true }
                @{ Key = 'api'; Label = '第三方 API 中转模型切换与测速赛马（仅选此项才安装中转插件）'; Default = $true }
                @{ Key = 'reverseProxy'; Label = '本地 API 反代网关 127.0.0.1:19824（默认关闭 · 高风险慎选）'; Default = $false; Risk = '风险提示：反代存在触发 Google 条款导致封号/功能受限的风险；默认不勾选，勾选将自动联动启用多账号模块。' }
            )
        },
        @{
            Title = '三、效率与诊断'
            Items = @(
                @{ Key = 'outline'; Label = '对话目录、收藏星标、代码演进 Diff 与书卷导出 (Alt+O)'; Default = $true }
                @{ Key = 'prompts'; Label = '参数化提示词库与未发草稿时光机 (Alt+P)'; Default = $true }
                @{ Key = 'pinboard'; Label = '跨会话上下文暂存匣 (Alt+B)'; Default = $true }
                @{ Key = 'secretShield'; Label = '发送前 API Key / 私钥防泄露拦截护盾'; Default = $true }
                @{ Key = 'sidePreview'; Label = '侧边栏万能文件增强预览 (PDF/Word/Excel/PPT/ZIP/SQLite)'; Default = $true }
                @{ Key = 'tokenSpeed'; Label = '实时输出速度监测胶囊 (tok/s · 剥离工具等待)'; Default = $true }
                @{ Key = 'tokenStats'; Label = '总体 Token 与用量统计中心 (Alt+T · 趋势图/模型排行/CSV)'; Default = $true }
                @{ Key = 'historySearch'; Label = '全局历史全文检索与 Brain 空间安全清理 (Alt+F · 移入回收站)'; Default = $true }
                @{ Key = 'contextHealth'; Label = '上下文健康与 KV Cache 透视镜 + Rules/MCP 瘦身 (Alt+H)'; Default = $true }
                @{ Key = 'notifier'; Label = '智能任务通知中心（失焦防打扰音效 / Windows Toast / 可选 Webhook）'; Default = $true }
                @{ Key = 'networkDoctor'; Label = '6 维网络/代理与 language_server 进程一键自检医生'; Default = $true }
                @{ Key = 'commandPalette'; Label = '全能快捷命令面板 (Alt+K)'; Default = $true }
            )
        },
        @{
            Title = '四、系统维护（可选）'
            Items = @(
                @{ Key = 'guardian'; Label = '官方更新后台自愈守护（可选注册 Windows 计划任务 · 默认不勾选）'; Default = $false }
            )
        }
    )

    $choices = @{}
    $allKeys = New-Object System.Collections.ArrayList
    $cursorY = 10

    foreach ($grp in $groups) {
        $box = New-Object System.Windows.Forms.GroupBox
        $box.Text = $grp.Title
        $box.ForeColor = [System.Drawing.Color]::FromArgb(40, 38, 36)
        $box.Location = New-Object System.Drawing.Point(10, $cursorY)
        $box.Width = 574
        $innerY = 22
        foreach ($item in $grp.Items) {
            [void]$allKeys.Add($item.Key)
            $cb = New-Object System.Windows.Forms.CheckBox
            $cb.Text = $item.Label
            $cb.Location = New-Object System.Drawing.Point(14, $innerY)
            $cb.Size = New-Object System.Drawing.Size(548, 22)
            $cb.Checked = [bool]$item.Default
            if ($item.Key -eq 'reverseProxy') {
                $cb.ForeColor = [System.Drawing.Color]::FromArgb(185, 28, 28)
            }
            $box.Controls.Add($cb)
            $choices[$item.Key] = $cb
            $innerY += 25
            if ($item.Risk) {
                $warn = New-Object System.Windows.Forms.Label
                $warn.Text = $item.Risk
                $warn.ForeColor = [System.Drawing.Color]::FromArgb(185, 28, 28)
                $warn.Location = New-Object System.Drawing.Point(32, ($innerY - 2))
                $warn.Size = New-Object System.Drawing.Size(526, 30)
                $box.Controls.Add($warn)
                $innerY += 32
            }
        }
        $box.Height = $innerY + 8
        $scrollPanel.Controls.Add($box)
        $cursorY += $box.Height + 10
    }

    $syncState = @{ syncing = $false }

    $updateCount = {
        $checkedCount = @($allKeys | Where-Object { $choices[$_].Checked }).Count
        $countLabel.Text = "已勾选 $checkedCount / $($allKeys.Count) 项组件"
    }

    $applyPreset = {
        param([string[]]$list)
        $syncState.syncing = $true
        try {
            foreach ($k in $allKeys) {
                $choices[$k].Checked = ($list -contains $k)
            }
        } finally {
            $syncState.syncing = $false
        }
        & $updateCount
    }

    $btnMinimal.Add_Click({ & $applyPreset $presetMinimal })
    $btnRecommended.Add_Click({ & $applyPreset $presetRecommended })
    $btnFull.Add_Click({ & $applyPreset $presetFull })

    foreach ($k in $allKeys) {
        $choices[$k].Add_CheckedChanged({
            if ($syncState.syncing) { return }
            if ($choices['reverseProxy'].Checked -and -not $choices['accounts'].Checked) {
                $syncState.syncing = $true
                try { $choices['accounts'].Checked = $true } finally { $syncState.syncing = $false }
            }
            & $updateCount
        })
    }
    & $updateCount

    $cancelBtn = New-Object System.Windows.Forms.Button
    $cancelBtn.Text = '取消'
    $cancelBtn.Location = New-Object System.Drawing.Point(392, 586)
    $cancelBtn.Size = New-Object System.Drawing.Size(104, 36)
    $cancelBtn.DialogResult = 'Cancel'
    $form.Controls.Add($cancelBtn)

    $okBtn = New-Object System.Windows.Forms.Button
    $okBtn.Text = '开始安装'
    $okBtn.Location = New-Object System.Drawing.Point(506, 586)
    $okBtn.Size = New-Object System.Drawing.Size(126, 36)
    $okBtn.BackColor = [System.Drawing.Color]::FromArgb(217, 119, 87)
    $okBtn.ForeColor = [System.Drawing.Color]::White
    $okBtn.FlatStyle = 'Flat'
    $okBtn.DialogResult = 'OK'
    $form.Controls.Add($okBtn)

    $form.AcceptButton = $okBtn
    $form.CancelButton = $cancelBtn

    if ($form.ShowDialog() -ne 'OK') { exit 0 }

    if ($choices['reverseProxy'].Checked) {
        $confirm = [System.Windows.Forms.MessageBox]::Show(
            "您勾选了【本地 API 反代网关】。`r`n`r`n该功能存在触发 Google 服务条款导致账号受限或封号的风险（默认关闭）。`r`n确定要安装该组件并自愿承担相关风险吗？",
            "高风险组件二次确认",
            [System.Windows.Forms.MessageBoxButtons]::YesNo,
            [System.Windows.Forms.MessageBoxIcon]::Warning
        )
        if ($confirm -ne 'Yes') {
            $choices['reverseProxy'].Checked = $false
        }
    }

    $selectedList = @($allKeys | Where-Object { $choices[$_].Checked })
    if ($selectedList.Count -eq 0) {
        throw 'Please select at least one module / 请至少勾选一项功能模块。'
    }
    $EnableGuardian = [bool]$choices['guardian'].Checked
    $Modules = ($selectedList -join ',')
}

$installArgs = @((Join-Path $PSScriptRoot 'suite\install.cjs'))
if ($Modules) {
    $installArgs += @('--modules', $Modules)
} elseif ($Preset) {
    $installArgs += @('--preset', $Preset)
} else {
    $installArgs += @('--preset', 'recommended')
}
if ($usedUi -or $PSBoundParameters.ContainsKey('EnableGuardian')) {
    $installArgs += @('--guardian', ([bool]$EnableGuardian).ToString().ToLowerInvariant())
}
if ($AntigravityDir) { $installArgs += @('--app', $AntigravityDir) }
if ($RuntimeDir) { $installArgs += @('--runtime', $RuntimeDir) }
if ($ConfigDir) { $installArgs += @('--config', $ConfigDir) }

& $nodeBin @installArgs
if ($LASTEXITCODE -ne 0) {
    throw 'Installation failed. Your existing account and model data were preserved.'
}
