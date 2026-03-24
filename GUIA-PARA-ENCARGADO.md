# 📱 GUÍA RÁPIDA — Bot de Impresiones
### Para la persona a cargo del negocio

---

## ▶️ ¿Cómo funciona?

Cuando el PC enciende, el bot **inicia solo automáticamente**.
Verás una ventana negra — **no la cierres**, ahí está corriendo el bot.

---

## 🟢 INICIAR el bot manualmente

Si la ventana negra no abrió sola:

```
Doble clic en:  INICIAR-BOT.bat
```

---

## 🔴 DETENER el bot (emergencia o errores)

```
Doble clic en:  DETENER-BOT.bat
```

Esto para el bot inmediatamente. Los clientes no recibirán respuestas hasta que lo reinicies.

---

## 🔄 REINICIAR el bot

Si el bot se comporta raro o hay errores:

1. Doble clic en `DETENER-BOT.bat`
2. Espera 5 segundos
3. Doble clic en `INICIAR-BOT.bat`

---

## ⚙️ ACTIVAR / DESACTIVAR inicio automático

| Quiero que... | Ejecutar |
|---|---|
| El bot inicie solo al encender el PC | `ACTIVAR-INICIO-AUTOMATICO.bat` |
| El bot NO inicie solo al encender | `DESACTIVAR-INICIO.bat` |

---

## 📱 VER PEDIDOS DESDE EL CELULAR

Mientras el bot esté corriendo, abre en el navegador del celular:

```
http://192.168.1.79:3000
```

_(La IP puede cambiar. El número exacto aparece en la ventana negra del bot)_

Desde ahí puedes ver:
- Si el bot está activo ✅
- Mensajes recientes de clientes
- Pedidos del día
- Ingresos

---

## 💬 COMANDOS DESDE WHATSAPP

Escríbelos en el chat del bot o en el WhatsApp directamente:

| Comando | Para qué sirve |
|---|---|
| `LISTO 3001234567` | Avisar al cliente que su pedido está listo |
| `MANUAL 3001234567` | Pausar el bot para atender tú a ese cliente |
| `RETOMAR 3001234567` | El bot vuelve a responder a ese cliente |
| `RETOMAR TODOS` | El bot retoma todas las conversaciones |
| `MANUALES` | Ver qué clientes están en atención manual |

---

## 🚨 SEÑALES DE QUE ALGO ESTÁ MAL

| Lo que ves | Qué hacer |
|---|---|
| La ventana negra se cerró sola | Doble clic en `INICIAR-BOT.bat` |
| El bot no responde a los clientes | Reiniciar (detener + iniciar) |
| Aparece un código QR | Escanear con WhatsApp del negocio |
| Error en rojo en la ventana | Anotar el error y avisar al encargado técnico |

---

## 📞 ¿El bot pide el código QR?

Eso pasa cuando la sesión de WhatsApp expiró:

1. Abre WhatsApp en el celular del negocio
2. Toca los 3 puntos ⋮ → **Dispositivos vinculados**
3. Toca **Vincular dispositivo**
4. Apunta la cámara al código QR que aparece en la ventana negra

---

## ⚠️ IMPORTANTE

- **No cierres** la ventana negra mientras el negocio esté abierto
- **No apagues** el PC si hay clientes siendo atendidos
- Si el internet se cae, el bot se reconecta solo cuando vuelva

---

*Bot de Impresiones — Guía v1.0*
