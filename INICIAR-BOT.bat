@echo off
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
    msg * "Node.js no instalado. Ve a nodejs.org"
    exit /b
)

if not exist "node_modules" (
    start /wait cmd /c "npm install"
)

powershell -WindowStyle Hidden -Command "Start-Process -FilePath 'node' -ArgumentList 'index.js --no-sandbox' -WorkingDirectory '%~dp0' -WindowStyle Hidden"
