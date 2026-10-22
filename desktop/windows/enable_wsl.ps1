param([string]$ReportPath, [switch]$Library)

# Only Windows prerequisites. No bot configuration, ENV data or distro import
# enters this elevated process. Tests replace the OS adapters below.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$script:ReportPath = $ReportPath
$script:Utf8 = New-Object System.Text.UTF8Encoding($false)

function Write-SetupLog([string]$Message) {
    if ($script:ReportPath) {
        $line = @{message=$Message} | ConvertTo-Json -Compress
        [IO.File]::AppendAllText($script:ReportPath, $line + "`n", $script:Utf8)
    }
}

function Get-SetupPlatform {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    $windows = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
    return @{Admin=$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator);
        Build=[int]$windows.CurrentBuildNumber; Architecture=$env:PROCESSOR_ARCHITECTURE}
}
function Get-SetupFeature([string]$Name) {
    return [string](Get-WindowsOptionalFeature -Online -FeatureName $Name -ErrorAction Stop).State
}
function Enable-SetupFeature([string]$Name) {
    $result = Enable-WindowsOptionalFeature -Online -FeatureName $Name -All -NoRestart -ErrorAction Stop
    return [bool]$result.RestartNeeded
}
function Get-SetupVirtualization {
    $system = Get-CimInstance Win32_ComputerSystem -ErrorAction Stop
    $cpu = @(Get-CimInstance Win32_Processor -ErrorAction Stop)
    return @{Hypervisor=[bool]$system.HypervisorPresent;
        Firmware=(@($cpu | Where-Object { $_.VirtualizationFirmwareEnabled }).Count -gt 0)}
}
function Get-SetupWSL {
    $wsl = Join-Path $env:SystemRoot 'System32\wsl.exe'
    if (-not (Test-Path -LiteralPath $wsl)) { return @{Code=2; Output='wsl.exe fehlt'} }
    # PowerShell 5.1 handles native stderr differently from PS7. Capture it
    # without turning a normal nonzero WSL probe into a terminating exception.
    $saved = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $output = (& $wsl --version 2>&1 | Out-String).Trim()
        $code = $LASTEXITCODE
        return @{Code=$code; Output=$output}
    } finally { $ErrorActionPreference = $saved }
}
function Install-SetupWSL {
    # Official per-machine MSI: works without Store and without installing a
    # default Ubuntu/OOBE for the elevated administrator's account.
    $address = 'https://github.com/microsoft/WSL/releases/download/3.0.3/wsl.3.0.3.0.x64.msi'
    $digest = 'ae977286974255bd26bf925f00f40f5692c6b2084155cbc0563c09aea091f211'
    $folder = Join-Path ([IO.Path]::GetTempPath()) ('CloudTIX-WSL-' + [guid]::NewGuid().ToString('N'))
    [void][IO.Directory]::CreateDirectory($folder)
    try {
        $package = Join-Path $folder 'wsl.msi'
        Write-SetupLog 'Offizielles Microsoft-WSL-Paket 3.0.3 herunterladen (ohne Microsoft Store) ...'
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -UseBasicParsing -Uri $address -OutFile $package -TimeoutSec 600
        if ((Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash.ToLowerInvariant() -ne $digest) {
            throw 'Die SHA256-Pruefsumme des WSL-Pakets stimmt nicht. Installation abgebrochen.'
        }
        $signature = Get-AuthenticodeSignature -LiteralPath $package
        if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(?:^|,\s*)O=Microsoft Corporation(?:,|$)') {
            throw 'Das WSL-Paket hat keine gueltige Microsoft-Signatur. Installation abgebrochen.'
        }
        Write-SetupLog 'SHA256 und Microsoft-Signatur bestaetigt. WSL systemweit installieren ...'
        $installerLog = Join-Path $folder 'install.log'
        $installer = Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\msiexec.exe') -ArgumentList @('/i', ('"' + $package + '"'), '/qn', '/norestart', '/L*v', ('"' + $installerLog + '"')) -PassThru
        # Cache the handle before WaitForExit: Windows PowerShell's process
        # wrapper otherwise sometimes loses ExitCode when the installer exits.
        $null = $installer.Handle
        if (-not $installer.WaitForExit(600000)) { throw 'Microsoft-WSL-Installation dauert laenger als 10 Minuten. Der Windows-Installer laeuft noch; keinen zweiten Installer starten.' }
        $installer.Refresh()
        $code = $installer.ExitCode
        if ($null -eq $code) { throw 'Microsoft-WSL-Installer hat keinen auswertbaren Exitcode geliefert.' }
        Write-SetupLog ('Microsoft-WSL-Installer: Exitcode ' + $code)
        if ($code -ne 0 -and $code -ne 3010 -and $code -ne 1641) {
            # Report only relevant installer errors, never the whole system log.
            if (Test-Path -LiteralPath $installerLog) {
                Get-Content -LiteralPath $installerLog | Select-String -Pattern 'error|failed|Return value 3' | Select-Object -Last 8 | ForEach-Object { Write-SetupLog ([string]$_) }
            }
            throw ('Microsoft-WSL-Installation fehlgeschlagen (MSI ' + $code + ').')
        }
        return $code
    } finally { Remove-Item -LiteralPath $folder -Recurse -Force -ErrorAction SilentlyContinue }
}

function Invoke-CloudTIXWSL {
    $platform = Get-SetupPlatform
    Write-SetupLog ('Windows-Build ' + $platform.Build + ', Architektur ' + $platform.Architecture)
    if (-not $platform.Admin) { throw 'Administratorrechte wurden nicht erteilt. Windows-Abfrage bestaetigen.' }
    if ($platform.Architecture -ne 'AMD64' -or $platform.Build -lt 19041) {
        throw 'Benoetigt wird Windows 10 ab Build 19041 oder Windows 11 auf einem x64-PC. Windows aktualisieren.'
    }
    try {
        $virtualization = Get-SetupVirtualization
        Write-SetupLog ('Virtualisierung: Hypervisor=' + $virtualization.Hypervisor + ', Firmware=' + $virtualization.Firmware)
    } catch { Write-SetupLog ('Virtualisierungsabfrage nicht verfuegbar: ' + $_.Exception.Message); $virtualization = $null }
    $restart = $false
    foreach ($name in @('Microsoft-Windows-Subsystem-Linux', 'VirtualMachinePlatform')) {
        $state = Get-SetupFeature $name
        Write-SetupLog ($name + ': ' + $state)
        if ($state -eq 'EnablePending' -or $state -eq 'DisablePending') { $restart = $true; continue }
        if ($state -ne 'Enabled') {
            Write-SetupLog ($name + ' gezielt aktivieren ...')
            $needed = Enable-SetupFeature $name
            $after = Get-SetupFeature $name
            Write-SetupLog ($name + ': ' + $after + ', Neustart erforderlich=' + $needed)
            if ($needed -or $after -eq 'EnablePending') { $restart = $true }
            elseif ($after -ne 'Enabled') { throw ($name + ' wurde nicht aktiviert (Status ' + $after + ').') }
        }
    }
    if ($restart) {
        return @{status='restart'; message='Windows hat fuer die WSL-Komponenten einen Neustart angefordert. Danach diese EXE erneut oeffnen; die Einrichtung wird fortgesetzt.'}
    }
    if ($virtualization -and -not $virtualization.Hypervisor -and -not $virtualization.Firmware) {
        throw 'Hardware-Virtualisierung ist laut Windows deaktiviert. Im BIOS/UEFI Intel VT-x bzw. AMD-V/SVM aktivieren. Weitere Windows-Neustarts allein beheben das nicht.'
    }
    $probe = Get-SetupWSL
    if ($probe.Code -ne 0) {
        Write-SetupLog ('WSL-Paket fehlt oder ist nicht verwendbar (Exitcode ' + $probe.Code + '): ' + $probe.Output)
        $code = Install-SetupWSL
        if ($code -eq 3010 -or $code -eq 1641) { return @{status='restart'; message='Der Microsoft-WSL-Installer fordert einen Neustart an. Danach diese EXE erneut oeffnen.'} }
        $probe = Get-SetupWSL
    }
    if ($probe.Code -ne 0) {
        throw ('WSL ist nach der Einrichtung nicht verwendbar (Exitcode ' + $probe.Code + '): ' + $probe.Output)
    }
    Write-SetupLog $probe.Output
    return @{status='ready'; message='Windows-Komponenten und Microsoft-WSL-Paket sind bereit.'}
}

if (-not $Library) {
    $exitCode = 0
    try { $result = Invoke-CloudTIXWSL }
    catch {
        $result = @{status='error'; message=($_.Exception.Message + ' [HRESULT 0x' + $_.Exception.HResult.ToString('X8') + ']')}
        $exitCode = 1
    }
    if ($result.status -eq 'restart') { $exitCode = 3010 }
    if (-not $ReportPath) { throw 'Diagnosepfad fehlt.' }
    [IO.File]::AppendAllText($ReportPath, (($result | ConvertTo-Json -Compress) + "`n"), $script:Utf8)
    exit $exitCode
}
