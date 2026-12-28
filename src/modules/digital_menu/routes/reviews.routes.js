// src/modules/digital_menu/routes/reviews.routes.js
// Sub-enrutador para calificaciones y opiniones de comensales

const express = require("express");
const digitalMenuController = require("../digital_menu.controller");
const { ensureDigitalMenuEnabled } = require("../middleware/validateTableToken");

const router = express.Router();

// POST /public/reviews - Registra reseña de 1 a 5 estrellas para un platillo
router.post("/reviews", ensureDigitalMenuEnabled, digitalMenuController.createReview);

module.exports = router;
