'use strict';
// ============================================================
//  MÓDULO DE CLIENTES
//  Reconoce clientes frecuentes, registra nombres y detecta
//  números desconocidos
// ============================================================

const fs     = require('fs-extra');
const path   = require('path');
const config = require('../config');

const ARCHIVO_CLIENTES = path.join(config.PEDIDOS_DIR, 'clientes.json');

// ── Cargar clientes ───────────────────────────────────────────

function formatearNumero(clienteId) {
  if (!clienteId || typeof clienteId !== 'string') return null;
  let num = clienteId.toString().trim();
  num = num.replace('@c.us', '');
  num = num.replace('@s.whatsapp.net', '');
  num = num.replace('@lid', '');
  num = num.replace('@newsletter', '');
  num = num.replace(/[^0-9]/g, '');
  if (num.startsWith('0')) num = num.replace(/^0+/, '');
  return num;
}

async function cargarClientes() {
  try {
    await fs.ensureDir(config.PEDIDOS_DIR);
    if (await fs.pathExists(ARCHIVO_CLIENTES)) {
      const raw = await fs.readJSON(ARCHIVO_CLIENTES);
      const normalized = {};

      for (const [key, value] of Object.entries(raw || {})) {
        const num = formatearNumero(value.numero || key);
        if (!num) continue;

        normalized[num] = {
          numero: num,
          nombre: value.nombre || null,
          primerContacto: value.primerContacto || new Date().toLocaleString('es-CO'),
          totalPedidos: Number(value.totalPedidos || 0),
          totalGastado: Number(value.totalGastado || 0),
          ultimoPedido: value.ultimoPedido || null,
          esConocido: Boolean(value.esConocido),
        };

        if (!normalized[num].nombre && config.CONTACTOS_CONOCIDOS) {
          normalized[num].nombre = config.CONTACTOS_CONOCIDOS[num] || config.CONTACTOS_CONOCIDOS['57' + num] || null;
        }
      }

      if (Object.keys(normalized).length !== Object.keys(raw || {}).length) {
        await guardarClientes(normalized);
      }
      return normalized;
    }
  } catch (e) {
    console.error('Error cargando clientes:', e.message);
  }
  return {};
}

// ── Guardar clientes ──────────────────────────────────────────

async function guardarClientes(clientes) {
  await fs.ensureDir(config.PEDIDOS_DIR);

  // Backup de seguridad antes de reescribir si ya existe
  if (await fs.pathExists(ARCHIVO_CLIENTES)) {
    const backupName = `clientes.backup.${new Date().toISOString().replace(/[:\.]/g,'-')}.json`;
    const backupPath = path.join(config.PEDIDOS_DIR, backupName);
    await fs.copy(ARCHIVO_CLIENTES, backupPath);
  }

  await fs.writeJSON(ARCHIVO_CLIENTES, clientes, { spaces: 2 });
}

// ── Obtener cliente ───────────────────────────────────────────

function normalizarNumero(clienteId) {
  return formatearNumero(clienteId);
}

async function obtenerCliente(clienteId) {
  const numero = normalizarNumero(clienteId);
  if (!numero) return null;
  const clientes = await cargarClientes();
  const cliente = clientes[numero] || null;
  if (cliente && !cliente.nombre && config.CONTACTOS_CONOCIDOS) {
    const pref = config.CONTACTOS_CONOCIDOS[numero] || config.CONTACTOS_CONOCIDOS['57' + numero];
    if (pref) cliente.nombre = pref;
  }
  return cliente;
}

// ── Registrar o actualizar cliente ────────────────────────────

async function registrarCliente(clienteId, datos) {
  const numero = normalizarNumero(clienteId);
  if (!numero) return null;
  const clientes = await cargarClientes();

  if (!clientes[numero]) {
    // Cliente nuevo
    clientes[numero] = {
      numero,
      nombre:        datos.nombre || config.CONTACTOS_CONOCIDOS?.[numero] || config.CONTACTOS_CONOCIDOS?.['57'+numero] || null,
      primerContacto: new Date().toLocaleDateString('es-CO'),
      totalPedidos:  0,
      totalGastado:  0,
      ultimoPedido:  null,
      esConocido:    false,
    };
  }

  // Forzar valor limpio de número
  clientes[numero].numero = numero;

  // Actualizar datos si vienen
  if (datos.nombre)  clientes[numero].nombre = datos.nombre;
  if (datos.pedido) {
    clientes[numero].totalPedidos++;
    clientes[numero].totalGastado += Number(datos.pedido.total || 0);
    clientes[numero].ultimoPedido  = new Date().toLocaleString('es-CO');
    clientes[numero].esConocido    = true;
  }

  await guardarClientes(clientes);
  return clientes[numero];
}

// ── Verificar si es cliente frecuente ────────────────────────

async function esFrecuente(clienteId) {
  const cliente = await obtenerCliente(clienteId);
  return cliente && cliente.totalPedidos >= 2;
}

// ── Verificar si es número desconocido ───────────────────────

async function esDesconocido(clienteId) {
  const numero   = clienteId.replace('@c.us', '');
  const numLimpio = numero.replace(/[^0-9]/g, '');

  // Verificar si está en los excluidos o conocidos del config
  if (config.NUMEROS_EXCLUIDOS?.some(n => n.replace(/[^0-9]/g, '') === numLimpio)) return false;
  if (config.CONTACTOS_CONOCIDOS?.[numLimpio]) return false;
  if (config.CONTACTOS_CONOCIDOS?.[`57${numLimpio}`]) return false;

  // Verificar en historial de clientes
  const cliente = await obtenerCliente(clienteId);
  return !cliente || !cliente.esConocido;
}

async function repararClientesHistorico() {
  const clientes = await cargarClientes();
  const reparados = {};
  let totantes = Object.keys(clientes).length;

  for (const valor of Object.values(clientes)) {
    const num = formatearNumero(valor.numero || '');
    if (!num) continue;

    if (!reparados[num]) {
      reparados[num] = {
        numero: num,
        nombre: valor.nombre || config.CONTACTOS_CONOCIDOS?.[num] || config.CONTACTOS_CONOCIDOS?.['57'+num] || null,
        primerContacto: valor.primerContacto || new Date().toLocaleString('es-CO'),
        totalPedidos: Number(valor.totalPedidos || 0),
        totalGastado: Number(valor.totalGastado || 0),
        ultimoPedido: valor.ultimoPedido || null,
        esConocido: Boolean(valor.esConocido),
      };
    } else {
      const actual = reparados[num];
      actual.totalPedidos = Math.max(actual.totalPedidos, Number(valor.totalPedidos || 0));
      actual.totalGastado = Math.max(actual.totalGastado, Number(valor.totalGastado || 0));
      if (!actual.ultimoPedido && valor.ultimoPedido) actual.ultimoPedido = valor.ultimoPedido;
      if (!actual.primerContacto && valor.primerContacto) actual.primerContacto = valor.primerContacto;
      if (!actual.nombre && valor.nombre) actual.nombre = valor.nombre;
      actual.esConocido = actual.esConocido || Boolean(valor.esConocido);
    }
  }

  await guardarClientes(reparados);
  const totnuevo = Object.keys(reparados).length;
  return `Clientes histórico reparado: antes=${totantes}, ahora=${totnuevo}`;
}

// ── Saludo personalizado ──────────────────────────────────────

async function saludoPersonalizado(clienteId) {
  const cliente = await obtenerCliente(clienteId);

  if (!cliente || !cliente.nombre) {
    return null; // Sin nombre registrado
  }

  const nombre    = cliente.nombre.split(' ')[0]; // Solo primer nombre
  const pedidos   = cliente.totalPedidos;
  const saludos   = [
    `¡Hola de nuevo, *${nombre}*! 😊`,
    `¡Bienvenido de vuelta, *${nombre}*! 👋`,
    `¡Qué gusto verte, *${nombre}*! 😊`,
  ];

  const saludo = saludos[pedidos % saludos.length];

  if (pedidos >= 5) {
    return `${saludo} ¡Ya llevas *${pedidos} pedidos* con nosotros! 🌟\n\n¿En qué te ayudamos hoy?`;
  }

  return `${saludo}\n\n¿En qué te ayudamos hoy?`;
}

module.exports = {
  obtenerCliente,
  registrarCliente,
  esFrecuente,
  esDesconocido,
  saludoPersonalizado,
  repararClientesHistorico,
};
