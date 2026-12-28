# Prompt de replicación — Menú Digital (productos, modificadores, imágenes y promociones)

> Pega todo este documento como prompt en el agente/proyecto destino. Está escrito para reconstruir el mismo comportamiento, no para copiar código línea por línea. Si el stack destino es distinto, conserva **contratos de datos, endpoints y reglas de negocio**.

---

## 1. Rol y objetivo

Actúa como ingeniero full-stack senior. Debes implementar un **módulo de menú digital para restaurante** dentro de mi aplicación, con este alcance exacto:

1. **Catálogo de productos** reutilizable por el POS y por la carta pública (una sola fuente de verdad).
2. **Creación de productos** mediante un asistente paso a paso (nombre, categoría, precio, centro de venta, área de preparación, inventario, modificadores, confirmación con foto/descripción/tiempo de preparación).
3. **Modificadores** (grupos de opciones con mín./máx., obligatoriedad, tipo single/multiple, `price_delta`).
4. **Imágenes** con conversión automática a WebP (cliente + servidor), servidas localmente.
5. **Promociones** como banners de un carrusel "hero" en la carta pública, enlazables a un producto.
6. **Carta pública** con theming por menú, búsqueda, categorías, carrito y auto-comanda por QR/NFC (opcional kiosco), con recálculo de precios y validación de modificadores **en el servidor**.
7. **Traducciones ES/EN** de categorías, productos y modificadores.

No implementes pagos, facturación electrónica ni fidelización salvo que ya existan en mi app. No cambies el diseño de mi POS fuera de lo necesario.

Stack de referencia del sistema original (adáptalo si mi app usa otro, manteniendo los contratos):

- Backend: Node.js + Express, MySQL (mysql2/promise), capas `routes → controller → service → repository`, `asyncHandler`, errores tipados (`BadRequestError`, `NotFoundError`, `ForbiddenError`), transacciones con `withTransaction(conn)`, eventos en tiempo real por Socket.IO (`emitEvent`).
- Frontend: React (Vite) + TailwindCSS + lucide-react + framer-motion, un único cliente HTTP (`api.js`), toasts propios.
- Imágenes: `sharp` en el servidor; `canvas.toDataURL('image/webp')` en el navegador.
- Estáticos: `public/uploads/menu/{products|logos|banners}/…` servidos como `/uploads/menu/...`.

---

## 2. Modelo de datos (MySQL / equivalente)

Respeta nombres y tipos. Todas las tablas `utf8mb4`, InnoDB, timestamps.

### 2.1 Catálogo base

```sql
CREATE TABLE product_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  name_en VARCHAR(120) NULL,              -- migración
  color VARCHAR(30) NULL,
  operation_center_id INT NULL,           -- centro de venta/local
  sort_order INT NOT NULL DEFAULT 0,
  discount_blocked TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  operation_center_id INT NULL,
  name VARCHAR(120) NOT NULL,
  name_en VARCHAR(255) NULL,              -- migración
  base_price DECIMAL(10,2) NOT NULL,
  allow_discount TINYINT(1) NOT NULL DEFAULT 1,
  track_inventory TINYINT(1) NOT NULL DEFAULT 0,
  color VARCHAR(30) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- columnas añadidas por la migración del menú digital:
  image_url TEXT NULL,
  description TEXT NULL,
  description_en TEXT NULL,
  dietary_tags JSON NULL,                 -- p.ej. ["vegano","sin_gluten"]
  estimated_prep_min INT NULL DEFAULT 15,
  rating_avg DECIMAL(3,2) NOT NULL DEFAULT 5.00,
  rating_count INT NOT NULL DEFAULT 0,
  categoria_impresion_id INT NULL,        -- enrutamiento de impresión
  centro_produccion_exclusivo_id INT NULL -- override de área de preparación
);
```

Tablas de apoyo que ya debe tener el POS: `operation_centers` (locales), `production_centers` (cocina/barra, con `printer_name/ip/port`), `product_production_centers (product_id, center_id)` (muchos-a-muchos), `inventory_items` + `product_recipes (product_id, inventory_item_id, quantity)`.

### 2.2 Modificadores

```sql
CREATE TABLE modifier_groups (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NULL,
  group_type VARCHAR(50) NOT NULL DEFAULT 'multiple',  -- 'single' | 'multiple'
  min_select INT NOT NULL DEFAULT 0,
  max_select INT NOT NULL DEFAULT 1,
  is_mandatory TINYINT(1) NOT NULL DEFAULT 0,
  display_method ENUM('buttons','radio','checkbox') NOT NULL DEFAULT 'buttons',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE modifier_options (
  id INT AUTO_INCREMENT PRIMARY KEY,
  group_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NULL,
  price_delta DECIMAL(10,2) NOT NULL DEFAULT 0,  -- puede ser 0 o positivo
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  FOREIGN KEY (group_id) REFERENCES modifier_groups(id) ON DELETE CASCADE
);

CREATE TABLE product_modifier_groups (           -- "pasos" del producto
  product_id INT NOT NULL,
  group_id INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,             -- orden del wizard público
  PRIMARY KEY (product_id, group_id),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (group_id) REFERENCES modifier_groups(id) ON DELETE CASCADE
);
```

Regla de normalización al crear/editar grupo (importante, ya está implementada así):

- `group_type` se normaliza a `single` si `min_select = 1 && max_select = 1`; si no, `multiple`.
- `display_method` se deriva: `single → 'radio'`, `multiple → 'checkbox'` (no se confía en lo que mande el cliente).
- `is_mandatory = (min_select > 0)`.
- `max_select` nunca puede ser menor que `min_select` (error 400).

### 2.3 Menús digitales, promociones, QR y sesiones

```sql
CREATE TABLE digital_menus (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  description TEXT NULL,
  description_en TEXT NULL,
  mode ENUM('catalog','interactive') NOT NULL DEFAULT 'interactive', -- catálogo = solo lectura
  primary_color VARCHAR(20) NOT NULL DEFAULT '#E63946',
  secondary_color VARCHAR(20) NOT NULL DEFAULT '#1D3557',
  bg_color VARCHAR(20) NOT NULL DEFAULT '#0F172A',
  text_color VARCHAR(20) NOT NULL DEFAULT '#F8FAFC',
  font_family VARCHAR(50) NOT NULL DEFAULT 'Inter, sans-serif',
  logo_url TEXT NULL,
  banner_url TEXT NULL,
  social_links JSON NULL,           -- {instagram, facebook, tiktok, whatsapp}
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE digital_menu_categories (   -- selección y orden de categorías por menú
  menu_id INT NOT NULL, category_id INT NOT NULL, sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (menu_id, category_id),
  FOREIGN KEY (menu_id) REFERENCES digital_menus(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES product_categories(id) ON DELETE CASCADE
);

CREATE TABLE digital_menu_products (      -- selección y destacado de platillos por menú
  menu_id INT NOT NULL, product_id INT NOT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (menu_id, product_id),
  FOREIGN KEY (menu_id) REFERENCES digital_menus(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE digital_promotions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  menu_id INT NOT NULL,
  title VARCHAR(120) NOT NULL,
  subtitle VARCHAR(255) NULL,
  badge_text VARCHAR(50) NULL,             -- "2x1", "Nuevo", "Imperdible"
  image_url TEXT NOT NULL,
  target_type ENUM('product','category','url') NOT NULL DEFAULT 'product',
  target_id INT NULL,                      -- producto al que abre el banner
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (menu_id) REFERENCES digital_menus(id) ON DELETE CASCADE,
  INDEX idx_promo_menu_active (menu_id, is_active)
);

CREATE TABLE table_qr_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  table_id INT NOT NULL, menu_id INT NOT NULL,
  token_hash VARCHAR(128) NOT NULL UNIQUE,   -- HMAC-SHA256 hex
  salt VARCHAR(64) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  regenerated_at TIMESTAMP NULL,
  UNIQUE KEY uq_table_menu (table_id, menu_id)  -- permite regenerar con UPSERT
);

CREATE TABLE diner_device_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_token VARCHAR(64) NOT NULL UNIQUE,   -- UUID v4
  device_fingerprint VARCHAR(128) NOT NULL,
  table_id INT NOT NULL, account_id INT NOT NULL, menu_id INT NOT NULL,
  guest_alias VARCHAR(60) NOT NULL DEFAULT 'Comensal',
  status ENUM('active','closed') NOT NULL DEFAULT 'active',
  last_activity TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE product_reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL, account_id INT NOT NULL,
  rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NULL, diner_name VARCHAR(80) NOT NULL DEFAULT 'Comensal',
  is_approved TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

Extiende `accounts` con: `order_source ENUM('pos_waiter','qr_guest','kiosk')`, `call_waiter_status ENUM('none','requested','attended')`, `requested_payment_method VARCHAR(50)`, `diner_device_token`. Crea el usuario virtual `staff_users.id = 9999` ("Auto-Comanda") para que las cuentas QR tengan mesero.

**Migración idempotente obligatoria**: cada `ALTER TABLE ... ADD COLUMN` debe tolerar "duplicate column" (helper `safeExec`) y cada `CREATE TABLE` debe ser `IF NOT EXISTS`. Al final: crea permiso `digital_menu.manage`, asígnalo a superadmin/admin/manager, siembra `app_settings.module_digital_menu_enabled = '1'`, y si no hay menús, crea "Menú Principal" con slug `menu-principal` asociando todas las categorías y productos activos existentes.

---

## 3. Arquitectura backend (capas y archivos)

```
src/modules/digital_menu/
  digital_menu.routes.js        # orquesta sub-routers
  digital_menu.controller.js    # HTTP puro (req/res), sin SQL
  digital_menu.service.js       # reglas de negocio, caché, sharp, HMAC
  digital_menu.repository.js    # SQL puro
  digital_menu.migration.js     # tablas + seeds idempotentes
  culinary_translator.js        # traducción de platillos ES→EN
  middleware/validateTableToken.js
  routes/
    catalog.routes.js           # público: menú y detalle de producto
    sessions.routes.js          # público: bind/status de sesión de comensal
    orders.routes.js            # público: enviar auto-comanda
    assistance.routes.js        # público: llamar mesero / pedir cuenta
    reviews.routes.js           # público: crear reseña
    admin.routes.js             # admin: menús, QR, promos, imágenes, traducciones

src/modules/catalog/            # catálogo compartido POS + menú
  catalog.routes.js
  catalog.controller.js
  catalog.service.js            # plantillas de modificadores + createProductComplete
  catalog.repository.js
```

Montaje: `/api/public/*` para comensales y `/api/admin/digital-menu/*` para administración. Las rutas `/api/settings/products*`, `/api/settings/modifier-groups*`, `/api/settings/product-steps*` viven en el router de settings/catálogo porque el POS las usa.

Autorización:

- Público: `validateTableToken` en `/public/menu/:slug` (valida que el módulo esté encendido y, si viene `?t=`, que el token HMAC sea válido y la mesa esté activa). Sin token, permite modo kiosco/catálogo general.
- Admin: `requirePermissionOrSupervisor('digital_menu.manage')`; activar/desactivar el módulo es **solo superadmin** (`requireSuperadmin`).
- Productos/modificadores del POS: `requireAdmin`.

---

## 4. Endpoints exactos

### 4.1 Catálogo / productos (POS)

| Método | Ruta | Cuerpo / query | Respuesta |
|---|---|---|---|
| GET | `/api/catalog/products?categoryId=&centerId=` | — | productos con `modifiers: [{groupId,name,minSelect,maxSelect,options[]}]` |
| GET | `/api/catalog/categories?centerId=` | — | categorías activas |
| GET | `/api/modifier-templates` | — | plantillas de grupos (ver 5.1) |
| POST | `/api/settings/categories` | `{name, isActive, sortOrder, color, centerId}` | `{categoryId}` |
| POST | `/api/settings/categories/:id` | igual | `{ok:true}` |
| POST | `/api/settings/categories/reorder` | `{order:[{id,sortOrder}]}` | `{success:true}` |
| DELETE | `/api/settings/categories/:id` | — | 400 si tiene productos |
| POST | `/api/settings/products` | ver 4.2 | `{productId}` |
| POST | `/api/settings/products/:productId` | ver 4.2 | `{ok:true}` |
| POST | `/api/settings/products-complete` | `{categoryId,name,basePrice,allowDiscount,modifierGroups:[{groupType,minSelect,maxSelect,isMandatory,options:[{name,priceDelta}]}]}` | `{productId,success:true}` (transacción) |
| DELETE | `/api/settings/products/:id` | — | 400 si tiene ventas (`order_items`) |
| POST | `/api/settings/products/:id/production-centers` | `{centerIds:[...]}` | `{ok:true}` |
| POST | `/api/settings/modifier-groups` | `{name,minSelect,maxSelect,isMandatory,groupType,sortOrder}` | `{groupId}` |
| POST | `/api/settings/modifier-groups/:groupId` | igual | `{ok:true}` |
| DELETE | `/api/settings/modifier-groups/:groupId` | — | 400 con `products:[...]` si está asignado |
| POST | `/api/settings/modifier-groups/:groupId/options` | `{name,priceDelta,sortOrder}` | `{ok:true}` |
| POST | `/api/settings/modifier-options/:optionId` | `{name,priceDelta,sortOrder,isActive}` | `{ok:true}` |
| DELETE | `/api/settings/modifier-options/:optionId` | — | `{ok:true}` |
| POST | `/api/settings/product-steps` | `{productId,groupId,sortOrder}` | `{ok:true}` (UPSERT) |
| DELETE | `/api/settings/product-steps/:productId/:groupId` | — | `{ok:true}` |
| DELETE | `/api/settings/product-steps/:productId` | — | `{ok:true}` (limpia todos antes de reinsertar) |
| GET | `/api/config/data` | — | incluye `products, categories, groups, options, productModifierGroups, productionCenters, centers, tables, kitchenNotes, ...` |

### 4.2 Payload de producto (el que envía el wizard)

```json
{
  "name": "Hamburguesa clásica",
  "categoryId": 3,
  "basePrice": 45,
  "allowDiscount": true,
  "trackInventory": false,
  "isActive": 1,
  "centerId": 1,
  "categoriaImpresionId": null,
  "centroProduccionExclusivoId": 2,
  "imageUrl": "/uploads/menu/products/products_1712345678_ab12cd34.webp",
  "image_url": "/uploads/menu/products/products_1712345678_ab12cd34.webp",
  "description": "Carne 150g, queso, lechuga y tomate",
  "estimatedPrepMin": 15,
  "estimated_prep_min": 15
}
```

Notas de implementación que debes respetar:

- Acepta alias en **camelCase y snake_case** (`imageUrl`/`image_url`, `estimatedPrepMin`/`estimated_prep_min`) para no romper clientes.
- `categoria_impresion_id` cae por defecto a `category_id` si viene vacío.
- `estimated_prep_min` por defecto 15 y mínimo 1.
- En `UPDATE`, usa `COALESCE(?, image_url)` (o equivalente) para que `null` signifique "no cambiar" y `''` signifique "borrar" solo cuando el campo se envió explícitamente.
- Guardar modificadores de un producto es **destructivo + reinsertar**: `DELETE FROM product_modifier_groups WHERE product_id=?` y luego `INSERT` con `sort_order = índice + 1`.

### 4.3 Menú digital público

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/public/menu/:slug?t=<token>` | carta completa + contexto de mesa |
| GET | `/api/public/products/:productId` | detalle + `modifier_groups[].options[]` + `reviews[]` |
| POST | `/api/public/session/bind?t=` | `{deviceFingerprint, guestAlias, joinAccountId?, menuId?}` → `{sessionToken, accountId, checkNumber, tableCode, isExisting}` |
| GET | `/api/public/session/:sessionToken/status` | `{active, valid, accountId, checkNumber, tableCode, accountStatus}` |
| POST | `/api/public/orders/send?t=` | `{sessionToken, items:[{productId, seatNo, qty, notes, modifierOptionIds[]}], isKiosk?, kioskDetails?, paymentMethod?}` |
| POST | `/api/public/table/call-waiter?t=` | `{sessionToken, reason}` |
| POST | `/api/public/table/request-bill?t=` | `{sessionToken, paymentMethod}` |
| POST | `/api/public/reviews` | `{productId, sessionToken, rating, comment, dinerName}` |

**Contrato de `GET /public/menu/:slug`** (el frontend depende de esta forma exacta):

```json
{
  "menu": {
    "id": 1, "name": "Menú Principal", "slug": "menu-principal",
    "description": "...", "mode": "interactive",
    "primary_color": "#E63946", "secondary_color": "#1D3557",
    "bg_color": "#0F172A", "text_color": "#F8FAFC",
    "font_family": "Inter, sans-serif",
    "logo_url": "/uploads/menu/logos/...", "banner_url": null,
    "social_links": { "instagram": "...", "whatsapp": "..." }
  },
  "categories": [{ "id": 3, "name": "Hamburguesas", "name_en": "Burgers", "color": "#f97316", "sort_order": 1 }],
  "products": [{
    "id": 12, "category_id": 3, "name": "Hamburguesa clásica", "name_en": "Classic burger",
    "base_price": "45.00", "image_url": "/uploads/menu/products/....webp",
    "description": "...", "description_en": "...",
    "dietary_tags": ["sin_gluten"], "estimated_prep_min": 15,
    "rating_avg": 4.8, "rating_count": 25, "sales_count": 25,
    "is_featured": 0, "sort_order": 0
  }],
  "promotions": [{ "id": 2, "title": "2x1", "subtitle": "...", "badge_text": "2x1",
                   "image_url": "/uploads/menu/banners/....webp",
                   "target_type": "product", "target_id": 12, "sort_order": 0 }],
  "table": {
    "tableId": 5, "tableCode": "05", "hasOpenAccounts": true, "openAccountsCount": 1,
    "openAccounts": [{ "accountId": 88, "checkNumber": "CHK-0088", "openedAt": "...", "guestCount": 2 }]
  }
}
```

Reglas de la consulta pública:

- `products` solo activos y solo los asociados al menú (`digital_menu_products`); orden: `is_featured DESC, sort_order ASC, name ASC`.
- `categories` solo activas y asociadas al menú; orden `sort_order ASC, name ASC`.
- `promotions` solo `is_active = 1`; orden `sort_order ASC, id DESC`.
- `rating_avg` redondeado a 1 decimal; `dietary_tags` parseado de JSON a arreglo; `sales_count` reutiliza `rating_count`.
- Si el menú no tiene logo, cae al logo global del restaurante (`settings`).
- `mode = 'catalog'` significa solo lectura: `POST /public/orders/send` debe devolver 403.
- **Caché en memoria** por `slug` con TTL 60 s (`Map`); se invalida al crear/editar/borrar menú, promociones, traducciones y datos de producto. No cachees el contexto de mesa (se calcula por request).

**Cálculo de precios y validación (servidor, nunca confiar en el cliente)** al agregar un ítem:

1. Cargar producto activo y su `base_price`.
2. Deduplicar `modifierOptionIds`; verificar que **todas** las opciones pertenezcan al producto vía `product_modifier_groups → modifier_options`; si alguna no, 400.
3. Contar opciones por grupo y validar `min_select`/`max_select` de cada grupo requerido; error legible: `Debes seleccionar al menos N opcion(es) en <Grupo>` / `Solo puedes seleccionar N opcion(es) en <Grupo>`.
4. `unit_price = base_price + Σ price_delta`; `line_total = unit_price * qty` (redondeo monetario a 2 decimales).
5. Insertar `order_items` + `order_item_modifiers (order_item_id, option_id, price_delta)` y evento de cuenta.
6. `sendOrder(accountId)` agrupa ítems no enviados por centro de producción, genera tickets y dispara impresión/KDS; emite `orders:self_service_new` al POS para auto-comandas.

### 4.4 Administración del menú digital

| Método | Ruta | Notas |
|---|---|---|
| GET | `/api/admin/digital-menu/status` | `{enabled}` |
| POST | `/api/admin/digital-menu/toggle` | `{enabled}`, solo superadmin |
| GET/POST | `/api/admin/digital-menu/menus` | crear: `{name, slug, description, mode, colores, font_family, logo_url, banner_url, social_links, is_active, categoryIds[], productIds[]}` |
| PUT/DELETE | `/api/admin/digital-menu/menus/:id` | slug se sanea a `[a-z0-9-]`, único |
| GET | `/api/admin/digital-menu/menus/:menuId/qr-tokens` | genera tokens faltantes; devuelve `url: "/m/<slug>?t=<token>"` |
| POST | `/api/admin/digital-menu/regenerate-qr` | `{tableId, menuId}` |
| GET | `/api/admin/digital-menu/menus/:menuId/promotions` | promos activas |
| POST | `/api/admin/digital-menu/promotions` | `{menu_id,title,subtitle,badge_text,image_url,target_type,target_id,sort_order,is_active}`; `menu_id`, `title`, `image_url` obligatorios |
| DELETE | `/api/admin/digital-menu/promotions/:id` | |
| POST | `/api/admin/digital-menu/upload-image` | `{imageData:"data:image/...;base64,...", type:"products"|"banners"|"logos"}` → `{ok,imageUrl,format}` |
| PUT | `/api/admin/digital-menu/products/:id` | `{image_url, description, estimated_prep_min}` (edición rápida de platillo) |
| GET/POST | `/api/admin/digital-menu/translations` | `{categories:[{id,name_en}], products:[{id,name_en,description_en}]}` |
| POST | `/api/admin/digital-menu/auto-translate` | `{categories?, products?, force?, persist?}` |

`createMenu`/`updateMenu` sincronizan la selección: borran e insertan `digital_menu_categories` y `digital_menu_products` con `sort_order = índice + 1`; `is_featured` se conserva en 0 al sincronizar productos.

---

## 5. Modificadores: plantillas y UX

### 5.1 Plantillas del backend (`MODIFIER_TEMPLATES`)

Sirven para crear grupos completos en un solo POST (`/products-complete`) sin que el cliente invente nombres. Deben existir al menos:

| clave | nombre | min | max | obligatorio | display |
|---|---|---|---|---|---|
| `garnish` | Guarniciones | 2 | 2 | sí | checkbox |
| `preparation` | Método de Preparación | 1 | 1 | no | radio |
| `sauce` | Salsas | 0 | 2 | no | checkbox |
| `meat_term` | Término de Cocción | 1 | 1 | sí | radio |
| `milk_type` | Tipo de Leche | 1 | 1 | sí | radio |
| `beverage_temp` | Temperatura | 1 | 1 | sí | radio |
| `ice` | Hielo | 0 | 1 | no | radio |

Cada plantilla expone `{type,label,name,description,defaultMinSelect,defaultMaxSelect,min,max,defaultDisplayMethod,display,defaultIsMandatory,mandatory}` para que el frontend pinte el asistente. Valida: `max > 0` y al menos una opción con nombre.

### 5.2 Administración (pestaña "Modificadores" en Settings)

- Lista de grupos con badge de icono por tipo de grupo, chips de opciones y `+Q price_delta`.
- Wizard de grupo: nombre, tipo (`single`/`multiple`), obligatorio sí/no, mín., máx. y lista editable de opciones con precio incremental.
- Al guardar un grupo existente: comparar por `id` → `updateModifierOption` para las que ya existían, `addModifierOption` para las nuevas y `deleteModifierOption` para las quitadas (diff de conjuntos, no borrar y recrear).
- No permitir borrar un grupo asignado a productos: devolver 400 con la lista de productos para mostrarla en el toast.

### 5.3 Asignación a productos

En el paso 7 del wizard de producto se listan los grupos (con buscador si hay más de 5) como tarjetas seleccionables; cada una muestra `Obligatorio|Opcional • Min: X / Max: Y`. El orden de selección define el `sort_order` de `product_modifier_groups`, que es el orden de los pasos en la carta pública.

### 5.4 Experiencia del comensal (wizard de modificadores)

- Un paso por grupo, con segmented control superior, barra de progreso, badge `n / max`, etiqueta "Obligatorio"/"Opcional" y texto "Elige 1 sola opción" o "Selecciona hasta N opciones (mínimo M)".
- Grupo `max_select = 1` → radio (reemplaza la selección del grupo); múltiple → checkbox con tope `max` (ignora clics extra).
- Auto-avance 230 ms al completar un grupo single o alcanzar el máximo en múltiple.
- Cada opción muestra `+Q monto` en verde o "Incluido"; iconografía por palabra clave (frío, caliente, café/leche, extra/queso).
- Acordeón de notas con chips rápidos ("Sin cebolla", "Salsa aparte", "Término medio", "Bien cocido", "Sin picante", "Para llevar"…) y texto libre; las notas viajan al ítem de la orden (máx. 200 caracteres).
- En el modal del producto: pestañas `Detalles | Opciones | Opiniones`; si algún grupo tiene `min_select > 0`, abrir directamente "Opciones".
- Precio unitario en vivo: `base_price + Σ price_delta`; pie sticky con stepper de cantidad y botón "Añadir a la Orden" mostrando el total de la línea.
- Si el usuario intenta añadir sin cumplir mínimos, **el servidor rechaza**; en el cliente deshabilita/avisa antes de enviar.

---

## 6. Imágenes: pipeline exacto

### 6.1 Cliente (`ImageUploadField`)

1. Input `file` acepta `image/png,image/jpeg,image/jpg,image/webp,image/gif`; valida tamaño máximo 15 MB.
2. Si es GIF animado, se conserva tal cual (no se convierte).
3. Si no, se convierte en canvas: se escala para que el lado mayor no pase de `1200` (productos/logos) o `1400` (banners) y se exporta `canvas.toDataURL('image/webp', 0.82–0.85)`; si el navegador no soporta WebP, se usa el dataURL original.
4. Envía `POST /admin/digital-menu/upload-image` con `{imageData, type}` y guarda el `imageUrl` devuelto en el formulario (no sube la imagen al guardar el producto: se sube al elegirla).
5. UI: drag & drop, vista previa con badge "Imagen Activa", botones "Abrir", "Quitar" y "Cambiar imagen", y opción avanzada "Ingresar URL" para pegar una URL externa.
6. Aspect ratios: `square` (platillos/logos) y `banner` (promociones).

### 6.2 Servidor

- Valida `data:image/(png|jpeg|jpg|gif|webp);base64,...`; si no cumple → 400 "Formato de imagen inválido".
- `type` permitido: `logos | banners | products`; cualquier otro cae a `products`.
- Directorio: `public/uploads/menu/<type>/` (se crea con `recursive: true`).
- Con `sharp`: redimensiona **sin agrandar** (`fit: 'inside', withoutEnlargement: true`) y exporta WebP:
  - products: 800×800, calidad 82
  - banners: 1400×700, calidad 85
  - logos: 400×400, calidad 85
  - `effort: 4`
- Si `sharp` no está o falla: guarda el original con su extensión y registra un warning (nunca romper la subida).
- Nombre: `<type>_<Date.now()>_<8 hex aleatorios>.webp`; respuesta `{ok:true, imageUrl:"/uploads/menu/<type>/<archivo>", format:"webp"}`.
- Sirve la carpeta como estático; el frontend usa la ruta relativa tal cual.

### 6.3 Gestión masiva de fotos (pestaña "Fotos de platillos")

- Grilla de todos los productos con contadores Total / Con foto / Sin foto, filtros (todos, sin foto, con foto), filtro por categoría y búsqueda por nombre/categoría.
- Cada tarjeta: imagen o placeholder "Sin Foto Asignada", pill de precio, categoría y `~N min`.
- Acciones: subida rápida (PATCH inmediato vía `PUT /admin/digital-menu/products/:id` solo con `image_url`) y modal para editar foto + descripción + tiempo de preparación.
- Tras guardar, actualiza el estado local sin recargar toda la página y muestra toast.

---

## 7. Promociones (banners del carrusel)

Modelo: ver `digital_promotions`. Semántica:

- `badge_text` es la etiqueta superior ("2x1", "Nuevo"); si falta, el frontend pinta "ESPECIALIDAD" con punto ámbar.
- `subtitle` es la línea de apoyo.
- `image_url` es obligatoria y rectangular (recomendado 1200×500).
- `target_type = 'product'` + `target_id` hace que al tocar el banner se abra el modal de ese producto (con sus modificadores); si no hay destino, hace scroll suave a la grilla de platillos.
- `sort_order` controla el orden del carrusel; solo se muestran las activas.

Comportamiento del carrusel (implementar así):

- Track horizontal con `translateX(-index * 100%)`, transición 500 ms.
- Autoplay cada 5 s solo si hay más de una promo; se pausa al hover y al iniciar un toque.
- Swipe táctil: diferencia > 50 px cambia de slide.
- Flechas visibles solo en `sm+`, indicadores de paginación clicables abajo.
- Cada slide: badge, título (2 líneas máximo), subtítulo (2 líneas), CTA "Ver detalle / Pedir" y miniatura/imagen a la derecha con `loading="eager"` para la primera y `lazy` para el resto.
- Si no hay promociones, el componente no renderiza nada (no reserva espacio).

Panel admin de promociones: pestaña propia, selector de menú, modal "Nuevo Banner Promocional" con uploader `type="banners"`, título, badge, subtítulo, select de producto vinculado (muestra nombre y precio) y borrado con diálogo de confirmación que advierte que sale del carrusel de inmediato.

> Observación del código actual: el carrusel sabe pintar `promo_price` y `original_price`, pero la tabla/endpoint de promociones no los persisten. Si quieres precios promocionales reales, agrega `promo_price DECIMAL(10,2) NULL` y `original_price DECIMAL(10,2) NULL` y expón esos campos en el formulario; si no, elimina esa rama de UI para no mostrar datos muertos.

---

## 8. Menú público (frontend)

Ruta: `/m/:slug` (y `/kiosk` para modo kiosco). Componentes:

```
pages/PublicMenuPage.jsx        # orquesta carga, filtros, carrito, sesión, i18n
components/public_menu/
  MenuHeader.jsx                # logo, nombre, mesa, idioma, carrito, llamar mesero
  HeroCarousel.jsx              # promociones
  MenuFilters.jsx               # búsqueda + chips de categorías
  ProductGrid.jsx               # tarjetas con foto, rating, prep time, precio
  ProductDetailModal.jsx        # detalle + tabs + wizard + reseñas
  ModifierWizard.jsx            # pasos de modificadores y notas
  CartDrawer.jsx                # carrito, envío de auto-comanda
  JoinAccountModal.jsx          # unirse a cuenta abierta de la mesa
  IdleScreensaver.jsx           # kiosco: reset a los 60 s
  public_menu.css               # variables CSS del theming
```

Reglas de comportamiento:

- Al cargar, inyecta el theming como variables CSS en `document.documentElement`: `--menu-primary`, `--menu-secondary`, `--menu-bg`, `--menu-text`, `--menu-font`. Toda la UI las consume.
- Persiste el carrito en `localStorage` con clave `sama_cart_<slug>`; persiste idioma y sesión de comensal con claves propias.
- Al fusionar ítems en el carrito, solo agrupa si coinciden producto **y** el JSON completo de modificadores; si no, crea línea nueva.
- Búsqueda insensible a mayúsculas sobre `name`, `name_en`, `description`, `description_en`; filtro por `category_id`; carga incremental de 16 productos con `IntersectionObserver` (`rootMargin: 350px`).
- Huella de dispositivo (`deviceFingerprint`) + `POST /session/bind`; si la mesa tiene cuentas abiertas, muestra `JoinAccountModal` para unirse o abrir una nueva.
- Llamar mesero y pedir cuenta emiten eventos de socket para que el POS muestre la alerta.
- Kiosco: si pasan 60 s sin interacción, limpia carrito y muestra screensaver; "Comer en salón" pide número de mesa, "Para llevar" no.
- Idiomas: helper `getLocalizedName(obj, lang)` que devuelve `name_en` si `lang === 'en'` y existe; igual para descripciones. Chips de notas rápidas y textos de UI traducidos.
- Estados: skeleton/spinner al cargar, pantalla de error con botón "Reintentar".

---

## 9. Seguridad y robustez (no omitir)

1. **Precios siempre recalculados en el servidor** a partir de `products.base_price` + `modifier_options.price_delta`; el cliente solo envía IDs y cantidades.
2. **Validación de pertenencia**: una opción de modificador solo es válida si su grupo está vinculado al producto.
3. **Tokens QR con HMAC-SHA256**: `token = HMAC(secret, "<tableId>:<menuId>:<salt>")`, `salt` = 16 bytes aleatorios hex; guarda solo `token_hash` + `salt`. Compara el hash recalculado. Regenerar invalida el QR físico anterior. El secret viene de `process.env.QR_HMAC_SECRET` (con default solo para desarrollo).
4. **Módulo premium**: si `module_digital_menu_enabled != '1'`, todo `/public/*` responde 403 con mensaje claro; solo superadmin puede activarlo.
5. **Sesión de comensal**: `session_token` UUID v4; una sesión es válida solo si `status='active'` y la cuenta está `open`; si la cuenta se cerró, marca la sesión como `closed` y responde `active:false`.
6. **Aislamiento por menú**: la carta pública solo devuelve categorías/productos enlazados al menú y activos; no expongas productos inactivos ni precios de costo.
7. **Validaciones de entrada** con errores 400 legibles en español; 404 para menú/producto/opción inexistente; 403 para token inválido o modo catálogo al ordenar.
8. **Transacciones** para: crear producto con modificadores, agregar ítem con modificadores, crear cuenta QR, sincronizar categorías/productos de un menú.
9. **Caché**: TTL 60 s e invalidación explícita en cada escritura; nunca cachees datos por mesa.
10. **Borrados protegidos**: producto con ventas y grupo con productos asignados no se eliminan; usa desactivación (`is_active = 0`) como alternativa.

---

## 10. Orden de construcción sugerido

1. Migración idempotente + seeds (menú principal, permiso, módulo activo, usuario 9999).
2. CRUD de categorías, productos y modificadores (repositorio → servicio → controlador → rutas → `api.js`).
3. Wizard de producto de 7 pasos + confirmación, con guardado secuencial (producto → centros → modificadores → receta).
4. Subida de imágenes (cliente WebP + endpoint `sharp` + carpeta estática).
5. Panel de menús digitales (slug, theming, selección de categorías/productos).
6. Endpoint público del menú + caché + detalle de producto.
7. Carta pública: theming, header, filtros, grilla, modal de producto y wizard de modificadores.
8. Promociones: CRUD + carrusel + enlace a producto.
9. QR por mesa (HMAC), sesiones de comensal y auto-comanda con recálculo y validación de modificadores.
10. Traducciones ES/EN y auto-traducción.
11. Extras si el tiempo lo permite: reseñas, llamar mesero/pedir cuenta, kiosco con screensaver.

---

## 11. Criterios de aceptación (verifica esto al terminar)

**Productos y modificadores**

- [ ] Crear un producto desde el wizard con foto, descripción, tiempo de preparación, centros y 2 grupos de modificadores; al recargar, todos los datos persisten y el orden de los grupos se conserva.
- [ ] Editar un producto y quitar un grupo de modificadores lo elimina solo a él, sin tocar los demás.
- [ ] Un grupo `single` con `min=1/max=1` se guarda como `single`, `radio` y `is_mandatory=1` aunque el cliente mande otra cosa.
- [ ] Intentar `max_select < min_select` devuelve 400 con mensaje claro.
- [ ] Borrar un grupo asignado devuelve 400 e indica los productos.
- [ ] `POST /products-complete` crea producto + grupos + opciones + vínculos en una sola transacción; si falla una opción, no queda nada a medias.

**Imágenes**

- [ ] Subir un JPG de 6 MB en `products` devuelve una URL `.webp`, y la imagen pesa sustancialmente menos.
- [ ] Un archivo que no sea imagen base64 devuelve 400.
- [ ] La foto aparece en el listado de productos, en la pestaña de fotos y en la carta pública.
- [ ] Quitar la foto en la edición rápida la elimina de la carta pública.

**Promociones**

- [ ] Crear un banner con título, badge, subtítulo, imagen y producto vinculado; aparece en el carrusel y al tocarlo abre ese producto.
- [ ] Con 0 promos el carrusel no ocupa espacio; con 2+ rota cada 5 s y responde a swipe/flechas/indicadores.
- [ ] Borrar la promo la retira inmediatamente de la carta pública (caché invalidada).

**Carta pública y pedido**

- [ ] `/m/<slug>` aplica colores y tipografía del menú; búsqueda y filtros funcionan en ES y EN.
- [ ] Un producto con grupo obligatorio no se puede pedir sin elegir; el servidor devuelve 400 con el nombre del grupo.
- [ ] El total de la línea refleja `base + deltas` y el carrito agrupa solo con modificadores idénticos.
- [ ] Enviar auto-comanda crea ítems con `order_item_modifiers`, dispara impresión/KDS y notifica al POS.
- [ ] Menú en modo `catalog` rechaza pedidos con 403.
- [ ] QR sin token válido o de mesa inactiva devuelve 403; regenerar el token invalida el anterior.

**Plataforma**

- [ ] Si el módulo está apagado, la carta pública responde 403 y el panel muestra el estado bloqueado; solo superadmin puede activarlo.
- [ ] La segunda ejecución de la migración no falla (idempotencia).
- [ ] No hay `console.log` de debug ni credenciales hardcodeadas (solo el default de desarrollo del secreto HMAC).

---

## 12. Entregables

- Migración idempotente con todas las tablas/columnas/seeds.
- Backend por capas con los endpoints de la sección 4 y validaciones de la sección 9.
- Frontend: wizard de producto, sección de modificadores, panel de menú digital (menús, fotos, promociones, QR, traducciones) y carta pública completa.
- Cliente HTTP con un método por endpoint.
- Un archivo `docs/menu-digital.md` en el proyecto destino con: modelo de datos, endpoints, flujo de creación de producto y pipeline de imágenes (equivalente a este documento, adaptado al stack real).
- Resumen final de decisiones tomadas y de lo que quedó fuera de alcance.
