@echo off
setlocal
echo CloudTIX Aiven-Pruefung - benoetigt die gespeicherte Konfiguration von PC-Host v5.
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0CloudTIX-Aiven-Pruefung.ps1"
echo.
echo Bitte nur die Zeilen [Ziel] und [Pruefung] weitergeben, niemals den ENV-Block.
pause
