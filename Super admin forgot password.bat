@echo off
title New password for the super admin
cd /d "%~dp0"
echo.
echo  This makes a new password for the super admin of Influencer Hub.
echo  Close the Influencer Hub window first.
echo.
pause
if not exist node_modules (
  echo  Open "Start Influencer Hub" once before you use this.
  pause
  exit /b 1
)
call npx tsx scripts/reset-password.ts %*
pause
