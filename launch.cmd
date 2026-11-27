@echo off
rem One-click launcher for Evolve OS.
rem Starts the app only if it is not already running (it lives in the tray).
tasklist /fi "imagename eq evolve-os.exe" 2>nul | find /i "evolve-os.exe" >nul
if errorlevel 1 (
  start "" "%~dp0out\evolve-os-win32-x64\evolve-os.exe"
)
