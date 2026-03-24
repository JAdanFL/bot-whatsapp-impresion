'use strict';
// ============================================================
//  CEREBRO IA DEL BOT
//  Usa Claude para entender lenguaje natural y detectar
//  intención del cliente. Los flujos fijos manejan la cotización.
// ============================================================

const config = require('../config');
const API_KEY = process.env.ANTHROPIC_API_KEY || config.ANTHROPIC_API_KEY || '';

function getAnthropicHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (API_KEY) headers.Authorization = `Bearer ${API_KEY}`;
  return headers;
}

// Historial de conversación por cliente { clienteId -> [mensajes] }
const historiales = new Map();

/**
 * Agrega un mensaje al historial del cliente
 */
function agregarAlHistorial(clienteId, rol, contenido) {
  if (!historiales.has(clienteId)) {
    historiales.set(clienteId, []);
  }
  const historial = historiales.get(clienteId);
  historial.push({ role: rol, content: contenido });

  // Mantener máximo 20 mensajes para no sobrecargar el contexto
  if (historial.length > 20) historial.shift();
}

/**
 * Limpia el historial de un cliente
 */
function limpiarHistorial(clienteId) {
  historiales.delete(clienteId);
}

/**
 * Obtiene el historial de un cliente
 */
function obtenerHistorial(clienteId) {
  return historiales.get(clienteId) || [];
}

/**
 * Usa Claude para entender el mensaje del cliente y detectar su intención
 * Retorna: { intencion, servicio, datos, respuesta, necesitaFlujo }
 */
async function entenderMensaje(clienteId, textoCliente, sesion) {
  try {
    const historial = obtenerHistorial(clienteId);

    // Sistema prompt con toda la información del negocio
    const sistemaPrompt = `Eres el asistente inteligente de "${config.NOMBRE_NEGOCIO}", una papelería en Colombia.

Tu rol es INTERPRETAR lo que dice el cliente y detectar su intención. NO cotices directamente — los flujos del sistema hacen eso. Tu trabajo es entender qué quiere el cliente aunque lo diga de forma informal, con errores ortográficos, en audio transcrito o de cualquier manera.

SERVICIOS DISPONIBLES y sus claves exactas:
- IMPRESION: imprimir documentos/PDF (B/N o color, carta u oficio)
- FOTOCOPIA: fotocopias normales
- COPIA_CEDULA: copias de cédula o documentos de identidad
- FOTOS_3X4: fotos tamaño carnet/documento
- FOTOGRAFICA: impresión en papel fotográfico
- ADHESIVO: impresión en papel adhesivo/sticker
- CARTULINA: impresión en cartulina
- LAMINACION: laminar documentos o carnets
- LLAVERO: llaveros personalizados con foto o frase
- TAZA: tazas/mugs personalizados
- CAMISETA: camisetas personalizadas
- TARJETA_AMOR: tarjetas de amor o dedicatorias
- TARJETA_PRESENTACION: tarjetas de presentación corporativas
- HOJA_DE_VIDA: elaboración de hoja de vida completa
- DOCUMENTO: redacción de cartas, derechos de petición, tutelas
- RESULTADOS: bajar e imprimir resultados médicos
- DIGITALIZACION: digitalizar documentos físicos
- CATALOGO: el cliente quiere ver fotos de productos
- CONSULTA: pregunta sobre un proceso o pedido ya realizado
- SALUDO: solo saluda sin pedir nada específico
- DESCONOCIDO: no se puede determinar

PRECIOS (solo para dar información general si preguntan):
- Impresión B/N: $500 (texto) o $1.000 (ilustraciones)
- Impresión color: $1.000 (texto) o $2.000 (ilustraciones)
- Fotocopias: B/N $300, Color $500
- Copia cédula: B/N $500, ampliada $1.000, +$300 si es color
- Fotos 3x4: $6.000 por 8 fotos
- Fotográfica: media hoja $4.000, hoja completa $8.000
- Adhesivo: media hoja $3.500, hoja completa $7.000
- Cartulina: desde $2.400
- Laminación: carnet $4.000, hoja completa $6.000
- Llavero: $10.000
- Taza: $15.000
- Tarjeta amor: fotográfico $3.000, cartulina $1.500
- Tarjetas presentación: $500 c/u (10% desc. desde 101, 15% desde 201)
- Hoja de vida: $5.000 + carpeta $700
- Redacción documentos: $5.000
- Digitalización: $500

CONTEXTO ACTUAL:
Estado de sesión: ${sesion?.estado || 'INICIO'}
Servicio en curso: ${sesion?.servicio || 'ninguno'}

INSTRUCCIONES:
1. Analiza el mensaje considerando el historial de conversación
2. Detecta la intención aunque esté mal escrita o sea informal
3. Si el cliente está en medio de un flujo (estado !== INICIO/MENU), responde en contexto
4. Responde SOLO en JSON sin markdown:
{
  "intencion": "descripción breve de lo que quiere",
  "servicio": "CLAVE_DEL_SERVICIO o null",
  "necesitaFlujo": true/false,
  "respuestaDirecta": "texto si puedes responder directo sin flujo, sino null",
  "datosExtras": {} 
}

"necesitaFlujo": true cuando necesitas iniciar o continuar un flujo de cotización
"respuestaDirecta": úsalo para saludos, preguntas de precio simples, o aclaraciones`;

    // Construir mensajes con historial
    const mensajes = [
      ...historial,
      { role: 'user', content: textoCliente },
    ];

    if (!API_KEY) {
      return { intencion: 'sin IA', servicio: null, necesitaFlujo: false, respuestaDirecta: 'IA no configurada (anthropic). Por favor configura ANTHROPIC_API_KEY.', datosExtras: {} };
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: getAnthropicHeaders(),
      body: JSON.stringify({
        model:      'claude-sonnet-4-20250514',
        max_tokens: 400,
        system:     sistemaPrompt,
        messages:   mensajes,
      }),
    });

    if (!response.ok) {
      console.error('Anthropic API Error:', response.status);
      return { intencion: 'error', servicio: null, necesitaFlujo: false, respuestaDirecta: 'Error de IA (anthropic).', datosExtras: {} };
    }

    const data  = await response.json();
    const texto = data?.content?.[0]?.text?.trim() || '{}';

    let resultado;
    try {
      resultado = JSON.parse(texto);
    } catch (e) {
      resultado = { intencion: 'desconocido', servicio: null, necesitaFlujo: false, respuestaDirecta: null };
    }

    // Agregar al historial
    agregarAlHistorial(clienteId, 'user',      textoCliente);
    agregarAlHistorial(clienteId, 'assistant', texto);

    console.log(`🧠 IA [${clienteId.replace('@c.us','')}]: "${resultado.intencion}" → ${resultado.servicio || 'sin servicio'}`);
    return resultado;

  } catch (error) {
    console.error('Error cerebro IA:', error.message);
    return { intencion: 'error', servicio: null, necesitaFlujo: false, respuestaDirecta: null };
  }
}

/**
 * Genera una respuesta conversacional para casos que no necesitan flujo
 * (saludos, preguntas generales, aclaraciones)
 */
async function responderConversacional(clienteId, textoCliente, contexto = '') {
  try {
    const historial = obtenerHistorial(clienteId);

    if (!API_KEY) {
      return `⚠️ No hay clave de IA configurada en el servidor. Ajusta ANTHROPIC_API_KEY para respuestas dinámicas.`;
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: getAnthropicHeaders(),
      body: JSON.stringify({
        model:      'claude-sonnet-4-20250514',
        max_tokens: 200,
        system: `Eres el asistente de "${config.NOMBRE_NEGOCIO}", una papelería en Colombia. 
Responde de forma amable, corta y natural en español colombiano informal.
NO uses listas largas. Sé directo y cálido. Máximo 3 líneas.
${contexto}`,
        messages: [
          ...historial.slice(-4), // Solo los últimos 4 mensajes para respuestas rápidas
          { role: 'user', content: textoCliente },
        ],
      }),
    });

    const data = await response.json();
    return data?.content?.[0]?.text?.trim() || null;

  } catch (error) {
    console.error('Error respuesta conversacional:', error.message);
    return null;
  }
}

module.exports = {
  entenderMensaje,
  responderConversacional,
  agregarAlHistorial,
  limpiarHistorial,
  obtenerHistorial,
};
