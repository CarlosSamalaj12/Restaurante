#!/usr/bin/env node
/**
 * SamaPos - Puente de Impresión Local (0 dependencias)
 *
 * Conecta tu servidor VPS (Hostinger) con tus impresoras térmicas de red LAN (puerto 9100).
 * No requiere `npm install` ni `node_modules`. Funciona en Windows, Linux, macOS y Android (Termux).
 *
 * Uso:
 *   node agent.js          -> Inicia el puente en tiempo real
 *   node agent.js --check  -> Prueba conexión con el VPS y clave (sale con código 0 si OK)
 */

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const http = require("node:http");
const https = require("node:https");

const ARGS = new Set(process.argv.slice(2));
const IS_CHECK_MODE = ARGS.has("--check");
const STATUS_FILE = path.join(__dirname, "status.json");
const LOG_FILE = path.join(__dirname, "agent.log");
const WRITE_LOG_FILE = ARGS.has("--log");

let logWriteCount = 0;
function logLine(level, msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);

  if (WRITE_LOG_FILE) {
    try {
      logWriteCount++;
      if (logWriteCount % 100 === 0 && fs.existsSync(LOG_FILE)) {
        const stat = fs.statSync(LOG_FILE);
        if (stat.size > 512 * 1024) {
          const tail = fs.readFileSync(LOG_FILE, "utf8").slice(-65536);
          fs.writeFileSync(LOG_FILE, `=== Log rotado ${new Date().toLocaleString()} ===\n` + tail, "utf8");
        }
      }
      fs.appendFileSync(LOG_FILE, line + "\n", "utf8");
    } catch (_) {}
  }
}

function writeStatusFile(patch) {
  try {
    const data = {
      pid: process.pid,
      updatedAt: new Date().toISOString(),
      ...patch,
    };
    fs.writeFileSync(STATUS_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
  } catch (_) {}
}

// ───────── 1. Carga de configuración ─────────
function loadConfig() {
  const cfgPath = path.join(__dirname, "config.json");
  let fileCfg = {};
  if (fs.existsSync(cfgPath)) {
    try {
      fileCfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    } catch (e) {
      logLine("error", `[ERROR] config.json inválido: ${e.message}`);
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
  console.error("  Descarga el paquete preconfigurado desde Configuracion > Impresoras");
  console.error("================================================================");
  process.exit(1);
}

// ───────── Helper HTTP GET/POST ─────────
function requestJson(method, urlStr, bodyObj = null) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(urlStr);
    } catch (e) {
      return reject(new Error(`URL inválida: ${urlStr}`));
    }
    const lib = u.protocol === "https:" ? https : http;
    const payload = bodyObj ? Buffer.from(JSON.stringify(bodyObj), "utf8") : null;
    const headers = {
      "x-print-agent-secret": config.agentSecret,
      Accept: "application/json",
    };
    if (payload) {
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = payload.length;
    }

    const req = lib.request(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: u.pathname + u.search,
        method,
        timeout: 10000,
        headers,
      },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (raw += chunk));
        res.on("end", () => {
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch (_) {}
          resolve({ statusCode: res.statusCode, json, raw });
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Tiempo de espera agotado conectando con el VPS"));
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// ───────── Modo diagnóstico rápido (--check) ─────────
if (IS_CHECK_MODE) {
  (async () => {
    console.log(`Verificando conexion con VPS: ${config.serverUrl} ...`);
    try {
      const check = await requestJson(
        "GET",
        `${config.serverUrl}/api/print-agent/pending?limit=1`
      );
      if (check.statusCode === 200 && check.json?.ok) {
        console.log(`[OK] Conexion exitosa con ${config.restaurantName}`);
        console.log(`[OK] Clave aceptada por el servidor VPS.`);
        process.exit(0);
      } else if (check.statusCode === 401 || check.statusCode === 403) {
        console.error("[ERROR] Clave rechazada por el VPS (HTTP 401).");
        console.error("        Descarga de nuevo el ZIP desde Configuracion > Impresoras.");
        process.exit(1);
      } else {
        console.error(`[ERROR] El VPS respondio HTTP ${check.statusCode}.`);
        process.exit(1);
      }
    } catch (err) {
      console.error(`[ERROR] No se pudo conectar al VPS: ${err.message}`);
      process.exit(1);
    }
  })();
} else {
  startBridgeDaemon();
}

function startBridgeDaemon() {
  if (WRITE_LOG_FILE) {
    try {
      fs.writeFileSync(LOG_FILE, `=== SamaPos Puente iniciado ${new Date().toLocaleString()} ===\n`, "utf8");
    } catch (_) {}
  }

  // ───────── 2. Bloqueo de instancia única (espera confirmación antes de conectar) ─────────
  const LOCK_PORT = Number(process.env.PRINT_AGENT_LOCK_PORT || 29199);
  const lockServer = net.createServer();
  lockServer.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      logLine("warn", "[SamaPos Impresora] Ya hay otro puente corriendo en este equipo.");
      process.exit(0);
    }
    logLine("warn", `[SamaPos Impresora] Aviso lock local: ${err.message}`);
  });

  writeStatusFile({
    connected: false,
    serverUrl: config.serverUrl,
    restaurantName: config.restaurantName,
    agentName: config.agentName,
    lastError: null,
  });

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

  async function sendAck(jobId, status, errorMessage = null) {
    try {
      await requestJson("POST", `${config.serverUrl}/api/print-agent/ack`, {
        jobId,
        status,
        errorMessage,
      });
    } catch (err) {
      logLine("warn", `[ACK] No pude confirmar trabajo #${jobId}: ${err.message}`);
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
        logLine("info", `[IMPRIMIENDO] #${id} (${job.jobType || "ticket"}) -> ${label}`);
        try {
          await printJobWithRetry(job);
          rememberJobId(id);
          logLine("info", `[OK] #${id} impreso correctamente.`);
          await sendAck(id, "success", null);
        } catch (err) {
          logLine("error", `[ERROR] #${id} fallo: ${err.message}`);
          await sendAck(id, "failed", err.message);
        }
      }
    } finally {
      isProcessing = false;
    }
  }

  // ───────── 5. Conexión en tiempo real (SSE) con reconexión única blindada ─────────
  let reconnectDelayMs = 3000;
  let activeReq = null;
  let reconnectTimer = null;
  let heartbeatWatchdog = null;
  let connectionSeq = 0;
  let isExiting = false;

  const HEARTBEAT_WATCHDOG_MS = 50000; // VPS envía ping cada 15s; 50s detecta cortes silenciosos

  function clearTimers() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (heartbeatWatchdog) {
      clearTimeout(heartbeatWatchdog);
      heartbeatWatchdog = null;
    }
  }

  function connectStream() {
    if (isExiting) return;

    clearTimers();

    // Cerrar cualquier petición previa antes de abrir una nueva
    if (activeReq) {
      const prevReq = activeReq;
      activeReq = null;
      try {
        prevReq.destroy();
      } catch (_) {}
    }

    const seq = ++connectionSeq;
    let closed = false;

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
      // Guardia estricto: cada intento de conexión solo puede programar UNA reconexión
      if (isExiting || closed || seq !== connectionSeq) return;
      closed = true;

      clearTimers();

      if (activeReq) {
        const reqToClose = activeReq;
        activeReq = null;
        try {
          reqToClose.destroy();
        } catch (_) {}
      }

      writeStatusFile({
        connected: false,
        serverUrl: config.serverUrl,
        restaurantName: config.restaurantName,
        agentName: config.agentName,
        lastError: reason,
      });

      const delay = reconnectDelayMs;
      const waitSec = Math.round(delay / 1000);
      reconnectDelayMs = Math.min(reconnectDelayMs + 2000, 15000);
      logLine("warn", `[RECONEXION] ${reason}. Reintentando en ${waitSec}s...`);

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectStream();
      }, delay);
    };

    const resetWatchdog = () => {
      if (heartbeatWatchdog) clearTimeout(heartbeatWatchdog);
      heartbeatWatchdog = setTimeout(() => {
        scheduleReconnect("Sin respuesta del servidor (heartbeat timeout)");
      }, HEARTBEAT_WATCHDOG_MS);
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
          "Accept-Encoding": "identity",
          "x-print-agent-secret": config.agentSecret,
        },
      },
      (res) => {
        if (closed || seq !== connectionSeq) {
          res.resume();
          return;
        }

        if (res.statusCode === 401 || res.statusCode === 403) {
          res.resume();
          logLine("error", "[ERROR 401] Clave invalida o regenerada en el POS. Descarga de nuevo el ZIP.");
          scheduleReconnect("Clave rechazada por el servidor (401)");
          return;
        }

        if (res.statusCode !== 200) {
          res.resume();
          scheduleReconnect(`Servidor respondio HTTP ${res.statusCode}`);
          return;
        }

        reconnectDelayMs = 3000;
        resetWatchdog();
        res.setEncoding("utf8");

        res.on("data", (chunk) => {
          if (closed || seq !== connectionSeq) return;
          resetWatchdog();

          sseBuffer += chunk;
          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() || "";

          for (const line of lines) {
            if (line.startsWith(":")) {
              writeStatusFile({
                connected: true,
                serverUrl: config.serverUrl,
                restaurantName: config.restaurantName,
                agentName: config.agentName,
                lastError: null,
              });
              continue;
            }
            if (line === "") {
              if (currentData.length > 0) {
                const raw = currentData.join("\n");
                try {
                  const parsed = JSON.parse(raw);
                  if (currentEvent === "registered") {
                    if (parsed.restaurantName) {
                      config.restaurantName = String(parsed.restaurantName).trim();
                    }
                    if (parsed.agentInfo?.agentName) {
                      config.agentName = String(parsed.agentInfo.agentName).trim();
                    }
                    writeStatusFile({
                      connected: true,
                      serverUrl: config.serverUrl,
                      restaurantName: config.restaurantName,
                      agentName: config.agentName,
                      connectedAt: new Date().toISOString(),
                      lastError: null,
                    });
                    logLine("info", "================================================================");
                    logLine("info", `  [CONECTADO] Puente activo para: ${config.restaurantName}`);
                    logLine("info", `  VPS:    ${config.serverUrl}`);
                    logLine("info", `  Equipo: ${config.agentName} (${config.platform})`);
                    logLine("info", "  Listo para recibir comandas y tickets de impresoras LAN.");
                    logLine("info", "================================================================");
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

        res.on("end", () => scheduleReconnect("Conexion cerrada por el servidor"));
        res.on("close", () => scheduleReconnect("Stream cerrado por el servidor"));
        res.on("error", (err) => scheduleReconnect(`Error en stream: ${err.message}`));
      }
    );

    req.on("error", (err) => {
      scheduleReconnect(`No se pudo conectar al VPS (${err.code || err.message})`);
    });

    resetWatchdog();
    activeReq = req;
    req.end();
  }

  lockServer.once("listening", () => {
    logLine("info", `[SamaPos Impresora] Conectando con ${config.serverUrl}...`);
    connectStream();
  });
  lockServer.listen(LOCK_PORT, "127.0.0.1");

  const handleExit = () => {
    isExiting = true;
    clearTimers();
    writeStatusFile({
      connected: false,
      serverUrl: config.serverUrl,
      restaurantName: config.restaurantName,
      agentName: config.agentName,
      lastError: "Detenido por el usuario",
    });
    try {
      activeReq?.destroy();
      lockServer.close();
    } catch (_) {}
    process.exit(0);
  };

  process.on("SIGINT", handleExit);
  process.on("SIGTERM", handleExit);
}
