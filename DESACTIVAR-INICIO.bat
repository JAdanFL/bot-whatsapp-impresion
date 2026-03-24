@echo off
title Desactivar inicio automatico - Bot de Impresiones
color 0C

echo.
echo  ╔════════════════════════════════════════════╗
echo  ║   🛑   DESACTIVAR INICIO AUTOMATICO        ║
echo  ║   Bot de Impresiones - WhatsApp            ║
echo  ╚════════════════════════════════════════════╝
echo.

set "CARPETA_INICIO=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "ACCESO=%CARPETA_INICIO%\Bot-Impresiones.lnk"

if exist "%ACCESO%" (
    del "%ACCESO%"
    echo  ✅ Inicio automatico DESACTIVADO.
    echo.
    echo  El bot ya NO iniciara al encender el PC.
    echo  Para volver a activarlo: ejecuta ACTIVAR-INICIO-AUTOMATICO.bat
) else (
    echo  ⚠️  El inicio automatico no estaba activado.
)

echo.

:: Tambien detener el bot si esta corriendo
echo  Deteniendo el bot si esta activo...
taskkill /f /im node.exe >nul 2>&1
taskkill /f /im chrome.exe >nul 2>&1

echo  ✅ Bot detenido.
echo.
pause
