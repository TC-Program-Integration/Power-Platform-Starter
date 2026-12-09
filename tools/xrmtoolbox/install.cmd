@echo off
rem Starts install.ps1 for this window only, so Windows does not block a downloaded script.
rem Options are passed on: install.cmd -Zip C:\Downloads\FlowsAsCode-1.2.0.zip
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
