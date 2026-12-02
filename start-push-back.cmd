@echo off
rem Push Back at the fair: start the live game offline and open it full screen.
rem Double-click this file (or the "Push Back" shortcut on the desktop). Close the
rem minimized "Push Back server" window to stop the game.
cd /d "%~dp0"
set HF_HUB_OFFLINE=1
set HF_HUB_DISABLE_SYMLINKS_WARNING=1

echo Building the interface...
call npm --prefix web run build --silent
if errorlevel 1 (
  echo The interface did not build. Ask for help before the fair.
  pause
  exit /b 1
)

echo Starting the model server (this takes about 20 seconds)...
start "Push Back server" /min cmd /k uv run python -m pushback serve

:wait
"%SystemRoot%\System32\PING.EXE" -n 3 127.0.0.1 >nul
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/api/health -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 goto wait

start "" msedge --new-window --start-fullscreen http://127.0.0.1:8000
