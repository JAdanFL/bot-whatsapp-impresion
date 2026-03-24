'use strict';
// ============================================================
//  FLUJO PRINCIPAL DEL BOT - TODOS LOS SERVICIOS
// ============================================================

const config      = require('../config');
const sessionMgr  = require('./sesiones');
const pdfHandler  = require('./pdf');
const pedidosMgr  = require('./pedidos');
const impresora   = require('./impresora');
const analizador  = require('./analizador');
const anticipo    = require('./anticipo');
const clientes    = require('./clientes');
const horarios    = require('./horarios');
const visionIA    = require('./visionIA');
const modoManual  = require('./modoManual');
const audioMod    = require('./audio');
const catalogo    = require('./catalogo');
const cerebro     = require('./cerebro');
const convertidor = require('./convertidor');
const admin       = require('./admin');
const confirmMod  = require('./confirmaciones');
const defensa     = require('./defensa');

const { ESTADOS } = sessionMgr;

// ── Control de duplicados y spam por cliente ────────────────
const ultimaActividadCliente = new Map();

function esMensajeRepetido(clienteId, texto, estadoActual) {
  if (!clienteId) return false;
  const ahora = Date.now();
  const registro = ultimaActividadCliente.get(clienteId);
  const normal = (texto || '').trim().toLowerCase();

  if (registro) {
    const mismoTexto = registro.texto === normal;
    const mismaFase = registro.estado === estadoActual;
    const delta = ahora - registro.tiempo;

    // Evitar solo si el cliente repite exactamente el mismo texto en la misma fase
    if ((mismoTexto && mismaFase && delta < 30000) || delta < 1000) {
      return true;
    }
  }

  ultimaActividadCliente.set(clienteId, { texto: normal, tiempo: ahora, estado: estadoActual });
  return false;
}

// ── Helpers ──────────────────────────────────────────────────

function normalizar(texto) {
  return (texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function contienePalabraClave(texto) {
  const norm = normalizar(texto);
  return config.PALABRAS_CLAVE.some(p => norm.includes(normalizar(p)));
}

function esConsulta(texto) {
  const norm = normalizar(texto);
  return (config.PALABRAS_CONSULTA || []).some(p => norm.includes(normalizar(p)));
}

function formatPrecio(valor) {
  return `$${Number(valor).toLocaleString('es-CO')}`;
}

// ── Detectar servicio desde el mensaje ───────────────────────

/** Detecta si el cliente pide impresión + fotocopias combinadas */
/** Detecta si el cliente pide doble cara */
function detectarDobleCara(texto) {
  const t = normalizar(texto);
  return t.includes('doble cara') || t.includes('doble faz') ||
         t.includes('ambas caras') || t.includes('dos caras') ||
         t.includes('por los dos lados') || t.includes('por ambos lados') ||
         t.includes('duple') || t.includes('duplex');
}

/** Detecta rango de páginas tipo "del 1 al 10" o "de la 3 a la 8" */
function detectarRangoPaginas(texto, totalPaginas) {
  const t = normalizar(texto);
  const match = t.match(/(?:del?|desde|p[aá]gina)\s*(\d+)\s*(?:al?|hasta|a la?)\s*(\d+)/);
  if (match) {
    const desde = parseInt(match[1]);
    const hasta = parseInt(match[2]);
    if (desde >= 1 && hasta >= desde && hasta <= totalPaginas) {
      return { desde, hasta, cantidad: hasta - desde + 1 };
    }
  }
  return null;
}

/** Calcula descuento doble cara si aplica */
function calcularDescuentoDobleCara(totalHojas) {
  const cfg = config.IMPRESION.DOBLE_CARA;
  if (totalHojas >= cfg.DESCUENTO_DESDE) {
    return cfg.DESCUENTO;
  }
  return 0;
}

function detectarCombo(texto) {
  const t = normalizar(texto);
  const palabrasNum = { 'una': 1, 'un': 1, 'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5 };
  const toNum = v => parseInt(v) || palabrasNum[v] || 1;

  const patrones = [
    /(\w+)\s*(impresion|impresiones|original|imprimir)\s*(y|con|mas|más|\+)?\s*(\w+)\s*(copia|copias|fotocopia|fotocopias)/,
    /(\w+)\s*(copia|copias|fotocopia|fotocopias)\s*(y|con|mas|más|\+)?\s*(\w+)\s*(impresion|impresiones|original)/,
  ];

  for (const patron of patrones) {
    const match = t.match(patron);
    if (match) {
      const esImpPrimero = match[2]?.match(/impresion|original|imprimir/);
      return {
        impresiones: esImpPrimero ? toNum(match[1]) : toNum(match[4]),
        fotocopias:  esImpPrimero ? toNum(match[4]) : toNum(match[1]),
      };
    }
  }
  return null;
}

function detectarServicio(texto) {
  const t = normalizar(texto);

  if (t.match(/combo|promocion|pack/)) {
    if (t.match(/llavero/) && t.match(/taza/) && t.match(/camiseta/)) return 'COMBO_LLT';
    if (t.match(/llavero/) && t.match(/taza/)) return 'COMBO_LT';
    if (t.match(/llavero/) && t.match(/camiseta/)) return 'COMBO_LC';
    if (t.match(/taza/) && t.match(/camiseta/)) return 'COMBO_TC';
    return 'MENU_GENERAL';
  }

  if (t.match(/fotocopia|xerox|sacar copia/))           return 'FOTOCOPIA';
  if (t.match(/cedula|cédula|cc |documento.*copia|copia.*documento|copia.*cedula|copia.*cédula|sacar.*cedula|sacar.*cédula/)) return 'COPIA_CEDULA';
  if (t.match(/llaverolibro|llavero.*libro|libro.*llavero/)) return 'LLAVERO_LIBRO';
  if (t.match(/llavero/))                               return 'LLAVERO';
  if (t.match(/retrato/))                               return 'RETRATO';
  if (t.match(/taza|mug/))                              return 'TAZA';
  if (t.match(/camiseta|camisa/))                       return 'CAMISETA';
  if (t.match(/tarjeta.*(amor|dedicatoria)|dedicatoria/)) return 'TARJETA_AMOR';
  if (t.match(/tarjeta.*(presentacion|corporativa|negocio|empresa)|tarjeta de presentacion/)) return 'TARJETA_PRESENTACION';
  if (t.match(/laminacion|laminación|laminar|plastif/)) return 'LAMINACION';
  if (t.match(/3x4|carnet|foto.*documento|cedula.*foto/)) return 'FOTOS_3X4';
  if (t.match(/fotografica|fotografía|fotograf|retrato|foto.*imprimir|imprimir.*foto/)) return 'FOTOGRAFICA';
  if (t.match(/adhesivo|sticker|vinil/))                return 'ADHESIVO';
  if (t.match(/cartulina/))                             return 'CARTULINA';
  if (t.match(/hoja de vida|curriculum|cv\b|hv\b|vitae/)) return 'HOJA_DE_VIDA';
  if (t.match(/carta|peticion|petición|redact|solicitud|documento/)) return 'DOCUMENTO';
  if (t.match(/resultado|medico|médico|examen|clinica|laboratorio/)) return 'RESULTADOS';
  if (t.match(/imprimir|impresion|impresión|pdf|imprime/)) return 'IMPRESION';

  return null;
}

// ── Manejador principal ───────────────────────────────────────

// Timers de recordatorio por cliente { clienteId -> { timerId, fase } }
const timersRecordatorio = new Map();

function iniciarRecordatorio(clienteId, pregunta) {
  if (timersRecordatorio.has(clienteId)) {
    const data = timersRecordatorio.get(clienteId);
    clearTimeout(data.timerId);
  }

  const timerFunc = async (fase) => {
    const sesion = sessionMgr.obtenerSesion(clienteId);
    if (!sesion || sesion.estado === 'FINALIZADO') {
      timersRecordatorio.delete(clienteId);
      return;
    }

    if (fase === 1) {
      // 1er recordatorio: avisar al cliente y al dueño
      try {
        await botClient.sendMessage(clienteId,
          `👋 Hola, no recibimos respuesta tuya. Si necesitas algo, vuelve a escribirnos. 😊`
        );
      } catch (e) {}

      if (config.NUMERO_DUENO && botClient) {
        try {
          const clienteClean = clientes.normalizarNumero(clienteId) || clienteId.replace('@c.us','').replace('@lid','').replace('@newsletter','');
          await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
            `📌 Cliente *${clienteClean || 'desconocido'}* no respondió al último mensaje. ` +
            `El bot se cierra automáticamente para no preguntar más.`
          );
        } catch (e) {}
      }

      // Enviar a dueño acción de cierre y opción de venta manual
      if (config.NUMERO_DUENO && botClient) {
        try {
          await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
            `💡 Si ya atendiste al cliente en el local, responde:
` +
            `*VENTA ${clienteId.replace('@c.us','')} <monto> <servicio>*`
          );
        } catch (e) {}
      }

      // Push finalizador a 2 min (no más preguntas al cliente)
      const timer2 = setTimeout(() => timerFunc(2), 2 * 60 * 1000);
      timersRecordatorio.set(clienteId, { timerId: timer2, fase: 2 });
    } else {
      // fase 2: cerrar la sesión con despedida amable
      try {
        await botClient.sendMessage(clienteId,
          `🙏 Gracias por escribirnos. Si necesitas algo más, estaremos listos para ayudarte cuando vuelvas.`
        );
      } catch (e) {}

      sessionMgr.actualizarSesion(clienteId, { estado: ESTADOS.FINALIZADO });
      sessionMgr.eliminarSesion(clienteId);
      timersRecordatorio.delete(clienteId);
    }
  };

  const timer1 = setTimeout(() => timerFunc(1), 3 * 60 * 1000); // 3 minutos
  timersRecordatorio.set(clienteId, { timerId: timer1, fase: 1 });
}

function cancelarRecordatorio(clienteId) {
  if (timersRecordatorio.has(clienteId)) {
    const data = timersRecordatorio.get(clienteId);
    clearTimeout(data.timerId);
    timersRecordatorio.delete(clienteId);
  }
}

// Set de mensajes ya procesados (evita doble procesamiento)
const mensajesProcesados = new Set();

async function manejarMensaje(msg, client) {
  const clienteId = msg.from;

  // Deduplicar mensajes — evitar procesar el mismo mensaje dos veces
  const msgKey = `${msg.id?.id || msg.id}`;
  if (msgKey && mensajesProcesados.has(msgKey)) return;
  if (msgKey) {
    mensajesProcesados.add(msgKey);
    // Limpiar después de 30 segundos para no acumular memoria
    setTimeout(() => mensajesProcesados.delete(msgKey), 30000);
  }

  // ── Filtros globales — ignorar siempre ───────────────────
  if (!clienteId) return;
  if (clienteId.includes('@g.us'))        return; // Grupos
  if (clienteId.includes('@broadcast'))   return; // Estados/broadcast
  if (clienteId === 'status@broadcast')   return; // Estados WhatsApp
  if (msg.isStatus)                       return; // Estados explícitos

  // Texto entrante siempre disponible para comandos y IA
  let texto = (msg.body || '').trim();

  const sesion = sessionMgr.obtenerSesion(clienteId);

  // Evitar respuestas repetidas a mensajes idénticos enviados por el cliente
  if (msg.fromMe === false && esMensajeRepetido(clienteId, texto, sesion?.estado)) {
    console.log(`⏳ Ignorado mensaje repetido de ${clienteId}: "${texto.substring(0,50)}"`);
    return;
  }

  // ── COMANDO LISTO (respuesta del dueño para trabajos Epson) ─
  if (msg.fromMe === false && clienteId === `${config.NUMERO_DUENO}@c.us`) {
    const t = normalizar(texto);

    // ── Respuesta SI/NO a confirmación de venta ───────────────
    if (t === 'si' || t === 'no') {
      const pendiente = confirmMod.getPendienteMasReciente();
      if (pendiente) {
        const [pedidoId, datos] = pendiente;
        const resultado = await confirmMod.procesarRespuesta(texto, pedidoId);
        if (resultado) {
          confirmMod.deletePendiente(pedidoId);
          if (resultado.realizada) {
            await msg.reply(
              `✅ *Venta confirmada*\n` +
              `🆔 ${pedidoId} — ${formatPrecio(datos.total)}\n` +
              `_Registrada en el resumen del día._`
            );
          } else {
            await msg.reply(
              `❌ *Venta no realizada*\n` +
              `🆔 ${pedidoId}\n` +
              `_Registrada como no concretada._`
            );
          }
          return;
        }
      }
    }

    // ── Consultas de administración (IA analítica) ────────────
    if (admin.esConsultaAdmin(texto)) {
      try {
        await msg.reply('🤔 Consultando datos...');
        const [pedidos, clientesData] = await Promise.all([
          admin.leerPedidos(),
          admin.leerClientes(),
        ]);
        const respuesta = await admin.consultarAdmin(texto, pedidos, clientesData);
        await msg.reply(respuesta);
      } catch (e) {
        await msg.reply('😔 Error consultando los datos.');
      }
      return;
    }
    if (t.startsWith('listo')) {
      const partes  = texto.trim().split(/\s+/);
      const numero  = partes[1] ? partes[1].replace(/[^0-9]/g, '') : null;
      if (numero) {
        const destinatario = `${numero}@c.us`;
        try {
          await botClient.sendMessage(destinatario,
            `✅ *¡Tu pedido está listo!*\n\n` +
            `Puedes pasar a recogerlo cuando quieras. 😊\n\n` +
            `🏪 *${config.NOMBRE_NEGOCIO}*\n` +
            `_${horarios.textoHorarios()}_`
          );
          await msg.reply(`✅ Cliente ${numero} notificado correctamente.`);
          sessionMgr.eliminarSesion(destinatario);
        } catch (e) {
          await msg.reply(`❌ No pude notificar al cliente. Número: ${numero}`);
        }
      } else {
        await msg.reply(`⚠️ Escribe el número del cliente así:\n*LISTO 3001234567*`);
      }
      return;
    }

    // ── Comandos de modo manual ───────────────────────────────
    const resultadoComando = await modoManual.procesarComando(
      texto, botClient, config, sessionMgr
    );
    if (resultadoComando.procesado) {
      await msg.reply(resultadoComando.respuesta);
      return;
    }
  }

  // ── Detección automática: el dueño respondió manualmente ──
  // Si el dueño escribe directamente a un cliente, pausar el bot
  if (msg.fromMe && !msg.from.includes('@g.us')) {
    const clienteAfectado = msg.to;
    if (clienteAfectado && clienteAfectado !== `${config.NUMERO_DUENO}@c.us`) {
      if (!modoManual.estaEnManual(clienteAfectado)) {
        modoManual.activarManual(clienteAfectado, 'automático');
        console.log(`🤝 Dueño respondió a ${clienteAfectado} — bot pausado automáticamente`);
      } else {
        modoManual.refrescarManual(clienteAfectado);
        console.log(`🕑 Dueño continúa en modo manual para ${clienteAfectado}`);
      }
    }
    return;
  }

  // Ignorar mensajes propios que no sean comandos
  if (msg.fromMe) return;

  // ── Verificar si el cliente está en modo manual ───────────
  if (modoManual.estaEnManual(clienteId)) {
    modoManual.refrescarManual(clienteId);
    console.log(`⏸️  Modo manual activo para ${clienteId} — bot silenciado (refrescado)`);
    return;
  }

  // Cancelar recordatorio al recibir respuesta
  cancelarRecordatorio(clienteId);

  // sesion ya fue obtenido y usado arriba para esMensajeRepetido



  // ── Transcribir audio si el cliente envió un mensaje de voz ─
  if (msg.hasMedia && (msg.type === 'ptt' || msg.type === 'audio')) {
    try {
      const media = await msg.downloadMedia();
      if (media) {
        await msg.reply('🎤 Escuchando tu mensaje de voz...');
        const transcripcion = await audioMod.transcribirAudio(media.data, media.mimetype);
        await audioMod.guardarAudio(media.data, clienteId, media.mimetype);

        if (transcripcion) {
          texto = transcripcion;
          await msg.reply(`📝 Entendí: _"${transcripcion}"_`);
          console.log(`🎤 [${clienteId.replace('@c.us','')}] Audio: "${transcripcion.substring(0,60)}"`);
        } else {
          await msg.reply(
            `😔 No pude entender bien el audio.\n` +
            `¿Puedes escribirme lo que necesitas? 😊`
          );
          return;
        }
      }
    } catch (e) {
      console.error('Error procesando audio:', e.message);
      await msg.reply('😔 No pude procesar el audio. ¿Puedes escribirme?');
      return;
    }
  }

  console.log(`📩 [${clienteId.replace('@c.us','')}] Estado: ${sesion.estado} | "${texto.substring(0,60)}"`);

  // ── Generar menú ─────────────────────────────────────────
  function generarMenu() {
    return (
      `¡Hola! Aquí puedes elegir fácil lo que necesitas.\n\n` +
      `*📄 Impresión y copias*\n` +
      `1️⃣ Impresión de PDF\n` +
      `2️⃣ Fotocopias\n` +
      `3️⃣ Copia de cédula\n` +
      `4️⃣ Fotos 3x4\n` +
      `5️⃣ Impresión fotográfica\n` +
      `6️⃣ Adhesivo / sticker\n` +
      `7️⃣ Cartulina\n` +
      `8️⃣ Laminación\n\n` +
      `*🎨 Personalizados*\n` +
      `9️⃣ Llavero personalizado\n` +
      `1️⃣0️⃣ Taza/mug personalizado\n` +
      `1️⃣1️⃣ Camiseta personalizada\n` +
      `1️⃣2️⃣ Tarjeta de amor/dedicatoria\n` +
      `1️⃣3️⃣ Tarjeta de presentación\n` +
      `1️⃣4️⃣ Retrato personalizado\n` +
      `1️⃣5️⃣ Llavero tipo libro\n\n` +
      `*📋 Otros*\n` +
      `*📋 Otros*\n` +
      `1️⃣5️⃣ Hoja de vida\n` +
      `1️⃣6️⃣ Redacción de textos\n` +
      `1️⃣7️⃣ Resultados médicos\n\n` +
      `También puedes escribir algo como: \n` +
      `"Quiero un llavero tipo libro" o "Necesito imprimir una hoja".\n` +
      `_Número o texto, lo entiendo y te guío paso a paso._ 😊`
    );
  }

  // ── INICIO: activar bot con IA ───────────────────────────
  if (sesion.estado === ESTADOS.INICIO) {
    if (!texto && !msg.hasMedia) return;
    if (texto.length < 2 && !msg.hasMedia) return;

    const avisoHorario = horarios.mensajeHorario();
    if (avisoHorario) await msg.reply(avisoHorario);

    const numLimpio  = clienteId.replace('@c.us','').replace(/[^0-9]/g,'');
    const esExcluido = (config.NUMEROS_EXCLUIDOS || []).some(n => n.replace(/[^0-9]/g,'') === numLimpio);

    if (!esExcluido) {
      const esNuevo = await clientes.esDesconocido(clienteId);
      if (esNuevo && config.NUMERO_DUENO && botClient) {
        try {
          await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
            `🔔 *Número desconocido escribió*\n` +
            `📞 ${clienteId.replace('@c.us','')}\n` +
            `💬 "${texto.substring(0,80)}"\n\n` +
            `_Revisa si es un contacto de confianza._`
          );
        } catch (e) {}
      }
      await clientes.registrarCliente(clienteId, {});
    }
    const saludoCustom = await clientes.saludoPersonalizado(clienteId);
    const saludo = saludoCustom || config.MENSAJE_BIENVENIDA;

    if (msg.hasMedia && msg.type !== 'ptt' && msg.type !== 'audio') {
      await msg.reply(saludo);
      sessionMgr.actualizarSesion(clienteId, { estado: 'MENU' });
      // Detectar Word antes de analizar como imagen
      const mediaCheck = await msg.downloadMedia();
      const mimeCheck  = mediaCheck?.mimetype || '';
      if (mimeCheck.includes('word') || mimeCheck.includes('officedocument.wordprocessingml')) {
        await manejarArchivoWord(msg, mediaCheck, clienteId);
      } else {
        await analizarYResponderImagen(msg, sesion, clienteId, mediaCheck);
      }
      return;
    }

    // Usar IA para entender
    const ia = await cerebro.entenderMensaje(clienteId, texto, sesion);
    sessionMgr.actualizarSesion(clienteId, { estado: 'MENU' });
    await msg.reply(saludo);

    if (ia.servicio === 'CONSULTA') {
      sessionMgr.actualizarSesion(clienteId, { estado: 'CONSULTA_PROCESO' });
      const pregConsulta = `Con gusto te ayudo. 😊\n\nPor favor *descríbeme tu caso* con detalle:\n_¿Qué tipo de documento fue? ¿Cuándo lo realizaste?_`;
      await msg.reply(pregConsulta);
      iniciarRecordatorio(clienteId, pregConsulta);
      return;
    }

    if (ia.necesitaFlujo && ia.servicio && ia.servicio !== 'SALUDO' && ia.servicio !== 'DESCONOCIDO' && ia.servicio !== 'CATALOGO') {
      await iniciarServicio(msg, sesion, clienteId, ia.servicio);
    } else if (ia.respuestaDirecta) {
      await msg.reply(ia.respuestaDirecta);
    } else {
      const menuMsg = generarMenu();
      await msg.reply(menuMsg);
      iniciarRecordatorio(clienteId, menuMsg);
    }
    return;
  }

  // ── MENÚ: elegir servicio con IA ─────────────────────────
  if (sesion.estado === 'MENU') {
    if (msg.hasMedia && msg.type !== 'ptt' && msg.type !== 'audio') {
      const mediaCheck = await msg.downloadMedia();
      const mimeCheck  = mediaCheck?.mimetype || '';
      if (mimeCheck.includes('word') || mimeCheck.includes('officedocument.wordprocessingml')) {
        await manejarArchivoWord(msg, mediaCheck, clienteId);
      } else {
        await analizarYResponderImagen(msg, sesion, clienteId, mediaCheck);
      }
      return;
    }

    let servicio = detectarServicio(texto);

    if (!servicio) {
      const num  = parseInt(texto);
      const mapa = {
        1:'IMPRESION', 2:'FOTOCOPIA', 3:'COPIA_CEDULA',
        4:'FOTOS_3X4', 5:'FOTOGRAFICA', 6:'ADHESIVO',
        7:'CARTULINA', 8:'LAMINACION', 9:'LLAVERO',
        10:'TAZA', 11:'CAMISETA', 12:'TARJETA_AMOR',
        15:'LLAVERO_LIBRO',
        13:'TARJETA_PRESENTACION', 14:'RETRATO',
        15:'HOJA_DE_VIDA', 16:'DOCUMENTO', 17:'RESULTADOS',
      };
      servicio = mapa[num] || null;
    }

    if (!servicio) {
      const ia = await cerebro.entenderMensaje(clienteId, texto, sesion);
      if (ia.servicio && ia.servicio !== 'SALUDO' && ia.servicio !== 'DESCONOCIDO' && ia.servicio !== 'CATALOGO') {
        servicio = ia.servicio;
      } else if (ia.respuestaDirecta) {
        await msg.reply(ia.respuestaDirecta);
        return;
      } else {
        const reintentoActual = (sesion.reintentosNoEntendido || 0) + 1;
        sessionMgr.actualizarSesion(clienteId, { reintentosNoEntendido: reintentoActual });

        if (reintentoActual >= 3) {
          if (!modoManual.estaEnManual(clienteId)) {
            modoManual.activarManual(clienteId, 'usuario manual controla chat');
          }

          const pausaMensaje =
            `🤖 He tenido dificultad para entender este flujo repetidamente.` +
            `\nEscribe *RETOMAR ${clienteId.replace('@c.us','')}* para que el bot responda nuevamente,` +
            ` o *MANUAL ${clienteId.replace('@c.us','')}* para atender tú mismo.`;
          await msg.reply(pausaMensaje);
          return;
        }

        const reintento =
          `No entendí bien. 😊 Puedes escribirme el *número* del servicio o describir qué necesitas.` +
          `\n_Escribe *menú* para ver todas las opciones._`;
        await msg.reply(reintento);
        iniciarRecordatorio(clienteId, reintento);
        return;
      }
    }

    await iniciarServicio(msg, sesion, clienteId, servicio);
    return;
  }

    // ── FLUJOS ESPECÍFICOS ────────────────────────────────────
  await manejarFlujoActivo(msg, sesion, clienteId, texto);
}

// ── Iniciar flujo según servicio ──────────────────────────────

async function iniciarServicio(msg, sesion, clienteId, servicio) {
  sessionMgr.actualizarSesion(clienteId, { servicio });

  switch (servicio) {

    case 'IMPRESION':
      sessionMgr.actualizarSesion(clienteId, { estado: 'IMP_ESPERANDO_PDF' });
      await msg.reply(`🖨️ *Impresión de documentos*\n\nEnvíame el archivo *PDF* que deseas imprimir.`);
      break;

    case 'FOTOCOPIA':
      sessionMgr.actualizarSesion(clienteId, { estado: 'FC_TIPO' });
      await msg.reply(
        `📄 *Fotocopias*\n\n` +
        `¿Las fotocopias son en:\n` +
        `1️⃣ Blanco y negro (${formatPrecio(config.FOTOCOPIAS.BN)} c/u)\n` +
        `2️⃣ Color (${formatPrecio(config.FOTOCOPIAS.COLOR)} c/u)`
      );
      break;

    case 'COPIA_CEDULA':
      sessionMgr.actualizarSesion(clienteId, { estado: 'CC_TIPO' });
      await msg.reply(
        `🪪 *Copia de cédula / documento*\n\n` +
        `¿Cómo la necesitas?\n\n` +
        `1️⃣ B/N tamaño normal — ${formatPrecio(config.COPIA_CEDULA.BN_NORMAL)}\n` +
        `2️⃣ B/N ampliada al 150% — ${formatPrecio(config.COPIA_CEDULA.BN_AMPLIADA)}\n` +
        `3️⃣ Color tamaño normal — ${formatPrecio(config.COPIA_CEDULA.BN_NORMAL + config.COPIA_CEDULA.RECARGO_COLOR)}\n` +
        `4️⃣ Color ampliada al 150% — ${formatPrecio(config.COPIA_CEDULA.BN_AMPLIADA + config.COPIA_CEDULA.RECARGO_COLOR)}`
      );
      break;

    case 'FOTOS_3X4':
      sessionMgr.actualizarSesion(clienteId, { estado: 'F3X4_FOTO' });
      await msg.reply(
        `📸 *Fotos 3x4*\n\n` +
        `Precio: *${formatPrecio(config.FOTOS_3X4.PRECIO)}* por ${config.FOTOS_3X4.CANTIDAD} fotos (incluye diseño).\n\n` +
        `Envíame una foto tuya de frente con buena iluminación para hacer el diseño. 😊`
      );
      break;

    case 'FOTOGRAFICA':
      sessionMgr.actualizarSesion(clienteId, { estado: 'FOT_TAMANO' });
      await msg.reply(
        `🖼️ *Impresión fotográfica*\n\n` +
        `¿Qué tamaño necesitas?\n` +
        `1️⃣ Media hoja carta — ${formatPrecio(config.FOTOGRAFICA.MEDIA_HOJA)}\n` +
        `2️⃣ Hoja completa carta — ${formatPrecio(config.FOTOGRAFICA.HOJA_COMPLETA)}`
      );
      break;

    case 'ADHESIVO':
      sessionMgr.actualizarSesion(clienteId, { estado: 'ADH_TAMANO' });
      await msg.reply(
        `🏷️ *Impresión en adhesivo*\n\n` +
        `¿Qué tamaño necesitas?\n` +
        `1️⃣ Media hoja A4 — ${formatPrecio(config.ADHESIVO.MEDIA_HOJA)}\n` +
        `2️⃣ Hoja completa A4 — ${formatPrecio(config.ADHESIVO.HOJA_COMPLETA)}`
      );
      break;

    case 'CARTULINA':
      sessionMgr.actualizarSesion(clienteId, { estado: 'CAR_PDF' });
      await msg.reply(
        `🗂️ *Impresión en cartulina*\n\n` +
        `Precio según nivel de tinta:\n` +
        `• Poco contenido: ${formatPrecio(config.CARTULINA.bajo)}/hoja\n` +
        `• Mucho contenido: ${formatPrecio(config.CARTULINA.alto)}/hoja\n\n` +
        `Envíame el archivo *PDF* para analizarlo y cotizarlo.`
      );
      break;

    case 'HOJA_DE_VIDA':
      sessionMgr.actualizarSesion(clienteId, { estado: 'HV_INICIO', hvDatos: {} });
      await msg.reply(
        `📋 *Hoja de Vida*\n\n` +
        `Incluye:\n` +
        `✅ Edición profesional\n` +
        `✅ Foto con traje\n` +
        `✅ Certificados judiciales\n` +
        `✅ Entrega en PDF\n\n` +
        `Precio edición: *${formatPrecio(config.HOJA_DE_VIDA.EDICION)}*\n` +
        `Carpeta blanca (opcional): *${formatPrecio(config.HOJA_DE_VIDA.CARPETA)}*\n\n` +
        `Vamos a recopilar tus datos. Empecemos 😊\n\n` +
        `*¿Cuál es tu nombre completo?*`
      );
      break;

    case 'DOCUMENTO':
      sessionMgr.actualizarSesion(clienteId, { estado: 'DOC_TIPO' });
      await msg.reply(
        `📝 *Redacción de documentos*\n\n` +
        `Precio: *${formatPrecio(config.DOCUMENTOS.PRECIO)}*\n\n` +
        `¿Qué tipo de documento necesitas?\n` +
        `_Ej: carta, derecho de petición, solicitud..._`
      );
      break;

    case 'RESULTADOS':
      sessionMgr.actualizarSesion(clienteId, { estado: 'RES_INFO' });
      await msg.reply(
        `🏥 *Resultados médicos*\n\n` +
        `Bajamos e imprimimos tus resultados.\n` +
        `Solo cobramoos las impresiones.\n\n` +
        `¿De qué laboratorio o clínica son los resultados?`
      );
      break;

    case 'LLAVERO': {
      const foto = await catalogo.enviarFotoProducto(msg, 'llavero');
      sessionMgr.actualizarSesion(clienteId, { estado: 'MAN_CANTIDAD', servicio: 'LLAVERO' });
      await msg.reply(
        `🔑 *Llaveros personalizados*\n\n` +
        `${foto ? '' : '_(imagen próximamente)_\n\n'}` +
        `Pueden llevar *foto, frase, logo o idea* personalizada.\n` +
        `💵 Precio: *${formatPrecio(config.LLAVERO.PRECIO)}* c/u\n\n` +
        `¿Cuántos llaveros necesitas?`
      );
      break;
    }

    case 'TAZA': {
      const foto = await catalogo.enviarFotoProducto(msg, 'taza');
      sessionMgr.actualizarSesion(clienteId, { estado: 'MAN_CANTIDAD', servicio: 'TAZA' });
      await msg.reply(
        `☕ *Tazas / Mugs personalizados*\n\n` +
        `${foto ? '' : '_(imagen próximamente)_\n\n'}` +
        `Con tu foto, logo, frase o idea.\n` +
        `💵 Precio: *${formatPrecio(config.TAZA.PRECIO)}* c/u\n\n` +
        `¿Cuántas tazas necesitas?`
      );
      break;
    }

    case 'CAMISETA': {
      const foto = await catalogo.enviarFotoProducto(msg, 'camiseta');
      sessionMgr.actualizarSesion(clienteId, { estado: 'MAN_CAMISETA', servicio: 'CAMISETA' });
      await msg.reply(
        `👕 *Camisetas personalizadas*\n\n` +
        `${foto ? '' : '_(imagen próximamente)_\n\n'}` +
        `Con tu diseño o foto.\n\n` +
        `Para cotizarla necesito saber:\n` +
        `¿Qué talla necesitas? _(S, M, L, XL, XXL)_`
      );
      break;
    }

    case 'LLAVERO_LIBRO': {
      const foto = await catalogo.enviarFotoProducto(msg, 'llaverolibro');
      sessionMgr.actualizarSesion(clienteId, { estado: 'MAN_CANTIDAD', servicio: 'LLAVERO' });
      await msg.reply(
        `📖🔑 *Llavero tipo libro*\n\n` +
        `${foto ? '' : '_(imagen próximamente)_\n\n'}` +
        `Llavero con diseño con forma de libro o tarjeta mini.\n` +
        `💵 Precio: *${formatPrecio(config.LLAVERO_LIBRO.PRECIO)}* c/u\n\n` +
        `¿Cuántos necesitas?`
      );
      break;
    }

    case 'COMBO_LT':
    case 'COMBO_LC':
    case 'COMBO_TC':
    case 'COMBO_LLT': {
      const comboName = {
        COMBO_LT: 'Llavero + Taza',
        COMBO_LC: 'Llavero + Camiseta',
        COMBO_TC: 'Taza + Camiseta',
        COMBO_LLT: 'Llavero + Taza + Camiseta',
      }[servicio];

      sessionMgr.actualizarSesion(clienteId, {
        estado: 'MAN_COMBO',
        servicio: 'COMBO',
        comboTipo: servicio,
      });
      await msg.reply(
        `🎁 *Combo inteligente: ${comboName}*\n\n` +
        `Perfecto, haremos un precio especial por combo.\n` +
        `¿Cuántos combos necesitas?`
      );
      break;
    }

    case 'TARJETA_AMOR': {
      const foto = await catalogo.enviarFotoProducto(msg, 'tarjeta_amor');
      sessionMgr.actualizarSesion(clienteId, { estado: 'TAMOR_MATERIAL', servicio: 'TARJETA_AMOR' });
      await msg.reply(
        `💝 *Tarjetas de amor / Dedicatorias*\n\n` +
        `${foto ? '' : '_(imagen próximamente)_\n\n'}` +
        `Personalizadas con foto o frase especial.\n\n` +
        `¿En qué material la quieres?\n` +
        `1️⃣ Papel fotográfico — ${formatPrecio(config.TARJETA_AMOR.FOTO)}\n` +
        `2️⃣ Cartulina — ${formatPrecio(config.TARJETA_AMOR.CARTULINA)}`
      );
      break;
    }

    case 'TARJETA_PRESENTACION': {
      const foto = await catalogo.enviarFotoProducto(msg, 'tarjeta_presentacion');
      sessionMgr.actualizarSesion(clienteId, { estado: 'TP_CANTIDAD', servicio: 'TARJETA_PRESENTACION' });
      await msg.reply(
        `💼 *Tarjetas de presentación*\n\n` +
        `${foto ? '' : '_(imagen próximamente)_\n\n'}` +
        `Diseño profesional para tu negocio o empresa.\n` +
        `💵 Precio base: *${formatPrecio(config.TARJETA_PRESENTACION.PRECIO_UNIDAD)}* c/u\n` +
        `🎁 Descuento: *10%* desde 101 und. | *15%* desde 201 und.\n` +
        `📦 Máximo: *300 tarjetas*\n\n` +
        `¿Cuántas tarjetas necesitas?`
      );
      break;
    }

    case 'RETRATO': {
      const foto = await catalogo.enviarFotoProducto(msg, 'retrato');
      sessionMgr.actualizarSesion(clienteId, { estado: 'RET_TAMANO', servicio: 'RETRATO' });
      await msg.reply(
        `🖼️ *Retratos personalizados*\n\n` +
        `${foto ? '' : '_(imagen próximamente)_\n\n'}` +
        `¿Qué tamaño necesitas?\n\n` +
        `1️⃣ *Grande 20x25 cm* — ${formatPrecio(config.RETRATO.GRANDE.PRECIO)}\n` +
        `   _Incluye: ${config.RETRATO.GRANDE.INCLUYE}_\n\n` +
        `2️⃣ *Pequeño 10x15 cm* — ${formatPrecio(config.RETRATO.PEQUENO.PRECIO)}\n` +
        `   _Incluye: ${config.RETRATO.PEQUENO.INCLUYE}_`
      );
      break;
    }

    case 'LAMINACION': {
      const foto = await catalogo.enviarFotoProducto(msg, 'laminacion');
      sessionMgr.actualizarSesion(clienteId, { estado: 'LAM_TIPO', servicio: 'LAMINACION' });
      await msg.reply(
        `🗃️ *Laminación de documentos*\n\n` +
        `${foto ? '' : '_(imagen próximamente)_\n\n'}` +
        `¿Qué vas a laminar?\n\n` +
        `1️⃣ Carnet / tarjeta / documento personal — ${formatPrecio(config.LAMINACION.CARNET)}\n` +
        `2️⃣ Hoja completa — ${formatPrecio(config.LAMINACION.HOJA_COMPLETA)}`
      );
      break;
    }
  }
}

// ── Manejar flujos activos ────────────────────────────────────

async function manejarFlujoActivo(msg, sesion, clienteId, texto) {
  const estado = sesion.estado;

  // ════════════════════════════════════════
  //  IMPRESIÓN BÁSICA
  // ════════════════════════════════════════

  if (estado === 'IMP_ESPERANDO_PDF') {
    if (!msg.hasMedia) {
      await msg.reply('📎 Por favor envíame el archivo *PDF* para continuar.');
      return;
    }
    const media = await msg.downloadMedia();
    const mime  = media?.mimetype || '';
    if (mime.includes('word') || mime.includes('officedocument.wordprocessingml')) {
      await manejarArchivoWord(msg, media, clienteId);
    } else {
      await procesarPDFImpresion(msg, sesion, clienteId, media);
    }
    return;
  }

  if (estado === 'WORD_OPCIONES') {
    const t = normalizar(texto);

    if (t.includes('1') || t.includes('imprimir') || t.includes('solo') || t.includes('impresion')) {
      const s = sessionMgr.obtenerSesion(clienteId);
      await msg.reply('⏳ Procesando tu archivo, dame un momento...');

      // Convertir Word a PDF automáticamente con LibreOffice
      const rutaPDF = await convertidor.wordAPDF(s.wordRuta, config.CARPETA_PEDIDOS);

      if (!rutaPDF) {
        await msg.reply(
          '😔 Ocurrió un error procesando el archivo.\n' +
          'Por favor intenta enviarlo de nuevo.'
        );
        sessionMgr.eliminarSesion(clienteId);
        return;
      }

      // Contar páginas y analizar tinta del PDF generado
      const paginas    = await pdfHandler.contarPaginas(rutaPDF);
      const nivelTinta = await analizador.analizarNivelTinta(rutaPDF);
      const nivelLabel = nivelTinta === 'alto' ? 'Ilustraciones 🔴' : 'Texto/documento 🟢';

      sessionMgr.actualizarSesion(clienteId, {
        pdfRuta:      rutaPDF,
        pdfNombre:    require('path').basename(rutaPDF),
        paginasTotal: paginas,
        paginas,
        nivelTinta,
        estado: 'IMP_TIPO',
      });

      // Si tiene más de 1 página preguntar cuáles quiere
      if (paginas > 1) {
        await msg.reply(
          `📄 Archivo listo: *${paginas} página(s)*\n` +
          `🖊️ Contenido: *${nivelLabel}*\n\n` +
          `¿Quieres imprimir *todas las páginas* o solo algunas?\n` +
          `• Escribe *todas* para el documento completo\n` +
          `• O dime cuáles: _"solo la primera"_, _"las 3 primeras"_, etc.`
        );
        sessionMgr.actualizarSesion(clienteId, { estado: 'IMP_PAGINAS' });
      } else {
        await msg.reply(
          `📄 Archivo listo: *${paginas} página(s)*\n` +
          `🖊️ Contenido: *${nivelLabel}*\n\n` +
          `¿Cómo lo imprimes?\n` +
          `1️⃣ Blanco y negro\n` +
          `2️⃣ Color`
        );
      }

    } else if (t.includes('2') || t.includes('modific') || t.includes('editar') || t.includes('cambiar') || t.includes('corregir')) {
      sessionMgr.actualizarSesion(clienteId, { estado: 'WORD_MODIFICACIONES' });
      const preg = `¿Qué cambios necesitas hacerle al documento?\n_Descríbeme qué quieres modificar._`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);

    } else {
      await msg.reply(
        `Por favor responde:\n` +
        `*1* — Imprimirlo\n` +
        `*2* — Hacerle modificaciones`
      );
    }
    return;
  }

  if (estado === 'WORD_MODIFICACIONES') {
    const descripcion = texto;
    const s = sessionMgr.obtenerSesion(clienteId);

    // Notificar al dueño con la descripción para que él decida el precio
    if (config.NUMERO_DUENO && botClient) {
      try {
        await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
          `✏️ *Modificación de Word solicitada*\n\n` +
          `👤 Cliente: *${clienteId.replace('@c.us','')}*\n` +
          `📁 Archivo: _${s.wordNombre}_\n\n` +
          `📝 *Cambios que pide:*\n"${descripcion}"\n\n` +
          `Respóndele directamente con el precio y acuerda con él. Usa:\n` +
          `*MANUAL ${clienteId.replace('@c.us','')}* para atenderlo tú.`
        );
      } catch (e) {}
    }

    // Activar modo manual para que el dueño cotice directamente
    const modoManual = require('./modoManual');
    modoManual.activarManual(clienteId, 'cotización word');
    sessionMgr.eliminarSesion(clienteId);

    await msg.reply(
      `✅ Recibido. Vamos a revisar tu documento y en breve te confirmamos el valor. 😊\n` +
      `_*${config.NOMBRE_NEGOCIO}*_`
    );
    return;
  }

  if (estado === 'IMP_TIPO') {
    const t = normalizar(texto);
    let tipo = null;
    if (t.includes('1') || t.includes('blanco') || t.includes('negro') || t.includes('bn')) tipo = 'BN';
    if (t.includes('2') || t.includes('color'))                                              tipo = 'COLOR';

    if (!tipo) {
      const preg = 'Por favor responde *1* para Blanco y negro o *2* para Color.';
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }
    sessionMgr.actualizarSesion(clienteId, { tipoPrint: tipo, estado: 'IMP_PAPEL' });
    const preg = `¿El papel es tamaño *carta* o *oficio*?`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'IMP_PAPEL') {
    const t = normalizar(texto);
    const esOficio = t.includes('oficio');
    sessionMgr.actualizarSesion(clienteId, { esOficio, dobleCara: false, estado: 'IMP_COPIAS' });
    const preg = `¿Cuántas *copias* necesitas?\n_Ejemplo: escribe el número, así: 3_`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  // ════════════════════════════════════════
  //  SELECCIÓN DE PÁGINAS DEL PDF
  // ════════════════════════════════════════

  if (estado === 'IMP_PAGINAS') {
    const t          = normalizar(texto);
    const s          = sessionMgr.obtenerSesion(clienteId);
    const totalPags  = s.paginasTotal || s.paginas;
    let paginasImprimir = totalPags; // Por defecto todas

    // Detectar selección de páginas
    if (t.includes('todas') || t.includes('completo') || t.includes('todo')) {
      paginasImprimir = totalPags;

    } else if (t.match(/primera|pagina 1|pag 1|p[aá]gina uno|solo 1|la 1/)) {
      paginasImprimir = 1;

    } else if (t.match(/(\d+)\s*(primera|primeras|pagina|pag|p[aá]g)/)) {
      const match = t.match(/(\d+)/);
      paginasImprimir = Math.min(parseInt(match[1]), totalPags);

    } else if (t.match(/las?\s+(\d+)/)) {
      const match = t.match(/las?\s+(\d+)/);
      paginasImprimir = Math.min(parseInt(match[1]), totalPags);

    } else if (t.match(/paginas?\s+(\d+)\s*(y|al|-)\s*(\d+)/)) {
      // "páginas 2 al 5" o "páginas 2 y 3"
      const match = t.match(/(\d+)\s*(y|al|-)\s*(\d+)/);
      if (match) {
        const desde = parseInt(match[1]);
        const hasta = parseInt(match[3]);
        paginasImprimir = Math.min(hasta - desde + 1, totalPags);
      }

    } else if (/^\d+$/.test(t.trim())) {
      // Solo escribe un número
      paginasImprimir = Math.min(parseInt(t.trim()), totalPags);

    } else {
      const preg =
        `No entendí bien. Por favor dime:\n` +
        `• *Todas* para el documento completo\n` +
        `• O el número: _"solo la primera"_, _"las 2 primeras"_, _"página 3"_`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }

    sessionMgr.actualizarSesion(clienteId, { paginas: paginasImprimir, estado: 'IMP_TIPO' });

    const msg2 =
      `📄 Se imprimirán *${paginasImprimir} página(s)* de ${totalPags}.\n\n` +
      `¿Cómo lo imprimes?\n1️⃣ Blanco y negro\n2️⃣ Color`;
    await msg.reply(msg2);
    iniciarRecordatorio(clienteId, msg2);
    return;
  }

  // ════════════════════════════════════════
  //  IMPRESIÓN + FOTOCOPIA COMBINADA
  // ════════════════════════════════════════

  if (estado === 'IMP_COPIAS') {
    // Detectar si pide impresión + fotocopias al mismo tiempo
    const t = normalizar(texto);
    const matchCombo = detectarCombo(t);

    if (matchCombo) {
      const s          = sessionMgr.obtenerSesion(clienteId);
      const nivel      = s.nivelTinta || 'bajo';
      const tipo       = s.tipoPrint  || 'BN';
      const precioBase = config.IMPRESION[tipo][nivel];
      const recargo    = s.esOficio ? config.IMPRESION.RECARGO_OFICIO : 0;
      const precioPorHoja = precioBase + recargo;

      const { impresiones, fotocopias } = matchCombo;
      const totalImpresion  = s.paginas * impresiones * precioPorHoja;
      const precioCopia     = tipo === 'COLOR' ? config.FOTOCOPIAS.COLOR : config.FOTOCOPIAS.BN;
      const totalFotocopias = s.paginas * fotocopias * precioCopia;
      const total           = totalImpresion + totalFotocopias;

      sessionMgr.actualizarSesion(clienteId, {
        copias: impresiones,
        fotocopiasExtra: fotocopias,
        precioCopiaExtra: precioCopia,
        total,
        precioPorHoja,
        estado: 'CONFIRMANDO',
      });

      const tipoLabel = tipo === 'COLOR' ? '🎨 Color' : '⬛ B/N';
      await msg.reply(
        `📋 *Resumen del pedido:*\n\n` +
        `📄 Páginas: *${s.paginas}*\n` +
        `🖨️ Tipo: *${tipoLabel}*\n` +
        `🔢 Impresiones: *${impresiones}* × ${formatPrecio(precioPorHoja)} = *${formatPrecio(totalImpresion)}*\n` +
        `📄 Fotocopias: *${fotocopias}* × ${formatPrecio(precioCopia)} = *${formatPrecio(totalFotocopias)}*\n` +
        `──────────────────\n` +
        `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
        `¿Confirmas? *Sí / No*`
      );
      return;
    }

    // Flujo normal de copias — detectar doble cara y rango en el mensaje
    const dobleCara = detectarDobleCara(texto);
    const rango     = detectarRangoPaginas(texto, sessionMgr.obtenerSesion(clienteId).paginasTotal || sessionMgr.obtenerSesion(clienteId).paginas);

    // Extraer número de copias del texto
    const matchNum = texto.match(/\d+/);
    const copias   = matchNum ? parseInt(matchNum[0]) : parseInt(texto);

    if (isNaN(copias) || copias < 1) {
      await msg.reply('Por favor escribe un número válido de copias. _Ej: 3_');
      return;
    }

    const s          = sessionMgr.obtenerSesion(clienteId);
    const nivel      = s.nivelTinta || 'bajo';
    const tipo       = s.tipoPrint;
    const precioBase = config.IMPRESION[tipo][nivel] || config.IMPRESION[tipo]['bajo'];
    const recargo    = s.esOficio ? config.IMPRESION.RECARGO_OFICIO : 0;
    const precioPorHoja = precioBase + recargo;

    // Aplicar rango de páginas si lo especificó
    const paginasFinales = rango ? rango.cantidad : s.paginas;
    if (rango) sessionMgr.actualizarSesion(clienteId, { paginas: paginasFinales, rangoDesde: rango.desde, rangoHasta: rango.hasta });

    // Calcular total con descuento de doble cara si aplica
    const totalHojas   = paginasFinales * copias;
    let   subtotal     = totalHojas * precioPorHoja;
    const descuento    = dobleCara ? calcularDescuentoDobleCara(totalHojas) : 0;
    const ahorro       = Math.round(subtotal * descuento);
    const total        = subtotal - ahorro;

    sessionMgr.actualizarSesion(clienteId, { copias, total, precioPorHoja, dobleCara, estado: 'CONFIRMANDO' });

    const tipoLabel  = tipo === 'COLOR' ? '🎨 Color' : '⬛ Blanco y negro';
    const nivelLabel = nivel === 'alto' ? 'Ilustraciones 🔴' : 'Texto/documento 🟢';
    const papelLabel = s.esOficio ? 'Oficio' : 'Carta';
    const dobleLabel = dobleCara ? '✅ Doble cara' : '➡️ Una cara';
    const rangoLabel = rango ? `Páginas ${rango.desde} al ${rango.hasta} (${paginasFinales} págs)` : `${paginasFinales} página(s)`;

    let resumen =
      `📋 *Resumen del pedido:*\n\n` +
      `📄 Páginas: *${rangoLabel}*\n` +
      `🖨️ Tipo: *${tipoLabel}*\n` +
      `🖊️ Contenido: *${nivelLabel}*\n` +
      `📐 Papel: *${papelLabel}*\n` +
      `🔄 Impresión: *${dobleLabel}*\n` +
      `🔢 Copias: *${copias}*\n` +
      `💰 Precio/hoja: *${formatPrecio(precioPorHoja)}*\n`;

    if (descuento > 0) {
      resumen += `🎁 Descuento doble cara (${Math.round(descuento*100)}%): *-${formatPrecio(ahorro)}*\n`;
    }

    resumen +=
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas el pedido? *Sí / No*`;

    await msg.reply(resumen);
    return;
  }

  // ════════════════════════════════════════
  //  IMAGEN DETECTADA POR IA
  // ════════════════════════════════════════

  if (estado === 'IMAGEN_DETECTADA') {
    await manejarImagenDetectada(msg, sesion, clienteId, texto);
    return;
  }

  // ════════════════════════════════════════
  //  COPIA DE CÉDULA / DOCUMENTO
  // ════════════════════════════════════════

  if (estado === 'CC_TIPO') {
    const t  = normalizar(texto);
    let precio = null;
    let tipoLabel = '';
    let esColor = false;
    let esAmpliada = false;

    if (t.includes('1') || (t.includes('bn') || t.includes('blanco')) && !t.includes('amplia')) {
      precio = config.COPIA_CEDULA.BN_NORMAL;
      tipoLabel = 'B/N tamaño normal'; esColor = false; esAmpliada = false;
    } else if (t.includes('2') || t.includes('amplia') && (t.includes('bn') || t.includes('blanco') || t.includes('negro') || t.includes('150'))) {
      precio = config.COPIA_CEDULA.BN_AMPLIADA;
      tipoLabel = 'B/N ampliada 150%'; esColor = false; esAmpliada = true;
    } else if (t.includes('3') || (t.includes('color') && !t.includes('amplia'))) {
      precio = config.COPIA_CEDULA.BN_NORMAL + config.COPIA_CEDULA.RECARGO_COLOR;
      tipoLabel = 'Color tamaño normal'; esColor = true; esAmpliada = false;
    } else if (t.includes('4') || (t.includes('color') && t.includes('amplia'))) {
      precio = config.COPIA_CEDULA.BN_AMPLIADA + config.COPIA_CEDULA.RECARGO_COLOR;
      tipoLabel = 'Color ampliada 150%'; esColor = true; esAmpliada = true;
    }

    if (!precio) {
      const preg = `Por favor responde *1*, *2*, *3* o *4* según el tipo de copia que necesitas.`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }

    sessionMgr.actualizarSesion(clienteId, {
      tipoCedula: tipoLabel, esColor, esAmpliada,
      precioCedula: precio, estado: 'CC_CANTIDAD',
    });

    const preg =
      `🪪 *${tipoLabel}* — ${formatPrecio(precio)} por juego (ambas caras)\n\n` +
      `¿Cuántos juegos necesitas?\n_Ejemplo: escribe *2*_`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'CC_CANTIDAD') {
    const cantidad = parseInt(texto);
    if (isNaN(cantidad) || cantidad < 1) {
      const preg = `Por favor escribe el número de juegos que necesitas. _Ejemplo: 1_`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }

    const s     = sessionMgr.obtenerSesion(clienteId);
    const total = cantidad * s.precioCedula;
    sessionMgr.actualizarSesion(clienteId, { copias: cantidad, total, estado: 'CC_MODO' });

    const preg =
      `¿Cómo traes el documento?\n\n` +
      `1️⃣ Lo traigo físicamente al local\n` +
      `2️⃣ Te envío foto por WhatsApp ahora`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'CC_MODO') {
    const t = normalizar(texto);
    const esFisico = t.includes('1') || t.includes('fisic') || t.includes('local') || t.includes('llevo') || t.includes('traigo');
    const esFoto   = t.includes('2') || t.includes('foto') || t.includes('envio') || t.includes('envío') || t.includes('mando');

    const s = sessionMgr.obtenerSesion(clienteId);

    if (esFisico) {
      sessionMgr.actualizarSesion(clienteId, { modoCedula: 'fisico', estado: 'CONFIRMANDO' });
      await msg.reply(
        `📋 *Resumen — Copia de documento:*\n\n` +
        `🪪 Tipo: *${s.tipoCedula}*\n` +
        `🔢 Juegos: *${s.copias}*\n` +
        `💵 Precio c/u: *${formatPrecio(s.precioCedula)}*\n` +
        `──────────────────\n` +
        `💵 *TOTAL: ${formatPrecio(s.total)}*\n\n` +
        `Trae tu documento al local y lo hacemos de inmediato. ⚡\n\n` +
        `¿Confirmas? *Sí / No*`
      );
    } else if (esFoto) {
      sessionMgr.actualizarSesion(clienteId, { modoCedula: 'foto', estado: 'CC_ESPERANDO_FOTO' });
      const preg =
        `📸 Envíame la *foto de ambas caras* del documento.\n` +
        `_Puedes enviarlas en un mismo mensaje o por separado._`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
    } else {
      const preg = `Por favor responde *1* si lo traes al local o *2* si envías foto.`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
    }
    return;
  }

  if (estado === 'CC_ESPERANDO_FOTO') {
    if (!msg.hasMedia) {
      const preg = `📸 Por favor envíame la *foto del documento* (ambas caras).`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }

    // Guardar la foto
    const media = await msg.downloadMedia();
    const fs    = require('fs-extra');
    const path  = require('path');
    await fs.ensureDir(config.ARCHIVOS_DIR);
    const ext    = media.mimetype.includes('pdf') ? 'pdf' : 'jpg';
    const nombre = `cedula_${clienteId.replace('@c.us','')}_${Date.now()}.${ext}`;
    const ruta   = path.join(config.ARCHIVOS_DIR, nombre);
    await fs.writeFile(ruta, Buffer.from(media.data, 'base64'));

    const s = sessionMgr.obtenerSesion(clienteId);
    sessionMgr.actualizarSesion(clienteId, { pdfRuta: ruta, estado: 'CONFIRMANDO' });

    await msg.reply(
      `📋 *Resumen — Copia de documento:*\n\n` +
      `🪪 Tipo: *${s.tipoCedula}*\n` +
      `🔢 Juegos: *${s.copias}*\n` +
      `💵 Precio c/u: *${formatPrecio(s.precioCedula)}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(s.total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  FOTOCOPIAS
  // ════════════════════════════════════════

  if (estado === 'FC_TIPO') {
    const t = normalizar(texto);
    let tipo = null;
    if (t.includes('1') || t.includes('blanco') || t.includes('negro')) tipo = 'BN';
    if (t.includes('2') || t.includes('color'))                          tipo = 'COLOR';

    if (!tipo) {
      await msg.reply('Por favor responde *1* Blanco y negro o *2* Color.');
      return;
    }
    sessionMgr.actualizarSesion(clienteId, { tipoPrint: tipo, estado: 'FC_CANTIDAD' });
    await msg.reply(`¿Cuántas fotocopias necesitas?`);
    return;
  }

  if (estado === 'FC_CANTIDAD') {
    const cantidad = parseInt(texto);
    if (isNaN(cantidad) || cantidad < 1) {
      await msg.reply('Por favor escribe un número válido. _Ej: 5_');
      return;
    }
    const s     = sessionMgr.obtenerSesion(clienteId);
    const precio = config.FOTOCOPIAS[s.tipoPrint];
    const total  = cantidad * precio;
    sessionMgr.actualizarSesion(clienteId, { copias: cantidad, total, estado: 'CONFIRMANDO' });

    await msg.reply(
      `📋 *Fotocopias:*\n\n` +
      `Tipo: *${s.tipoPrint === 'BN' ? 'Blanco y negro' : 'Color'}*\n` +
      `Cantidad: *${cantidad}*\n` +
      `Precio c/u: *${formatPrecio(precio)}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  FOTOS 3x4
  // ════════════════════════════════════════

  if (estado === 'F3X4_FOTO') {
    if (msg.hasMedia) {
      const media = await msg.downloadMedia();
      // Guardar la foto recibida
      const fs = require('fs-extra');
      const path = require('path');
      await fs.ensureDir(config.ARCHIVOS_DIR);
      const nombreFoto = `foto3x4_${clienteId.replace('@c.us','')}_${Date.now()}.jpg`;
      const rutaFoto   = path.join(config.ARCHIVOS_DIR, nombreFoto);
      await fs.writeFile(rutaFoto, Buffer.from(media.data, 'base64'));

      sessionMgr.actualizarSesion(clienteId, {
        fotoRuta: rutaFoto,
        total: config.FOTOS_3X4.PRECIO,
        estado: 'CONFIRMANDO',
      });

      await msg.reply(
        `📸 *Fotos 3x4:*\n\n` +
        `${config.FOTOS_3X4.CANTIDAD} fotos con diseño incluido\n` +
        `──────────────────\n` +
        `💵 *TOTAL: ${formatPrecio(config.FOTOS_3X4.PRECIO)}*\n\n` +
        `¿Confirmas? *Sí / No*`
      );
    } else {
      await msg.reply('📷 Por favor envíame una *foto tuya de frente* para hacer el diseño.');
    }
    return;
  }

  // ════════════════════════════════════════
  //  IMPRESIÓN FOTOGRÁFICA
  // ════════════════════════════════════════

  if (estado === 'FOT_TAMANO') {
    const t = normalizar(texto);
    let precio = null;
    let tamano = '';
    if (t.includes('1') || t.includes('media')) { precio = config.FOTOGRAFICA.MEDIA_HOJA; tamano = 'Media hoja'; }
    if (t.includes('2') || t.includes('completa')) { precio = config.FOTOGRAFICA.HOJA_COMPLETA; tamano = 'Hoja completa'; }

    if (!precio) {
      await msg.reply('Por favor responde *1* Media hoja o *2* Hoja completa.');
      return;
    }
    sessionMgr.actualizarSesion(clienteId, { tamanoFoto: tamano, total: precio, estado: 'FOT_ARCHIVO' });
    await msg.reply(`Perfecto. Ahora envíame la *imagen o PDF* que deseas imprimir.`);
    return;
  }

  if (estado === 'FOT_ARCHIVO') {
    if (!msg.hasMedia) {
      await msg.reply('Por favor envíame la *imagen o PDF* para la impresión fotográfica.');
      return;
    }
    const media = await msg.downloadMedia();
    const fs   = require('fs-extra');
    const path = require('path');
    await fs.ensureDir(config.ARCHIVOS_DIR);
    const ext  = media.mimetype.includes('pdf') ? 'pdf' : 'jpg';
    const nombre = `foto_${clienteId.replace('@c.us','')}_${Date.now()}.${ext}`;
    const ruta   = path.join(config.ARCHIVOS_DIR, nombre);
    await fs.writeFile(ruta, Buffer.from(media.data, 'base64'));

    const s = sessionMgr.obtenerSesion(clienteId);
    sessionMgr.actualizarSesion(clienteId, { pdfRuta: ruta, estado: 'CONFIRMANDO' });

    await msg.reply(
      `📋 *Impresión fotográfica:*\n\n` +
      `Tamaño: *${s.tamanoFoto}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(s.total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  ADHESIVO
  // ════════════════════════════════════════

  if (estado === 'ADH_TAMANO') {
    const t = normalizar(texto);
    let precio = null;
    let tamano = '';
    if (t.includes('1') || t.includes('media')) { precio = config.ADHESIVO.MEDIA_HOJA; tamano = 'Media hoja A4'; }
    if (t.includes('2') || t.includes('completa')) { precio = config.ADHESIVO.HOJA_COMPLETA; tamano = 'Hoja completa A4'; }

    if (!precio) {
      await msg.reply('Por favor responde *1* Media hoja o *2* Hoja completa.');
      return;
    }
    sessionMgr.actualizarSesion(clienteId, { tamanoAdhesivo: tamano, total: precio, estado: 'ADH_ARCHIVO' });
    await msg.reply(`Perfecto. Envíame el *archivo o imagen* a imprimir en adhesivo.`);
    return;
  }

  if (estado === 'ADH_ARCHIVO') {
    if (!msg.hasMedia) {
      await msg.reply('Por favor envíame el *archivo* para el adhesivo.');
      return;
    }
    const media = await msg.downloadMedia();
    const fs   = require('fs-extra');
    const path = require('path');
    await fs.ensureDir(config.ARCHIVOS_DIR);
    const ext  = media.mimetype.includes('pdf') ? 'pdf' : 'jpg';
    const nombre = `adhesivo_${clienteId.replace('@c.us','')}_${Date.now()}.${ext}`;
    const ruta   = path.join(config.ARCHIVOS_DIR, nombre);
    await fs.writeFile(ruta, Buffer.from(media.data, 'base64'));

    const s = sessionMgr.obtenerSesion(clienteId);
    sessionMgr.actualizarSesion(clienteId, { pdfRuta: ruta, estado: 'CONFIRMANDO' });

    await msg.reply(
      `📋 *Adhesivo:*\n\n` +
      `Tamaño: *${s.tamanoAdhesivo}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(s.total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  CARTULINA
  // ════════════════════════════════════════

  if (estado === 'CAR_PDF') {
    if (!msg.hasMedia) {
      await msg.reply('📎 Por favor envíame el *PDF* para analizar y cotizar en cartulina.');
      return;
    }
    await procesarPDFCartulina(msg, sesion, clienteId);
    return;
  }

  if (estado === 'CAR_COPIAS') {
    const copias = parseInt(texto);
    if (isNaN(copias) || copias < 1) {
      await msg.reply('Por favor escribe un número válido de copias.');
      return;
    }
    const s     = sessionMgr.obtenerSesion(clienteId);
    const total = s.paginas * copias * s.precioPorHoja;
    sessionMgr.actualizarSesion(clienteId, { copias, total, estado: 'CONFIRMANDO' });

    await msg.reply(
      `📋 *Cartulina:*\n\n` +
      `Páginas: *${s.paginas}*\n` +
      `Copias: *${copias}*\n` +
      `Precio/hoja: *${formatPrecio(s.precioPorHoja)}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  HOJA DE VIDA
  // ════════════════════════════════════════

  if (estado.startsWith('HV_')) {
    await manejarHojaDeVida(msg, sesion, clienteId, texto);
    return;
  }

  // ════════════════════════════════════════
  //  DOCUMENTOS
  // ════════════════════════════════════════

  if (estado === 'DOC_TIPO') {
    sessionMgr.actualizarSesion(clienteId, {
      tipoDocumento: texto,
      total: config.DOCUMENTOS.PRECIO,
      estado: 'CONFIRMANDO',
    });
    await msg.reply(
      `📋 *Redacción de documento:*\n\n` +
      `Tipo: *${texto}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(config.DOCUMENTOS.PRECIO)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  RESULTADOS MÉDICOS
  // ════════════════════════════════════════

  if (estado === 'RES_INFO') {
    sessionMgr.actualizarSesion(clienteId, { laboratorio: texto, estado: 'RES_IMPRESION' });
    await msg.reply(
      `Entendido. ¿Cuántas *hojas* aproximadas tiene el resultado?\n` +
      `_(Para calcular el costo de impresión)_`
    );
    return;
  }

  if (estado === 'RES_IMPRESION') {
    const hojas = parseInt(texto);
    if (isNaN(hojas) || hojas < 1) {
      await msg.reply('Por favor escribe el número aproximado de hojas.');
      return;
    }
    const precioPorHoja = config.IMPRESION.BN.bajo;
    const total = hojas * precioPorHoja;
    sessionMgr.actualizarSesion(clienteId, { paginas: hojas, total, precioPorHoja, estado: 'CONFIRMANDO' });

    await msg.reply(
      `📋 *Resultados médicos:*\n\n` +
      `Bajamos e imprimimos tus resultados.\n` +
      `Hojas aprox: *${hojas}*\n` +
      `Precio/hoja: *${formatPrecio(precioPorHoja)}* (B/N)\n` +
      `──────────────────\n` +
      `💵 *TOTAL APROX: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  CONSULTA SOBRE PROCESO YA REALIZADO
  // ════════════════════════════════════════

  if (estado === 'CONSULTA_PROCESO') {
    // El cliente describió su caso — notificar al dueño
    if (config.NUMERO_DUENO && botClient) {
      try {
        await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
          `📋 *Consulta de cliente sobre proceso*\n\n` +
          `👤 Cliente: *${clienteId.replace('@c.us','')}*\n\n` +
          `💬 *Descripción:*\n"${texto}"\n\n` +
          `📲 Responde directamente a ese número cuando puedas.`
        );
      } catch (e) { console.error('Error notificando consulta:', e.message); }
    }

    sessionMgr.eliminarSesion(clienteId);
    await msg.reply(
      `✅ *Recibido.*\n\n` +
      `Le pasamos tu consulta a nuestro equipo. 😊\n` +
      `Te responderemos *a la brevedad posible* dentro de nuestro horario:\n\n` +
      `${horarios.textoHorarios()}\n\n` +
      `_*${config.NOMBRE_NEGOCIO}*_`
    );
    return;
  }

  // ════════════════════════════════════════
  //  ELECCIÓN DE MÉTODO DE PAGO
  // ════════════════════════════════════════

  if (estado === 'ELIGIENDO_PAGO') {
    const t = normalizar(texto);
    const esNequi    = t.includes('1') || t.includes('nequi');
    const esEfectivo = t.includes('2') || t.includes('efectivo') || t.includes('cash');

    if (esNequi) {
      sessionMgr.actualizarSesion(clienteId, {
        metodoPago: 'nequi',
        estado: 'ESPERANDO_COMPROBANTE',
      });
      await msg.reply(anticipo.mensajeNequi(sesion.total));

      // Iniciar timer de 5 minutos
      anticipo.iniciarTimer(clienteId, async () => {
        const sesionActual = sessionMgr.obtenerSesion(clienteId);
        if (sesionActual && sesionActual.estado === 'ESPERANDO_COMPROBANTE') {
          sessionMgr.eliminarSesion(clienteId);
          try {
            await botClient.sendMessage(clienteId,
              `⏰ *Pedido cancelado automáticamente*\n\n` +
              `No recibimos el comprobante de Nequi en el tiempo límite.\n\n` +
              `Si deseas intentarlo de nuevo, escríbenos. 😊\n` +
              `_*${config.NOMBRE_NEGOCIO}*_`
            );
          } catch (e) { console.error('Error cancelación:', e.message); }
        }
      });

    } else if (esEfectivo) {
      sessionMgr.actualizarSesion(clienteId, { metodoPago: 'efectivo' });
      await msg.reply(anticipo.mensajeEfectivo(sesion.total));

      // Notificar al dueño
      if (config.NUMERO_DUENO) {
        try {
          await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
            `📋 *Pedido en efectivo registrado*\n\n` +
            `👤 Cliente: *${clienteId.replace('@c.us','')}*\n` +
            `💵 Total a cobrar: *${formatPrecio(sesion.total)}*\n` +
            `⚠️ Pago al recoger — sin anticipo`
          );
        } catch (e) { console.error('Error notificando:', e.message); }
      }

      await procesarPedidoFinal(msg, clienteId);

    } else {
      await msg.reply('Por favor responde *1* para Nequi o *2* para Efectivo.');
    }
    return;
  }

  // ════════════════════════════════════════
  //  COMPROBANTE DE PAGO (anticipo)
  // ════════════════════════════════════════

  if (estado === 'ESPERANDO_COMPROBANTE') {
    await procesarComprobante(msg, clienteId);
    return;
  }

  // ════════════════════════════════════════
  //  MANUALIDADES — CANTIDAD GENERAL
  //  (Llaveros, Tazas)
  // ════════════════════════════════════════

  if (estado === 'MAN_CANTIDAD') {
    const cantidad = parseInt(texto);
    if (isNaN(cantidad) || cantidad < 1) {
      const preg = `Por favor escribe la *cantidad* que necesitas. _Ejemplo: 2_`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }
    const s      = sessionMgr.obtenerSesion(clienteId);
    const precio = s.servicio === 'LLAVERO' ? config.LLAVERO.PRECIO : config.TAZA.PRECIO;
    const nombre = s.servicio === 'LLAVERO' ? '🔑 Llavero' : '☕ Taza';
    const total  = cantidad * precio;

    sessionMgr.actualizarSesion(clienteId, { cantidad, total, estado: 'MAN_DISENO' });
    const preg =
      `¿Tienes el diseño o foto lista?\n\n` +
      `• Envíala por aquí 📎\n` +
      `• O descríbeme qué frase o imagen quieres\n` +
      `_También podemos ayudarte con el diseño._`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'MAN_COMBO') {
    const cantidad = parseInt(texto);
    if (isNaN(cantidad) || cantidad < 1) {
      const preg = `Por favor escribe cuántos combos deseas. _Ejemplo: 2_`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }
    const s = sessionMgr.obtenerSesion(clienteId);
    const tipo = s.comboTipo || 'COMBO_LT';

    const precios = {
      COMBO_LT: (config.LLAVERO.PRECIO + config.TAZA.PRECIO) * 0.90,
      COMBO_LC: (config.LLAVERO.PRECIO + config.CAMISETA.PRECIO) * 0.90,
      COMBO_TC: (config.TAZA.PRECIO + config.CAMISETA.PRECIO) * 0.90,
      COMBO_LLT: (config.LLAVERO.PRECIO + config.TAZA.PRECIO + config.CAMISETA.PRECIO) * 0.85,
    };

    const precioCombo = Math.round(precios[tipo] || precios.COMBO_LT);
    const total = precioCombo * cantidad;

    sessionMgr.actualizarSesion(clienteId, {
      cantidad,
      precioUnit: precioCombo,
      total,
      estado: 'CONFIRMANDO',
      servicio: 'COMBO',
    });

    await msg.reply(
      `🎁 *Resumen Combo*\n` +
      `Tipo: *${{
        COMBO_LT: 'Llavero + Taza',
        COMBO_LC: 'Llavero + Camiseta',
        COMBO_TC: 'Taza + Camiseta',
        COMBO_LLT: 'Llavero + Taza + Camiseta',
      }[tipo]}*\n` +
      `Cantidad: *${cantidad}*\n` +
      `Precio por combo: *${formatPrecio(precioCombo)}*\n` +
      `💵 *Total: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  if (estado === 'MAN_DISENO') {
    const s = sessionMgr.obtenerSesion(clienteId);
    let disenoDesc = texto;

    // Si envió imagen, guardarla
    if (msg.hasMedia) {
      const media = await msg.downloadMedia();
      const fsLib = require('fs-extra');
      const pathLib = require('path');
      await fsLib.ensureDir(config.ARCHIVOS_DIR);
      const ext    = media.mimetype.includes('pdf') ? 'pdf' : media.mimetype.includes('png') ? 'png' : 'jpg';
      const nombre = `diseno_${s.servicio}_${clienteId.replace('@c.us','')}_${Date.now()}.${ext}`;
      const ruta   = pathLib.join(config.ARCHIVOS_DIR, nombre);
      await fsLib.writeFile(ruta, Buffer.from(media.data, 'base64'));
      disenoDesc = `[imagen adjunta: ${nombre}]`;
      sessionMgr.actualizarSesion(clienteId, { disenoRuta: ruta });
    }

    sessionMgr.actualizarSesion(clienteId, { disenoDesc, estado: 'MAN_EXTRA' });
    await msg.reply(
      `👍 Diseño registrado: _${disenoDesc || 'texto/imagen'}_.\n\n` +
      `¿Deseas agregar algo más?\n` +
      `• Mensaje personalizado\n` +
      `• Varias fotos\n` +
      `• Detalles de color / estilo\n` +
      `_Escribe 'no' si no necesitas nada extra, o describe lo que quieras._`
    );
    iniciarRecordatorio(clienteId, '¿Deseas agregar algo más?');
    return;
  }

  // ════════════════════════════════════════
  //  EXTRAS LLAVERO/TAZA
  // ════════════════════════════════════════

  if (estado === 'MAN_EXTRA') {
    const s = sessionMgr.obtenerSesion(clienteId);
    const extraTexto = texto.trim();
    const extraNorm = normalizar(extraTexto);

    // Si no quiere extras, ir a confirmación
    if (extraNorm === '' || ['no', 'nada', 'nop', 'no gracias'].some(w => extraNorm === w || extraNorm.includes(w))) {
      const precio = s.servicio === 'LLAVERO' ? config.LLAVERO.PRECIO : config.TAZA.PRECIO;
      const nombre = s.servicio === 'LLAVERO' ? '🔑 Llavero personalizado' : '☕ Taza personalizada';
      const total  = s.cantidad * precio;

      sessionMgr.actualizarSesion(clienteId, { extraDesc: null, total, estado: 'CONFIRMANDO' });
      await msg.reply(
        `📋 *Resumen:*\n\n` +
        `${nombre}\n` +
        `🔢 Cantidad: *${s.cantidad}*\n` +
        `🎨 Diseño: _${s.disenoDesc || 'No especificado'}_\n` +
        `──────────────────\n` +
        `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
        `¿Confirmas? *Sí / No*`
      );
      return;
    }

    // Agregar extra y ajuste de precio
    let extraCosto = 0;
    if (extraNorm.includes('frase') || extraNorm.includes('mensaje')) extraCosto += 2000;
    if (extraNorm.includes('varias') || extraNorm.includes('fotos') || extraNorm.includes('fotograf')) extraCosto += 3000;
    if (extraNorm.includes('color') || extraNorm.includes('estilo')) extraCosto += 1500;

    const precio = s.servicio === 'LLAVERO' ? config.LLAVERO.PRECIO : config.TAZA.PRECIO;
    const nombre = s.servicio === 'LLAVERO' ? '🔑 Llavero personalizado' : '☕ Taza personalizada';
    const total  = s.cantidad * precio + extraCosto;

    sessionMgr.actualizarSesion(clienteId, { extraDesc: extraTexto, total, estado: 'CONFIRMANDO' });
    await msg.reply(
      `📋 *Resumen:*\n\n` +
      `${nombre}\n` +
      `🔢 Cantidad: *${s.cantidad}*\n` +
      `🎨 Diseño: _${s.disenoDesc || 'No especificado'}_\n` +
      `✏️ Extra: _${extraTexto}_\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  CAMISETA
  // ════════════════════════════════════════

  if (estado === 'MAN_CAMISETA') {
    sessionMgr.actualizarSesion(clienteId, { tallaCamiseta: texto, estado: 'MAN_CAMISETA_CANT' });
    const preg = `¿Cuántas camisetas necesitas?`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'MAN_CAMISETA_CANT') {
    const cantidad = parseInt(texto);
    if (isNaN(cantidad) || cantidad < 1) {
      await msg.reply('Por favor escribe un número válido.');
      return;
    }
    sessionMgr.actualizarSesion(clienteId, { cantidad, estado: 'MAN_CAMISETA_DISENO' });
    const preg =
      `Perfecto. Envíame el *diseño o foto* que quieres en la camiseta 📎\n` +
      `_O descríbeme qué quieres._`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'MAN_CAMISETA_DISENO') {
    const s = sessionMgr.obtenerSesion(clienteId);
    let disenoDesc = texto;

    if (msg.hasMedia) {
      const media = await msg.downloadMedia();
      const fsLib = require('fs-extra');
      const pathLib = require('path');
      await fsLib.ensureDir(config.ARCHIVOS_DIR);
      const nombre = `diseno_camiseta_${clienteId.replace('@c.us','')}_${Date.now()}.jpg`;
      const ruta   = pathLib.join(config.ARCHIVOS_DIR, nombre);
      await fsLib.writeFile(ruta, Buffer.from(media.data, 'base64'));
      disenoDesc = `[imagen adjunta: ${nombre}]`;
      sessionMgr.actualizarSesion(clienteId, { disenoRuta: ruta });
    }

    const isDoble = /doble\s+sublimaci[oó]n|sublimaci[oó]n\s+doble/.test(normalizar(texto));

    if (isDoble) {
      const precioUnit = config.CAMISETA.DOBLE_SUBLIMACION;
      const total = s.cantidad * precioUnit;
      sessionMgr.actualizarSesion(clienteId, {
        disenoDesc,
        precioUnit,
        total,
        servicio: 'CAMISETA',
        estado: 'CONFIRMANDO',
      });

      await msg.reply(
        `👕 *Camiseta doble sublimación*\n` +
        `Talla: *${s.tallaCamiseta}*\n` +
        `Cantidad: *${s.cantidad}*\n` +
        `Diseño: _${disenoDesc}_\n` +
        `\n` +
        `💵 *Subtotal: ${formatPrecio(total)}* (c/u ${formatPrecio(precioUnit)})\n\n` +
        `¿Confirmas? *Sí / No*`
      );
      return;
    }

    // Camiseta no tiene precio fijo — notificar al dueño para cotizar
    sessionMgr.actualizarSesion(clienteId, { disenoDesc, estado: 'FINALIZADO' });

    if (config.NUMERO_DUENO && botClient) {
      try {
        await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
          `👕 *Cotización de camiseta*\n\n` +
          `👤 Cliente: *${clienteId.replace('@c.us','')}*\n` +
          `📏 Talla: *${s.tallaCamiseta}*\n` +
          `🔢 Cantidad: *${s.cantidad}*\n` +
          `🎨 Diseño: _${disenoDesc}_\n\n` +
          `Respóndele directamente para cotizar.`
        );
      } catch (e) {}
    }

    sessionMgr.eliminarSesion(clienteId);
    await msg.reply(
      `👕 ¡Recibido! Las camisetas tienen precio variable según el diseño.\n\n` +
      `Te contactaremos pronto para darte la cotización exacta. 😊\n\n` +
      `_*${config.NOMBRE_NEGOCIO}*_`
    );
    return;
  }

  // ════════════════════════════════════════
  //  TARJETA DE AMOR / DEDICATORIA
  // ════════════════════════════════════════

  if (estado === 'TAMOR_MATERIAL') {
    const t = normalizar(texto);
    let precio = null; let material = '';
    if (t.includes('1') || t.includes('foto') || t.includes('fotografic')) {
      precio = config.TARJETA_AMOR.FOTO; material = 'Papel fotográfico';
    }
    if (t.includes('2') || t.includes('cartulin')) {
      precio = config.TARJETA_AMOR.CARTULINA; material = 'Cartulina';
    }
    if (!precio) {
      const preg = `Por favor responde *1* para papel fotográfico o *2* para cartulina.`;
      await msg.reply(preg); iniciarRecordatorio(clienteId, preg); return;
    }
    sessionMgr.actualizarSesion(clienteId, { materialTarjeta: material, precioPorHoja: precio, estado: 'TAMOR_CANTIDAD' });
    const preg = `¿Cuántas tarjetas necesitas?`;
    await msg.reply(preg); iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'TAMOR_CANTIDAD') {
    const cantidad = parseInt(texto);
    if (isNaN(cantidad) || cantidad < 1) {
      await msg.reply('Por favor escribe un número válido. _Ejemplo: 2_'); return;
    }
    const s     = sessionMgr.obtenerSesion(clienteId);
    const total = cantidad * s.precioPorHoja;
    sessionMgr.actualizarSesion(clienteId, { cantidad, copias: cantidad, total, estado: 'CONFIRMANDO' });
    await msg.reply(
      `📋 *Tarjeta de amor / Dedicatoria:*\n\n` +
      `📄 Material: *${s.materialTarjeta}*\n` +
      `🔢 Cantidad: *${cantidad}*\n` +
      `💰 Precio c/u: *${formatPrecio(s.precioPorHoja)}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  TARJETAS DE PRESENTACIÓN
  // ════════════════════════════════════════

  if (estado === 'TP_CANTIDAD') {
    const cantidad = parseInt(texto);
    const max      = config.TARJETA_PRESENTACION.MAX_UNIDADES;

    if (isNaN(cantidad) || cantidad < 1) {
      await msg.reply('Por favor escribe un número válido. _Ejemplo: 100_'); return;
    }
    if (cantidad > max) {
      await msg.reply(`⚠️ Solo hacemos hasta *${max} tarjetas* por pedido.\n¿Cuántas quieres? _(máx ${max})_`); return;
    }

    // Calcular descuento
    const precioUnit = config.TARJETA_PRESENTACION.PRECIO_UNIDAD;
    let descuento = 0;
    let descLabel = '';
    if (cantidad > 200) {
      descuento = config.TARJETA_PRESENTACION.DESCUENTO_2;
      descLabel = '15% de descuento 🎉';
    } else if (cantidad > 100) {
      descuento = config.TARJETA_PRESENTACION.DESCUENTO_1;
      descLabel = '10% de descuento 🎉';
    }

    const subtotal = cantidad * precioUnit;
    const ahorro   = Math.round(subtotal * descuento);
    const total    = subtotal - ahorro;

    sessionMgr.actualizarSesion(clienteId, { cantidad, copias: cantidad, total, descuento, estado: 'TP_DISENO' });

    let resumen =
      `🔢 Cantidad: *${cantidad}* tarjetas\n` +
      `💰 Precio unitario: *${formatPrecio(precioUnit)}*\n`;
    if (descuento > 0) {
      resumen += `🎁 ${descLabel} — ahorras *${formatPrecio(ahorro)}*\n`;
    }
    resumen += `──────────────────\n💵 *TOTAL: ${formatPrecio(total)}*\n\n`;

    await msg.reply(
      `💼 *Tarjetas de presentación:*\n\n${resumen}` +
      `Ahora envíame el *diseño* o los *datos* que deben ir en la tarjeta 📎\n` +
      `_Nombre, cargo, teléfono, correo, logo, etc._`
    );
    return;
  }

  if (estado === 'TP_DISENO') {
    const s = sessionMgr.obtenerSesion(clienteId);
    let disenoDesc = texto;

    if (msg.hasMedia) {
      const media = await msg.downloadMedia();
      const fsLib = require('fs-extra');
      const pathLib = require('path');
      await fsLib.ensureDir(config.ARCHIVOS_DIR);
      const ext    = media.mimetype.includes('pdf') ? 'pdf' : media.mimetype.includes('png') ? 'png' : 'jpg';
      const nombre = `tarjeta_pres_${clienteId.replace('@c.us','')}_${Date.now()}.${ext}`;
      const ruta   = pathLib.join(config.ARCHIVOS_DIR, nombre);
      await fsLib.writeFile(ruta, Buffer.from(media.data, 'base64'));
      disenoDesc = `[archivo: ${nombre}]`;
      sessionMgr.actualizarSesion(clienteId, { disenoRuta: ruta });
    }

    sessionMgr.actualizarSesion(clienteId, { disenoDesc, estado: 'CONFIRMANDO' });
    await msg.reply(
      `📋 *Resumen — Tarjetas de presentación:*\n\n` +
      `🔢 Cantidad: *${s.cantidad}*\n` +
      `🎨 Diseño/datos: _${disenoDesc}_\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(s.total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  RETRATO
  // ════════════════════════════════════════

  if (estado === 'RET_TAMANO') {
    const t = normalizar(texto);
    let opcion = null;

    if (t.includes('1') || t.includes('grande') || t.includes('20') || t.includes('25')) {
      opcion = 'GRANDE';
    } else if (t.includes('2') || t.includes('peque') || t.includes('10') || t.includes('15')) {
      opcion = 'PEQUENO';
    }

    if (!opcion) {
      const preg = `Por favor responde *1* para el retrato grande (20x25 cm) o *2* para el pequeño (10x15 cm).`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }

    const datos = config.RETRATO[opcion];
    sessionMgr.actualizarSesion(clienteId, {
      retratoOpcion: opcion,
      total: datos.PRECIO,
      estado: 'RET_CANTIDAD',
    });

    const preg = `✅ *Retrato ${opcion === 'GRANDE' ? 'grande' : 'pequeño'} ${datos.MEDIDA}*\n💵 ${formatPrecio(datos.PRECIO)} — _${datos.INCLUYE}_\n\n¿Cuántos retratos necesitas?`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'RET_CANTIDAD') {
    const cantidad = parseInt(texto);
    if (isNaN(cantidad) || cantidad < 1) {
      await msg.reply('Por favor escribe un número válido. _Ejemplo: 2_');
      return;
    }

    const s     = sessionMgr.obtenerSesion(clienteId);
    const datos = config.RETRATO[s.retratoOpcion];
    const total = cantidad * datos.PRECIO;

    sessionMgr.actualizarSesion(clienteId, { cantidad, copias: cantidad, total, estado: 'RET_FOTO' });

    const preg = `📸 Ahora envíame la *foto* que deseas usar para el retrato.\n_Asegúrate que sea una foto clara y de buena calidad._`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'RET_FOTO') {
    if (!msg.hasMedia) {
      const preg = `📸 Por favor envíame la *foto* para el retrato.`;
      await msg.reply(preg);
      iniciarRecordatorio(clienteId, preg);
      return;
    }

    const media  = await msg.downloadMedia();
    const fsLib  = require('fs-extra');
    const pathLib = require('path');
    await fsLib.ensureDir(config.ARCHIVOS_DIR);
    const ext    = media.mimetype.includes('png') ? 'png' : 'jpg';
    const nombre = `retrato_${clienteId.replace('@c.us','')}_${Date.now()}.${ext}`;
    const ruta   = pathLib.join(config.ARCHIVOS_DIR, nombre);
    await fsLib.writeFile(ruta, Buffer.from(media.data, 'base64'));

    const s    = sessionMgr.obtenerSesion(clienteId);
    const datos = config.RETRATO[s.retratoOpcion];

    sessionMgr.actualizarSesion(clienteId, { fotoRuta: ruta, estado: 'CONFIRMANDO' });

    await msg.reply(
      `📋 *Resumen — Retrato:*\n\n` +
      `🖼️ Tamaño: *${datos.MEDIDA}*\n` +
      `📦 Incluye: *${datos.INCLUYE}*\n` +
      `🔢 Cantidad: *${s.cantidad}*\n` +
      `💰 Precio c/u: *${formatPrecio(datos.PRECIO)}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(s.total)}*\n\n` +
      `_Se requiere el 50% de anticipo para comenzar._\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  LAMINACIÓN
  // ════════════════════════════════════════

  if (estado === 'LAM_TIPO') {
    const t = normalizar(texto);
    let precio = null; let tipoLam = '';
    if (t.includes('1') || t.includes('carnet') || t.includes('tarjeta') || t.includes('personal')) {
      precio = config.LAMINACION.CARNET; tipoLam = 'Carnet / documento personal';
    }
    if (t.includes('2') || t.includes('hoja') || t.includes('completa')) {
      precio = config.LAMINACION.HOJA_COMPLETA; tipoLam = 'Hoja completa';
    }
    if (!precio) {
      const preg = `Por favor responde *1* para carnet/tarjeta o *2* para hoja completa.`;
      await msg.reply(preg); iniciarRecordatorio(clienteId, preg); return;
    }
    sessionMgr.actualizarSesion(clienteId, { tipoLaminacion: tipoLam, precioPorHoja: precio, estado: 'LAM_CANTIDAD' });
    const preg = `¿Cuántos documentos vas a laminar?`;
    await msg.reply(preg); iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (estado === 'LAM_CANTIDAD') {
    const cantidad = parseInt(texto);
    if (isNaN(cantidad) || cantidad < 1) {
      await msg.reply('Por favor escribe un número válido.'); return;
    }
    const s     = sessionMgr.obtenerSesion(clienteId);
    const total = cantidad * s.precioPorHoja;
    sessionMgr.actualizarSesion(clienteId, { cantidad, copias: cantidad, total, estado: 'CONFIRMANDO' });
    await msg.reply(
      `📋 *Laminación:*\n\n` +
      `📄 Tipo: *${s.tipoLaminacion}*\n` +
      `🔢 Cantidad: *${cantidad}*\n` +
      `💰 Precio c/u: *${formatPrecio(s.precioPorHoja)}*\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // ════════════════════════════════════════
  //  CONFIRMACIÓN FINAL (todos los servicios)
  // ════════════════════════════════════════

  if (estado === 'CONFIRMANDO') {
    const t = normalizar(texto);

    if (t.startsWith('si') || t === 's' || t === 'yes' || t.includes('confirm') || t.includes('dale') || t.includes('listo') || t.includes('ok')) {
      await confirmarPedido(msg, sesion, clienteId);

    } else if (t.startsWith('no') || t === 'n' || t.includes('cancel')) {
      sessionMgr.eliminarSesion(clienteId);
      await msg.reply(`❌ Pedido cancelado.\n\nSi necesitas algo más, escríbenos. 😊\n_*${config.NOMBRE_NEGOCIO}*_`);

    } else {
      await msg.reply('Por favor responde *Sí* para confirmar o *No* para cancelar.');
    }
    return;
  }

  // ════════════════════════════════════════
  //  ESTADO DESCONOCIDO: reiniciar
  // ════════════════════════════════════════
  sessionMgr.eliminarSesion(clienteId);
  await manejarMensaje(msg, null);
}

// ── Procesar PDF para impresión básica ───────────────────────

async function procesarPDFImpresion(msg, sesion, clienteId, mediaYaDescargado = null) {
  try {
    const media = mediaYaDescargado || await msg.downloadMedia();
    if (!media || media.mimetype !== 'application/pdf') {
      await msg.reply('⚠️ Por favor envía un archivo *PDF* válido.\n_Si tienes un Word, primero conviértelo a PDF._');
      return;
    }

    await msg.reply('📥 Analizando tu PDF...');

    const { rutaArchivo, nombreArchivo } = await pdfHandler.guardarPDF(media, clienteId);
    const paginas    = await pdfHandler.contarPaginas(rutaArchivo);
    const nivelTinta = await analizador.analizarNivelTinta(rutaArchivo);

    sessionMgr.actualizarSesion(clienteId, {
      pdfRuta:      rutaArchivo,
      pdfNombre:    nombreArchivo,
      paginasTotal: paginas,   // Total real del PDF
      paginas,                 // Páginas a imprimir (puede cambiar)
      nivelTinta,
      estado: 'IMP_TIPO',
    });

    const nivelLabel = nivelTinta === 'alto' ? 'Alto 🔴 _(ilustraciones/gráficos)_' : 'Normal 🟢 _(texto/documento)_';

    // Si tiene más de 1 página, preguntar si quiere todas o algunas
    let msgPaginas = `📄 PDF recibido: *${paginas} página(s)*\n🖊️ Contenido: *${nivelLabel}*\n`;

    if (paginas > 1) {
      msgPaginas +=
        `\n¿Quieres imprimir *todas las páginas* o solo algunas?\n` +
        `• Escribe *todas* para imprimir el documento completo\n` +
        `• O dime cuáles: _"solo la primera"_, _"las 3 primeras"_, _"página 2 y 3"_, etc.`;

      sessionMgr.actualizarSesion(clienteId, { estado: 'IMP_PAGINAS' });
      await msg.reply(msgPaginas);
      iniciarRecordatorio(clienteId, msgPaginas);
    } else {
      msgPaginas += `\n¿Cómo lo imprimes?\n1️⃣ Blanco y negro\n2️⃣ Color`;
      await msg.reply(msgPaginas);
    }

  } catch (err) {
    console.error('Error PDF:', err.message);
    await msg.reply('😔 Ocurrió un error con el archivo. Intenta enviarlo de nuevo.');
  }
}

// ── Procesar PDF para cartulina ───────────────────────────────

async function procesarPDFCartulina(msg, sesion, clienteId) {
  try {
    const media = await msg.downloadMedia();
    if (!media || media.mimetype !== 'application/pdf') {
      await msg.reply('⚠️ Por favor envía un archivo *PDF* válido.');
      return;
    }
    await msg.reply('📥 Analizando tu PDF...');
    const { rutaArchivo } = await pdfHandler.guardarPDF(media, clienteId);
    const paginas    = await pdfHandler.contarPaginas(rutaArchivo);
    const nivelTinta = await analizador.analizarNivelTinta(rutaArchivo);
    const precio     = nivelTinta === 'alto' ? config.CARTULINA.alto : config.CARTULINA.bajo;

    sessionMgr.actualizarSesion(clienteId, {
      pdfRuta: rutaArchivo,
      paginas,
      nivelTinta,
      precioPorHoja: precio,
      estado: 'CAR_COPIAS',
    });

    await msg.reply(
      `📄 PDF analizado: *${paginas} página(s)*\n` +
      `Precio por hoja: *${formatPrecio(precio)}*\n\n` +
      `¿Cuántas copias necesitas?`
    );
  } catch (err) {
    console.error('Error cartulina:', err.message);
    await msg.reply('😔 Error procesando el archivo. Intenta de nuevo.');
  }
}

// ── Flujo Hoja de Vida ────────────────────────────────────────

async function manejarHojaDeVida(msg, sesion, clienteId, texto) {
  const estado  = sesion.estado;
  const hvDatos = sesion.hvDatos || {};

  const preguntas = [
    { estado: 'HV_INICIO',       campo: 'nombre',        pregunta: '¿Cuál es tu *lugar de nacimiento*?' },
    { estado: 'HV_NACIMIENTO',   campo: 'lugNacimiento', pregunta: '¿Cuál es tu *fecha de nacimiento*? _(Ej: 15/03/1995)_' },
    { estado: 'HV_FECHA_NAC',    campo: 'fechaNac',      pregunta: '¿Cuál es tu *número de documento* (cédula)?' },
    { estado: 'HV_DOCUMENTO',    campo: 'documento',     pregunta: '¿Cuál es tu *número de teléfono*?' },
    { estado: 'HV_TELEFONO',     campo: 'telefono',      pregunta: '¿Cuál es tu *correo electrónico*?' },
    { estado: 'HV_CORREO',       campo: 'correo',        pregunta: '¿Cuál es tu *dirección* de residencia?' },
    { estado: 'HV_DIRECCION',    campo: 'direccion',     pregunta: '¿Cuál es tu *ocupación o profesión*?' },
    { estado: 'HV_OCUPACION',    campo: 'ocupacion',     pregunta: '¿Tienes *experiencia laboral*? Si sí, escríbela así:\n_Empresa, cargo, año inicio - año fin_\n_(Escribe "ninguna" si no tienes)_' },
    { estado: 'HV_EXPERIENCIA',  campo: 'experiencia',   pregunta: '¿Cuál es tu *nivel de educación*?\n_(Ej: Bachiller, Técnico en..., Universitario en...)_' },
    { estado: 'HV_EDUCACION',    campo: 'educacion',     pregunta: 'Dame *2 referencias familiares*:\n_(Nombre completo, celular, parentesco)_' },
    { estado: 'HV_REF_FAM',      campo: 'refFamiliares', pregunta: 'Dame *2 referencias personales o laborales*:\n_(Nombre completo, celular, cargo/empresa)_' },
    { estado: 'HV_REF_PERS',     campo: 'refPersonales', pregunta: 'Por último, envíame una *foto tuya de frente* para editar con traje. 📸' },
  ];

  // Guardar respuesta actual
  const preguntaActual = preguntas.find(p => p.estado === estado);
  if (preguntaActual) {
    hvDatos[preguntaActual.campo] = texto;
  }

  // Avanzar al siguiente estado
  const idx = preguntas.findIndex(p => p.estado === estado);

  if (estado === 'HV_INICIO') {
    hvDatos.nombre = texto;
    sessionMgr.actualizarSesion(clienteId, { hvDatos, estado: 'HV_NACIMIENTO' });
    await msg.reply(preguntas[0].pregunta);
    return;
  }

  if (estado === 'HV_REF_PERS') {
    // Siguiente paso: pedir foto
    sessionMgr.actualizarSesion(clienteId, { hvDatos, estado: 'HV_FOTO' });
    await msg.reply('Por último, envíame una *foto tuya de frente* para editar con traje. 📸');
    return;
  }

  if (estado === 'HV_FOTO') {
    if (!msg.hasMedia) {
      await msg.reply('Por favor envíame la *foto* para continuar. 📸');
      return;
    }
    const media = await msg.downloadMedia();
    const fs   = require('fs-extra');
    const path = require('path');
    await fs.ensureDir(config.ARCHIVOS_DIR);
    const nombre = `hv_foto_${clienteId.replace('@c.us','')}_${Date.now()}.jpg`;
    const ruta   = path.join(config.ARCHIVOS_DIR, nombre);
    await fs.writeFile(ruta, Buffer.from(media.data, 'base64'));
    hvDatos.fotoRuta = ruta;

    // Guardar datos de HV en archivo
    const rutaJSON = require('path').join(config.PEDIDOS_DIR, `hv_${clienteId.replace('@c.us','')}_${Date.now()}.json`);
    await require('fs-extra').ensureDir(config.PEDIDOS_DIR);
    await require('fs-extra').writeJSON(rutaJSON, hvDatos, { spaces: 2 });

    sessionMgr.actualizarSesion(clienteId, {
      hvDatos,
      total: config.HOJA_DE_VIDA.EDICION,
      estado: 'HV_CARPETA',
    });

    await msg.reply(
      `✅ ¡Datos completos!\n\n` +
      `📋 *Hoja de Vida para:* ${hvDatos.nombre}\n` +
      `💵 Edición: *${formatPrecio(config.HOJA_DE_VIDA.EDICION)}*\n\n` +
      `¿Deseas agregar la carpeta blanca?\n` +
      `1️⃣ Sí (+${formatPrecio(config.HOJA_DE_VIDA.CARPETA)})\n` +
      `2️⃣ No`
    );
    return;
  }

  if (estado === 'HV_CARPETA') {
    const t = normalizar(texto);
    let total = config.HOJA_DE_VIDA.EDICION;
    let carpeta = false;
    if (t.includes('1') || t.includes('si') || t.includes('sí')) { total += config.HOJA_DE_VIDA.CARPETA; carpeta = true; }

    sessionMgr.actualizarSesion(clienteId, { total, carpeta, estado: 'CONFIRMANDO' });
    await msg.reply(
      `📋 *Resumen Hoja de Vida:*\n\n` +
      `👤 *${hvDatos.nombre}*\n` +
      `✅ Edición + foto con traje\n` +
      `✅ Certificados judiciales\n` +
      `${carpeta ? `✅ Carpeta blanca\n` : ''}` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(total)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  // Avanzar pregunta normal
  if (idx >= 0 && idx < preguntas.length - 1) {
    const siguiente = preguntas[idx + 1];
    sessionMgr.actualizarSesion(clienteId, { hvDatos, estado: siguiente.estado });
    await msg.reply(siguiente.pregunta);
  }
}

// ── Confirmación y cierre del pedido ─────────────────────────

async function confirmarPedido(msg, sesion, clienteId) {
  try {
    const s = sessionMgr.obtenerSesion(clienteId);
    const total = Number(s.total) || 0;

    console.log(`💰 Confirmando pedido — Total: $${total} — Servicio: ${s.servicio}`);

    // Pedidos sin total definido (camiseta, etc.) — el dueño cotiza
    if (total === 0) {
      await procesarPedidoFinal(msg, clienteId);
      return;
    }

    // ¿Requiere anticipo? (total > $2.000 O servicio con anticipo obligatorio)
    if (anticipo.requiereAnticipo(total, s.servicio)) {
      sessionMgr.actualizarSesion(clienteId, { estado: 'ELIGIENDO_PAGO' });
      await msg.reply(anticipo.mensajeAnticipo(total));
      return;
    }

    // Total <= $2.000: procesar pero informar método de pago
    await msg.reply(
      `💵 *Total a pagar: ${formatPrecio(total)}*\n\n` +
      `Puedes pagar:\n` +
      `• 💳 *Nequi:* ${config.NEQUI_NUMERO} — ${config.NEQUI_NOMBRE}\n` +
      `• 💵 *Efectivo* al recoger\n\n` +
      `✅ Tu pedido quedó registrado. ¡Te esperamos! 😊`
    );
    await procesarPedidoFinal(msg, clienteId);

  } catch (err) {
    console.error('Error confirmando:', err.message);
    await msg.reply('😔 Hubo un error al procesar. Por favor intenta de nuevo.');
  }
}

// ── Procesar comprobante de pago ──────────────────────────────

async function procesarComprobante(msg, clienteId) {
  if (!msg.hasMedia) {
    await msg.reply(
      `📸 Por favor envía la *captura de pantalla* del comprobante de Nequi.\n` +
      `⏳ Tienes pocos minutos antes de que se cancele el pedido.`
    );
    return;
  }

  try {
    const media = await msg.downloadMedia();
    const fs    = require('fs-extra');
    const path  = require('path');
    await fs.ensureDir(config.ARCHIVOS_DIR);
    const nombre = `comprobante_${clienteId.replace('@c.us','')}_${Date.now()}.jpg`;
    const ruta   = path.join(config.ARCHIVOS_DIR, nombre);
    await fs.writeFile(ruta, Buffer.from(media.data, 'base64'));

    anticipo.cancelarTimer(clienteId);

    const s          = sessionMgr.obtenerSesion(clienteId);
    const valorAntic = anticipo.calcularAnticipo(s.total);
    const saldo      = s.total - valorAntic;

    // Notificar al dueño
    if (config.NUMERO_DUENO) {
      try {
        await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
          `💰 *Anticipo recibido*\n\n` +
          `👤 Cliente: *${clienteId.replace('@c.us','')}*\n` +
          `💵 Anticipo: *${formatPrecio(valorAntic)}*\n` +
          `💵 Saldo al recoger: *${formatPrecio(saldo)}*\n` +
          `💵 Total: *${formatPrecio(s.total)}*`
        );
      } catch (e) { console.error('Error notificando dueño:', e.message); }
    }

    await msg.reply(
      `✅ *¡Comprobante recibido!*\n\n` +
      `💰 Anticipo registrado: *${formatPrecio(valorAntic)}*\n` +
      `💵 Saldo al recoger: *${formatPrecio(saldo)}*\n\n` +
      `🖨️ Estamos preparando tu pedido. ¡Gracias! 😊`
    );

    sessionMgr.actualizarSesion(clienteId, { comprobanteRuta: ruta });
    await procesarPedidoFinal(msg, clienteId);

  } catch (err) {
    console.error('Error procesando comprobante:', err.message);
    await msg.reply('😔 Error al recibir el comprobante. Intenta enviarlo de nuevo.');
  }
}

// ── Guardar e imprimir pedido final ──────────────────────────

async function procesarPedidoFinal(msg, clienteId) {
  const s = sessionMgr.obtenerSesion(clienteId);

  await msg.reply('⏳ Procesando tu pedido...');

  // Asegurar que el clienteId esté en la sesión para el registro
  s.clienteId = clienteId;

  const pedido = await pedidosMgr.guardarPedido(s);
  await clientes.registrarCliente(clienteId, { pedido });

  const esEpson = config.SERVICIOS_EPSON.includes(s.servicio);
  const tiempoEstimado = horarios.tiempoServicio(s.servicio, {
    paginas:  s.paginas  || 1,
    copias:   s.copias   || 1,
    tipo:     s.tipoPrint || 'BN',
    cantidad: s.copias   || 1,
  });

  if (esEpson) {
    // ── Trabajo para Epson: avisar al dueño ──────────────────
    if (config.NUMERO_DUENO && botClient) {
      const nombreServicio = {
        FOTOGRAFICA: '🖼️ Fotográfico',
        CARTULINA:   '🗂️ Cartulina',
        ADHESIVO:    '🏷️ Adhesivo',
      }[s.servicio] || s.servicio;

      const detalles =
        s.servicio === 'FOTOGRAFICA'
          ? `📐 Tamaño: ${s.tamanoFoto || '-'}\n`
          : s.servicio === 'ADHESIVO'
          ? `📐 Tamaño: ${s.tamanoAdhesivo || '-'}\n`
          : `📄 Páginas: ${s.paginas || '-'} | Copias: ${s.copias || '-'}\n`;

      try {
        await botClient.sendMessage(`${config.NUMERO_DUENO}@c.us`,
          `🖨️ *Trabajo Epson pendiente*\n\n` +
          `👤 Cliente: *${clienteId.replace('@c.us','')}*\n` +
          `🆔 Pedido: *${pedido.id}*\n` +
          `📋 Servicio: *${nombreServicio}*\n` +
          `${detalles}` +
          `💵 Total: *${formatPrecio(s.total)}*\n\n` +
          `📁 Archivo: _${s.pdfRuta || s.fotoRuta || 'ver carpeta pedidos'}_\n\n` +
          `✏️ Cuando termines responde:\n*LISTO ${clienteId.replace('@c.us','')}*`
        );
      } catch (e) { console.error('Error notificando Epson:', e.message); }
    }

    sessionMgr.actualizarSesion(clienteId, { estado: 'ESPERANDO_EPSON' });

    await msg.reply(
      `✅ *¡Pedido registrado!*\n\n` +
      `🆔 ID: *${pedido.id}*\n` +
      `💵 Total: *${formatPrecio(s.total)}*\n\n` +
      `✏️ *Este trabajo lleva edición especial.*\n` +
      `⏱️ Tiempo estimado: *${tiempoEstimado}*\n\n` +
      `📲 *Te avisaremos por aquí cuando esté listo* para que vengas a recogerlo. 😊\n` +
      `_*${config.NOMBRE_NEGOCIO}*_`
    );

  } else {
    // ── Trabajo para HP: imprimir automáticamente ─────────────
    if (s.pdfRuta && config.IMPRIMIR_AUTOMATICO) {
      await impresora.imprimirPDF(s);
    }

    sessionMgr.actualizarSesion(clienteId, { estado: ESTADOS.FINALIZADO });

    await msg.reply(
      `✅ *¡Pedido confirmado!*\n\n` +
      `🆔 ID: *${pedido.id}*\n` +
      `💵 Total: *${formatPrecio(s.total)}*\n` +
      `⏱️ Tiempo estimado: *${tiempoEstimado}*\n\n` +
      `🏪 *${config.NOMBRE_NEGOCIO}* — ¡Gracias! 😊\n` +
      `_${horarios.textoHorarios()}_`
    );

    // Registrar pendiente y preguntar al dueño si se realizó la venta
    if (config.NUMERO_DUENO && botClient) {
      const datosPendiente = {
        pedidoId: pedido.id,
        clienteId,
        cliente:  clienteId.replace('@c.us',''),
        servicio: pedido.tipo || s.servicio || '-',
        total:    s.total || 0,
        hora:     new Date().toLocaleTimeString('es-CO', { hour:'2-digit', minute:'2-digit' }),
      };
      await confirmMod.registrarPendiente(pedido, clienteId);
      confirmMod.setPendienteRespuesta(pedido.id, datosPendiente);

      // Enviar pregunta al dueño después de 4 segundos
      setTimeout(() => {
        botClient.sendMessage(
          `${config.NUMERO_DUENO}@c.us`,
          confirmMod.mensajeConfirmacion(datosPendiente)
        ).catch(e => console.error('Error confirmación:', e.message));
      }, 4000);

      // Recordatorio si no se responde en 10 minutos
      setTimeout(() => {
        const pendiente = confirmMod.getPendienteRespuesta(pedido.id);
        if (pendiente) {
          botClient.sendMessage(
            `${config.NUMERO_DUENO}@c.us`,
            `⏰ Recordatorio: Aún no se confirmó este pedido (ID ${pedido.id}).\n` +
            `Responde *SI* o *NO*, o *SI <valor>* si la venta se cerró con otro monto.`
          ).catch(e => console.error('Error recordatorio confirmación:', e.message));
        }
      }, 10 * 60 * 1000);
    }

    setTimeout(() => {
      sessionMgr.eliminarSesion(clienteId);
      cerebro.limpiarHistorial(clienteId);
    }, 5000);
  }
}

// ── Manejar archivo Word centralizado ────────────────────────

async function manejarArchivoWord(msg, media, clienteId) {
  try {
    const fsLib   = require('fs-extra');
    const pathLib = require('path');
    await fsLib.ensureDir(config.ARCHIVOS_DIR);
    const nombre = `word_${clienteId.replace('@c.us','')}_${Date.now()}.docx`;
    const ruta   = pathLib.join(config.ARCHIVOS_DIR, nombre);
    await fsLib.writeFile(ruta, Buffer.from(media.data, 'base64'));

    sessionMgr.actualizarSesion(clienteId, {
      wordRuta:   ruta,
      wordNombre: nombre,
      servicio:   'IMPRESION',
      estado:     'WORD_OPCIONES',
    });

    await msg.reply(
      `📄 Recibí tu archivo.\n\n` +
      `¿Qué necesitas hacer con él?\n\n` +
      `1️⃣ *Imprimirlo*\n` +
      `2️⃣ *Hacerle modificaciones*`
    );
  } catch (err) {
    console.error('Error guardando Word:', err.message);
    await msg.reply('😔 Error procesando el archivo. Intenta de nuevo.');
  }
}

// ── Analizar imagen con IA y responder ───────────────────────

async function analizarYResponderImagen(msg, sesion, clienteId, mediaYaDescargado = null) {
  try {
    await msg.reply('🔍 Analizando tu imagen...');

    const media = mediaYaDescargado || await msg.downloadMedia();
    if (!media) {
      await msg.reply('No pude leer la imagen. ¿Puedes enviarla de nuevo? 😊');
      return;
    }

    // Guardar imagen
    const fsLib  = require('fs-extra');
    const path   = require('path');
    await fsLib.ensureDir(config.ARCHIVOS_DIR);
    const ext    = media.mimetype.includes('pdf') ? 'pdf'
                 : media.mimetype.includes('png') ? 'png' : 'jpg';
    const nombre = `img_${clienteId.replace('@c.us','')}_${Date.now()}.${ext}`;
    const ruta   = path.join(config.ARCHIVOS_DIR, nombre);
    await fsLib.writeFile(ruta, Buffer.from(media.data, 'base64'));

    // Analizar con IA si es imagen (no PDF)
    let resultado = null;
    if (!media.mimetype.includes('pdf')) {
      resultado = await visionIA.analizarImagen(media.data, media.mimetype);
    }

    sessionMgr.actualizarSesion(clienteId, {
      imagenRuta:      ruta,
      imagenMime:      media.mimetype,
      imagenAnalisis:  resultado,
      estado:          'IMAGEN_DETECTADA',
    });

    if (resultado && resultado.mensajeCliente) {
      // La IA detectó el tipo — preguntar al cliente para confirmar
      await msg.reply(resultado.mensajeCliente);
    } else if (media.mimetype.includes('pdf')) {
      // Es un PDF — preguntar directamente
      await msg.reply(
        `📄 Recibí tu archivo PDF.\n\n` +
        `¿Qué necesitas hacer?\n\n` +
        `1️⃣ Imprimirlo\n` +
        `2️⃣ Sacar copias\n` +
        `3️⃣ Digitalizarlo — ${formatPrecio(config.DIGITALIZACION.PRECIO)}`
      );
    } else {
      // No se pudo detectar — preguntar genéricamente
      await msg.reply(
        `📎 Recibí tu archivo.\n\n` +
        `¿Qué necesitas?\n\n` +
        `1️⃣ Imprimirlo\n` +
        `2️⃣ Sacar copias\n` +
        `3️⃣ Digitalizarlo — ${formatPrecio(config.DIGITALIZACION.PRECIO)}\n` +
        `4️⃣ Otro servicio`
      );
    }
  } catch (err) {
    console.error('Error analizando imagen:', err.message);
    await msg.reply('😔 No pude analizar la imagen. ¿Me cuentas qué necesitas?');
    sessionMgr.actualizarSesion(clienteId, { estado: 'MENU' });
  }
}

// ── Estado IMAGEN_DETECTADA: respuesta del cliente ───────────

async function manejarImagenDetectada(msg, sesion, clienteId, texto) {
  const t        = normalizar(texto);
  const analisis = sesion.imagenAnalisis;
  const tipo     = analisis?.tipo || 'desconocido';

  // Mapear respuesta del cliente al servicio correcto
  let servicioFinal = null;

  // Respuestas según el tipo detectado
  if (tipo === 'cedula') {
    if (t.includes('1') || t.includes('copia'))       servicioFinal = 'COPIA_CEDULA';
    if (t.includes('2') || t.includes('digital'))     servicioFinal = 'DIGITALIZACION';
    if (t.includes('3') || t.includes('otra'))        servicioFinal = 'MENU_GENERAL';

  } else if (tipo === 'retrato') {
    if (t.includes('1') || t.includes('3x4') || t.includes('carnet')) servicioFinal = 'FOTOS_3X4';
    if (t.includes('2') || t.includes('fotograf'))    servicioFinal = 'FOTOGRAFICA';
    if (t.includes('3') || t.includes('hoja de vida') || t.includes('hv')) servicioFinal = 'HOJA_DE_VIDA';
    if (t.includes('4') || t.includes('digital'))     servicioFinal = 'DIGITALIZACION';

  } else if (['documento','recibo','diploma'].includes(tipo)) {
    if (t.includes('1') || t.includes('imprim'))      servicioFinal = 'IMPRESION';
    if (t.includes('2') || t.includes('digital'))     servicioFinal = 'DIGITALIZACION';
    if (t.includes('3') || t.includes('copia'))       servicioFinal = 'FOTOCOPIA';

  } else if (['diseno','producto'].includes(tipo)) {
    if (t.includes('1') || t.includes('normal') || t.includes('papel')) servicioFinal = 'IMPRESION';
    if (t.includes('2') || t.includes('fotograf'))    servicioFinal = 'FOTOGRAFICA';
    if (t.includes('3') || t.includes('adhesiv') || t.includes('sticker')) servicioFinal = 'ADHESIVO';
    if (t.includes('4') || t.includes('cartulin'))    servicioFinal = 'CARTULINA';
    if (t.includes('5') || t.includes('digital'))     servicioFinal = 'DIGITALIZACION';

  } else {
    // Tipo desconocido o PDF
    if (t.includes('1') || t.includes('imprim'))      servicioFinal = 'IMPRESION';
    if (t.includes('2') || t.includes('copia'))       servicioFinal = 'FOTOCOPIA';
    if (t.includes('3') || t.includes('digital'))     servicioFinal = 'DIGITALIZACION';
    if (t.includes('4') || t.includes('otro'))        servicioFinal = 'MENU_GENERAL';
  }

  if (!servicioFinal) {
    const preg = `No entendí bien. Por favor escribe el *número* de la opción que necesitas.`;
    await msg.reply(preg);
    iniciarRecordatorio(clienteId, preg);
    return;
  }

  if (servicioFinal === 'DIGITALIZACION') {
    sessionMgr.actualizarSesion(clienteId, {
      servicio: 'DIGITALIZACION',
      total:    config.DIGITALIZACION.PRECIO,
      estado:   'CONFIRMANDO',
    });
    await msg.reply(
      `📋 *Digitalización:*\n\n` +
      `Tu imagen queda guardada en formato digital.\n` +
      `──────────────────\n` +
      `💵 *TOTAL: ${formatPrecio(config.DIGITALIZACION.PRECIO)}*\n\n` +
      `¿Confirmas? *Sí / No*`
    );
    return;
  }

  if (servicioFinal === 'MENU_GENERAL') {
    sessionMgr.actualizarSesion(clienteId, { estado: 'MENU' });
    await msg.reply(
      `¿Qué necesitas entonces?\n\n` +
      `1️⃣ Impresión\n2️⃣ Fotocopias\n3️⃣ Copia de cédula\n` +
      `4️⃣ Fotos 3x4\n5️⃣ Foto en papel\n6️⃣ Adhesivo\n` +
      `7️⃣ Cartulina\n8️⃣ Hoja de vida\n9️⃣ Redactar documento\n🔟 Resultados médicos`
    );
    return;
  }

  // Redirigir al flujo del servicio detectado
  // Si el servicio es IMPRESION o FOTOCOPIA y ya tenemos el archivo, usarlo directamente
  if (servicioFinal === 'IMPRESION' && sesion.imagenRuta) {
    const mime = sesion.imagenMime || '';
    if (mime.includes('pdf')) {
      // Ya tenemos el PDF — saltar directo al análisis
      const paginas    = await pdfHandler.contarPaginas(sesion.imagenRuta);
      const nivelTinta = await analizador.analizarNivelTinta(sesion.imagenRuta);
      const nivelLabel = nivelTinta === 'alto' ? 'Ilustraciones 🔴' : 'Texto/documento 🟢';

      sessionMgr.actualizarSesion(clienteId, {
        servicio:     'IMPRESION',
        pdfRuta:      sesion.imagenRuta,
        pdfNombre:    require('path').basename(sesion.imagenRuta),
        paginasTotal: paginas,
        paginas,
        nivelTinta,
        estado:       paginas > 1 ? 'IMP_PAGINAS' : 'IMP_TIPO',
      });

      if (paginas > 1) {
        await msg.reply(
          `📄 PDF listo: *${paginas} página(s)*\n` +
          `🖊️ Contenido: *${nivelLabel}*\n\n` +
          `¿Quieres imprimir *todas las páginas* o solo algunas?\n` +
          `• Escribe *todas* para el documento completo\n` +
          `• O dime cuáles: _"solo la primera"_, _"las 3 primeras"_, etc.`
        );
      } else {
        await msg.reply(
          `📄 PDF listo: *${paginas} página(s)*\n` +
          `🖊️ Contenido: *${nivelLabel}*\n\n` +
          `¿Cómo lo imprimes?\n` +
          `1️⃣ Blanco y negro\n` +
          `2️⃣ Color`
        );
      }
      return;
    }
  }

  if (servicioFinal === 'FOTOCOPIA' && sesion.imagenRuta) {
    // Ya tenemos el archivo — ir directo a preguntar tipo de fotocopia
    sessionMgr.actualizarSesion(clienteId, {
      servicio: 'FOTOCOPIA',
      pdfRuta:  sesion.imagenRuta,
      estado:   'FC_TIPO',
    });
    await msg.reply(
      `📄 *Fotocopias*\n\n` +
      `¿Las fotocopias son en:\n` +
      `1️⃣ Blanco y negro (${formatPrecio(config.FOTOCOPIAS.BN)} c/u)\n` +
      `2️⃣ Color (${formatPrecio(config.FOTOCOPIAS.COLOR)} c/u)`
    );
    return;
  }

  await iniciarServicio(msg, sesion, clienteId, servicioFinal);
}
let botClient = null;

module.exports = {
  manejarMensaje,
  setClient: (c) => { botClient = c; },
  procesarComprobante,
};
