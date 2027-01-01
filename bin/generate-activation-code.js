#!/usr/bin/env node
/**
 * bin/generate-activation-code.js
 * Genera un código temporal de 1 solo uso (válido 10 min) para autorizar
 * la primera terminal (o cualquier equipo nuevo) sin escribir el PIN de Superadmin.
 *
 * Uso en VPS:
 *   npm run license:code
 *   npm run license:code -- --minutes=15 --note="Caja Principal"
 */

require("dotenv").config();
const crypto = require("node:crypto");
const { query, closePool } = require("../src/common/db");
const license = require("../src/license");

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode() {
  const rnd = crypto.randomBytes(8);
  let p1 = "";
  let p2 = "";
  for (let i = 0; i < 4; i++) {
    p1 += CHARS[rnd[i] % CHARS.length];
    p2 += CHARS[rnd[i + 4] % CHARS.length];
  }
  return `SP-${p1}-${p2}`;
}

function hashCode(code) {
  const norm = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(`samapos-act:${norm}`).digest("hex");
}

(async () => {
  try {
    const args = process.argv.slice(2);
    let minutes = 10;
    let note = "Generado por CLI en VPS";
    for (const a of args) {
      if (a.startsWith("--minutes=")) minutes = Math.max(1, Math.min(120, Number(a.split("=")[1]) || 10));
      if (a.startsWith("--note=")) note = a.slice(7).trim() || note;
    }

    await license.ensureLicenseTables();

    const plainCode = generateCode();
    const codeHash = hashCode(plainCode);
    const expiresAt = new Date(Date.now() + minutes * 60 * 1000);

    await query(
      `INSERT INTO license_activation_codes (code_hash, expires_at, note) VALUES (?, ?, ?)`,
      [codeHash, expiresAt, note]
    );

    console.log("");
    console.log("================================================================");
    console.log("  SAMAPOS - CODIGO DE ACTIVACION DE TERMINAL (1 SOLO USO)");
    console.log("================================================================");
    console.log("");
    console.log(`  CODIGO:    ${plainCode}`);
    console.log(`  VALIDEZ:   ${minutes} minutos (vence ${expiresAt.toLocaleTimeString()})`);
    console.log(`  NOTA:      ${note}`);
    console.log("");
    console.log("  En la pantalla bloqueada de la nueva PC:");
    console.log("  1. Haz clic en 'Autorizacion Superadmin' -> pestana 'Codigo VPS'");
    console.log("  2. Ingresa el nombre de la caja y pega este codigo.");
    console.log("  3. El codigo se invalida automaticamente al usarse.");
    console.log("================================================================");
    console.log("");
  } catch (err) {
    console.error("[ERROR] No se pudo generar el codigo de activacion:", err.message);
    process.exitCode = 1;
  } finally {
    try {
      if (typeof closePool === "function") await closePool();
    } catch (_) {}
    process.exit();
  }
})();
