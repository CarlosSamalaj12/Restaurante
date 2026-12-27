#!/usr/bin/env node
/**
 * SamaPos - Puente de Impresión Local (0 dependencias)
 *
 * Conecta tu servidor VPS (Hostinger) con tus impresoras térmicas de red LAN (puerto 9100).
 * No requiere `npm install` ni `node_modules`. Funciona en Windows, Linux, macOS y Android (Termux).
 *
 * Descárgalo ya preconfigurado desde: Configuración > Impresoras > Puente de Impresión Local (VPS).
 */

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const http = require("node:http");
const https = require("node:https");

// ───────── 1. Bloqueo de instancia única ─────────
const LOCK_PORT = Number(process.env.PRINT_AGENT_LOCK_PORT || 29199);
const lockServer = net.createServer();
lockServer.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.log("[SamaPos Impresora] Ya hay otro puente corriendo en este equipo. Saliendo.");
    process.exit(0);
  }
});
lockServer.listen(LOCK_PORT, "127.0.0.1");

// ───────── 2. Carga de configuración ─────────
function loadConfig() {
  const cfgPath = path.join(__dirname, "config.json");
  let fileCfg = {};
  if (fs.existsSync(cfgPath)) {
    try {
      fileCfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    } catch (e) {
      console.error("[ERROR] config.json inválido:", e.message);
      process.exit(1);
    }
  }

  const serverUrl = String(
    process.env.SAMAPOS_SERVER_URL || fileCfg.serverUrl || ""
  )
    .trim()
    .replace(/\/+$/, "");

  const agentSecret = String(
    process.env.PRINT_AGENT_SECRET || fileCfg.agentSecret || ""
  ).trim();

  const platformName = `${os.platform()}/${os.arch()}`;
  const hostname = os.hostname() || "equipo-local";

  return {
    serverUrl,
    agentSecret,
    agentName: String(process.env.PRINT_AGENT_NAME || fileCfg.agentName || `Caja (${hostname})`),
    agentId: String(process.env.PRINT_AGENT_ID || fileCfg.agentId || `bridge-${hostname}`).slice(0, 64),
    restaurantName: String(fileCfg.restaurantName || "SamaPos"),
    platform: platformName,
    connectTimeoutMs: Number(fileCfg.connectTimeoutMs) || 3500,
    retryAttempts: Number(fileCfg.retryAttempts) || 2,
  };
}

const config = loadConfig();

if (!config.serverUrl || !config.agentSecret) {
  console.error("================================================================");
  console.error("  [ERROR] Falta configurar serverUrl o agentSecret en config.json");
  console.error("  Descarga el paquete preconfigurado desde Configuración > Impresoras");
  console.error("================================================================");
  process.exit(1);
}

// ───────── 3. Cola serializada en memoria ─────────
const jobQueue = [];
const processedJobIds = new Set();
let isProcessing = false;

function rememberJobId(id) {
  processedJobIds.add(id);
  if (processedJobIds.size > 500) {
    const first = processedJobIds.values().next().value;
    processedJobIds.delete(first);
  }
}

function enqueueJob(job) {
  if (!job || !job.jobId) return;
  const id = Number(job.jobId);
  if (processedJobIds.has(id)) return;
  if (jobQueue.some((j) => Number(j.jobId) === id)) return;

  if (job.jobType === "test") {
    jobQueue.unshift(job);
  } else {
    jobQueue.push(job);
  }
  processQueue();
}

// ───────── 4. Envío RAW TCP a impresora LAN (puerto 9100) ─────────
function buildFallbackTicket(job) {
  const lines = [
    "\x1b@",
    "\x1ba\x01",
    "SAMAPOS - TICKET\n",
    "--------------------------------\n",
    `Trabajo #${job.jobId} (${job.jobType || "ticket"})\n`,
    `Destino: ${job.printerTarget || job.printerIp}\n`,
    `${new Date().toLocaleString()}\n`,
    "\n\n\n\x1dV\x41\x03",
  ];
  return Buffer.from(lines.join(""), "ascii");
}

function sendRawTcp(ip, port, buffer, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch (_) {}
      if (err) reject(err);
      else resolve();
    };

    socket.setTimeout(timeoutMs);

    socket.on("timeout", () => {
      finish(new Error(`Tiempo de espera agotado conectando a ${ip}:${port}`));
    });

    socket.on("error", (err) => {
      finish(new Error(`No se pudo conectar a ${ip}:${port} (${err.code || err.message})`));
    });

    socket.connect(Number(port) || 9100, ip, () => {
      socket.write(buffer, (writeErr) => {
        if (writeErr) return finish(new Error(`Error enviando datos: ${writeErr.message}`));
        // Pausa breve para que el hardware térmico vacíe el buffer y corte el papel
        setTimeout(() => {
          try {
            socket.end();
          } catch (_) {}
          finish(null);
        }, 350);
      });
    });
  });
}

async function printJobWithRetry(job) {
  const ip = job.printerIp;
  const port = Number(job.printerPort) || 9100;
  if (!ip) throw new Error("Trabajo sin IP de impresora");

  const rawBase64 = job.rawBase64 || job.payloadData?.rawBase64 || null;
  const buffer = rawBase64 ? Buffer.from(rawBase64, "base64") : buildFallbackTicket(job);

  let lastError = null;
  for (let attempt = 1; attempt <= config.retryAttempts; attempt++) {
    try {
      await sendRawTcp(ip, port, buffer, config.connectTimeoutMs);
      return;
    } catch (err) {
      lastError = err;
      if (attempt < config.retryAttempts) {
        await new Promise((r) => setTimeout(r, 450));
      }
    }
  }
  throw lastError || new Error("Fallo de impresión");
}

// ───────── 5. HTTP ACK al VPS ─────────
function postJson(urlStr, bodyObj) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const lib = u.protocol === "https:" ? https : http;
    const payload = Buffer.from(JSON.stringify(bodyObj), "utf8");

    const req = lib.request(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: u.pathname + u.search,
        method: "POST",
        timeout: 8000,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": payload.length,
          "x-print-agent-secret": config.agentSecret,
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      }
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("ACK timeout"));
    });
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

async function sendAck(jobId, status, errorMessage = null) {
  try {
    await postJson(`${config.serverUrl}/api/print-agent/ack`, {
      jobId,
      status,
      errorMessage,
    });
  } catch (err) {
    console.warn(`[ACK] No pude confirmar trabajo #${jobId}:`, err.message);
  }
}

async function processQueue() {
  if (isProcessing) return;
  isProcessing = true;
  try {
    while (jobQueue.length > 0) {
      const job = jobQueue.shift();
      const id = Number(job.jobId);
      const label = `${job.printerTarget || job.printerIp} (${job.printerIp}:${job.printerPort || 9100})`;
      console.log(`[IMPRIMIENDO] #${id} (${job.jobType || "ticket"}) -> ${label}`);
      try {
        await printJobWithRetry(job);
        rememberJobId(id);
        console.log(`[OK] #${id} impreso correctamente.`);
        await sendAck(id, "success", null);
      } catch (err) {
        console.error(`[ERROR] #${id} falló: ${err.message}`);
        await sendAck(id, "failed", err.message);
      }
    }
  } finally {
    isProcessing = false;
  }
}

// ───────── 6. Conexión en tiempo real (SSE) con reconexión automática ─────────
let reconnectDelayMs = 3000;
let activeReq = null;

function connectStream() {
  const qs = new URLSearchParams({
    secret: config.agentSecret,
    agentId: config.agentId,
    agentName: config.agentName,
    platform: config.platform,
  }).toString();

  const streamUrl = new URL(`${config.serverUrl}/api/print-agent/stream?${qs}`);
  const lib = streamUrl.protocol === "https:" ? https : http;

  let sseBuffer = "";
  let currentEvent = "message";
  let currentData = [];

  const scheduleReconnect = (reason) => {
    if (activeReq) {
      try {
        activeReq.destroy();
      } catch (_) {}
      activeReq = null;
    }
    const waitSec = Math.round(reconnectDelayMs / 1000);
    console.warn(`[RECONEXION] ${reason}. Reintentando en ${waitSec}s...`);
    setTimeout(connectStream, reconnectDelayMs);
    reconnectDelayMs = Math.min(reconnectDelayMs + 2000, 15000);
  };

  const req = lib.request(
    {
      hostname: streamUrl.hostname,
      port: streamUrl.port || (streamUrl.protocol === "https:" ? 443 : 80),
      path: streamUrl.pathname + streamUrl.search,
      method: "GET",
      headers: {
        Accept: "text/event-stream",
        "Cache-Control": "no-cache",
        "x-print-agent-secret": config.agentSecret,
      },
    },
    (res) => {
      if (res.statusCode === 401 || res.statusCode === 403) {
        console.error("================================================================");
        console.error("  [ERROR 401] Clave inválida o regenerada en el POS.");
        console.error("  Descarga de nuevo el paquete desde Configuración > Impresoras.");
        console.error("================================================================");
        scheduleReconnect("Clave rechazada por el servidor");
        return;
      }

      if (res.statusCode !== 200) {
        res.resume();
        scheduleReconnect(`Servidor respondió HTTP ${res.statusCode}`);
        return;
      }

      reconnectDelayMs = 3000;
      res.setEncoding("utf8");

      res.on("data", (chunk) => {
        sseBuffer += chunk;
        const lines = sseBuffer.split(/\r?\n/);
        sseBuffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith(":")) {
            // Heartbeat ping
            continue;
          }
          if (line === "") {
            if (currentData.length > 0) {
              const raw = currentData.join("\n");
              try {
                const parsed = JSON.parse(raw);
                if (currentEvent === "registered") {
                  console.log("================================================================");
                  console.log(`  [CONECTADO] Puente activo para: ${config.restaurantName}`);
                  console.log(`  VPS:    ${config.serverUrl}`);
                  console.log(`  Equipo: ${config.agentName} (${config.platform})`);
                  console.log("  Listo para recibir comandas y tickets de impresoras LAN.");
                  console.log("================================================================");
                } else if (currentEvent === "print_job") {
                  enqueueJob(parsed);
                }
              } catch (_) {}
            }
            currentEvent = "message";
            currentData = [];
            continue;
          }
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            currentData.push(line.slice(5).trim());
          }
        }
      });

      res.on("end", () => scheduleReconnect("Conexión cerrada por el servidor"));
      res.on("error", (err) => scheduleReconnect(`Error en stream: ${err.message}`));
    }
  );

  req.on("error", (err) => {
    scheduleReconnect(`No se pudo conectar al VPS (${err.code || err.message})`);
  });

  // Timeout de inactividad > 65s (servidor envía ping cada 20s)
  req.setTimeout(65000, () => {
    scheduleReconnect("Sin respuesta del servidor (heartbeat timeout)");
  });

  activeReq = req;
  req.end();
}

console.log(`[SamaPos Impresora] Conectando con ${config.serverUrl}...`);
connectStream();

process.on("SIGINT", () => {
  console.log("\n[SamaPos Impresora] Cerrando puente...");
  try {
    activeReq?.destroy();
    lockServer.close();
  } catch (_) {}
  process.exit(0);
});
