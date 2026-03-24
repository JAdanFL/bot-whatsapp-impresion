'use strict';

const path = require('path');
const fs = require('fs');
const config = require('../config');
const pdfUtils = require('./pdfUtils');
const pedidoManager = require('./pedidoManager');
const printer = require('./printer');
const { log } = require('./logger');

// Palabras clave que activan el bot
const KEYWORDS = ['imprimir', 'impresion', 'impresión', 'copias', 'pdf', 'copia', 'imprimir pdf', 'necesito imprimir'];

function containsKeyword(text) {
  const lower = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return KEYWORDS.some(kw => lower.includes(kw.normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
}

function isAffirmative(text) {
  const t = text.toLowerCase().trim();
  return ['si', 'sí', 's', 'yes', 'confirmo', 'ok', 'dale', 'claro', '1'].some(w => t.includes(w));
}

function isNegative(text) {
  const t = text.toLowerCase().trim();
  return ['no', 'n', 'cancelar', 'cancel', 'nope', '2'].some(w => t === w || t.includes(w));
}

async function handle(client, message, sessionManager) {
  // Ignorar mensajes grupales, estados y del mismo bot
  if (message.isGroupMsg || message.from === 'status@broadcast' || message.fromMe) return;

  const clientId = message.from;
  const text = message.body || '';
  const session = sessionManager.getSession(clientId);

  log(`[${clientId}] Step: ${session?.step ?? 0} | Msg: "${text.slice(0, 60)}"`);

  // ─── SIN SESIÓN ACTIVA ────────────────────────────────────────────────────
  if (!session) {
    if (containsKeyword(text) || message.hasMedia) {
      const newSession = sessionManager.createSession(clientId);
      log(`[${clientId}] Nueva sesión creada`);

      // Si ya envió el PDF con la keyword en el mismo mensaje
      if (message.hasMedia) {
        await client.sendMessage(clientId,
          '¡Hola! 😊 Soy el asistente automático de *Impresiones*.\nVi que ya enviaste un archivo, déjame procesarlo...'
        );
        await procesarPDF(client, message, clientId, sessionManager);
      } else {
        await client.sendMessage(clientId,
          '¡Hola! 😊 Soy el asistente automático de *Impresiones*.\n\n' +
          'Envíame tu archivo *PDF* para comenzar con tu pedido. 📄'
        );
      }
    }
    return;
  }

  // ─── PASO 1: Esperando PDF ────────────────────────────────────────────────
  if (session.step === 1) {
    if (message.hasMedia) {
      await procesarPDF(client, message, clientId, sessionManager);
    } else {
      await client.sendMessage(clientId,
        '📄 Por favor, *envíame el archivo PDF* para continuar.\n\nSolo necesito el documento y yo me encargo del resto. 😊'
      );
    }
    return;
  }

  // ─── PASO 2: Tipo de impresión ────────────────────────────────────────────
  if (session.step === 2) {
    const t = text.trim();
    let tipo = null;

    if (t === '1' || /blanco|b.*n|bn|byn|blanco y negro/i.test(t)) tipo = 'bn';
    else if (t === '2' || /color|colours?/i.test(t)) tipo = 'color';

    if (!tipo) {
      await client.sendMessage(clientId,
        '⚠️ Por favor responde con:\n*1* para Blanco y Negro\n*2* para Color'
      );
      return;
    }

    sessionManager.updateSession(clientId, { step: 3, tipoImpresion: tipo });
    const tipoLabel = tipo === 'bn' ? 'Blanco y Negro ⚫' : 'Color 🎨';
    await client.sendMessage(clientId,
      `✅ Seleccionaste: *${tipoLabel}*\n\n¿Cuántas *copias* necesitas? (escribe solo el número)`
    );
    return;
  }

  // ─── PASO 3: Cantidad de copias ──────────────────────────────────────────
  if (session.step === 3) {
    const copias = parseInt(text.trim(), 10);

    if (isNaN(copias) || copias < 1 || copias > 999) {
      await client.sendMessage(clientId,
        '⚠️ Por favor ingresa un número válido de copias (entre 1 y 999).'
      );
      return;
    }

    const precio = session.tipoImpresion === 'bn' ? config.PRECIO_BN : config.PRECIO_COLOR;
    const total = session.totalPaginas * copias * precio;
    const tipoLabel = session.tipoImpresion === 'bn' ? 'Blanco y Negro' : 'Color';
    const pedidoId = `PED-${Date.now()}`;

    sessionManager.updateSession(clientId, {
      step: 4,
      copias,
      precioTotal: total,
      pedidoId
    });

    const resumen =
      `📋 *RESUMEN DE TU PEDIDO*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `📄 Archivo:     ${session.pdf.name}\n` +
      `📑 Páginas:     ${session.totalPaginas}\n` +
      `🖨️  Tipo:        ${tipoLabel}\n` +
      `📦 Copias:      ${copias}\n` +
      `💵 Precio/hoja: $${precio}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `💰 *TOTAL: $${total.toLocaleString('es-CO')}*\n\n` +
      `¿Confirmas el pedido?\n*Sí* ✅ para confirmar\n*No* ❌ para cancelar`;

    await client.sendMessage(clientId, resumen);
    return;
  }

  // ─── PASO 4: Confirmación ─────────────────────────────────────────────────
  if (session.step === 4) {
    if (isAffirmative(text)) {
      await client.sendMessage(clientId, '⏳ Procesando tu pedido...');

      try {
        // Guardar pedido
        const pedido = await pedidoManager.guardarPedido({
          pedidoId: session.pedidoId,
          clientId,
          archivo: session.pdf.name,
          rutaArchivo: session.pdf.path,
          paginas: session.totalPaginas,
          tipoImpresion: session.tipoImpresion,
          copias: session.copias,
          precioTotal: session.precioTotal,
          fecha: new Date().toISOString(),
          estado: 'confirmado'
        });

        log(`[${clientId}] Pedido guardado: ${session.pedidoId}`);

        // Intentar imprimir
        let mensajeImpresion = '';
        if (config.IMPRIMIR_AUTOMATICO) {
          const impreso = await printer.imprimir(session.pdf.path, {
            copies: session.copias,
            color: session.tipoImpresion === 'color'
          });
          mensajeImpresion = impreso
            ? '\n🖨️ Tu documento ya se envió a la impresora.'
            : '\n⚠️ El archivo está guardado pero la impresión manual es requerida.';
        }

        await client.sendMessage(clientId,
          `✅ *¡Pedido Confirmado!*\n\n` +
          `🆔 ID: *${session.pedidoId}*\n` +
          `💰 Total: *$${session.precioTotal.toLocaleString('es-CO')}*\n` +
          `${mensajeImpresion}\n` +
          `📍 Puedes pasar a recoger tu pedido cuando esté listo.\n\n` +
          `¡Gracias por preferirnos! 😊`
        );

      } catch (error) {
        log(`[${clientId}] Error guardando pedido: ${error.message}`, 'ERROR');
        await client.sendMessage(clientId,
          '❌ Hubo un error al procesar tu pedido. Por favor escríbenos directamente.'
        );
      }

      sessionManager.deleteSession(clientId);

    } else if (isNegative(text)) {
      sessionManager.deleteSession(clientId);
      await client.sendMessage(clientId,
        '❌ Pedido cancelado.\n\n¡Cuando gustes puedes escribirnos de nuevo! 😊'
      );
    } else {
      await client.sendMessage(clientId,
        '⚠️ Por favor responde *Sí* para confirmar o *No* para cancelar.'
      );
    }
    return;
  }
}

// ─── FUNCIÓN: Procesar PDF recibido ──────────────────────────────────────────
async function procesarPDF(client, message, clientId, sessionManager) {
  try {
    const media = await message.downloadMedia();

    if (!media || media.mimetype !== 'application/pdf') {
      await client.sendMessage(clientId,
        '⚠️ El archivo que enviaste no es un *PDF válido*.\n\nPor favor envía el documento en formato PDF. 📄'
      );
      return;
    }

    await client.sendMessage(clientId, '📥 Descargando tu archivo...');

    // Guardar PDF
    const filename = `${clientId.replace('@c.us', '')}_${Date.now()}.pdf`;
    const filepath = path.join(config.ARCHIVOS_DIR, filename);
    const buffer = Buffer.from(media.data, 'base64');
    fs.writeFileSync(filepath, buffer);

    log(`[${clientId}] PDF guardado: ${filepath}`);

    // Detectar número de páginas
    let paginas = 1;
    try {
      paginas = await pdfUtils.contarPaginas(filepath);
      log(`[${clientId}] Páginas detectadas: ${paginas}`);
    } catch (e) {
      log(`[${clientId}] No se pudo detectar páginas, usando 1: ${e.message}`, 'WARN');
    }

    sessionManager.updateSession(clientId, {
      step: 2,
      pdf: { path: filepath, name: filename, pages: paginas },
      totalPaginas: paginas
    });

    await client.sendMessage(clientId,
      `✅ *Archivo recibido correctamente*\n` +
      `📄 Páginas detectadas: *${paginas}*\n\n` +
      `¿Cómo deseas la impresión?\n\n` +
      `*1* - ⚫ Blanco y Negro ($${config.PRECIO_BN}/hoja)\n` +
      `*2* - 🎨 Color ($${config.PRECIO_COLOR}/hoja)`
    );

  } catch (error) {
    log(`[${clientId}] Error procesando PDF: ${error.message}`, 'ERROR');
    await client.sendMessage(clientId,
      '❌ Tuve un problema al procesar tu archivo. Por favor intenta enviarlo de nuevo.'
    );
  }
}

module.exports = { handle };
