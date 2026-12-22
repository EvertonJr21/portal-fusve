@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Instalar - Atualizar OCs
set "PY="
py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1 && set "PY=python"
if not defined PY goto sempython
echo Instalando. Leva cerca de 1 minuto...
%PY% -m venv ".venv" || goto erro
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt || goto erro
".venv\Scripts\python.exe" ligacao.py
echo.
echo Instalado. No portal: Compras, Atualizacao pelo MV, botao "Atualizar pelo MV".
echo Se preferir, abra o "3 - Atualizar OCs" desta pasta.
pause
exit /b 0
:sempython
echo Falta o Python 3.10 ou mais novo neste computador.
echo Baixe em https://www.python.org/downloads/ e, na instalacao, marque "Add python.exe to PATH".
echo Depois abra este arquivo de novo.
pause
exit /b 1
:erro
echo.
echo A instalacao falhou. Tire um print desta janela e mande para o Claude.
pause
exit /b 1
