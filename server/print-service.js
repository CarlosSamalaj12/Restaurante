// server/print-service.js
// Motor de impresión para SamaPos.
// - Toma un "ticket" (estructura de datos) y lo convierte en bytes ESC/POS.
// - Manda los bytes por TCP a la IP de la impresora (puerto 9100 RAW).
// - Loguea cada intento en la tabla `print_jobs` (éxito/fallo).
// - Si la impresora no responde, devuelve un error claro para que la UI lo muestre.
//
// Diseño:
//   * No bloquea la API: todas las funciones son fire-and-forget salvo `printTestPage`
//     (que sí espera porque el operador quiere ver el resultado del botón "Probar").
//   * Reintentos: 2 intentos con 500ms entre ellos.
//   * Timeout de conexión: 3 segundos (las térmicas de red contestan en <1s).

const { query } = require("../src/db");
let printAgentService = null;
try {
  printAgentService = require("../src/modules/print_agent/print_agent.service");
} catch (_) {}

// ───────── Configuración ─────────
const RETRY_ATTEMPTS = 2;
const RETRY_DELAY_MS = 500;
const CONNECT_TIMEOUT_MS = 3000;

// Lazy require: si escpos no está disponible (ej. dev sin la lib), no rompemos el server.
let escpos = null;
let Network = null;
try {
  escpos = require("escpos");
  Network = require("escpos-network");
  escpos.Network = Network;
} catch (e) {
  console.warn(
    "[PRINT] Librerías escpos no disponibles — la impresión directa quedará delegada al Print Agent. Detalle:",
    e.message
  );
}

// ───────── Helpers de base de datos ─────────
function nowSql() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

async function logPrintJob({
  target,
  ip,
  port,
  jobType,
  accountId = null,
  status,
  error = null,
  attempts = 0,
  payloadSize = null,
  payloadJson = null,
}) {
  try {
    const res = await query(
      `INSERT INTO print_jobs
         (printer_target, printer_ip, printer_port, job_type, account_id, payload_size, payload_json, status, attempts, error_message, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        target,
        ip || null,
        port || null,
        jobType,
        accountId,
        payloadSize,
        payloadJson,
        status,
        attempts,
        error,
        status === "printed" ? new Date() : null,
      ]
    );
    const insertId = res?.insertId || res?.[0]?.insertId || null;
    return insertId;
  } catch (e) {
    console.error("[PRINT] No pude loguear print_job:", e.message);
    return null;
  }
}

async function updatePrintJob(jobId, status, attempts = 1, error = null) {
  if (!jobId) return;
  try {
    await query(
      `UPDATE print_jobs
       SET status = ?, attempts = ?, error_message = ?, completed_at = ?
       WHERE id = ?`,
      [status, attempts, error, status === "pending" ? null : nowSql(), Number(jobId)]
    );
  } catch (e) {
    console.error("[PRINT] No pude actualizar print_job:", e.message);
  }
}

// ───────── Renderizador ESC/POS en memoria (para puente local 0 dependencias) ─────────
class MemoryEscposAdapter {
  constructor() {
    this.chunks = [];
  }
  open(callback) {
    if (typeof callback === "function") callback(null);
    return this;
  }
  write(data, callback) {
    if (data) {
      this.chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(data));
    }
    if (typeof callback === "function") callback(null);
    return this;
  }
  close(callback) {
    if (typeof callback === "function") callback(null);
    return this;
  }
  getBuffer() {
    return Buffer.concat(this.chunks);
  }
}

function renderTicketToBase64(builder) {
  return new Promise((resolve) => {
    if (!escpos || typeof builder !== "function") {
      return resolve(null);
    }
    try {
      const adapter = new MemoryEscposAdapter();
      const printer = new escpos.Printer(adapter, { encoding: "CP850" });
      if (typeof printer.setCharacterCodeTable === "function") {
        try {
          printer.setCharacterCodeTable(2);
        } catch (_) {}
      }
      const built = builder(printer);
      const finalPrinter = built && typeof built.flush === "function" ? built : printer;
      finalPrinter.flush((err) => {
        if (err) {
          console.warn("[PRINT] No pude renderizar rawBase64:", err.message || err);
          return resolve(null);
        }
        const buf = adapter.getBuffer();
        resolve(buf.length > 0 ? buf.toString("base64") : null);
      });
    } catch (e) {
      console.warn("[PRINT] Error renderizando ticket ESC/POS en memoria:", e.message);
      resolve(null);
    }
  });
}

// ───────── Transporte por red ─────────
function sendToNetworkPrinter(ip, port, builder) {
  return new Promise((resolve, reject) => {
    if (!escpos || !Network) {
      return reject(new Error("Librería escpos no instalada en el servidor"));
    }
    const device = new escpos.Network(ip, Number(port) || 9100, {
      timeout: CONNECT_TIMEOUT_MS,
    });
    const printer = new escpos.Printer(device, { encoding: "CP850" });
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { device.close(() => {}); } catch (_e) {}
      reject(err);
    };
    const ok = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      device.open((openErr) => {
        if (openErr) return fail(new Error(`No se pudo abrir ${ip}:${port} — ${openErr.message || openErr}`));
        try {
          if (typeof printer.setCharacterCodeTable === "function") {
            try { printer.setCharacterCodeTable(2); } catch (_) {}
          }
          const built = builder(printer);
          const finalPrinter = built && typeof built.close === "function" ? built : printer;
          finalPrinter.flush((flushErr) => {
            if (flushErr) return fail(new Error(`Error al enviar datos a impresora: ${flushErr.message || flushErr}`));
            // Esperar 400ms para permitir que el hardware de la impresora vacíe el buffer y ejecute el corte físico
            setTimeout(() => {
              try {
                if (device.device && typeof device.device.end === "function") {
                  device.device.end();
                } else if (typeof device.close === "function") {
                  device.close(() => {});
                }
              } catch (_) {}
              ok();
            }, 400);
          });
        } catch (builderErr) {
          fail(new Error(`Error construyendo ticket: ${builderErr.message || builderErr}`));
        }
      });
    } catch (e) {
      fail(new Error(`Excepción abriendo device: ${e.message || e}`));
    }
  });
}

async function dispatchPrint({ target, jobType, accountId, payloadData, builder, waitResult = false }) {
  const printerName = target.printer_name || target.name || "UNKNOWN";
  const ip = target.printer_ip;
  const port = target.printer_port || 9100;

  if (!ip) {
    const error = "printer_ip no configurado";
    await logPrintJob({
      target: printerName,
      ip: null,
      port,
      jobType,
      accountId,
      status: "failed",
      error,
      attempts: 0,
    });
    return { ok: false, error, skipped: true, attempts: 0 };
  }

  // Consultar modo de enrutamiento ('auto', 'direct', 'agent')
  let routingMode = "auto";
  try {
    const [settingRows] = await query(
      `SELECT setting_value FROM app_settings WHERE setting_key = 'print_routing_mode' LIMIT 1`
    );
    if (settingRows?.[0]?.setting_value) {
      routingMode = settingRows[0].setting_value;
    }
  } catch (_) {}

  // Pre-renderizar bytes ESC/POS en el VPS cuando puede delegarse al Puente Local (0 dependencias)
  let rawBase64 = null;
  if (routingMode !== "direct" && typeof builder === "function") {
    rawBase64 = await renderTicketToBase64(builder);
  }

  const enrichedPayload = rawBase64
    ? { ...(payloadData || {}), rawBase64 }
    : payloadData;
  const payloadString = enrichedPayload ? JSON.stringify(enrichedPayload) : null;
  const payloadSize = payloadString ? Buffer.byteLength(payloadString, "utf8") : 0;

  // Registrar trabajo en cola con payload completo (incluyendo rawBase64)
  let jobId = await logPrintJob({
    target: printerName,
    ip,
    port,
    jobType,
    accountId,
    status: "pending",
    attempts: 0,
    payloadSize,
    payloadJson: payloadString,
  });

  if (!jobId) {
    jobId = Date.now();
  }

  // 1. Modo Local Estricto ('direct'):
  // Se comunica directamente por TCP con la IP local de la impresora sin requerir el Print Agent
  if (routingMode === "direct") {
    let lastError = null;
    for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
      try {
        await sendToNetworkPrinter(ip, port, builder);
        await updatePrintJob(jobId, "success", attempt);
        return { ok: true, jobId, attempts: attempt, mode: "direct" };
      } catch (e) {
        lastError = e;
        if (attempt < RETRY_ATTEMPTS) {
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        }
      }
    }
    const errorMsg = lastError?.message || "Error desconocido";
    await updatePrintJob(jobId, "failed", RETRY_ATTEMPTS, errorMsg);
    return { ok: false, jobId, error: errorMsg, attempts: RETRY_ATTEMPTS, mode: "direct" };
  }

  // 2. Modo Nube / VPS Estricto ('agent'):
  // Exige Print Agent. Si no está conectado y es prueba directa, alerta inmediatamente
  const hasAgent = printAgentService && printAgentService.hasConnectedAgents();
  if (routingMode === "agent" && !hasAgent) {
    if (waitResult) {
      const err = "El Puente de Impresión Local no está conectado. Ábrelo en tu PC o equipo local (Configuración > Impresoras).";
      await updatePrintJob(jobId, "failed", 0, err);
      return { ok: false, jobId, error: err, mode: "agent" };
    }
    console.log(`[PRINT] Modo Agent activo: trabajo #${jobId} guardado en cola para cuando conecte el puente`);
    return { ok: true, jobId, pendingAgent: true, mode: "agent" };
  }

  // 3. Si hay un agente conectado (válido tanto en 'agent' como en 'auto'):
  if (hasAgent) {
    const jobObj = {
      jobId,
      jobType,
      printerTarget: printerName,
      printerIp: ip,
      printerPort: port,
      rawBase64,
      payloadData: enrichedPayload,
      createdAt: new Date().toISOString(),
    };
    printAgentService.emitNewJob(jobObj);

    if (waitResult) {
      const ackResult = await printAgentService.waitForJobAck(jobId, 12000);
      if (ackResult.ok) {
        return { ok: true, jobId, delegatedToAgent: true };
      }
      if (ackResult.timeout) {
        return { ok: true, jobId, delegatedToAgent: true, message: "Página enviada al Print Agent (procesando en red local)" };
      }
      return { ok: false, error: ackResult.error, jobId, delegatedToAgent: true };
    }
    return { ok: true, jobId, delegatedToAgent: true };
  }

  // 4. Modo Automático ('auto') sin agente pero forzado en nube por variable de entorno:
  if (process.env.CLOUD_MODE === "true") {
    console.log(`[PRINT] Modo Cloud activo: trabajo #${jobId} guardado en cola para el Print Agent`);
    return { ok: true, jobId, pendingAgent: true };
  }

  // 5. Modo Automático ('auto') local: intenta conexión directa
  let lastError = null;
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
    try {
      await sendToNetworkPrinter(ip, port, builder);
      await updatePrintJob(jobId, "success", attempt);
      return { ok: true, jobId, attempts: attempt };
    } catch (e) {
      lastError = e;
      if (attempt < RETRY_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      }
    }
  }

  const errorMsg = lastError?.message || "Error desconocido";
  await updatePrintJob(jobId, "failed", RETRY_ATTEMPTS, errorMsg);
  return { ok: false, jobId, error: errorMsg, attempts: RETRY_ATTEMPTS };
}

async function printWithRetry(target, jobType, accountId, builder) {
  return dispatchPrint({
    target,
    jobType,
    accountId,
    payloadData: { jobType, target },
    builder,
  });
}

// ───────── Builders de tickets (texto plano → ESC/POS) ─────────
// Cada builder recibe el `printer` de escpos y encadena comandos.
// Devuelve el printer para que sendToNetworkPrinter haga el close.

function buildKitchenTicket(ticket, center, account, copyInfo = null) {
  return (printer) => {
    const centerName = (center?.name || "COCINA").toUpperCase();
    const now = new Date();
    const time = now.toLocaleTimeString("es-GT", { hour: "2-digit", minute: "2-digit" });

    // En tamaño doble (1,1): 80mm tiene ~21-24 cols y 58mm tiene ~16 cols
    const is58mm = String(center?.paper_width || "").toLowerCase().includes("58");
    const divider = is58mm ? "----------------" : "--------------------";

    printer
      .align("ct")
      .style("b")
      .size(1, 1)
      .text(centerName);

    if (center?.isFallback) {
      printer
        .size(0, 0)
        .text("*** SIN IMPRESORA ASIGNADA - RESPALDO ***")
        .size(1, 1);
    }

    // Si se imprimen múltiples copias, distinguir claramente cada una
    if (copyInfo && copyInfo.totalCopies > 1) {
      const copyLabel = copyInfo.copyNumber === 1
        ? "[ORIGINAL - COCINA]"
        : copyInfo.copyNumber === 2
          ? "[COPIA - DESPACHO]"
          : `[COPIA ${copyInfo.copyNumber}]`;
      printer
        .size(0, 0)
        .text(copyLabel)
        .size(1, 1);
    }

    printer
      .text(divider)
      .style("normal")
      .align("lt");

    // Mesa y Pedido en letra grande y negrita para visibilidad inmediata en cocina/bar
    if (account?.table_code) {
      printer.style("b").size(1, 1).text(`MESA:   ${account.table_code}`).style("normal");
    }
    if (account?.check_number) {
      printer.style("b").size(1, 1).text(`PEDIDO: #${account.check_number}`).style("normal");
    }
    if (account?.order_source === "qr_guest" || account?.waiter_id === 9999) {
      printer.style("b").size(1, 1).text("ORIGEN: CLIENTE QR (SIN MESERO)").style("normal");
      if (account?.guest_alias && String(account.guest_alias).trim().toLowerCase() !== "comensal") {
        printer.style("b").size(1, 1).text(`CLIENTE: ${String(account.guest_alias).trim()}`).style("normal");
      }
    } else if (account?.order_source === "kiosk") {
      printer.style("b").size(1, 1).text("ORIGEN: KIOSCO AUTOSERVICIO").style("normal");
      if (account?.guest_alias && String(account.guest_alias).trim().toLowerCase() !== "cliente kiosco") {
        printer.style("b").size(1, 1).text(`CLIENTE: ${String(account.guest_alias).trim()}`).style("normal");
      }
    } else if (account?.waiter_name) {
      printer.size(1, 1).text(`MESERO: ${account.waiter_name}`);
    }
    printer.size(1, 1).text(`HORA:   ${time}`);
    printer.text(divider);

    // Ítems y Modificadores en letra grande
    for (const item of ticket.items || []) {
      const name = (item.productName || item.product_name || "").toUpperCase();
      printer.style("b").size(1, 1).text(`${item.qty} x ${name}`).style("normal");

      if (item.notes) {
        printer.style("b").size(1, 1).text(`  >> ${item.notes}`).style("normal");
      }
      if (Array.isArray(item.modifiers) && item.modifiers.length) {
        for (const mod of item.modifiers) {
          printer.size(1, 1).text(`  * ${mod.name}`);
        }
      }
      printer.text(""); // Espacio entre platos para facilitar la lectura al chef/barman
    }

    if (ticket.notes) {
      printer.text(divider);
      printer.style("b").size(1, 1).text(`NOTAS:\n${ticket.notes}`).style("normal");
    }

    printer
      .text(divider)
      .align("ct")
      .style("b")
      .size(1, 1)
      .text(`* ${time} *`)
      .style("normal")
      .size(0, 0);

    try {
      // Corte limpio y único para evitar desperdicio de papel y corte prematuro del pie del ticket:
      // Se alimenta 4 líneas para librar la distancia física entre el cabezal térmico y la cuchilla (~14mm)
      if (typeof printer.cut === "function") {
        printer.cut(false, 4);
      } else {
        printer.feed(4);
        printer.raw(Buffer.from([0x1d, 0x56, 0x00]));
      }
    } catch (_) {}

    return printer;
  };
}

function buildCustomerReceipt(receipt, restaurant, copyInfo = null) {
  return (printer) => {
    const { account = {}, items = [], payments = [], totals = {}, felInvoice = null } = receipt || {};
    const restName = restaurant?.name || "RESTAURANTE";
    const now = new Date();
    const dateStr = now.toLocaleString("es-GT");

    printer
      .align("ct")
      .style("b")
      .size(1, 1)
      .text(restName)
      .style("normal")
      .size(0, 0);

    if (copyInfo && copyInfo.totalCopies > 1) {
      const copyLabel = copyInfo.copyNumber === 1
        ? "[ORIGINAL - CLIENTE]"
        : copyInfo.copyNumber === 2
          ? "[COPIA - CAJA]"
          : `[COPIA ${copyInfo.copyNumber}]`;
      printer
        .style("b")
        .text(copyLabel)
        .style("normal");
    }

    if (restaurant?.commercial_name && restaurant.commercial_name !== restName) {
      printer.text(restaurant.commercial_name);
    }
    if (restaurant?.address) printer.text(restaurant.address);
    if (restaurant?.phone) printer.text(`Tel: ${restaurant.phone}`);
    if (restaurant?.nit || felInvoice?.issuer_nit) {
      printer.text(`NIT: ${restaurant.nit || felInvoice?.issuer_nit}`);
    }
    if (restaurant?.establishment_code) {
      printer.text(`Establecimiento SAT: ${restaurant.establishment_code}`);
    }
    printer.text("================================");

    // Si tiene factura electrónica certificada (FEL SAT)
    if (felInvoice && felInvoice.uuid) {
      printer
        .align("ct")
        .style("b")
        .text("FACTURA ELECTRONICA (FEL)")
        .text("DOCUMENTO TRIBUTARIO ELECTRONICO")
        .style("normal")
        .text("--------------------------------")
        .align("lt")
        .text("AUTORIZACION (UUID):")
        .style("b")
        .text(felInvoice.uuid)
        .style("normal")
        .text(`SERIE: ${felInvoice.serie}   NUMERO: ${felInvoice.dte_number}`)
        .text(`FECHA CERT: ${new Date(felInvoice.certified_at).toLocaleString("es-GT")}`)
        .text(`CERTIFICADOR: ${String(felInvoice.certifier || "SAT").toUpperCase()}`)
        .text("--------------------------------")
        .style("b")
        .text("DATOS DEL RECEPTOR / CLIENTE:")
        .style("normal")
        .text(`NIT/CUI:   ${felInvoice.recipient_nit || "CF"}`)
        .text(`NOMBRE:    ${felInvoice.recipient_name || "CONSUMIDOR FINAL"}`)
        .text(`DIRECCION: ${felInvoice.recipient_address || "CIUDAD"}`)
        .text("--------------------------------");
    }

    printer.align("lt");
    if (account.check_number) printer.text(`Cuenta:  ${account.check_number}`);
    if (account.table_code) printer.text(`Mesa:    ${account.table_code}`);
    if (account.waiter_name) printer.text(`Mesero:  ${account.waiter_name}`);
    if (!felInvoice) printer.text(`Fecha:   ${dateStr}`);
    printer.text("--------------------------------");

    for (const item of items) {
      printer.text(`${item.qty} x ${item.product_name}`);
      printer.align("rt").text(`Q ${Number(item.line_total || 0).toFixed(2)}`).align("lt");
    }

    printer.text("--------------------------------");
    const totalAmount = Number(totals.total || felInvoice?.total_amount || 0);
    const netAmount = felInvoice?.net_amount ? Number(felInvoice.net_amount) : Math.round((totalAmount / 1.12) * 100) / 100;
    const taxAmount = felInvoice?.tax_amount ? Number(felInvoice.tax_amount) : Math.round((totalAmount - netAmount) * 100) / 100;

    if (felInvoice) {
      printer.text("Subtotal sin IVA:");
      printer.align("rt").text(`Q ${netAmount.toFixed(2)}`).align("lt");
      printer.text("IVA (12% SAT):");
      printer.align("rt").text(`Q ${taxAmount.toFixed(2)}`).align("lt");
    } else {
      if (totals.subtotal !== undefined) {
        printer.text("Subtotal:");
        printer.align("rt").text(`Q ${Number(totals.subtotal).toFixed(2)}`).align("lt");
      }
    }

    if (totals.discount !== undefined && Number(totals.discount) > 0) {
      printer.text("Descuento:");
      printer.align("rt").text(`-Q ${Number(totals.discount).toFixed(2)}`).align("lt");
    }
    if (totals.tip !== undefined && Number(totals.tip) > 0) {
      printer.text("Propina:");
      printer.align("rt").text(`Q ${Number(totals.tip).toFixed(2)}`).align("lt");
    }

    printer
      .style("b")
      .text("TOTAL:")
      .align("rt")
      .text(`Q ${totalAmount.toFixed(2)}`)
      .align("lt")
      .style("normal");
    printer.text("--------------------------------");

    let totalPaid = 0;
    for (const p of payments) {
      const methodLabel = p.method_label || p.method;
      printer.text(`${methodLabel}:`);
      printer.align("rt").text(`Q ${Number(p.amount).toFixed(2)}`).align("lt");
      totalPaid += Number(p.amount || 0);
    }
    const change = totalPaid - totalAmount;
    if (change > 0.005) {
      printer.text("Cambio:");
      printer.align("rt").text(`Q ${change.toFixed(2)}`).align("lt");
    }

    // Frases SAT y QR si es FEL
    if (felInvoice) {
      printer
        .text("================================")
        .align("ct")
        .text("SUJETO A PAGOS TRIMESTRALES ISR")
        .text("DOCUMENTO TRIBUTARIO ELECTRONICO");

      if (felInvoice.qr_data) {
        printer.text("--------------------------------");
        try {
          if (typeof printer.qrcode === "function") {
            printer.qrcode(felInvoice.qr_data, 1, 6, "L");
          } else {
            printer.text("Verifique su factura en:");
            printer.text(felInvoice.qr_data);
          }
        } catch (qrErr) {
          printer.text("Verifique su factura en:");
          printer.text(felInvoice.qr_data);
        }
      }
    }

    printer
      .text("================================")
      .align("ct")
      .style("b")
      .text("Gracias por su visita!")
      .style("normal");

    try {
      // Corte limpio y único para evitar que el pie del ticket ("Gracias por su visita") quede atrapado detrás de la cuchilla
      // 4 líneas libran los ~14mm de distancia entre el cabezal térmico y la guillotina
      if (typeof printer.cut === "function") {
        printer.cut(false, 4);
      } else {
        printer.feed(4);
        printer.raw(Buffer.from([0x1d, 0x56, 0x00]));
      }
    } catch (_) {}

    return printer;
  };
}

function buildTestPage(target) {
  return (printer) => {
    const now = new Date().toLocaleString("es-GT");
    const name = target.printer_name || target.name || "N/A";
    const ip = target.printer_ip || "N/A";
    const port = target.printer_port || 9100;

    printer
      .align("ct")
      .style("b")
      .size(1, 1)
      .text("PRUEBA DE IMPRESION")
      .style("normal")
      .size(0, 0)
      .text("================================")
      .align("lt")
      .text(`Impresora: ${name}`)
      .text(`IP:        ${ip}:${port}`)
      .text(`Fecha:     ${now}`)
      .text("================================")
      .text("Si lees este mensaje,")
      .text("la conexion con la impresora")
      .text("es correcta.")
      .align("ct")
      .text("--- SamaPos test page ---");

    try {
      if (typeof printer.cut === "function") {
        printer.cut(false, 4);
      } else {
        printer.feed(4);
        printer.raw(Buffer.from([0x1d, 0x56, 0x00]));
      }
    } catch (_) {}

    return printer;
  };
}

function buildPrecheckTicket(data, businessProfile = {}) {
  return (printer) => {
    const { account = {}, items = [], totals = {} } = data || {};
    const subtitle = businessProfile?.business_subtitle || "POS RESTAURANTE & BAR";
    const restaurantName = businessProfile?.restaurant_name || account?.center_name || "RESTAURANTE";
    const address = businessProfile?.address || account?.center_name || "Ciudad de Guatemala";
    const nit = businessProfile?.tax_id || businessProfile?.nit || "8492048-2";
    const phone = businessProfile?.phone || "(502) 2345-6789";
    const footerText = businessProfile?.receipt_footer || "¡Gracias por su preferencia!";

    const checkNumber = account.check_number || `CHK-${String(account.id || '').padStart(4, '0')}`;
    const tableName = account.table_code ? `Mesa ${account.table_code}` : (account.table_name || 'Mostrador / Barra');
    const waiterName = account.waiter_name || 'Personal POS';
    const nowStr = new Date().toLocaleString('es-GT');

    const subtotal = totals.subtotal !== undefined
      ? Number(totals.subtotal)
      : items.reduce((sum, i) => sum + Number(i.line_total || (i.qty * (i.unit_price || 0)) || 0), 0);
    const discount = Number(totals.discountTotal || totals.discount || 0);
    const tip = Number(totals.tipAmount || (totals.tipPercent ? (subtotal * totals.tipPercent / 100) : (totals.tip || 0)));
    const total = totals.total !== undefined ? Number(totals.total) : (subtotal - discount + tip);

    printer
      .align("ct")
      .style("b")
      .size(1, 1)
      .text(restaurantName)
      .style("normal")
      .size(0, 0);

    if (subtitle) printer.text(subtitle);
    if (address) printer.text(address);
    if (phone) printer.text(`Tel: ${phone}`);
    if (nit) printer.text(`NIT: ${nit}`);
    printer.text("================================");
    printer
      .style("b")
      .text("*** PRE-CUENTA / ESTADO ***")
      .text("DOCUMENTO DE CONTROL INTERNO")
      .style("normal")
      .text("NO ES FACTURA CONTABLE")
      .text("--------------------------------");

    printer.align("lt");
    printer.text(`Comanda: #${checkNumber}`);
    printer.text(`Mesa:    ${tableName}`);
    printer.text(`Atiende: ${waiterName}`);
    printer.text(`Fecha:   ${nowStr}`);
    printer.text("--------------------------------");

    for (const item of items) {
      const qty = item.qty || 1;
      const name = (item.product_name || item.name || "Producto").toUpperCase();
      const lineTotal = Number(item.line_total || (qty * (item.unit_price || item.price || 0)) || 0).toFixed(2);
      printer.text(`${qty}x ${name}`);
      printer.align("rt").text(`Q ${lineTotal}`).align("lt");
    }

    printer.text("--------------------------------");
    printer.text("Subtotal:");
    printer.align("rt").text(`Q ${subtotal.toFixed(2)}`).align("lt");

    if (discount > 0) {
      printer.text("Descuento:");
      printer.align("rt").text(`-Q ${discount.toFixed(2)}`).align("lt");
    }
    if (tip > 0) {
      printer.text("Propina sugerida:");
      printer.align("rt").text(`Q ${tip.toFixed(2)}`).align("lt");
    }

    printer
      .style("b")
      .text("TOTAL:")
      .align("rt")
      .size(1, 1)
      .text(`Q ${total.toFixed(2)}`)
      .size(0, 0)
      .align("lt")
      .style("normal");

    printer
      .text("================================")
      .align("ct")
      .text(footerText);

    try {
      if (typeof printer.cut === "function") {
        printer.cut(false, 4);
      } else {
        printer.feed(4);
        printer.raw(Buffer.from([0x1d, 0x56, 0x00]));
      }
    } catch (_) {}

    return printer;
  };
}

// ───────── API pública ─────────

/**
 * Imprime un ticket de cocina (comanda) con soporte de múltiples copias.
 * @param {object} ticket - {centerName, items, notes}
 * @param {object} center - {id, name, printer_name, printer_ip, printer_port, paper_width}
 * @param {object} account - {id, check_number, table_code, waiter_name, waiter_id, order_source}
 * @param {object} options - {copies}
 */
async function printKitchenTicket(ticket, center, account, options = {}) {
  const copies = Number(options.copies || 1);
  let lastRes = { ok: false };
  for (let c = 0; c < Math.max(1, copies); c++) {
    const copyInfo = copies > 1 ? { copyNumber: c + 1, totalCopies: copies } : null;
    const payloadData = {
      jobType: "kitchen_ticket",
      ticket,
      center,
      account,
      copyInfo,
    };
    lastRes = await dispatchPrint({
      target: center,
      jobType: "kitchen_ticket",
      accountId: account?.id || null,
      payloadData,
      builder: buildKitchenTicket(ticket, center, account, copyInfo),
    });
  }
  return lastRes;
}

/**
 * Imprime el recibo del cliente con soporte de copias y DTE SAT.
 * @param {object} receipt - {account, items, payments, totals, felInvoice}
 * @param {object} terminal - {id, name, printer_name, printer_ip, printer_port, paper_width}
 * @param {object} restaurant - {name, address, phone, nit, commercial_name, establishment_code}
 * @param {object} options - {copies}
 */
async function printCustomerReceipt(receipt, terminal, restaurant = {}, options = {}) {
  const copies = Number(options.copies || receipt?.copies || 1);
  let lastRes = { ok: false };
  for (let c = 0; c < Math.max(1, copies); c++) {
    const copyInfo = copies > 1 ? { copyNumber: c + 1, totalCopies: copies } : null;
    const payloadData = {
      jobType: "customer_receipt",
      receipt,
      terminal,
      restaurant,
      copyInfo,
    };
    lastRes = await dispatchPrint({
      target: terminal,
      jobType: "customer_receipt",
      accountId: receipt?.account?.id || null,
      payloadData,
      builder: buildCustomerReceipt(receipt, restaurant, copyInfo),
    });
  }
  return lastRes;
}

/**
 * Imprime la pre-cuenta (estado de cuenta) directamente en la terminal asociada.
 * @param {object} data - {account, items, totals}
 * @param {object} terminal - {id, name, printer_name, printer_ip, printer_port, paper_width}
 * @param {object} businessProfile - datos del perfil del negocio
 * @param {object} options
 */
async function printPrecheckTicket(data, terminal, businessProfile = {}, options = {}) {
  const payloadData = {
    jobType: "precheck",
    data,
    account: data?.account,
    items: data?.items,
    totals: data?.totals,
    terminal,
    businessProfile,
  };

  return dispatchPrint({
    target: terminal,
    jobType: "precheck",
    accountId: data?.account?.id || null,
    payloadData,
    builder: buildPrecheckTicket(data, businessProfile),
    waitResult: true,
  });
}

/**
 * Imprime una página de prueba (botón "Probar" en Settings).
 * @param {object} target - {printer_name, name, printer_ip, printer_port, paper_width}
 */
async function printTestPage(target) {
  const payloadData = {
    jobType: "test",
    target,
  };
  return dispatchPrint({
    target,
    jobType: "test",
    accountId: null,
    payloadData,
    builder: buildTestPage(target),
    waitResult: true,
  });
}

let cachedRoutingMode = "auto";

async function refreshRoutingMode() {
  try {
    const [rows] = await query(
      "SELECT setting_value FROM app_settings WHERE setting_key = 'print_routing_mode' LIMIT 1"
    );
    if (rows?.[0]?.setting_value) cachedRoutingMode = rows[0].setting_value;
  } catch (_) {}
  return cachedRoutingMode;
}

// Cargar modo inicial al arrancar
refreshRoutingMode().catch(() => {});

function setRoutingMode(mode) {
  cachedRoutingMode = mode;
}

/**
 * Devuelve info de diagnóstico (útil para el panel admin).
 */
function getStatus() {
  const agentStatus = printAgentService
    ? printAgentService.getStatus()
    : { enabled: false, hasConnectedAgents: false, connectedCount: 0, agents: [] };

  return {
    escposAvailable: !!(escpos && Network),
    retryAttempts: RETRY_ATTEMPTS,
    retryDelayMs: RETRY_DELAY_MS,
    connectTimeoutMs: CONNECT_TIMEOUT_MS,
    printAgent: agentStatus,
    routingMode: cachedRoutingMode,
  };
}

module.exports = {
  printKitchenTicket,
  printCustomerReceipt,
  printPrecheckTicket,
  printTestPage,
  getStatus,
  setRoutingMode,
  refreshRoutingMode,
  buildKitchenTicket,
  buildCustomerReceipt,
  buildPrecheckTicket,
  buildTestPage,
  renderTicketToBase64,
  dispatchPrint,
};
