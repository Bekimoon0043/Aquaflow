@echo off
rem Starts the backend and the Vite dev frontend in two separate console windows.
setlocal
cd /d "%~dp0"
start "AquaFlow backend" cmd /k call "%~dp0start-backend.cmd"
start "AquaFlow frontend" cmd /k call "%~dp0start-frontend.cmd"
echo Backend:  http://127.0.0.1:8000/api/health
echo Frontend: http://localhost:3000  (Vite prints another port if 3000 is busy)
endlocal
