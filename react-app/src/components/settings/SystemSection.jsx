import { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import api from '../../api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { APP_VERSION_INFO } from '../../lib/appVersion';
import {
  Loader2,
  Save,
  ShieldCheck,
  ShieldAlert,
  Copy,
  Check,
  KeyRound,
  RefreshCw,
  Clock,
  Terminal
} from 'lucide-react';

// System Section
function resizeImage(dataUrl, maxW, maxH, quality = 0.8, format = 'image/jpeg') {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxW || height > maxH) {
        const ratio = Math.min(maxW / width, maxH / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL(format, quality));
    };
    img.src = dataUrl;
  });
}

export function SystemSection({ restaurantName, tipPercent, logoUrl, loginBgUrl, paymentMethods, onSaved }) {
  const [name, setName] = useState(restaurantName);
  const [tip, setTip] = useState(tipPercent);
  const [logoPreview, setLogoPreview] = useState(logoUrl);
  const [logoBase64, setLogoBase64] = useState(null);
  const [bgPreview, setBgPreview] = useState(loginBgUrl);
  const [bgBase64, setBgBase64] = useState(null);
  const [saving, setSaving] = useState(false);
  const [excludedMethods, setExcludedMethods] = useState(['cxc']);
  const logoInputRef = useRef(null);
  const bgInputRef = useRef(null);
  const toast = useToast();
  const { user } = useAuth();
  const isSuperadmin = String(user?.role || '').toLowerCase() === 'superadmin';

  useEffect(() => {
    setName(restaurantName);
    setTip(tipPercent);
  }, [restaurantName, tipPercent]);

  useEffect(() => {
    api.settings.getTipExcludedMethods().then(r => {
      if (r.excludedMethods) setExcludedMethods(r.excludedMethods);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    setLogoPreview(logoUrl);
  }, [logoUrl]);

  useEffect(() => {
    setBgPreview(loginBgUrl);
  }, [loginBgUrl]);

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Selecciona un archivo de imagen válido');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('La imagen no debe superar los 5 MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result;
      const resized = await resizeImage(dataUrl, 300, 300, 0.85, 'image/webp');
      setLogoBase64(resized);
      setLogoPreview(resized);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoBase64(null);
    setLogoPreview('');
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleBgChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Selecciona un archivo de imagen válido');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('La imagen no debe superar los 10 MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result;
      const resized = await resizeImage(dataUrl, 1920, 1080, 0.8, 'image/jpeg');
      setBgBase64(resized);
      setBgPreview(resized);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveBg = () => {
    setBgBase64(null);
    setBgPreview('');
    if (bgInputRef.current) bgInputRef.current.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (name.trim()) {
        await api.settings.updateBranding(name.trim());
      }
      if (logoBase64) {
        const result = await api.settings.uploadLogo(logoBase64);
        if (onSaved && result.logoUrl) {
          onSaved({ logoUrl: result.logoUrl });
        }
        setLogoBase64(null);
      }
      if (bgBase64) {
        const result = await api.settings.uploadLoginBg(bgBase64);
        if (onSaved && result.loginBgUrl) {
          onSaved({ loginBgUrl: result.loginBgUrl });
        }
        setBgBase64(null);
      }
      if (Number(tip) !== Number(tipPercent)) {
        await api.settings.updateTipConfig(Number(tip));
      }
      await api.settings.setTipExcludedMethods({ excludedMethods });
      toast.success('Configuración guardada');
    } catch (error) {
      toast.error(error.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Configuración General
        </h2>
        <div className="bg-white rounded-xl p-4 space-y-6">
          {/* Logo upload */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Logo del Restaurante
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-20 h-20 rounded-xl border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden bg-gray-50 shrink-0">
                {logoPreview ? (
                  <img
                    src={logoPreview}
                    alt="Logo"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <svg className="w-8 h-8 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="3" y="3" width="18" height="18" rx="4" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="M21 15l-5-5L5 21" />
                  </svg>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="text-sm px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  {logoPreview ? 'Cambiar imagen' : 'Seleccionar imagen'}
                </button>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="text-sm px-3 py-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    Quitar logo
                  </button>
                )}
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
                <span className="text-xs text-gray-400">Se redimensiona a 300px máx. Formato WebP</span>
              </div>
            </div>
          </div>

          {/* Background image upload */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Fondo de pantalla de inicio de sesión
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-32 h-20 rounded-xl border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden bg-gray-50 shrink-0">
                {bgPreview ? (
                  <img
                    src={bgPreview}
                    alt="Fondo login"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <svg className="w-8 h-8 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <path d="M8 21h8M12 17v4" />
                  </svg>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => bgInputRef.current?.click()}
                  className="text-sm px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  {bgPreview ? 'Cambiar imagen' : 'Seleccionar imagen'}
                </button>
                {bgPreview && (
                  <button
                    type="button"
                    onClick={handleRemoveBg}
                    className="text-sm px-3 py-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    Quitar fondo
                  </button>
                )}
                <input
                  ref={bgInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleBgChange}
                  className="hidden"
                />
                <span className="text-xs text-gray-400">Se redimensiona a 1920px máx. Recomendado 16:9</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nombre del Restaurante
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mi Restaurante"
              className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Porcentaje de Propina (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={tip}
              onFocus={e => e.target.select()}
              onChange={(e) => setTip(e.target.value === '' ? 0 : Number(e.target.value))}
              className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Métodos que NO generan propina
            </label>
            <p className="text-xs text-gray-400 mb-2">Selecciona los métodos de pago que excluyen la propina</p>
            <div className="space-y-2">
              {(paymentMethods||[]).map(pm => {
                const isExcluded = excludedMethods.includes(pm.code);
                return (
                  <label key={pm.code} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isExcluded}
                      onChange={() => {
                        setExcludedMethods(prev =>
                          isExcluded ? prev.filter(c => c !== pm.code) : [...prev, pm.code]
                        );
                      }}
                      className="w-4 h-4 text-red-600 rounded focus:ring-red-500"
                    />
                    <span className="text-sm text-gray-700">{pm.label}</span>
                    {isExcluded && <span className="text-xs text-red-500 ml-auto">Sin propina</span>}
                  </label>
                );
              })}
              {(!paymentMethods || paymentMethods.length === 0) && (
                <p className="text-xs text-gray-400">No hay métodos de pago configurados</p>
              )}
            </div>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full bg-gradient-to-r from-blue-600 to-blue-500 text-white py-3 rounded-xl font-medium flex items-center justify-center gap-2 hover:from-blue-500 hover:to-blue-400 transition-all disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Guardar Cambios
              </>
            )}
          </button>
        </div>
      </div>

      {isSuperadmin && <Superadmin2FACard />}

      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Acerca de
        </h2>
        <div className="bg-white rounded-xl p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-700 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-gray-900">SamaPos</p>
              <p className="text-xs text-gray-500 font-mono">
                {APP_VERSION_INFO.version} · Build {APP_VERSION_INFO.hash}
                {APP_VERSION_INFO.formattedBuildTime ? ` (${APP_VERSION_INFO.formattedBuildTime})` : ''}
              </p>
            </div>
          </div>
          <p className="text-sm text-gray-500">
            Sistema de punto de venta para restaurantes
          </p>
        </div>
      </div>
    </div>
  );
}

function Superadmin2FACard() {
  const toast = useToast();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Estado de configuración inicial (QR + código manual)
  const [setupData, setSetupData] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Códigos de respaldo recién generados (se muestran solo una vez)
  const [newBackupCodes, setNewBackupCodes] = useState([]);
  const [copiedBackups, setCopiedBackups] = useState(false);

  // Acciones sobre 2FA activo ('regen' | 'disable' | null)
  const [manageAction, setManageAction] = useState(null);
  const [manageCode, setManageCode] = useState('');

  const loadStatus = async () => {
    try {
      const res = await api.auth2fa.getStatus();
      setStatus(res);
    } catch (_) {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleStartSetup = async () => {
    setBusy(true);
    try {
      const res = await api.auth2fa.beginSetup();
      const dataUrl = await QRCode.toDataURL(res.otpauthUri, {
        width: 220,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setSetupData(res);
      setQrDataUrl(dataUrl);
      setConfirmCode('');
      setNewBackupCodes([]);
    } catch (e) {
      toast.error(e.message || 'No se pudo iniciar la configuración 2FA');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSetup = async (e) => {
    e?.preventDefault();
    if (!confirmCode.trim()) {
      toast.error('Ingresa el código de 6 dígitos de Google Authenticator');
      return;
    }
    setBusy(true);
    try {
      const res = await api.auth2fa.confirmSetup(confirmCode.trim());
      setNewBackupCodes(res.backupCodes || []);
      setSetupData(null);
      setQrDataUrl('');
      setConfirmCode('');
      toast.success('Google Authenticator activado');
      await loadStatus();
    } catch (e) {
      toast.error(e.message || 'Código inválido');
    } finally {
      setBusy(false);
    }
  };

  const handleManageSubmit = async (e) => {
    e?.preventDefault();
    if (!manageCode.trim()) {
      toast.error('Ingresa tu código 2FA actual');
      return;
    }
    setBusy(true);
    try {
      if (manageAction === 'regen') {
        const res = await api.auth2fa.regenerateBackupCodes(manageCode.trim());
        setNewBackupCodes(res.backupCodes || []);
        toast.success('Nuevos 8 códigos de respaldo generados');
      } else if (manageAction === 'disable') {
        await api.auth2fa.disable(manageCode.trim());
        setNewBackupCodes([]);
        toast.info('2FA en base de datos desactivado');
      }
      setManageAction(null);
      setManageCode('');
      await loadStatus();
    } catch (e) {
      toast.error(e.message || 'Código 2FA inválido');
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (text, onDone) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      try { document.execCommand('copy'); onDone(); } catch {}
      document.body.removeChild(el);
    }
  };

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 mb-4">
        Seguridad Superadmin (2FA)
      </h2>

      <div className="bg-white rounded-xl p-5 border border-slate-200/80 space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Cargando estado de seguridad...</span>
          </div>
        ) : (
          <>
            {/* Encabezado y estado */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  status?.enabled
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                    : 'bg-amber-50 text-amber-600 border border-amber-200'
                }`}>
                  {status?.enabled ? <ShieldCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-slate-900 text-sm">
                      Google Authenticator (TOTP)
                    </h3>
                    {status?.enabled ? (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Activo
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        No activado (Recomendado)
                      </span>
                    )}
                    {status?.envEnabled && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Clave maestra .env activa
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Protege el inicio de sesión del Superadmin y la autorización de nuevas terminales con un código que cambia cada 30 segundos.
                  </p>
                </div>
              </div>
            </div>

            {/* Info rápida de sesión inactiva + códigos restantes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2 text-slate-600">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Cierre automático Superadmin: <strong className="text-slate-800">{status?.idleTimeoutMinutes || 15} min</strong> inactivo</span>
              </div>
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2 text-slate-600">
                <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Códigos de respaldo disponibles: <strong className="text-slate-800">{status?.backupCodesRemaining ?? 0} / 8</strong></span>
              </div>
            </div>

            {/* Códigos de respaldo recién generados */}
            {newBackupCodes.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-amber-900">
                      Guarda estos 8 códigos de respaldo (solo se muestran una vez)
                    </p>
                    <p className="text-[11px] text-amber-700">
                      Cada código sirve para 1 ingreso de emergencia si pierdes tu teléfono.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(newBackupCodes.join('\n'), () => {
                        setCopiedBackups(true);
                        toast.success('Códigos copiados');
                        setTimeout(() => setCopiedBackups(false), 2000);
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    {copiedBackups ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedBackups ? 'Copiados' : 'Copiar los 8 códigos'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {newBackupCodes.map((code) => (
                    <div
                      key={code}
                      className="bg-white border border-amber-200/80 rounded-lg py-1.5 px-2 text-center font-mono text-xs font-bold text-slate-800 select-all"
                    >
                      {code}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Flujo de vinculación con QR local */}
            {setupData ? (
              <form onSubmit={handleConfirmSetup} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {qrDataUrl && (
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs shrink-0">
                      <img src={qrDataUrl} alt="QR Google Authenticator" className="w-44 h-44" />
                    </div>
                  )}
                  <div className="space-y-2.5 flex-1 min-w-0 text-center sm:text-left">
                    <p className="text-sm font-bold text-slate-900">
                      1. Escanea este QR en Google Authenticator o Authy
                    </p>
                    <p className="text-xs text-slate-500">
                      El código QR se generó 100% local en este navegador. Si no puedes escanearlo, ingresa esta clave manual:
                    </p>
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <code className="font-mono text-xs font-bold text-slate-800 break-all flex-1 select-all">
                        {setupData.secret}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(setupData.secret, () => {
                            setCopiedSecret(true);
                            toast.success('Clave copiada');
                            setTimeout(() => setCopiedSecret(false), 1800);
                          })
                        }
                        className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
                        title="Copiar clave"
                      >
                        {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    2. Ingresa el código de 6 dígitos que muestra la app para confirmar:
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={confirmCode}
                      onChange={(e) => setConfirmCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="flex-1 bg-white border border-slate-300 focus:border-blue-500 rounded-xl px-4 py-2.5 text-center font-mono text-lg font-bold tracking-[0.25em] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || confirmCode.length !== 6}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                      <span>Activar 2FA</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { setSetupData(null); setQrDataUrl(''); setConfirmCode(''); }}
                      className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-sm font-medium cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              </form>
            ) : !status?.dbEnabled ? (
              <button
                type="button"
                onClick={handleStartSetup}
                disabled={busy}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>Activar Google Authenticator (2FA)</span>
              </button>
            ) : (
              <div className="space-y-3">
                {manageAction ? (
                  <form onSubmit={handleManageSubmit} className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-700">
                      {manageAction === 'regen'
                        ? 'Ingresa tu código 2FA actual para generar 8 nuevos códigos de respaldo (los anteriores dejarán de servir):'
                        : 'Ingresa tu código 2FA actual para confirmar que deseas desactivar 2FA:'}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={manageCode}
                        onChange={(e) => setManageCode(e.target.value.toUpperCase().slice(0, 12))}
                        placeholder="Código 2FA (6 dígitos)"
                        className="flex-1 bg-white border border-slate-300 focus:border-blue-500 rounded-xl px-3 py-2 text-center font-mono text-sm font-bold tracking-widest outline-none"
                      />
                      <button
                        type="submit"
                        disabled={busy || !manageCode.trim()}
                        className={`px-4 py-2 rounded-xl text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                          manageAction === 'disable'
                            ? 'bg-rose-600 hover:bg-rose-700'
                            : 'bg-indigo-600 hover:bg-indigo-700'
                        }`}
                      >
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{manageAction === 'disable' ? 'Confirmar Desactivación' : 'Regenerar Códigos'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setManageAction(null); setManageCode(''); }}
                        className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-medium cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => { setManageAction('regen'); setManageCode(''); }}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Regenerar códigos de respaldo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setManageAction('disable'); setManageCode(''); }}
                      className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/70 text-xs font-semibold cursor-pointer"
                    >
                      Desactivar 2FA
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Nota de recuperación por SSH / VPS */}
            <div className="pt-2 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
              <Terminal className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>
                Comandos VPS: <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-700">npm run license:code</code> (activar primera/nueva terminal) · <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-700">npm run superadmin:reset-2fa</code> (emergencia si pierdes el teléfono).
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
