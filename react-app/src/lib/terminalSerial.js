/**
 * terminalSerial.js
 *
 * Genera / lee el número de serie único de esta terminal.
 *
 * ⚠️ Limitación importante: como el POS corre en un navegador, el serial
 * vive en localStorage. Un atacante con acceso a la máquina puede
 * editarlo. Para mayor seguridad en producción, envolver la app en
 * Electron / Tauri y guardar el serial en una ruta del sistema
 * (C:\ProgramData\SamaPos\terminal.serial) con un helper nativo.
 *
 * Aun así, este esquema cubre:
 *  - Que el usuario no pueda simplemente "borrar la app y reinstalar"
 *    para saltarse el periodo de prueba (el serial se queda).
 *  - Que un serial válido no se pueda usar en dos máquinas a la vez
 *    (el server detecta el cambio de IP/hostname).
 *  - Que sin un serial aprobado, el server rechace todas las requests.
 */

const STORAGE_KEY = 'v1.terminal.serial';
const COOKIE_KEY = 'samapos_terminal_serial';
const HOSTNAME_KEY = 'v1.terminal.hostname';
const IDB_NAME = 'samapos_device_identity';
const IDB_STORE = 'meta';

let memorySerial = null;

function isValidSerial(s) {
  return typeof s === 'string' && /^[0-9a-fA-F-]{8,64}$/.test(s);
}

function generateSerial() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  (crypto || window.crypto).getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readCookieSerial() {
  try {
    if (typeof document === 'undefined' || !document.cookie) return null;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const [k, ...rest] = part.trim().split('=');
      if (k === COOKIE_KEY) {
        const val = decodeURIComponent(rest.join('=')).trim();
        if (isValidSerial(val)) return val;
      }
    }
  } catch {}
  return null;
}

function writeCookieSerial(serial) {
  try {
    if (typeof document === 'undefined' || !isValidSerial(serial)) return;
    const secure = window.location?.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${COOKIE_KEY}=${encodeURIComponent(serial)}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
  } catch {}
}

function openIdentityDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('idb-error'));
  });
}

async function readIdbSerial() {
  try {
    const db = await openIdentityDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const getReq = tx.objectStore(IDB_STORE).get(STORAGE_KEY);
      getReq.onsuccess = () => {
        const val = getReq.result;
        db.close();
        resolve(isValidSerial(val) ? val : null);
      };
      getReq.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

async function writeIdbSerial(serial) {
  try {
    if (!isValidSerial(serial)) return;
    const db = await openIdentityDb();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(serial, STORAGE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {}
}

function persistSerialEverywhere(serial) {
  memorySerial = serial;
  try {
    localStorage.setItem(STORAGE_KEY, serial);
  } catch {}
  writeCookieSerial(serial);
  writeIdbSerial(serial).catch(() => {});
}

/**
 * Sincronización inicial con IndexedDB antes de enrolar:
 * Si localStorage y Cookie fueron limpiados (p.ej. iOS Safari 7 días),
 * recupera el serial original guardado en IndexedDB para evitar duplicados.
 */
export async function hydrateTerminalSerial() {
  let fromLs = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (isValidSerial(raw)) fromLs = raw;
  } catch {}

  const fromCookie = readCookieSerial();
  const fromIdb = await readIdbSerial();

  const resolved = fromLs || fromCookie || fromIdb || memorySerial || generateSerial();
  persistSerialEverywhere(resolved);
  return resolved;
}

export function getOrCreateSerial() {
  if (isValidSerial(memorySerial)) return memorySerial;
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (isValidSerial(existing)) {
      persistSerialEverywhere(existing);
      return existing;
    }
  } catch {}

  const fromCookie = readCookieSerial();
  if (isValidSerial(fromCookie)) {
    persistSerialEverywhere(fromCookie);
    return fromCookie;
  }

  const fresh = generateSerial();
  persistSerialEverywhere(fresh);
  return fresh;
}

export function getHostname() {
  try {
    const cached = localStorage.getItem(HOSTNAME_KEY);
    if (cached) return cached;
    // En un navegador, no podemos leer el hostname de la máquina.
    // Usamos lo que reporta el navegador + un derivado de la hora (estable).
    const ua = (navigator.userAgent || 'unknown').slice(0, 100);
    const lang = navigator.language || '';
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const stableHint = `${navigator.platform || ''}|${ua}|${lang}|${tz}`;
    const stable = btoa(stableHint).slice(0, 40);
    localStorage.setItem(HOSTNAME_KEY, stable);
    return stable;
  } catch {
    return 'browser-unknown';
  }
}

export function getOSInfo() {
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || 'unknown';
  return `${platform} | ${ua.slice(0, 180)}`;
}
