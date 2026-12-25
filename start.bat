@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)" 2>nul
if errorlevel 1 (
  echo TestFlow requires Node.js 24 or newer. https://nodejs.org/
  pause
  exit /b 1
)
node launch.mjs
if errorlevel 1 pause

