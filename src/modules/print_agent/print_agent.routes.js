// src/modules/print_agent/print_agent.routes.js
// Endpoints HTTP y SSE para el Puente de Impresión Local (VPS <-> LAN)

const express = require("express");
const router = express.Router();
const printAgentService = require("./print_agent.service");
const authService = require("../auth/auth.service");

const requireAuth = authService.requireAuth();
const requireSuperadmin = authService.requireSuperadmin();

async function requireAgentSecret(req, res, next) {
  try {
    const secret =
      req.headers["x-print-agent-secret"] ||
      req.query.secret ||
      req.body?.secret;

    const valid = await printAgentService.validateSecretAsync(secret);
    if (!valid) {
      return res.status(401).json({
        ok: false,
        error: "No autorizado: clave del puente de impresión inválida o ausente",
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}

// 1. Estado general del Puente de Impresión (Público / Diagnóstico)
router.get("/status", (_req, res) => {
  res.json({
    ok: true,
    ...printAgentService.getStatus(),
  });
});

// 2. Stream SSE en tiempo real para el puente ligero (0 dependencias)
router.get("/stream", requireAgentSecret, (req, res, next) => {
  const meta = {
    agentId: req.query.agentId || req.headers["x-print-agent-id"],
    agentName: req.query.agentName || req.headers["x-print-agent-name"],
    platform: req.query.platform || req.headers["x-print-agent-platform"],
  };
  Promise.resolve(printAgentService.registerSseAgent(req, res, meta)).catch(next);
});

// 3. Obtener trabajos pendientes (Respaldo HTTP / reconexión)
router.get("/pending", requireAgentSecret, async (req, res, next) => {
  try {
    const limit = Number(req.query.limit) || 50;
    const pendingJobs = await printAgentService.getPendingJobs(limit);
    res.json({
      ok: true,
      count: pendingJobs.length,
      jobs: pendingJobs.map((j) => {
        let payload = null;
        try {
          payload = j.payload_json ? JSON.parse(j.payload_json) : null;
        } catch (_) {}
        return {
          jobId: j.id,
          jobType: j.job_type,
          printerTarget: j.printer_target,
          printerIp: j.printer_ip,
          printerPort: j.printer_port || 9100,
          rawBase64: payload?.rawBase64 || null,
          payloadData: payload,
          attempts: j.attempts,
          createdAt: j.created_at,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

// 4. Confirmar ejecución de un trabajo (ACK)
router.post("/ack", requireAgentSecret, async (req, res, next) => {
  try {
    const { jobId, status, errorMessage } = req.body || {};
    if (!jobId) {
      return res.status(400).json({ ok: false, error: "jobId es requerido" });
    }
    const result = await printAgentService.ackJob(jobId, status, errorMessage);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// 5. Servir el archivo único agent.js (usado por instaladores Linux/Mac/Termux)
router.get("/agent.js", requireAgentSecret, (_req, res, next) => {
  try {
    const code = printAgentService.getAgentSourceCode();
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(code);
  } catch (err) {
    next(err);
  }
});

// 6. Instalador 1-comando para Linux / Raspberry Pi / Mac / Android Termux
router.get("/install.sh", requireAgentSecret, async (req, res, next) => {
  try {
    const secret = await printAgentService.getAgentSecret();
    const serverUrl = printAgentService.getPublicBaseUrl(req);
    const restaurantName = await printAgentService.getRestaurantName();
    const mode = req.query.mode === "termux" ? "termux" : "unix";
    const script = printAgentService.buildUnixInstallScript({
      serverUrl,
      secret,
      restaurantName,
      mode,
    });
    res.setHeader("Content-Type", "text/x-shellscript; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(script);
  } catch (err) {
    next(err);
  }
});

// 7. Configuración y comandos listos para la UI (Solo Superadmin)
router.get("/setup", requireAuth, requireSuperadmin, async (req, res, next) => {
  try {
    const secret = await printAgentService.getAgentSecret();
    const serverUrl = printAgentService.getPublicBaseUrl(req);
    const restaurantName = await printAgentService.getRestaurantName();
    const encodedSecret = encodeURIComponent(secret);

    res.json({
      ok: true,
      serverUrl,
      restaurantName,
      secret,
      status: printAgentService.getStatus(),
      commands: {
        linux: `curl -fsSL "${serverUrl}/api/print-agent/install.sh?secret=${encodedSecret}" | sudo bash`,
        mac: `curl -fsSL "${serverUrl}/api/print-agent/install.sh?secret=${encodedSecret}" | bash`,
        termux: `curl -fsSL "${serverUrl}/api/print-agent/install.sh?mode=termux&secret=${encodedSecret}" | bash`,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 8. Regenerar clave única de este restaurante (Solo Superadmin)
router.post("/regenerate-secret", requireAuth, requireSuperadmin, async (req, res, next) => {
  try {
    const secret = await printAgentService.regenerateAgentSecret();
    const serverUrl = printAgentService.getPublicBaseUrl(req);
    const restaurantName = await printAgentService.getRestaurantName();
    const encodedSecret = encodeURIComponent(secret);

    res.json({
      ok: true,
      serverUrl,
      restaurantName,
      secret,
      status: printAgentService.getStatus(),
      commands: {
        linux: `curl -fsSL "${serverUrl}/api/print-agent/install.sh?secret=${encodedSecret}" | sudo bash`,
        mac: `curl -fsSL "${serverUrl}/api/print-agent/install.sh?secret=${encodedSecret}" | bash`,
        termux: `curl -fsSL "${serverUrl}/api/print-agent/install.sh?mode=termux&secret=${encodedSecret}" | bash`,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 9. Descarga directa del ZIP preconfigurado para Windows (Solo Superadmin)
router.get("/download/windows", requireAuth, requireSuperadmin, async (req, res, next) => {
  try {
    const secret = await printAgentService.getAgentSecret();
    const serverUrl = printAgentService.getPublicBaseUrl(req);
    const restaurantName = await printAgentService.getRestaurantName();

    const { filename, buffer } = printAgentService.buildWindowsZip({
      serverUrl,
      secret,
      restaurantName,
    });

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
