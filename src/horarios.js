'use strict';
// ============================================================
//  MÓDULO DE HORARIOS Y TIEMPOS DE ENTREGA
//  Horarios del negocio y cálculo de tiempos por servicio
// ============================================================

// ── Horarios del negocio ──────────────────────────────────────
// Formato: { apertura: [hora, min], cierre: [hora, min] }
// null = cerrado ese día

const HORARIOS = {
  0: { apertura: [10,  0], cierre: [20,  0] }, // Domingo
  1: { apertura: [ 8, 30], cierre: [21,  0] }, // Lunes
  2: { apertura: [ 8, 30], cierre: [21,  0] }, // Martes
  3: { apertura: [ 8, 30], cierre: [21,  0] }, // Miércoles
  4: { apertura: [ 8, 30], cierre: [21,  0] }, // Jueves
  5: { apertura: [ 8, 30], cierre: [21,  0] }, // Viernes
  6: { apertura: [ 9,  0], cierre: [21,  0] }, // Sábado
};

const DIAS = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];

// ── Verificar si estamos abiertos ────────────────────────────

function estaAbierto() {
  const ahora  = new Date();
  const dia    = ahora.getDay();
  const horario = HORARIOS[dia];
  if (!horario) return false;

  const minActual   = ahora.getHours() * 60 + ahora.getMinutes();
  const minApertura = horario.apertura[0] * 60 + horario.apertura[1];
  const minCierre   = horario.cierre[0]   * 60 + horario.cierre[1];

  return minActual >= minApertura && minActual < minCierre;
}

// ── Mensaje de horario ────────────────────────────────────────

function mensajeHorario() {
  const ahora   = new Date();
  const dia     = ahora.getDay();
  const horario = HORARIOS[dia];

  const formatHora = ([h, m]) => {
    const ampm = h >= 12 ? 'p.m.' : 'a.m.';
    const h12  = h > 12 ? h - 12 : h === 0 ? 12 : h;
    return `${h12}:${String(m).padStart(2,'0')} ${ampm}`;
  };

  if (!estaAbierto()) {
    // Buscar próximo día abierto
    let proximoDia = (dia + 1) % 7;
    const proxHorario = HORARIOS[proximoDia];
    return (
      `⏰ En este momento estamos *cerrados*.\n\n` +
      `📅 Reabrimos el *${DIAS[proximoDia]}* a las *${formatHora(proxHorario.apertura)}*\n\n` +
      `Puedes enviarnos tu pedido ahora y lo atendemos cuando abramos. 😊`
    );
  }

  return null; // Si está abierto, no mostrar nada
}

function textoHorarios() {
  const formatHora = ([h, m]) => {
    const ampm = h >= 12 ? 'p.m.' : 'a.m.';
    const h12  = h > 12 ? h - 12 : h === 0 ? 12 : h;
    return `${h12}:${String(m).padStart(2,'0')} ${ampm}`;
  };
  return (
    `🕐 *Nuestros horarios:*\n` +
    `Lun–Vie: 8:30 a.m. – 9:00 p.m.\n` +
    `Sábado:  9:00 a.m. – 9:00 p.m.\n` +
    `Domingo: 10:00 a.m. – 8:00 p.m.`
  );
}

// ── Tiempos de entrega por servicio ──────────────────────────
// HP Smart Tank 750: 21 ppm B/N, 14 ppm color
// Epson L3251:       15 ppm color, ~27 seg/foto fotográfica

function calcularTiempoHP(paginas, copias, tipo) {
  const total = paginas * copias;
  const ppm   = tipo === 'COLOR' ? 14 : 21;
  const mins  = Math.ceil(total / ppm) + 3; // +3 min preparación
  if (mins <= 5)  return '5 minutos ⚡';
  if (mins <= 10) return '5 a 10 minutos';
  if (mins <= 20) return '10 a 20 minutos';
  if (mins <= 35) return '20 a 35 minutos';
  if (mins <= 50) return '35 a 50 minutos';
  return `aproximadamente ${Math.ceil(mins / 10) * 10} minutos`;
}

function calcularTiempoEpson(paginas, copias) {
  const total = paginas * copias;
  const ppm   = 15;
  const mins  = Math.ceil(total / ppm) + 5;
  if (mins <= 10) return '10 a 15 minutos';
  if (mins <= 20) return '15 a 25 minutos';
  return `aproximadamente ${Math.ceil(mins / 10) * 10} minutos`;
}

function tiempoServicio(servicio, datos = {}) {
  switch (servicio) {
    case 'IMPRESION':
      return calcularTiempoHP(datos.paginas || 1, datos.copias || 1, datos.tipo || 'BN');
    case 'FOTOCOPIA':
      return calcularTiempoHP(datos.cantidad || 1, 1, 'BN');
    case 'FOTOS_3X4':
      return '20 a 30 minutos (incluye diseño)';
    case 'FOTOGRAFICA':
      return '25 a 40 minutos _(incluye edición en Canva)_';
    case 'ADHESIVO':
      return calcularTiempoEpson(datos.paginas || 1, datos.copias || 1);
    case 'CARTULINA':
      return calcularTiempoEpson(datos.paginas || 1, datos.copias || 1);
    case 'DIGITALIZACION':
      return '5 minutos ⚡';
    case 'COPIA_CEDULA':
      return '5 minutos ⚡';
    case 'HOJA_DE_VIDA':
      return '1 hora y 30 minutos ⏳';
    case 'DOCUMENTO':
      return '30 a 45 minutos';
    case 'RESULTADOS':
      return '15 a 20 minutos';
    default:
      return 'unos minutos';
  }
}

// ── Mensaje de tiempo estimado ────────────────────────────────

function mensajeTiempo(servicio, datos = {}) {
  const tiempo = tiempoServicio(servicio, datos);
  return (
    `⏱️ *Tiempo estimado:* ${tiempo}\n` +
    `_Te avisamos cuando esté listo._`
  );
}

module.exports = {
  estaAbierto,
  mensajeHorario,
  textoHorarios,
  tiempoServicio,
  mensajeTiempo,
  HORARIOS,
  DIAS,
};
