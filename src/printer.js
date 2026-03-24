'use strict';

const { exec } = require('child_process');
const path = require('path');
const os = require('os');
const { log } = require('./logger');
const config = require('../config');

/**
 * Envía un PDF a la impresora local.
 * Compatible con Windows, macOS y Linux.
 */
async function imprimir(filePath, opciones = {}) {
  const { copies = 1, color = false, printer: printerName = config.IMPRESORA } = opciones;

  if (!config.IMPRIMIR_AUTOMATICO) {
    log('Impresión automática desactivada en config');
    return false;
  }

  const platform = os.platform();

  try {
    if (platform === 'win32') {
      return await imprimirWindows(filePath, copies, color, printerName);
    } else if (platform === 'darwin') {
      return await imprimirMac(filePath, copies, color, printerName);
    } else {
      return await imprimirLinux(filePath, copies, color, printerName);
    }
  } catch (error) {
    log(`Error al imprimir: ${error.message}`, 'ERROR');
    return false;
  }
}

// ── Windows ──────────────────────────────────────────────────────────────────
function imprimirWindows(filePath, copies, color, printerName) {
  return new Promise((resolve) => {
    // Usando Sumatra PDF (recomendado) o Adobe Reader
    let cmd = '';

    // Intentar con Sumatra PDF primero
    const sumatraPath = `"C:\\Program Files\\SumatraPDF\\SumatraPDF.exe"`;
    const printerArg = printerName ? `-print-to "${printerName}"` : '-print-to-default';
    const settings = color ? 'color' : 'monochrome';
    const copiesArg = copies > 1 ? `-print-settings "${copies}x,${settings}"` : `-print-settings "${settings}"`;

    cmd = `${sumatraPath} -silent ${printerArg} ${copiesArg} "${filePath}"`;

    // Alternativa: usar PowerShell con Adobe Reader
    // cmd = `powershell -command "Start-Process -FilePath '${filePath}' -Verb PrintTo -ArgumentList '${printerName}'"`;

    exec(cmd, (error) => {
      if (error) {
        log(`Intentando método alternativo de impresión Windows: ${error.message}`, 'WARN');
        // Fallback: abrir con visor por defecto y mandar a impresión
        const fallback = `powershell -command "& {Add-Type -AssemblyName System.Drawing; $pd = New-Object System.Drawing.Printing.PrintDocument; $pd.Print()}"`;
        exec(`rundll32 printui.dll,PrintUIEntry /y /n "${printerName || ''}"`, () => {});
        resolve(false);
        return;
      }
      log(`Impresión enviada (Windows): ${filePath}`);
      resolve(true);
    });
  });
}

// ── macOS ────────────────────────────────────────────────────────────────────
function imprimirMac(filePath, copies, color, printerName) {
  return new Promise((resolve) => {
    const printerArg = printerName ? `-d "${printerName}"` : '';
    const colorArg = color ? '' : '-o ColorModel=Gray';
    const copiesArg = copies > 1 ? `-#${copies}` : '';

    const cmd = `lp ${printerArg} ${copiesArg} ${colorArg} "${filePath}"`;

    exec(cmd, (error, stdout, stderr) => {
      if (error) {
        log(`Error impresión Mac: ${error.message}`, 'ERROR');
        resolve(false);
        return;
      }
      log(`Impresión enviada (macOS): ${filePath} | ${stdout.trim()}`);
      resolve(true);
    });
  });
}

// ── Linux ────────────────────────────────────────────────────────────────────
function imprimirLinux(filePath, copies, color, printerName) {
  return new Promise((resolve) => {
    const printerArg = printerName ? `-d ${printerName}` : '';
    const colorArg = color ? '-o ColorModel=RGB' : '-o ColorModel=Gray';
    const copiesArg = copies > 1 ? `-n ${copies}` : '';

    // Método 1: CUPS (lp)
    const cmd = `lp ${printerArg} ${copiesArg} ${colorArg} "${filePath}"`;

    exec(cmd, (error, stdout, stderr) => {
      if (error) {
        log(`Error impresión Linux (lp): ${error.message}`, 'ERROR');
        // Método 2: lpr
        const fallback = `lpr ${printerArg ? `-P ${printerName}` : ''} -#${copies} "${filePath}"`;
        exec(fallback, (err2) => {
          if (err2) {
            log(`Error impresión Linux (lpr): ${err2.message}`, 'ERROR');
            resolve(false);
          } else {
            log(`Impresión enviada (Linux/lpr): ${filePath}`);
            resolve(true);
          }
        });
        return;
      }
      log(`Impresión enviada (Linux/lp): ${filePath} | ${stdout.trim()}`);
      resolve(true);
    });
  });
}

/**
 * Lista las impresoras disponibles en el sistema
 */
async function listarImpresoras() {
  const platform = os.platform();
  return new Promise((resolve) => {
    let cmd = platform === 'win32'
      ? 'powershell "Get-Printer | Select-Object Name | Format-List"'
      : 'lpstat -p -d 2>/dev/null || lpstat -a 2>/dev/null';

    exec(cmd, (error, stdout) => {
      if (error) { resolve([]); return; }
      resolve(stdout.trim().split('\n').filter(Boolean));
    });
  });
}

module.exports = { imprimir, listarImpresoras };
