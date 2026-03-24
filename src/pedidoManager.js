'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../config');
const { log } = require('./logger');

const PEDIDOS_JSON = path.join(config.PEDIDOS_DIR, 'pedidos.json');

/**
 * Guarda un pedido en el archivo JSON y opcionalmente en Excel
 */
async function guardarPedido(pedido) {
  // ── Guardar en JSON ──────────────────────────────────────────────────────
  let pedidos = [];
  if (fs.existsSync(PEDIDOS_JSON)) {
    try {
      pedidos = JSON.parse(fs.readFileSync(PEDIDOS_JSON, 'utf-8'));
    } catch {
      pedidos = [];
    }
  }
  pedidos.push(pedido);
  fs.writeFileSync(PEDIDOS_JSON, JSON.stringify(pedidos, null, 2), 'utf-8');
  log(`Pedido guardado en JSON: ${pedido.pedidoId}`);

  // ── Guardar en Excel ─────────────────────────────────────────────────────
  try {
    await guardarEnExcel(pedido);
  } catch (e) {
    log(`No se pudo guardar en Excel (no crítico): ${e.message}`, 'WARN');
  }

  return pedido;
}

async function guardarEnExcel(pedido) {
  const ExcelJS = require('exceljs');
  const excelPath = path.join(config.PEDIDOS_DIR, 'pedidos.xlsx');

  const workbook = new ExcelJS.Workbook();
  let worksheet;

  // Si ya existe el archivo, abrirlo; si no, crearlo
  if (fs.existsSync(excelPath)) {
    await workbook.xlsx.readFile(excelPath);
    worksheet = workbook.getWorksheet('Pedidos');
  }

  if (!worksheet) {
    worksheet = workbook.addWorksheet('Pedidos');

    // Estilo de encabezados
    worksheet.columns = [
      { header: 'ID Pedido',    key: 'pedidoId',      width: 20 },
      { header: 'Fecha',        key: 'fecha',          width: 22 },
      { header: 'Cliente',      key: 'clientId',       width: 20 },
      { header: 'Archivo',      key: 'archivo',        width: 30 },
      { header: 'Páginas',      key: 'paginas',        width: 10 },
      { header: 'Tipo',         key: 'tipoImpresion',  width: 15 },
      { header: 'Copias',       key: 'copias',         width: 10 },
      { header: 'Total ($)',    key: 'precioTotal',    width: 15 },
      { header: 'Estado',       key: 'estado',         width: 15 },
    ];

    // Estilo encabezado
    const headerRow = worksheet.getRow(1);
    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
      cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
      cell.alignment = { horizontal: 'center' };
    });
    headerRow.commit();
  }

  // Agregar fila
  const row = worksheet.addRow({
    pedidoId:      pedido.pedidoId,
    fecha:         new Date(pedido.fecha).toLocaleString('es-CO'),
    clientId:      pedido.clientId.replace('@c.us', ''),
    archivo:       pedido.archivo,
    paginas:       pedido.paginas,
    tipoImpresion: pedido.tipoImpresion === 'bn' ? 'Blanco/Negro' : 'Color',
    copias:        pedido.copias,
    precioTotal:   pedido.precioTotal,
    estado:        pedido.estado
  });

  // Color alterno en filas
  const rowNumber = worksheet.rowCount;
  if (rowNumber % 2 === 0) {
    row.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    });
  }
  row.commit();

  await workbook.xlsx.writeFile(excelPath);
  log(`Pedido guardado en Excel: ${pedido.pedidoId}`);
}

/**
 * Obtiene todos los pedidos guardados
 */
function obtenerPedidos() {
  if (!fs.existsSync(PEDIDOS_JSON)) return [];
  try {
    return JSON.parse(fs.readFileSync(PEDIDOS_JSON, 'utf-8'));
  } catch {
    return [];
  }
}

/**
 * Actualiza el estado de un pedido
 */
function actualizarEstado(pedidoId, nuevoEstado) {
  const pedidos = obtenerPedidos();
  const idx = pedidos.findIndex(p => p.pedidoId === pedidoId);
  if (idx === -1) return false;
  pedidos[idx].estado = nuevoEstado;
  pedidos[idx].actualizadoEn = new Date().toISOString();
  fs.writeFileSync(PEDIDOS_JSON, JSON.stringify(pedidos, null, 2), 'utf-8');
  return true;
}

module.exports = { guardarPedido, obtenerPedidos, actualizarEstado };
