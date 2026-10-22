$ErrorActionPreference = 'Stop'
# This smoke test runs only in the disposable GitHub-hosted Windows VM.
# It installs/repairs the real official WSL MSI; it never imports a distro,
# changes Windows features, reboots, or receives bot configuration.
$report = Join-Path $env:RUNNER_TEMP 'cloudtix-real-wsl-install.jsonl'
. (Join-Path $PSScriptRoot 'enable_wsl.ps1') -Library -ReportPath $report
$fileLogger = ${function:Write-SetupLog}
function Write-SetupLog([string]$Message) {
    & $fileLogger $Message
    Write-Host $Message
}
try {
    $code = Install-SetupWSL
    if ($code -ne 0) { throw ('Real Microsoft-WSL installer returned ' + $code + '; a non-rebooting smoke test requires 0.') }
    $probe = Get-SetupWSL
    if ($probe.Code -ne 0 -or $probe.TimedOut) { throw ('Installed WSL verification failed: ' + $probe.Output) }
    Write-Output ('Real Microsoft MSI installation and wsl --version passed: ' + $probe.Output)
} catch {
    # Structured annotations remain readable through the GitHub API even if
    # hosted-runner cleanup delays the bulk log archive.
    $detail = $_.Exception.Message
    if (Test-Path -LiteralPath $report) {
        $detail += "`n" + ((Get-Content -LiteralPath $report | ForEach-Object { ($_ | ConvertFrom-Json).message }) -join "`n")
    }
    if ($detail.Length -gt 50000) { $detail = $detail.Substring(0,50000) }
    $detail = $detail.Replace('%','%25').Replace("`r",'%0D').Replace("`n",'%0A')
    Write-Host ('::error title=Real WSL installation::' + $detail)
    throw
} finally {
    if (Test-Path -LiteralPath $report) { Get-Content -LiteralPath $report }
}
