import { useState, useRef } from 'react';
import { m } from 'framer-motion';
import api from '../../api';
import { useToast } from '../../hooks/useToast';
import { SettingsModal } from './SettingsModal';
import {
  Loader2,
  Plus,
  Edit,
  Trash2,
  Check,
  Users,
  X
} from 'lucide-react';
import { TableIconBadge } from '../../utils/productIcons';

export function TablesSection({ tables, centers, onReload }) {
  const [showWizard, setShowWizard] = useState(false);
  const [editingTable, setEditingTable] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const toast = useToast();

  const handleCreated = () => {
    setShowWizard(false);
    setEditingTable(null);
    if (onReload) onReload();
  };

  const handleDeleteTable = async () => {
    if (!confirmDelete) return;
    try {
      await api.settings.deleteTable(confirmDelete.id);
      toast.success('Mesa eliminada');
      setConfirmDelete(null);
      if (onReload) onReload();
    } catch (error) {
      toast.error(error.message || 'Error al eliminar');
      setConfirmDelete(null);
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-5">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {tables.length} {tables.length === 1 ? 'mesa configurada' : 'mesas configuradas'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribución de mesas y capacidad de asientos por salón / área
          </p>
        </div>
        <button
          onClick={() => {
            setEditingTable(null);
            setShowWizard(true);
          }}
          className="group w-full sm:w-auto justify-center whitespace-nowrap shrink-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-md shadow-indigo-500/20 hover:shadow-lg hover:shadow-indigo-500/30 transition-all duration-200 active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 shrink-0 transition-transform group-hover:rotate-90 duration-200" />
          <span>Nueva Mesa</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {tables.map(table => (
          <m.div
            key={table.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="group bg-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-3.5 border border-slate-200 hover:border-slate-300 transition-all duration-200 hover:shadow-sm"
          >
            <div className="flex items-center gap-3.5 flex-1 min-w-0">
              <div className="shrink-0">
                <TableIconBadge seats={table.seats} size="md" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-slate-900 text-sm">Mesa {table.code}</p>
                  {table.area_name && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/70">
                      {table.area_name}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/70">
                    <Users className="w-3 h-3 text-amber-600" />
                    <span>{table.seats} {Number(table.seats) === 1 ? 'asiento' : 'asientos'}</span>
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-1.5 shrink-0 pt-2 sm:pt-0 border-t border-slate-100 sm:border-t-0">
              <button
                onClick={() => {
                  setEditingTable(table);
                  setShowWizard(true);
                }}
                title="Editar mesa"
                className="p-2.5 rounded-xl transition-all duration-200 bg-blue-50/70 hover:bg-blue-100 text-blue-600 hover:text-blue-700 border border-blue-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
              >
                <Edit className="w-4 h-4" />
              </button>
              <button
                onClick={() => setConfirmDelete({ id: table.id, code: table.code })}
                title="Eliminar mesa"
                className="p-2.5 rounded-xl transition-all duration-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </m.div>
        ))}
      </div>

      {showWizard && (
        <TableWizardModal
          centers={centers}
          editingTable={editingTable}
          onClose={() => {
            setShowWizard(false);
            setEditingTable(null);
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
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Eliminar mesa</h3>
              <p className="text-gray-500 mb-6">
                ¿Estás seguro de eliminar la mesa <strong>{confirmDelete.code}</strong>?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteTable}
                  className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 transition-colors"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </m.div>
        </div>
      )}
    </div>
  );
}

// Table Wizard Modal
function TableWizardModal({ editingTable = null, centers, onClose, onCreated }) {
  const isEditing = Boolean(editingTable);
  const [step, setStep] = useState(1);
  const initialForm = {
    prefix: editingTable?.code || '',
    seats: editingTable?.seats || 4,
    quantity: 1,
    centerId: editingTable?.operation_center_id || '',
  };
  const [form, setForm] = useState(initialForm);
  const initialFormRef = useRef(initialForm);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const isDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current);

  const visibleSteps = isEditing
    ? [
        { num: 1, label: 'Código' },
        { num: 2, label: 'Asientos' },
        { num: 4, label: 'Centro' },
        { num: 5, label: 'Confirmar' },
      ]
    : [
        { num: 1, label: 'Prefijo' },
        { num: 2, label: 'Asientos' },
        { num: 3, label: 'Cantidad' },
        { num: 4, label: 'Centro' },
        { num: 5, label: 'Confirmar' },
      ];

  const handleSave = async () => {
    if (!form.prefix.trim()) {
      toast.error(isEditing ? 'Ingresa el código de la mesa' : 'Ingresa el prefijo');
      return;
    }
    if (!form.seats || Number(form.seats) < 1) {
      toast.error('Ingresa los asientos');
      return;
    }
    if (!form.centerId) {
      toast.error('Selecciona un centro de venta');
      return;
    }
    setLoading(true);
    try {
      if (isEditing) {
        await api.settings.updateTable(editingTable.id, {
          code: form.prefix.trim(),
          seats: Number(form.seats),
          centerId: Number(form.centerId),
          areaId: editingTable.area_id || undefined,
        });
        toast.success(`Mesa ${form.prefix.trim()} actualizada`);
      } else {
        for (let i = 1; i <= form.quantity; i++) {
          const code = `${form.prefix}-${i}`;
          await api.settings.createTable({
            code,
            seats: Number(form.seats),
            centerId: Number(form.centerId),
          });
        }
        toast.success(`¡${form.quantity} mesa${form.quantity > 1 ? 's' : ''} creada${form.quantity > 1 ? 's' : ''}!`);
      }
      onCreated();
    } catch (error) {
      toast.error(error.message || (isEditing ? 'Error al actualizar mesa' : 'Error al crear mesa'));
    } finally {
      setLoading(false);
    }
  };

  const previews = isEditing
    ? [form.prefix.trim() || editingTable.code]
    : (() => {
        const list = [];
        for (let i = 1; i <= Math.min(form.quantity, 10); i++) {
          list.push(`${form.prefix}-${i}`);
        }
        if (form.quantity > 10) {
          list.push(`... y ${form.quantity - 10} más`);
        }
        return list;
      })();

  const stepper = isEditing ? (
    <div className="flex items-center gap-1.5 mt-3 overflow-x-auto pb-1 scrollbar-none">
      {visibleSteps.map((s) => (
        <button
          key={s.num}
          type="button"
          onClick={() => setStep(s.num)}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
            step === s.num
              ? 'bg-primary-600 text-white border-primary-600'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
          }`}
        >
          {s.label}
        </button>
      ))}
    </div>
  ) : (
    <div className="flex items-center justify-center gap-1.5 mt-3">
      {visibleSteps.map((s, i) => {
        const isDone = step > s.num;
        const isCurrent = step === s.num;
        return (
          <div key={s.num} className="flex items-center">
            <button
              type="button"
              disabled={!isDone}
              onClick={() => isDone && setStep(s.num)}
              title={s.label}
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                isDone
                  ? 'bg-primary-600 text-white hover:bg-primary-700 cursor-pointer'
                  : isCurrent
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-200 text-gray-500 cursor-default'
              }`}
            >
              {isDone ? <Check className="w-3 h-3" /> : i + 1}
            </button>
            {i < visibleSteps.length - 1 && (
              <div className={`w-4 h-0.5 mx-1 ${isDone ? 'bg-primary-600' : 'bg-gray-200'}`} />
            )}
          </div>
        );
      })}
    </div>
  );

  const handleBackStep = () => {
    if (step === 4 && isEditing) {
      setStep(2);
    } else if (step > 1) {
      setStep(step - 1);
    }
  };

  return (
    <SettingsModal
      onClose={onClose}
      title={isEditing ? `Editar Mesa ${editingTable.code}` : 'Crear Mesas'}
      headerExtra={stepper}
      isDirty={isDirty}
      disabled={loading}
      maxWidth="sm:max-w-md"
      bodyClassName="p-5"
      footer={({ requestClose }) => (
        <div className="flex gap-3">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={requestClose}
                disabled={loading}
                className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={loading}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl disabled:opacity-50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Guardar Cambios'}
              </button>
            </>
          ) : (
            <>
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBackStep}
                  className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Atrás
                </button>
              ) : (
                <button
                  type="button"
                  onClick={requestClose}
                  className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              {step < 5 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 1 && !form.prefix.trim()) {
                      toast.error('Ingresa el prefijo');
                      return;
                    }
                    if (step === 2 && (!form.seats || Number(form.seats) < 1)) {
                      toast.error('Ingresa los asientos');
                      return;
                    }
                    if (step === 3 && (!form.quantity || Number(form.quantity) < 1)) {
                      toast.error('Ingresa la cantidad');
                      return;
                    }
                    if (step === 4 && !form.centerId) {
                      toast.error('Selecciona un centro de venta');
                      return;
                    }
                    setStep(step + 1);
                  }}
                  className="flex-1 py-3 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Siguiente
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={loading}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl disabled:opacity-50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : `Crear ${form.quantity} Mesa${form.quantity > 1 ? 's' : ''}`}
                </button>
              )}
            </>
          )}
        </div>
      )}
    >
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">
                {isEditing ? '¿Cuál es el código de la mesa?' : '¿Cuál es el prefijo de las mesas?'}
              </p>
              <input
                type="text"
                value={form.prefix}
                onChange={(e) => setForm({ ...form, prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })}
                className="w-full px-4 py-4 border-2 border-gray-200 rounded-xl text-2xl font-bold text-center uppercase tracking-wider focus:border-primary-500 focus:outline-none transition-colors"
                placeholder={isEditing ? 'VAQ-1' : 'VAQ'}
                autoFocus
                maxLength={12}
              />
              {!isEditing && (
                <p className="text-xs text-gray-400 text-center">Ejemplo: VAQ genera códigos VAQ-1, VAQ-2, etc.</p>
              )}
            </div>
          )}
          {step === 2 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">¿Cuántos asientos tiene cada mesa?</p>
              <div className="flex justify-center flex-wrap gap-3">
                {[2, 4, 6, 8].map(num => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setForm({ ...form, seats: num })}
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl text-lg font-bold transition-all cursor-pointer ${
                      form.seats === num
                        ? 'bg-primary-600 text-white scale-105'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={form.seats}
                onFocus={e => e.target.select()}
                onChange={(e) => setForm({ ...form, seats: e.target.value === '' ? '' : Number(e.target.value) })}
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-center focus:border-primary-500 focus:outline-none transition-colors"
                placeholder="Otro número..."
              />
            </div>
          )}
          {step === 3 && !isEditing && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">¿Cuántas mesas quieres crear?</p>
              <div className="flex justify-center flex-wrap gap-3">
                {[3, 5, 10, 15].map(num => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setForm({ ...form, quantity: num })}
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl text-lg font-bold transition-all cursor-pointer ${
                      form.quantity === num
                        ? 'bg-primary-600 text-white scale-105'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={form.quantity}
                onFocus={e => e.target.select()}
                onChange={(e) => setForm({ ...form, quantity: e.target.value === '' ? '' : Number(e.target.value) })}
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-center focus:border-primary-500 focus:outline-none transition-colors"
                placeholder="Otra cantidad..."
              />
            </div>
          )}
          {step === 4 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">¿A qué centro de venta pertenece?</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {centers.length > 0 ? centers.map(center => (
                  <button
                    key={center.id}
                    type="button"
                    onClick={() => setForm({ ...form, centerId: center.id })}
                    className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      form.centerId === center.id
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <p className="font-medium text-gray-900 break-words">{center.name}</p>
                  </button>
                )) : (
                  <div className="sm:col-span-2 text-center py-8 text-gray-500">
                    <p>No hay centros de venta creados</p>
                    <p className="text-sm">Crea un centro de venta primero</p>
                  </div>
                )}
              </div>
            </div>
          )}
          {step === 5 && (
            <div className="space-y-4">
              <p className="text-gray-500 text-sm">Confirma los datos</p>
              <div className="bg-gradient-to-br from-emerald-50 to-green-50 rounded-xl p-4 text-center">
                <p className="text-sm text-gray-500 mb-2">{isEditing ? 'Se actualizará:' : 'Se crearán:'}</p>
                <div className="flex flex-wrap justify-center gap-2 mb-3">
                  {previews.map((code, i) => (
                    <span key={i} className="px-3 py-1 bg-white rounded-lg text-sm font-medium text-gray-700 border">
                      {code}
                    </span>
                  ))}
                </div>
                <div className="border-t pt-2 space-y-1">
                  <p className="text-sm"><span className="text-gray-500">Asientos:</span> <span className="font-medium">{form.seats}</span></p>
                  <p className="text-sm"><span className="text-gray-500">Centro:</span> <span className="font-medium">{centers.find(c => c.id === form.centerId)?.name}</span></p>
                  {!isEditing && (
                    <p className="text-sm"><span className="text-gray-500">Total:</span> <span className="font-bold text-primary-600">{form.quantity} mesa{form.quantity > 1 ? 's' : ''}</span></p>
                  )}
                </div>
              </div>
            </div>
          )}
    </SettingsModal>
  );
}

// Users Section
