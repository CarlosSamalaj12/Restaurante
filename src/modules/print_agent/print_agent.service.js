// src/modules/print_agent/print_agent.service.js
// Servicio central para coordinación del Puente de Impresión Local (VPS <-> LAN térmica)
// Soporta agentes SSE sin dependencias (nuevo) y agentes Socket.IO (compatibilidad).

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { query } = require("../../db");
const { emitEvent, getSocket } = require("../../common/sockets");
const { createZipBuffer } = require("./mini_zip");

const FALLBACK_SECRET = process.env.PRINT_AGENT_SECRET || "samapos_print_secret_2026";
const SECRET_SETTING_KEY = "print_agent_secret";
const AGENT_SOURCE_PATH = path.resolve(__dirname, "../../../print-agent/agent.js");

let cachedSecret = null;
let secretLoadPromise = null;

// Almacén en memoria de agentes conectados (tanto SSE como Socket.IO)
// Key: connectionId -> Value: { connectionId, transport, agentId, agentName, platform, ip, connectedAt, lastSeen, sendJob, close }
const connectedAgents = new Map();

// Promesas pendientes esperando ACK de un trabajo de impresión (ej. pruebas directas)
const pendingAckResolvers = new Map();

function generateNewSecret() {
  return `sp_live_${crypto.randomBytes(16).toString("hex")}`;
}

async function loadOrInitSecret() {
  if (cachedSecret) return cachedSecret;
  if (secretLoadPromise) return secretLoadPromise;

  secretLoadPromise = (async () => {
    try {
      const [rows] = await query(
        `SELECT setting_value FROM app_settings WHERE setting_key = ? LIMIT 1`,
        [SECRET_SETTING_KEY]
      );
      const dbVal = rows?.[0]?.setting_value?.trim();
      if (dbVal) {
        cachedSecret = dbVal;
        return cachedSecret;
      }

      // Si existe en .env, persistimos esa misma clave para no romper agentes existentes;
      // si no, generamos una clave única segura para este restaurante.
      const initialSecret = process.env.PRINT_AGENT_SECRET?.trim() || generateNewSecret();
      await query(
        `INSERT INTO app_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [SECRET_SETTING_KEY, initialSecret]
      );
      cachedSecret = initialSecret;
      return cachedSecret;
    } catch (err) {
      console.warn("[PRINT AGENT] No pude cargar print_agent_secret desde BD, usando fallback:", err.message);
      cachedSecret = FALLBACK_SECRET;
      return cachedSecret;
    } finally {
      secretLoadPromise = null;
    }
  })();

  return secretLoadPromise;
}

async function getAgentSecret() {
  return loadOrInitSecret();
}

async function regenerateAgentSecret() {
  const newSecret = generateNewSecret();
  await query(
    `INSERT INTO app_settings (setting_key, setting_value)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [SECRET_SETTING_KEY, newSecret]
  );
  cachedSecret = newSecret;

  // Desconectar agentes con la clave anterior
  for (const agent of Array.from(connectedAgents.values())) {
    try {
      agent.close?.();
    } catch (_) {}
  }
  connectedAgents.clear();
  emitEvent("print_agent:status_change", getStatus());
  return newSecret;
}

async function validateSecretAsync(secret) {
  if (!secret) return false;
  const expected = await loadOrInitSecret();
  const a = Buffer.from(String(secret).trim(), "utf8");
  const b = Buffer.from(String(expected).trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Validación síncrona (usa caché; si aún no se cargó, dispara carga en background)
function validateSecret(secret) {
  if (!secret) return false;
  const expected = cachedSecret || FALLBACK_SECRET;
  if (!cachedSecret) {
    loadOrInitSecret().catch(() => {});
  }
  const a = Buffer.from(String(secret).trim(), "utf8");
  const b = Buffer.from(String(expected).trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Pre-cargar clave al iniciar el servidor (silencioso si la tabla aún no existe)
loadOrInitSecret().catch(() => {});

function hasConnectedAgents() {
  return connectedAgents.size > 0;
}

function getConnectedAgentsList() {
  return Array.from(connectedAgents.values()).map((a) => ({
    connectionId: a.connectionId,
    transport: a.transport,
    agentId: a.agentId,
    agentName: a.agentName,
    platform: a.platform || "desconocido",
    ip: a.ip,
    connectedAt: a.connectedAt,
    lastSeen: a.lastSeen,
  }));
}

function getStatus() {
  return {
    enabled: true,
    hasConnectedAgents: connectedAgents.size > 0,
    connectedCount: connectedAgents.size,
    agents: getConnectedAgentsList(),
  };
}

function extractClientIp(reqOrSocket) {
  const forwarded =
    reqOrSocket?.headers?.["x-forwarded-for"] ||
    reqOrSocket?.handshake?.headers?.["x-forwarded-for"];
  if (forwarded) return String(forwarded).split(",")[0].trim();
  const raw =
    reqOrSocket?.socket?.remoteAddress ||
    reqOrSocket?.handshake?.address ||
    "127.0.0.1";
  return String(raw).replace(/^::ffff:/, "");
}

// ───────── Registro de Agente vía SSE (Nuevo puente 0 dependencias) ─────────
async function registerSseAgent(req, res, meta = {}) {
  const connectionId = `sse-${crypto.randomBytes(6).toString("hex")}`;
  const ip = extractClientIp(req);

  // Sincronizar nombre actual del restaurante desde BD (ej. si el negocio cambió de nombre)
  let liveRestaurantName = "SamaPos";
  try {
    liveRestaurantName = await getRestaurantName();
  } catch (_) {}

  let resolvedAgentName = String(meta.agentName || "Puente Local").slice(0, 80);
  if (/^Caja Windows\s*\(.+\)$/i.test(resolvedAgentName)) {
    resolvedAgentName = `Caja Windows (${liveRestaurantName})`.slice(0, 80);
  } else if (/^Puente\s+.+\(.+\)$/i.test(resolvedAgentName)) {
    resolvedAgentName = resolvedAgentName.replace(/\([^)]+\)$/, `(${liveRestaurantName})`).slice(0, 80);
  }

  // Evitar timeouts del socket HTTP en conexiones SSE de larga duración
  try {
    req.setTimeout?.(0);
    res.setTimeout?.(0);
    req.socket?.setKeepAlive?.(true, 15000);
  } catch (_) {}

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-store, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // Evita buffering en Nginx/Hostinger
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }
  // Padding inicial de 2 KB para forzar flush inmediato en proxies Nginx/Cloudflare
  try {
    res.write(`: ${" ".repeat(2048)}\n\n`);
    res.flush?.();
  } catch (_) {}

  const writeSse = (eventName, payload) => {
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
      res.flush?.();
      return true;
    } catch (_) {
      return false;
    }
  };

  const agentEntry = {
    connectionId,
    transport: "sse",
    agentId: String(meta.agentId || `bridge-${connectionId.slice(-6)}`).slice(0, 80),
    agentName: resolvedAgentName,
    platform: String(meta.platform || "node").slice(0, 40),
    ip,
    connectedAt: new Date().toISOString(),
    lastSeen: new Date().toISOString(),
    sendJob: (jobObj) => {
      agentEntry.lastSeen = new Date().toISOString();
      return writeSse("print_job", jobObj);
    },
    close: () => {
      try {
        res.end();
      } catch (_) {}
    },
  };

  // Registrar la nueva conexión ANTES de cerrar cualquier fantasma previo con mismo agentId
  // para evitar parpadeos falsos de "Sin puente conectado" en la UI durante reconexiones limpias
  const replacedOld = [];
  for (const [oldId, existing] of connectedAgents.entries()) {
    if (existing.agentId === agentEntry.agentId && oldId !== connectionId) {
      connectedAgents.delete(oldId);
      replacedOld.push(existing);
    }
  }

  connectedAgents.set(connectionId, agentEntry);
  for (const oldAgent of replacedOld) {
    try {
      oldAgent.close?.();
    } catch (_) {}
  }

  console.log(
    `[PRINT AGENT] Puente SSE "${agentEntry.agentName}" (${agentEntry.platform}) conectado desde ${ip}`
  );

  writeSse("registered", {
    ok: true,
    restaurantName: liveRestaurantName,
    agentInfo: {
      agentId: agentEntry.agentId,
      agentName: agentEntry.agentName,
      platform: agentEntry.platform,
      ip,
    },
    serverTime: new Date().toISOString(),
  });

  emitEvent("print_agent:status_change", getStatus());

  // Heartbeat cada 15s (muy por debajo del timeout de 60s de Nginx) con flush inmediato
  const heartbeat = setInterval(() => {
    try {
      agentEntry.lastSeen = new Date().toISOString();
      res.write(`: ping ${Date.now()}\n\n`);
      res.flush?.();
    } catch (_) {
      cleanup();
    }
  }, 15000);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    if (connectedAgents.has(connectionId)) {
      connectedAgents.delete(connectionId);
      console.log(`[PRINT AGENT] Puente SSE "${agentEntry.agentName}" desconectado`);
      emitEvent("print_agent:status_change", getStatus());
    }
  };

  req.on("close", cleanup);
  req.on("aborted", cleanup);
  res.on("error", cleanup);

  // Despachar trabajos pendientes inmediatamente
  dispatchPendingJobsToAgent(agentEntry).catch((err) => {
    console.error("[PRINT AGENT] Error despachando pendientes al puente SSE:", err.message);
  });

  return agentEntry;
}

// ───────── Registro de Agente vía Socket.IO (Compatibilidad legacy) ─────────
async function registerAgent(socket, data = {}) {
  const secret =
    data.secret ||
    socket.handshake?.auth?.token ||
    socket.handshake?.headers?.["x-print-agent-secret"];

  const valid = await validateSecretAsync(secret);
  if (!valid) {
    console.warn(`[PRINT AGENT] Intento de conexión no autorizado desde ${socket.handshake?.address}`);
    socket.emit("print_agent:error", { message: "Token de agente no autorizado" });
    socket.disconnect(true);
    return false;
  }

  const ip = extractClientIp(socket);
  const agentEntry = {
    connectionId: socket.id,
    socketId: socket.id,
    transport: "socket",
    agentId: data.agentId || socket.handshake?.auth?.agentId || `agent-${socket.id.slice(0, 6)}`,
    agentName: data.agentName || socket.handshake?.auth?.agentName || "Caja / Terminal Local",
    platform: data.platform || "socket-legacy",
    ip,
    connectedAt: new Date().toISOString(),
    lastSeen: new Date().toISOString(),
    sendJob: (jobObj) => {
      agentEntry.lastSeen = new Date().toISOString();
      socket.emit("print:new_job", jobObj);
      return true;
    },
    close: () => {
      try {
        socket.disconnect(true);
      } catch (_) {}
    },
  };

  connectedAgents.set(socket.id, agentEntry);
  socket.data = socket.data || {};
  socket.data.isPrintAgent = true;
  socket.join("room:print-agents");

  console.log(`[PRINT AGENT] Agente Socket "${agentEntry.agentName}" conectado desde ${ip}`);

  socket.emit("print_agent:registered", {
    ok: true,
    agentInfo: {
      agentId: agentEntry.agentId,
      agentName: agentEntry.agentName,
      ip,
    },
    serverTime: new Date().toISOString(),
  });

  emitEvent("print_agent:status_change", getStatus());

  dispatchPendingJobsToAgent(agentEntry).catch((err) => {
    console.error("[PRINT AGENT] Error despachando trabajos pendientes al nuevo agente:", err.message);
  });

  return true;
}

function unregisterAgent(socket) {
  if (connectedAgents.has(socket.id)) {
    const info = connectedAgents.get(socket.id);
    connectedAgents.delete(socket.id);
    console.log(`[PRINT AGENT] Agente "${info.agentName}" desconectado (${socket.id})`);
    emitEvent("print_agent:status_change", getStatus());
  }
}

async function getPendingJobs(limit = 50) {
  const lim = Math.min(Math.max(Number(limit) || 50, 1), 200);

  // 1. Limpiar automáticamente trabajos pendientes obsoletos (> 10 minutos)
  try {
    await query(
      `UPDATE print_jobs
       SET status = 'failed', error_message = 'Cancelado automáticamente por antigüedad (>10m)', completed_at = NOW()
       WHERE status = 'pending' AND created_at < DATE_SUB(NOW(), INTERVAL 10 MINUTE)`
    );
  } catch (_) {}

  // 2. Obtener solo trabajos pendientes recientes
  const [rows] = await query(
    `SELECT id, printer_target, printer_ip, printer_port, job_type, account_id,
            payload_size, payload_json, status, attempts, error_message, created_at
     FROM print_jobs
     WHERE status = 'pending'
       AND created_at >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
     ORDER BY id ASC
     LIMIT ?`,
    [lim]
  );
  return rows || [];
}

function formatJobRow(job) {
  let parsedPayload = null;
  try {
    parsedPayload = job.payload_json ? JSON.parse(job.payload_json) : null;
  } catch (_) {}

  return {
    jobId: job.id,
    jobType: job.job_type,
    printerTarget: job.printer_target,
    printerIp: job.printer_ip,
    printerPort: job.printer_port || 9100,
    rawBase64: parsedPayload?.rawBase64 || null,
    payloadData: parsedPayload,
    createdAt: job.created_at,
  };
}

async function dispatchPendingJobsToAgent(agentEntry) {
  const pending = await getPendingJobs(20);
  if (pending.length > 0) {
    console.log(
      `[PRINT AGENT] Despachando ${pending.length} trabajos pendientes al puente ${agentEntry.connectionId}`
    );
    for (const job of pending) {
      agentEntry.sendJob(formatJobRow(job));
    }
  }
}

async function dispatchPendingJobsToSocket(socket) {
  const entry = connectedAgents.get(socket.id);
  if (entry) {
    await dispatchPendingJobsToAgent(entry);
  }
}

function emitNewJob(jobData) {
  // Enviar a un solo agente conectado (el primero disponible) para evitar impresiones duplicadas
  const primaryAgent = connectedAgents.values().next().value;
  if (primaryAgent) {
    return primaryAgent.sendJob(jobData);
  }
  const io = getSocket();
  if (io) {
    io.to("room:print-agents").emit("print:new_job", jobData);
    return true;
  }
  return false;
}

async function ackJob(jobId, status, errorMessage = null) {
  const normalizedStatus = status === "success" ? "success" : "failed";
  const err = errorMessage ? String(errorMessage).slice(0, 500) : null;

  try {
    await query(
      `UPDATE print_jobs
       SET status = ?, error_message = ?, attempts = attempts + 1, completed_at = NOW()
       WHERE id = ?`,
      [normalizedStatus, err, Number(jobId)]
    );
  } catch (dbErr) {
    console.warn(`[PRINT AGENT] No pude actualizar print_jobs para #${jobId}:`, dbErr.message);
  }

  // Si alguien estaba esperando este ACK sincrónicamente (ej. test page)
  if (pendingAckResolvers.has(Number(jobId))) {
    const resolver = pendingAckResolvers.get(Number(jobId));
    pendingAckResolvers.delete(Number(jobId));
    resolver({ ok: normalizedStatus === "success", status: normalizedStatus, error: err });
  }

  emitEvent("print:job_updated", {
    jobId: Number(jobId),
    status: normalizedStatus,
    errorMessage: err,
  });

  return { ok: true, jobId, status: normalizedStatus };
}

function waitForJobAck(jobId, timeoutMs = 12000) {
  return new Promise((resolve) => {
    const id = Number(jobId);
    if (!id) {
      return resolve({ ok: true, delegatedToAgent: true });
    }

    const timer = setTimeout(() => {
      pendingAckResolvers.delete(id);
      resolve({
        ok: false,
        error: `Tiempo de espera agotado (${Math.round(timeoutMs / 1000)}s) esperando confirmación de la impresora en red local`,
        timeout: true,
      });
    }, timeoutMs);

    pendingAckResolvers.set(id, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

// ───────── Generación de instaladores preconfigurados por restaurante ─────────

function getAgentSourceCode() {
  return fs.readFileSync(AGENT_SOURCE_PATH, "utf8");
}

async function getRestaurantName() {
  try {
    const [rows] = await query(
      `SELECT setting_value FROM app_settings WHERE setting_key = 'restaurant_name' LIMIT 1`
    );
    return rows?.[0]?.setting_value?.trim() || "Mi Restaurante";
  } catch (_) {
    return "Mi Restaurante";
  }
}

function getPublicBaseUrl(req) {
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https")
    .split(",")[0]
    .trim();
  const host = String(req.headers["x-forwarded-host"] || req.get("host") || "localhost:3000")
    .split(",")[0]
    .trim();
  return `${proto}://${host}`;
}

function psEncoded(script) {
  const compact = String(script)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
  return Buffer.from(compact, "utf16le").toString("base64");
}

function buildWindowsLauncherBat(restaurantName) {
  const safeTitle = String(restaurantName || "SamaPos").replace(/[&|<>^%"()]/g, "");

  const psElevate = psEncoded(`
Start-Process -FilePath $env:SELF_PATH -Verb RunAs
`);

  const psMenuStatus = psEncoded(`
$task = Get-ScheduledTask -TaskName $env:TASK_NAME -ErrorAction SilentlyContinue
$p = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*agent.js*' }
$stPath = Join-Path $env:INSTALL_DIR 'status.json'
if (-not (Test-Path $stPath)) { $stPath = Join-Path $env:SRC_DIR 'status.json' }
if ($p) {
  if (Test-Path $stPath) {
    try {
      $st = Get-Content $stPath -Raw | ConvertFrom-Json
      if ($st.connected) {
        Write-Host '  Estado puente:       [CONECTADO AL VPS] - Corriendo en segundo plano' -ForegroundColor Green
      } else {
        Write-Host ('  Estado puente:       [REINTENTANDO] ' + $st.lastError) -ForegroundColor Yellow
      }
    } catch {
      Write-Host '  Estado puente:       [CORRIENDO...]' -ForegroundColor Yellow
    }
  } else {
    Write-Host '  Estado puente:       [CORRIENDO...]' -ForegroundColor Yellow
  }
} else {
  Write-Host '  Estado puente:       [DETENIDO]' -ForegroundColor Red
}
if ($task) {
  Write-Host '  Auto-inicio Windows: [ACTIVO - Permanente al encender la PC]' -ForegroundColor Cyan
} else {
  Write-Host '  Auto-inicio Windows: [NO INSTALADO]' -ForegroundColor DarkGray
}
`);

  const psLivePreview = psEncoded(`
$src = $env:SRC_DIR.TrimEnd('\\')
Stop-ScheduledTask -TaskName $env:TASK_NAME -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process | Where-Object {
  $_.ProcessId -ne $PID -and $_.Name -eq 'node.exe' -and $_.CommandLine -like '*agent.js*'
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 400

$nodeExe = (Get-Command node).Source
$agentJs = Join-Path $src 'agent.js'
$logFile = Join-Path $src 'agent.log'
if (Test-Path $logFile) { Remove-Item $logFile -Force -ErrorAction SilentlyContinue }

$proc = Start-Process -FilePath $nodeExe -ArgumentList ('"' + $agentJs + '" --log') -WorkingDirectory $src -WindowStyle Hidden -PassThru

Write-Host ''
Write-Host '--------------------------------------------------------' -ForegroundColor Cyan
Write-Host '  Cuando veas [CONECTADO] y hayas probado una impresion:' -ForegroundColor Cyan
Write-Host '    [ENTER] = OCULTAR y dejar permanente en Windows' -ForegroundColor Green
Write-Host '    [ESC]   = Cancelar y volver al menu' -ForegroundColor Yellow
Write-Host '--------------------------------------------------------' -ForegroundColor Cyan
Write-Host ''

$seen = 0
$decision = 0
while (-not $proc.HasExited) {
  if (Test-Path $logFile) {
    $lines = @(Get-Content $logFile -ErrorAction SilentlyContinue)
    if ($lines.Count -gt $seen) {
      for ($i = $seen; $i -lt $lines.Count; $i++) {
        $ln = $lines[$i]
        if ($ln -match '\\[CONECTADO\\]|\\[OK\\]') { Write-Host $ln -ForegroundColor Green }
        elseif ($ln -match '\\[IMPRIMIENDO\\]') { Write-Host $ln -ForegroundColor Cyan }
        elseif ($ln -match '\\[ERROR\\]') { Write-Host $ln -ForegroundColor Red }
        else { Write-Host $ln }
      }
      $seen = $lines.Count
    }
  }
  if ([Console]::KeyAvailable) {
    $k = [Console]::ReadKey($true)
    if ($k.Key -eq 'Enter') { $decision = 0; break }
    if ($k.Key -eq 'Escape') { $decision = 2; break }
  }
  Start-Sleep -Milliseconds 150
}
try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}
exit $decision
`);

  const psInstallSetup = psEncoded(`
$ErrorActionPreference = 'Stop'
$src = $env:SRC_DIR.TrimEnd('\\')
$dst = $env:INSTALL_DIR
$taskName = $env:TASK_NAME

Write-Host '[1/4] Preparando carpeta protegida del sistema...' -ForegroundColor Gray
Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process | Where-Object {
  $_.ProcessId -ne $PID -and $_.Name -eq 'node.exe' -and $_.CommandLine -like '*agent.js*'
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

$oldLnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'SamaPos-Impresora.lnk'
if (Test-Path $oldLnk) { Remove-Item $oldLnk -Force -ErrorAction SilentlyContinue }

New-Item -ItemType Directory -Path $dst -Force | Out-Null
if ($src -ne $dst) {
  Copy-Item (Join-Path $src 'agent.js') (Join-Path $dst 'agent.js') -Force
  Copy-Item (Join-Path $src 'config.json') (Join-Path $dst 'config.json') -Force
  Copy-Item $env:SELF_PATH (Join-Path $dst 'Administrar.bat') -Force
}

$stFile = Join-Path $dst 'status.json'
if (Test-Path $stFile) { Remove-Item $stFile -Force -ErrorAction SilentlyContinue }

Write-Host '[2/4] Registrando auto-inicio permanente en Windows...' -ForegroundColor Gray
$nodeExe = (Get-Command node).Source
$agentDst = Join-Path $dst 'agent.js'
$action = New-ScheduledTaskAction -Execute $nodeExe -Argument ('"' + $agentDst + '" --log') -WorkingDirectory $dst
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Puente de impresion local SamaPos (VPS a LAN)' -Force | Out-Null

Write-Host '[3/4] Iniciando puente oculto en segundo plano...' -ForegroundColor Gray
Start-ScheduledTask -TaskName $taskName
`);

  const psInstallVerify = psEncoded(`
$dst = $env:INSTALL_DIR
$stFile = Join-Path $dst 'status.json'

Write-Host '[4/4] Verificando conexion real desde segundo plano...' -ForegroundColor Gray
$ok = $false
$st = $null
for ($w = 0; $w -lt 16; $w++) {
  Start-Sleep -Milliseconds 500
  if (Test-Path $stFile) {
    try {
      $st = Get-Content $stFile -Raw | ConvertFrom-Json
      if ($st.connected) { $ok = $true; break }
    } catch {}
  }
}

Write-Host ''
if ($ok) {
  Write-Host '========================================================' -ForegroundColor Green
  Write-Host '  [OK] INSTALADO Y CONECTADO EN SEGUNDO PLANO!' -ForegroundColor Green
  Write-Host ('  Restaurante:       ' + $st.restaurantName) -ForegroundColor Green
  Write-Host ('  VPS:               ' + $st.serverUrl) -ForegroundColor Green
  Write-Host ('  Carpeta protegida: ' + $dst) -ForegroundColor Green
  Write-Host '  Auto-inicio:       ACTIVO al encender Windows' -ForegroundColor Green
  Write-Host '  Ventana visible:   NINGUNA (100% invisible)' -ForegroundColor Green
  Write-Host '========================================================' -ForegroundColor Green
  Write-Host ''
  Write-Host '  Ya puedes cerrar esta ventana y BORRAR el ZIP de Descargas.' -ForegroundColor Cyan
  Write-Host ('  Para administrarlo despues abre: ' + (Join-Path $dst 'Administrar.bat')) -ForegroundColor Gray
} else {
  Write-Host '[!] Se instalo el servicio pero aun no confirmo conexion.' -ForegroundColor Yellow
  $lg = Join-Path $dst 'agent.log'
  if (Test-Path $lg) {
    Write-Host '--- Ultimas lineas de agent.log ---' -ForegroundColor Yellow
    Get-Content $lg -Tail 12
  }
}
`);

  const psRestart = psEncoded(`
Stop-ScheduledTask -TaskName $env:TASK_NAME -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process | Where-Object {
  $_.ProcessId -ne $PID -and $_.Name -eq 'node.exe' -and $_.CommandLine -like '*agent.js*'
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$stFile = Join-Path $env:INSTALL_DIR 'status.json'
if (Test-Path $stFile) { Remove-Item $stFile -Force -ErrorAction SilentlyContinue }
Start-ScheduledTask -TaskName $env:TASK_NAME -ErrorAction SilentlyContinue
$ok = $false
for ($w = 0; $w -lt 12; $w++) {
  Start-Sleep -Milliseconds 500
  if (Test-Path $stFile) {
    try {
      $st = Get-Content $stFile -Raw | ConvertFrom-Json
      if ($st.connected) { $ok = $true; break }
    } catch {}
  }
}
if ($ok) {
  Write-Host '[OK] Puente reiniciado y CONECTADO AL VPS!' -ForegroundColor Green
} else {
  Write-Host '[!] No se detecto tarea instalada o aun esta conectando. Usa la opcion 1.' -ForegroundColor Yellow
}
`);

  const psUninstall = psEncoded(`
Stop-ScheduledTask -TaskName $env:TASK_NAME -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $env:TASK_NAME -Confirm:$false -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process | Where-Object {
  $_.ProcessId -ne $PID -and $_.Name -eq 'node.exe' -and $_.CommandLine -like '*agent.js*'
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$oldLnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'SamaPos-Impresora.lnk'
if (Test-Path $oldLnk) { Remove-Item $oldLnk -Force -ErrorAction SilentlyContinue }
$stFile = Join-Path $env:INSTALL_DIR 'status.json'
if (Test-Path $stFile) { Remove-Item $stFile -Force -ErrorAction SilentlyContinue }
Write-Host '[OK] Puente detenido y auto-inicio desactivado.' -ForegroundColor Green
`);

  return [
    "@echo off",
    "chcp 65001 >nul",
    `title SamaPos Impresora - ${safeTitle}`,
    "set \"SRC_DIR=%~dp0\"",
    "set \"INSTALL_DIR=C:\\ProgramData\\SamaPos-Impresora\"",
    "set \"TASK_NAME=SamaPos-Puente-Impresion\"",
    "set \"SELF_PATH=%~f0\"",
    "cd /d \"%SRC_DIR%\"",
    "",
    "if \"%~1\"==\"--no-uac\" goto skip_uac",
    "net session >nul 2>&1",
    "if errorlevel 1 goto elevate",
    ":skip_uac",
    "",
    "where node >nul 2>&1",
    "if errorlevel 1 goto no_node",
    "goto menu",
    "",
    ":elevate",
    "echo Solicitando permiso de Administrador para configurar inicio permanente en Windows...",
    `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${psElevate}`,
    "exit /b 0",
    "",
    ":no_node",
    "cls",
    "color 0C",
    "echo ========================================================",
    "echo   SAMAPOS - PUENTE DE IMPRESION LOCAL",
    "echo ========================================================",
    "echo.",
    "echo   [!] Falta Node.js en esta computadora - se instala 1 sola vez.",
    "echo   Descargalo gratis desde: https://nodejs.org  version LTS",
    "echo.",
    "set \"OPENNODE=S\"",
    "set /p OPENNODE=Quieres abrir la pagina de descarga ahora? [S/N]: ",
    "if /I \"%OPENNODE%\"==\"S\" start https://nodejs.org/",
    "echo.",
    "echo Despues de instalar Node.js, vuelve a abrir este archivo.",
    "pause",
    "exit /b 1",
    "",
    ":menu",
    "cls",
    "color 07",
    "echo ========================================================",
    `echo   SAMAPOS - PUENTE DE IMPRESION - ${safeTitle}`,
    "echo ========================================================",
    "echo.",
    `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${psMenuStatus}`,
    "echo.",
    "echo   [1] Ver conexion en vivo y dejar permanente oculto - Recomendado",
    "echo   [2] Probar conexion rapida con el VPS",
    "echo   [3] Ver registro de impresiones - agent.log",
    "echo   [4] Reiniciar puente en segundo plano",
    "echo   [5] Detener y desinstalar completamente",
    "echo   [6] Salir",
    "echo.",
    "set \"OPT=1\"",
    "set /p OPT=Elige una opcion [1]: ",
    "if \"%OPT%\"==\"1\" goto guided_install",
    "if \"%OPT%\"==\"2\" goto check_only",
    "if \"%OPT%\"==\"3\" goto show_log",
    "if \"%OPT%\"==\"4\" goto restart_task",
    "if \"%OPT%\"==\"5\" goto uninstall_all",
    "if \"%OPT%\"==\"6\" exit /b 0",
    "goto menu",
    "",
    ":check_only",
    "cls",
    "echo ========================================================",
    "echo   PRUEBA DE CONEXION CON EL VPS",
    "echo ========================================================",
    "echo.",
    "if exist \"%SRC_DIR%agent.js\" goto check_src",
    "node \"%INSTALL_DIR%\\agent.js\" --check",
    "goto check_done",
    ":check_src",
    "node \"%SRC_DIR%agent.js\" --check",
    ":check_done",
    "echo.",
    "pause",
    "goto menu",
    "",
    ":show_log",
    "cls",
    "echo ========================================================",
    "echo   ULTIMO REGISTRO DEL PUENTE - agent.log",
    "echo ========================================================",
    "echo.",
    "if exist \"%INSTALL_DIR%\\agent.log\" goto show_installed_log",
    "if exist \"%SRC_DIR%agent.log\" goto show_src_log",
    "echo Aun no existe agent.log. Ejecuta la opcion 1 primero.",
    "echo.",
    "pause",
    "goto menu",
    ":show_installed_log",
    "powershell -NoProfile -Command \"Get-Content (Join-Path $env:INSTALL_DIR 'agent.log') -Tail 35\"",
    "echo.",
    "pause",
    "goto menu",
    ":show_src_log",
    "powershell -NoProfile -Command \"Get-Content (Join-Path $env:SRC_DIR 'agent.log') -Tail 35\"",
    "echo.",
    "pause",
    "goto menu",
    "",
    ":guided_install",
    "cls",
    "echo ========================================================",
    "echo   PASO 1 DE 2 - PRUEBA EN VIVO ANTES DE OCULTAR",
    "echo ========================================================",
    "echo.",
    "node \"%SRC_DIR%agent.js\" --check",
    "if errorlevel 1 goto check_failed",
    "echo.",
    "echo Iniciando conexion en vivo...",
    `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${psLivePreview}`,
    "if \"%ERRORLEVEL%\"==\"2\" goto menu",
    "",
    ":finish_permanent",
    "cls",
    "echo ========================================================",
    "echo   PASO 2 DE 2 - INSTALANDO EN SEGUNDO PLANO PERMANENTE",
    "echo ========================================================",
    "echo.",
    `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${psInstallSetup}`,
    "if errorlevel 1 goto install_failed",
    `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${psInstallVerify}`,
    "echo.",
    "pause",
    "goto menu",
    "",
    ":install_failed",
    "color 0C",
    "echo.",
    "echo [!] No se pudo completar la instalacion permanente.",
    "echo     Asegurate de aceptar el permiso de Administrador.",
    "echo.",
    "pause",
    "goto menu",
    "",
    ":check_failed",
    "color 0C",
    "echo.",
    "echo [!] No se pudo verificar la conexion con el VPS.",
    "echo     Revisa tu internet o descarga de nuevo el ZIP desde el POS.",
    "echo.",
    "pause",
    "goto menu",
    "",
    ":restart_task",
    "cls",
    "echo Reiniciando puente de impresion en segundo plano...",
    `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${psRestart}`,
    "echo.",
    "pause",
    "goto menu",
    "",
    ":uninstall_all",
    "cls",
    "echo Deteniendo puente y desinstalando auto-inicio permanente...",
    `powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${psUninstall}`,
    "echo.",
    "pause",
    "goto menu",
    "",
  ].join("\r\n");
}

function buildWindowsZip({ serverUrl, secret, restaurantName }) {
  const safeFolder =
    "SamaPos-Impresora-" +
    String(restaurantName || "POS")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 28);

  const configJson = JSON.stringify(
    {
      serverUrl,
      agentSecret: secret,
      agentName: `Caja Windows (${restaurantName})`,
      restaurantName,
    },
    null,
    2
  );

  const agentSource = getAgentSourceCode();
  const launcherBat = buildWindowsLauncherBat(restaurantName);

  return {
    filename: `${safeFolder}.zip`,
    buffer: createZipBuffer([
      { name: `${safeFolder}/SamaPos-Impresora.bat`, data: launcherBat },
      { name: `${safeFolder}/agent.js`, data: agentSource },
      { name: `${safeFolder}/config.json`, data: configJson + "\n" },
    ]),
  };
}

function buildUnixInstallScript({ serverUrl, secret, restaurantName, mode = "unix" }) {
  const safeName = String(restaurantName || "SamaPos").replace(/["$`\\]/g, "");
  const isTermux = mode === "termux";

  if (isTermux) {
    return [
      "#!/usr/bin/env bash",
      "set -e",
      'echo "===================================================="',
      `echo "  SamaPos Puente de Impresion (Android / Termux)"`,
      `echo "  Restaurante: ${safeName}"`,
      'echo "===================================================="',
      "",
      "if ! command -v node >/dev/null 2>&1; then",
      '  echo "[1/3] Instalando Node.js en Termux..."',
      "  pkg update -y && pkg install -y nodejs",
      "fi",
      "",
      'DIR="$HOME/samapos-impresora"',
      'mkdir -p "$DIR"',
      'echo "[2/3] Descargando puente preconfigurado..."',
      `curl -fsSL "${serverUrl}/api/print-agent/agent.js?secret=${encodeURIComponent(secret)}" -o "$DIR/agent.js"`,
      `cat > "$DIR/config.json" <<'EOF'`,
      JSON.stringify(
        {
          serverUrl,
          agentSecret: secret,
          agentName: `Android Termux (${safeName})`,
          restaurantName: safeName,
        },
        null,
        2
      ),
      "EOF",
      "",
      'if command -v termux-wake-lock >/dev/null 2>&1; then',
      "  termux-wake-lock || true",
      "fi",
      "",
      'echo "[3/3] Iniciando puente de impresion..."',
      'echo "Deja Termux abierto o en segundo plano. Ctrl+C para detener."',
      'exec node "$DIR/agent.js"',
      "",
    ].join("\n");
  }

  return [
    "#!/usr/bin/env bash",
    "set -e",
    'echo "===================================================="',
    `echo "  SamaPos Puente de Impresion (Linux / Raspberry Pi / Mac)"`,
    `echo "  Restaurante: ${safeName}"`,
    'echo "===================================================="',
    "",
    "if ! command -v node >/dev/null 2>&1; then",
    '  echo "[!] Node.js no esta instalado."',
    '  echo "    En Debian/Ubuntu/Raspberry Pi ejecuta: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs"',
    '  echo "    En macOS: brew install node"',
    "  exit 1",
    "fi",
    "",
    'DIR="$HOME/samapos-impresora"',
    'mkdir -p "$DIR"',
    'echo "[1/3] Descargando puente ligero (0 dependencias)..."',
    `curl -fsSL "${serverUrl}/api/print-agent/agent.js?secret=${encodeURIComponent(secret)}" -o "$DIR/agent.js"`,
    "",
    'echo "[2/3] Guardando configuracion del restaurante..."',
    `cat > "$DIR/config.json" <<'EOF'`,
    JSON.stringify(
      {
        serverUrl,
        agentSecret: secret,
        agentName: `Equipo Local (${safeName})`,
        restaurantName: safeName,
      },
      null,
      2
    ),
    "EOF",
    "",
    'if command -v systemctl >/dev/null 2>&1 && [ "$(id -u)" -eq 0 ]; then',
    '  echo "[3/3] Instalando servicio automatico systemd..."',
    '  NODE_BIN="$(command -v node)"',
    '  cat > /etc/systemd/system/samapos-impresora.service <<UNIT',
    "[Unit]",
    `Description=SamaPos Puente de Impresion (${safeName})`,
    "After=network-online.target",
    "Wants=network-online.target",
    "",
    "[Service]",
    "Type=simple",
    'WorkingDirectory=$DIR',
    'ExecStart=$NODE_BIN $DIR/agent.js',
    "Restart=always",
    "RestartSec=5",
    "",
    "[Install]",
    "WantedBy=multi-user.target",
    "UNIT",
    "  sed -i \"s|\\$DIR|$DIR|g; s|\\$NODE_BIN|$NODE_BIN|g\" /etc/systemd/system/samapos-impresora.service",
    "  systemctl daemon-reload",
    "  systemctl enable --now samapos-impresora.service",
    '  echo "[OK] Servicio instalado y corriendo! Revisa Configuracion > Impresoras en el POS."',
    "else",
    '  echo "[3/3] Iniciando puente en segundo plano..."',
    '  pkill -f "$DIR/agent.js" >/dev/null 2>&1 || true',
    '  nohup node "$DIR/agent.js" > "$DIR/agent.log" 2>&1 &',
    "  sleep 1",
    '  echo "[OK] Puente iniciado! Log en: $DIR/agent.log"',
    '  echo "     (Para instalarlo como servicio automatico en Linux, corre el mismo comando con sudo bash)"',
    "fi",
    "",
  ].join("\n");
}

module.exports = {
  getAgentSecret,
  regenerateAgentSecret,
  validateSecret,
  validateSecretAsync,
  hasConnectedAgents,
  getConnectedAgentsList,
  getStatus,
  registerSseAgent,
  registerAgent,
  unregisterAgent,
  getPendingJobs,
  dispatchPendingJobsToAgent,
  dispatchPendingJobsToSocket,
  emitNewJob,
  ackJob,
  waitForJobAck,
  getAgentSourceCode,
  getRestaurantName,
  getPublicBaseUrl,
  buildWindowsZip,
  buildUnixInstallScript,
};
