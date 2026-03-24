'use strict';
// ============================================================
//  MÓDULO DE ANTICIPOS - Nequi
//  Gestiona cobro de anticipo del 50% antes de imprimir
// ============================================================

const config = require('../config');

// ── Configuración del anticipo ────────────────────────────────
const ANTICIPO = {
  MONTO_MINIMO:   2000,
  PORCENTAJE:     0.5,
  MINUTOS_ESPERA: 5,
  NEQUI_NUMERO:   config.NEQUI_NUMERO || '3043213747',
  NEQUI_NOMBRE:   config.NEQUI_NOMBRE || 'Jor Fon',
};

// Servicios que SIEMPRE requieren anticipo del 50% sin importar el valor
const SERVICIOS_ANTICIPO_OBLIGATORIO = ['LLAVERO', 'TAZA', 'CAMISETA', 'RETRATO'];

// Timers activos por cliente { clienteId -> timeoutId }
const timersAnticipo = new Map();

/**
 * Determina si el pedido requiere anticipo
 */
function requiereAnticipo(total, servicio = null) {
  if (servicio && SERVICIOS_ANTICIPO_OBLIGATORIO.includes(servicio)) return true;
  return Number(total) > ANTICIPO.MONTO_MINIMO;
}

/**
 * Calcula el valor del anticipo (50%)
 */
function calcularAnticipo(total) {
  return Math.ceil(total * ANTICIPO.PORCENTAJE);
}

/**
 * Genera el mensaje solicitando el anticipo
 */
function mensajeAnticipo(total, servicio = null) {
  const anticipo = calcularAnticipo(total);
  const restante = total - anticipo;
  const esObligatorio = servicio && SERVICIOS_ANTICIPO_OBLIGATORIO.includes(servicio);

  const razon = esObligatorio
    ? `_Los productos personalizados requieren anticipo para iniciar la elaboración._\n\n`
    : '';

  return (
    `💳 *Confirmación de pedido*\n\n` +
    `${razon}` +
    `💵 Total: *$${Number(total).toLocaleString('es-CO')}*\n` +
    `💰 Anticipo (50%): *$${anticipo.toLocaleString('es-CO')}*\n` +
    `💵 Saldo al recoger: *$${restante.toLocaleString('es-CO')}*\n\n` +
    `¿Cómo prefieres pagar el anticipo?\n\n` +
    `1️⃣ *Nequi* — Enviar anticipo ahora\n` +
    `2️⃣ *Efectivo* — Pago completo al recoger`
  );
}

function mensajeNequi(total) {
  const valorAnticipo = calcularAnticipo(total);
  const restante = total - valorAnticipo;
  return (
    `📲 *Envía el anticipo por Nequi a:*\n` +
    `   📞 *${ANTICIPO.NEQUI_NUMERO}* — ${ANTICIPO.NEQUI_NOMBRE}\n\n` +
    `💰 Monto a enviar: *$${valorAnticipo.toLocaleString('es-CO')}*\n` +
    `💵 Saldo al recoger: *$${restante.toLocaleString('es-CO')}*\n\n` +
    `📸 Luego envíame la *captura de pantalla* del comprobante.\n\n` +
    `⏳ Tienes *${ANTICIPO.MINUTOS_ESPERA} minutos* para enviarlo.\n` +
    `_Si no se recibe, el pedido se cancelará automáticamente._`
  );
}

function mensajeEfectivo(total) {
  return (
    `✅ *Pedido registrado — Pago en efectivo*\n\n` +
    `💵 Total a pagar al recoger: *$${total.toLocaleString('es-CO')}*\n\n` +
    `⚠️ _Recuerda que el pedido solo se guarda hasta el cierre del día._\n` +
    `🏪 *¡Te esperamos!*`
  );
}

/**
 * Inicia el temporizador de espera del comprobante
 * @param {string} clienteId
 * @param {Function} onTimeout - Función a ejecutar si vence el tiempo
 */
function iniciarTimer(clienteId, onTimeout) {
  // Limpiar timer anterior si existe
  cancelarTimer(clienteId);

  const ms = ANTICIPO.MINUTOS_ESPERA * 60 * 1000;
  const timer = setTimeout(() => {
    timersAnticipo.delete(clienteId);
    onTimeout();
  }, ms);

  timersAnticipo.set(clienteId, timer);
  console.log(`⏱️  Timer anticipo iniciado para ${clienteId} (${ANTICIPO.MINUTOS_ESPERA} min)`);
}

/**
 * Cancela el temporizador de un cliente
 */
function cancelarTimer(clienteId) {
  if (timersAnticipo.has(clienteId)) {
    clearTimeout(timersAnticipo.get(clienteId));
    timersAnticipo.delete(clienteId);
  }
}

module.exports = {
  ANTICIPO,
  requiereAnticipo,
  calcularAnticipo,
  mensajeAnticipo,
  mensajeNequi,
  mensajeEfectivo,
  iniciarTimer,
  cancelarTimer,
};
