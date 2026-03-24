'use strict';

/**
 * Gestiona el estado de la conversación de cada cliente simultáneamente.
 * Cada cliente tiene su propia sesión independiente.
 */

const sessions = new Map();

/**
 * Pasos del flujo:
 * 0 - Sin sesión activa
 * 1 - Esperando PDF
 * 2 - Esperando tipo de impresión (B/N o Color)
 * 3 - Esperando cantidad de copias
 * 4 - Esperando confirmación (Sí/No)
 */

function getSession(clientId) {
  return sessions.get(clientId) || null;
}

function createSession(clientId) {
  const session = {
    step: 1,
    clientId,
    createdAt: new Date(),
    updatedAt: new Date(),
    pdf: null,          // { path, name, pages }
    tipoImpresion: null, // 'bn' o 'color'
    copias: null,
    totalPaginas: null,
    precioTotal: null,
    pedidoId: null
  };
  sessions.set(clientId, session);
  return session;
}

function updateSession(clientId, data) {
  const session = sessions.get(clientId);
  if (!session) return null;
  Object.assign(session, data, { updatedAt: new Date() });
  sessions.set(clientId, session);
  return session;
}

function deleteSession(clientId) {
  sessions.delete(clientId);
}

function hasActiveSession(clientId) {
  return sessions.has(clientId);
}

function getAllSessions() {
  return Array.from(sessions.entries()).map(([id, data]) => ({ id, ...data }));
}

// Limpiar sesiones inactivas (más de 30 minutos)
setInterval(() => {
  const now = new Date();
  for (const [clientId, session] of sessions.entries()) {
    const diffMinutes = (now - session.updatedAt) / 1000 / 60;
    if (diffMinutes > 30) {
      sessions.delete(clientId);
      console.log(`[SessionManager] Sesión expirada eliminada: ${clientId}`);
    }
  }
}, 5 * 60 * 1000); // revisar cada 5 minutos

module.exports = {
  getSession,
  createSession,
  updateSession,
  deleteSession,
  hasActiveSession,
  getAllSessions
};
