// src/modules/auth/auth.controller.js
// Controlador HTTP para login, logout y refresco de sesión

const authService = require("./auth.service");
const { clientIp } = require("../../common/utils");

const authController = {
  async pinLogin(req, res) {
    const pin = req.body?.pin;
    const ip = clientIp(req);
    const userAgent = req.headers["user-agent"];

    const result = await authService.pinLogin({ pin, ip, userAgent });
    if (result.requires2FA) {
      return res.json({
        ok: true,
        requires2FA: true,
        challengeToken: result.challengeToken,
        userPreview: result.userPreview,
        message: result.message,
      });
    }

    res.json({
      ok: true,
      requires2FA: false,
      user: result.user,
      allowedModules: result.allowedModules,
      authToken: result.authToken,
      token: result.authToken,
    });
  },

  async verifyLogin2FA(req, res) {
    const ip = clientIp(req);
    const userAgent = req.headers["user-agent"];
    const result = await authService.verifyLogin2FA({
      challengeToken: req.body?.challengeToken,
      code: req.body?.code,
      ip,
      userAgent,
    });
    res.json({
      ok: true,
      user: result.user,
      allowedModules: result.allowedModules,
      authToken: result.authToken,
      token: result.authToken,
      usedBackupCode: result.usedBackupCode,
    });
  },

  async get2faStatus(req, res) {
    const status = await authService.get2faStatus(req.authUser.id);
    res.json({ ok: true, ...status });
  },

  async begin2faSetup(req, res) {
    const data = await authService.begin2faSetup(req.authUser.id);
    res.json({ ok: true, ...data });
  },

  async confirm2faSetup(req, res) {
    const data = await authService.confirm2faSetup(req.authUser.id, req.body?.code);
    res.json(data);
  },

  async disable2fa(req, res) {
    const data = await authService.disable2fa(req.authUser.id, req.body?.code);
    res.json(data);
  },

  async regenerate2faBackupCodes(req, res) {
    const data = await authService.regenerate2faBackupCodes(req.authUser.id, req.body?.code);
    res.json(data);
  },

  async logout(req, res) {
    const token = String(req.headers["x-auth-token"] || "").trim();
    const result = await authService.logout(token);
    res.json(result);
  },

  async refreshSession(req, res) {
    const token = String(req.headers["x-auth-token"] || "").trim();
    const ip = clientIp(req);
    const userAgent = req.headers["user-agent"];

    const result = await authService.refreshSession(token, { ip, userAgent });
    res.json({
      ok: true,
      user: result.user,
      permissions: result.permissions,
      expiresAt: result.expiresAt,
    });
  },
};

module.exports = authController;
