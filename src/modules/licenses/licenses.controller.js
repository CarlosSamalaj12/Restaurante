// src/modules/licenses/licenses.controller.js
// Controlador para licenciamiento y terminales autorizadas

const crypto = require("node:crypto");
const licenseService = require("../../license");
const authService = require("../auth/auth.service");
const authRepository = require("../auth/auth.repository");
const { query } = require("../../common/db");
const { BadRequestError, ForbiddenError, NotFoundError, TooManyRequestsError } = require("../../common/errors");
const { clientIp } = require("../../common/utils");

function hashActivationCode(code) {
  const norm = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(`samapos-act:${norm}`).digest("hex");
}

// Protección anti-fuerza bruta para PIN en adminSelfApprove (máx 5 intentos fallidos / 60s por IP)
const SELF_APPROVE_FAILS = new Map();
const SELF_APPROVE_WINDOW_MS = 60 * 1000;
const SELF_APPROVE_MAX_FAILS = 5;

function checkSelfApproveRateLimit(ip) {
  const now = Date.now();
  const list = (SELF_APPROVE_FAILS.get(ip) || []).filter((t) => now - t < SELF_APPROVE_WINDOW_MS);
  SELF_APPROVE_FAILS.set(ip, list);
  return list.length < SELF_APPROVE_MAX_FAILS;
}

function recordSelfApproveFail(ip) {
  const now = Date.now();
  const list = (SELF_APPROVE_FAILS.get(ip) || []).filter((t) => now - t < SELF_APPROVE_WINDOW_MS);
  list.push(now);
  SELF_APPROVE_FAILS.set(ip, list);
}

function clearSelfApproveFails(ip) {
  SELF_APPROVE_FAILS.delete(ip);
}

const licensesController = {
  enroll: licenseService.enroll,
  requestAccess: licenseService.requestAccess,
  heartbeat: licenseService.heartbeat,
  status: licenseService.status,

  listLicenses: licenseService.listLicenses,
  createLicense: licenseService.createLicense,
  revokeLicense: licenseService.revokeLicense,

  listTerminals: licenseService.listTerminals,
  getPendingCount: licenseService.getPendingCount,
  approveTerminal: licenseService.approveTerminal,
  rejectTerminal: licenseService.rejectTerminal,
  revokeTerminal: licenseService.revokeTerminal,
  replaceTerminal: licenseService.replaceTerminal,
  deleteTerminal: licenseService.deleteTerminal,
  purgeTerminals: licenseService.purgeTerminals,
  async updateTerminal(req, res) {
    const id = Number(req.params.id);
    if (!id) throw new BadRequestError("id inválido");
    const label = req.body?.label !== undefined ? String(req.body.label).trim().slice(0, 255) : null;
    const terminalType = req.body?.terminal_type ? String(req.body.terminal_type).trim() : null;
    if (terminalType && !["pos", "kds"].includes(terminalType)) {
      throw new BadRequestError("terminal_type debe ser 'pos' o 'kds'");
    }
    const updated = await licenseService.updateTerminal(id, { label, terminalType }, req.authUser?.id);
    if (!updated) throw new NotFoundError("Terminal no encontrada");
    res.json({ ok: true, terminal: updated });
  },
  getAuditLog: licenseService.getAuditLog,

  async adminSelfApprove(req, res) {
    const ip = clientIp(req);
    if (!checkSelfApproveRateLimit(ip)) {
      throw new TooManyRequestsError("Demasiados intentos fallidos de PIN. Espera 1 minuto antes de volver a intentar.");
    }

    const pin = String(req.body?.pin || "").trim();
    const serial = String(req.body?.serial || "").trim();
    const customLabel = String(req.body?.label || "").trim().slice(0, 255) || null;
    const hostname = String(req.body?.hostname || "").trim().slice(0, 255) || null;
    const osInfo = String(req.body?.os_info || "").trim().slice(0, 255) || null;
    const terminalType = ["pos", "kds"].includes(String(req.body?.terminal_type || "").trim())
      ? String(req.body.terminal_type).trim()
      : "pos";

    if (!/^\d{4,}$/.test(pin)) {
      throw new BadRequestError("PIN inválido (debe ser numérico, 4+ dígitos)");
    }
    if (!serial || !/^[0-9a-fA-F-]{8,64}$/.test(serial)) {
      throw new BadRequestError("Serial inválido");
    }

    // 1) Verificar que el PIN pertenezca exclusivamente a un Super Administrador
    const user = await authRepository.findUserByPin(pin);
    if (!user || String(user.role || "").toLowerCase() !== "superadmin") {
      recordSelfApproveFail(ip);
      throw new ForbiddenError("PIN incorrecto o no pertenece a un Super Administrador");
    }

    // 1.5) Si el Superadmin tiene 2FA activo (BD o .env), EXIGIR código Google Authenticator / respaldo
    const totpCfg = await authService.getEffective2faConfig(user.id);
    if (totpCfg.enabled) {
      const totpCode = String(req.body?.totpCode || "").trim();
      if (!totpCode) {
        return res.json({
          ok: false,
          requires2FA: true,
          message: "Ingresa también tu código de 6 dígitos de Google Authenticator para autorizar esta terminal.",
        });
      }
      const verify = await authService.verifySuperadminTotpForUser(user.id, totpCode);
      if (!verify.ok) {
        recordSelfApproveFail(ip);
        throw new ForbiddenError("Código de Google Authenticator inválido");
      }
    }
    clearSelfApproveFails(ip);

    // 2) Buscar licencia activa más reciente con cupo disponible
    const [licRows] = await query(
      `SELECT l.id, l.max_terminals,
              (SELECT COUNT(*) FROM licensed_terminals lt WHERE lt.license_id = l.id AND lt.status = 'active') AS active_count
       FROM licenses l
       WHERE l.status = 'active'
         AND (l.valid_until IS NULL OR l.valid_until > NOW())
       ORDER BY l.id DESC
       LIMIT 1`
    );
    if (!licRows.length) {
      throw new ForbiddenError("No hay licencias activas en el sistema para asociar a esta terminal.");
    }
    const lic = licRows[0];

    // 3) Buscar la terminal (o crearla si aún no estaba registrada en BD)
    const [termRows] = await query(
      `SELECT id, license_id, status, label FROM licensed_terminals WHERE serial = ? LIMIT 1`,
      [serial]
    );
    let terminal = termRows[0] || null;

    if (terminal && terminal.status === "active") {
      await query(
        `UPDATE licensed_terminals SET last_seen_at = NOW(), last_online_at = NOW(), ip_address = ? WHERE id = ?`,
        [ip, terminal.id]
      );
      const allowedModules = await authService.getAllowedModulesForContext(user, ip);
      const authToken = await authService.createAuthSession(user, {
        ip,
        userAgent: req.headers["user-agent"],
      });
      return res.json({ ok: true, alreadyActive: true, authToken, user, allowedModules });
    }

    if (Number(lic.max_terminals) > 0 && Number(lic.active_count) >= Number(lic.max_terminals)) {
      throw new ForbiddenError(`La licencia alcanzó su cupo máximo de terminales (${lic.active_count}/${lic.max_terminals}).`);
    }

    const licenseId = lic.id;

    if (!terminal) {
      const [ins] = await query(
        `INSERT INTO licensed_terminals
           (license_id, serial, hostname, ip_address, os_info, terminal_type, label, status, approved_at, approved_by_user_id, first_seen_at, last_seen_at, last_online_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NOW(), ?, NOW(), NOW(), NOW())`,
        [licenseId, serial, hostname, ip, osInfo, terminalType, customLabel || "Terminal Autorizada", user.id]
      );
      terminal = { id: ins.insertId, label: customLabel || "Terminal Autorizada" };
    } else {
      await query(
        `UPDATE licensed_terminals
         SET status = 'active',
             license_id = ?,
             approved_at = NOW(),
             approved_by_user_id = ?,
             label = COALESCE(?, label),
             hostname = COALESCE(?, hostname),
             os_info = COALESCE(?, os_info),
             ip_address = ?,
             last_seen_at = NOW(),
             last_online_at = NOW()
         WHERE id = ?`,
        [licenseId, user.id, customLabel, hostname, osInfo, ip, terminal.id]
      );
    }

    // 4) Registrar auditoría con acción consistente 'terminal.approve'
    await query(
      `INSERT INTO license_audit (actor_user_id, terminal_id, license_id, action, details)
       VALUES (?, ?, ?, 'terminal.approve', ?)`,
      [user.id, terminal.id, licenseId, JSON.stringify({ via: "admin-self-approve", ip })]
    );
    licenseService.emitLicenseEvent("license:terminal_updated", { action: "approve", terminalId: terminal.id });

    // 5) Iniciar sesión del superadmin
    const allowedModules = await authService.getAllowedModulesForContext(user, ip);
    const authToken = await authService.createAuthSession(user, {
      ip,
      userAgent: req.headers["user-agent"],
    });

    res.json({
      ok: true,
      message: "Terminal aprobada con éxito",
      authToken,
      user: {
        ...user,
        totpEnabled: totpCfg.enabled,
        idleTimeoutMs: 15 * 60 * 1000,
      },
      allowedModules,
    });
  },

  /**
   * POST /api/license/activate-with-code
   * Autoriza una terminal (ideal para la 1ª terminal de un restaurante nuevo)
   * usando un código temporal de 1 solo uso generado en el VPS con `npm run license:code`.
   * No inicia sesión como Superadmin (solo autoriza el equipo).
   */
  async activateWithCode(req, res) {
    const ip = clientIp(req);
    if (!checkSelfApproveRateLimit(ip)) {
      throw new TooManyRequestsError("Demasiados intentos fallidos. Espera 1 minuto antes de reintentar.");
    }

    const code = String(req.body?.code || "").trim();
    const serial = String(req.body?.serial || "").trim();
    const customLabel = String(req.body?.label || "").trim().slice(0, 255) || "Terminal Principal";
    const hostname = String(req.body?.hostname || "").trim().slice(0, 255) || null;
    const osInfo = String(req.body?.os_info || "").trim().slice(0, 255) || null;
    const terminalType = ["pos", "kds"].includes(String(req.body?.terminal_type || "").trim())
      ? String(req.body.terminal_type).trim()
      : "pos";

    if (!code || code.length < 6) {
      throw new BadRequestError("Código de activación inválido");
    }
    if (!serial || !/^[0-9a-fA-F-]{8,64}$/.test(serial)) {
      throw new BadRequestError("Serial inválido");
    }

    const codeHash = hashActivationCode(code);
    const [codeRows] = await query(
      `SELECT id, expires_at, used_at, note
       FROM license_activation_codes
       WHERE code_hash = ?
       LIMIT 1`,
      [codeHash]
    );
    const codeRow = codeRows[0];
    if (!codeRow || codeRow.used_at || new Date(codeRow.expires_at) < new Date()) {
      recordSelfApproveFail(ip);
      throw new ForbiddenError("Código de activación inválido, ya utilizado o vencido.");
    }
    clearSelfApproveFails(ip);

    // Buscar o crear licencia activa
    let [licRows] = await query(
      `SELECT l.id, l.max_terminals,
              (SELECT COUNT(*) FROM licensed_terminals lt WHERE lt.license_id = l.id AND lt.status = 'active') AS active_count
       FROM licenses l
       WHERE l.status = 'active' AND (l.valid_until IS NULL OR l.valid_until > NOW())
       ORDER BY l.id DESC LIMIT 1`
    );
    if (!licRows.length) {
      await query(
        `INSERT INTO licenses (tier, max_terminals, valid_from, valid_until, offline_grace_days, status, notes)
         VALUES ('standard', 0, NOW(), NULL, 7, 'active', 'Licencia inicial activada por código VPS')`
      );
      [licRows] = await query(
        `SELECT l.id, l.max_terminals, 0 AS active_count FROM licenses l WHERE l.status = 'active' ORDER BY l.id DESC LIMIT 1`
      );
    }
    const lic = licRows[0];
    if (Number(lic.max_terminals) > 0 && Number(lic.active_count) >= Number(lic.max_terminals)) {
      throw new ForbiddenError(`La licencia alcanzó su cupo máximo (${lic.active_count}/${lic.max_terminals}).`);
    }

    const [termRows] = await query(
      `SELECT id, status FROM licensed_terminals WHERE serial = ? LIMIT 1`,
      [serial]
    );
    let terminalId;
    if (termRows[0]) {
      terminalId = termRows[0].id;
      await query(
        `UPDATE licensed_terminals
         SET status = 'active', license_id = ?, label = COALESCE(?, label),
             hostname = COALESCE(?, hostname), os_info = COALESCE(?, os_info),
             terminal_type = ?, ip_address = ?, approved_at = NOW(), last_seen_at = NOW(), last_online_at = NOW()
         WHERE id = ?`,
        [lic.id, customLabel, hostname, osInfo, terminalType, ip, terminalId]
      );
    } else {
      const [ins] = await query(
        `INSERT INTO licensed_terminals
           (license_id, serial, hostname, ip_address, os_info, terminal_type, label, status, approved_at, first_seen_at, last_seen_at, last_online_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NOW(), NOW(), NOW(), NOW())`,
        [lic.id, serial, hostname, ip, osInfo, terminalType, customLabel]
      );
      terminalId = ins.insertId;
    }

    // Marcar código como consumido (1 solo uso)
    await query(
      `UPDATE license_activation_codes SET used_at = NOW(), used_by_terminal_id = ? WHERE id = ?`,
      [terminalId, codeRow.id]
    );

    await query(
      `INSERT INTO license_audit (terminal_id, license_id, action, details)
       VALUES (?, ?, 'terminal.approve', ?)`,
      [terminalId, lic.id, JSON.stringify({ via: "vps-activation-code", note: codeRow.note, ip })]
    );
    licenseService.emitLicenseEvent("license:terminal_updated", { action: "approve", terminalId });

    res.json({
      ok: true,
      status: "active",
      terminal_id: terminalId,
      message: "Terminal autorizada con éxito. Ya puedes iniciar sesión con tu PIN.",
    });
  },
};

module.exports = licensesController;
