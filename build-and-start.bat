@echo off
title Rupandehi Smart Management - Build and Start
cd /d "%~dp0"

echo ===================================================
echo   Building RSM (Compiling Frontend & Backend)...
echo ===================================================
npm run build

echo.
echo ===================================================
echo   Starting RSM Server on Port 5000...
echo   Open on Secondary Laptop: http://192.168.0.101:5000
echo ===================================================
echo.
npm start
pause
