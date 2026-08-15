@echo off
title Event Overseer - Local Database Server
echo =======================================================
echo     STARTING EVENT REGISTRATION SYSTEM (SQL BACKEND)   
echo =======================================================
echo.
echo [1/2] Launching default browser to http://localhost:3000...
start http://localhost:3000
echo.
echo [2/2] Booting Express + SQLite server...
cd /d "C:\Users\narma\OneDrive\Desktop\College\Projects\event-registration"
npm start
pause
