@echo off
title Rupandehi Smart Management - Build and Start
cd /d "%~dp0"

echo ===================================================
echo   Building RSM (Compiling Frontend & Backend)...
echo ===================================================

:: Ensure MySQL is running
tasklist /fi "imagename eq mysqld.exe" 2>nul | findstr /i "mysqld.exe" >nul
if errorlevel 1 (
    echo Starting local MySQL / MariaDB service...
    if exist "C:\xampp\mysql\bin\mysqld.exe" (
        start "" /b "C:\xampp\mysql\bin\mysqld.exe" --defaults-file="C:\xampp\mysql\bin\my.ini" --standalone
        timeout /t 2 /nobreak >nul
    ) else (
        echo [WARNING] mysqld.exe not detected in active processes.
        echo Please ensure your MySQL database is active on port 3306.
    )
)

npm run build

echo.
echo ===================================================
echo   Starting RSM Server on Port 5000...
echo   Local access:     http://localhost:5000
echo   Secondary laptop: http://192.168.0.101:5000
echo ===================================================
echo.
npm start
pause
