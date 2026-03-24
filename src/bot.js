'use strict';

const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const path = require('path');
const fs = require('fs');

const sessionManager = require('./sessionManager');
const messageHandler = require('./messageHandler');
const { log } = require('./logger');
const config = require('../config');

// Crear carpetas necesarias
[config.PEDIDOS_DIR, config.ARCHIVOS_DIR, path.join(__dirname, '../logs')].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: path.join(__dirname, '../.wwebjs_auth') }),
  puppeteer: {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ]
  }
});

client.on('qr', (qr) => {
  console.clear();
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║   🖨️  BOT DE IMPRESIONES - WhatsApp      ║');
  console.log('╚══════════════════════════════════════════╝\n');
  console.log('📱 Escanea este código QR con tu WhatsApp:\n');
  qrcode.generate(qr, { small: true });
  console.log('\n⏳ Esperando conexión...\n');
});

client.on('authenticated', () => {
  log('✅ Autenticación exitosa');
  console.log('\n✅ ¡Autenticado correctamente!\n');
});

client.on('auth_failure', (msg) => {
  log(`❌ Error de autenticación: ${msg}`, 'ERROR');
  console.error('❌ Error de autenticación:', msg);
});

client.on('ready', () => {
  log('🚀 Bot iniciado y listo');
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║   ✅ BOT CONECTADO Y FUNCIONANDO         ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  💵 Precio B/N:    $${String(config.PRECIO_BN).padEnd(20)}║`);
  console.log(`║  🎨 Precio Color:  $${String(config.PRECIO_COLOR).padEnd(20)}║`);
  console.log(`║  📁 Carpeta:       ${config.PEDIDOS_DIR.slice(-20).padEnd(20)}║`);
  console.log('╚══════════════════════════════════════════╝\n');
});

client.on('message', async (message) => {
  try {
    await messageHandler.handle(client, message, sessionManager);
  } catch (error) {
    log(`Error procesando mensaje de ${message.from}: ${error.message}`, 'ERROR');
    console.error('Error en mensaje:', error);
  }
});

client.on('disconnected', (reason) => {
  log(`⚠️ Bot desconectado: ${reason}`, 'WARN');
  console.log('\n⚠️  Bot desconectado:', reason);
  console.log('🔄 Reiniciando en 5 segundos...\n');
  setTimeout(() => client.initialize(), 5000);
});

process.on('SIGINT', async () => {
  console.log('\n\n🛑 Cerrando bot...');
  await client.destroy();
  process.exit(0);
});

log('Iniciando bot...');
client.initialize();
