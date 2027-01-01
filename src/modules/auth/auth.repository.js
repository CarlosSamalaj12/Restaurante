// src/modules/auth/auth.repository.js
// Consultas SQL puras a MariaDB para autenticación, roles y sesiones

const { query } = require("../../common/db");
const { hashPin } = require("../../common/pinHash");

const authRepository = {
  async findUserByPin(pin) {
    const hashed = hashPin(pin);
    if (!hashed) return null;
    const [rows] = await query(
      `SELECT su.id, su.full_name, su.role, su.operation_center_id,
              COALESCE(r.default_view, 'dashboard') AS default_view
       FROM staff_users su
       LEFT JOIN user_roles ur ON ur.user_id = su.id
       LEFT JOIN roles r ON r.id = ur.role_id OR r.slug = su.role
       WHERE su.pin_code = ?
       ORDER BY r.id DESC
       LIMIT 1`,
      [hashed]
    );
    return rows[0] || null;
  },

  async findUserById(id) {
    const [rows] = await query(
      `SELECT su.id, su.full_name, su.role, su.operation_center_id,
              COALESCE(r.default_view, 'dashboard') AS default_view
       FROM staff_users su
       LEFT JOIN user_roles ur ON ur.user_id = su.id
       LEFT JOIN roles r ON r.id = ur.role_id OR r.slug = su.role
       WHERE su.id = ?
       ORDER BY r.id DESC
       LIMIT 1`,
      [Number(id)]
    );
    return rows[0] || null;
  },

  async insertSession({ token, userId, role, permissionsJson, expiresAt, ip, userAgent }) {
    await query(
      `INSERT INTO auth_sessions (token, user_id, role, permissions_json, expires_at, created_at, ip_address, user_agent)
       VALUES (?, ?, ?, ?, FROM_UNIXTIME(?/1000), NOW(), ?, ?)
       ON DUPLICATE KEY UPDATE
         role = VALUES(role),
         permissions_json = VALUES(permissions_json),
         expires_at = VALUES(expires_at),
         last_seen_at = NOW()`,
      [
        token,
        userId,
        role,
        permissionsJson,
        expiresAt,
        String(ip || null).slice(0, 45) || null,
        String(userAgent || null).slice(0, 255) || null,
      ]
    );
  },

  async findSessionByToken(token) {
    const [rows] = await query(
      `SELECT user_id, role, permissions_json,
              UNIX_TIMESTAMP(expires_at)*1000 AS expires_ms,
              UNIX_TIMESTAMP(COALESCE(last_seen_at, created_at))*1000 AS last_seen_ms
       FROM auth_sessions WHERE token = ? LIMIT 1`,
      [token]
    );
    return rows[0] || null;
  },

  async touchSessionLastSeen(token) {
    await query("UPDATE auth_sessions SET last_seen_at = NOW() WHERE token = ?", [token]);
  },

  async deleteSessionByToken(token) {
    await query("DELETE FROM auth_sessions WHERE token = ?", [token]);
  },

  async deleteExpiredSessions() {
    return query("DELETE FROM auth_sessions WHERE expires_at < NOW()");
  },

  async getUserPermissions(userId) {
    const [rows] = await query(
      `SELECT DISTINCT p.slug
       FROM permissions p
       INNER JOIN role_permissions rp ON rp.permission_id = p.id
       INNER JOIN user_roles ur ON ur.role_id = rp.role_id
       WHERE ur.user_id = ?
       ORDER BY p.slug`,
      [Number(userId)]
    );
    return rows.map((r) => String(r.slug));
  },

  async getActiveModules() {
    const [rows] = await query(
      `SELECT code, label, is_active, sort_order
       FROM app_modules
       WHERE is_active = 1
       ORDER BY sort_order, code`
    );
    return rows;
  },

  async getUserEnabledModuleCodes(userId) {
    const [rows] = await query(
      `SELECT module_code, is_enabled
       FROM user_module_permissions
       WHERE user_id = ?`,
      [Number(userId)]
    );
    return rows;
  },

  async getDeviceEnabledModuleCodes(ip) {
    const [rows] = await query(
      `SELECT module_code, is_enabled
       FROM terminal_module_bindings
       WHERE ip_address = ?`,
      [String(ip || "").trim()]
    );
    return rows;
  },

  // ───────── 2FA TOTP (Superadmin) ─────────
  async getUser2faRow(userId) {
    try {
      const [rows] = await query(
        `SELECT id, full_name, role, totp_secret, totp_enabled, totp_backup_codes, totp_enrolled_at
         FROM staff_users WHERE id = ? LIMIT 1`,
        [Number(userId)]
      );
      return rows[0] || null;
    } catch (_) {
      return null;
    }
  },

  async enableUser2fa(userId, secret, hashedBackupCodes) {
    await query(
      `UPDATE staff_users
       SET totp_secret = ?,
           totp_enabled = 1,
           totp_backup_codes = ?,
           totp_enrolled_at = NOW()
       WHERE id = ?`,
      [secret, JSON.stringify(hashedBackupCodes || []), Number(userId)]
    );
  },

  async updateUserBackupCodes(userId, hashedBackupCodes) {
    await query(
      `UPDATE staff_users SET totp_backup_codes = ? WHERE id = ?`,
      [JSON.stringify(hashedBackupCodes || []), Number(userId)]
    );
  },

  async disableUser2fa(userId) {
    await query(
      `UPDATE staff_users
       SET totp_secret = NULL,
           totp_enabled = 0,
           totp_backup_codes = NULL,
           totp_enrolled_at = NULL
       WHERE id = ?`,
      [Number(userId)]
    );
  },

  async getRestaurantNameForIssuer() {
    try {
      const [rows] = await query(
        `SELECT setting_value FROM app_settings WHERE setting_key = 'restaurant_name' LIMIT 1`
      );
      return rows?.[0]?.setting_value?.trim() || "SamaPos";
    } catch (_) {
      return "SamaPos";
    }
  },
};

module.exports = authRepository;
