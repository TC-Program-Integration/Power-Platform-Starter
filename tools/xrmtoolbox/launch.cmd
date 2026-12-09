@echo off
rem Launches XrmToolBox after updating the team's plugins.
rem Options are passed through (e.g., launch.cmd -Force).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch.ps1" %*
if %ERRORLEVEL% NEQ 0 pause
