@echo off
chcp 65001 >nul
title Sistema JIP 2027 - Colégio Poliedro
cd /d "%~dp0"

echo ==============================================================
echo   INICIANDO SISTEMA JIP 2027 - COLEGIO POLIEDRO
echo ==============================================================

where node >nul 2>nul
if %errorlevel%==0 (
  echo [OK] Node.js detectado! Iniciando servidor HTTP + WebSocket...
  start "" "http://localhost:8086/index.html"
  node server.js 8086
) else (
  echo [INFO] Node.js nao encontrado. Iniciando servidor nativo PowerShell...
  start "" "http://localhost:8086/index.html"
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8086
)
pause
