@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Atualizar OCs
if not exist ".venv\Scripts\python.exe" (
  echo Abra primeiro o "1 - Instalar".
  pause
  exit /b 1
)
".venv\Scripts\python.exe" atualizar_ocs.py
echo.
pause
