'use strict';
// ============================================================
//  GESTOR DE PEDIDOS
//  Guarda cada pedido confirmado en JSON y Excel
// ============================================================

const fs     = require('fs-extra');
const path   = require('path');
const XLSX   = require('xlsx');
const config = require('../config');

/**
 * Guarda un pedido confirmado en JSON y Excel
 */
async function guardarPedido(sesion) {
  await fs.ensureDir(config.PEDIDOS_DIR);

  const pedido = {
    id:           generarId(),
    fecha:        new Date().toLocaleString('es-CO'),
    cliente:      (sesion.clienteId || '').replace('@c.us', ''),
    archivo:      sesion.pdfNombre || sesion.wordNombre || '-',
    tipo:         resolverTipo(sesion),
    servicio:     sesion.servicio || '-',
    paginas:      sesion.paginas  || '-',
    copias:       sesion.copias   || sesion.cantidad || 1,
    tipoPrint:    sesion.tipoPrint || '-',
    dobleCara:    sesion.dobleCara ? 'Sí' : 'No',
    total:        Number(sesion.total) || 0,
    metodoPago:   sesion.metodoPago || 'pendiente',
    estado:       'Confirmado',
  };

  await guardarEnJSON(pedido);
  await guardarEnExcel(pedido);

  console.log(`📋 Pedido guardado: ${pedido.id} — $${pedido.total.toLocaleString('es-CO')}`);
  return pedido;
}

// ── Guardar en JSON ───────────────────────────────────────────

async function guardarEnJSON(pedido) {
  const ruta = path.join(config.PEDIDOS_DIR, 'pedidos.json');
  let lista  = [];

  if (await fs.pathExists(ruta)) {
    try { lista = await fs.readJSON(ruta); } catch (e) { lista = []; }
  }

  lista.push(pedido);
  await fs.writeJSON(ruta, lista, { spaces: 2 });
}

// ── Guardar en Excel ──────────────────────────────────────────

async function guardarEnExcel(pedido) {
  const ruta = path.join(config.PEDIDOS_DIR, 'pedidos.xlsx');
  let workbook;
  let filas = [];

  if (await fs.pathExists(ruta)) {
    try {
      workbook = XLSX.readFile(ruta);
      const hoja = workbook.SheetNames[0];
      filas = XLSX.utils.sheet_to_json(workbook.Sheets[hoja]);
    } catch (e) {
      workbook = XLSX.utils.book_new();
    }
  } else {
    workbook = XLSX.utils.book_new();
  }

  filas.push({
    'ID Pedido':      pedido.id,
    'Fecha':          pedido.fecha,
    'Cliente (Tel)':  pedido.cliente,
    'Archivo':        pedido.archivo,
    'Tipo':           pedido.tipo,
    'Servicio':       pedido.servicio,
    'Páginas':        pedido.paginas,
    'Copias':         pedido.copias,
    'Tipo Impresión': pedido.tipoPrint,
    'Doble Cara':     pedido.dobleCara,
    'Total':          pedido.total,
    'Método Pago':    pedido.metodoPago,
    'Estado':         pedido.estado,
  });

  const worksheet = XLSX.utils.json_to_sheet(filas);
  worksheet['!cols'] = [
    {wch:16},{wch:22},{wch:16},{wch:35},{wch:20},{wch:20},
    {wch:10},{wch:8},{wch:14},{wch:12},{wch:12},{wch:14},{wch:12},
  ];

  if (workbook.SheetNames.includes('Pedidos')) {
    workbook.Sheets['Pedidos'] = worksheet;
  } else {
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pedidos');
  }

  XLSX.writeFile(workbook, ruta);
}

// ── Helpers ───────────────────────────────────────────────────

function resolverTipo(sesion) {
  const mapa = {
    IMPRESION:            sesion.tipoPrint === 'COLOR' ? 'Impresión Color' : 'Impresión B/N',
    FOTOCOPIA:            sesion.tipoPrint === 'COLOR' ? 'Fotocopia Color' : 'Fotocopia B/N',
    COPIA_CEDULA:         'Copia Cédula',
    FOTOS_3X4:            'Fotos 3x4',
    FOTOGRAFICA:          'Impresión Fotográfica',
    ADHESIVO:             'Adhesivo',
    CARTULINA:            'Cartulina',
    LAMINACION:           'Laminación',
    LLAVERO:              'Llavero Personalizado',
    TAZA:                 'Taza Personalizada',
    CAMISETA:             'Camiseta Personalizada',
    TARJETA_AMOR:         'Tarjeta de Amor',
    TARJETA_PRESENTACION: 'Tarjeta de Presentación',
    RETRATO:              'Retrato',
    HOJA_DE_VIDA:         'Hoja de Vida',
    DOCUMENTO:            'Redacción Documento',
    RESULTADOS:           'Resultados Médicos',
    DIGITALIZACION:       'Digitalización',
  };
  return mapa[sesion.servicio] || sesion.servicio || 'Servicio';
}

function generarId() {
  const ahora = new Date();
  const yy    = String(ahora.getFullYear()).slice(-2);
  const mm    = String(ahora.getMonth() + 1).padStart(2, '0');
  const dd    = String(ahora.getDate()).padStart(2, '0');
  const rand  = String(Math.floor(Math.random() * 9000) + 1000);
  return `PED-${yy}${mm}${dd}-${rand}`;
}

module.exports = { guardarPedido };
