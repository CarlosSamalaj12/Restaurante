// src/modules/auth/auth.routes.js
// Rutas de la API para autenticación

const express = require("express");
const router = express.Router();
const authController = require("./auth.controller");
const authService = require("./auth.service");
const asyncHandler = require("../../common/asyncHandler");

const requireSuperadmin = authService.requireSuperadmin();

router.post("/pin-login", asyncHandler(authController.pinLogin));
router.post("/verify-2fa", asyncHandler(authController.verifyLogin2FA));
router.post("/logout", asyncHandler(authController.logout));
router.post("/refresh-session", asyncHandler(authController.refreshSession));

// Administración 2FA (Google Authenticator) exclusiva de Superadmin
router.get("/2fa/status", requireSuperadmin, asyncHandler(authController.get2faStatus));
router.post("/2fa/setup", requireSuperadmin, asyncHandler(authController.begin2faSetup));
router.post("/2fa/confirm", requireSuperadmin, asyncHandler(authController.confirm2faSetup));
router.post("/2fa/disable", requireSuperadmin, asyncHandler(authController.disable2fa));
router.post("/2fa/backup-codes", requireSuperadmin, asyncHandler(authController.regenerate2faBackupCodes));

module.exports = router;
