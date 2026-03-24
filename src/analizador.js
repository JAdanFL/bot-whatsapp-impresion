'use strict';
// ============================================================
//  ANALIZADOR DE NIVEL DE TINTA EN PDFs
//  Solo marca 'alto' cuando hay ilustraciones/gráficos grandes
//  Texto con imágenes pequeñas = 'bajo' ($500)
// ============================================================

const fs = require('fs-extra');

async function analizarNivelTinta(rutaPDF) {
  try {
    const pdf    = require('pdf-parse');
    const buffer = await fs.readFile(rutaPDF);
    const data   = await pdf(buffer);

    const paginas       = data.numpages || 1;
    const textoExtraido = (data.text || '').trim();
    const statFile      = await fs.stat(rutaPDF);
    const tamanoKB      = statFile.size / 1024;

    const kbPorPagina    = tamanoKB / paginas;
    const charsPorPagina = textoExtraido.length / paginas;

    // Ratio texto/tamaño:
    // Alto ratio = mucho texto por KB = documento de texto normal → bajo
    // Bajo ratio  = poco texto por KB = imágenes dominan → posible alto
    const ratioTexto = charsPorPagina / Math.max(kbPorPagina, 1);

    let nivel = 'bajo';

    // Solo marca ALTO cuando el PDF es MUY pesado con MUY poco texto
    // Esto indica ilustraciones grandes, diseños o gráficos complejos
    // Umbral conservador para no cobrar de más al cliente
    if (kbPorPagina > 800 && ratioTexto < 2) {
      // PDF extremadamente pesado con casi nada de texto → ilustraciones grandes
      nivel = 'alto';
    } else if (kbPorPagina > 1200) {
      // PDF enorme independientemente del texto → seguro alto
      nivel = 'alto';
    } else {
      // Todo lo demás: texto solo, texto+imágenes pequeñas, formularios → bajo
      nivel = 'bajo';
    }

    console.log(
      `🔍 PDF: ${kbPorPagina.toFixed(0)}KB/pág | ` +
      `${charsPorPagina.toFixed(0)} chars/pág | ` +
      `ratio: ${ratioTexto.toFixed(1)} → Tinta: ${nivel}`
    );

    return nivel;

  } catch (err) {
    console.error('Error analizando tinta:', err.message);
    return 'bajo'; // Por defecto bajo para no cobrar de más
  }
}

module.exports = { analizarNivelTinta };
