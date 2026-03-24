'use strict';
// ============================================================
//  PANEL WEB — Dashboard rediseñado
// ============================================================

const http = require('http');
const fs   = require('fs-extra');
const path = require('path');
const config = require('../config');
const admin = require('./admin');

// Números a excluir de estadísticas y lista de clientes
const NUMEROS_EXCLUIDOS = ['3043213747', '3004112015', '3332361228'];

let botStatus        = 'iniciando';
let clientInfo       = null;
let qrActual         = null;
let mensajesRecientes = [];

function setBotStatus(status) { botStatus = status; }
function setClientInfo(info)  { clientInfo = info; }
function setQR(qrBase64)      { qrActual = qrBase64; }
function clearQR()            { qrActual = null; }

function agregarMensaje(msg) {
  // No registrar mensajes de números excluidos
  if (NUMEROS_EXCLUIDOS.some(n => msg.numero?.includes(n))) return;
  mensajesRecientes.unshift(msg);
  if (mensajesRecientes.length > 50) mensajesRecientes.pop();
}

// ── Leer datos ────────────────────────────────────────────────
async function leerPedidos() {
  try {
    const ruta = path.join(config.PEDIDOS_DIR, 'pedidos.json');
    if (await fs.pathExists(ruta)) return await fs.readJSON(ruta);
  } catch (e) {}
  return [];
}

async function leerClientes() {
  try {
    const ruta = path.join(config.PEDIDOS_DIR, 'clientes.json');
    if (await fs.pathExists(ruta)) return await fs.readJSON(ruta);
  } catch (e) {}
  return {};
}

function calcularStats(pedidos, sesionesActivas) {
  // Filtrar pedidos de números excluidos
  const pedidosFiltrados = pedidos.filter(p => {
    const num = String(p['Cliente (Tel)'] || p.cliente || '');
    return !NUMEROS_EXCLUIDOS.some(ex => num.includes(ex));
  });

  const hoy = new Date();
  const hoyStr = hoy.toLocaleDateString('es-CO', { day:'2-digit', month:'2-digit', year:'numeric' });

  const pedidosHoy = pedidosFiltrados.filter(p => {
    const fecha = String(p.fecha || p['Fecha'] || '');
    return fecha.includes(hoy.getDate()) && fecha.includes(hoy.getMonth()+1);
  });

  const ingresoTotal = pedidosFiltrados.reduce((s,p) => s + Number(p.total || p['Total'] || 0), 0);
  const ingresoHoy   = pedidosHoy.reduce((s,p) => s + Number(p.total || p['Total'] || 0), 0);

  return {
    totalPedidos:   pedidosFiltrados.length,
    pedidosHoy:     pedidosHoy.length,
    ingresoHoy,
    ingresoTotal,
    sesionesActivas,
  };
}

function calcularClientesFrecuentes(clientes) {
  return Object.values(clientes)
    .filter(c => !NUMEROS_EXCLUIDOS.some(ex => c.numero?.includes(ex)))
    .filter(c => c.totalPedidos > 0)
    .sort((a, b) => b.totalPedidos - a.totalPedidos)
    .slice(0, 10);
}

// ── HTML del panel ────────────────────────────────────────────
function generarHTML(pedidos, stats, clientes) {
  const estadoColor = botStatus === 'activo'      ? '#10b981'
                    : botStatus === 'iniciando'    ? '#f59e0b'
                    : botStatus === 'esperando-qr' ? '#3b82f6'
                    : botStatus === 'conectando'   ? '#8b5cf6'
                    : '#ef4444';

  const estadoTexto = botStatus === 'activo'      ? 'En línea'
                    : botStatus === 'iniciando'    ? 'Iniciando...'
                    : botStatus === 'esperando-qr' ? 'Esperando QR'
                    : botStatus === 'conectando'   ? 'Conectando...'
                    : 'Desconectado';

  const refreshTime = botStatus === 'esperando-qr' ? 10 : 30;
  const frecuentes  = calcularClientesFrecuentes(clientes);

  // ── QR Screen ──────────────────────────────────────────────
  if (qrActual) {
    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Vincular WhatsApp</title>
  <meta http-equiv="refresh" content="10">
  <link href="https://fonts.googleapis.com/css2?family=Syne:wght@400;700;800&family=DM+Sans:wght@300;400;500&display=swap" rel="stylesheet">
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{min-height:100vh;background:#0f172a;display:flex;align-items:center;justify-content:center;font-family:'DM Sans',sans-serif}
    .qr-card{background:#1e293b;border:1px solid #334155;border-radius:24px;padding:40px;text-align:center;max-width:420px;width:90%;box-shadow:0 25px 50px rgba(0,0,0,0.5)}
    .qr-icon{font-size:3rem;margin-bottom:16px}
    h1{font-family:'Syne',sans-serif;font-size:1.5rem;color:#f1f5f9;margin-bottom:8px}
    p{color:#94a3b8;font-size:0.9rem;line-height:1.6;margin-bottom:20px}
    .qr-wrap{background:#fff;border-radius:16px;padding:16px;display:inline-block;margin:16px 0}
    .qr-wrap img{width:220px;height:220px;display:block}
    .steps{background:#0f172a;border-radius:12px;padding:16px;text-align:left;margin-top:16px}
    .step{display:flex;align-items:flex-start;gap:10px;margin-bottom:8px;font-size:0.83rem;color:#cbd5e1}
    .step span{background:#3b82f6;color:#fff;border-radius:50%;width:20px;height:20px;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:0.7rem;font-weight:700}
    .refresh{color:#475569;font-size:0.75rem;margin-top:16px}
  </style>
</head>
<body>
  <div class="qr-card">
    <div class="qr-icon">📱</div>
    <h1>Vincular WhatsApp</h1>
    <p>Escanea el código con tu celular para activar el bot</p>
    <div class="qr-wrap"><img src="${qrActual}" alt="QR"></div>
    <div class="steps">
      <div class="step"><span>1</span><span>Abre WhatsApp en tu celular</span></div>
      <div class="step"><span>2</span><span>Toca los 3 puntos ⋮ → Dispositivos vinculados</span></div>
      <div class="step"><span>3</span><span>Toca "Vincular dispositivo"</span></div>
      <div class="step"><span>4</span><span>Apunta la cámara a este código</span></div>
    </div>
    <p class="refresh">Esta página se actualiza automáticamente cada 10 segundos</p>
  </div>
</body>
</html>`;
  }

  // ── Pedidos recientes filtrados ──────────────────────────────
  const pedidosFiltrados = pedidos
    .filter(p => !NUMEROS_EXCLUIDOS.some(ex => String(p['Cliente (Tel)'] || p.cliente || '').includes(ex)))
    .slice(-8).reverse();

  const filasPedidos = pedidosFiltrados.map(p =>
    `<tr>
      <td><span class="id-badge">${(p['ID Pedido']||p.id||'-').slice(-10)}</span></td>
      <td>${p['Fecha']||p.fecha||'-'}</td>
      <td><span class="tel">📞 ${p['Cliente (Tel)']||p.cliente||'-'}</span></td>
      <td>${p['Tipo']||p.tipo||'-'}</td>
      <td><strong>$${Number(p['Total']||p.total||0).toLocaleString('es-CO')}</strong></td>
      <td><span class="badge-status">${p['Estado']||p.estado||'✓'}</span></td>
    </tr>`
  ).join('') || '<tr><td colspan="6" class="empty">Sin pedidos aún</td></tr>';

  const filasMsg = mensajesRecientes.slice(0,8).map(m =>
    `<tr>
      <td><span class="hora">${m.hora}</span></td>
      <td><span class="tel">📞 ${m.numero}</span></td>
      <td class="msg-text">${m.texto}</td>
    </tr>`
  ).join('') || '<tr><td colspan="3" class="empty">Sin mensajes aún</td></tr>';

  // ── Clientes frecuentes ──────────────────────────────────────
  const filasFrecuentes = frecuentes.length > 0
    ? frecuentes.map((c, i) => {
        const medalla = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i+1}.`;
        const telefono = c.numero ? c.numero.replace(/[^0-9]/g,'') : 'Sin número';
        const nombreCache = config.CONTACTOS_CONOCIDOS?.[telefono] || config.CONTACTOS_CONOCIDOS?.['57'+telefono];
        const nombre  = c.nombre || nombreCache || `Cliente ${telefono}`;
        const gastado = Number(c.totalGastado || 0).toLocaleString('es-CO');
        return `<div class="cliente-row">
          <span class="medalla">${medalla}</span>
          <div class="cliente-info">
            <span class="cliente-nombre">${nombre}</span>
            <span class="cliente-tel">📞 ${telefono}</span>
          </div>
          <div class="cliente-stats">
            <span class="pedidos-count">${c.totalPedidos} pedidos</span>
            <span class="gastado">$${gastado}</span>
          </div>
        </div>`;
      }).join('')
    : '<p class="empty" style="padding:16px">Sin clientes frecuentes aún</p>';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${config.NOMBRE_NEGOCIO} — Panel</title>
  <meta http-equiv="refresh" content="${refreshTime}">
  <link href="https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,400&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg:       #0b1120;
      --surface:  #131c2e;
      --card:     #1a2640;
      --border:   #1e3052;
      --text:     #e2e8f0;
      --muted:    #64748b;
      --accent:   #38bdf8;
      --green:    #10b981;
      --yellow:   #f59e0b;
      --red:      #ef4444;
      --purple:   #8b5cf6;
    }
    * { margin:0; padding:0; box-sizing:border-box; }
    body { background:var(--bg); color:var(--text); font-family:'DM Sans',sans-serif; min-height:100vh; }

    /* ── Header ── */
    .header {
      background: linear-gradient(135deg, #0f2444 0%, #1a3a6b 50%, #0f2444 100%);
      border-bottom: 1px solid var(--border);
      padding: 0 24px;
      display: flex; align-items: center; justify-content: space-between;
      height: 64px; position: sticky; top: 0; z-index: 100;
    }
    .header-left { display:flex; align-items:center; gap:12px; }
    .logo { font-family:'Syne',sans-serif; font-size:1.1rem; font-weight:800; color:#fff; letter-spacing:-0.3px; }
    .logo span { color:var(--accent); }
    .status-pill {
      display:flex; align-items:center; gap:6px;
      background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.1);
      border-radius:999px; padding:4px 12px; font-size:0.78rem; color:var(--text);
    }
    .dot { width:8px; height:8px; border-radius:50%; background:${estadoColor}; box-shadow:0 0 8px ${estadoColor}; animation:pulse 2s infinite; }
    @keyframes pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.6;transform:scale(1.2)} }
    .tel-badge { font-size:0.78rem; color:var(--muted); }

    /* ── Layout ── */
    .container { max-width:1200px; margin:0 auto; padding:24px 16px; }

    /* ── Stat Cards ── */
    .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:12px; margin-bottom:24px; }
    .stat-card {
      background:var(--card); border:1px solid var(--border); border-radius:16px;
      padding:20px; position:relative; overflow:hidden;
      transition:transform .2s, box-shadow .2s;
    }
    .stat-card:hover { transform:translateY(-2px); box-shadow:0 8px 24px rgba(0,0,0,.3); }
    .stat-card::before { content:''; position:absolute; top:0; left:0; right:0; height:3px; }
    .stat-card.green::before  { background:var(--green); }
    .stat-card.blue::before   { background:var(--accent); }
    .stat-card.yellow::before { background:var(--yellow); }
    .stat-card.purple::before { background:var(--purple); }
    .stat-icon { font-size:1.5rem; margin-bottom:8px; }
    .stat-val  { font-family:'Syne',sans-serif; font-size:1.8rem; font-weight:800; line-height:1; }
    .stat-label{ font-size:0.78rem; color:var(--muted); margin-top:4px; text-transform:uppercase; letter-spacing:.5px; }

    /* ── Grid ── */
    .grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:16px; }
    .grid-3 { display:grid; grid-template-columns:2fr 1fr; gap:16px; margin-bottom:16px; }
    @media(max-width:768px) { .grid-2,.grid-3 { grid-template-columns:1fr; } }

    /* ── Sections ── */
    .section {
      background:var(--card); border:1px solid var(--border); border-radius:16px;
      overflow:hidden; margin-bottom:16px;
    }
    .section-header {
      padding:16px 20px; border-bottom:1px solid var(--border);
      display:flex; align-items:center; justify-content:space-between;
    }
    .section-title { font-family:'Syne',sans-serif; font-size:0.9rem; font-weight:700; letter-spacing:.3px; }
    .section-count { font-size:0.75rem; color:var(--muted); background:var(--surface); padding:2px 8px; border-radius:999px; }

    /* ── Tables ── */
    table { width:100%; border-collapse:collapse; font-size:0.82rem; }
    th { background:var(--surface); padding:10px 16px; text-align:left; color:var(--muted); font-weight:500; font-size:0.75rem; text-transform:uppercase; letter-spacing:.5px; }
    td { padding:10px 16px; border-bottom:1px solid rgba(255,255,255,0.04); }
    tr:last-child td { border-bottom:none; }
    tr:hover td { background:rgba(56,189,248,0.03); }
    .empty { text-align:center; color:var(--muted); padding:24px; }
    .id-badge { font-family:monospace; font-size:0.75rem; color:var(--accent); background:rgba(56,189,248,.1); padding:2px 6px; border-radius:4px; }
    .tel { color:var(--muted); font-size:0.8rem; }
    .hora { font-family:monospace; font-size:0.78rem; color:var(--accent); }
    .msg-text { color:var(--text); max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .badge-status { background:rgba(16,185,129,.15); color:#10b981; padding:2px 8px; border-radius:999px; font-size:0.72rem; font-weight:600; }

    /* ── Clientes frecuentes ── */
    .clientes-list { padding:8px 0; }
    .cliente-row {
      display:flex; align-items:center; gap:12px;
      padding:12px 20px; border-bottom:1px solid rgba(255,255,255,0.04);
      transition:background .15s;
    }
    .cliente-row:last-child { border-bottom:none; }
    .cliente-row:hover { background:rgba(56,189,248,0.04); }
    .medalla { font-size:1.2rem; width:28px; text-align:center; flex-shrink:0; }
    .cliente-info { flex:1; min-width:0; }
    .cliente-nombre { display:block; font-weight:500; font-size:0.88rem; color:var(--text); }
    .cliente-tel { font-size:0.75rem; color:var(--muted); }
    .cliente-stats { text-align:right; flex-shrink:0; }
    .pedidos-count { display:block; font-family:'Syne',sans-serif; font-size:0.85rem; font-weight:700; color:var(--accent); }
    .gastado { font-size:0.75rem; color:var(--green); }

    /* ── Refresh btn ── */
    .refresh-bar {
      text-align:center; padding:20px;
      display:flex; align-items:center; justify-content:center; gap:12px;
    }
    .btn-refresh {
      background:var(--accent); color:#0b1120; border:none; border-radius:999px;
      padding:10px 24px; font-family:'Syne',sans-serif; font-weight:700; font-size:0.85rem;
      cursor:pointer; transition:opacity .2s;
    }
    .btn-refresh:hover { opacity:.85; }
    .refresh-note { font-size:0.75rem; color:var(--muted); }

    .chat-launcher { position:fixed; bottom:20px; right:20px; width:60px; height:60px; border-radius:50%; border:none; background:#0d9488; color:#fff; font-size:1.8rem; box-shadow:0 6px 20px rgba(0,0,0,0.35); cursor:pointer; z-index:999; }
    .chat-widget { position:fixed; bottom:90px; right:20px; width:340px; max-width:calc(100% - 40px); background:#0f172a; border:1px solid #334155; border-radius:14px; box-shadow:0 8px 22px rgba(0,0,0,0.45); z-index:999; display:none; flex-direction:column; overflow:hidden; }
    .chat-header { background:#064e3b; color:#e2e8f0; font-weight:700; padding:12px 14px; display:flex; align-items:center; justify-content:space-between; }
    .chat-header img { height:26px; margin-right:8px; border-radius:6px; }
    .chat-messages { min-height:200px; max-height:260px; overflow:auto; padding:10px; color:#d1d5db; font-size:0.85rem; background:#020617; }
    .chat-bubble-sent, .chat-bubble-recv { border-radius:10px; padding:8px 10px; margin-bottom:8px; display:inline-block; max-width:85%; text-align:left; }
    .chat-bubble-sent { background:#065f46; color:#dcfce7; margin-left:auto; }
    .chat-bubble-recv { background:#1e293b; color:#e2e8f0; margin-right:auto; }
    .chat-send { display:flex; gap:6px; padding:10px; background:#111b2f; }
    .chat-send input { flex:1; padding:8px 10px; border:1px solid #334155; border-radius:8px; background:#0b1223; color:#f8fafc; }
    .chat-send button { background:#10b981; color:#050a0c; border:none; border-radius:8px; padding:8px 12px; cursor:pointer; }

  </style>
</head>
<body>

<div class="header">
  <div class="header-left">
    <div class="logo">
      ${config.LOGO_URL ? `<img src="${config.LOGO_URL}" alt="Logo" style="height:32px; border-radius:8px; margin-right:8px;">` : '🖨️'}
      <span>${config.NOMBRE_NEGOCIO}</span>
    </div>
      <span>${estadoTexto}</span>
    </div>
  </div>
  ${clientInfo ? `<span class="tel-badge">📞 ${clientInfo}</span>` : ''}
</div>

<div class="container">

  <!-- Stats -->
  <div class="stats">
    <div class="stat-card green">
      <div class="stat-icon">📋</div>
      <div class="stat-val">${stats.totalPedidos}</div>
      <div class="stat-label">Pedidos totales</div>
    </div>
    <div class="stat-card blue">
      <div class="stat-icon">📅</div>
      <div class="stat-val">${stats.pedidosHoy}</div>
      <div class="stat-label">Pedidos hoy</div>
    </div>
    <div class="stat-card yellow">
      <div class="stat-icon">💵</div>
      <div class="stat-val">$${Number(stats.ingresoHoy).toLocaleString('es-CO')}</div>
      <div class="stat-label">Ingresos hoy</div>
    </div>
    <div class="stat-card purple">
      <div class="stat-icon">💰</div>
      <div class="stat-val">$${Number(stats.ingresoTotal).toLocaleString('es-CO')}</div>
      <div class="stat-label">Ingresos totales</div>
    </div>
    <div class="stat-card blue">
      <div class="stat-icon">💬</div>
      <div class="stat-val">${stats.sesionesActivas}</div>
      <div class="stat-label">Activos ahora</div>
    </div>
  </div>

  <!-- Mensajes + Clientes frecuentes -->
  <div class="grid-3">
    <div class="section">
      <div class="section-header">
        <span class="section-title">💬 Mensajes recientes</span>
        <span class="section-count">${mensajesRecientes.length}</span>
      </div>
      <table>
        <thead><tr><th>Hora</th><th>Número</th><th>Mensaje</th></tr></thead>
        <tbody>${filasMsg}</tbody>
      </table>
    </div>

    <div class="section">
      <div class="section-header">
        <span class="section-title">🏆 Clientes frecuentes</span>
        <span class="section-count">${frecuentes.length}</span>
      </div>
      <div class="clientes-list">${filasFrecuentes}</div>
    </div>
  </div>

  <!-- Aquí queda el chat flotante del asistente -->
  <!-- Pedidos recientes -->
  <div class="section">
    <div class="section-header">
      <span class="section-title">📦 Últimos pedidos</span>
      <span class="section-count">${pedidosFiltrados.length}</span>
    </div>
    <table>
      <thead><tr><th>ID</th><th>Fecha</th><th>Cliente</th><th>Tipo</th><th>Total</th><th>Estado</th></tr></thead>
      <tbody>${filasPedidos}</tbody>
    </table>
  </div>

  <div class="refresh-bar">
    <button class="btn-refresh" onclick="location.reload()">🔄 Actualizar</button>
    <span class="refresh-note">Se actualiza automáticamente cada ${refreshTime}s</span>
  </div>

</div>

<button class="chat-launcher" id="chatLauncher" onclick="toggleChat()">💬</button>
<div class="chat-widget" id="chatWidget">
  <div class="chat-header">
    <div style="display:flex; align-items:center; gap:8px;">
      ${config.LOGO_URL ? `<img src="${config.LOGO_URL}" alt="Logo" style="width:22px;height:22px;border-radius:5px;">` : ''}
      Asistente Concorde
    </div>
    <button onclick="toggleChat()" style="background:none;border:none;color:#f8fafc;font-size:1.1rem;">✕</button>
  </div>
  <div class="chat-messages" id="chatMessages">
    <div class="chat-bubble-recv">Hola 👋 ¡Bienvenido al soporte del negocio! Escribe tu consulta (resumen, sugerencias, ideas, pedidos, etc.)</div>
  </div>
  <div class="chat-send">
    <input id="chatInput" type="text" placeholder="Escribe tu pregunta..." />
    <button onclick="sendChat()">Enviar</button>
  </div>
</div>

<script>
  function toggleChat() {
    const w = document.getElementById('chatWidget');
    const btn = document.getElementById('chatLauncher');
    if (w.style.display === 'flex') {
      w.style.display = 'none';
      btn.style.display = 'block';
    } else {
      w.style.display = 'flex';
      btn.style.display = 'none';
      document.getElementById('chatInput').focus();
    }
  }

  function appendMessage(text, type = 'recv') {
    const cont = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = type === 'sent' ? 'chat-bubble-sent' : 'chat-bubble-recv';
    div.textContent = text;
    cont.appendChild(div);
    cont.scrollTop = cont.scrollHeight;
  }

  async function sendChat() {
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!text) return;
    appendMessage(text, 'sent');
    input.value = '';

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: text }),
      });
      const data = await res.json();
      appendMessage(data.respuesta || data.error || 'No obtuve respuesta.');
    } catch (e) {
      appendMessage('Error de conexión: ' + (e.message || e));
    }
  }
</script>

</body>
</html>`;
}

// ── Servidor ──────────────────────────────────────────────────
function iniciarPanel(getSesionesActivas) {
  const server = http.createServer(async (req, res) => {
    if (req.url === '/api/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: botStatus, tieneQR: !!qrActual }));
      return;
    }

    if (req.url === '/api/health' && req.method === 'GET') {
      const [pedidos, clientes] = await Promise.all([leerPedidos(), leerClientes()]);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: botStatus,
        pedidos: pedidos.length,
        clientes: Object.keys(clientes).length,
        version: config.VERSION || '1.0.0',
        timestamp: new Date().toISOString(),
      }));
      return;
    }

    if (req.url === '/api/chat' && req.method === 'POST') {
      try {
        let body = '';
        for await (const chunk of req) body += chunk;
        const { texto } = JSON.parse(body || '{}');

        if (!texto || typeof texto !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Texto de consulta inválido' }));
          return;
        }

        const [pedidos, clientes] = await Promise.all([leerPedidos(), leerClientes()]);
        const respuesta = await admin.consultarAdmin(texto, pedidos, clientes);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ respuesta }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Error servidor', detalle: e.message }));
      }
      return;
    }

    const [pedidos, clientes] = await Promise.all([leerPedidos(), leerClientes()]);
    const stats = calcularStats(pedidos, getSesionesActivas());
    const html  = generarHTML(pedidos, stats, clientes);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    const { networkInterfaces } = require('os');
    const nets = networkInterfaces();
    let ip = 'localhost';
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal) ip = net.address;
      }
    }
    console.log(`\n📱 Panel web activo:`);
    console.log(`   • PC:     http://localhost:${PORT}`);
    console.log(`   • Celular: http://${ip}:${PORT}\n`);
  });

  return server;
}

module.exports = { iniciarPanel, setBotStatus, setClientInfo, setQR, clearQR, agregarMensaje };
