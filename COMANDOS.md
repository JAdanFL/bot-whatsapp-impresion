# 📋 COMANDOS DEL BOT — Impresiones

Todos estos comandos se envían desde **tu WhatsApp** al bot
(el mismo número que vinculaste con el QR).

---

## 🖨️ TRABAJOS EPSON (fotográfico, cartulina, adhesivo)

Cuando terminas un trabajo en la Epson, avísale al bot así:

```
LISTO 3001234567
```
➡️ El bot le notifica al cliente que su pedido está listo.

---

## 🤝 MODO MANUAL (atención directa)

Úsalos cuando quieras atender tú directamente sin que el bot interrumpa.

| Comando | Qué hace |
|---|---|
| `MANUAL 3001234567` | Pausa el bot para ese cliente |
| `RETOMAR 3001234567` | El bot vuelve a responder a ese cliente |
| `RETOMAR TODOS` | El bot retoma TODAS las conversaciones pausadas |
| `MANUALES` | Ver lista de clientes en modo manual ahora mismo |

> 💡 **Tip:** Si tú mismo respondes a un cliente directamente,
> el bot se pausa **automáticamente** para ese número.
> No necesitas escribir `MANUAL` si ya respondiste.

---

## 🔄 CÓMO DARLE COMANDOS AL BOT

**Desde el PC (WhatsApp Web):**
1. Abre WhatsApp Web en el navegador
2. Busca la conversación con el número del bot
   _(o con el cliente si vas a responderle manualmente)_
3. Escribe el comando y envíalo

**Desde el celular:**
1. Abre WhatsApp
2. Busca el chat correspondiente
3. Escribe el comando normalmente

---

## 📱 PANEL WEB (desde el celular por WiFi)

Cuando el bot esté corriendo, abre en el navegador del celular:

```
http://[IP-DEL-PC]:3000
```

La IP exacta aparece en la consola cuando inicias el bot, por ejemplo:
```
📱 Celular (mismo WiFi): http://192.168.1.5:3000
```

El panel muestra en tiempo real:
- 🟢 Estado del bot (activo / desconectado)
- 💬 Mensajes recientes de clientes
- 📋 Últimos pedidos confirmados
- 💵 Ingresos del día
- 👥 Clientes activos en este momento

---

## ▶️ INICIAR EL BOT

Doble clic en:
```
INICIAR-BOT.bat
```

---

## 🛑 DETENER EL BOT

En la ventana negra que abrió el bot, presiona:
```
Ctrl + C
```

---

## 🔄 SI EL BOT SE DESCONECTA

El bot intenta reconectarse solo. Si no lo hace:
1. Cierra la ventana
2. Doble clic en `INICIAR-BOT.bat` de nuevo
3. Si pide QR, escanéalo con WhatsApp

---

## ⚙️ CAMBIAR PRECIOS U OPCIONES

Abre el archivo `config.js` con el Bloc de notas y modifica los valores.
Luego reinicia el bot para que tome los cambios.

**Valores que puedes cambiar fácilmente:**

```js
PRECIO_BN:           // Precio hoja B/N
PRECIO_COLOR:        // Precio hoja color
NEQUI_NUMERO:        // Tu número de Nequi
NEQUI_NOMBRE:        // Tu nombre en Nequi
NUMERO_DUENO:        // Tu número para notificaciones
NOMBRE_NEGOCIO:      // Nombre de tu negocio
TIMEOUT_MINUTOS:     // Minutos antes de cancelar sesión inactiva
```

---

## 📁 DÓNDE ESTÁN LOS ARCHIVOS

| Carpeta / Archivo | Contenido |
|---|---|
| `pedidos/` | PDFs, fotos e imágenes de clientes |
| `pedidos/pedidos.xlsx` | Registro de todos los pedidos en Excel |
| `pedidos/pedidos.json` | Respaldo en formato JSON |
| `pedidos/clientes.json` | Historial de clientes frecuentes |
| `pedidos/archivos/` | Comprobantes, fotos de cédulas, audios |
| `sesion/` | Sesión de WhatsApp (no borrar) |

---

## 🐛 SOLUCIÓN DE PROBLEMAS

| Problema | Solución |
|---|---|
| El bot no responde | Revisa que la ventana negra esté abierta |
| Se desconectó de WhatsApp | Cierra y abre `INICIAR-BOT.bat` |
| Pide QR de nuevo | Borra la carpeta `sesion/` y escanea |
| Error al imprimir | Verifica el nombre de impresora en `config.js` |
| No transcribe audios | Verifica conexión a internet |

---

*Actualizado para versión v12 — Bot de Impresiones*
