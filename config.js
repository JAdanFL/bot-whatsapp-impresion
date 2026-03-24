'use strict';
const path = require('path');

module.exports = {
  // ══════════════════════════════════════════════════════════════
  //  PRECIOS DE IMPRESIÓN BÁSICA (papel carta)
  // ══════════════════════════════════════════════════════════════
  IMPRESION: {
    // Blanco y negro según nivel de tinta
    BN: {
      bajo:  500,   // Texto solo o texto con imágenes simples
      alto:  1000,  // Ilustraciones, dibujos, gráficos con mucha tinta
    },
    // Color según nivel de tinta
    COLOR: {
      bajo:  1000,  // Color básico / texto
      alto:  2000,  // Mucho color / ilustraciones
    },
    // Recargo por papel oficio
    RECARGO_OFICIO: 200,
    DOBLE_CARA: {
      DESCUENTO_DESDE: 200,
      DESCUENTO:       0.10,
    },
  },

  // ══════════════════════════════════════════════════════════════
  //  FOTOCOPIAS
  // ══════════════════════════════════════════════════════════════
  FOTOCOPIAS: {
    BN:    300,
    COLOR: 500,
  },

  // ══════════════════════════════════════════════════════════════
  //  COPIAS DE CÉDULA / DOCUMENTOS
  // ══════════════════════════════════════════════════════════════
  COPIA_CEDULA: {
    BN_NORMAL:      500,   // Ambas caras B/N tamaño normal
    BN_AMPLIADA:   1000,   // Ambas caras B/N ampliada al 150%
    RECARGO_COLOR:  300,   // Se suma si es a color
    // Color normal = 500 + 300 = $800
    // Color ampliada = 1000 + 300 = $1.300
  },

  // ══════════════════════════════════════════════════════════════
  //  IMPRESIÓN FOTOGRÁFICA (solo carta)
  // ══════════════════════════════════════════════════════════════
  FOTOGRAFICA: {
    MEDIA_HOJA:    4000,
    HOJA_COMPLETA: 8000,
  },

  // ══════════════════════════════════════════════════════════════
  //  IMPRESIÓN EN ADHESIVO (papel A4)
  // ══════════════════════════════════════════════════════════════
  ADHESIVO: {
    MEDIA_HOJA:    3500,
    HOJA_COMPLETA: 7000,
  },

  // ══════════════════════════════════════════════════════════════
  //  IMPRESIÓN EN CARTULINA
  // ══════════════════════════════════════════════════════════════
  CARTULINA: {
    bajo: 2400,
    alto: 3000,
  },

  // ══════════════════════════════════════════════════════════════
  //  FOTOS 3x4
  // ══════════════════════════════════════════════════════════════
  FOTOS_3X4: {
    PRECIO:   6000,
    CANTIDAD: 8,
  },

  // ══════════════════════════════════════════════════════════════
  //  DIGITALIZACIÓN
  // ══════════════════════════════════════════════════════════════
  DIGITALIZACION: {
    PRECIO: 500,
  },

  // ══════════════════════════════════════════════════════════════
  //  MANUALIDADES PERSONALIZADAS
  // ══════════════════════════════════════════════════════════════
  LLAVERO: {
    PRECIO: 10000,
    DESCRIPCION: 'Llavero personalizado con foto o frase',
  },

  LLAVERO_LIBRO: {
    PRECIO: 15000,
    DESCRIPCION: 'Llavero tipo libro personalizado',
  },

  TAZA: {
    PRECIO: 15000,
    DESCRIPCION: 'Taza / mug personalizado',
  },

  CAMISETA: {
    PRECIO: 35000, // Base aproximado por unidad
    DOBLE_SUBLIMACION: 40000, // Tarifa plana por unidad
    DESCRIPCION: 'Camiseta personalizada',
  },

  TARJETA_AMOR: {
    FOTO:     3000,   // En papel fotográfico
    CARTULINA: 1500,  // En cartulina
    DESCRIPCION: 'Tarjeta de amor / dedicatoria personalizada',
  },

  TARJETA_PRESENTACION: {
    PRECIO_UNIDAD: 500,
    MAX_UNIDADES:  300,
    DESCUENTO_1:   0.10,  // 10% para 101-200 tarjetas
    DESCUENTO_2:   0.15,  // 15% para 201-300 tarjetas
    DESCRIPCION: 'Tarjetas de presentación / corporativas',
  },

  LAMINACION: {
    CARNET:       4000,
    HOJA_COMPLETA: 6000,
    DESCRIPCION: 'Laminación de documentos',
  },

  // ══════════════════════════════════════════════════════════════
  //  RETRATOS
  // ══════════════════════════════════════════════════════════════
  RETRATO: {
    GRANDE: {
      PRECIO:  30000,
      MEDIDA:  '20x25 cm',
      INCLUYE: 'Sobre + tarjeta de presentación',
    },
    PEQUENO: {
      PRECIO:  16000,
      MEDIDA:  '10x15 cm',
      INCLUYE: 'Solo sobre',
    },
  },

  // ══════════════════════════════════════════════════════════════
  //  CATÁLOGO DE FOTOS DE PRODUCTOS
  //  Agrega tus fotos en la carpeta /catalogo/ y pon el nombre aquí
  // ══════════════════════════════════════════════════════════════
  CATALOGO: {
    llavero:             'llavero.jpg',
    taza:                'taza.jpg',
    camiseta:            'camiseta.jpg',
    llaverolibro:        'llaverolibro.jpg',
    tarjeta_amor:        'tarjeta_amor.jpg',
    tarjeta_presentacion:'tarjeta_presentacion.jpg',
    laminacion:          'laminacion.jpg',
    retrato:             'retrato.jpg',
    // Agrega más fotos según necesites
  },

  // ══════════════════════════════════════════════════════════════
  //  HOJA DE VIDA
  // ══════════════════════════════════════════════════════════════
  HOJA_DE_VIDA: {
    EDICION: 5000,
    CARPETA: 700,
  },

  // ══════════════════════════════════════════════════════════════
  //  REDACCIÓN DE DOCUMENTOS
  // ══════════════════════════════════════════════════════════════
  DOCUMENTOS: {
    PRECIO: 5000,
  },

  // ══════════════════════════════════════════════════════════════
  //  CARPETAS Y RUTAS
  // ══════════════════════════════════════════════════════════════
  PEDIDOS_DIR:     path.join(__dirname, 'pedidos'),
  ARCHIVOS_DIR:    path.join(__dirname, 'pedidos', 'archivos'),
  CARPETA_PEDIDOS: path.join(__dirname, 'pedidos'),
  ARCHIVO_EXCEL:   path.join(__dirname, 'pedidos', 'pedidos.xlsx'),

  // ══════════════════════════════════════════════════════════════
  //  IMPRESORAS
  // ══════════════════════════════════════════════════════════════
  // HP Smart Tank 750 → Papel normal (B/N y color básico)
  IMPRIMIR_AUTOMATICO: true,
  IMPRESORA:        'HPA19526 (HP Smart Tank 750 series)',
  NOMBRE_IMPRESORA: 'HPA19526 (HP Smart Tank 750 series)',

  // Epson L3251 → Fotográfico, cartulina, adhesivo
  // El bot te avisa y tú imprimes manualmente desde Canva
  IMPRESORA_EPSON:    'Epson L3251 Series (Network)',
  SERVICIOS_EPSON:    ['FOTOGRAFICA', 'CARTULINA', 'ADHESIVO'],

  // ══════════════════════════════════════════════════════════════
  //  NEGOCIO
  // ══════════════════════════════════════════════════════════════
  NOMBRE_NEGOCIO:        'Print & Craft Concorde',
  LOGO_URL:              '', // Pon aquí URL pública de tu logo (jpg/png) si lo tienes
  SESION_TIMEOUT_MINUTOS: 30,
  TIMEOUT_MINUTOS:        30,

  // ── NOTIFICACIONES AL DUEÑO ────────────────────────────────
  // Tu número de WhatsApp (sin +, sin espacios, con código de país)
  // Ejemplo Colombia: 573001234567
  // Deja en null para no recibir notificaciones
  NUMERO_DUENO: '573001696289',

  // ── NÚMEROS EXCLUIDOS (pruebas, dueño, etc.) ──────────────
  // Estos números NO aparecen en fidelidad ni se marcan como desconocidos
  NUMEROS_EXCLUIDOS: [
    '573043213747', // Tu número
    '573004112015', // Tu novia
    '573332361228', // Segundo número de tu novia
    '573001696289', // Número del negocio
  ],

  // ── CONTACTOS CONOCIDOS ────────────────────────────────────
  // Números que ya conoces — no se marcan como desconocidos
  // Agrega aquí los números de tus clientes frecuentes conocidos
  // Formato: '57XXXXXXXXXX': 'Nombre del contacto'
  CONTACTOS_CONOCIDOS: {
    // Ejemplo: '573001234567': 'María González',
  },

  // ── NEQUI ──────────────────────────────────────────────────
  NEQUI_NUMERO: '3043213747',  // ← Tu número de Nequi
  NEQUI_NOMBRE: 'Jor Fon',    // ← Tu nombre en Nequi

  // ══════════════════════════════════════════════════════════════
  //  PALABRAS CLAVE QUE ACTIVAN EL BOT
  // ══════════════════════════════════════════════════════════════
  PALABRAS_CLAVE: [
    // Saludos formales e informales
    'hola', 'holi', 'ola', 'hey', 'hi', 'hello', 'buenas', 'buenos dias',
    'buenos días', 'buenas tardes', 'buenas noches', 'buen dia', 'buen día',
    'que mas', 'qué más', 'quiubo', 'epa', 'ey', 'oiga', 'oye',
    'disculpe', 'disculpa', 'permiso', 'saludos', 'benas',

    // Expresiones colombianas informales
    'listo', 'dale', 'va', 'parce', 'parcero', 'causa', 'mano',
    'uy', 'ay', 'ala', 'alá', 'a ver', 'aver', 'pues',
    'me colabora', 'me ayuda', 'me puede ayudar',
    'por favor', 'porfa', 'urgente', 'rapido', 'rápido', 'ya mismo', 'ahorita',

    // Impresión y copias
    'imprimir', 'impresion', 'impresión', 'imprime', 'imprimeme', 'imprímeme',
    'impresiones', 'sacar', 'sacar copia', 'necesito imprimir', 'me imprime',
    'fotocopia', 'fotocopias', 'copia', 'copias', 'sacar copias',
    'pdf', 'archivo', 'documento', 'doc', 'word',

    // Fotografía
    'foto', 'fotos', 'fotito', 'fotografia', 'fotografía',
    '3x4', '4x3', 'carnet', 'carnets', 'pasaporte',
    'foto carnet', 'foto documento', 'foto cedula', 'foto cédula', 'retrato',

    // Hoja de vida
    'hoja de vida', 'hdv', 'curriculum', 'currículum', 'cv', 'hv', 'vitae',
    'busco trabajo', 'trabajo', 'empleo',

    // Documentos legales
    'carta', 'derecho de peticion', 'derecho de petición', 'peticion', 'petición',
    'tutela', 'accion de tutela', 'contrato', 'poder', 'autorizacion', 'autorización',
    'solicitud', 'queja', 'reclamo', 'denuncia', 'demanda', 'acta',
    'certificado', 'constancia', 'paz y salvo', 'redactar', 'redaccion', 'redacción',
    'elaborar', 'hacer carta', 'recurso', 'apelacion', 'apelación',

    // Documentos de identidad
    'cedula', 'cédula', 'cc', 'tarjeta de identidad', 'ti',
    'registro civil', 'acta de nacimiento', 'libreta militar', 'diploma',
    'certificado judicial', 'antecedentes', 'sisben', 'eps', 'rut',

    // Diseño y edición
    'diseño', 'disenar', 'diseñar', 'editar', 'edicion', 'edición',
    'logo', 'volante', 'flyer', 'banner', 'tarjeta', 'invitacion', 'invitación',
    'fondo blanco', 'quitar fondo', 'recortar foto',

    // Precios y consultas
    'precio', 'precios', 'cuanto', 'cuánto', 'cuanto cuesta', 'cuánto cuesta',
    'cuanto vale', 'valor', 'cotizar', 'cotizacion', 'cotización',
    'servicio', 'servicios', 'ayuda', 'informacion', 'información', 'info',
    'que hacen', 'qué hacen', 'tienen', 'manejan', 'necesito', 'quiero', 'quisiera',

    // Otros servicios
    'adhesivo', 'sticker', 'stickers', 'cartulina',
    'fotografica', 'fotográfica',
    'resultados', 'resultados medicos', 'resultados médicos',
    'examenes', 'exámenes', 'laboratorio', 'medico', 'médico',

    // Manualidades y personalizados
    'llavero', 'llaveros', 'personalizado', 'personalizada', 'personalizados',
    'taza', 'tazas', 'mug', 'mugs',
    'camiseta', 'camisetas', 'camisa', 'playera',
    'tarjeta', 'tarjetas', 'tarjeta de presentacion', 'tarjeta de amor',
    'dedicatoria', 'dedicatorias', 'tarjeta personalizada',
    'corporativa', 'corporativas', 'negocio', 'empresa',
    'laminacion', 'laminación', 'laminar', 'laminado', 'laminada',
    'plastificar', 'plastificado',
    'manualidad', 'manualidades', 'regalo', 'regalos', 'detalle',
    'retrato', 'retratos', 'foto retrato', 'retrato grande', 'retrato pequeño',
    '20x25', '10x15', 'retrato familiar', 'retrato personal',
    'ver productos', 'que productos', 'qué productos', 'catalogo', 'catálogo',
    'como son', 'cómo son', 'muéstrame', 'muestrame', 'ver ejemplos',
  ],

  // ══════════════════════════════════════════════════════════════
  //  PALABRAS QUE INDICAN CONSULTA SOBRE PROCESO YA REALIZADO
  // ══════════════════════════════════════════════════════════════
  PALABRAS_CONSULTA: [
    'como va', 'cómo va', 'como quedo', 'cómo quedó', 'ya esta', 'ya está',
    'esta listo', 'está listo', 'cuando esta', 'cuándo está',
    'como salio', 'cómo salió', 'estado de', 'informacion sobre',
    'el documento que', 'la carta que', 'el escrito que',
    'la tutela que', 'el derecho que', 'la solicitud que',
    'me hicieron', 'me elaboraron', 'me redactaron',
    'hice con ustedes', 'quedamos en', 'me dijeron que',
    'respondieron', 'contestaron', 'ya respondio', 'ya respondió',
    'hubo respuesta', 'notificacion', 'notificación',
    'resolucion', 'resolución', 'fallo', 'aceptaron', 'negaron',
    'tengo una duda', 'tengo una pregunta', 'quisiera saber',
    'necesito saber', 'quiero consultar', 'consulta',
    'duda sobre', 'pregunta sobre',
  ],

  MENSAJE_BIENVENIDA: `¡Hola! 😊 Bienvenido a *Print & Craft Concorde*.\n\n¿En qué te ayudamos hoy?`,
};
