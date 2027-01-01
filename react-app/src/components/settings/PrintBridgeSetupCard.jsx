// react-app/src/components/settings/PrintBridgeSetupCard.jsx
// Panel guiado y sencillo para conectar impresoras locales LAN al VPS (Hostinger)
// con alternativas claras para Windows, Linux/Mac, Android (Termux) e iPhone/iPad.

import { useState, useEffect, useCallback } from 'react';
import {
  Download,
  Copy,
  Check,
  RefreshCw,
  Monitor,
  Terminal,
  Smartphone,
  Tablet,
  Wifi,
  WifiOff,
  Key,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  Info,
  Sparkles,
} from 'lucide-react';
import api from '../../api';
import { useToast } from '../../hooks/useToast';
import { HorizontalScrollTabs } from './HorizontalScrollTabs';
import { ConfirmDialog } from '../ConfirmDialog';

const OS_TABS = [
  { id: 'windows', label: 'Windows', icon: Monitor },
  { id: 'unix', label: 'Linux / Mac', icon: Terminal },
  { id: 'android', label: 'Android (sin PC)', icon: Smartphone },
  { id: 'ios', label: 'iPhone / iPad', icon: Tablet },
];

export function PrintBridgeSetupCard({ agentStatus, routingMode, onSwitchToAgentMode }) {
  const toast = useToast();
  const [selectedOs, setSelectedOs] = useState('windows');
  const [setup, setSetup] = useState(null);
  const [loadingSetup, setLoadingSetup] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [showKeyDetails, setShowKeyDetails] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const loadSetup = useCallback(async () => {
    setLoadingSetup(true);
    try {
      const res = await api.getPrintBridgeSetup();
      setSetup(res);
    } catch (err) {
      // Silencioso si el usuario no es superadmin
      console.warn('[PrintBridgeSetupCard] No se pudo cargar setup:', err.message);
    } finally {
      setLoadingSetup(false);
    }
  }, []);

  useEffect(() => {
    loadSetup();
  }, [loadSetup]);

  const liveStatus = agentStatus || setup?.status || { hasConnectedAgents: false, connectedCount: 0, agents: [] };
  const isConnected = Boolean(liveStatus?.hasConnectedAgents);
  const connectedAgents = liveStatus?.agents || [];

  const handleCopy = async (text, key) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success('Copiado al portapapeles');
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error('No se pudo copiar automáticamente; selecciona el texto manualmente');
    }
  };

  const handleDownloadWindows = async () => {
    setDownloading(true);
    try {
      const res = await api.downloadWindowsPrintBridge();
      toast.success(`Descargado ${res.filename} ya configurado para este restaurante`);
    } catch (err) {
      toast.error(err.message || 'Error al descargar el puente');
    } finally {
      setDownloading(false);
    }
  };

  const handleRegenerateSecret = async () => {
    setRegenerating(true);
    try {
      const res = await api.regeneratePrintBridgeSecret();
      setSetup(res);
      setConfirmRegen(false);
      toast.success('Clave regenerada. Descarga de nuevo el puente en tu PC local.');
    } catch (err) {
      toast.error(err.message || 'No se pudo regenerar la clave');
      setConfirmRegen(false);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-5">
      {/* Encabezado y Estado en Tiempo Real */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Puente de Impresión Local (Conexión con tu VPS)</span>
            </h3>
            {isConnected ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Conectado ({liveStatus.connectedCount})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap shrink-0">
                <WifiOff className="w-3 h-3" />
                Sin puente conectado
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Como el POS está en Hostinger, solo necesitas dejar encendido este puente ligero (~8 KB, sin instalar librerías) en <strong>1 solo equipo</strong> conectado al Wi-Fi de tus impresoras.
          </p>
        </div>

        {routingMode === 'direct' && onSwitchToAgentMode && (
          <button
            type="button"
            onClick={onSwitchToAgentMode}
            className="w-full sm:w-auto justify-center whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition cursor-pointer"
          >
            Activar Modo Nube (VPS)
          </button>
        )}
      </div>

      {/* Equipos conectados en vivo */}
      {isConnected && connectedAgents.length > 0 && (
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3.5 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
            <Wifi className="w-3.5 h-3.5 text-emerald-600" />
            Equipo(s) puente activos ahora mismo:
          </p>
          <div className="space-y-1.5">
            {connectedAgents.map((a) => (
              <div
                key={a.connectionId || a.agentId}
                className="bg-white rounded-xl px-3 py-2 border border-emerald-200/70 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-bold text-slate-900 break-words">{a.agentName}</span>
                  {a.platform && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {a.platform}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-slate-500">IP {a.ip}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selector por Sistema Operativo */}
      <div className="space-y-4">
        <HorizontalScrollTabs
          className="bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden"
          innerClassName="flex items-center gap-1.5 p-1"
          fadeFrom="from-slate-100"
          ariaLabel="Sistema operativo para puente de impresión"
        >
          {OS_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = selectedOs === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedOs(tab.id)}
                className={`flex-1 min-w-fit flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </HorizontalScrollTabs>

        {loadingSetup ? (
          <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Preparando instaladores para este restaurante...</span>
          </div>
        ) : !setup ? (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            Inicia sesión como <strong>Superadmin</strong> para descargar el puente preconfigurado de este restaurante.
          </div>
        ) : (
          <>
            {/* ── TAB WINDOWS ── */}
            {selectedOs === 'windows' && (
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-900">
                      Instalador listo para Windows (3 archivos, ~8 KB)
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ya viene configurado con la dirección de <strong>{setup.restaurantName}</strong> y su clave privada. No necesitas editar nada.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={handleDownloadWindows}
                    className="w-full sm:w-auto justify-center whitespace-nowrap shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-blue-600/20 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
                  >
                    {downloading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>{downloading ? 'Generando ZIP...' : 'Descargar Puente (.zip)'}</span>
                  </button>
                </div>

                <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside bg-white rounded-xl p-3.5 border border-slate-200/70">
                  <li>
                    <strong>Descomprime el .zip</strong> y haz doble clic en <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-slate-900">SamaPos-Impresora.bat</code> (acepta el permiso de Administrador).
                  </li>
                  <li>
                    Elige <strong>[1] Ver conexión en vivo y dejar permanente oculto</strong>: verás en verde <code className="px-1 rounded bg-emerald-50 text-emerald-700 font-mono">[CONECTADO]</code> y podrás probar una impresión ahí mismo.
                  </li>
                  <li>
                    Presiona <strong>ENTER</strong>: se instala en la carpeta protegida <code className="px-1 rounded bg-slate-100 font-mono">C:\ProgramData\SamaPos-Impresora</code> como servicio invisible al encender Windows. Después puedes borrar el .zip de Descargas.
                  </li>
                </ol>
              </div>
            )}

            {/* ── TAB LINUX / RASPBERRY PI / MAC ── */}
            {selectedOs === 'unix' && (
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Linux / Raspberry Pi (1 comando con servicio automático)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pega este comando en la terminal de tu equipo Linux/Raspberry Pi. Descarga el puente de 0 dependencias y lo deja corriendo automático al reiniciar:
                  </p>
                </div>

                <div className="bg-slate-900 text-slate-100 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <code className="text-[11px] font-mono break-all text-emerald-300">
                    {setup.commands?.linux}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(setup.commands?.linux, 'linux')}
                    className="w-full sm:w-auto justify-center whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedKey === 'linux' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'linux' ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>

                <div className="pt-1 border-t border-slate-200/80 space-y-2">
                  <p className="text-xs font-bold text-slate-800">¿Usas macOS (MacBook / iMac)?</p>
                  <div className="bg-slate-900 text-slate-100 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <code className="text-[11px] font-mono break-all text-sky-300">
                      {setup.commands?.mac}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy(setup.commands?.mac, 'mac')}
                      className="w-full sm:w-auto justify-center whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      {copiedKey === 'mac' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'mac' ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB ANDROID (SIN PC) ── */}
            {selectedOs === 'android' && (
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Usar un celular o tablet Android como puente (sin PC)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Si no tienes computadora en caja, cualquier Android viejo conectado al mismo Wi-Fi que tus impresoras puede hacer de puente para todo el restaurante:
                  </p>
                </div>

                <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside bg-white rounded-xl p-3.5 border border-slate-200/70">
                  <li>
                    Instala la app gratuita <strong>Termux</strong> (desde F-Droid o GitHub) en el equipo Android.
                  </li>
                  <li>
                    Abre Termux, pega este comando y presiona Enter (instala Node.js y conecta automático):
                  </li>
                </ol>

                <div className="bg-slate-900 text-slate-100 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <code className="text-[11px] font-mono break-all text-amber-300">
                    {setup.commands?.termux}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(setup.commands?.termux, 'termux')}
                    className="w-full sm:w-auto justify-center whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedKey === 'termux' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'termux' ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* ── TAB IPHONE / IPAD ── */}
            {selectedOs === 'ios' && (
              <div className="bg-blue-50/60 border border-blue-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <Info className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    <h4 className="text-sm font-bold text-slate-900">
                      Los iPhones y iPads imprimen automático sin instalar nada
                    </h4>
                    <p>
                      Por políticas de Apple, Safari en iPhone/iPad no puede abrir conexiones directas al puerto <code className="font-mono bg-white px-1 rounded">9100</code> de impresoras térmicas.
                    </p>
                    <p>
                      <strong>¿Cómo funciona?</strong> Basta con encender el puente en <strong>1 solo equipo</strong> del restaurante (una PC con Windows, una Raspberry Pi/Linux o un Android viejo con Termux). A partir de ese momento, <strong>todos los iPhones, iPads y celulares de tus meseros</strong> envían comandas y tickets directo a tus impresoras automáticamente.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Detalles avanzados: URL y clave única de este restaurante */}
            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowKeyDetails((v) => !v)}
                className="text-slate-500 hover:text-slate-800 font-semibold flex items-center gap-1.5 cursor-pointer self-start"
              >
                <Key className="w-3.5 h-3.5" />
                <span>{showKeyDetails ? 'Ocultar datos de conexión' : 'Ver URL y clave única de este restaurante'}</span>
              </button>

              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Clave exclusiva de este restaurante
              </span>
            </div>

            {showKeyDetails && (
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">URL del VPS</span>
                    <span className="font-mono text-slate-800 break-all">{setup.serverUrl}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(setup.serverUrl, 'url')}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold text-[11px] hover:bg-slate-100 self-start sm:self-auto shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'url' ? 'Copiado' : 'Copiar URL'}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Clave Secreta del Puente</span>
                    <span className="font-mono text-slate-800 break-all">{setup.secret}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(setup.secret, 'secret')}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold text-[11px] hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedKey === 'secret' ? 'Copiado' : 'Copiar clave'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRegen(true)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-[11px] hover:bg-rose-100 flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Regenerar</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmRegen}
        onClose={() => setConfirmRegen(false)}
        onConfirm={handleRegenerateSecret}
        title="¿Regenerar clave del puente?"
        message="Los equipos locales conectados actualmente se desconectarán y tendrás que descargar de nuevo el paquete (o correr el comando nuevo) para reconectarlos."
        confirmText="Sí, regenerar clave"
        variant="warning"
        loading={regenerating}
      />
    </div>
  );
}

export default PrintBridgeSetupCard;
