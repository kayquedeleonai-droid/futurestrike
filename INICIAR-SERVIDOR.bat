@echo off
setlocal
cd /d "%~dp0"
title Future Strike - Servidor LAN
chcp 65001 >nul
if exist "runtime\node.exe" (
    "runtime\node.exe" server.js --open
    goto finished
)
where node >nul 2>nul
if errorlevel 1 (
    echo Instale Node.js 22 ou superior pelo site https://nodejs.org/
    echo Ou use a distribuicao portatil completa do Future Strike.
    pause
    exit /b 1
)
if not exist "node_modules\ws\package.json" (
    echo Preparando a biblioteca de rede...
    call npm ci --omit=dev --ignore-scripts --no-audit --no-fund
    if errorlevel 1 (
        pause
        exit /b 1
    )
)
node server.js --open
:finished
if errorlevel 1 pause
