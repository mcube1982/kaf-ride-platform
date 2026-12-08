@echo off
title KAF Platform — Stop All Local Servers
echo Stopping all KAF local server windows...
taskkill /FI "WINDOWTITLE eq KAF Backend API*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq KAF Admin Dashboard*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq KAF Passenger App*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq KAF Rider App*" /T /F >nul 2>&1
echo Done! All KAF local servers have been stopped.
pause
