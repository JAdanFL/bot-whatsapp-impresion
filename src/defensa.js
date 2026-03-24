'use strict';
// ============================================================
//  MÓDULO DE DEFENSA
//  Prevención de spam, ciclos de conversación y recuperación
// ============================================================

const config = require('../config');

// Control de mensajes por cliente { clienteId -> { contador, ultimos, timeout } }
const limiteSpam = new Map();

const SEGUNDOS_VENTANA = 60;
const MAX_MENSAJES_POR_MINUTO = 5;
const MINUTOS_ESPERA_CICLO = [1, 2, 4, 8]; // Backoff exponencial

/**
 * Detecta si un cliente está enviando spam / ciclo
 * Retorna { bloqueado, razon, minutosEspera }
 */
function detectarSpam(clienteId) {
  const ahora = Date.now();
  let registro = limiteSpam.get(clienteId);

  if (!registro) {
    registro = { contador: 0, ultimos: [], timeoutEn: null };
    limiteSpam.set(clienteId, registro);
  }

  // Si está en timeout, devuelve estado
  if (registro.timeoutEn && ahora < registro.timeoutEn) {
    const minutosRestantes = Math.ceil((registro.timeoutEn - ahora) / 60000);
    return { bloqueado: true, razon: 'spam_cooldown', minutosEspera: minutosRestantes };
  }

  // Limpiar registro si expiró
  if (registro.timeoutEn && ahora >= registro.timeoutEn) {
    registro = { contador: 0, ultimos: [], timeoutEn: null };
    limiteSpam.set(clienteId, registro);
  }

  // Registrar mensaje actual
  registro.ultimos.push({ tiempo: ahora, hash: Math.random() });

  // Limpiar mensajes fuera de la ventana de tiempo
  registro.ultimos = registro.ultimos.filter(m => ahora - m.tiempo < SEGUNDOS_VENTANA * 1000);

  // Verificar si excede límite
  if (registro.ultimos.length > MAX_MENSAJES_POR_MINUTO) {
    const cicloCount = (registro.cicloCount || 0) + 1;
    registro.cicloCount = cicloCount;
    const minutosEspera = MINUTOS_ESPERA_CICLO[Math.min(cicloCount - 1, MINUTOS_ESPERA_CICLO.length - 1)];
    registro.timeoutEn = ahora + minutosEspera * 60 * 1000;

    console.warn(`⚠️ Spam detectado para ${clienteId}: ciclo ${cicloCount}, espera ${minutosEspera} min`);
    return { bloqueado: true, razon: 'spam_limite', minutosEspera };
  }

  return { bloqueado: false };
}

/**
 * Limpia el registro de spam para un cliente
 */
function limpiarSpam(clienteId) {
  limiteSpam.delete(clienteId);
  console.log(`🧹 Spam limpiado para ${clienteId}`);
}

/**
 * Obtiene estado de "clientes problemáticos"
 */
function listarProblematicos() {
  const ahora = Date.now();
  return [...limiteSpam.entries()].filter(([_, r]) => r.timeoutEn && ahora < r.timeoutEn);
}

module.exports = {
  detectarSpam,
  limpiarSpam,
  listarProblematicos,
};
