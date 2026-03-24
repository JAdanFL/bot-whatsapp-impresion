'use strict';
// ============================================================
//  CATÁLOGO DE PRODUCTOS
//  Envía fotos de productos cuando el cliente las pide
// ============================================================

const fs     = require('fs-extra');
const path   = require('path');
const config = require('../config');

// Carpeta donde están las fotos del catálogo
const CARPETA_CATALOGO = path.join(__dirname, '..', 'catalogo');

/**
 * Envía la foto de un producto al cliente
 * @param {object} msg    - Mensaje de whatsapp-web.js
 * @param {string} producto - Clave del producto en config.CATALOGO
 */
async function enviarFotoProducto(msg, producto) {
  try {
    const nombreArchivo = config.CATALOGO[producto];
    if (!nombreArchivo) return false;

    const rutaFoto = path.join(CARPETA_CATALOGO, nombreArchivo);
    if (!await fs.pathExists(rutaFoto)) {
      console.log(`⚠️ Foto no encontrada: ${rutaFoto}`);
      return false;
    }

    const { MessageMedia } = require('whatsapp-web.js');
    const media = MessageMedia.fromFilePath(rutaFoto);
    await msg.reply(media);
    return true;

  } catch (err) {
    console.error('Error enviando foto:', err.message);
    return false;
  }
}

/**
 * Detecta si el cliente está pidiendo ver fotos de algún producto
 */
function detectarPedidoFoto(texto) {
  const t = texto.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  const patrones = [
    { regex: /llaverolibro|llavero.*libro|libro.*llavero/, producto: 'llaverolibro' },
    { regex: /llavero/,                           producto: 'llavero' },
    { regex: /taza|mug/,                          producto: 'taza' },
    { regex: /camiseta|camisa/,                   producto: 'camiseta' },
    { regex: /tarjeta.*(amor|dedicatoria)|dedicatoria/, producto: 'tarjeta_amor' },
    { regex: /tarjeta.*(presentacion|corporativa|negocio|empresa)/, producto: 'tarjeta_presentacion' },
    { regex: /laminacion|laminar|plastif/,        producto: 'laminacion' },
  ];

  const esPedidoFoto = t.match(
    /ver|muestra|como.*(se ve|son|queda)|ejemplo|foto|imagen|catalo/
  );

  if (!esPedidoFoto) return null;

  for (const p of patrones) {
    if (p.regex.test(t)) return p.producto;
  }

  return null;
}

/**
 * Inicializa la carpeta del catálogo si no existe
 */
async function inicializarCatalogo() {
  await fs.ensureDir(CARPETA_CATALOGO);
  console.log(`📸 Carpeta catálogo lista: ${CARPETA_CATALOGO}`);
}

module.exports = {
  enviarFotoProducto,
  detectarPedidoFoto,
  inicializarCatalogo,
  CARPETA_CATALOGO,
};
