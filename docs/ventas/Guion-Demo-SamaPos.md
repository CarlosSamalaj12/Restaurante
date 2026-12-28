# Guion de Demo Comercial — SamaPos

**Duración:** 25–30 minutos  
**Objetivo:** que el prospecto vea su operación funcionando y pida una propuesta.  
**Regla de oro:** no muestres todo el sistema; muestra el recorrido de una venta completa y conecta cada pantalla con un dolor del negocio.

---

## 1. Antes de la demo (checklist 30 minutos antes)

### Ambiente
- [ ] Servidor demo encendido y estable (local o VPS).
- [ ] Base de datos demo con datos precargados (no usar datos de un cliente real).
- [ ] Usuarios de demo con PIN: administrador, mesero, cajero, cocina.
- [ ] Terminal de demo configurada con su centro de operación.
- [ ] Impresora térmica de prueba encendida y con papel (o Print Agent corriendo).
- [ ] Menú digital publicado con un slug de demo y QR listo para escanear.
- [ ] Internet estable y batería/cargador listo.
- [ ] Pestañas preparadas: Dashboard, Mesas, KDS, Reportes, Dashboard Ejecutivo, Configuración.
- [ ] Video de respaldo de 3 minutos por si falla algo.
- [ ] Capturas de pantalla de respaldo en una carpeta.

### Datos de ejemplo recomendados
Usa un restaurante ficticio coherente, por ejemplo **“Casa Verde”**:

- 3 áreas: Salón principal, Terraza, Barra.
- 12 mesas con códigos M1–M12.
- 3 centros de producción: Cocina, Barra, Postres.
- 20 productos en 4 categorías: Entradas, Fuertes, Postres, Bebidas.
- 5 modificadores: término de carne, guarnición, salsas, extras, sin ingrediente.
- 4 usuarios: Admin, Mesero Carlos, Cajera Ana, Cocina Luis.
- 1 proveedor: Distribuidora Central.
- 1 cliente CXC: Empresa Demo S.A.
- 1 habitación PMS: Habitación 204.
- 1 turno abierto con fondo de caja.

### Descubrimiento previo (5 minutos)
Antes de mostrar pantallas, pregunta:

1. ¿Cuántas mesas y sucursales manejas hoy?
2. ¿Cómo tomas las comandas actualmente: papel, WhatsApp, POS?
3. ¿Cómo cierras la caja y cuadras el efectivo?
4. ¿Sabes cuánto ganas por producto y por mesero?
5. ¿Emiten factura electrónica?
6. ¿Qué pasa cuando se cae el internet?
7. ¿Qué es lo que más te duele hoy: errores en pedidos, demoras, descuadres, falta de reportes?

Anota 2–3 dolores y úsalos durante la demo. Ejemplo: “Esto que me dijiste de los pedidos que se pierden es exactamente lo que resuelve el KDS”.

---

## 2. Estructura de la demo

| Tiempo | Bloque | Objetivo |
|---|---|---|
| 0:00–2:00 | Apertura y descubrimiento | Generar confianza y enfocar la demo |
| 2:00–4:00 | Login y mapa de mesas | Mostrar rapidez y control del salón |
| 4:00–8:00 | Toma de orden | Mostrar facilidad para el mesero |
| 8:00–10:00 | KDS | Mostrar que la cocina recibe al instante |
| 10:00–14:00 | Cuenta y cobro | Mostrar control de dinero y propinas |
| 14:00–16:00 | División y unión de cuentas | Mostrar flexibilidad operativa |
| 16:00–19:00 | Menú QR | Mostrar el diferencial moderno |
| 19:00–21:00 | Caja y cierre de turno | Mostrar control y arqueo |
| 21:00–24:00 | Reportes y dashboard | Mostrar decisiones con datos |
| 24:00–26:00 | Inventario y FEL | Mostrar control y cumplimiento |
| 26:00–28:00 | Impresión y offline | Mostrar robustez |
| 28:00–30:00 | Cierre y próximos pasos | Cerrar la reunión con compromiso |

---

## 3. Guion detallado

### 0:00–2:00 — Apertura y descubrimiento

**Qué haces**
- Preséntate y agradece el tiempo.
- Explica la agenda en una frase.
- Haz 3–4 preguntas de descubrimiento.

**Qué dices**
> “Gracias por el tiempo. En los próximos 25 minutos te voy a mostrar una venta completa: desde que el cliente se sienta hasta que cierras caja y ves la utilidad del día. Al final te digo si SamaPos encaja con tu operación y, si tiene sentido, coordinamos una propuesta.”

> “Antes de mostrar, cuéntame: ¿hoy cómo tomas las comandas y cómo cierras la caja?”

**Qué debe ver el cliente**
- Que no le vas a vender de inmediato.
- Que entiendes su operación.

**Punto de venta**
- “No te voy a mostrar 50 pantallas. Te voy a mostrar el recorrido que hace tu equipo todos los días.”

---

### 2:00–4:00 — Login y mapa de mesas

**Qué haces**
- Abre el sistema en la terminal de demo.
- Inicia sesión con PIN de mesero.
- Muestra el mapa de mesas por área.
- Señala mesas libres y ocupadas.
- Abre una mesa libre con 4 comensales.

**Qué dices**
> “El mesero entra con su PIN, sin usuarios ni contraseñas largas. El sistema lo ubica en la terminal y le muestra solo las mesas de su sucursal.”

> “Aquí ves el salón en vivo: mesas libres, ocupadas, cuentas abiertas y llamados de mesero. Si una mesa pide la cuenta desde el menú QR, aquí aparece la alerta.”

**Qué debe ver el cliente**
- Mapa visual del salón.
- Estados en tiempo real.
- Apertura de mesa en segundos.

**Punto de venta**
- “Menos tiempo buscando mesas y menos errores de comunicación con caja.”

---

### 4:00–8:00 — Toma de orden

**Qué haces**
- Abre la cuenta de la mesa.
- Agrega 3 productos:
  - 1 producto con modificadores (ej. hamburguesa: término, guarnición, extra queso).
  - 1 producto con nota (ej. “sin cebolla”).
  - 2 bebidas.
- Asigna asientos si el producto lo permite.
- Muestra el total en vivo.
- Envía la comanda a producción.

**Qué dices**
> “El mesero arma la orden tocando la pantalla. Los modificadores están configurados por producto: término de la carne, guarnición, salsas, extras. Si el cliente pide algo especial, se agrega una nota que llega directo a cocina.”

> “Fíjate que el total se actualiza solo. Cuando el mesero envía, la comanda se divide automáticamente: lo de cocina va a cocina, lo de barra va a barra.”

**Qué debe ver el cliente**
- Facilidad de uso.
- Modificadores y notas.
- Envío a producción.
- Separación por centro de producción.

**Punto de venta**
- “Esto elimina el papel y los pedidos que se pierden en el camino.”

---

### 8:00–10:00 — KDS (pantalla de cocina)

**Qué haces**
- Abre la pantalla KDS en otra pestaña o dispositivo.
- Muestra la comanda recién enviada.
- Señala el tiempo transcurrido.
- Filtra por centro de producción (Cocina/Barra).
- Marca un ítem como listo.
- Muestra la vista de completados y el reporte de tiempos.

**Qué dices**
> “La cocina no necesita imprimir si no quiere: aquí ve el pedido al instante, con mesa, mesero, productos, modificadores y notas.”

> “El tiempo transcurrido cambia de color para que el equipo priorice. Cuando el platillo está listo, se marca y desaparece de la pantalla.”

> “Al final del día puedes ver el tiempo promedio de preparación por categoría. Eso te ayuda a detectar cuellos de botella.”

**Qué debe ver el cliente**
- Comanda en tiempo real.
- Tiempos y priorización.
- Reporte de productividad.

**Punto de venta**
- “Si la impresora falla, la cocina igual ve el pedido en el KDS. No se detiene la operación.”

---

### 10:00–14:00 — Cuenta y cobro

**Qué haces**
- Vuelve a la cuenta.
- Genera una pre-cuenta e imprímela (si hay impresora).
- Aplica un descuento del 10% (muestra la autorización con PIN de supervisor).
- Agrega propina automática del 10%.
- Cobra con pago mixto: efectivo + tarjeta.
- Muestra el cambio y el recibo.
- Reimprime el recibo desde la cuenta o desde Reimprimir.

**Qué dices**
> “La pre-cuenta se imprime antes de cobrar, para que el cliente revise. Si hay un descuento, el sistema pide autorización con PIN de supervisor: no cualquiera puede descontar.”

> “La propina se calcula automáticamente según tu configuración. También puedes quitarla o restaurarla, y excluir métodos de pago si tu política lo requiere.”

> “El pago puede ser mixto: una parte en efectivo y otra con tarjeta. El sistema calcula el cambio y deja el registro completo.”

**Qué debe ver el cliente**
- Pre-cuenta.
- Descuento controlado.
- Propina.
- Pago mixto.
- Recibo y reimpresión.

**Punto de venta**
- “Cada descuento, anulación y propina queda registrado con quién lo autorizó.”

---

### 14:00–16:00 — División y unión de cuentas

**Qué haces**
- Abre una cuenta nueva en la misma mesa.
- Agrega 2 productos.
- Divide la cuenta principal en partes iguales entre 2 cuentas.
- Muestra la opción de división personalizada y compartida.
- Une una cuenta con otra y muestra el rastreo de la cuenta unida.

**Qué dices**
> “Cuando una mesa paga por separado, no hay que hacer cuentas a mano. El sistema divide por partes iguales, por montos personalizados o por productos compartidos.”

> “Si dos mesas se juntan, puedes unir las cuentas. La cuenta original no desaparece: queda rastreada para auditoría y reportes.”

**Qué debe ver el cliente**
- Flexibilidad para grupos.
- Control de cuentas unidas.

**Punto de venta**
- “Menos errores en mesas grandes y menos discusiones a la hora de pagar.”

---

### 16:00–19:00 — Menú digital QR

**Qué haces**
- Abre el menú digital en el celular.
- Escanea el QR de una mesa (o abre la URL con el token).
- Muestra el menú con fotos, categorías y promociones.
- Agrega un producto al carrito.
- Envía el pedido como comensal.
- Muestra el llamado de mesero y la solicitud de cuenta.
- Muestra el cambio de idioma español/inglés.
- Deja una reseña de 5 estrellas.

**Qué dices**
> “Este es el mismo sistema, pero del lado del cliente. Escanea el QR de su mesa, ve el menú con fotos y promociones, y puede ordenar sin esperar al mesero.”

> “El pedido llega al POS y a cocina igual que una comanda normal. También puede llamar al mesero o pedir la cuenta con el método de pago que prefiera.”

> “El menú puede estar en español e inglés, con traducción automática. Ideal para zonas turísticas.”

**Qué debe ver el cliente**
- Menú atractivo en el celular.
- Auto-comanda.
- Llamado de mesero.
- Traducción.
- Reseñas.

**Punto de venta**
- “Esto no es solo un menú: es un canal de ventas adicional sin instalar ninguna app.”

---

### 19:00–21:00 — Caja y cierre de turno

**Qué haces**
- Abre el módulo de turnos.
- Muestra el turno activo con fondo de caja.
- Registra un gasto de caja (con autorización).
- Abre la vista previa del cierre.
- Muestra cuentas cobradas, pendientes, métodos de pago y arqueo.
- Muestra el historial de turnos cerrados y la reimpresión del cierre.

**Qué dices**
> “El cajero abre el turno con un fondo. Durante el día, cada gasto de caja queda registrado con autorización.”

> “Al cerrar, el sistema compara el efectivo esperado contra el contado. Si hay diferencia, la ves de inmediato. También ves las cuentas cobradas y las que quedaron pendientes.”

> “El cierre se puede reimprimir cuantas veces necesites.”

**Qué debe ver el cliente**
- Control de efectivo.
- Arqueo claro.
- Historial y reimpresión.

**Punto de venta**
- “Se acabaron los cuadres a mano y las diferencias sin explicación.”

---

### 21:00–24:00 — Reportes y dashboard

**Qué haces**
- Abre Reportes.
- Muestra ventas por producto/categoría.
- Muestra ventas por forma de pago.
- Muestra ventas por mesero.
- Muestra propinas y anulados.
- Exporta un reporte a Excel o PDF.
- Abre el Dashboard Ejecutivo.
- Muestra ventas, ticket promedio, utilidad y margen.
- Filtra por fecha/centro/mesero.

**Qué dices**
> “Aquí no solo ves cuánto vendiste: ves qué producto te deja más dinero, qué mesero vende más, qué método de pago usan y cuánto se anuló.”

> “El dashboard ejecutivo te da el ticket promedio, los gastos y la utilidad neta. Todo exportable a Excel o PDF para tu contador.”

> “Si tienes varias sucursales, puedes comparar ventas por centro y detectar cuál necesita atención.”

**Qué debe ver el cliente**
- Reportes accionables.
- Utilidad real.
- Exportación.
- Comparación entre sucursales.

**Punto de venta**
- “No es un POS que solo cobra: es una herramienta para tomar decisiones.”

---

### 24:00–26:00 — Inventario y FEL (según interés)

**Inventario**
- Abre Inventario.
- Muestra un insumo con stock bajo.
- Registra una entrada.
- Muestra una receta de producto.
- Explica que al cobrar se descuenta el inventario automáticamente.

**Qué dices**
> “Cada producto puede tener una receta. Cuando cobras, el sistema descuenta los insumos automáticamente. Así sabes qué te falta antes de quedarte sin existencias.”

**FEL (si aplica Guatemala)**
- Abre Facturación FEL.
- Muestra la configuración del certificador.
- Emite una factura de prueba o muestra una factura ya emitida.
- Señala XML, PDF y QR.

**Qué dices**
> “La factura electrónica se emite desde la misma cuenta, sin salir del POS. Se integra con Infile, Digifact o Guatefacturas y guarda XML, PDF y QR.”

**Punto de venta**
- “Inventario y facturación en el mismo sistema, sin módulos separados.”

---

### 26:00–28:00 — Impresión y offline

**Qué haces**
- Muestra la configuración de impresoras.
- Envía una prueba de impresión.
- Muestra el modo Local/Nube/Automático.
- Explica el Print Agent.
- Muestra el indicador de offline y la sincronización.

**Qué dices**
> “El sistema imprime en impresoras térmicas de red, de 58 u 80 milímetros. Si el servidor está en la nube, el Print Agent hace el puente con la red local del restaurante.”

> “Si se cae el internet, el POS sigue operando con las funciones críticas y sincroniza cuando vuelve la conexión.”

**Qué debe ver el cliente**
- Ticket impreso.
- Modos de impresión.
- Modo offline.

**Punto de venta**
- “No dependes de una sola PC ni de una conexión perfecta para seguir vendiendo.”

---

### 28:00–30:00 — Cierre y próximos pasos

**Qué haces**
- Resume 3 beneficios conectados a los dolores que mencionó.
- Pregunta si tiene sentido avanzar.
- Propón el siguiente paso concreto.
- Envía la propuesta en 24–48 horas.

**Qué dices**
> “Recapitulando: con SamaPos controlas mesas y comandas, la cocina recibe al instante, cobras con propinas y descuentos autorizados, cierras caja con arqueo y ves la utilidad real. Además, tienes menú QR y facturación FEL si lo necesitas.”

> “¿Ves esto funcionando en tu operación? Si te parece, te preparo una propuesta con el paquete que mejor se ajusta y coordinamos una prueba con tus propios datos.”

**Pregunta de cierre**
> “¿Qué necesitarías ver o saber para tomar la decisión?”

**Siguiente paso**
- Propuesta económica.
- Prueba piloto de 7–15 días.
- Visita técnica para revisar red e impresoras.
- Capacitación al equipo.

---

## 4. Preguntas de descubrimiento (usa 3–4, no todas)

1. ¿Cuántas sucursales y mesas tienes?
2. ¿Cuántos meseros, cajeros y cocineros trabajan por turno?
3. ¿Cómo tomas los pedidos hoy?
4. ¿Cómo divides las cuentas cuando un grupo paga por separado?
5. ¿Cómo controlas los descuentos y las anulaciones?
6. ¿Cómo cuadras la caja al final del día?
7. ¿Sabes cuál es tu producto más rentable?
8. ¿Emiten factura electrónica?
9. ¿Qué pasa si se cae el internet?
10. ¿Qué te gustaría mejorar primero?

---

## 5. Manejo de objeciones

| Objeción | Respuesta sugerida |
|---|---|
| “Ya tengo un POS.” | “Perfecto. La pregunta no es si tienes uno, sino si te está dando control de cocina, inventario, menú QR y utilidad real. ¿Qué es lo que más te falta hoy?” |
| “Es caro.” | “Entiendo. Comparado con lo que cuesta un pedido perdido, un descuadre de caja o una factura mal emitida, el sistema se paga solo. ¿Cuánto te cuesta hoy un error de esos al mes?” |
| “No sé usar tecnología.” | “El mesero solo usa PIN y toca productos. La cocina ve una pantalla. El dueño ve reportes. La curva de aprendizaje es de horas, no de semanas, y incluimos capacitación.” |
| “Mi internet se cae.” | “Por eso el sistema tiene modo offline para las operaciones críticas y sincroniza cuando vuelve la conexión. Además, puede correr localmente en tu restaurante.” |
| “Mis impresoras son USB.” | “Se puede evaluar. Lo ideal es Ethernet porque no depende de una PC, pero revisamos tu caso en la visita técnica.” |
| “Necesito facturación.” | “SamaPos integra FEL con Infile, Digifact o Guatefacturas. La factura se emite desde la misma cuenta.” |
| “Déjame pensarlo.” | “Claro. ¿Qué específicamente necesitas pensar: el precio, la implementación, la capacitación o la aprobación de alguien más?” |
| “¿Mis datos están seguros?” | “Puedes operar en tu propio servidor o en un VPS con HTTPS y respaldos. Los permisos y la auditoría quedan registrados.” |

---

## 6. Plan B si algo falla

| Falla | Acción |
|---|---|
| No hay internet | Cambia a la demo local o muestra el modo offline. |
| La impresora no imprime | Muestra el KDS y el historial de impresión; usa el video de respaldo. |
| El menú QR no carga | Muestra capturas y explica el flujo; usa el video. |
| El servidor no responde | Reinicia el ambiente demo o usa el video de 3 minutos. |
| El cliente pregunta algo que no sabes | “Buena pregunta, lo verifico y te lo confirmo hoy mismo.” No improvises. |

---

## 7. Checklist después de la demo

- [ ] Enviar correo de agradecimiento el mismo día.
- [ ] Resumir los 2–3 dolores que mencionó.
- [ ] Enviar propuesta con paquete recomendado.
- [ ] Adjuntar el one-pager en PDF.
- [ ] Proponer fecha para prueba piloto o visita técnica.
- [ ] Registrar en el CRM: etapa, próximo paso, fecha.
- [ ] Dar seguimiento a los 2 días si no responde.

---

## 8. Plantilla de correo de seguimiento

**Asunto:** Resumen de la demo de SamaPos + siguiente paso

Hola [Nombre],

Gracias por el tiempo de hoy. Me quedé con tres puntos que mencionaste:

1. [Dolor 1]
2. [Dolor 2]
3. [Dolor 3]

Con SamaPos puedes resolverlos así:

- [Solución 1]
- [Solución 2]
- [Solución 3]

Te adjunto el resumen comercial en PDF. Mi recomendación es el paquete [Básico/Pro/Premium] porque [razón].

¿Te parece si coordinamos una prueba piloto de [7/15] días o una visita técnica para revisar red e impresoras?

Quedo atento.

Equipo SamaPos  
WhatsApp: +502 5414 0195  
Correo: tsamalaj@gmail.com  
Web: rest.sistemaspanajachel.tech

---

## 9. Frases de cierre que funcionan

- “¿Qué tendría que pasar para que esto sea un sí?”
- “¿Prefieres empezar con una sucursal o con todas?”
- “¿Quién más necesita ver la demo para aprobar la compra?”
- “¿Cuál es tu fecha ideal para arrancar?”
- “Si resolvemos [dolor], ¿avanzamos?”

---

## 10. Regla final

No vendas “un sistema con muchas funciones”. Vende **control, tiempo y dinero**:

- Control de mesas, cocina y caja.
- Tiempo del mesero y del dueño.
- Dinero que hoy se pierde en errores, descuadres y decisiones sin datos.
