@echo off
rem One-click launcher: installs what is missing, starts the backend (port 8000) and
rem the web app (port 3000) in their own windows, then opens the app in the browser.
rem   start.cmd          use the model configured in backend\.env
rem   start.cmd mock     answer from the synthetic dataset instead
setlocal
set "PATH=%SystemRoot%\System32;%SystemRoot%\System32\WindowsPowerShell\v1.0;%PATH%"
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo Creating Python environment...
    python -m venv .venv || goto :fail
    ".venv\Scripts\python.exe" -m pip install --upgrade pip
    ".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt || goto :fail
)

set "MOCKFLAG="
if /i "%~1"=="mock" set "MOCKFLAG=-Mock"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-dev.ps1" %MOCKFLAG% || goto :fail

echo Waiting for the web app to come up...
powershell -NoProfile -Command "$deadline=(Get-Date).AddSeconds(120); while((Get-Date) -lt $deadline){ try { Invoke-WebRequest http://localhost:3000 -UseBasicParsing -TimeoutSec 5 | Out-Null; exit 0 } catch { if ($_.Exception.Response) { exit 0 }; Start-Sleep 2 } }; exit 1"
if errorlevel 1 echo Web app did not answer within 2 minutes; opening the browser anyway.
start "" http://localhost:3000
exit /b 0

:fail
echo Startup failed. See the messages above.
pause
exit /b 1
