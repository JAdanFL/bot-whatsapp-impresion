'use strict';
// ============================================================
//  ANALIZADOR DE IMÁGENES CON IA
//  Usa la API de Claude para detectar el tipo de imagen
//  y sugerir el servicio adecuado
// ============================================================

const fs   = require('fs-extra');
const path = require('path');

// Tipos de imagen que el bot puede detectar
const TIPOS_IMAGEN = {
  CEDULA:       'cedula',
  RETRATO:      'retrato',
  DOCUMENTO:    'documento',
  DISENO:       'diseno',
  RECIBO:       'recibo',
  DIPLOMA:      'diploma',
  PRODUCTO:     'producto',
  DESCONOCIDO:  'desconocido',
};

/**
 * Analiza una imagen usando Claude Vision API
 * @param {string} base64Data - Imagen en base64
 * @param {string} mimeType   - Tipo MIME (image/jpeg, image/png, etc.)
 * @returns {{ tipo, descripcion, servicioSugerido, mensajeCliente }}
 */
async function analizarImagen(base64Data, mimeType) {
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 300,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mimeType, data: base64Data },
            },
            {
              type: 'text',
              text: `Analiza esta imagen y responde SOLO en JSON sin markdown, con esta estructura exacta:
{
  "tipo": uno de: "cedula", "retrato", "documento", "diseno", "recibo", "diploma", "producto", "desconocido",
  "descripcion": descripción breve en español de lo que ves (máx 15 palabras),
  "confianza": "alta" | "media" | "baja"
}

Criterios:
- cedula: documento de identidad, cédula, tarjeta de identidad, pasaporte, licencia
- retrato: foto de persona(s), selfie, imagen de cara
- documento: texto escrito, formulario, contrato, carta, hoja impresa con texto
- diseno: arte gráfico, logo, publicidad, banner, diseño digital, imagen editada
- recibo: factura, recibo de pago, comprobante, ticket
- diploma: certificado, diploma, grado, reconocimiento
- producto: foto de objeto, mercancía, artículo para vender
- desconocido: no se puede determinar claramente`,
            },
          ],
        }],
      }),
    });

    const data = await response.json();
    const texto = data?.content?.[0]?.text || '{}';

    let resultado;
    try {
      resultado = JSON.parse(texto.trim());
    } catch (e) {
      resultado = { tipo: 'desconocido', descripcion: 'imagen recibida', confianza: 'baja' };
    }

    // Agregar servicio sugerido y mensaje para el cliente
    resultado.servicioSugerido = mapearServicio(resultado.tipo);
    resultado.mensajeCliente   = generarMensaje(resultado);

    console.log(`🔍 Imagen analizada: ${resultado.tipo} (${resultado.confianza}) — ${resultado.descripcion}`);
    return resultado;

  } catch (error) {
    console.error('Error analizando imagen:', error.message);
    return {
      tipo:             'desconocido',
      descripcion:      'imagen recibida',
      confianza:        'baja',
      servicioSugerido: null,
      mensajeCliente:   null,
    };
  }
}

/**
 * Mapea el tipo de imagen al servicio del negocio
 */
function mapearServicio(tipo) {
  const mapa = {
    cedula:      'COPIA_CEDULA',
    retrato:     'RETRATO_OPCIONES',   // Preguntar si es 3x4 o fotográfico
    documento:   'IMPRESION_OPCIONES', // Preguntar si quiere imprimir o digitalizar
    diseno:      'DISENO_OPCIONES',    // Preguntar en qué material
    recibo:      'IMPRESION_OPCIONES',
    diploma:     'IMPRESION_OPCIONES',
    producto:    'DISENO_OPCIONES',
    desconocido: null,
  };
  return mapa[tipo] || null;
}

/**
 * Genera el mensaje que el bot le muestra al cliente
 */
function generarMensaje(resultado) {
  const { tipo, descripcion, confianza } = resultado;

  const prefijo = confianza === 'alta'
    ? `Veo que enviaste`
    : `Parece que enviaste`;

  switch (tipo) {
    case 'cedula':
      return (
        `🪪 ${prefijo} una *cédula o documento de identidad*.\n\n` +
        `¿Qué necesitas hacer con este documento?\n\n` +
        `1️⃣ Sacar copia (B/N o color)\n` +
        `2️⃣ Digitalizarlo — $500\n` +
        `3️⃣ Otra cosa`
      );

    case 'retrato':
      return (
        `📸 ${prefijo} una *foto de persona*.\n\n` +
        `¿Para qué la necesitas?\n\n` +
        `1️⃣ Fotos 3x4 (carnet / documento)\n` +
        `2️⃣ Impresión fotográfica (papel foto)\n` +
        `3️⃣ Hoja de vida (foto con traje)\n` +
        `4️⃣ Digitalizarla — $500`
      );

    case 'documento':
      return (
        `📄 ${prefijo} un *documento de texto*.\n\n` +
        `¿Qué necesitas?\n\n` +
        `1️⃣ Imprimirlo\n` +
        `2️⃣ Digitalizarlo — $500\n` +
        `3️⃣ Sacar copias`
      );

    case 'diseno':
      return (
        `🎨 ${prefijo} un *diseño o arte gráfico*.\n\n` +
        `¿En qué lo quieres imprimir?\n\n` +
        `1️⃣ Papel normal\n` +
        `2️⃣ Papel fotográfico\n` +
        `3️⃣ Adhesivo / Sticker\n` +
        `4️⃣ Cartulina`
      );

    case 'recibo':
      return (
        `🧾 ${prefijo} un *recibo o factura*.\n\n` +
        `¿Qué necesitas?\n\n` +
        `1️⃣ Imprimirlo\n` +
        `2️⃣ Digitalizarlo — $500\n` +
        `3️⃣ Sacar copias`
      );

    case 'diploma':
      return (
        `🎓 ${prefijo} un *diploma o certificado*.\n\n` +
        `¿Qué necesitas?\n\n` +
        `1️⃣ Sacar copia\n` +
        `2️⃣ Digitalizarlo — $500\n` +
        `3️⃣ Imprimirlo en papel especial`
      );

    case 'producto':
      return (
        `📦 ${prefijo} una *foto de producto*.\n\n` +
        `¿Qué necesitas?\n\n` +
        `1️⃣ Imprimirlo en papel normal\n` +
        `2️⃣ Imprimirlo en papel fotográfico\n` +
        `3️⃣ Imprimirlo en adhesivo\n` +
        `4️⃣ Digitalizarlo — $500`
      );

    default:
      return null; // El bot pedirá que el cliente explique
  }
}

module.exports = {
  TIPOS_IMAGEN,
  analizarImagen,
  mapearServicio,
};
