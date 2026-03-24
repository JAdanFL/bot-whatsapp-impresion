'use strict';
// ============================================================
//  BOT DE IMPRESIONES - WhatsApp
//  Punto de entrada principal
// ============================================================

const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode     = require('qrcode-terminal');
const cron       = require('node-cron');
const config     = require('./config');
const flujo      = require('./src/flujo');
const panel      = require('./src/panel');
const catalogo   = require('./src/catalogo');
const clientesMod = require('./src/clientes');
const admin      = require('./src/admin');
const { limpiarSesionesInactivas, estadisticas } = require('./src/sesiones');
const { inicializarCarpeta } = require('./src/pdf');

// ── Banner ───────────────────────────────────────────────────
console.log('\n');
console.log('╔════════════════════════════════════════════╗');
console.log('║   🖨️   BOT DE IMPRESIONES - WhatsApp       ║');
console.log(`║   🏪 ${config.NOMBRE_NEGOCIO.padEnd(39)}║`);
console.log('╚════════════════════════════════════════════╝');
console.log('\n');

// ── Reparar históricos de clientes (normalización + backup) ──
(async () => {
  try {
    const resultado = await clientesMod.repararClientesHistorico();
    console.log('✅', resultado);
  } catch (e) {
    console.warn('⚠️ No se pudo reparar clientes históricos:', e.message);
  }
})();

// ── Iniciar panel web ────────────────────────────────────────
panel.iniciarPanel(() => estadisticas().sesionesActivas);
panel.setBotStatus('iniciando');

// ── Cliente WhatsApp ─────────────────────────────────────────
const client = new Client({
  authStrategy: new LocalAuth({ dataPath: './sesion' }),

  // Opciones de WhatsApp Web — evita subir estados y otros problemas
  webVersionCache: {
    type: 'remote',
    remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html',
  },
  webVersion: '2.2412.54',

  // Ignorar mensajes de estado/broadcast completamente
  restartOnAuthFail: true,

  puppeteer: {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-first-run',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
    ],
  },
});

// ── Eventos ──────────────────────────────────────────────────

client.on('qr', async (qr) => {
  panel.setBotStatus('esperando-qr');
  console.log('\n📱 QR generado — ábrelo en el panel web para escanearlo\n');

  // Generar QR como imagen base64 para el panel web
  try {
    const QRCode = require('qrcode');
    const qrBase64 = await QRCode.toDataURL(qr, {
      width: 300,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });
    panel.setQR(qrBase64);
    console.log('   Abre el panel en tu navegador para ver el QR:');
    console.log('   http://localhost:3000\n');
  } catch (e) {
    // Fallback: mostrar en consola si falla la generación de imagen
    const qrcode = require('qrcode-terminal');
    qrcode.generate(qr, { small: true });
  }
});

client.on('authenticated', () => {
  console.log('🔐 Autenticación exitosa...');
  panel.setBotStatus('conectando');
  panel.clearQR(); // Quitar el QR del panel
});

client.on('auth_failure', () => {
  console.error('❌ Error de autenticación. Borra la carpeta ./sesion y vuelve a ejecutar.');
  panel.setBotStatus('error');
});

client.on('ready', async () => {
  console.log('\n✅ ¡BOT ACTIVO Y LISTO!\n');
  console.log(`📞 Número: ${client.info.wid.user}`);
  console.log(`🏪 Negocio: ${config.NOMBRE_NEGOCIO}`);
  console.log('─────────────────────────────────────────────\n');

  panel.setBotStatus('activo');
  panel.setClientInfo(client.info.wid.user);
  flujo.setClient(client); // ← pasar client al módulo de flujo

  await inicializarCarpeta();
  await catalogo.inicializarCatalogo();
  console.log('💬 Esperando mensajes...\n');
});

client.on('message', async (msg) => {
  try {
    // Registrar mensaje en el panel
    if (!msg.fromMe && !msg.from.includes('@g.us') && !msg.from.includes('@broadcast')) {
      panel.agregarMensaje({
        hora:   new Date().toLocaleTimeString('es-CO'),
        numero: msg.from.replace('@c.us', ''),
        texto:  (msg.body || '[archivo]').substring(0, 60),
      });
    }
    await flujo.manejarMensaje(msg, client);
  } catch (err) {
    console.error(`❌ Error: ${err.message}`);
  }
});

client.on('disconnected', (reason) => {
  console.log('⚠️  Desconectado:', reason);
  panel.setBotStatus('desconectado');
  setTimeout(() => client.initialize().catch(console.error), 5000);
});

// ── Tareas programadas ────────────────────────────────────────
cron.schedule('*/5 * * * *', () => limpiarSesionesInactivas());

// Resumen automático de cierre a las 9:30 PM
cron.schedule('30 21 * * *', async () => {
  if (!config.NUMERO_DUENO) return;
  console.log('📊 Enviando resumen automático de cierre...');
  try {
    const confirmaciones = require('./src/confirmaciones');

    // Cerrar pendientes del día anterior
    await confirmaciones.cerrarPendientesAnteriores();

    // Generar resumen de ventas
    const resumen = await admin.generarResumenCierre();

    // Obtener métricas de confirmaciones
    const metricasConf = await confirmaciones.metricas();

    if (resumen) {
      const mensajeCompleto = resumen + '\n\n' + metricasConf.resumenTexto;
      await client.sendMessage(`${config.NUMERO_DUENO}@c.us`, mensajeCompleto);
      console.log('✅ Resumen de cierre enviado');
    }
  } catch (e) {
    console.error('Error enviando resumen:', e.message);
  }
});

// ── Manejo de errores ─────────────────────────────────────────
process.on('uncaughtException',  (e) => console.error('❌ Error:', e.message));
process.on('unhandledRejection', (e) => console.error('❌ Rechazo:', e));
process.on('SIGINT', async () => {
  console.log('\n🛑 Cerrando bot...');
  await client.destroy();
  process.exit(0);
});

// ── Iniciar ───────────────────────────────────────────────────
console.log('⚙️  Iniciando WhatsApp Web...');
client.initialize();
