'use strict';
// ============================================================
//  MÓDULO DE TRANSCRIPCIÓN DE AUDIOS
//  Convierte audios de WhatsApp a texto usando la API de Claude
// ============================================================

const fs   = require('fs-extra');
const path = require('path');
const config = require('../config');
const API_KEY = process.env.ANTHROPIC_API_KEY || config.ANTHROPIC_API_KEY || '';

function getAnthropicHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (API_KEY) headers.Authorization = `Bearer ${API_KEY}`;
  return headers;
}

/**
 * Transcribe un audio de WhatsApp usando la API de Whisper/Claude
 * @param {string} base64Data - Audio en base64
 * @param {string} mimeType   - Tipo MIME del audio
 * @returns {string} - Texto transcrito
 */
async function transcribirAudio(base64Data, mimeType) {
  try {
    // WhatsApp envía audios en formato ogg/opus
    // Usamos la API de Claude con el audio como documento
    if (!API_KEY) {
      console.warn('Audio IA: falta clave de Anthropic.');
      return null;
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: getAnthropicHeaders(),
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 500,
        messages: [{
          role: 'user',
          content: [
            {
              type:   'text',
              text:   `Eres un transcriptor de audio para un negocio de impresiones en Colombia.
Transcribe exactamente lo que dice este audio de WhatsApp.
Responde SOLO con el texto transcrito, sin explicaciones ni comillas.
Si no puedes transcribir el audio, responde exactamente: NO_AUDIO`,
            },
            {
              type: 'document',
              source: {
                type:       'base64',
                media_type: normalizarMime(mimeType),
                data:       base64Data,
              },
            },
          ],
        }],
      }),
    });

    const data  = await response.json();
    const texto = data?.content?.[0]?.text?.trim() || '';

    if (!texto || texto === 'NO_AUDIO') {
      return null;
    }

    console.log(`🎤 Audio transcrito: "${texto.substring(0, 80)}"`);
    return texto;

  } catch (error) {
    console.error('Error transcribiendo audio:', error.message);
    return null;
  }
}

/**
 * Normaliza el tipo MIME del audio para la API
 */
function normalizarMime(mimeType) {
  if (!mimeType) return 'audio/ogg';
  if (mimeType.includes('ogg'))  return 'audio/ogg';
  if (mimeType.includes('mp4'))  return 'audio/mp4';
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'audio/mpeg';
  if (mimeType.includes('wav'))  return 'audio/wav';
  if (mimeType.includes('webm')) return 'audio/webm';
  return 'audio/ogg'; // Default WhatsApp
}

/**
 * Guarda el audio en la carpeta de archivos
 */
async function guardarAudio(base64Data, clienteId, mimeType) {
  await fs.ensureDir(config.ARCHIVOS_DIR);
  const ext    = mimeType?.includes('mp4') ? 'mp4'
               : mimeType?.includes('mp3') ? 'mp3'
               : mimeType?.includes('wav') ? 'wav' : 'ogg';
  const nombre = `audio_${clienteId.replace('@c.us','')}_${Date.now()}.${ext}`;
  const ruta   = path.join(config.ARCHIVOS_DIR, nombre);
  await fs.writeFile(ruta, Buffer.from(base64Data, 'base64'));
  return ruta;
}

module.exports = { transcribirAudio, guardarAudio };
