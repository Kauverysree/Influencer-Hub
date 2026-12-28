@echo off
title Influencer Hub New UI
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js is missing. It is the free program that runs this app.
  echo  The download page opens now. Install the LTS version, then open this file again.
  echo.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
fc /b version.txt ".next\built.txt" >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Getting the app ready. This happens the first time and after an update.
  echo  It needs internet and takes a few minutes. Your data is not touched.
  echo.
  call npm ci
  if errorlevel 1 goto failed
  if exist .next rmdir /s /q .next
  call npm run build
  if errorlevel 1 goto failed
  copy /y version.txt ".next\built.txt" >nul
)
echo.
echo  Influencer Hub is running. Your browser opens in a moment.
echo  Address: http://localhost:3211
echo.
echo  Keep this window open while you use the app. Close it to stop.
echo.
start "" /min cmd /c "timeout /t 5 >nul & start http://localhost:3211"
call npx next start -H 127.0.0.1 -p 3211
echo.
echo  The app has stopped.
pause
exit /b 0
:failed
echo.
echo  Something went wrong. Take a photo of this window and show it to Claude.
pause
exit /b 1
