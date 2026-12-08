@echo off
setlocal enabledelayedexpansion
title KAF Accra Platform — One-Click Launcher
cd /d "%~dp0"

echo ==============================================================
echo   KAF Motorbike ^& Parcel Delivery Platform (Accra, Ghana)
echo ==============================================================
echo.

REM Detect active Wi-Fi IPv4 (ignores VirtualBox 192.168.56.x and loopback)
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -like '*Wi-Fi*' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1 -ExpandProperty IPAddress)"`) do set "WIFI_IP=%%i"
if "%WIFI_IP%"=="" set "WIFI_IP=localhost"

echo Detected Wi-Fi IP: %WIFI_IP%
echo Starting all 4 KAF servers in separate windows...
echo.

start "KAF Backend API (:4000)" cmd /k "cd /d "%~dp0" && npm.cmd --prefix backend run dev"
timeout /t 2 /nobreak >nul
start "KAF Admin Dashboard (:5173)" cmd /k "cd /d "%~dp0" && npm.cmd --prefix admin-dashboard run dev -- --host"
start "KAF Passenger App (:8081)" cmd /k "cd /d "%~dp0" && set REACT_NATIVE_PACKAGER_HOSTNAME=%WIFI_IP%&& npm.cmd --prefix mobile/passenger-app run start -- --host lan"
start "KAF Rider App (:8082)" cmd /k "cd /d "%~dp0" && set REACT_NATIVE_PACKAGER_HOSTNAME=%WIFI_IP%&& npm.cmd --prefix mobile/rider-app run start -- --host lan"

echo ==============================================================
echo   ALL 4 KAF SERVICES LAUNCHED! Wait ~10 seconds then open:
echo ==============================================================
echo.
echo   ON THIS LAPTOP:
echo     Admin Dashboard : http://localhost:5173
echo     Passenger App   : http://localhost:8081
echo     Rider App       : http://localhost:8082
echo     Backend Health  : http://localhost:4000/health
echo.
echo   ON YOUR IPHONE / ANDROID SAFARI or CHROME (Same Wi-Fi):
echo     Passenger App   : http://%WIFI_IP%:8081
echo     Rider App       : http://%WIFI_IP%:8082
echo     Admin Dashboard : http://%WIFI_IP%:5173
echo.
echo   DEMO ACCOUNTS (Password for all: KafPass123!)
echo     Admin     : admin@kaf.gh       Support : support@kaf.gh
echo     Passenger : 0241111111         Rider   : 0242222222
echo ==============================================================
echo.
echo You can close this summary window; keep the 4 server windows open.
echo To stop all servers at once, double-click STOP-KAF.bat.
pause
