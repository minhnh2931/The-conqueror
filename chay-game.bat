@echo off
chcp 65001 >nul
rem Bật máy chủ web cục bộ cho SkyRisk 3D rồi mở trình duyệt.
rem (Mở file HTML bằng cách bấm đúp sẽ bị trình duyệt chặn tải model 3D.)
cd /d "%~dp0"
set PORT=8765
set PAGE=%1
if "%PAGE%"=="" set PAGE=troops-preview.html

where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%/%PAGE%"
  echo Dang chay may chu tai http://localhost:%PORT%/  - dong cua so nay de tat.
  echo   Xem truoc quan:  http://localhost:%PORT%/troops-preview.html
  echo   Vao game:        http://localhost:%PORT%/index.html
  python -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)
where npx >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%/%PAGE%"
  npx --yes http-server -p %PORT% -a 127.0.0.1 -c-1
  goto :eof
)
echo Khong tim thay Python hoac Node.js. Hay cai Python tu https://www.python.org roi chay lai.
pause
