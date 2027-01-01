// tests/unit/totp.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const totp = require("../../src/common/totp");

test("TOTP 2FA & backup codes unit tests", async (t) => {
  await t.test("generates Base32 secret and verifies current & adjacent window codes", () => {
    const secret = totp.generateTotpSecret(20);
    assert.ok(secret.length >= 26);
    const now = 1735689600000;
    const code = totp.generateTotpCode(secret, now);
    assert.match(code, /^\d{6}$/);
    assert.equal(totp.verifyTotpCode(secret, code, 1, now), true);
    assert.equal(totp.verifyTotpCode(secret, totp.generateTotpCode(secret, now - 30000), 1, now), true);
    assert.equal(totp.verifyTotpCode(secret, totp.generateTotpCode(secret, now + 30000), 1, now), true);
    assert.equal(totp.verifyTotpCode(secret, totp.generateTotpCode(secret, now - 120000), 1, now), false);
  });

  await t.test("builds valid otpauth URI for Google Authenticator", () => {
    const secret = "JBSWY3DPEHPK3PXP";
    const uri = totp.buildOtpAuthUri({ secret, accountName: "Carlos", issuer: "SamaPos (Mi Rest)" });
    assert.ok(uri.startsWith("otpauth://totp/"));
    assert.ok(uri.includes("secret=JBSWY3DPEHPK3PXP"));
    assert.ok(uri.includes("digits=6"));
    assert.ok(uri.includes("period=30"));
  });

  await t.test("generates 8 one-time backup codes and prevents reuse", () => {
    const { plainCodes, hashedCodes } = totp.generateBackupCodes(8);
    assert.equal(plainCodes.length, 8);
    assert.equal(hashedCodes.length, 8);

    const first = totp.consumeBackupCode(hashedCodes, plainCodes[0]);
    assert.equal(first.matched, true);
    assert.equal(first.remaining.length, 7);

    // Reutilizar el mismo código debe fallar
    const reuse = totp.consumeBackupCode(first.remaining, plainCodes[0]);
    assert.equal(reuse.matched, false);
    assert.equal(reuse.remaining.length, 7);
  });
});
