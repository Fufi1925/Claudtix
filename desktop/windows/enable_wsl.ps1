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
function ConvertFrom-SetupBytes([byte[]]$Bytes) {
    if ($Bytes.Length -eq 0) { return '' }
    if (($Bytes.Length -ge 2 -and $Bytes[0] -eq 255 -and $Bytes[1] -eq 254) -or $Bytes -contains 0) {
        return [Text.Encoding]::Unicode.GetString($Bytes).Trim([char]0xfeff).Trim()
    }
    try { return (New-Object Text.UTF8Encoding($false, $true)).GetString($Bytes).Trim() }
    catch { return [Text.Encoding]::Default.GetString($Bytes).Trim() }
}
function ConvertTo-SetupArgument([string]$Value) {
    # Native Windows CommandLineToArgvW quoting; no cmd.exe/PowerShell shell.
    # Legacy msiexec parses switches itself; /qn and /i must remain switches,
    # not quoted strings. Quote paths/arguments only when actually necessary.
    if ($Value.Length -gt 0 -and $Value -notmatch '[\s"]') { return $Value }
    $escaped = [regex]::Replace($Value, '(\\*)"', '$1$1\"')
    $escaped = [regex]::Replace($escaped, '(\\+)$', '$1$1')
    return '"' + $escaped + '"'
}
function Initialize-SetupNative {
    if ('CloudTIX.NullInputProcess' -as [type]) { return }
    # .NET Framework's redirected StreamWriter automatically writes a BOM on
    # creation/close. That is real input, so it can accept a bootstrap prompt.
    # Inherit a read-only NUL handle instead: genuine EOF, no keyboard or BOM.
    Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
namespace CloudTIX {
    public static class NullInputProcess {
        private static readonly object Gate = new object();
        [StructLayout(LayoutKind.Sequential)]
        private struct SecurityAttributes {
            public int Length;
            public IntPtr Descriptor;
            [MarshalAs(UnmanagedType.Bool)] public bool Inherit;
        }
        [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
        private static extern SafeFileHandle CreateFileW(string name, uint access, uint share, ref SecurityAttributes security, uint disposition, uint flags, IntPtr template);
        [DllImport("kernel32.dll", SetLastError=true)]
        private static extern IntPtr GetStdHandle(int kind);
        [DllImport("kernel32.dll", SetLastError=true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool SetStdHandle(int kind, IntPtr value);
        public static Process Start(ProcessStartInfo info) {
            lock (Gate) {
                var security = new SecurityAttributes();
                security.Length = Marshal.SizeOf(typeof(SecurityAttributes));
                security.Inherit = true;
                using (var input = CreateFileW("NUL", 0x80000000, 3, ref security, 3, 0x80, IntPtr.Zero)) {
                    if (input.IsInvalid) throw new Win32Exception(Marshal.GetLastWin32Error());
                    var previous = GetStdHandle(-10);
                    if (!SetStdHandle(-10, input.DangerousGetHandle())) throw new Win32Exception(Marshal.GetLastWin32Error());
                    try { return Process.Start(info); }
                    finally { SetStdHandle(-10, previous); }
                }
            }
        }
    }
}
'@
}
function Invoke-SetupNative([string]$File, [string[]]$Arguments, [int]$TimeoutSeconds) {
    Initialize-SetupNative
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $File
    $info.Arguments = (($Arguments | ForEach-Object { ConvertTo-SetupArgument $_ }) -join ' ')
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $false
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $process = $null
    $stdout = New-Object IO.MemoryStream
    $stderr = New-Object IO.MemoryStream
    try {
        $process = [CloudTIX.NullInputProcess]::Start($info)
        # Drain both pipes concurrently, preserving native bytes. EOF on stdin
        # prevents bootstrap/repair prompts from waiting for a keyboard.
        $outTask = $process.StandardOutput.BaseStream.CopyToAsync($stdout)
        $errTask = $process.StandardError.BaseStream.CopyToAsync($stderr)
        $timedOut = -not $process.WaitForExit($TimeoutSeconds * 1000)
        if ($timedOut) { $process.Kill(); [void]$process.WaitForExit(3000) }
        if (-not $outTask.Wait(3000) -or -not $errTask.Wait(3000)) { throw 'Windows-Prozess hat seine Ausgabekanaele nicht geschlossen.' }
        $output = ((ConvertFrom-SetupBytes $stdout.ToArray()) + "`n" + (ConvertFrom-SetupBytes $stderr.ToArray())).Trim()
        if ($output.Length -gt 32000) { $output = $output.Substring(0, 16000) + "`n[...]`n" + $output.Substring($output.Length - 16000) }
        return @{Code=$process.ExitCode; Output=$output; TimedOut=$timedOut}
    } finally { if ($process) { $process.Dispose() }; $stdout.Dispose(); $stderr.Dispose() }
}
function Get-SetupWSL {
    $wsl = Join-Path $env:SystemRoot 'System32\wsl.exe'
    if (-not (Test-Path -LiteralPath $wsl)) { return @{Code=2; Output='wsl.exe fehlt'; TimedOut=$false} }
    return Invoke-SetupNative $wsl @('--version') 8
}
function Update-SetupWSL {
    Write-SetupLog 'Offiziellen WSL-Updater starten: wsl --update --web-download (ohne Store) ...'
    return Invoke-SetupNative (Join-Path $env:SystemRoot 'System32\wsl.exe') @('--update', '--web-download') 300
}
function Write-SetupMsiFailure([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    # First failure and its preceding context contain the real cause. SQL
    # Error-table lookup warnings at the end previously displaced that cause.
    $lines = @(Get-Content -LiteralPath $Path)
    $indices = New-Object 'Collections.Generic.SortedSet[int]'
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match 'Return value 3|(?:Error|Fehler) (?:1[0-9]{3}|2[0-9]{3})|SOURCEMGMT:.*(?:invalid|failed|not found|absent)') {
            for ($j = [Math]::Max(0, $i-18); $j -le [Math]::Min($lines.Count-1, $i+2); $j++) { [void]$indices.Add($j) }
            if ($indices.Count -ge 100) { break }
        }
    }
    foreach ($index in $indices) { Write-SetupLog $lines[$index] }
}
function Get-SetupInstalledVersion {
    # Read registry metadata only. Win32_Product would trigger unrelated MSI
    # repairs and must never be used here.
    $key = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Lxss\MSI' -ErrorAction SilentlyContinue
    if ($key -and $key.Version -match '^\d+\.\d+\.\d+\.\d+$') { return [string]$key.Version }
    foreach ($base in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall')) {
        foreach ($entry in @(Get-ChildItem $base -ErrorAction SilentlyContinue | Get-ItemProperty -ErrorAction SilentlyContinue)) {
            if ($entry.DisplayName -eq 'Windows Subsystem for Linux' -and $entry.Publisher -eq 'Microsoft Corporation' -and $entry.DisplayVersion -match '^\d+\.\d+\.\d+\.\d+$') {
                return [string]$entry.DisplayVersion
            }
        }
    }
    return $null
}
function Get-SetupPackage([string]$Version) {
    if ($Version -notmatch '^\d+\.\d+\.\d+\.\d+$') { throw 'Ungueltige Microsoft-WSL-Paketversion.' }
    $tag = ($Version -replace '\.0$', '')
    $name = 'wsl.' + $Version + '.x64.msi'
    $address = 'https://github.com/microsoft/WSL/releases/download/' + $tag + '/' + $name
    $digest = 'ae977286974255bd26bf925f00f40f5692c6b2084155cbc0563c09aea091f211'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    if ($Version -ne '3.0.3.0') {
        $release = Invoke-RestMethod -Uri ('https://api.github.com/repos/microsoft/WSL/releases/tags/' + $tag) -Headers @{'User-Agent'='CloudTIX-PC-Host'} -TimeoutSec 45
        $asset = @($release.assets | Where-Object { $_.name -eq $name })
        if ($asset.Count -ne 1 -or $asset[0].digest -notmatch '^sha256:([a-f0-9]{64})$') { throw ('Offizielle SHA256-Pruefsumme fuer WSL ' + $Version + ' nicht verfuegbar. Keine ungepruefte Reparatur.') }
        $digest = $Matches[1]
    }
    # Retain the original, verified source MSI. Deleting it can break a future
    # WSL upgrade when Windows Installer has lost its own package cache.
    $folder = Join-Path $env:ProgramData ('CloudTIX-PC-Host\wsl-packages\' + $Version)
    [void][IO.Directory]::CreateDirectory($folder)
    $package = Join-Path $folder $name
    if (-not (Test-Path -LiteralPath $package) -or (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash.ToLowerInvariant() -ne $digest) {
        Write-SetupLog ('Offizielles Microsoft-WSL-Paket ' + $Version + ' herunterladen ...')
        $part = Join-Path $folder ([guid]::NewGuid().ToString('N') + '.part')
        try {
            Invoke-WebRequest -UseBasicParsing -Uri $address -OutFile $part -TimeoutSec 180
            if ((Get-FileHash -LiteralPath $part -Algorithm SHA256).Hash.ToLowerInvariant() -ne $digest) { throw 'SHA256-Pruefsumme des WSL-Pakets stimmt nicht.' }
            Move-Item -LiteralPath $part -Destination $package -Force
        } finally { Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue }
    }
    $signature = Get-AuthenticodeSignature -LiteralPath $package
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(?:^|,\s*)O=Microsoft Corporation(?:,|$)') { throw 'WSL-Paket hat keine gueltige Microsoft-Signatur.' }
    Write-SetupLog ('SHA256 und Microsoft-Signatur bestaetigt: WSL ' + $Version)
    return $package
}
function Invoke-SetupMSI([string]$Package, [bool]$Repair) {
    $mode = '/i'
    if ($Repair) { $mode = '/fvomus' }
    $folder = Join-Path $env:ProgramData 'CloudTIX-PC-Host\wsl-install-logs'
    [void][IO.Directory]::CreateDirectory($folder)
    $installerLog = Join-Path $folder ([guid]::NewGuid().ToString('N') + '.log')
    Write-SetupLog ('Microsoft-WSL-Installer starten (' + $mode + ') ...')
    # MSI is already silent and writes its own complete log. Do not attach its
    # service/custom actions to redirected console pipes; those may outlive the
    # installer client. Only WSL console probes use the native pipe reader.
    $arguments = @($mode, $Package, '/qn', '/norestart', '/L*v', $installerLog)
    $quoted = (($arguments | ForEach-Object { ConvertTo-SetupArgument $_ }) -join ' ')
    $installer = Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\msiexec.exe') -ArgumentList $quoted -WindowStyle Hidden -PassThru
    try {
        $null = $installer.Handle
        if (-not $installer.WaitForExit(300000)) {
            Write-SetupMsiFailure $installerLog
            if (Test-Path -LiteralPath $installerLog) { Get-Content -LiteralPath $installerLog -Tail 25 | ForEach-Object { Write-SetupLog $_ } }
            throw ('WSL-Installer hat das Zeitlimit erreicht. Keinen weiteren Installer starten. Installerlog: ' + $installerLog)
        }
        $installer.Refresh()
        if ($null -eq $installer.ExitCode) { throw ('WSL-Installer lieferte keinen Exitcode. Installerlog: ' + $installerLog) }
        $result = @{Code=$installer.ExitCode; LogPath=$installerLog}
    } finally { $installer.Dispose() }
    Write-SetupLog ('Microsoft-WSL-Installer: Exitcode ' + $result.Code)
    if ($result.Code -notin @(0,3010,1641)) { Write-SetupMsiFailure $installerLog }
    # Keep only ten logs created by this assistant, never unrelated Temp logs.
    Get-ChildItem -LiteralPath $folder -Filter '*.log' | Sort-Object LastWriteTime -Descending | Select-Object -Skip 10 | Remove-Item -Force -ErrorAction SilentlyContinue
    return $result
}
function Install-SetupWSL {
    $installed = Get-SetupInstalledVersion
    if ($installed -and [version]$installed -ge [version]'3.0.3.0') {
        Write-SetupLog ('Vorhandenes WSL ' + $installed + ' mit identischer Originalversion reparieren (kein Downgrade) ...')
        $source = Get-SetupPackage $installed
        $repair = Invoke-SetupMSI $source $true
        if ($repair.Code -in @(0,3010,1641)) { return $repair.Code }
        throw ('Reparatur der vorhandenen WSL-Installation fehlgeschlagen (MSI ' + $repair.Code + '). Die erste Fehlerstelle steht oben im Protokoll.')
    }
    $package = Get-SetupPackage '3.0.3.0'
    $result = Invoke-SetupMSI $package $false
    if ($result.Code -in @(1603,1612,1638)) {
        if ($installed) {
            Write-SetupLog ('Vorhandene WSL-MSI-Installation ' + $installed + ' reparieren und Originalquelle wiederherstellen; keine Distribution wird entfernt ...')
            $source = Get-SetupPackage $installed
            $repair = Invoke-SetupMSI $source $true
            if ($repair.Code -in @(3010,1641)) { return $repair.Code }
            if ($repair.Code -ne 0) { throw ('Reparatur der vorhandenen WSL-Installation fehlgeschlagen (MSI ' + $repair.Code + '). Die erste Fehlerstelle steht oben im Protokoll.') }
            if ([version]$installed -ge [version]'3.0.3.0') { return 0 }
            $result = Invoke-SetupMSI $package $false
        }
    }
    if ($result.Code -notin @(0,3010,1641)) {
        throw ('Microsoft-WSL-Installation fehlgeschlagen (MSI ' + $result.Code + '). Die erste Fehlerstelle steht oben im Protokoll. Installerlog: ' + $result.LogPath)
    }
    return $result.Code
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
        $updateStarted = [DateTime]::UtcNow
        $update = Update-SetupWSL
        Write-SetupLog ('WSL-Updater: Exitcode ' + $update.Code)
        if ($update.Output) { $update.Output -split '\r?\n' | ForEach-Object { if ($_) { Write-SetupLog $_ } } }
        if ($update.TimedOut) { throw 'Der WSL-Updater hat das Zeitlimit erreicht. Keinen zweiten Installer starten; laufenden Windows-Installer pruefen.' }
        if ($update.Code -in @(3010,1641)) { return @{status='restart'; message='Der WSL-Updater fordert einen Neustart an. Danach diese EXE erneut oeffnen.'} }
        if ($update.Code -eq 0) { $probe = Get-SetupWSL }
        if ($probe.Code -ne 0) {
            $updateLog = Join-Path ([IO.Path]::GetTempPath()) 'wsl-install-logs.txt'
            if ((Test-Path -LiteralPath $updateLog) -and (Get-Item -LiteralPath $updateLog).LastWriteTimeUtc -ge $updateStarted.AddSeconds(-5)) { Write-SetupMsiFailure $updateLog }
            $code = Install-SetupWSL
            if ($code -eq 3010 -or $code -eq 1641) { return @{status='restart'; message='Der Microsoft-WSL-Installer fordert einen Neustart an. Danach diese EXE erneut oeffnen.'} }
            $probe = Get-SetupWSL
        }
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
