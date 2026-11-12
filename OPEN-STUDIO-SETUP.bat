@echo off
cd /d "%~dp0"
title Studio Visual Setup
echo ===================================================
echo   STARTING VISUAL WEBSITE SETUP...
echo   (Keep this window open while editing your site)
echo ===================================================
if not exist "node_modules\" (
  echo First-time setup on this PC: preparing engine files...
  call npm install
)
call npx vite --open "/#setup"
pause
