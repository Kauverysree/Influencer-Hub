@echo off
title Back up Influencer Hub
cd /d "%~dp0"
echo.
echo  Close the Influencer Hub window first, so the copy is complete.
echo.
pause
if not exist data (
  echo  There is no data to back up yet.
  pause
  exit /b 1
)
if not exist backups mkdir backups
powershell -NoProfile -Command "Compress-Archive -Path 'data' -DestinationPath ('backups\influencer-hub-' + (Get-Date -Format 'yyyy-MM-dd-HHmm') + '.zip')"
if errorlevel 1 (
  echo  The backup did not work. Check that the app is closed and try again.
) else (
  echo  Done. The copy is in the backups folder. Keep one on Google Drive or a pen drive too.
)
pause
