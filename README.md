# 🖨️ Bot de WhatsApp para Impresiones

Sistema automatizado para gestionar pedidos de impresión por WhatsApp.

---

## 📁 Estructura del Proyecto

```
whatsapp-impresiones/
├── index.js          ← Punto de entrada (ejecuta esto)
├── config.js         ← ⚙️ CONFIGURACIÓN (precios, impresora, etc.)
├── package.json      ← Dependencias del proyecto
├── src/
│   ├── flujo.js      ← Lógica de la conversación
│   ├── sesiones.js   ← Manejo de múltiples clientes
│   ├── pdf.js        ← Descarga y análisis de PDFs
│   ├── pedidos.js    ← Guarda pedidos en Excel y JSON
│   └── impresora.js  ← Envío a impresora local
├── pedidos/          ← (se crea automático) PDFs + Excel + JSON
└── sesion/           ← (se crea automático) Sesión de WhatsApp
```

---

## 🚀 INSTALACIÓN PASO A PASO

### Paso 1 — Instalar Node.js
1. Ve a https://nodejs.org
2. Descarga la versión **LTS** (la recomendada)
3. Instálala con todas las opciones por defecto
4. Verifica: abre la consola y escribe `node --version`
   - Debe mostrar algo como: `v20.11.0`

### Paso 2 — Descargar el proyecto
Pon todos los archivos en una carpeta, por ejemplo:
```
C:\Users\TuNombre\whatsapp-impresiones\
```

### Paso 3 — Abrir la consola en esa carpeta
- En Windows: haz clic derecho dentro de la carpeta → *"Abrir en Terminal"*
- O abre CMD y escribe: `cd C:\Users\TuNombre\whatsapp-impresiones`

### Paso 4 — Instalar dependencias
Escribe este comando y presiona Enter:
```bash
npm install
```
⏳ Esto puede tardar 2-5 minutos. Es normal.

### Paso 5 — Configurar precios e impresora
Abre el archivo `config.js` con cualquier editor de texto (Notepad, VS Code) y edita:

```js
PRECIO_BN:    150,   // ← Cambia al precio de tu hoja B/N
PRECIO_COLOR: 500,   // ← Cambia al precio de tu hoja Color

NOMBRE_IMPRESORA: null,  // ← Pon el nombre de tu impresora (ver abajo)
```

**¿Cómo saber el nombre de tu impresora?**
- Windows: Panel de control → Dispositivos e impresoras → clic derecho → Propiedades
- Copia el nombre exactamente como aparece
- Ejemplo: `"HP LaserJet Pro M404dn"`

### Paso 6 — Ejecutar el bot
```bash
node index.js
```

### Paso 7 — Escanear el código QR
1. Abre WhatsApp en tu celular
2. Toca los 3 puntos (⋮) → **Dispositivos vinculados**
3. Toca **Vincular dispositivo**
4. Apunta la cámara al código QR que aparece en la consola

✅ Una vez escaneado, verás: `¡BOT ACTIVO Y LISTO PARA RECIBIR PEDIDOS!`

---

## 💬 CÓMO FUNCIONA EL BOT

| Paso | Cliente escribe/envía | Bot responde |
|------|----------------------|--------------|
| 1 | "imprimir", "copias", "pdf", etc. | Saluda y pide el PDF |
| 2 | Envía archivo PDF | Descarga, cuenta páginas, pregunta tipo |
| 3 | "1" (B/N) o "2" (Color) | Confirma tipo, pide cantidad de copias |
| 4 | "3" (número de copias) | Muestra resumen con total |
| 5 | "Sí" | Guarda pedido, imprime (si configurado), confirma |
| 5 | "No" | Cancela el pedido |

---

## 📊 REGISTRO DE PEDIDOS

Cada pedido confirmado se guarda en:
- `pedidos/pedidos.xlsx` → Archivo Excel con todos los pedidos
- `pedidos/pedidos.json` → Respaldo en formato JSON
- `pedidos/pedido_XXXX.pdf` → El archivo PDF del cliente

---

## ⚙️ CONFIGURACIÓN RÁPIDA

Solo edita `config.js`:

```js
PRECIO_BN:       150,    // Precio hoja Blanco y Negro
PRECIO_COLOR:    500,    // Precio hoja Color
CARPETA_PEDIDOS: './pedidos',
NOMBRE_IMPRESORA: "HP LaserJet Pro M404dn",  // o null
TIMEOUT_MINUTOS:  15,    // Minutos antes de cancelar sesión
NOMBRE_NEGOCIO:  'Mi Papelería',
```

---

## 🔄 MANTENER EL BOT SIEMPRE ACTIVO

Para que el bot corra en segundo plano y se reinicie si falla, instala PM2:

```bash
npm install -g pm2
pm2 start index.js --name "bot-impresiones"
pm2 save
pm2 startup   ← sigue las instrucciones que aparecen
```

Para ver los logs:
```bash
pm2 logs bot-impresiones
```

---

## 🐛 SOLUCIÓN DE PROBLEMAS

| Problema | Solución |
|----------|----------|
| No aparece el QR | Borra la carpeta `sesion/` y vuelve a ejecutar |
| Error de autenticación | Borra `sesion/` y escanea QR de nuevo |
| PDF no se procesa | Verifica que el cliente envíe un .pdf real (no imagen) |
| No imprime | Verifica el nombre exacto de la impresora en config.js |
| Error "Cannot find module" | Ejecuta `npm install` nuevamente |

---

## 📞 SOPORTE

Si el bot falla, la consola mostrará el error. Los pedidos siempre se guardan
en la carpeta `pedidos/` aunque haya errores de impresión.
