@echo off
chcp 65001 >nul
title UbjCommerce - Instalador Full
cd /d "%~dp0"

echo.
echo  ============================================================
echo   UbjCommerce  v1.7.4  -  Instalador Full Windows
echo  ============================================================
echo   Esta pasta: %CD%
echo.

where pwsh >nul 2>&1
if %ERRORLEVEL%==0 (
    pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0INSTALAR.ps1" %*
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0INSTALAR.ps1" %*
)

if errorlevel 1 (
    echo.
    echo [ERRO] Instalacao terminou com falha. Veja as mensagens acima.
    pause
    exit /b 1
)
