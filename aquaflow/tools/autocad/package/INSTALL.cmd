@echo off
title AquaFlow plugin for AutoCAD
if not exist "%~dp0plugin files\install-autocad-plugin.cmd" goto notextracted
call "%~dp0plugin files\install-autocad-plugin.cmd"
if errorlevel 1 goto failed
echo.
echo DONE. You can close this window.
echo.
pause
exit /b 0

:notextracted
echo.
echo The plugin files were not found.
echo Right-click the ZIP file, choose "Extract All", then open the new folder
echo and double-click INSTALL again.
echo.
pause
exit /b 1

:failed
echo.
echo NOT INSTALLED. Close AutoCAD and double-click INSTALL again.
echo.
pause
exit /b 1
