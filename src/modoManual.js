'use strict';
// ============================================================
//  MODO MANUAL

const confirmMod = require('./confirmaciones');
const pedidosMgr = require('./pedidos');
//  Pausa el bot cuando el dueño atiende directamente
//  Se activa: automáticamente o con comando "MANUAL número"
//  Se desactiva: con comando "RETOMAR número" o "RETOMAR TODOS"
// ============================================================

// Set de números en modo manual { '573001234567' -> { desde, razon, activadoEn, expiraEn } }
const clientesEnManual = new Map();
const MANUAL_EXPIRACION_MS = 15 * 60 * 1000; // 15 minutos

/**
 * Activa modo manual para un cliente
 */
function activarManual(clienteId, razon = 'manual') {
  const numero = limpiarNumero(clienteId);
  const ahora = Date.now();
  clientesEnManual.set(numero, {
    desde: new Date().toLocaleString('es-CO'),
    razon,
    activadoEn: ahora,
    expiraEn: ahora + MANUAL_EXPIRACION_MS,
  });
  console.log(`🤝 Modo manual activado para: ${numero} (${razon})`);
}


/**
 * Desactiva modo manual para un cliente
 */
function desactivarManual(clienteId) {
  const numero = limpiarNumero(clienteId);
  clientesEnManual.delete(numero);
  console.log(`🤖 Bot retomó conversación con: ${numero}`);
}

/**
 * Desactiva modo manual para todos los clientes
 */
function desactivarTodos() {
  const cantidad = clientesEnManual.size;
  clientesEnManual.clear();
  console.log(`🤖 Bot retomó todas las conversaciones (${cantidad} clientes)`);
  return cantidad;
}

/**
 * Verifica si un cliente está en modo manual
 */
function estaEnManual(clienteId) {
  const numero = limpiarNumero(clienteId);
  const datos = clientesEnManual.get(numero);

  if (!datos) return false;

  if (Date.now() > datos.expiraEn) {
    clientesEnManual.delete(numero);
    console.log(`⏱️ Modo manual expirado para: ${numero}`);
    return false;
  }

  return true;
}

/**
 * Refresca modo manual (extiende expiración)
 */
function refrescarManual(clienteId) {
  const numero = limpiarNumero(clienteId);
  const datos = clientesEnManual.get(numero);

  if (!datos) return false;

  datos.expiraEn = Date.now() + MANUAL_EXPIRACION_MS;
  clientesEnManual.set(numero, datos);
  console.log(`🕑 Modo manual refrescado para: ${numero}`);
  return true;
}

/**
 * Lista todos los clientes en modo manual
 */
function listarManuales() {
  return [...clientesEnManual.entries()].map(([numero, datos]) => ({
    numero,
    ...datos,
  }));
}

/**
 * Limpia el número de teléfono para usarlo como clave
 */
function limpiarNumero(clienteId) {
  return clienteId.replace('@c.us', '').replace(/[^0-9]/g, '');
}

/**
 * Procesa comandos del dueño relacionados con modo manual
 * Retorna { procesado, respuesta } 
 */
async function procesarComando(texto, botClient, config, sessionMgr) {
  const t       = texto.trim().toUpperCase();
  const partes  = texto.trim().split(/\s+/);
  const comando = partes[0].toUpperCase();
  const numero  = partes[1] ? partes[1].replace(/[^0-9]/g, '') : null;

  // MANUAL 3001234567 — activar modo manual para un número
  if (comando === 'MANUAL' && numero) {
    const clienteId = `${numero}@c.us`;
    activarManual(clienteId, 'comando manual');
    sessionMgr.eliminarSesion(clienteId);
    return {
      procesado: true,
      respuesta: `✅ Modo manual activado para *${numero}*.\nEl bot no intervendrá hasta que escribas:\n*RETOMAR ${numero}*`,
    };
  }

  // RETOMAR 3001234567 — retomar con un cliente específico
  if (comando === 'RETOMAR' && numero) {
    const clienteId = `${numero}@c.us`;
    desactivarManual(clienteId);
    return {
      procesado: true,
      respuesta: `🤖 Bot retomó la conversación con *${numero}*.\nEl asistente responderá automáticamente de nuevo.`,
    };
  }

  // RETOMAR TODOS — retomar todas las conversaciones
  if (t === 'RETOMAR TODOS' || t === 'RETOMAR TODO') {
    const cantidad = desactivarTodos();
    return {
      procesado: true,
      respuesta: `🤖 Bot retomó *todas* las conversaciones (${cantidad} pausadas).`,
    };
  }

  // VENTA <número> <monto> <servicio opcional> — registrar venta manual directa
  if (comando === 'VENTA' && numero && partes[2]) {
    const monto = parseFloat(partes[2].replace(/[^0-9.]/g, ''));
    const servicio = partes.slice(3).join(' ') || 'MANUAL';

    if (isNaN(monto) || monto <= 0) {
      return {
        procesado: true,
        respuesta: `⚠️ El monto no es válido. Usa: VENTA 3001234567 25000 tazas`,
      };
    }

    const pedidoId = `MAN-${Date.now()}`;
    const clienteId = `${numero}@c.us`;

    // Guardar en pedidos y confirmaciones para seguimiento en panel
    const pedido = {
      pedidoId,
      fecha: new Date().toISOString(),
      clientId: clienteId,
      cliente: numero,
      servicio,
      total: monto,
      estado: 'realizada',
    };

    try {
      await pedidosMgr.guardarPedido(pedido);
      await confirmMod.guardarConfirmacion(pedidoId, {
        pedidoId,
        cliente: numero,
        servicio,
        total: monto,
        estado: 'realizada',
        hora: new Date().toLocaleTimeString('es-CO', { hour:'2-digit', minute:'2-digit' }),
        respondidoEn: new Date().toLocaleString('es-CO'),
      });

      return {
        procesado: true,
        respuesta: `✅ Venta registrada: ${servicio} - ${numero} - $${monto.toLocaleString('es-CO')}`,
      };
    } catch (e) {
      return {
        procesado: true,
        respuesta: `❌ No se pudo registrar la venta. Error: ${e.message}`,
      };
    }
  }

  // MANUALES — ver lista de clientes en modo manual
  if (t === 'MANUALES' || t === 'EN MANUAL') {
    const lista = listarManuales();
    if (lista.length === 0) {
      return {
        procesado: true,
        respuesta: `✅ No hay conversaciones en modo manual ahora mismo.`,
      };
    }
    const items = lista.map(c => `• *${c.numero}* — desde ${c.desde}`).join('\n');
    return {
      procesado: true,
      respuesta: `📋 *Conversaciones en modo manual:*\n\n${items}\n\nEscribe *RETOMAR número* para que el bot retome.`,
    };
  }

  return { procesado: false, respuesta: null };
}

module.exports = {
  activarManual,
  desactivarManual,
  desactivarTodos,
  estaEnManual,
  refrescarManual,
  listarManuales,
  procesarComando,
  limpiarNumero,
};
