/**
 * LicensesTab.jsx
 *
 * Centro de Control de Licencias y Terminales Autorizadas — SamaPos
 * Rediseñado con Stitch MCP: KPIs reales, bandeja prioritaria de pendientes,
 * detección de posibles duplicados, limpieza masiva selectiva, filtros avanzados
 * y actualización en tiempo real por Socket.IO.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  ShieldOff,
  Monitor,
  Smartphone,
  Laptop,
  Utensils,
  Check,
  X,
  RefreshCw,
  Plus,
  Clock,
  AlertTriangle,
  Copy,
  Edit2,
  RotateCcw,
  Search,
  Sparkles,
  Filter,
  Trash2,
  History,
  CheckCircle2,
  ArrowRight,
  Wifi,
  WifiOff,
  Infinity as InfinityIcon,
} from 'lucide-react';
import api from '../api';
import { useToast } from '../hooks/useToast';
import { useSocket } from '../hooks/useSocket';
import { getOrCreateSerial } from '../lib/terminalSerial';
import { ConfirmDialog } from './ConfirmDialog';
import { SettingsModal } from './settings/SettingsModal';
import { HorizontalScrollTabs } from './settings/HorizontalScrollTabs';

// ───────── Helpers de formato y detección de plataforma ─────────

function parsePlatform(osInfo = '') {
  const raw = String(osInfo || '');
  const lower = raw.toLowerCase();
  if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ios')) {
    return { key: 'ios', label: lower.includes('ipad') ? 'iPad / iOS' : 'iPhone / iOS', isMobile: true };
  }
  if (lower.includes('android')) {
    return { key: 'android', label: 'Android', isMobile: true };
  }
  if (lower.includes('win32') || lower.includes('win64') || lower.includes('windows')) {
    return { key: 'windows', label: 'Windows', isMobile: false };
  }
  if (lower.includes('macintel') || lower.includes('macintosh') || lower.includes('mac os')) {
    return { key: 'mac', label: 'macOS', isMobile: false };
  }
  if (lower.includes('linux')) {
    return { key: 'linux', label: 'Linux', isMobile: false };
  }
  const firstPart = raw.split('|')[0]?.trim();
  return {
    key: 'other',
    label: firstPart && !firstPart.toLowerCase().includes('unknown') ? firstPart : 'Navegador',
    isMobile: false,
  };
}

function formatDeviceName(t) {
  if (!t) return 'Terminal';
  if (t.label && t.label.trim()) return t.label.trim();
  const plat = parsePlatform(t.os_info);
  if (plat.key !== 'other') {
    return `${plat.label} #${t.id}`;
  }
  return `Terminal #${t.id || (t.serial ? t.serial.slice(0, 8) : '')}`;
}

function fmtLicenseDate(d) {
  if (!d) return 'Sin vencimiento';
  try {
    return new Date(d).toLocaleDateString('es', { dateStyle: 'medium' });
  } catch {
    return String(d);
  }
}

function fmtActivityDate(d) {
  if (!d) return 'Sin registro';
  try {
    return new Date(d).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return String(d);
  }
}

function timeAgo(date) {
  if (!date) return 'Nunca';
  try {
    const diff = Date.now() - new Date(date).getTime();
    if (diff < 0) return 'Hace segundos';
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'Hace segundos';
    if (min < 60) return `Hace ${min} min`;
    const hrs = Math.floor(min / 60);
    if (hrs < 24) return `Hace ${hrs} h`;
    const days = Math.floor(hrs / 24);
    return `Hace ${days} d`;
  } catch {
    return '—';
  }
}

// Heartbeat activo cada 25s → consideramos "En línea ahora" si status === 'active' y último latido < 2.5 min
function isTerminalOnline(terminal) {
  if (!terminal || terminal.status !== 'active') return false;
  const ts = terminal.last_seen_at || terminal.last_online_at;
  if (!ts) return false;
  try {
    const diff = Date.now() - new Date(ts).getTime();
    return diff >= -60000 && diff < 150000; // < 2.5 min
  } catch {
    return false;
  }
}

function ageHours(date) {
  if (!date) return Infinity;
  return (Date.now() - new Date(date).getTime()) / (60 * 60 * 1000);
}

const STATUS_META = {
  active: {
    label: 'Activa',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  pending: {
    label: 'Pendiente',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  revoked: {
    label: 'Revocada',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  replaced: {
    label: 'Reemplazada',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

const AUDIT_LABELS = {
  'terminal.approve': 'Terminal aprobada',
  'terminal.approved': 'Terminal aprobada',
  'terminal.reject': 'Solicitud rechazada',
  'terminal.revoke': 'Terminal revocada',
  'terminal.replace': 'Terminal reemplazada',
  'terminal.delete': 'Terminal eliminada',
  'terminal.purge': 'Limpieza masiva',
  'terminal.update': 'Terminal editada',
  'terminal.request_access': 'Solicitud de acceso',
  'terminal.enroll': 'Registro inicial',
  'license.create': 'Licencia creada',
  'license.revoke': 'Licencia revocada',
};

const PRESETS = [
  {
    id: 'trial_30',
    title: 'Demo / Evaluación',
    desc: '30 días · hasta 2 terminales',
    tier: 'trial',
    max_terminals: 2,
    offline_grace_days: 7,
    notes: 'Periodo de prueba para evaluación',
  },
  {
    id: 'std_restaurant',
    title: 'Estándar Restaurante',
    desc: 'Sin vencimiento · 5 terminales activas',
    tier: 'standard',
    max_terminals: 5,
    offline_grace_days: 7,
    notes: 'Plan estándar para restaurante (5 terminales)',
  },
  {
    id: 'std_unlimited',
    title: 'Plan Pro Ilimitada',
    desc: 'Sin vencimiento · terminales ilimitadas (∞)',
    tier: 'standard',
    max_terminals: 0,
    offline_grace_days: 7,
    notes: 'Plan Pro con terminales ilimitadas',
  },
];

export function LicensesTab() {
  const toast = useToast();
  const currentSerial = useMemo(() => getOrCreateSerial(), []);

  const [licenses, setLicenses] = useState([]);
  const [terminals, setTerminals] = useState([]);
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filtros y búsqueda
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | online | pending | active | inactive
  const [typeFilter, setTypeFilter] = useState('all'); // all | pos | kds
  const [platformFilter, setPlatformFilter] = useState('all'); // all | windows | ios | android | mac | linux | other

  // Modales
  const [modalNewLicense, setModalNewLicense] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState('std_unlimited');
  const [newLicForm, setNewLicForm] = useState({
    tier: 'standard',
    max_terminals: 0,
    offline_grace_days: 7,
    notes: 'Plan Pro con terminales ilimitadas',
  });
  const [newLicTouched, setNewLicTouched] = useState(false);

  const [editTerminalModal, setEditTerminalModal] = useState(null);
  const [editForm, setEditForm] = useState({ label: '', terminal_type: 'pos' });

  const [approveModal, setApproveModal] = useState(null);
  const [approveForm, setApproveForm] = useState({ label: '', terminal_type: 'pos' });

  const [revokeModal, setRevokeModal] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');

  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [purgeOptions, setPurgeOptions] = useState({
    includeRevokedReplaced: true,
    includeStalePending: true,
    includeInactiveActive: false,
  });

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const loadData = useCallback(
    async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      else setRefreshing(true);
      try {
        const [lics, terms, aud] = await Promise.all([
          api.licenses.list(),
          api.licenseTerminals.list(),
          api.licenseAudit.list(100),
        ]);
        setLicenses(Array.isArray(lics) ? lics : []);
        setTerminals(Array.isArray(terms) ? terms : []);
        setAudit(Array.isArray(aud) ? aud : []);
      } catch (e) {
        if (e?.status !== 403 && e?.message !== 'Error 403') {
          console.error('Error loading licenses:', e);
          toast.error('Error cargando datos de licencias: ' + (e.data?.error || e.message));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadData();
    const interval = setInterval(() => loadData(true), 30000);
    return () => clearInterval(interval);
  }, [loadData]);

  useSocket({
    'license:terminal_updated': () => loadData(true),
  });

  // ───────── Métricas derivadas ─────────
  const activeLic = useMemo(() => licenses.find((l) => l.status === 'active') || null, [licenses]);
  const thisPcTerminal = useMemo(
    () => terminals.find((t) => t.serial === currentSerial) || null,
    [terminals, currentSerial]
  );

  const pendingTerminals = useMemo(
    () => terminals.filter((t) => t.status === 'pending'),
    [terminals]
  );
  const activeTerminals = useMemo(
    () => terminals.filter((t) => t.status === 'active'),
    [terminals]
  );
  const onlineTerminals = useMemo(
    () => activeTerminals.filter((t) => isTerminalOnline(t)),
    [activeTerminals]
  );
  const inactiveTerminals = useMemo(
    () => terminals.filter((t) => t.status === 'revoked' || t.status === 'replaced'),
    [terminals]
  );

  // Detección de posibles duplicados: misma IP + misma plataforma con más de 1 terminal registrada
  const duplicateTerminalIds = useMemo(() => {
    const groups = new Map();
    for (const t of terminals) {
      const ip = String(t.ip_address || '').trim();
      const plat = parsePlatform(t.os_info).key;
      if (!ip) continue;
      const key = `${ip}|${plat}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    const ids = new Set();
    for (const list of groups.values()) {
      if (list.length > 1) {
        // Marcar todas excepto la más reciente activa (o todas si hay múltiples iguales)
        const sorted = [...list].sort((a, b) => {
          const aTime = new Date(a.last_seen_at || a.first_seen_at || 0).getTime();
          const bTime = new Date(b.last_seen_at || b.first_seen_at || 0).getTime();
          return bTime - aTime;
        });
        sorted.slice(1).forEach((t) => ids.add(t.id));
      }
    }
    return ids;
  }, [terminals]);

  // Conteos exactos para el modal de limpieza
  const purgeCounts = useMemo(() => {
    const notSelf = (t) => t.serial !== currentSerial;
    const revokedReplaced = terminals.filter(
      (t) => notSelf(t) && (t.status === 'revoked' || t.status === 'replaced')
    ).length;
    const stalePending = terminals.filter(
      (t) => notSelf(t) && t.status === 'pending' && ageHours(t.last_seen_at || t.first_seen_at) >= 24
    ).length;
    const inactiveActive = terminals.filter(
      (t) => notSelf(t) && t.status === 'active' && ageHours(t.last_seen_at || t.first_seen_at) >= 30 * 24
    ).length;
    return { revokedReplaced, stalePending, inactiveActive };
  }, [terminals, currentSerial]);

  const totalCleanupSuggestions = purgeCounts.revokedReplaced + purgeCounts.stalePending + duplicateTerminalIds.size;

  const selectedPurgeCount =
    (purgeOptions.includeRevokedReplaced ? purgeCounts.revokedReplaced : 0) +
    (purgeOptions.includeStalePending ? purgeCounts.stalePending : 0) +
    (purgeOptions.includeInactiveActive ? purgeCounts.inactiveActive : 0);

  // Terminales filtradas
  const hasActiveFilters = Boolean(
    searchTerm.trim() || statusFilter !== 'all' || typeFilter !== 'all' || platformFilter !== 'all'
  );

  const resetFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setTypeFilter('all');
    setPlatformFilter('all');
  };

  const filteredTerminals = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return terminals
      .filter((t) => {
        if (statusFilter === 'online' && !isTerminalOnline(t)) return false;
        if (statusFilter === 'pending' && t.status !== 'pending') return false;
        if (statusFilter === 'active' && t.status !== 'active') return false;
        if (statusFilter === 'inactive' && !['revoked', 'replaced'].includes(t.status)) return false;

        if (typeFilter !== 'all' && String(t.terminal_type || 'pos') !== typeFilter) return false;

        const plat = parsePlatform(t.os_info);
        if (platformFilter !== 'all' && plat.key !== platformFilter) return false;

        if (q) {
          const haystack = [
            t.label,
            formatDeviceName(t),
            t.serial,
            t.ip_address,
            t.hostname,
            t.os_info,
            plat.label,
            t.terminal_type,
            STATUS_META[t.status]?.label,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Prioridad: pendientes primero, luego Esta PC, luego en línea, luego más reciente
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        if (a.serial === currentSerial) return -1;
        if (b.serial === currentSerial) return 1;
        const aOn = isTerminalOnline(a) ? 1 : 0;
        const bOn = isTerminalOnline(b) ? 1 : 0;
        if (aOn !== bOn) return bOn - aOn;
        return (
          new Date(b.last_seen_at || b.first_seen_at || 0).getTime() -
          new Date(a.last_seen_at || a.first_seen_at || 0).getTime()
        );
      });
  }, [terminals, statusFilter, typeFilter, platformFilter, searchTerm, currentSerial]);

  // ───────── Manejadores de acciones ─────────
  const handleCopySerial = async (serial) => {
    try {
      await navigator.clipboard.writeText(serial);
      toast.success('Serial copiado al portapapeles');
    } catch {
      toast.info(`Serial: ${serial}`);
    }
  };

  const openApproveModal = (t) => {
    const isThisPC = t.serial === currentSerial;
    setApproveForm({
      label: t.label || (isThisPC ? 'Servidor Principal' : formatDeviceName(t)),
      terminal_type: t.terminal_type || 'pos',
    });
    setApproveModal(t);
  };

  const handleApproveSubmit = async (e) => {
    e?.preventDefault();
    if (!approveModal) return;
    setActionBusy(true);
    try {
      await api.licenseTerminals.approve(approveModal.id, approveForm.label, approveForm.terminal_type);
      toast.success(`Terminal "${approveForm.label}" aprobada exitosamente`);
      setApproveModal(null);
      await loadData(true);
    } catch (err) {
      toast.error(err?.data?.error || err?.message || 'Error al aprobar terminal');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRejectTerminal = (t) => {
    setConfirmDialog({
      title: '¿Rechazar solicitud de acceso?',
      message: 'Esta terminal quedará bloqueada y no podrá ingresar al POS.',
      itemName: formatDeviceName(t),
      itemDetail: `IP: ${t.ip_address || 'Red local'} · ${parsePlatform(t.os_info).label}`,
      confirmText: 'Rechazar acceso',
      cancelText: 'Cancelar',
      variant: 'danger',
      icon: ShieldAlert,
      onConfirm: async () => {
        setActionBusy(true);
        try {
          await api.licenseTerminals.reject(t.id, 'Rechazada por el Super Administrador');
          toast.success(`Solicitud de "${formatDeviceName(t)}" rechazada`);
          setConfirmDialog(null);
          await loadData(true);
        } catch (err) {
          toast.error(err?.data?.error || err?.message || 'Error al rechazar solicitud');
        } finally {
          setActionBusy(false);
        }
      },
    });
  };

  const openEditModal = (t) => {
    setEditForm({
      label: t.label || '',
      terminal_type: t.terminal_type || 'pos',
    });
    setEditTerminalModal(t);
  };

  const handleEditSubmit = async (e) => {
    e?.preventDefault();
    if (!editTerminalModal) return;
    setActionBusy(true);
    try {
      await api.licenseTerminals.update(editTerminalModal.id, {
        label: editForm.label,
        terminal_type: editForm.terminal_type,
      });
      toast.success('Terminal actualizada correctamente');
      setEditTerminalModal(null);
      await loadData(true);
    } catch (err) {
      toast.error(err?.data?.error || err?.message || 'Error al actualizar terminal');
    } finally {
      setActionBusy(false);
    }
  };

  const openRevokeModal = (t) => {
    if (t.serial === currentSerial) {
      toast.warning('No puedes revocar la terminal que estás usando ahora mismo.');
      return;
    }
    setRevokeReason('');
    setRevokeModal(t);
  };

  const handleRevokeSubmit = async (e) => {
    e?.preventDefault();
    if (!revokeModal) return;
    setActionBusy(true);
    try {
      await api.licenseTerminals.revoke(revokeModal.id, revokeReason.trim() || undefined);
      toast.success(`Terminal "${formatDeviceName(revokeModal)}" revocada`);
      setRevokeModal(null);
      await loadData(true);
    } catch (err) {
      toast.error(err?.data?.error || err?.message || 'Error al revocar terminal');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReplaceTerminal = (t) => {
    if (t.serial === currentSerial) {
      toast.warning('No puedes reemplazar la terminal actual desde aquí.');
      return;
    }
    setConfirmDialog({
      title: '¿Marcar terminal como reemplazada?',
      message: 'Liberará su cupo de licencia y cerrará el acceso de este equipo para que puedas autorizar uno nuevo.',
      itemName: formatDeviceName(t),
      itemDetail: `Serial: ${t.serial.slice(0, 16)}...`,
      confirmText: 'Reemplazar',
      cancelText: 'Cancelar',
      variant: 'warning',
      icon: RotateCcw,
      onConfirm: async () => {
        setActionBusy(true);
        try {
          await api.licenseTerminals.replace(t.id);
          toast.success(`Terminal "${formatDeviceName(t)}" marcada como reemplazada`);
          setConfirmDialog(null);
          await loadData(true);
        } catch (err) {
          toast.error(err?.data?.error || err?.message || 'Error al reemplazar terminal');
        } finally {
          setActionBusy(false);
        }
      },
    });
  };

  const handleDeleteTerminal = (t) => {
    if (t.serial === currentSerial) {
      toast.warning('No puedes eliminar la terminal que estás usando actualmente.');
      return;
    }
    if (t.status === 'active') {
      toast.info('Primero revoca esta terminal antes de eliminarla permanentemente.');
      return;
    }
    setConfirmDialog({
      title: '¿Eliminar registro permanentemente?',
      message: 'Esta acción borra el registro de la lista de terminales para mantener limpio tu panel. El historial de auditoría se conserva.',
      itemName: formatDeviceName(t),
      itemDetail: `${STATUS_META[t.status]?.label || t.status} · IP: ${t.ip_address || '—'} · ${parsePlatform(t.os_info).label}`,
      confirmText: 'Eliminar permanentemente',
      cancelText: 'Cancelar',
      variant: 'danger',
      icon: Trash2,
      onConfirm: async () => {
        setActionBusy(true);
        try {
          await api.licenseTerminals.remove(t.id);
          toast.success(`Registro "${formatDeviceName(t)}" eliminado`);
          setConfirmDialog(null);
          await loadData(true);
        } catch (err) {
          toast.error(err?.data?.error || err?.message || 'Error al eliminar terminal');
        } finally {
          setActionBusy(false);
        }
      },
    });
  };

  const handlePurgeSubmit = async () => {
    if (selectedPurgeCount === 0) {
      toast.info('No hay registros que coincidan con las opciones marcadas.');
      return;
    }
    setActionBusy(true);
    try {
      const res = await api.licenseTerminals.purge({
        includeRevokedReplaced: purgeOptions.includeRevokedReplaced,
        includeStalePending: purgeOptions.includeStalePending,
        includeInactiveActive: purgeOptions.includeInactiveActive,
        stalePendingHours: 24,
        inactiveActiveDays: 30,
      });
      toast.success(`Limpieza completada: ${res?.deletedCount ?? 0} registro(s) eliminados.`);
      setPurgeModalOpen(false);
      await loadData(true);
    } catch (err) {
      toast.error(err?.data?.error || err?.message || 'Error durante la limpieza');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSelectPreset = (preset) => {
    setSelectedPreset(preset.id);
    setNewLicForm({
      tier: preset.tier,
      max_terminals: preset.max_terminals,
      offline_grace_days: preset.offline_grace_days,
      notes: preset.notes,
    });
    setNewLicTouched(true);
  };

  const handleCreateLicense = async (e) => {
    e?.preventDefault();
    setActionBusy(true);
    try {
      await api.licenses.create({
        tier: newLicForm.tier,
        max_terminals: Number(newLicForm.max_terminals) || 0,
        offline_grace_days: Number(newLicForm.offline_grace_days) || 7,
        notes: newLicForm.notes,
      });
      toast.success('Nueva licencia activada correctamente');
      setModalNewLicense(false);
      setNewLicTouched(false);
      await loadData(true);
    } catch (err) {
      toast.error(err?.data?.error || err?.message || 'Error al crear licencia');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRevokeLicense = () => {
    if (!activeLic) return;
    setConfirmDialog({
      title: '¿Revocar la licencia activa?',
      message: 'ATENCIÓN: Esto desconectará a todas las terminales activas vinculadas a esta licencia hasta que crees una nueva.',
      itemName: activeLic.tier === 'trial' ? 'Licencia Demo / Trial' : 'Licencia Estándar / Pro',
      itemDetail: `ID #${activeLic.id} · ${activeTerminals.length} terminal(es) activa(s)`,
      confirmText: 'Sí, revocar licencia',
      cancelText: 'Cancelar',
      variant: 'danger',
      icon: ShieldOff,
      onConfirm: async () => {
        setActionBusy(true);
        try {
          await api.licenses.revoke(activeLic.id, 'Revocada desde el panel de Licencias');
          toast.success('Licencia revocada');
          setConfirmDialog(null);
          await loadData(true);
        } catch (err) {
          toast.error(err?.data?.error || err?.message || 'Error al revocar licencia');
        } finally {
          setActionBusy(false);
        }
      },
    });
  };

  // Cálculo limpio de cupos para la tarjeta 2
  const licActiveCount = activeLic
    ? activeTerminals.filter((t) => Number(t.license_id) === Number(activeLic.id)).length || activeTerminals.length
    : activeTerminals.length;
  const maxTerminals = activeLic ? Number(activeLic.max_terminals || 0) : 0;
  const quotaPercent = maxTerminals > 0 ? Math.min(100, Math.round((licActiveCount / maxTerminals) * 100)) : Math.min(100, activeTerminals.length > 0 ? Math.round((onlineTerminals.length / activeTerminals.length) * 100) : 0);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center text-slate-500 gap-3">
        <RefreshCw className="w-7 h-7 animate-spin text-indigo-600" />
        <p className="text-sm font-medium">Cargando panel de licencias y terminales...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ─── 1. ENCABEZADO EJECUTIVO (Diseño Stitch MCP) ─── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Licencias y Terminales
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Administra cupos de licencia, aprueba nuevos equipos y depura registros duplicados
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPurgeModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-slate-500" />
            <span>Limpiar obsoletas</span>
            {(purgeCounts.revokedReplaced + purgeCounts.stalePending) > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                {purgeCounts.revokedReplaced + purgeCounts.stalePending}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowAuditModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold shadow-2xs transition cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span>Auditoría</span>
            <span className="text-[11px] text-slate-400 font-mono">({audit.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNewLicTouched(false);
              setModalNewLicense(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm shadow-indigo-500/20 transition active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Licencia</span>
          </button>

          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            title="Actualizar estado"
            className="p-2 rounded-xl bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 shadow-2xs transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* ─── 2. 4 TARJETAS KPI EJECUTIVAS (Diseño Stitch MCP) ─── */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Licencia Activa */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Licencia Activa</span>
            {activeLic ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Activa
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                Sin licencia
              </span>
            )}
          </div>
          <div className="mt-3">
            <div className="text-lg font-bold text-slate-900 leading-tight">
              {activeLic
                ? activeLic.tier === 'trial'
                  ? 'Demo / Evaluación'
                  : maxTerminals === 0
                    ? 'Plan Pro Ilimitada'
                    : `Plan Estándar (${maxTerminals})`
                : 'No configurada'}
            </div>
            {activeLic?.notes && (
              <p className="text-[11px] text-slate-400 truncate mt-0.5" title={activeLic.notes}>
                {activeLic.notes}
              </p>
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-medium">
              {activeLic?.valid_until ? (
                <>
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {fmtLicenseDate(activeLic.valid_until)}
                </>
              ) : (
                <>
                  <InfinityIcon className="w-3.5 h-3.5 text-indigo-500" />
                  Sin vencimiento
                </>
              )}
            </span>
            <span className="tabular-nums font-medium">{activeLic?.offline_grace_days || 7} d offline</span>
          </div>
        </div>

        {/* KPI 2: Cupo y Conexión */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Cupo y Conexión</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <span className={`w-1.5 h-1.5 rounded-full ${onlineTerminals.length > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              {onlineTerminals.length} en línea
            </span>
          </div>
          <div className="mt-3">
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {licActiveCount} {licActiveCount === 1 ? 'activa' : 'activas'} / {maxTerminals === 0 ? '∞' : maxTerminals}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  maxTerminals > 0 && licActiveCount >= maxTerminals ? 'bg-amber-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${Math.max(6, quotaPercent)}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-slate-500 font-medium">
              <span>{maxTerminals > 0 ? 'Cupo utilizado' : 'Flota conectada'}</span>
              <span className="tabular-nums">{quotaPercent}%</span>
            </div>
          </div>
        </div>

        {/* KPI 3: Este Equipo (Estado real, sin Bypass falso) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Este Equipo</span>
            {thisPcTerminal?.status === 'active' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Autorizada
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                {STATUS_META[thisPcTerminal?.status]?.label || 'Local'}
              </span>
            )}
          </div>
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <span className="text-base font-bold text-slate-900 truncate max-w-[160px]" title={thisPcTerminal?.label || 'Este Navegador'}>
              {thisPcTerminal ? formatDeviceName(thisPcTerminal) : 'Este Equipo'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[10px] font-bold">
              Esta PC
            </span>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <code className="text-[11px] font-mono text-slate-600 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-200 truncate">
              {currentSerial.slice(0, 14)}…{currentSerial.slice(-4)}
            </code>
            <button
              type="button"
              onClick={() => handleCopySerial(currentSerial)}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition cursor-pointer shrink-0"
              title="Copiar serial completo"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* KPI 4: Posibles Duplicados / Limpieza */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Duplicados y Limpieza</span>
            <Trash2 className={`w-4 h-4 ${totalCleanupSuggestions > 0 ? 'text-amber-500' : 'text-emerald-500'}`} />
          </div>
          <div className="mt-3">
            <div className="text-base font-bold text-slate-900 leading-snug">
              {totalCleanupSuggestions > 0
                ? `${totalCleanupSuggestions} registro${totalCleanupSuggestions === 1 ? '' : 's'} por revisar`
                : 'Panel limpio'}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {duplicateTerminalIds.size > 0
                ? `${duplicateTerminalIds.size} posible(s) duplicado(s) · ${purgeCounts.revokedReplaced} inactivo(s)`
                : `${purgeCounts.revokedReplaced} revocado(s) · ${purgeCounts.stalePending} pendiente(s) viejo(s)`}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setPurgeModalOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer"
            >
              <span>Revisar y limpiar</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* ─── 3. BANDEJA PRIORITARIA DE PENDIENTES (Banner Ámbar Stitch MCP) ─── */}
      {pendingTerminals.length > 0 && (
        <section className="bg-amber-50/90 border border-amber-200/90 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
              </span>
              <h3 className="text-sm font-bold text-amber-950">
                Solicitudes Pendientes de Aprobación ({pendingTerminals.length})
              </h3>
            </div>
            <span className="text-[11px] font-medium text-amber-800">
              Aprueba solo equipos reconocidos de tu restaurante
            </span>
          </div>

          <div className="space-y-2">
            {pendingTerminals.map((t) => {
              const plat = parsePlatform(t.os_info);
              return (
                <div
                  key={t.id}
                  className="bg-white/95 rounded-xl p-3.5 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-amber-100/80 text-amber-700 flex items-center justify-center shrink-0">
                      {plat.isMobile ? <Smartphone className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {formatDeviceName(t)}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          {plat.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase">
                          {t.terminal_type === 'kds' ? 'KDS' : 'POS'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono">
                        IP {t.ip_address || 'Local'} · Solicitado {timeAgo(t.first_seen_at)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openApproveModal(t)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Aprobar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectTerminal(t)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Rechazar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ─── 4. TABLA Y FILTROS DE DISPOSITIVOS Y TERMINALES ─── */}
      <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Cabecera + Barra de Filtros */}
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Dispositivos y Terminales</h3>
              <p className="text-xs text-slate-500">
                Control de cajas POS, pantallas de cocina (KDS) y dispositivos móviles autorizados
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full self-start sm:self-auto tabular-nums">
              {filteredTerminals.length} de {terminals.length} mostrados
            </span>
          </div>

          {/* Pestañas segmentadas con scroll horizontal seguro */}
          <HorizontalScrollTabs
            className="bg-slate-100/90 rounded-xl border border-slate-200/80 overflow-hidden w-full sm:w-fit max-w-full"
            innerClassName="flex items-center gap-1 p-1"
            fadeFrom="from-slate-100"
            ariaLabel="Filtrar terminales por estado"
          >
            {[
              { id: 'all', label: 'Todas', count: terminals.length },
              { id: 'online', label: 'En línea', count: onlineTerminals.length, dot: 'bg-emerald-500' },
              { id: 'pending', label: 'Pendientes', count: pendingTerminals.length, dot: pendingTerminals.length > 0 ? 'bg-amber-500' : null },
              { id: 'active', label: 'Activas', count: activeTerminals.length },
              { id: 'inactive', label: 'Revocadas / Inactivas', count: inactiveTerminals.length },
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {tab.dot && <span className={`w-1.5 h-1.5 rounded-full ${tab.dot}`} />}
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </HorizontalScrollTabs>

          {/* Buscador + Selectores de Tipo y Plataforma */}
          <div className="flex flex-col md:flex-row gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por nombre, IP, serial o plataforma (iPhone, Windows, Android)..."
                className="w-full pl-10 pr-9 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="flex-1 md:w-36 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                aria-label="Filtrar por tipo de terminal"
              >
                <option value="all">Tipo: Todos</option>
                <option value="pos">POS (Caja)</option>
                <option value="kds">KDS (Cocina)</option>
              </select>

              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="flex-1 md:w-44 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                aria-label="Filtrar por plataforma"
              >
                <option value="all">Plataforma: Todas</option>
                <option value="windows">Windows</option>
                <option value="ios">iPhone / iPad</option>
                <option value="android">Android</option>
                <option value="mac">macOS</option>
                <option value="linux">Linux</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold whitespace-nowrap transition cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Estado vacío */}
        {filteredTerminals.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <Monitor className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              {hasActiveFilters ? 'No hay terminales con estos filtros' : 'Aún no hay terminales registradas'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {hasActiveFilters
                ? 'Prueba limpiar los filtros o cambiar el texto de búsqueda.'
                : 'Las nuevas terminales aparecerán aquí únicamente cuando soliciten acceso.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            {/* ── Vista Desktop (Tabla limpia estilo Stitch) ── */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-5">Dispositivo</th>
                    <th className="py-3 px-4">Identificador</th>
                    <th className="py-3 px-4">Red y Conexión</th>
                    <th className="py-3 px-4">Última Actividad</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredTerminals.map((t) => {
                    const isThisPC = t.serial === currentSerial;
                    const onlineNow = isTerminalOnline(t);
                    const plat = parsePlatform(t.os_info);
                    const isDup = duplicateTerminalIds.has(t.id) && !isThisPC;
                    const stMeta = STATUS_META[t.status] || STATUS_META.revoked;

                    return (
                      <tr
                        key={t.id}
                        className={`hover:bg-slate-50/80 transition-colors ${isThisPC ? 'bg-indigo-50/25' : ''}`}
                      >
                        {/* Dispositivo */}
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                                isThisPC
                                  ? 'bg-indigo-50 text-indigo-600 border-indigo-200/70'
                                  : t.terminal_type === 'kds'
                                    ? 'bg-orange-50 text-orange-600 border-orange-200/70'
                                    : 'bg-slate-100 text-slate-600 border-slate-200/70'
                              }`}
                            >
                              {t.terminal_type === 'kds' ? (
                                <Utensils className="w-4 h-4" />
                              ) : plat.isMobile ? (
                                <Smartphone className="w-4 h-4" />
                              ) : (
                                <Monitor className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-900 text-sm">
                                  {formatDeviceName(t)}
                                </span>
                                {isThisPC && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">
                                    <Sparkles className="w-2.5 h-2.5" /> Esta PC
                                  </span>
                                )}
                                {isDup && (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200"
                                    title="Misma IP y plataforma que otro equipo más reciente"
                                  >
                                    Posible duplicado
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                                <span>{t.terminal_type === 'kds' ? 'Pantalla Cocina (KDS)' : 'Punto de Venta (POS)'}</span>
                                <span>·</span>
                                <span>#{t.id}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Identificador */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col items-start gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopySerial(t.serial)}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-mono text-[11px] transition cursor-pointer"
                              title={`Copiar serial: ${t.serial}`}
                            >
                              <span>{t.serial.slice(0, 14)}…</span>
                              <Copy className="w-3 h-3 text-slate-400" />
                            </button>
                            <span className="text-[11px] text-slate-500 font-medium">{plat.label}</span>
                          </div>
                        </td>

                        {/* Red y Conexión */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5 font-mono text-xs text-slate-800">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  onlineNow ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'
                                }`}
                              />
                              <span>{t.ip_address || '—'}</span>
                            </div>
                            <span
                              className={`text-[11px] font-medium ${
                                onlineNow ? 'text-emerald-600' : 'text-slate-400'
                              }`}
                            >
                              {onlineNow ? 'En línea ahora' : 'Desconectada'}
                            </span>
                          </div>
                        </td>

                        {/* Última Actividad */}
                        <td className="py-3.5 px-4">
                          <div className="text-xs font-semibold text-slate-800">
                            {timeAgo(t.last_seen_at || t.first_seen_at)}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {fmtActivityDate(t.last_seen_at || t.first_seen_at)}
                          </div>
                        </td>

                        {/* Estado */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${stMeta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dotClass}`} />
                            {stMeta.label}
                          </span>
                        </td>

                        {/* Acciones */}
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {t.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openApproveModal(t)}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                                >
                                  Aprobar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectTerminal(t)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold transition cursor-pointer"
                                >
                                  Rechazar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTerminal(t)}
                                  title="Eliminar solicitud"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}

                            {t.status === 'active' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(t)}
                                  title="Editar nombre o tipo"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                {!isThisPC && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleReplaceTerminal(t)}
                                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
                                    >
                                      Reemplazar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openRevokeModal(t)}
                                      title="Revocar acceso"
                                      className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                                    >
                                      <ShieldOff className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </>
                            )}

                            {(t.status === 'revoked' || t.status === 'replaced') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openApproveModal(t)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold transition cursor-pointer"
                                >
                                  Reactivar
                                </button>
                                {!isThisPC && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteTerminal(t)}
                                    title="Eliminar permanentemente"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ── Vista Móvil (Tarjetas optimizadas) ── */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredTerminals.map((t) => {
                const isThisPC = t.serial === currentSerial;
                const onlineNow = isTerminalOnline(t);
                const plat = parsePlatform(t.os_info);
                const isDup = duplicateTerminalIds.has(t.id) && !isThisPC;
                const stMeta = STATUS_META[t.status] || STATUS_META.revoked;

                return (
                  <div key={t.id} className={`p-4 space-y-3 ${isThisPC ? 'bg-indigo-50/25' : ''}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                          {t.terminal_type === 'kds' ? (
                            <Utensils className="w-4 h-4" />
                          ) : plat.isMobile ? (
                            <Smartphone className="w-4 h-4" />
                          ) : (
                            <Monitor className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 truncate">
                              {formatDeviceName(t)}
                            </span>
                            {isThisPC && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">
                                Esta PC
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {plat.label} · {t.terminal_type === 'kds' ? 'KDS' : 'POS'} · #{t.id}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${stMeta.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dotClass}`} />
                        {stMeta.label}
                      </span>
                    </div>

                    {isDup && (
                      <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Posible duplicado (misma IP y dispositivo)</span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Red & IP</span>
                        <span className="font-mono text-slate-700 flex items-center gap-1 mt-0.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${onlineNow ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          {t.ip_address || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Actividad</span>
                        <span className="text-slate-700 font-medium block mt-0.5">
                          {timeAgo(t.last_seen_at || t.first_seen_at)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopySerial(t.serial)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-600 font-mono text-[11px] cursor-pointer"
                      >
                        <span>{t.serial.slice(0, 10)}…</span>
                        <Copy className="w-3 h-3" />
                      </button>

                      <div className="flex items-center gap-1.5">
                        {t.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openApproveModal(t)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                            >
                              Aprobar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectTerminal(t)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </>
                        )}
                        {t.status === 'active' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(t)}
                              className="p-2 rounded-lg bg-slate-100 text-slate-700 cursor-pointer"
                              title="Editar"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {!isThisPC && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleReplaceTerminal(t)}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                                >
                                  Reemplazar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRevokeModal(t)}
                                  className="p-2 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                                  title="Revocar"
                                >
                                  <ShieldOff className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </>
                        )}
                        {(t.status === 'revoked' || t.status === 'replaced') && (
                          <>
                            <button
                              type="button"
                              onClick={() => openApproveModal(t)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold cursor-pointer"
                            >
                              Reactivar
                            </button>
                            {!isThisPC && (
                              <button
                                type="button"
                                onClick={() => handleDeleteTerminal(t)}
                                className="p-2 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Pie sutil con opción de revocar licencia activa */}
        {activeLic && (
          <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Licencia activa #{activeLic.id} · Creada {fmtLicenseDate(activeLic.created_at)}
            </span>
            <button
              type="button"
              onClick={handleRevokeLicense}
              className="text-rose-600 hover:text-rose-700 font-semibold hover:underline cursor-pointer"
            >
              Revocar licencia actual
            </button>
          </div>
        )}
      </section>

      {/* ─── MODAL: LIMPIAR TERMINALES OBSOLETAS / DUPLICADAS ─── */}
      {purgeModalOpen && (
        <SettingsModal
          onClose={() => setPurgeModalOpen(false)}
          title="Limpiar Terminales Obsoletas"
          subtitle="Elimina registros antiguos o duplicados sin afectar tu equipo actual"
          disabled={actionBusy}
          maxWidth="sm:max-w-md"
          footer={({ requestClose }) => (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={requestClose}
                disabled={actionBusy}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handlePurgeSubmit}
                disabled={actionBusy || selectedPurgeCount === 0}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
              >
                {actionBusy ? 'Limpiando...' : `Eliminar (${selectedPurgeCount})`}
              </button>
            </div>
          )}
        >
          <div className="space-y-3">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer hover:bg-slate-50 transition">
              <input
                type="checkbox"
                checked={purgeOptions.includeRevokedReplaced}
                onChange={(e) =>
                  setPurgeOptions((p) => ({ ...p, includeRevokedReplaced: e.target.checked }))
                }
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">Revocadas y Reemplazadas</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-xs font-bold tabular-nums">
                    {purgeCounts.revokedReplaced}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Equipos bloqueados o ya sustituidos que solo ocupan espacio visual.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer hover:bg-slate-50 transition">
              <input
                type="checkbox"
                checked={purgeOptions.includeStalePending}
                onChange={(e) =>
                  setPurgeOptions((p) => ({ ...p, includeStalePending: e.target.checked }))
                }
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">Pendientes abandonadas (+24 h)</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold tabular-nums">
                    {purgeCounts.stalePending}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Solicitudes de acceso antiguas que nunca fueron aprobadas.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 cursor-pointer hover:bg-amber-50 transition">
              <input
                type="checkbox"
                checked={purgeOptions.includeInactiveActive}
                onChange={(e) =>
                  setPurgeOptions((p) => ({ ...p, includeInactiveActive: e.target.checked }))
                }
                className="mt-0.5 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-amber-950">Activas sin conexión (+30 días)</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-900 text-xs font-bold tabular-nums">
                    {purgeCounts.inactiveActive}
                  </span>
                </div>
                <p className="text-xs text-amber-800 mt-0.5">
                  Desmarcado por defecto para no borrar cajas o tablets de respaldo sin querer.
                </p>
              </div>
            </label>

            <p className="text-[11px] text-slate-400 pt-1">
              Tu equipo actual (<strong>Esta PC</strong>) siempre queda protegido y nunca se eliminará.
            </p>
          </div>
        </SettingsModal>
      )}

      {/* ─── MODAL: APROBAR / REACTIVAR TERMINAL ─── */}
      {approveModal && (
        <SettingsModal
          onClose={() => setApproveModal(null)}
          title={approveModal.status === 'pending' ? 'Aprobar Terminal' : 'Reactivar Terminal'}
          subtitle={`IP ${approveModal.ip_address || 'Local'} · ${parsePlatform(approveModal.os_info).label}`}
          disabled={actionBusy}
          maxWidth="sm:max-w-md"
          footer={({ requestClose }) => (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={requestClose}
                disabled={actionBusy}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="approve-terminal-form"
                disabled={actionBusy || !approveForm.label.trim()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
              >
                {actionBusy ? 'Autorizando...' : 'Confirmar y Autorizar'}
              </button>
            </div>
          )}
        >
          <form id="approve-terminal-form" onSubmit={handleApproveSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Nombre descriptivo</label>
              <input
                type="text"
                value={approveForm.label}
                onChange={(e) => setApproveForm((f) => ({ ...f, label: e.target.value }))}
                placeholder="Ej. Caja Principal, Tablet Terraza, KDS Cocina"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Tipo de equipo</label>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: 'pos', label: 'Punto de Venta (POS)', icon: Monitor },
                  { id: 'kds', label: 'Pantalla Cocina (KDS)', icon: Utensils },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = approveForm.terminal_type === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setApproveForm((f) => ({ ...f, terminal_type: opt.id }))}
                      className={`p-3 rounded-xl border text-left flex items-center gap-2 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </form>
        </SettingsModal>
      )}

      {/* ─── MODAL: EDITAR TERMINAL ─── */}
      {editTerminalModal && (
        <SettingsModal
          onClose={() => setEditTerminalModal(null)}
          title="Editar Terminal"
          subtitle={`Serial ${editTerminalModal.serial.slice(0, 16)}…`}
          isDirty={
            editForm.label !== (editTerminalModal.label || '') ||
            editForm.terminal_type !== (editTerminalModal.terminal_type || 'pos')
          }
          disabled={actionBusy}
          maxWidth="sm:max-w-md"
          footer={({ requestClose }) => (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={requestClose}
                disabled={actionBusy}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="edit-terminal-form"
                disabled={actionBusy || !editForm.label.trim()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
              >
                {actionBusy ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          )}
        >
          <form id="edit-terminal-form" onSubmit={handleEditSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Nombre de la terminal</label>
              <input
                type="text"
                value={editForm.label}
                onChange={(e) => setEditForm((f) => ({ ...f, label: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Tipo de equipo</label>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: 'pos', label: 'Punto de Venta (POS)', icon: Monitor },
                  { id: 'kds', label: 'Pantalla Cocina (KDS)', icon: Utensils },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = editForm.terminal_type === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditForm((f) => ({ ...f, terminal_type: opt.id }))}
                      className={`p-3 rounded-xl border text-left flex items-center gap-2 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </form>
        </SettingsModal>
      )}

      {/* ─── MODAL: REVOCAR TERMINAL ─── */}
      {revokeModal && (
        <SettingsModal
          onClose={() => setRevokeModal(null)}
          title="Revocar Acceso de Terminal"
          subtitle={formatDeviceName(revokeModal)}
          isDirty={Boolean(revokeReason.trim())}
          disabled={actionBusy}
          maxWidth="sm:max-w-md"
          footer={({ requestClose }) => (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={requestClose}
                disabled={actionBusy}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="revoke-terminal-form"
                disabled={actionBusy}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
              >
                {actionBusy ? 'Revocando...' : 'Confirmar Revocación'}
              </button>
            </div>
          )}
        >
          <form id="revoke-terminal-form" onSubmit={handleRevokeSubmit} className="space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              Esta terminal perderá acceso inmediatamente en su próximo latido (máximo 25 segundos). Después podrás reactivarla o eliminar su registro.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Motivo (opcional)</label>
              <input
                type="text"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Ej. Dispositivo duplicado, tablet extraviada..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-rose-500"
              />
            </div>
          </form>
        </SettingsModal>
      )}

      {/* ─── MODAL: NUEVA LICENCIA ─── */}
      {modalNewLicense && (
        <SettingsModal
          onClose={() => setModalNewLicense(false)}
          title="Nueva Licencia"
          subtitle="Las terminales activas migrarán automáticamente a la nueva licencia"
          isDirty={newLicTouched}
          disabled={actionBusy}
          maxWidth="sm:max-w-lg"
          footer={({ requestClose }) => (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={requestClose}
                disabled={actionBusy}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="new-license-form"
                disabled={actionBusy}
                className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
              >
                {actionBusy ? 'Creando...' : 'Activar Licencia'}
              </button>
            </div>
          )}
        >
          <form id="new-license-form" onSubmit={handleCreateLicense} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PRESETS.map((p) => {
                const active = selectedPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-500/30'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">{p.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{p.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cupo de terminales (0 = ∞)
                </label>
                <input
                  type="number"
                  min={0}
                  value={newLicForm.max_terminals}
                  onChange={(e) => {
                    setNewLicTouched(true);
                    setNewLicForm((f) => ({ ...f, max_terminals: e.target.value }));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Días gracia offline</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={newLicForm.offline_grace_days}
                  onChange={(e) => {
                    setNewLicTouched(true);
                    setNewLicForm((f) => ({ ...f, offline_grace_days: e.target.value }));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Notas</label>
              <input
                type="text"
                value={newLicForm.notes}
                onChange={(e) => {
                  setNewLicTouched(true);
                  setNewLicForm((f) => ({ ...f, notes: e.target.value }));
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </form>
        </SettingsModal>
      )}

      {/* ─── MODAL: HISTORIAL DE AUDITORÍA ─── */}
      {showAuditModal && (
        <SettingsModal
          onClose={() => setShowAuditModal(false)}
          title="Auditoría de Licencias y Terminales"
          subtitle="Últimos 100 eventos de seguridad y autorización"
          maxWidth="sm:max-w-2xl"
        >
          {audit.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">Aún no hay eventos registrados.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {audit.map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800">
                      {AUDIT_LABELS[ev.action] || ev.action}
                    </span>
                    {ev.actor_name && (
                      <span className="text-slate-500"> · por {ev.actor_name}</span>
                    )}
                    {ev.terminal_id && (
                      <span className="text-slate-400"> · Terminal #{ev.terminal_id}</span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {fmtActivityDate(ev.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SettingsModal>
      )}

      {/* ─── DIÁLOGO DE CONFIRMACIÓN GENERAL ─── */}
      {confirmDialog && (
        <ConfirmDialog
          isOpen={true}
          title={confirmDialog.title}
          message={confirmDialog.message}
          itemName={confirmDialog.itemName}
          itemDetail={confirmDialog.itemDetail}
          confirmText={confirmDialog.confirmText}
          cancelText={confirmDialog.cancelText}
          variant={confirmDialog.variant}
          icon={confirmDialog.icon}
          loading={actionBusy}
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => !actionBusy && setConfirmDialog(null)}
        />
      )}
    </div>
  );
}

export default LicensesTab;
