@echo off
rem Starts the AquaFlow backend the same way the packaged engine runs: production mode
rem (no auto-reload), bound to 127.0.0.1:8000. For development auto-reload set
rem AQUAFLOW_DEV=1 first. To serve other machines set AQUAFLOW_HOST and AQUAFLOW_API_TOKEN
rem (see README "Security model"). AQUAFLOW_LICENSE_SECRET must be set (see docs/guides/LICENSE-ADMIN.md).
setlocal
cd /d "%~dp0backend"
if exist ".venv\Scripts\python.exe" (
  call ".venv\Scripts\python.exe" main.py
) else (
  py main.py
)
endlocal
