@echo off
rem Installs the AquaFlow AutoCAD plugin for the current Windows user.
rem AutoCAD loads it automatically at the next start (all AutoCAD 2013+ versions).
rem Remove it again with:  install-autocad-plugin.cmd /uninstall
setlocal
set "SRC=%~dp0"
set "DEST=%APPDATA%\Autodesk\ApplicationPlugins\AquaFlow.bundle"

if /i "%~1"=="/uninstall" (
  if exist "%DEST%" rmdir /s /q "%DEST%"
  echo AquaFlow AutoCAD plugin removed. Restart AutoCAD.
  exit /b 0
)

for %%F in (PackageContents.xml aquaflow_tools.lsp aquaflow_items.lsp aquaflow_easy.lsp aquaflow_assign.lsp aquaflow_export.lsp) do (
  if not exist "%SRC%%%F" (
    echo Missing %%F next to this script.
    exit /b 1
  )
)
if not exist "%DEST%\Contents" mkdir "%DEST%\Contents"
copy /y "%SRC%PackageContents.xml" "%DEST%\" >nul || exit /b 1
copy /y "%SRC%aquaflow_tools.lsp" "%DEST%\Contents\" >nul || exit /b 1
copy /y "%SRC%aquaflow_items.lsp" "%DEST%\Contents\" >nul || exit /b 1
copy /y "%SRC%aquaflow_easy.lsp" "%DEST%\Contents\" >nul || exit /b 1
copy /y "%SRC%aquaflow_assign.lsp" "%DEST%\Contents\" >nul || exit /b 1
copy /y "%SRC%aquaflow_export.lsp" "%DEST%\Contents\" >nul || exit /b 1
echo AquaFlow AutoCAD plugin installed in:
echo   %DEST%
echo Restart AutoCAD. If it asks about the AquaFlow files, choose Always Load.
echo Then type AF and press ENTER.
exit /b 0
