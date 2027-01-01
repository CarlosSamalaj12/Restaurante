#!/usr/bin/env node
/**
 * bin/reset-superadmin-2fa.js
 * Comando de emergencia en el VPS para desactivar/reiniciar Google Authenticator (2FA)
 * del Superadmin si se perdió o cambió el teléfono celular.
 *
 * Uso en VPS:
 *   npm run superadmin:reset-2fa
 */

require("dotenv").config();
const { query, closePool } = require("../src/common/db");

(async () => {
  try {
    const [res] = await query(
      `UPDATE staff_users
       SET totp_secret = NULL,
           totp_enabled = 0,
           totp_backup_codes = NULL,
           totp_enrolled_at = NULL
       WHERE role = 'superadmin'`
    );
    console.log("");
    console.log("================================================================");
    console.log(`  [OK] 2FA (Google Authenticator) reiniciado en ${res?.affectedRows || 0} usuario(s) Superadmin.`);
    console.log("  Si tenias SUPERADMIN_TOTP_SECRET en .env, recuerda quitarlo o rotarlo.");
    console.log("  Ahora puedes entrar con tu PIN y volver a vincular tu nuevo telefono.");
    console.log("================================================================");
    console.log("");
  } catch (err) {
    console.error("[ERROR] No se pudo reiniciar 2FA:", err.message);
    process.exitCode = 1;
  } finally {
    try {
      if (typeof closePool === "function") await closePool();
    } catch (_) {}
    process.exit();
  }
})();
