# SamaPos — Puente de Impresión Local (VPS ↔ Impresoras LAN)

Este puente es **un solo archivo (`agent.js`) sin dependencias** (`0 npm install`, `0 node_modules`).
Conecta tu VPS en Hostinger con las impresoras térmicas de red (puerto `9100`) de tu restaurante.

## Cómo instalarlo (en 1 minuto)

No edites archivos a mano. Entra a tu POS en el navegador:

**Configuración → Infraestructura y Piso → 5. Impresoras y Enrutamiento → Puente de Impresión Local (VPS)**

Ahí elige el sistema operativo del equipo local que está en el Wi-Fi de tu restaurante:

- **Windows:** descarga el `.zip` ya preconfigurado para ese restaurante y haz doble clic en `SamaPos-Impresora.bat`.
- **Linux / Raspberry Pi / Mac:** copia y pega el comando único que aparece en pantalla.
- **Android (sin PC):** abre Termux y pega el comando único que aparece en pantalla.
- **iPhone / iPad:** no instalas nada en los iPhones; imprimen automáticamente mientras cualquiera de los equipos anteriores esté encendido en la misma red Wi-Fi.
