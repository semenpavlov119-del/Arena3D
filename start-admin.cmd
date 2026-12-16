@echo off
cd /d "%~dp0"
node admin-server.cjs
if errorlevel 1 pause
