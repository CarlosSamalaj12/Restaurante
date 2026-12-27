// react-app/src/components/AppUpdateWatcher.jsx
// Detecta nuevas versiones compiladas en el servidor (/version.json):
// - En Login (sin sesión): recarga automáticamente una sola vez para entrar con la versión nueva
// - Con sesión activa: muestra un aviso flotante discreto con botón "Actualizar"

import { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw, X, Sparkles } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { APP_VERSION_INFO, forceAppReload } from '../lib/appVersion';

const CHECK_INTERVAL_MS = 2 * 60 * 1000; // cada 2 minutos
const AUTO_RELOAD_KEY = 'samapos_auto_reloaded_build';

export function AppUpdateWatcher() {
  const { user, loading } = useAuth();
  const [availableVersion, setAvailableVersion] = useState(null);
  const [dismissedBuildId, setDismissedBuildId] = useState(null);
  const [updating, setUpdating] = useState(false);
  const checkingRef = useRef(false);

  const checkForUpdate = useCallback(async () => {
    if (!import.meta.env.PROD) return;
    if (checkingRef.current) return;
    checkingRef.current = true;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const remote = await res.json();
      if (!remote?.buildId || remote.buildId === APP_VERSION_INFO.buildId) return;

      setAvailableVersion(remote);
    } catch {
      // Silencioso si no hay conexión u offline
    } finally {
      checkingRef.current = false;
    }
  }, []);

  // Comprobar al iniciar, al regresar a la pestaña/PWA y periódicamente
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    checkForUpdate();

    const interval = setInterval(checkForUpdate, CHECK_INTERVAL_MS);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    };
    const handleFocus = () => checkForUpdate();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [checkForUpdate]);

  // Si estamos en Login (sin sesión) y hay una nueva versión, recargar automáticamente (con guardia anti-bucle)
  useEffect(() => {
    if (loading || user || !availableVersion?.buildId) return;
    try {
      const lastAutoReloaded = sessionStorage.getItem(AUTO_RELOAD_KEY);
      if (lastAutoReloaded === availableVersion.buildId) return;
      sessionStorage.setItem(AUTO_RELOAD_KEY, availableVersion.buildId);
    } catch {}
    forceAppReload();
  }, [loading, user, availableVersion]);

  const handleManualUpdate = async () => {
    setUpdating(true);
    try {
      if (availableVersion?.buildId) {
        sessionStorage.setItem(AUTO_RELOAD_KEY, availableVersion.buildId);
      }
    } catch {}
    await forceAppReload();
  };

  if (!user || !availableVersion || dismissedBuildId === availableVersion.buildId) {
    return null;
  }

  return (
    <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-md pointer-events-auto">
      <div className="bg-slate-900/95 backdrop-blur-md text-white rounded-2xl px-4 py-3 shadow-2xl border border-white/15 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold leading-tight truncate">
              Nueva versión disponible ({availableVersion.version})
            </p>
            <p className="text-[11px] text-slate-300 truncate">
              Toca actualizar cuando termines tu operación
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={updating}
            onClick={handleManualUpdate}
            className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updating ? 'animate-spin' : ''}`} />
            <span>{updating ? 'Cargando...' : 'Actualizar'}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissedBuildId(availableVersion.buildId)}
            aria-label="Cerrar aviso"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default AppUpdateWatcher;
