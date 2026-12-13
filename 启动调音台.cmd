@echo off
setlocal
cd /d "%~dp0"
set "PY=.venv\Scripts\python.exe"
where ffmpeg >nul 2>&1 || set "PATH=%PATH%;%USERPROFILE%\tools\ffmpeg\bin"
where ffmpeg >nul 2>&1 || goto missing
where ffprobe >nul 2>&1 || goto missing
if not exist "%PY%" (
    call :create
    if errorlevel 1 goto failed
)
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
py -3.12 -V >nul 2>&1
if not errorlevel 1 (
    py -3.12 -m venv .venv
    exit /b
)
for /d %%D in ("%APPDATA%\uv\python\cpython-3.12*-windows-x86_64-none") do (
    if exist "%%~fD\python.exe" (
        "%%~fD\python.exe" -m venv .venv
        exit /b
    )
)
echo Install Python 3.12 x64 with the Windows launcher.
exit /b 1
:missing
echo FFmpeg and FFprobe are required.
:failed
echo Could not start. See README.md for setup.
pause
exit /b 1
