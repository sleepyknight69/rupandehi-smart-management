@echo off
title Rupandehi Smart Management (RSM)
cd /d "%~dp0"

echo ===================================================
echo   Rupandehi Smart Management (RSM)
echo   New Rupandehi Books and Stationers
echo ===================================================
echo.

:: Get local Wi-Fi IP address
for /f "tokens=4" %%a in ('route print ^| findstr 0.0.0.0.*192.168 2^>nul') do (
    set LOCAL_IP=%%a
)

echo Starting RSM Server...
if defined LOCAL_IP (
    echo Local access:    http://localhost:5000
    echo Secondary laptop: http://%LOCAL_IP%:5000
) else (
    echo Local access:    http://localhost:5000
    echo Secondary laptop: http://192.168.0.101:5000
)
echo.
echo (Press Ctrl+C to stop the server anytime)
echo ===================================================
echo.

npm start
pause
