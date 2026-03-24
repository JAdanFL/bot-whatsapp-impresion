'use strict';
// ============================================================
//  CONVERTIDOR WORD → PDF
//  Usa LibreOffice para convertir sin dañar el formato
// ============================================================

const { exec } = require('child_process');
const fs       = require('fs-extra');
const path     = require('path');

// Rutas posibles de LibreOffice en Windows
const RUTAS_LIBREOFFICE = [
  'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
  'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
  `C:\\Users\\${process.env.USERNAME}\\AppData\\Local\\LibreOffice\\program\\soffice.exe`,
];

/**
 * Encuentra LibreOffice instalado
 */
async function encontrarLibreOffice() {
  for (const ruta of RUTAS_LIBREOFFICE) {
    if (await fs.pathExists(ruta)) {
      console.log(`✅ LibreOffice encontrado: ${ruta}`);
      return ruta;
    }
  }
  return null;
}

/**
 * Convierte un archivo Word a PDF
 * @param {string} rutaWord  - Ruta del archivo .docx
 * @param {string} carpetaDestino - Carpeta donde guardar el PDF
 * @returns {string|null} - Ruta del PDF generado, o null si falló
 */
async function wordAPDF(rutaWord, carpetaDestino) {
  const libreOfficePath = await encontrarLibreOffice();

  if (!libreOfficePath) {
    console.error('❌ LibreOffice no encontrado.');
    return null;
  }

  // Comando para convertir silenciosamente
  const comando = `"${libreOfficePath}" --headless --convert-to pdf --outdir "${carpetaDestino}" "${rutaWord}"`;

  console.log(`🔄 Convirtiendo Word a PDF: ${rutaWord}`);

  return new Promise((resolve) => {
    exec(comando, { timeout: 30000 }, async (error, stdout, stderr) => {
      if (error) {
        console.error('❌ Error convirtiendo Word:', error.message);
        resolve(null);
        return;
      }

      // LibreOffice genera el PDF con el mismo nombre pero extensión .pdf
      const nombreBase = path.basename(rutaWord, path.extname(rutaWord));
      const rutaPDF    = path.join(carpetaDestino, `${nombreBase}.pdf`);

      if (await fs.pathExists(rutaPDF)) {
        console.log(`✅ PDF generado: ${rutaPDF}`);
        resolve(rutaPDF);
      } else {
        console.error('❌ PDF no encontrado después de convertir');
        resolve(null);
      }
    });
  });
}

module.exports = { wordAPDF, encontrarLibreOffice };
