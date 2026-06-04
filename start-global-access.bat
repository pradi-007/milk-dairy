@echo off
title Milk Dairy Production - Global Access Launcher
echo ==============================================================
echo  MILK DAIRY PRODUCTION MANAGEMENT SYSTEM - GLOBAL ACCESS
echo ==============================================================
echo.
echo 1. Starting backend local server on Port 3000...
start cmd /k "node server.js"
echo.
echo 2. Waiting for server to initialize...
timeout /t 4 /nobreak > nul
echo.
echo ==============================================================
echo  CREATING SECURE INTERNET TUNNEL (GLOBAL ACCESS URL)
echo ==============================================================
echo  A public HTTPS link will be generated in the console.
echo  Share that link with your neighbor or open it on any mobile
echo  phone anywhere in the world (uses 4G/5G/different Wi-Fi).
echo ==============================================================
echo.
ssh -R 80:localhost:3000 a.pinggy.io
pause
