@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Gravar MV
if not exist ".venv\Scripts\python.exe" (
  echo Abra primeiro o "1 - Instalar".
  pause
  exit /b 1
)
".venv\Scripts\python.exe" gravar_mv.py
echo.
pause
