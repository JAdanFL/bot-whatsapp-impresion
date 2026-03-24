// ============================================================
//  MANEJADOR DE ARCHIVOS PDF
//  Descarga, guarda y analiza PDFs recibidos por WhatsApp
// ============================================================

const fs     = require('fs-extra');
const path   = require('path');
const pdf    = require('pdf-parse');
const config = require('../config');

/**
 * Asegura que la carpeta de pedidos exista
 */
async function inicializarCarpeta() {
  await fs.ensureDir(config.PEDIDOS_DIR);
  console.log(`📁 Carpeta de pedidos lista: ${config.PEDIDOS_DIR}`);
}

/**
 * Descarga y guarda el PDF enviado por el cliente
 * @param {object} media - Objeto multimedia de whatsapp-web.js
 * @param {string} clienteId - Número del cliente
 * @returns {{ rutaArchivo, nombreArchivo }}
 */
async function guardarPDF(media, clienteId) {
  await fs.ensureDir(config.PEDIDOS_DIR);

  // Nombre único para el archivo: fecha_numero.pdf
  const timestamp   = new Date().toISOString().replace(/[:.]/g, '-');
  const numeroLimpio = clienteId.replace('@c.us', '').replace(/[^0-9]/g, '');
  const nombreArchivo = `pedido_${numeroLimpio}_${timestamp}.pdf`;
  const rutaArchivo   = path.join(config.PEDIDOS_DIR, nombreArchivo);

  // El media llega en base64, lo decodificamos y guardamos
  const buffer = Buffer.from(media.data, 'base64');
  await fs.writeFile(rutaArchivo, buffer);

  console.log(`✅ PDF guardado: ${rutaArchivo}`);
  return { rutaArchivo, nombreArchivo };
}

/**
 * Cuenta el número de páginas de un PDF
 * @param {string} rutaArchivo - Ruta al PDF
 * @returns {number} - Número de páginas
 */
async function contarPaginas(rutaArchivo) {
  try {
    const dataBuffer = await fs.readFile(rutaArchivo);
    const data = await pdf(dataBuffer);
    const paginas = data.numpages;
    console.log(`📄 Páginas detectadas: ${paginas}`);
    return paginas;
  } catch (error) {
    console.error('❌ Error leyendo PDF:', error.message);
    // Si falla la lectura, intentamos contar por tamaño aproximado
    // (fallback: asumir 1 página)
    return 1;
  }
}

/**
 * Calcula el total del pedido
 * @param {number} paginas
 * @param {number} copias
 * @param {string} tipo - 'bn' | 'color'
 * @returns {number} total
 */
function calcularTotal(paginas, copias, tipo) {
  const precio = tipo === 'color' ? config.PRECIO_COLOR : config.PRECIO_BN;
  return paginas * copias * precio;
}

/**
 * Formatea el total como moneda legible
 */
function formatearPrecio(valor) {
  return valor.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

module.exports = {
  inicializarCarpeta,
  guardarPDF,
  contarPaginas,
  calcularTotal,
  formatearPrecio,
};
