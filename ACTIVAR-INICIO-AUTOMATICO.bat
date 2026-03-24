@echo off
title Instalador - Bot de Impresiones
color 0A

echo.
echo  ╔════════════════════════════════════════════╗
echo  ║   ⚙️   INSTALADOR DE INICIO AUTOMÁTICO     ║
echo  ║   Bot de Impresiones - WhatsApp            ║
echo  ╚════════════════════════════════════════════╝
echo.
echo  Este programa configura el bot para que inicie
echo  automaticamente cada vez que enciendas el PC.
echo.
echo  Presiona cualquier tecla para continuar...
pause >nul

:: Obtener la ruta actual del proyecto
set "RUTA_PROYECTO=%~dp0"
set "RUTA_BAT=%RUTA_PROYECTO%INICIAR-BOT.bat"

:: Verificar que existe el archivo del bot
if not exist "%RUTA_BAT%" (
    echo.
    echo  ERROR: No se encontro INICIAR-BOT.bat en esta carpeta.
    echo  Asegurate de ejecutar este instalador desde la carpeta del proyecto.
    pause
    exit /b
)

:: Crear acceso directo en la carpeta de inicio de Windows
set "CARPETA_INICIO=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"

:: Crear un VBScript temporal para hacer el acceso directo
set "SCRIPT_TEMP=%TEMP%\crear_acceso.vbs"

echo Set oWS = WScript.CreateObject("WScript.Shell") > "%SCRIPT_TEMP%"
echo sLinkFile = "%CARPETA_INICIO%\Bot-Impresiones.lnk" >> "%SCRIPT_TEMP%"
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> "%SCRIPT_TEMP%"
echo oLink.TargetPath = "%RUTA_BAT%" >> "%SCRIPT_TEMP%"
echo oLink.WorkingDirectory = "%RUTA_PROYECTO%" >> "%SCRIPT_TEMP%"
echo oLink.WindowStyle = 1 >> "%SCRIPT_TEMP%"
echo oLink.Description = "Bot de Impresiones WhatsApp" >> "%SCRIPT_TEMP%"
echo oLink.Save >> "%SCRIPT_TEMP%"

cscript //nologo "%SCRIPT_TEMP%"
del "%SCRIPT_TEMP%"

if exist "%CARPETA_INICIO%\Bot-Impresiones.lnk" (
    echo.
    echo  ✅ INSTALACION EXITOSA
    echo.
    echo  El bot ahora iniciara automaticamente
    echo  cada vez que enciendas el PC.
    echo.
    echo  Para DESACTIVARLO: ejecuta DESACTIVAR-INICIO.bat
    echo.
) else (
    echo.
    echo  ERROR: No se pudo crear el acceso directo.
    echo  Intenta ejecutar este archivo como Administrador.
    echo  (Clic derecho - Ejecutar como administrador)
    echo.
)

pause
