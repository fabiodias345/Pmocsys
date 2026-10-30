@echo off
setlocal
cd /d "%~dp0"
python -c "import pyautogui, PIL, win32gui" 2>nul
if errorlevel 1 (
  echo Instalando dependencias do agente local...
  python -m pip install -r requirements.txt
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
python uel_agent.py
pause
