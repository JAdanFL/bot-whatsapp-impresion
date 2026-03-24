@echo off
title Detener Bot

taskkill /f /im node.exe >nul 2>&1

msg * "✅ Bot detenido correctamente. Para reiniciarlo, abre INICIAR-BOT.bat"
