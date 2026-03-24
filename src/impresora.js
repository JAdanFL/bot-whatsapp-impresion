'use strict';
// ============================================================
//  MÓDULO DE IMPRESIÓN
//  1. Convierte el PDF a tamaño carta con Ghostscript
//  2. Imprime con SumatraPDF en B/N o color
// ============================================================

const { exec } = require('child_process');
const fs       = require('fs-extra');
const path     = require('path');
const config   = require('../config');

// ── Rutas de SumatraPDF ───────────────────────────────────────
const RUTAS_SUMATRA = [
  `C:\\Users\\${process.env.USERNAME}\\AppData\\Local\\SumatraPDF\\SumatraPDF.exe`,
  'C:\\Program Files\\SumatraPDF\\SumatraPDF.exe',
  'C:\\Program Files (x86)\\SumatraPDF\\SumatraPDF.exe',
];

// ── Rutas de Ghostscript ──────────────────────────────────────
const RUTAS_GS = [
  'C:\\Program Files\\gs\\gs10.07.0\\bin\\gswin64c.exe',
  'C:\\Program Files\\gs\\gs10.06.0\\bin\\gswin64c.exe',
  'C:\\Program Files\\gs\\gs10.05.0\\bin\\gswin64c.exe',
  'C:\\Program Files\\gs\\gs10.04.0\\bin\\gswin64c.exe',
  'C:\\Program Files (x86)\\gs\\gs10.07.0\\bin\\gswin64c.exe',
];

async function encontrarSumatra() {
  for (const ruta of RUTAS_SUMATRA) {
    if (await fs.pathExists(ruta)) return ruta;
  }
  return null;
}

async function encontrarGhostscript() {
  // Buscar cualquier versión instalada
  for (const ruta of RUTAS_GS) {
    if (await fs.pathExists(ruta)) {
      console.log(`✅ Ghostscript encontrado: ${ruta}`);
      return ruta;
    }
  }
  // Buscar dinámicamente en C:\Program Files\gs\
  try {
    const gsDir = 'C:\\Program Files\\gs';
    if (await fs.pathExists(gsDir)) {
      const versiones = await fs.readdir(gsDir);
      for (const v of versiones.reverse()) {
        const ruta = path.join(gsDir, v, 'bin', 'gswin64c.exe');
        if (await fs.pathExists(ruta)) {
          console.log(`✅ Ghostscript encontrado: ${ruta}`);
          return ruta;
        }
      }
    }
  } catch (e) {}
  return null;
}

/**
 * Convierte un PDF a tamaño carta (Letter) usando Ghostscript
 * Centra el contenido correctamente
 */
async function convertirACarta(rutaPDF) {
  const gsPath = await encontrarGhostscript();
  if (!gsPath) {
    console.log('⚠️  Ghostscript no encontrado, usando PDF original');
    return rutaPDF;
  }

  const dir       = path.dirname(rutaPDF);
  const nombre    = path.basename(rutaPDF, '.pdf');
  const rutaSalida = path.join(dir, `${nombre}_carta.pdf`);

  // Comando Ghostscript para convertir a carta centrado
  // -dPDFFitPage centra el contenido en la hoja
  // -sPAPERSIZE=letter fuerza tamaño carta
  const comando = `"${gsPath}" -dBATCH -dNOPAUSE -dQUIET -sDEVICE=pdfwrite -sPAPERSIZE=letter -dFIXEDMEDIA -dPDFFitPage -dCompatibilityLevel=1.4 -sOutputFile="${rutaSalida}" "${rutaPDF}"`;

  console.log(`📐 Convirtiendo PDF a tamaño carta...`);

  return new Promise((resolve) => {
    exec(comando, { timeout: 30000 }, async (error) => {
      if (error || !await fs.pathExists(rutaSalida)) {
        console.error('⚠️  Error convirtiendo a carta, usando PDF original:', error?.message);
        resolve(rutaPDF);
      } else {
        console.log(`✅ PDF convertido a carta: ${rutaSalida}`);
        resolve(rutaSalida);
      }
    });
  });
}

/**
 * Imprime el PDF con configuración correcta
 */
async function imprimirPDF(sesion) {
  if (!config.IMPRIMIR_AUTOMATICO) {
    console.log('⚠️  Impresión automática desactivada');
    return false;
  }

  if (!sesion.pdfRuta || !await fs.pathExists(sesion.pdfRuta)) {
    console.error(`❌ Archivo no encontrado: ${sesion.pdfRuta}`);
    return false;
  }

  const sumatraPath = await encontrarSumatra();
  if (!sumatraPath) {
    console.error('❌ SumatraPDF no encontrado.');
    return false;
  }

  // Paso 1: Convertir a carta con Ghostscript
  const rutaCarta = await convertirACarta(sesion.pdfRuta);

  // Paso 2: Configurar impresión
  const copias       = sesion.copias || 1;
  const esBN         = sesion.tipoPrint === 'BN' || sesion.tipoPrint === 'bn';
  const duplexMode   = sesion.dobleCara ? 'duplexlong' : 'simplex';
  const colorSetting = esBN ? 'monochrome' : 'color';
  const copiasSetting = copias > 1 ? `${copias}x,` : '';
  const printSettings = `${copiasSetting}fit,paper=letter,${colorSetting},${duplexMode}`;
  const impresora     = config.NOMBRE_IMPRESORA;

  console.log(`    Doble cara: ${sesion.dobleCara ? 'Sí (borde largo)' : 'No'}`);

  const comando = `"${sumatraPath}" -print-to "${impresora}" -print-settings "${printSettings}" "${rutaCarta}"`;

  console.log(`🖨️  Imprimiendo:`);
  console.log(`    Archivo:   ${rutaCarta}`);
  console.log(`    Impresora: ${impresora}`);
  console.log(`    Copias:    ${copias}`);
  console.log(`    Color:     ${colorSetting}`);

  return new Promise((resolve) => {
    exec(comando, { timeout: 30000 }, (error) => {
      if (error) {
        console.error('❌ Error imprimiendo:', error.message);
        // Respaldo: abrir con diálogo
        exec(`"${sumatraPath}" -print-dialog "${rutaCarta}"`, () => resolve(false));
      } else {
        console.log('✅ PDF enviado a imprimir correctamente');
        resolve(true);
      }
    });
  });
}

async function listarImpresoras() {
  return new Promise((resolve) => {
    exec('wmic printer get name', (error, stdout) => {
      if (error) { resolve([]); return; }
      const impresoras = stdout.split('\n').map(l => l.trim()).filter(l => l && l !== 'Name');
      console.log('\n🖨️  Impresoras disponibles:');
      impresoras.forEach(imp => console.log(`   • ${imp}`));
      resolve(impresoras);
    });
  });
}

module.exports = { imprimirPDF, listarImpresoras };
