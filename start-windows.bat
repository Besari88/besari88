@echo off
chcp 65001 >nul
title Hegart Media Hub
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js nuk eshte i instaluar.
  echo  Shkarkoje nga https://nodejs.org  ^(versioni LTS^), instaloje dhe hape perseri kete skedar.
  echo.
  start https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo Duke instaluar paketat per here te pare...
  call npm install --omit=dev
  if errorlevel 1 ( pause & exit /b 1 )
)

start "" http://localhost:8080
node server\index.js
pause
