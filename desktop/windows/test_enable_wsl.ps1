$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'enable_wsl.ps1') -Library

# Exercise the actual PowerShell 5.1 orchestration, replacing only OS mutations.
# Reading the actual runner platform also checks the production adapter syntax.
$actualPlatform = Get-SetupPlatform
if ($actualPlatform.Build -lt 19041) { throw 'Unexpected Windows test runner.' }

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
function Assert([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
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
$Platform.Build = 18363
Assert-Throws '19041'

Reset-Case
$Platform.Admin = $false
Assert-Throws 'Administratorrechte'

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
Write-Output '12 WSL activation scenarios passed; no Windows features were changed.'
