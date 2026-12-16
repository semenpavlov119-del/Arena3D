@echo off
cd /d "%~dp0"
set "PORT=8080"
echo PC: http://localhost:%PORT%/
powershell -NoProfile -Command "Get-NetAdapter -Physical | Where-Object Status -eq Up | Get-NetIPAddress -AddressFamily IPv4 | ForEach-Object { Write-Host ('Wi-Fi / LAN: http://' + $_.IPAddress + ':%PORT%/') }"
py -3 arena_server.py
if errorlevel 1 pause
