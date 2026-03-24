'use strict';

const fs = require('fs');

/**
 * Cuenta el número de páginas de un PDF leyendo su estructura binaria.
 * Usa pdf-parse como método principal, con fallback a lectura de buffer.
 */

async function contarPaginas(filePath) {
  // Método 1: pdf-parse (más confiable)
  try {
    const pdfParse = require('pdf-parse');
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    if (data.numpages && data.numpages > 0) {
      return data.numpages;
    }
  } catch (e) {
    // Fallback al método 2
  }

  // Método 2: Leer el buffer del PDF y buscar /Count
  try {
    const buffer = fs.readFileSync(filePath, 'utf-8', { encoding: 'binary' });
    const matches = buffer.match(/\/Count\s+(\d+)/g);
    if (matches && matches.length > 0) {
      // Tomar el valor más alto encontrado (suele ser el total real)
      const counts = matches.map(m => parseInt(m.match(/\d+/)[0], 10));
      return Math.max(...counts);
    }
  } catch (e) {
    // Fallback al método 3
  }

  // Método 3: Contar ocurrencias de "Page" en el PDF
  try {
    const content = fs.readFileSync(filePath).toString('binary');
    const pageMatches = content.match(/\/Type\s*\/Page[^s]/g);
    if (pageMatches) return pageMatches.length;
  } catch (e) {
    // ignorar
  }

  // Si ningún método funciona, retornar 1 como mínimo
  return 1;
}

/**
 * Valida que el archivo sea un PDF real verificando su firma
 */
function esPdfValido(filePath) {
  try {
    const buffer = fs.readFileSync(filePath);
    const header = buffer.slice(0, 4).toString('ascii');
    return header === '%PDF';
  } catch {
    return false;
  }
}

/**
 * Obtiene el tamaño del archivo en KB
 */
function obtenerTamano(filePath) {
  try {
    const stats = fs.statSync(filePath);
    return (stats.size / 1024).toFixed(2);
  } catch {
    return 0;
  }
}

module.exports = { contarPaginas, esPdfValido, obtenerTamano };
