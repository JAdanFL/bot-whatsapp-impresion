'use strict';
// ============================================================
//  MÓDULO DE CONFIRMACIÓN DE VENTAS
//  El bot pregunta al dueño si se realizó cada venta
//  y registra la respuesta para el resumen del día
// ============================================================

const fs     = require('fs-extra');
const path   = require('path');
const config = require('../config');

const NUMEROS_EXCLUIDOS = ['3043213747', '3004112015', '3332361228'];

// Confirmaciones pendientes { pedidoId -> datosPedido }
const pendientes = new Map();

// Ruta del archivo de confirmaciones del día
function rutaConfirmaciones() {
  const hoy  = new Date().toISOString().slice(0, 10);
  return path.join(config.PEDIDOS_DIR, `confirmaciones_${hoy}.json`);
}

// ── Guardar confirmación ──────────────────────────────────────

async function guardarConfirmacion(pedidoId, datos) {
  const ruta = rutaConfirmaciones();
  await fs.ensureDir(config.PEDIDOS_DIR);

  let lista = [];
  if (await fs.pathExists(ruta)) {
    lista = await fs.readJSON(ruta);
  }

  // Actualizar si ya existe, agregar si no
  const idx = lista.findIndex(c => c.pedidoId === pedidoId);
  if (idx >= 0) {
    lista[idx] = { ...lista[idx], ...datos };
  } else {
    lista.push({ pedidoId, ...datos, fecha: new Date().toLocaleString('es-CO') });
  }

  await fs.writeJSON(ruta, lista, { spaces: 2 });
}

// ── Registrar pedido pendiente de confirmación ────────────────

async function registrarPendiente(pedido, clienteId) {
  // Excluir números personales
  const num = clienteId.replace('@c.us', '').replace(/[^0-9]/g, '');
  if (NUMEROS_EXCLUIDOS.some(ex => ex.replace(/[^0-9]/g, '') === num)) return;

  pendientes.set(pedido.id, {
    pedidoId:   pedido.id,
    clienteId,
    cliente:    clienteId.replace('@c.us', ''),
    servicio:   pedido.tipo || pedido.servicio || '-',
    total:      pedido.total || 0,
    hora:       new Date().toLocaleTimeString('es-CO', { hour:'2-digit', minute:'2-digit' }),
    estado:     'pendiente',
  });

  // Guardar como pendiente
  await guardarConfirmacion(pedido.id, {
    pedidoId:  pedido.id,
    cliente:   clienteId.replace('@c.us', ''),
    servicio:  pedido.tipo || '-',
    total:     pedido.total || 0,
    estado:    'pendiente',
    hora:      new Date().toLocaleTimeString('es-CO'),
  });
}

/**
 * Genera el mensaje de confirmación para el dueño
 */
function mensajeConfirmacion(pedido) {
  const fmt = n => `$${Number(n).toLocaleString('es-CO')}`;
  return (
    `📦 *¿Se realizó la venta?*\n\n` +
    `🆔 Pedido: *${pedido.pedidoId}*\n` +
    `👤 Cliente: *${pedido.cliente}*\n` +
    `🛍️ Servicio: *${pedido.servicio}*\n` +
    `💵 Total estimado: *${fmt(pedido.total)}*\n` +
    `🕐 Hora: *${pedido.hora}*\n\n` +
    `Responde *SI* ✅ (opcional: *SI 25000* para monto final) o *NO* ❌`
  );
}

/**
 * Procesa la respuesta del dueño (SI / NO / SI <valor>)
 * Retorna el pedido confirmado o null
 */
async function procesarRespuesta(texto, pedidoId) {
  const partes = texto.trim().toUpperCase().split(/\s+/);
  if (!partes.length) return null;

  const comando = partes[0];
  if (comando !== 'SI' && comando !== 'NO') return null;

  const pedido = pendientes.get(pedidoId);
  if (!pedido) return null;

  const realizada = comando === 'SI';
  pedido.estado = realizada ? 'realizada' : 'no_realizada';

  if (realizada && partes.length >= 2) {
    const valorNum = Number(partes[1].replace(/[^0-9]/g, ''));
    if (!isNaN(valorNum) && valorNum > 0) {
      pedido.total = valorNum;
    }
  }

  pendientes.delete(pedidoId);

  await guardarConfirmacion(pedidoId, {
    ...pedido,
    estado:       pedido.estado,
    total:        pedido.total,
    respondidoEn: new Date().toLocaleString('es-CO'),
  });

  return { ...pedido, realizada };
}

/**
 * Obtiene todas las confirmaciones del día actual
 */
async function obtenerConfirmacionesHoy() {
  try {
    const ruta = rutaConfirmaciones();
    if (await fs.pathExists(ruta)) return await fs.readJSON(ruta);
  } catch (e) {}
  return [];
}

/**
 * Marca como "no respondido" pedidos del día anterior que quedaron pendientes
 */
async function cerrarPendientesAnteriores() {
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  const ayerStr = ayer.toISOString().slice(0, 10);
  const rutaAyer = path.join(config.PEDIDOS_DIR, `confirmaciones_${ayerStr}.json`);

  if (!await fs.pathExists(rutaAyer)) return;

  const lista = await fs.readJSON(rutaAyer);
  let cambios = false;

  lista.forEach(c => {
    if (c.estado === 'pendiente') {
      c.estado   = 'no_respondido';
      c.cerradoEn = new Date().toLocaleString('es-CO');
      cambios = true;
    }
  });

  if (cambios) await fs.writeJSON(rutaAyer, lista, { spaces: 2 });
}

/**
 * Genera métricas de confirmaciones para el resumen del día
 */
async function metricas() {
  const confirmaciones = await obtenerConfirmacionesHoy();
  const fmt = n => `$${Number(n).toLocaleString('es-CO')}`;

  const realizadas    = confirmaciones.filter(c => c.estado === 'realizada');
  const noRealizadas  = confirmaciones.filter(c => c.estado === 'no_realizada');
  const pendientesHoy = confirmaciones.filter(c => c.estado === 'pendiente');

  const totalVentas   = realizadas.reduce((s, c) => s + Number(c.total || 0), 0);
  const tasaCierre    = confirmaciones.length > 0
    ? Math.round((realizadas.length / (confirmaciones.length - pendientesHoy.length)) * 100)
    : 0;

  return {
    total:         confirmaciones.length,
    realizadas:    realizadas.length,
    noRealizadas:  noRealizadas.length,
    pendientes:    pendientesHoy.length,
    totalVentas,
    tasaCierre,
    resumenTexto:
      `📊 *Confirmaciones del día:*\n` +
      `✅ Realizadas: *${realizadas.length}* — ${fmt(totalVentas)}\n` +
      `❌ No realizadas: *${noRealizadas.length}*\n` +
      `⏳ Sin responder: *${pendientesHoy.length}*\n` +
      `🎯 Tasa de cierre: *${tasaCierre}%*`,
  };
}

// Mapa de pedidos esperando confirmación del dueño { pedidoId -> datos }
const esperandoRespuesta = new Map();

function setPendienteRespuesta(pedidoId, datos) {
  esperandoRespuesta.set(pedidoId, datos);
}

function getPendienteRespuesta(pedidoId) {
  return esperandoRespuesta.get(pedidoId);
}

function getPendienteMasReciente() {
  if (esperandoRespuesta.size === 0) return null;
  const entries = [...esperandoRespuesta.entries()];
  return entries[entries.length - 1];
}

function deletePendiente(pedidoId) {
  esperandoRespuesta.delete(pedidoId);
}

module.exports = {
  registrarPendiente,
  mensajeConfirmacion,
  procesarRespuesta,
  obtenerConfirmacionesHoy,
  cerrarPendientesAnteriores,
  metricas,
  setPendienteRespuesta,
  getPendienteMasReciente,
  deletePendiente,
};
