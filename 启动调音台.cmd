@echo off
setlocal
cd /d "%~dp0"
set "PY=.venv\Scripts\python.exe"
if not exist "%PY%" (
    set "RUNTIME=%APPDATA%\uv\python\cpython-3.12.12-windows-x86_64-none\python.exe"
    call :create
    if errorlevel 1 goto failed
)
where ffmpeg >nul 2>&1 || set "PATH=%PATH%;%USERPROFILE%\tools\ffmpeg\bin"
where ffmpeg >nul 2>&1 || goto missing
where ffprobe >nul 2>&1 || goto missing
"%PY%" -c "import importlib.util as u;assert all(u.find_spec(k) for k in 'flask numpy scipy soundfile torch torchaudio demucs'.split())" >nul 2>&1
if errorlevel 1 (
    "%PY%" -m pip install --timeout 120 -r requirements.txt
    if errorlevel 1 goto failed
)
echo Starting Sound Desk... Keep this window open.
"%PY%" server.py
if errorlevel 1 goto failed
exit /b 0
:create
if exist "%RUNTIME%" (
    "%RUNTIME%" -m venv .venv
) else (
    py -3.12 -m venv .venv
)
exit /b %errorlevel%
:missing
echo FFmpeg and FFprobe are required.
:failed
echo Could not start. See README.md for setup.
pause
exit /b 1
