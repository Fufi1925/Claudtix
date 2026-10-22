$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'enable_wsl.ps1') -Library

# Exercise the actual PowerShell 5.1 orchestration, replacing only OS mutations.
# Reading the actual runner platform also checks the production adapter syntax.
$actualPlatform = Get-SetupPlatform
if ($actualPlatform.Build -lt 19041) { throw 'Unexpected Windows test runner.' }
$realInstall = ${function:Install-SetupWSL}

function Assert([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
Assert ((ConvertTo-SetupArgument '/qn') -eq '/qn' -and (ConvertTo-SetupArgument '/i') -eq '/i') 'MSI switches were converted into quoted strings.'
Assert ((ConvertTo-SetupArgument 'C:\verified source\wsl.msi') -eq '"C:\verified source\wsl.msi"') 'MSI path containing spaces was not quoted.'
function Run-NativeProbe([string]$Source, [int]$Seconds=10) {
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($Source))
    return Invoke-SetupNative (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') @('-NoProfile', '-NonInteractive', '-EncodedCommand', $encoded) $Seconds
}
$native = Run-NativeProbe @'
if ([Console]::In.Read() -ne -1) { exit 19 }
$bytes = [Text.Encoding]::Unicode.GetBytes('f' + [char]0xfc + 'r')
$out = [Console]::OpenStandardOutput(); $out.Write($bytes, 0, $bytes.Length)
$err = [Console]::OpenStandardError(); $bytes = [Text.Encoding]::UTF8.GetBytes('error detail'); $err.Write($bytes, 0, $bytes.Length)
exit 7
'@
Assert ($native.Code -eq 7 -and $native.Output.Contains(('f' + [char]0xfc + 'r')) -and $native.Output.Contains('error detail')) ('Native Unicode/stderr/EOF/exit-code capture failed: ' + ($native | ConvertTo-Json -Compress))
$bytes = [byte[]]@(0x66,0xfc,0x72)
Assert ((ConvertFrom-SetupBytes $bytes) -eq ('f' + [char]0xfc + 'r')) 'Windows ANSI output was garbled.'
$native = Run-NativeProbe @'
$bytes = [Text.Encoding]::UTF8.GetBytes(('x' * 200000))
$out = [Console]::OpenStandardOutput(); $out.Write($bytes, 0, $bytes.Length)
$err = [Console]::OpenStandardError(); $err.Write($bytes, 0, $bytes.Length)
'@
Assert ($native.Code -eq 0 -and $native.Output.Length -lt 32100) 'Native pipe deadlock/output bound.'
$watch = [Diagnostics.Stopwatch]::StartNew()
$native = Run-NativeProbe 'Start-Sleep -Seconds 60' 1
Assert ($native.TimedOut -and $watch.Elapsed.TotalSeconds -lt 8) 'Native probe hung for a 60-second prompt.'

function Reset-Case {
    $script:Platform = @{Admin=$true; Build=22631; Architecture='AMD64'}
    $script:Features = @{'Microsoft-Windows-Subsystem-Linux'='Enabled'; VirtualMachinePlatform='Enabled'}
    $script:Enabled = @()
    $script:RestartFeature = $false
    $script:FeatureError = $false
    $script:Virtual = @{Hypervisor=$false; Firmware=$true}
    $script:Probes = 0
    $script:Missing = $false
    $script:StillMissing = $false
    $script:Installs = 0
    $script:MsiCode = 0
    $script:Updates = 0
    $script:UpdateCode = 1
    $script:UpdateTimeout = $false
    $script:Logs = @()
}
function Write-SetupLog([string]$Message) { $script:Logs += $Message }
function Get-SetupPlatform { return $script:Platform }
function Get-SetupFeature([string]$Name) { return $script:Features[$Name] }
function Enable-SetupFeature([string]$Name) {
    if ($script:FeatureError) { throw 'DISM 0x800f081f: Quelldateien fehlen' }
    $script:Enabled += $Name
    if ($script:RestartFeature) { $script:Features[$Name] = 'EnablePending' }
    else { $script:Features[$Name] = 'Enabled' }
    return $script:RestartFeature
}
function Get-SetupVirtualization { return $script:Virtual }
function Get-SetupWSL {
    $script:Probes++
    if ($script:StillMissing -or ($script:Missing -and $script:Probes -eq 1)) {
        return @{Code=1; Output='WSL ist nicht installiert'}
    }
    return @{Code=0; Output='WSL-Version: 3.0.3.0'}
}
function Install-SetupWSL { $script:Installs++; return $script:MsiCode }
function Update-SetupWSL { $script:Updates++; return @{Code=$script:UpdateCode; Output='update detail'; TimedOut=$script:UpdateTimeout} }
function Assert-Throws([string]$Expected) {
    try { $result = Invoke-CloudTIXWSL }
    catch {
        if ($_.Exception.Message.Contains($Expected)) { return }
        throw
    }
    throw ('Expected failure containing: ' + $Expected)
}

Reset-Case
$result = Invoke-CloudTIXWSL
Assert ($result.status -eq 'ready' -and $Installs -eq 0 -and $Enabled.Count -eq 0) 'Existing WSL changed.'

Reset-Case
$Features['Microsoft-Windows-Subsystem-Linux'] = 'Disabled'
$Features['VirtualMachinePlatform'] = 'Disabled'
$Missing = $true
$result = Invoke-CloudTIXWSL
Assert ($result.status -eq 'ready' -and $Enabled.Count -eq 2 -and $Installs -eq 1 -and $Probes -eq 2) 'Fresh setup did not enable both features/install/reprobe.'

Reset-Case
$Missing = $true
$UpdateCode = 0
$result = Invoke-CloudTIXWSL
Assert ($result.status -eq 'ready' -and $Updates -eq 1 -and $Installs -eq 0 -and $Probes -eq 2) 'Official updater was bypassed or MSI unnecessarily installed.'

Reset-Case
$Missing = $true
$UpdateTimeout = $true
Assert-Throws 'Zeitlimit'
Assert ($Installs -eq 0) 'A second installer was started after updater timeout.'

Reset-Case
$Missing = $true
$UpdateCode = 3010
$result = Invoke-CloudTIXWSL
Assert ($result.status -eq 'restart' -and $Installs -eq 0) 'Explicit updater reboot ignored.'

Reset-Case
$Features['VirtualMachinePlatform'] = 'Disabled'
$RestartFeature = $true
$result = Invoke-CloudTIXWSL
Assert ($result.status -eq 'restart' -and $Installs -eq 0 -and $Probes -eq 0) 'Pending feature boot was ignored.'

Reset-Case
$Features['VirtualMachinePlatform'] = 'EnablePending'
$result = Invoke-CloudTIXWSL
Assert ($result.status -eq 'restart' -and $Enabled.Count -eq 0) 'Existing feature reboot state was ignored.'

Reset-Case
$Features['VirtualMachinePlatform'] = 'Disabled'
$FeatureError = $true
Assert-Throws '0x800f081f'
Assert ($Installs -eq 0) 'Installer ran after DISM failure.'

Reset-Case
$Virtual.Firmware = $false
Assert-Throws 'BIOS/UEFI'
Assert ($Installs -eq 0) 'Installer ran despite disabled virtualization.'

Reset-Case
$Virtual.Firmware = $false
$Virtual.Hypervisor = $true
$result = Invoke-CloudTIXWSL
Assert ($result.status -eq 'ready') 'Active hypervisor wrongly classified as disabled virtualization.'

Reset-Case
$Missing = $true
$MsiCode = 3010
$result = Invoke-CloudTIXWSL
Assert ($result.status -eq 'restart' -and $Installs -eq 1) 'MSI explicit reboot ignored.'

Reset-Case
$StillMissing = $true
Assert-Throws 'Exitcode 1'
Assert ($Installs -eq 1 -and $Probes -eq 2) 'Installer failed to verify actual WSL after installation.'

Reset-Case
$StillMissing = $true
$UpdateCode = 0
Assert-Throws 'Exitcode 1'
Assert ($Installs -eq 1 -and $Probes -eq 3) 'Updater exit 0 incorrectly accepted as working WSL.'

Reset-Case
$Platform.Build = 18363
Assert-Throws '19041'

Reset-Case
$Platform.Admin = $false
Assert-Throws 'Administratorrechte'

# Run the real MSI recovery orchestration; replace only installer/network/registry.
function Reset-Msi {
    $script:InstalledVersion = '2.6.3.0'
    $script:Packages = @()
    $script:Calls = @()
    $script:Codes = @(1603,0,0)
}
function Get-SetupInstalledVersion { return $script:InstalledVersion }
function Get-SetupPackage([string]$Version) { $script:Packages += $Version; return ('C:\verified source\wsl.' + $Version + '.x64.msi') }
function Invoke-SetupMSI([string]$Package, [bool]$Repair) {
    $index = $script:Calls.Count
    $script:Calls += @{Package=$Package; Repair=$Repair}
    return @{Code=$script:Codes[$index]; LogPath='test-installer.log'}
}
Reset-Msi
$code = & $realInstall
Assert ($code -eq 0 -and $Calls.Count -eq 3 -and -not $Calls[0].Repair -and $Calls[1].Repair -and -not $Calls[2].Repair -and $Packages[1] -eq '2.6.3.0') 'MSI 1603 did not repair matching original source before retrying upgrade.'

Reset-Msi
$InstalledVersion = '3.0.4.0'
$Codes = @(0)
$code = & $realInstall
Assert ($code -eq 0 -and $Calls.Count -eq 1 -and $Calls[0].Repair -and $Packages[0] -eq '3.0.4.0') 'A newer WSL was downgraded instead of repaired.'

Reset-Msi
$Codes = @(1603,3010)
$code = & $realInstall
Assert ($code -eq 3010 -and $Calls.Count -eq 2) 'Repair reboot did not stop the upgrade.'

Reset-Msi
$Codes = @(1603,1603)
try { $code = & $realInstall; throw 'Expected repair failure.' }
catch { Assert ($_.Exception.Message.Contains('Reparatur') -and $Calls.Count -eq 2) 'Failed repair retried indefinitely or lost its cause.' }

Reset-Msi
$InstalledVersion = $null
$Codes = @(1603)
try { $code = & $realInstall; throw 'Expected installer failure.' }
catch { Assert ($_.Exception.Message.Contains('MSI 1603') -and $Calls.Count -eq 1) 'Unknown MSI repaired without identifying its version.' }

# Reproduce the user's log: trailing SQL lookup noise must not hide the first
# actual InstallValidate error and preceding source-management diagnostic.
$tempLog = [IO.Path]::GetTempFileName()
try {
    @('SOURCEMGMT: old package missing', 'Error 1714. The older version cannot be removed.', 'Action ended InstallValidate. Return value 3.') + @('Note: SELECT Message FROM Error WHERE Error = 1709') * 12 | Set-Content -LiteralPath $tempLog
    $script:Logs = @()
    Write-SetupMsiFailure $tempLog
    Assert (($Logs -join "`n").Contains('Error 1714') -and ($Logs -join "`n").Contains('old package missing')) 'First MSI failure was hidden by trailing lookup noise.'
} finally { Remove-Item -LiteralPath $tempLog -Force }

# The real entry point must persist structured, UTF-8 diagnostics and a nonzero
# exit status even if the platform query itself fails before any feature change.
$temp = Join-Path ([IO.Path]::GetTempPath()) ('cloudtix-setup-test-' + [guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($temp)
try {
    $source = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'enable_wsl.ps1')
    $source = $source.Replace('function Get-SetupPlatform {', "function Get-SetupPlatform { throw 'Sentinel-Windows-Fehler';")
    $fake = Join-Path $temp 'entry.ps1'
    $report = Join-Path $temp 'report.jsonl'
    [IO.File]::WriteAllText($fake, $source, (New-Object System.Text.UTF8Encoding($false)))
    & (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $fake -ReportPath $report
    Assert ($LASTEXITCODE -eq 1) 'Entry point returned success on failure.'
    $event = (Get-Content -Raw -LiteralPath $report | ConvertFrom-Json)
    Assert ($event.status -eq 'error' -and $event.message.Contains('Sentinel-Windows-Fehler') -and $event.message.Contains('HRESULT')) 'Entry point lost the real Windows error.'
} finally { Remove-Item -LiteralPath $temp -Recurse -Force }
Write-Output 'WSL activation, updater, MSI recovery and real native process/encoding/timeout regressions passed; no Windows features were changed.'
