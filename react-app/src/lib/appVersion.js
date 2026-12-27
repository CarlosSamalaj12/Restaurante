// react-app/src/lib/appVersion.js
// Metadata de versión inyectada automáticamente por Vite en cada build desde Git

/* global __APP_VERSION__, __APP_BUILD_HASH__, __APP_BUILD_TIME__, __APP_BUILD_ID__ */

const rawVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'v1.0.dev';
const rawHash = typeof __APP_BUILD_HASH__ !== 'undefined' ? __APP_BUILD_HASH__ : 'dev';
const rawBuildTime = typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '';
const rawBuildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : `${rawVersion}-${rawHash}`;

export function formatBuildDate(isoString) {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('es-GT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const APP_VERSION_INFO = {
  version: rawVersion,
  hash: rawHash,
  buildTime: rawBuildTime,
  buildId: rawBuildId,
  formattedBuildTime: formatBuildDate(rawBuildTime),
};

/**
 * Purga cachés antiguas de la PWA, actualiza el Service Worker y recarga la app.
 */
export async function forceAppReload() {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('samapos-pwa-'))
          .map((k) => caches.delete(k))
      );
    }
  } catch {}

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (reg) => {
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          try {
            await reg.update();
          } catch {}
        })
      );
    }
  } catch {}

  window.location.reload();
}
