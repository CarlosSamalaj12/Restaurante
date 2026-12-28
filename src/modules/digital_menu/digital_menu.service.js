// src/modules/digital_menu/digital_menu.service.js
// Lógica de negocio para Menú Digital, Sesiones de Comensal, Auto-Comandas y Generación QR

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
let sharp = null;
try {
  sharp = require("sharp");
} catch (e) {
  console.warn("sharp no disponible, subiendo imagen en formato original");
}
const digitalMenuRepository = require("./digital_menu.repository");
const { translateText } = require("./culinary_translator");
const ordersRepository = require("../orders/orders.repository");
const ordersService = require("../orders/orders.service");
const accountsRepository = require("../accounts/accounts.repository");
const accountsService = require("../accounts/accounts.service");
const tablesRepository = require("../tables/tables.repository");
const settingsRepository = require("../settings/settings.repository");
const { generateTableToken, generateRandomSalt } = require("./middleware/validateTableToken");
const { withTransaction } = require("../../common/db");
const { money } = require("../../common/utils");
const { BadRequestError, NotFoundError, ForbiddenError } = require("../../common/errors");
const { emitEvent } = require("../../common/sockets");

// ─── Memoria Caché de Alto Rendimiento para Menú Digital (< 5ms) ───
const publicMenuCache = new Map();
const CACHE_TTL_MS = 60 * 1000; // 60 segundos de TTL
const WAITER_CALL_COOLDOWN_MS = 45 * 1000; // 45s de cooldown por mesa
const waiterCallCooldowns = new Map();

function invalidateMenuCache(menuIdOrSlug = null) {
  if (!menuIdOrSlug) {
    publicMenuCache.clear();
  } else {
    for (const [key, val] of publicMenuCache.entries()) {
      if (val.menuId === Number(menuIdOrSlug) || key.includes(String(menuIdOrSlug))) {
        publicMenuCache.delete(key);
      }
    }
  }
}

const digitalMenuService = {
  invalidateMenuCache,
  // ─── Control de Módulo Premium (Exclusivo Superadmin) ───
  async isModuleEnabled() {
    return digitalMenuRepository.isModuleEnabled();
  },

  async toggleModuleEnabled(enabled, authUser) {
    const role = String(authUser?.role || "").toLowerCase();
    if (role !== "superadmin") {
      throw new ForbiddenError("Únicamente el Super Administrador puede activar o desactivar este módulo Premium.");
    }
    await digitalMenuRepository.setModuleEnabled(enabled);
    invalidateMenuCache();
    emitEvent("settings:module_digital_menu_toggled", { enabled });
    return { enabled };
  },

  // ─── Menú Público para Comensales (Ultra Optimizado con Caché) ───
  async getPublicMenu(slug, tableContext = null) {
    const cacheKey = String(slug || "default").toLowerCase();
    const now = Date.now();
    let cached = publicMenuCache.get(cacheKey);

    if (!cached || now - cached.timestamp > CACHE_TTL_MS) {
      let menu = null;
      if (slug === "default") {
        const menus = await digitalMenuRepository.getMenus(true);
        menu = menus[0] || null;
      } else {
        menu = await digitalMenuRepository.getMenuBySlug(slug);
      }

      if (!menu) throw new NotFoundError("Menú no encontrado o inactivo");
      if (!menu.is_active) throw new ForbiddenError("Este menú se encuentra temporalmente inactivo");

      const [categories, products, promotions] = await Promise.all([
        digitalMenuRepository.getMenuCategories(menu.id),
        digitalMenuRepository.getMenuProducts(menu.id),
        digitalMenuRepository.getPromotions(menu.id),
      ]);

      let logoUrl = menu.logo_url;
      if (!logoUrl) {
        try {
          logoUrl = await settingsRepository.getLogoUrl();
        } catch (_) {}
      }

      cached = {
        menuId: menu.id,
        timestamp: now,
        menuData: {
          id: menu.id,
          name: menu.name,
          slug: menu.slug,
          description: menu.description,
          mode: menu.mode,
          primary_color: menu.primary_color,
          secondary_color: menu.secondary_color,
          bg_color: menu.bg_color,
          text_color: menu.text_color,
          font_family: menu.font_family,
          logo_url: logoUrl || null,
          banner_url: menu.banner_url,
          social_links: menu.social_links || {},
        },
        categories,
        products,
        promotions,
      };

      publicMenuCache.set(cacheKey, cached);
    }

    let tableInfo = null;
    if (tableContext) {
      const openAccounts = await digitalMenuRepository.findOpenAccountsForTable(tableContext.tableId);
      tableInfo = {
        tableId: tableContext.tableId,
        tableCode: tableContext.tableCode,
        hasOpenAccounts: openAccounts.length > 0,
        openAccountsCount: openAccounts.length,
        openAccounts: openAccounts.map((a) => ({
          accountId: a.id,
          checkNumber: a.check_number,
          openedAt: a.opened_at,
          guestCount: a.guest_count,
        })),
      };
    }

    return {
      menu: cached.menuData,
      categories: cached.categories,
      products: cached.products,
      promotions: cached.promotions,
      table: tableInfo,
    };
  },

  async getProductDetail(productId) {
    const detail = await digitalMenuRepository.getProductDetail(Number(productId));
    if (!detail) throw new NotFoundError("Platillo no disponible");
    return detail;
  },

  // ─── Vinculación de Dispositivo a Cuenta (Device Binding) ───
  async bindDeviceSession({ tableId, tableContext = null, deviceFingerprint, guestAlias = "Comensal", joinAccountId = null, menuId }) {
    const parsedTableId = Number(tableId);
    if (!parsedTableId) throw new BadRequestError("tableId es requerido");
    if (!deviceFingerprint) throw new BadRequestError("deviceFingerprint es requerido");

    // En modo catálogo (solo lectura) NO se abren cuentas ni sesiones en el POS
    if (tableContext && String(tableContext.menuMode || "").toLowerCase() === "catalog") {
      throw new ForbiddenError("Este menú digital está en modo catálogo (solo lectura) y no permite abrir cuentas.");
    }
    const effectiveMenuId = Number(tableContext?.menuId || menuId || 0);
    if (effectiveMenuId) {
      const targetMenu = await digitalMenuRepository.getMenuById(effectiveMenuId);
      if (targetMenu && String(targetMenu.mode || "").toLowerCase() === "catalog") {
        throw new ForbiddenError("Este menú digital está en modo catálogo (solo lectura) y no permite abrir cuentas.");
      }
    }

    const table = await tablesRepository.findById(parsedTableId);
    if (!table) throw new NotFoundError("Mesa no encontrada");

    // 1. Verificar si este dispositivo ya tiene una sesión activa con cuenta abierta en esta mesa
    const existingSession = await digitalMenuRepository.findActiveSession(parsedTableId, deviceFingerprint);
    if (existingSession && String(existingSession.account_status) === "open") {
      return {
        sessionToken: existingSession.session_token,
        accountId: existingSession.account_id,
        tableId: parsedTableId,
        checkNumber: existingSession.check_number,
        guestAlias: existingSession.guest_alias,
        tableCode: table.code,
        isExisting: true,
      };
    }

    let targetAccountId = null;

    // 2. Si el comensal eligió unirse a una cuenta existente en la mesa
    if (joinAccountId) {
      const openAccounts = await digitalMenuRepository.findOpenAccountsForTable(parsedTableId);
      const matched = openAccounts.find((a) => Number(a.id) === Number(joinAccountId));
      if (!matched) {
        throw new BadRequestError("La cuenta seleccionada ya no está disponible");
      }
      targetAccountId = matched.id;
    } else {
      // 3. Crear una nueva cuenta asignada al usuario virtual de auto-comanda (ID 9999)
      const opCenterId = Number(table.operation_center_id || 0);
      const openShift = await accountsRepository.findOpenShift(opCenterId);
      const shiftId = openShift ? openShift.id : null;

      const tempCheckNumber = `TMP-QR-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

      targetAccountId = await withTransaction(async (conn) => {
        await digitalMenuRepository.ensureVirtualAutoComandaUser(conn);
        const accId = await accountsRepository.createAccountRecord(
          {
            tableId: parsedTableId,
            centerId: opCenterId,
            waiterId: 9999, // Usuario virtual 'Auto-Comanda'
            shiftId,
            customerId: null,
            guestCount: 1,
            tempCheckNumber,
          },
          conn
        );

        const checkNumber = `CHK-${String(Number(accId)).padStart(4, "0")}`;
        await accountsRepository.updateCheckNumber(accId, checkNumber, conn);

        // Marcar origen como 'qr_guest'
        await conn.query(
          `UPDATE accounts SET order_source = 'qr_guest' WHERE id = ?`,
          [accId]
        );

        await accountsRepository.addEvent(
          accId,
          "account_opened_qr",
          { guestAlias, tableCode: table.code },
          9999,
          conn
        );

        return accId;
      });
    }

    // 4. Crear la sesión vinculada
    const sessionToken = crypto.randomUUID();
    await digitalMenuRepository.createDeviceSession({
      sessionToken,
      deviceFingerprint,
      tableId: parsedTableId,
      accountId: targetAccountId,
      menuId: Number(tableContext?.menuId || menuId || 1),
      guestAlias: String(guestAlias || "Comensal").slice(0, 50),
    });

    const account = await accountsRepository.findById(targetAccountId);

    return {
      sessionToken,
      accountId: targetAccountId,
      tableId: parsedTableId,
      checkNumber: account?.check_number,
      guestAlias,
      tableCode: table.code,
      isExisting: false,
    };
  },

  async checkSessionStatus(sessionToken) {
    if (!sessionToken) return { active: false, valid: false };
    const session = await digitalMenuRepository.findSessionByToken(sessionToken);
    if (!session) return { active: false, valid: false };

    const isOpen =
      String(session.account_status) === "open" &&
      String(session.status) === "active" &&
      String(session.menu_mode || "").toLowerCase() !== "catalog";
    if (!isOpen && session.status === "active") {
      await digitalMenuRepository.closeDeviceSession(sessionToken);
    }

    return {
      active: isOpen,
      valid: isOpen,
      accountId: session.account_id,
      tableId: Number(session.table_id),
      checkNumber: session.check_number,
      tableCode: session.table_code,
      accountStatus: session.account_status,
      guestAlias: session.guest_alias,
    };
  },

  // ─── Envío de Auto-Comanda (Mesa QR) ───
  async sendGuestOrder({ sessionToken, tableContext, items, isKiosk = false, kioskDetails = {}, paymentMethod = "cash" }) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestError("El carrito está vacío");
    }

    // Cerrar endpoint abierto de Kiosco salvo habilitación explícita de entorno
    if (isKiosk && process.env.ALLOW_PUBLIC_KIOSK !== "true") {
      throw new ForbiddenError("El modo Kiosco no está habilitado en este establecimiento.");
    }

    // Validar cantidades enteras razonables en todos los ítems antes de escribir en BD
    for (const item of items) {
      const parsedQty = Number(item.qty);
      if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 99) {
        throw new BadRequestError("Cantidad inválida en uno de los platillos (debe ser un entero entre 1 y 99).");
      }
    }

    // Flujo QR en Mesa: exigir código QR válido, activo y en modo interactivo
    if (!tableContext || !tableContext.tableId) {
      throw new ForbiddenError("Escanea nuevamente el código QR de tu mesa para enviar pedidos.");
    }
    if (String(tableContext.menuMode || "").toLowerCase() === "catalog") {
      throw new ForbiddenError("Este menú digital está en modo catálogo (solo lectura) y no admite pedidos.");
    }

    if (!sessionToken) {
      throw new BadRequestError("Sesión de mesa no encontrada. Por favor escanea el código QR nuevamente.");
    }
    const session = await digitalMenuRepository.findSessionByToken(sessionToken);
    if (!session || String(session.account_status) !== "open") {
      throw new ForbiddenError("La cuenta de esta mesa ya no se encuentra abierta.");
    }
    if (Number(session.table_id) !== Number(tableContext.tableId)) {
      throw new ForbiddenError("Tu sesión pertenece a otra mesa. Recarga la página desde el QR de tu mesa actual.");
    }
    if (String(session.menu_mode || "").toLowerCase() === "catalog") {
      throw new ForbiddenError("Este menú digital está en modo catálogo (solo lectura) y no admite pedidos.");
    }
    if (session.table_is_active === 0 || session.menu_is_active === 0) {
      throw new ForbiddenError("Esta mesa o menú se encuentra temporalmente desactivado.");
    }

    const accountId = session.account_id;
    const tableCode = session.table_code;
    const guestAlias = session.guest_alias || "Comensal";
    const orderSource = "qr_guest";

    // Insertar TODOS los ítems de forma ATÓMICA: si alguno falla validación, se revierte todo sin duplicar nada
    await withTransaction(async (conn) => {
      if (paymentMethod) {
        await accountsRepository.updateRequestedPaymentMethod(accountId, paymentMethod, conn);
      }
      for (const item of items) {
        await ordersService.addItemToAccount(
          {
            accountId,
            productId: Number(item.productId),
            seatNo: Number(item.seatNo || 1),
            qty: Number(item.qty || 1),
            notes: String(item.notes || "").slice(0, 200),
            modifierOptionIds: (item.modifierOptionIds || []).map(Number),
          },
          conn
        );
      }
    });

    // Disparar comanda a cocina/bar e impresión térmica (con alias del comensal y sin duplicar evento POS)
    const sendResult = await ordersService.sendOrder(accountId, {
      guestAlias,
      skipGenericOrderEvent: true,
    });

    const account = await accountsRepository.findById(accountId);
    const totalUnitsSent = items.reduce((sum, it) => sum + Number(it.qty || 1), 0);

    // Notificación en tiempo real al POS y KDS (sin mesero)
    emitEvent("orders:self_service_new", {
      tableCode,
      checkNumber: account?.check_number,
      accountId,
      itemsCount: totalUnitsSent,
      guestAlias,
      orderSource,
      requestedPaymentMethod: paymentMethod,
      alertMessage: `🔔 ¡Nueva auto-comanda en Mesa ${tableCode}! (${guestAlias})`,
    });

    return {
      success: true,
      checkNumber: account?.check_number,
      accountId,
      tableCode,
      itemsSent: totalUnitsSent,
      printTickets: sendResult?.tickets || [],
    };
  },

  // ─── Acciones de Comensal en Mesa ───
  async callWaiter(sessionToken, reason = "Asistencia en mesa", tableContext = null) {
    if (!sessionToken) throw new BadRequestError("Token de sesión de mesa requerido");
    if (!tableContext || !tableContext.tableId) {
      throw new ForbiddenError("Escanea el código QR de tu mesa para llamar a un mesero.");
    }
    if (String(tableContext.menuMode || "").toLowerCase() === "catalog") {
      throw new ForbiddenError("Este menú está en modo catálogo (solo lectura).");
    }

    const session = await digitalMenuRepository.findSessionByToken(sessionToken);
    if (!session) throw new NotFoundError("Sesión de mesa inválida");
    if (Number(session.table_id) !== Number(tableContext.tableId)) {
      throw new ForbiddenError("Tu sesión corresponde a otra mesa. Escanea el QR de tu mesa actual.");
    }
    if (session.account_status && session.account_status !== "open") {
      throw new BadRequestError("La sesión de esta mesa ya no se encuentra activa");
    }

    // Cooldown de 45 segundos por mesa para evitar spam de alertas
    const cooldownKey = `table:${session.table_id}`;
    const lastCallAt = waiterCallCooldowns.get(cooldownKey) || 0;
    const elapsed = Date.now() - lastCallAt;
    if (elapsed < WAITER_CALL_COOLDOWN_MS) {
      const remainingSec = Math.ceil((WAITER_CALL_COOLDOWN_MS - elapsed) / 1000);
      throw new BadRequestError(
        `Ya notificamos a un mesero para tu mesa. Podrás volver a llamar en ${remainingSec} segundos.`
      );
    }
    waiterCallCooldowns.set(cooldownKey, Date.now());

    await accountsRepository.updateCallWaiterStatus(session.account_id, "requested");

    emitEvent("table:call_waiter", {
      tableId: session.table_id,
      tableCode: session.table_code,
      guestAlias: session.guest_alias,
      reason,
      timestamp: new Date().toISOString(),
    });

    return { ok: true, cooldownSeconds: 45, message: "Un mesero ha sido notificado y se acercará a tu mesa." };
  },

  async requestBill(sessionToken, paymentMethod = "card_pos", tableContext = null) {
    if (!sessionToken) throw new BadRequestError("Token de sesión de mesa requerido");
    if (!tableContext || !tableContext.tableId) {
      throw new ForbiddenError("Escanea el código QR de tu mesa para solicitar la cuenta.");
    }
    if (String(tableContext.menuMode || "").toLowerCase() === "catalog") {
      throw new ForbiddenError("Este menú está en modo catálogo (solo lectura).");
    }

    const session = await digitalMenuRepository.findSessionByToken(sessionToken);
    if (!session) throw new NotFoundError("Sesión de mesa inválida");
    if (Number(session.table_id) !== Number(tableContext.tableId)) {
      throw new ForbiddenError("Tu sesión corresponde a otra mesa. Escanea el QR de tu mesa actual.");
    }
    if (session.account_status && session.account_status !== "open") {
      throw new BadRequestError("La cuenta de esta mesa ya no se encuentra abierta");
    }

    await accountsRepository.updateRequestedPaymentMethod(session.account_id, paymentMethod);

    emitEvent("table:request_bill", {
      tableId: session.table_id,
      tableCode: session.table_code,
      checkNumber: session.check_number,
      guestAlias: session.guest_alias,
      paymentMethod,
      timestamp: new Date().toISOString(),
    });

    return { ok: true, message: "La cuenta ha sido solicitada. En breve te atenderemos." };
  },

  async attendWaiterCall(tableId) {
    if (!tableId) throw new BadRequestError("ID de mesa requerido");
    waiterCallCooldowns.delete(`table:${Number(tableId)}`);
    await accountsRepository.dismissWaiterCallByTable(Number(tableId));
    emitEvent("table:call_waiter_dismissed", { tableId: Number(tableId) });
    return { ok: true, message: "Llamado de mesero marcado como atendido." };
  },

  async createReview({ productId, sessionToken, rating, comment, dinerName }) {
    const parsedProductId = Number(productId);
    if (!parsedProductId) {
      throw new BadRequestError("productId es requerido para publicar una reseña");
    }
    const rawRating = Number(rating);
    if (Number.isNaN(rawRating) || rawRating < 1 || rawRating > 5) {
      throw new BadRequestError("La calificación debe ser un número entre 1 y 5 estrellas");
    }
    const parsedRating = Math.round(rawRating);

    let accountId = null;
    if (sessionToken) {
      const session = await digitalMenuRepository.findSessionByToken(sessionToken);
      if (session) accountId = session.account_id;
    }

    const reviewId = await digitalMenuRepository.createReview({
      productId: parsedProductId,
      accountId,
      rating: parsedRating,
      comment: comment ? String(comment).trim().slice(0, 500) : null,
      dinerName: String(dinerName || "Comensal").trim().slice(0, 80) || "Comensal",
    });

    invalidateMenuCache();
    return { id: reviewId, rating: parsedRating };
  },

  // ─── Panel Administrativo (POS Settings) ───
  async getAdminMenus() {
    return digitalMenuRepository.getMenus(false);
  },

  async createMenu(data) {
    if (!data.name || !data.slug) {
      throw new BadRequestError("El nombre y el slug del menú son obligatorios");
    }
    const cleanSlug = data.slug.toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const existing = await digitalMenuRepository.getMenuBySlug(cleanSlug);
    if (existing) throw new BadRequestError("Ya existe un menú con ese slug/identificador");

    const menuId = await digitalMenuRepository.createMenu({ ...data, slug: cleanSlug });

    // Si se enviaron categorías o productos en la creación, sincronizarlos
    if (data.categoryIds) {
      await digitalMenuRepository.syncMenuCategories(menuId, data.categoryIds);
    }
    if (data.productIds) {
      await digitalMenuRepository.syncMenuProducts(menuId, data.productIds);
    }

    invalidateMenuCache();
    return { id: menuId, slug: cleanSlug };
  },

  async updateMenu(id, data) {
    const menu = await digitalMenuRepository.getMenuById(Number(id));
    if (!menu) throw new NotFoundError("Menú no encontrado");

    if (data.slug) {
      data.slug = data.slug.toLowerCase().replace(/[^a-z0-9-]/g, "-");
      const existing = await digitalMenuRepository.getMenuBySlug(data.slug);
      if (existing && existing.id !== Number(id)) {
        throw new BadRequestError("Ya existe otro menú con ese slug");
      }
    }

    await digitalMenuRepository.updateMenu(Number(id), data);

    if (data.categoryIds) {
      await digitalMenuRepository.syncMenuCategories(Number(id), data.categoryIds);
    }
    if (data.productIds) {
      await digitalMenuRepository.syncMenuProducts(Number(id), data.productIds);
    }

    invalidateMenuCache(id);
    return { ok: true };
  },

  async deleteMenu(id) {
    await digitalMenuRepository.deleteMenu(Number(id));
    invalidateMenuCache(id);
    return { ok: true };
  },

  // ─── Generación y Renovación de Códigos QR por Mesa ───
  async getTableTokens(menuId) {
    const rows = await digitalMenuRepository.getAllTableTokens(Number(menuId));
    const menu = await digitalMenuRepository.getMenuById(Number(menuId));

    // Si hay mesas activas sin token para este menú, generarlas automáticamente
    const enriched = [];
    for (const row of rows) {
      let tokenHash = row.token_hash;
      let salt = row.salt;

      if (!tokenHash) {
        salt = generateRandomSalt();
        tokenHash = generateTableToken(row.table_id || row.id, Number(menuId), salt);
        await digitalMenuRepository.upsertTableToken(row.table_id || row.id, Number(menuId), tokenHash, salt);
      }

      enriched.push({
        tableId: row.table_id || row.id,
        tableCode: row.table_code,
        areaName: row.area_name,
        seats: row.seats,
        tokenHash,
        url: `/m/${menu?.slug || "menu-principal"}?t=${tokenHash}`,
        regeneratedAt: row.regenerated_at,
      });
    }

    return enriched;
  },

  async regenerateTableToken(tableId, menuId) {
    const newSalt = generateRandomSalt();
    const newTokenHash = generateTableToken(Number(tableId), Number(menuId), newSalt);
    await digitalMenuRepository.regenerateTableToken(Number(tableId), Number(menuId), newTokenHash, newSalt);

    const menu = await digitalMenuRepository.getMenuById(Number(menuId));
    return {
      tableId: Number(tableId),
      menuId: Number(menuId),
      tokenHash: newTokenHash,
      url: `/m/${menu?.slug || "menu-principal"}?t=${newTokenHash}`,
    };
  },

  // ─── Promociones (Admin) ───
  async getPromotions(menuId) {
    return await digitalMenuRepository.getPromotions(Number(menuId));
  },

  async createPromotion(data) {
    if (!data.menu_id || !data.title || !data.image_url) {
      throw new BadRequestError("menu_id, title e image_url son requeridos");
    }
    const id = await digitalMenuRepository.createPromotion(data);
    invalidateMenuCache(data.menu_id);
    return { id };
  },

  async deletePromotion(id) {
    await digitalMenuRepository.deletePromotion(Number(id));
    invalidateMenuCache();
    return { ok: true };
  },

  // ─── Subida y Optimización WebP de Imágenes (Logo, Banners, Platillos) ───
  async uploadImage(imageData, type = "logos", baseDir = null) {
    const raw = String(imageData || "").trim();
    if (!raw) throw new BadRequestError("imageData es requerido");

    const base64Match = raw.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,(.+)$/);
    if (!base64Match) {
      throw new BadRequestError("Formato de imagen inválido. Usa PNG, JPG, GIF o WebP.");
    }

    const safeType = ["logos", "banners", "products"].includes(type) ? type : "products";
    const uploadsDir = path.join(baseDir || process.cwd(), "public", "uploads", "menu", safeType);

    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const inputBuffer = Buffer.from(base64Match[2], "base64");
    let finalBuffer = inputBuffer;
    let ext = "webp";

    if (sharp) {
      try {
        let resizeOptions = { width: 800, height: 800, fit: "inside", withoutEnlargement: true };
        let webpQuality = 82;

        if (safeType === "banners") {
          resizeOptions = { width: 1400, height: 700, fit: "inside", withoutEnlargement: true };
          webpQuality = 85;
        } else if (safeType === "logos") {
          resizeOptions = { width: 400, height: 400, fit: "inside", withoutEnlargement: true };
          webpQuality = 85;
        }

        finalBuffer = await sharp(inputBuffer)
          .resize(resizeOptions)
          .webp({ quality: webpQuality, effort: 4 })
          .toBuffer();
      } catch (err) {
        console.warn("[WebP Convert Warning] Fallback al original:", err.message);
        ext = base64Match[1].replace("jpeg", "jpg");
        finalBuffer = inputBuffer;
      }
    } else {
      ext = base64Match[1].replace("jpeg", "jpg");
    }

    const fileName = `${safeType}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
    const filePath = path.join(uploadsDir, fileName);
    fs.writeFileSync(filePath, finalBuffer);

    const imageUrl = `/uploads/menu/${safeType}/${fileName}`;
    return { ok: true, imageUrl, format: ext };
  },

  // ─── Actualización Rápida de Atributos de Platillo ───
  async updateProductDigitalInfo(productId, data) {
    if (!productId) throw new BadRequestError("productId es requerido");
    await digitalMenuRepository.updateProductDigitalInfo(Number(productId), {
      image_url: data.image_url !== undefined ? (data.image_url ? String(data.image_url).trim() : null) : undefined,
      description: data.description !== undefined ? (data.description ? String(data.description).trim() : null) : undefined,
      estimated_prep_min:
        data.estimated_prep_min !== undefined
          ? data.estimated_prep_min !== null && data.estimated_prep_min !== ""
            ? Number(data.estimated_prep_min)
            : null
          : undefined,
    });
    invalidateMenuCache();
    return { ok: true };
  },

  // ─── Gestión de Traducciones Multilingües (Español / Inglés) ───
  async getTranslations(menuId = null) {
    return digitalMenuRepository.getTranslationCatalog(menuId);
  },

  async saveTranslations(payload) {
    const { categories = [], products = [] } = payload || {};
    await digitalMenuRepository.saveTranslations({ categories, products });
    invalidateMenuCache();
    emitEvent("digital_menu:translations_updated", { count: categories.length + products.length });
    return { ok: true, message: "Traducciones guardadas exitosamente" };
  },

  async autoTranslate(payload) {
    let { categories = [], products = [], force = false, persist = true } = payload || {};

    if ((!categories || categories.length === 0) && (!products || products.length === 0)) {
      const catalog = await digitalMenuRepository.getTranslationCatalog();
      categories = catalog.categories || [];
      products = catalog.products || [];
    }

    const translatedCategories = await Promise.all(
      categories.map(async (c) => ({
        ...c,
        name_en: !force && c.name_en && c.name_en.trim() ? c.name_en : await translateText(c.name),
      }))
    );

    const translatedProducts = await Promise.all(
      products.map(async (p) => ({
        ...p,
        name_en: !force && p.name_en && p.name_en.trim() ? p.name_en : await translateText(p.name),
        description_en:
          !force && p.description_en && p.description_en.trim()
            ? p.description_en
            : await translateText(p.description),
      }))
    );

    if (persist) {
      await digitalMenuRepository.saveTranslations({
        categories: translatedCategories,
        products: translatedProducts,
      });
      invalidateMenuCache();
      emitEvent("digital_menu:translations_updated", { count: translatedCategories.length + translatedProducts.length });
    }

    return {
      ok: true,
      categories: translatedCategories,
      products: translatedProducts,
    };
  },
};

module.exports = digitalMenuService;
