@echo off
rem Starts setup.ps1 for this window only, so Windows does not block a downloaded script.
rem Extra options are passed on: setup.cmd -SkipBrowser
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" %*
pause
