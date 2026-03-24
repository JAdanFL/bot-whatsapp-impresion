'use strict';
// ============================================================
//  MÓDULO DE ADMINISTRACIÓN (CORREGIDO Y ESTABLE)
// ============================================================

const fs     = require('fs-extra');
const path   = require('path');
const config = require('../config');

// Soporte fetch (Node <18)
let fetchFn;
try {
  fetchFn = global.fetch || require('node-fetch');
} catch (e) {
  console.warn('⚠️ Instala node-fetch: npm install node-fetch');
}

const API_KEY = process.env.ANTHROPIC_API_KEY || config.ANTHROPIC_API_KEY || '';

// ── HEADERS ANTHROPIC ─────────────────────────────────────────
function getAnthropicHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (API_KEY) headers['x-api-key'] = API_KEY;
  headers['anthropic-version'] = '2023-06-01';
  return headers;
}

// ── LECTURA DE ARCHIVOS ────────────────────────────────────────
async function leerPedidos() {
  try {
    const ruta = path.join(config.PEDIDOS_DIR, 'pedidos.json');
    if (await fs.pathExists(ruta)) return await fs.readJSON(ruta);
  } catch (e) {
    console.error('Error leyendo pedidos:', e.message);
  }
  return [];
}

async function leerClientes() {
  try {
    const ruta = path.join(config.PEDIDOS_DIR, 'clientes.json');
    if (await fs.pathExists(ruta)) return await fs.readJSON(ruta);
  } catch (e) {
    console.error('Error leyendo clientes:', e.message);
  }
  return {};
}

// ── PARSEO DE FECHA SEGURO ────────────────────────────────────
function parseFecha(f) {
  if (!f) return null;

  const str = String(f).trim();

  // dd/mm/yyyy o dd-mm-yyyy
  const match = str.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (match) {
    const [, d, m, y] = match;
    const year = y.length === 2 ? '20' + y : y;
    const fecha = new Date(`${year}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`);
    return isNaN(fecha.getTime()) ? null : fecha;
  }

  const fecha = new Date(str);
  return isNaN(fecha.getTime()) ? null : fecha;
}

// ── MÉTRICAS DEL NEGOCIO ──────────────────────────────────────
function calcularMetricas(pedidos) {
  const excluidos = config.NUMEROS_EXCLUIDOS || [];

  const filtrados = pedidos.filter(p => {
    const num = String(p['Cliente (Tel)'] || p.cliente || '');
    return !excluidos.some(ex => num.includes(ex.replace(/[^0-9]/g, '')));
  });

  const ahora = new Date();
  const ayer  = new Date(); ayer.setDate(ahora.getDate() - 1);
  const semana = new Date(); semana.setDate(ahora.getDate() - 7);
  const mes    = new Date(); mes.setDate(1);

  const esMismoDia = (fecha, ref) => {
    const f = parseFecha(fecha);
    if (!f) return false;
    return f.toDateString() === ref.toDateString();
  };

  const esDespuesDe = (fecha, ref) => {
    const f = parseFecha(fecha);
    if (!f) return false;
    return f >= ref;
  };

  const pedidosHoy    = filtrados.filter(p => esMismoDia(p.fecha || p['Fecha'], ahora));
  const pedidosAyer   = filtrados.filter(p => esMismoDia(p.fecha || p['Fecha'], ayer));
  const pedidosSemana = filtrados.filter(p => esDespuesDe(p.fecha || p['Fecha'], semana));
  const pedidosMes    = filtrados.filter(p => esDespuesDe(p.fecha || p['Fecha'], mes));

  const sumar = arr => arr.reduce((s, p) => s + Number(p.total || p['Total'] || 0), 0);

  // Servicios más pedidos
  const servicios = {};
  filtrados.forEach(p => {
    const tipo = p.tipo || p['Tipo'] || 'Otros';
    servicios[tipo] = (servicios[tipo] || 0) + 1;
  });

  const topServicios = Object.entries(servicios)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const promedioTicket = filtrados.length
    ? Math.round(sumar(filtrados) / filtrados.length)
    : 0;

  return {
    totalPedidos: filtrados.length,
    pedidosHoy: pedidosHoy.length,
    pedidosAyer: pedidosAyer.length,
    pedidosSemana: pedidosSemana.length,
    pedidosMes: pedidosMes.length,
    ingresoHoy: sumar(pedidosHoy),
    ingresoAyer: sumar(pedidosAyer),
    ingresoSemana: sumar(pedidosSemana),
    ingresoMes: sumar(pedidosMes),
    ingresoTotal: sumar(filtrados),
    topServicios,
    promedioTicket
  };
}

// ── CONSULTA IA ───────────────────────────────────────────────
async function consultarAdmin(pregunta, pedidos, clientes) {
  try {
    const metricas = calcularMetricas(pedidos);
    const fmt = n => `$${Number(n).toLocaleString('es-CO')}`;

    const contexto = `
Eres el asistente del negocio "${config.NOMBRE_NEGOCIO}".
Responde en español colombiano, claro y útil.

📊 MÉTRICAS:
- Pedidos hoy: ${metricas.pedidosHoy}
- Ingresos hoy: ${fmt(metricas.ingresoHoy)}
- Total pedidos: ${metricas.totalPedidos}
- Ticket promedio: ${fmt(metricas.promedioTicket)}

🏆 Top servicios:
${metricas.topServicios.map((s,i)=>`${i+1}. ${s[0]} (${s[1]})`).join('\n')}
`;

    // ❌ SIN IA
    if (!API_KEY) {
      return `⚠️ IA no configurada.

📊 Datos:
• Pedidos hoy: ${metricas.pedidosHoy}
• Ingresos hoy: ${fmt(metricas.ingresoHoy)}
• Total pedidos: ${metricas.totalPedidos}
`;
    }

    // ❌ SIN FETCH
    if (!fetchFn) {
      return '❌ Error: Instala node-fetch o usa Node 18+';
    }

    const response = await fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: getAnthropicHeaders(),
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 500,
        system: contexto,
        messages: [{ role: 'user', content: pregunta }],
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('Error Anthropic:', error);
      return '❌ Error consultando IA.';
    }

    const data = await response.json();
    return data?.content?.[0]?.text || 'Sin respuesta IA';

  } catch (err) {
    console.error('Error IA:', err.message);
    return '😔 Error interno en IA.';
  }
}

// ── EXPORTACIONES ──────────────────────────────────────────────
module.exports = {
  leerPedidos,
  leerClientes,
  calcularMetricas,
  consultarAdmin
};