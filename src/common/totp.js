// src/common/totp.js
// Implementación RFC 6238 (TOTP - Google Authenticator / Authy) con 0 dependencias externas
// + códigos de respaldo de 1 solo uso y soporte de secreto maestro opcional en .env

const crypto = require("node:crypto");

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(base32Str) {
  const clean = String(base32Str || "")
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpSecret(numBytes = 20) {
  return base32Encode(crypto.randomBytes(numBytes));
}

function generateTotpCode(secret, timeMs = Date.now(), stepSeconds = 30, digits = 6) {
  const key = base32Decode(secret);
  if (!key.length) return null;

  const counter = Math.floor(timeMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, "0");
}

function safeEqualStrings(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyTotpCode(secret, inputCode, window = 1, timeMs = Date.now(), stepSeconds = 30) {
  const cleanCode = String(inputCode || "").replace(/[\s-]/g, "").trim();
  if (!/^\d{6}$/.test(cleanCode)) return false;
  if (!secret || base32Decode(secret).length < 10) return false;

  for (let offset = -window; offset <= window; offset++) {
    const candidate = generateTotpCode(secret, timeMs + offset * stepSeconds * 1000, stepSeconds, 6);
    if (candidate && safeEqualStrings(candidate, cleanCode)) {
      return true;
    }
  }
  return false;
}

function buildOtpAuthUri({ secret, accountName = "Superadmin", issuer = "SamaPos" }) {
  const cleanIssuer = String(issuer || "SamaPos").replace(/:/g, "").trim() || "SamaPos";
  const cleanAccount = String(accountName || "Superadmin").replace(/:/g, "").trim() || "Superadmin";
  const label = `${encodeURIComponent(cleanIssuer)}:${encodeURIComponent(cleanAccount)}`;
  const params = new URLSearchParams({
    secret: String(secret).toUpperCase().replace(/[^A-Z2-7]/g, ""),
    issuer: cleanIssuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ───────── Códigos de respaldo de 1 solo uso (8 códigos) ─────────
const RECOVERY_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Sin 0/O/1/I para evitar confusiones

function hashRecoveryCode(code) {
  const normalized = String(code || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (!normalized) return "";
  return crypto.createHash("sha256").update(`samapos-backup:${normalized}`).digest("hex");
}

function generateBackupCodes(count = 8) {
  const plainCodes = [];
  const hashedCodes = [];
  for (let i = 0; i < count; i++) {
    let partA = "";
    let partB = "";
    const rnd = crypto.randomBytes(8);
    for (let j = 0; j < 4; j++) {
      partA += RECOVERY_CHARS[rnd[j] % RECOVERY_CHARS.length];
      partB += RECOVERY_CHARS[rnd[j + 4] % RECOVERY_CHARS.length];
    }
    const plain = `${partA}-${partB}`;
    plainCodes.push(plain);
    hashedCodes.push(hashRecoveryCode(plain));
  }
  return { plainCodes, hashedCodes };
}

function consumeBackupCode(hashedCodes, inputCode) {
  if (!Array.isArray(hashedCodes) || !hashedCodes.length) {
    return { matched: false, remaining: hashedCodes || [] };
  }
  const candidateHash = hashRecoveryCode(inputCode);
  if (!candidateHash) return { matched: false, remaining: hashedCodes };

  const idx = hashedCodes.findIndex((h) => safeEqualStrings(h, candidateHash));
  if (idx === -1) return { matched: false, remaining: hashedCodes };

  const remaining = hashedCodes.filter((_, i) => i !== idx);
  return { matched: true, remaining };
}

function getEnvMasterTotpSecret() {
  const raw = String(process.env.SUPERADMIN_TOTP_SECRET || "")
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, "");
  return raw.length >= 16 ? raw : null;
}

module.exports = {
  base32Encode,
  base32Decode,
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  buildOtpAuthUri,
  hashRecoveryCode,
  generateBackupCodes,
  consumeBackupCode,
  getEnvMasterTotpSecret,
};
