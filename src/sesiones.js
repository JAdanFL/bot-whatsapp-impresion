// ============================================================
//  GESTOR DE SESIONES DE CLIENTES
//  Maneja múltiples conversaciones simultáneas
// ============================================================

const config = require('../config');

// Estados posibles de la conversación
const ESTADOS = {
  INICIO:           'INICIO',
  ESPERANDO_PDF:    'ESPERANDO_PDF',
  ELIGIENDO_TIPO:   'ELIGIENDO_TIPO',
  PIDIENDO_COPIAS:  'PIDIENDO_COPIAS',
  CONFIRMANDO:      'CONFIRMANDO',
  FINALIZADO:       'FINALIZADO',
};

// Mapa de sesiones activas: { numeroCliente -> datosSession }
const sesiones = new Map();

/**
 * Obtiene la sesión de un cliente. Si no existe, la crea.
 */
function obtenerSesion(clienteId) {
  if (!sesiones.has(clienteId)) {
    sesiones.set(clienteId, crearSesionNueva(clienteId));
  }
  return sesiones.get(clienteId);
}

/**
 * Crea una nueva sesión limpia para un cliente
 */
function crearSesionNueva(clienteId) {
  return {
    clienteId,
    estado:       ESTADOS.INICIO,
    pdfRuta:      null,
    pdfNombre:    null,
    paginas:      0,
    tipoPrint:    null,   // 'bn' | 'color'
    copias:       0,
    total:        0,
    timestamp:    Date.now(),
    ultimaActiv:  Date.now(),
  };
}

/**
 * Actualiza datos de la sesión
 */
function actualizarSesion(clienteId, datos) {
  const sesion = obtenerSesion(clienteId);
  Object.assign(sesion, datos, { ultimaActiv: Date.now() });
  sesiones.set(clienteId, sesion);
}

/**
 * Elimina la sesión de un cliente
 */
function eliminarSesion(clienteId) {
  sesiones.delete(clienteId);
}

/**
 * Verifica si hay sesiones inactivas y las limpia
 * (se ejecuta cada minuto via cron)
 */
function limpiarSesionesInactivas() {
  const ahora = Date.now();
  const limite = config.TIMEOUT_MINUTOS * 60 * 1000;

  for (const [id, sesion] of sesiones.entries()) {
    if (sesion.estado !== ESTADOS.FINALIZADO &&
        ahora - sesion.ultimaActiv > limite) {
      console.log(`⏱️  Sesión expirada para: ${id}`);
      sesiones.delete(id);
    }
  }
}

/**
 * Devuelve el estado del sistema
 */
function estadisticas() {
  return {
    sesionesActivas: sesiones.size,
    clientes: [...sesiones.keys()],
  };
}

module.exports = {
  ESTADOS,
  obtenerSesion,
  actualizarSesion,
  eliminarSesion,
  limpiarSesionesInactivas,
  estadisticas,
};
