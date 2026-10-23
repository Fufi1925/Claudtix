# Runs under the same Windows account as the host. No administrator rights needed.
# Reads its DPAPI configuration locally; never writes or displays credentials.
$ErrorActionPreference = 'Stop'
$probe = @'
import json
import os
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit


def probe_values(values, root=Path('/opt/cloudtix/app')):
    sys.path.insert(0, str(root / 'bot'))
    sys.path.insert(0, str(root / 'desktop/host'))
    from database.postgres import ConfigurationError, Settings, connection
    from diagnostics import storage_diagnostic
    for key in ('AIVEN_DATABASE_URL', 'AIVEN_CA_CERT'):
        os.environ[key] = values.get(key, '')
    try:
        settings = Settings.from_environment()
    except ConfigurationError:
        print('[Pruefung] AIVEN_CONFIG: Die gespeicherte Service-URI oder das CA-Zertifikat ist unvollstaendig/ungueltig.', flush=True)
        return 2
    parsed = urlsplit(settings.url)
    # Only connection targets, never a password, full URI or password hash.
    for label, value in (
        ('Server', parsed.hostname), ('Port', parsed.port),
        ('Datenbank', unquote(parsed.path[1:])),
        ('Datenbanknutzer', unquote(parsed.username)),
    ):
        print('[Ziel] ' + label + ': ' + json.dumps(value, ensure_ascii=True), flush=True)
    try:
        with connection(read_only=True) as db:
            if db.execute('SELECT 1').fetchone() != (1,):
                print('[Pruefung] UNEXPECTED_REPLY: Keine erwartete PostgreSQL-Antwort.', flush=True)
                return 2
        print('[Pruefung] AIVEN_OK: Direkte Anmeldung mit den gespeicherten Daten und TLS-Zertifikatspruefung erfolgreich. Es wurden keine Serverdaten geaendert.', flush=True)
        return 0
    except Exception as error:
        print('[Pruefung] ' + storage_diagnostic(error), flush=True)
        return 1


if __name__ == '__main__':
    try:
        packet = json.loads(sys.stdin.buffer.read().decode('utf-8'))
        result = probe_values(packet)
    except Exception:
        print('[Pruefung] CHECK_FAILED: Die lokale Pruefumgebung ist unvollstaendig. PC-Host v5 unter demselben Windows-Konto einrichten.', flush=True)
        result = 2
    sys.exit(result)
'@

$process = $null
$plain = $null
$bytes = $null
$stage = 'Windows-Konfiguration lesen'
$result = 2
try {
    Write-Host 'CloudTIX: direkter, schreibgeschuetzter Aiven-Verbindungstest'
    Write-Host 'Verwendet den zuletzt in der EXE gespeicherten ENV-Block. Keine Secrets werden angezeigt oder hochgeladen.'
    Add-Type -AssemblyName System.Security
    $path = Join-Path $env:LOCALAPPDATA 'CloudTIX-PC-Host\secrets.dpapi'
    if (-not (Test-Path -LiteralPath $path)) {
        Write-Host '[Pruefung] CONFIG_MISSING: Zuerst PC-Host v5 unter diesem Windows-Konto oeffnen und den vollstaendigen ENV-Block uebernehmen.'
        exit 2
    }
    $encrypted = [IO.File]::ReadAllBytes($path)
    $plain = [Security.Cryptography.ProtectedData]::Unprotect($encrypted, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    $config = [Text.Encoding]::UTF8.GetString($plain) | ConvertFrom-Json
    $packet = @{
        AIVEN_DATABASE_URL = [string]$config.values.AIVEN_DATABASE_URL
        AIVEN_CA_CERT = [string]$config.values.AIVEN_CA_CERT
    } | ConvertTo-Json -Compress
    $stage = 'WSL-Pruefumgebung starten'
    $wsl = Join-Path $env:WINDIR 'System32\wsl.exe'
    $nativeWSL = Join-Path $env:WINDIR 'Sysnative\wsl.exe'
    if (Test-Path -LiteralPath $nativeWSL) { $wsl = $nativeWSL }
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($probe))
    $python = "import base64;exec(base64.b64decode('$encoded'))"
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $wsl
    $info.Arguments = '--distribution CloudTIX-PC --user cloudtix --exec timeout --kill-after=3s 35s /opt/cloudtix/venv/bin/python -u -c "' + $python + '"'
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.StandardOutputEncoding = [Text.Encoding]::UTF8
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $info
    if (-not $process.Start()) { throw 'Start failed' }
    $stdout = $process.StandardOutput.ReadToEndAsync()
    $stderr = $process.StandardError.ReadToEndAsync()
    # Bytes go over stdin, never command arguments, plaintext files or a URL.
    $bytes = [Text.Encoding]::UTF8.GetBytes($packet)
    $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
    $process.StandardInput.Close()
    [Array]::Clear($bytes, 0, $bytes.Length)
    $stage = 'PostgreSQL-Anmeldung pruefen'
    if (-not $process.WaitForExit(60000)) {
        $process.Kill()
        Write-Host '[Pruefung] CHECK_TIMEOUT: Keine Antwort innerhalb von 60 Sekunden. Der WSL-Test beendet sich durch sein eigenes Zeitlimit.'
    } else {
        $result = $process.ExitCode
        $text = $stdout.GetAwaiter().GetResult()
        # Arbitrary driver/WSL stderr must never expose connection data.
        $null = $stderr.GetAwaiter().GetResult()
        if ($text.Trim()) { Write-Host $text.Trim() }
        if ($result -eq 124 -or $result -eq 137) {
            Write-Host '[Pruefung] CHECK_TIMEOUT: PostgreSQL-Pruefung hat ihr Zeitlimit erreicht.'
        } elseif (-not $text.Trim()) {
            Write-Host '[Pruefung] CHECK_FAILED: WSL/PC-Host-Pruefumgebung konnte nicht antworten. PC-Host v5 zuerst einrichten.'
        }
    }
} catch {
    $result = 2
    Write-Host ('[Pruefung] CHECK_FAILED bei Schritt: ' + $stage + '. Keine internen Fehlerdetails oder Secrets werden ausgegeben.')
} finally {
    if ($plain) { [Array]::Clear($plain, 0, $plain.Length) }
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    $config = $null
    $packet = $null
    if ($process) { $process.Dispose() }
}
exit $result
