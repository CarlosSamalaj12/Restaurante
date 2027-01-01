// src/modules/settings/staff/staff.routes.js
// Rutas Express para Personal, Roles, Permisos y Módulos

const express = require("express");
const staffController = require("./staff.controller");
const authService = require("../../auth/auth.service");

const requireAuth = authService.requireAuth();
const requireAdminOrSuperadmin = authService.requireAdminOrSuperadmin();
const requireSuperadmin = authService.requireSuperadmin();

const staffRouter = express.Router();
staffRouter.use(requireAuth);

// Módulos (user-modules permite admin solo para personal operativo; device-modules exclusivo superadmin)
staffRouter.post("/user-modules", requireAdminOrSuperadmin, staffController.updateUserModules);
staffRouter.post("/device-modules", requireSuperadmin, staffController.updateDeviceModules);

// Roles y Permisos (lectura permitida a admin para selector de rol; edición exclusiva Superadmin)
staffRouter.get("/roles", requireAdminOrSuperadmin, staffController.getRoles);
staffRouter.post("/roles", requireSuperadmin, staffController.createRole);
staffRouter.put("/roles/:roleId", requireSuperadmin, staffController.updateRole);
staffRouter.delete("/roles/:roleId", requireSuperadmin, staffController.deleteRole);
staffRouter.post("/roles/:roleId/permissions", requireSuperadmin, staffController.setRolePermissions);
staffRouter.post("/users/:userId/roles", requireAdminOrSuperadmin, staffController.setUserRoles);

// Usuarios del Sistema (Admin puede gestionar personal operativo; cuentas Superadmin blindadas en service)
staffRouter.post("/staff-users", requireAdminOrSuperadmin, staffController.createStaffUser);
staffRouter.put("/staff-users/:userId", requireAdminOrSuperadmin, staffController.updateStaffUser);
staffRouter.delete("/staff-users/:userId", requireAdminOrSuperadmin, staffController.deleteStaffUser);
staffRouter.post("/staff-users/:userId/center", requireAdminOrSuperadmin, staffController.setStaffUserCenter);

module.exports = staffRouter;
