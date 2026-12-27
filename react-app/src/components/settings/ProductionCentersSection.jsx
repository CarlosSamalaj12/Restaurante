import { useState, useEffect, useRef } from 'react';
import { m } from 'framer-motion';
import api from '../../api';
import { useToast } from '../../hooks/useToast';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { ConfirmDialog } from '../ConfirmDialog';
import { SettingsModal } from './SettingsModal';
import {
  Loader2,
  Plus,
  Edit,
  Trash2,
  Printer,
  Tv,
  Lock,
  Unlock,
  Sparkles,
  AlertCircle,
  X
} from 'lucide-react';
import { CenterIconBadge } from '../../utils/productIcons';

export function ProductionCentersSection({ productionCenters, centers, printers = [], onReload }) {
  const { user } = useAuth();
  const isSuperadmin = String(user?.role || '').toLowerCase() === 'superadmin';

  const [showWizard, setShowWizard] = useState(false);
  const [editingCenter, setEditingCenter] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [testing, setTesting] = useState(null);
  const toast = useToast();

  // Control de Módulo KDS (Pantallas de Cocina)
  const [kdsEnabled, setKdsEnabled] = useState(true);
  const [kdsLoading, setKdsLoading] = useState(true);
  const [togglingKds, setTogglingKds] = useState(false);

  const [confirmKdsDialog, setConfirmKdsDialog] = useState({
    isOpen: false,
    title: '',
    message: '',
    itemName: '',
    itemDetail: '',
    confirmText: 'Aceptar',
    cancelText: 'Cancelar',
    variant: 'danger',
    loading: false,
    onConfirm: () => {},
  });

  const closeKdsConfirm = () => {
    setConfirmKdsDialog(prev => ({ ...prev, isOpen: false, loading: false }));
  };

  useEffect(() => {
    let isMounted = true;
    const fetchKdsStatus = async () => {
      try {
        const res = await api.kds.getStatus();
        if (isMounted && res) {
          setKdsEnabled(Boolean(res.enabled));
        }
      } catch (err) {
        console.warn('Could not fetch KDS status:', err.message);
      } finally {
        if (isMounted) setKdsLoading(false);
      }
    };
    fetchKdsStatus();
    return () => { isMounted = false; };
  }, []);

  useSocket({
    'settings:module_kds_toggled': ({ enabled }) => {
      setKdsEnabled(Boolean(enabled));
    },
  });

  const handleToggleKds = (enable) => {
    if (!isSuperadmin) return;
    setConfirmKdsDialog({
      isOpen: true,
      title: enable ? '¿Activar Módulo de Pantallas KDS?' : '¿Desactivar Módulo de Pantallas KDS?',
      message: enable
        ? 'Se habilitarán las pantallas de cocina en tiempo real para todas las estaciones. Los pedidos se visualizarán al instante en los monitores de cocina y barra.'
        : 'Al desactivar el módulo, las pantallas KDS se bloquearán y dejarán de mostrar pedidos. Las comandas continuarán imprimiéndose en los tickets físicos normalmente.',
      itemName: enable ? 'Módulo: Pantallas de Cocina (KDS)' : 'Desactivación de KDS',
      itemDetail: enable ? 'Monitores en Cocina, Barra y Despacho' : 'Las impresoras térmicas seguirán activas',
      variant: enable ? 'success' : 'warning',
      confirmText: enable ? 'Activar KDS Ahora' : 'Desactivar KDS',
      loading: false,
      onConfirm: async () => {
        try {
          setConfirmKdsDialog(prev => ({ ...prev, loading: true }));
          setTogglingKds(true);
          const res = await api.kds.toggleModule(enable);
          setKdsEnabled(Boolean(res.enabled));
          toast.success(enable ? 'Módulo KDS activado exitosamente' : 'Módulo KDS desactivado');
          closeKdsConfirm();
        } catch (err) {
          toast.error(err.message || 'Error al cambiar estado del KDS');
          closeKdsConfirm();
        } finally {
          setTogglingKds(false);
        }
      },
    });
  };

  const handleCreated = () => {
    setShowWizard(false);
    setEditingCenter(null);
    if (onReload) onReload();
  };

  const testPrint = async (type, id, hasIp) => {
    if (!hasIp) {
      toast.error('Esta impresora no tiene IP configurada');
      return;
    }
    setTesting(id);
    try {
      await api.testPrint(type, id);
      toast.success('Página de prueba enviada');
    } catch (e) {
      toast.error(`No se pudo imprimir: ${e.message}`);
    } finally {
      setTesting(null);
    }
  };

  const handleDeleteCenter = async () => {
    if (!confirmDelete) return;
    try {
      await api.deleteProductionCenter(confirmDelete.id);
      toast.success('Centro eliminado');
      setConfirmDelete(null);
      if (onReload) onReload();
    } catch (error) {
      toast.error(error.message || 'No se pudo eliminar');
      setConfirmDelete(null);
    }
  };

  const getCenterColor = (centerName) => {
    const name = (centerName || '').toLowerCase();
    if (name.includes('cocina')) return 'from-orange-500 to-red-600';
    if (name.includes('bar')) return 'from-blue-500 to-indigo-600';
    return 'from-emerald-500 to-teal-600';
  };

  const getOperationCenterName = (centerId) => {
    if (!centerId) return null;
    const center = centers?.find(c => c.id === centerId);
    return center?.name;
  };

  return (
    <div>
      {/* Banner de Estado del Módulo KDS */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className={`w-11 h-11 shrink-0 rounded-2xl flex items-center justify-center border shadow-xs ${
            kdsEnabled
              ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
              : 'bg-amber-50 border-amber-200 text-amber-600'
          }`}>
            <Tv className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                Sistema de Pantallas de Cocina (KDS)
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                kdsEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                  : 'bg-amber-50 text-amber-700 border-amber-200/80'
              }`}>
                {kdsEnabled ? 'Premium Activo' : 'Módulo Desactivado'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
              Permite a cocineros y baristas despachar comandas interactivamente en monitores táctiles. Si se desactiva, las comandas seguirán imprimiéndose en los tickets físicos.
            </p>
          </div>
        </div>

        {isSuperadmin && (
          <div className="flex-shrink-0 w-full sm:w-auto">
            <button
              disabled={togglingKds || kdsLoading}
              onClick={() => handleToggleKds(!kdsEnabled)}
              className={`w-full sm:w-auto justify-center px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition active:scale-[0.98] cursor-pointer disabled:opacity-50 ${
                kdsEnabled
                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-500/20'
              }`}
            >
              {kdsEnabled ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Desactivar KDS</span>
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{togglingKds ? 'Activando...' : 'Activar KDS Ahora'}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-5">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Áreas de Preparación (Cocinas y Barras)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Define dónde se elaboran los pedidos (Cocina Caliente, Fría, Barra, Repostería) y sus pantallas KDS o impresoras
          </p>
        </div>
        <button
          onClick={() => setShowWizard(true)}
          className="group w-full sm:w-auto justify-center whitespace-nowrap shrink-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-md shadow-indigo-500/20 hover:shadow-lg hover:shadow-indigo-500/30 transition-all duration-200 active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 shrink-0 transition-transform group-hover:rotate-90 duration-200" />
          <span>Nueva Área de Preparación</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {productionCenters.map(center => (
          <m.div
            key={center.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="group bg-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-3.5 border border-slate-200 hover:border-slate-300 transition-all duration-200 hover:shadow-sm"
          >
            <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
              <div className="shrink-0">
                <CenterIconBadge centerName={center.name} size="md" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-slate-900 text-[15px] break-words">{center.name}</p>
                  {!center.is_active && (
                    <span className="text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 px-2.5 py-0.5 rounded-full">
                      Inactivo
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {center.printer_name ? `Impresora: ${center.printer_name}` : 'Sin impresora física'}
                </p>
                {center.printer_ip ? (
                  <p className="text-xs font-mono text-emerald-700 mt-0.5 font-medium">
                    {center.printer_ip}:{center.printer_port || 9100}
                  </p>
                ) : (
                  <p className="text-xs text-amber-600 mt-0.5">
                    Sin IP — la cocina usará el KDS en pantalla
                  </p>
                )}
                {getOperationCenterName(center.operation_center_id) && (
                  <p className="text-xs text-blue-600 mt-0.5 font-medium">
                    Centro de Venta: {getOperationCenterName(center.operation_center_id)}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-1.5 flex-shrink-0 pt-2 sm:pt-0 border-t border-slate-100 sm:border-t-0">
              <button
                onClick={() => testPrint('production_center', center.id, center.printer_ip)}
                disabled={!center.printer_ip || testing === center.id}
                title={center.printer_ip ? 'Imprimir página de prueba' : 'Configurá la IP primero'}
                className="p-2.5 rounded-xl transition-all duration-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-600 hover:text-emerald-700 border border-emerald-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:hover:scale-100"
              >
                {testing === center.id ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                ) : (
                  <Printer className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={() => {
                  setEditingCenter(center);
                  setShowWizard(true);
                }}
                title="Editar centro de producción"
                className="p-2.5 rounded-xl transition-all duration-200 bg-blue-50/70 hover:bg-blue-100 text-blue-600 hover:text-blue-700 border border-blue-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
              >
                <Edit className="w-4 h-4" />
              </button>
              <button
                onClick={() => setConfirmDelete({ id: center.id, name: center.name })}
                title="Eliminar centro de producción"
                className="p-2.5 rounded-xl transition-all duration-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </m.div>
        ))}
        
        {productionCenters.length === 0 && (
          <div className="text-center py-12 bg-gray-50 rounded-xl">
            <p className="text-gray-500">No hay centros de producción</p>
            <p className="text-sm text-gray-400 mt-1">Crea uno para empezar</p>
          </div>
        )}
      </div>

      {showWizard && (
        <ProductionCenterWizardModal
          editingCenter={editingCenter}
          centers={centers}
          printers={printers}
          onClose={() => {
            setShowWizard(false);
            setEditingCenter(null);
          }}
          onCreated={handleCreated}
        />
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <m.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl relative"
          >
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              aria-label="Cerrar"
              className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="text-center">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-8 h-8 text-red-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Eliminar centro</h3>
              <p className="text-gray-500 mb-6 break-words">
                ¿Eliminar <strong>{confirmDelete.name}</strong>?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteCenter}
                  className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </m.div>
        </div>
      )}

      {/* Diálogo de Confirmación para Activación / Desactivación de KDS */}
      <ConfirmDialog
        isOpen={confirmKdsDialog.isOpen}
        title={confirmKdsDialog.title}
        message={confirmKdsDialog.message}
        itemName={confirmKdsDialog.itemName}
        itemDetail={confirmKdsDialog.itemDetail}
        confirmText={confirmKdsDialog.confirmText}
        cancelText={confirmKdsDialog.cancelText}
        variant={confirmKdsDialog.variant}
        loading={confirmKdsDialog.loading}
        onConfirm={confirmKdsDialog.onConfirm}
        onCancel={closeKdsConfirm}
      />
    </div>
  );
}

// Production Center Wizard Modal
function ProductionCenterWizardModal({ onClose, onCreated, editingCenter, centers, printers = [] }) {
  const initialForm = {
    name: editingCenter?.name || '',
    printerId: editingCenter?.printer_id || '',
    printerName: editingCenter?.printer_name || '',
    printerIp: editingCenter?.printer_ip || '',
    printerPort: editingCenter?.printer_port || 9100,
    isActive: editingCenter?.is_active !== false,
    operationCenterId: editingCenter?.operation_center_id || ''
  };
  const [form, setForm] = useState(initialForm);
  const initialFormRef = useRef(initialForm);
  const [isManualPrinter, setIsManualPrinter] = useState(!editingCenter?.printer_id && !!editingCenter?.printer_ip);
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current);

  const handleSelectPrinter = (selectedId) => {
    if (!selectedId) {
      // Sin impresora física (KDS)
      setForm(prev => ({
        ...prev,
        printerId: '',
        printerName: '',
        printerIp: '',
        printerPort: 9100,
      }));
      setIsManualPrinter(false);
      return;
    }

    if (selectedId === 'manual') {
      setIsManualPrinter(true);
      setForm(prev => ({ ...prev, printerId: '' }));
      return;
    }

    const prn = printers.find(p => p.id === Number(selectedId));
    if (prn) {
      setForm(prev => ({
        ...prev,
        printerId: prn.id,
        printerName: prn.name,
        printerIp: prn.ip,
        printerPort: prn.port || 9100,
      }));
      setIsManualPrinter(false);
    }
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('El nombre es requerido');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        name: form.name,
        printerId: form.printerId ? Number(form.printerId) : null,
        printerName: form.printerName,
        printerIp: form.printerIp,
        printerPort: form.printerPort,
        isActive: form.isActive ? 1 : 0,
        operationCenterId: form.operationCenterId || null
      };
      if (editingCenter) {
        await api.updateProductionCenter(editingCenter.id, payload);
        toast.success('Área de preparación actualizada');
      } else {
        await api.createProductionCenter(payload);
        toast.success('Área de preparación creada con éxito');
      }
      onCreated();
    } catch (error) {
      toast.error('Error al guardar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SettingsModal
      onClose={onClose}
      title={`${editingCenter ? 'Editar' : 'Nueva'} Área de Preparación`}
      isDirty={isDirty}
      disabled={loading}
      maxWidth="sm:max-w-md"
      bodyClassName="p-5 sm:p-6 space-y-4"
      footer={({ requestClose }) => (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={requestClose}
            disabled={loading}
            className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="flex-1 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Guardar'}
          </button>
        </div>
      )}
    >
      <div>
        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
          Nombre del Área (Cocina / Barra)
        </label>
        <input
          type="text"
          value={form.name}
          onChange={e => setForm({ ...form, name: e.target.value })}
          className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          placeholder="Ej: Cocina Principal, Bar, Parrilla"
          autoFocus
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
          Centro de Venta vinculado (opcional)
        </label>
        <select
          value={form.operationCenterId}
          onChange={e => setForm({ ...form, operationCenterId: e.target.value ? Number(e.target.value) : '' })}
          className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 bg-white text-sm"
        >
          <option value="">Común a todos los centros de venta</option>
          {centers && centers.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {/* Selector de Impresora Física */}
      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
            🖨️ Impresora de Comandas
          </label>
          <select
            value={isManualPrinter ? 'manual' : (form.printerId || '')}
            onChange={e => handleSelectPrinter(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-medium"
          >
            <option value="">📺 Sin impresora física (Solo pantalla KDS)</option>
            {printers && printers.map(p => (
              <option key={p.id} value={p.id}>
                🖨️ {p.name} ({p.ip}:{p.port || 9100}) {p.type === 'production' ? '· Cocina' : ''}
              </option>
            ))}
            <option value="manual">✏️ Configuración manual (Escribir IP personalizada)...</option>
          </select>
        </div>

        {/* Si seleccionó una del catálogo o modo manual */}
        {form.printerIp && !isManualPrinter && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-emerald-50 text-emerald-800 rounded-xl border border-emerald-200 text-xs">
            <span>Enlazada a: <strong>{form.printerName}</strong></span>
            <span className="font-mono font-bold break-all">{form.printerIp}:{form.printerPort}</span>
          </div>
        )}

        {isManualPrinter && (
          <div className="space-y-3 pt-1 border-t border-slate-200/60">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Nombre / Etiqueta
              </label>
              <input
                type="text"
                value={form.printerName}
                onChange={e => setForm({ ...form, printerName: e.target.value })}
                placeholder="TM-COCINA-01"
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  IP de la Impresora
                </label>
                <input
                  type="text"
                  value={form.printerIp}
                  onChange={e => setForm({ ...form, printerIp: e.target.value })}
                  placeholder="192.168.1.51"
                  className="w-full px-3 py-1.5 font-mono border border-slate-200 rounded-xl text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Puerto
                </label>
                <input
                  type="number"
                  value={form.printerPort}
                  onChange={e => setForm({ ...form, printerPort: Number(e.target.value) || 9100 })}
                  placeholder="9100"
                  className="w-full px-3 py-1.5 font-mono border border-slate-200 rounded-xl text-xs bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {!form.printerIp && (
          <p className="text-[11px] text-amber-700">
            ℹ️ Esta estación enviará los pedidos a la pantalla de cocina KDS digital.
          </p>
        )}
      </div>
    </SettingsModal>
  );
}

// Terminals Section
