import { useState, useRef, useMemo } from 'react';
import { m } from 'framer-motion';
import api from '../../api';
import { useToast } from '../../hooks/useToast';
import { SettingsModal } from './SettingsModal';
import {
  Plus,
  Edit,
  Trash2,
  X,
  Sparkles,
  Search,
  RotateCcw
} from 'lucide-react';
import { ModifierGroupIconBadge } from '../../utils/productIcons';

export function ModifiersSection({ groups, options, onReload }) {
  const [showWizard, setShowWizard] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mandatoryFilter, setMandatoryFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const toast = useToast();

  const handleCreated = () => {
    setShowWizard(false);
    setEditingGroup(null);
    if (onReload) onReload();
  };

  const handleDeleteGroup = async () => {
    if (!confirmDelete) return;
    try {
      await api.settings.deleteModifierGroup(confirmDelete.id);
      toast.success('Grupo eliminado');
      setConfirmDelete(null);
      if (onReload) onReload();
    } catch (error) {
      toast.error(error.message || 'Error al eliminar');
      setConfirmDelete(null);
    }
  };

  const getGroupOptions = (groupId) => (options || []).filter(o => o.group_id === groupId);

  const hasActiveFilters = Boolean(searchQuery.trim() || mandatoryFilter !== 'ALL' || typeFilter !== 'ALL');

  const resetFilters = () => {
    setSearchQuery('');
    setMandatoryFilter('ALL');
    setTypeFilter('ALL');
  };

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (groups || []).filter(group => {
      if (mandatoryFilter === 'MANDATORY' && !group.is_mandatory) return false;
      if (mandatoryFilter === 'OPTIONAL' && group.is_mandatory) return false;

      const isSingle = group.group_type === 'single';
      if (typeFilter === 'SINGLE' && !isSingle) return false;
      if (typeFilter === 'MULTIPLE' && isSingle) return false;

      if (q) {
        const optsText = (options || [])
          .filter(o => o.group_id === group.id)
          .map(o => o.name)
          .join(' ');
        const haystack = `${group.name || ''} ${optsText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [groups, options, searchQuery, mandatoryFilter, typeFilter]);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-4">
        <h2 className="text-lg font-semibold text-gray-900">
          {hasActiveFilters
            ? `${filteredGroups.length} de ${groups.length} ${groups.length === 1 ? 'grupo de modificadores' : 'grupos de modificadores'}`
            : `${groups.length} ${groups.length === 1 ? 'grupo de modificadores' : 'grupos de modificadores'}`}
        </h2>
        <button
          onClick={() => {
            setEditingGroup(null);
            setShowWizard(true);
          }}
          className="group w-full sm:w-auto justify-center whitespace-nowrap shrink-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-md shadow-indigo-500/20 hover:shadow-lg hover:shadow-indigo-500/30 transition-all duration-200 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0 transition-transform group-hover:rotate-90 duration-200" />
          <span>Nuevo Grupo</span>
        </button>
      </div>

      {/* Modern Info Banner */}
      <div className="bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-white border border-blue-200/60 rounded-2xl p-4 mb-4 flex items-center gap-3 shadow-2xs">
        <div className="w-9 h-9 rounded-xl bg-blue-100/80 text-blue-700 flex items-center justify-center shrink-0 border border-blue-200/50">
          <Sparkles className="w-4 h-4" />
        </div>
        <p className="text-xs text-blue-900/90 font-medium">
          Los modificadores permiten personalizar productos según las preferencias del comensal. Ej: <strong>"Guarniciones"</strong>, <strong>"Salsas"</strong>, <strong>"Término de carne"</strong> o <strong>"Tipo de Leche"</strong>.
        </p>
      </div>

      {/* Buscador y Filtros */}
      <div className="bg-white rounded-2xl p-3.5 mb-4 border border-slate-200/80 shadow-2xs space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre del grupo o alguna de sus opciones..."
              className="w-full pl-10 pr-9 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition cursor-pointer"
                title="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={mandatoryFilter}
            onChange={(e) => setMandatoryFilter(e.target.value)}
            className="sm:w-40 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            aria-label="Filtrar por obligatoriedad"
          >
            <option value="ALL">Todos ({groups.length})</option>
            <option value="MANDATORY">Obligatorios</option>
            <option value="OPTIONAL">Opcionales</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="sm:w-44 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            aria-label="Filtrar por tipo de selección"
          >
            <option value="ALL">Todos los tipos</option>
            <option value="SINGLE">Selección Única</option>
            <option value="MULTIPLE">Selección Múltiple</option>
          </select>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-medium">
              Encontrados: <strong className="text-slate-900">{filteredGroups.length}</strong> de {groups.length}
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar filtros</span>
            </button>
          </div>
        )}
      </div>

      {filteredGroups.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-slate-200/80 shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Search className="w-6 h-6" />
          </div>
          <p className="font-semibold text-slate-800 text-sm">
            {hasActiveFilters ? 'No se encontraron grupos de modificadores con esos filtros' : 'Aún no hay grupos de modificadores'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGroups.map(group => {
            const groupOptions = getGroupOptions(group.id);

            return (
              <m.div
                key={group.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-2xl p-4 border border-gray-200/90 shadow-2xs hover:shadow-xs transition-all space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className="shrink-0">
                      <ModifierGroupIconBadge name={group.name} size="md" className="mt-0.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-gray-900 text-sm leading-snug break-words">{group.name}</h3>
                      
                      {/* Modern Metadata Badges */}
                      <div className="flex items-center gap-2 flex-wrap mt-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          group.is_mandatory
                            ? 'bg-rose-50 text-rose-700 border border-rose-200/80'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                        }`}>
                          {group.is_mandatory ? 'Obligatorio' : 'Opcional'}
                        </span>

                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200/80">
                          {group.group_type === 'single' ? 'Selección Única' : `Múltiple (Min: ${group.min_select} • Max: ${group.max_select})`}
                        </span>

                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-50 text-gray-500 border border-gray-200">
                          {groupOptions.length} {groupOptions.length === 1 ? 'opción' : 'opciones'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 shrink-0 pt-2 sm:pt-0 border-t border-gray-100 sm:border-t-0">
                    <button
                      onClick={() => {
                        setEditingGroup(group);
                        setShowWizard(true);
                      }}
                      className="p-2.5 rounded-xl transition-all duration-200 bg-blue-50/70 hover:bg-blue-100 text-blue-600 hover:text-blue-700 border border-blue-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                      title="Editar grupo"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setConfirmDelete({ id: group.id, name: group.name })}
                      className="p-2.5 rounded-xl transition-all duration-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                      title="Eliminar grupo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Styled Option Chips with emerald extra prices */}
                {groupOptions.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-2.5 border-t border-gray-100">
                    {groupOptions.map(opt => (
                      <div
                        key={opt.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50/90 hover:bg-slate-100 border border-slate-200/80 rounded-xl text-xs font-semibold text-gray-800 shadow-2xs transition-colors"
                      >
                        <span>{opt.name}</span>
                        {Number(opt.price_delta) > 0 && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                            +Q{Number(opt.price_delta).toFixed(2)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="pt-2 border-t border-gray-100">
                    <span className="text-xs text-gray-400 italic">Sin opciones asignadas a este grupo</span>
                  </div>
                )}
              </m.div>
            );
          })}
        </div>
      )}

      {showWizard && (
        <ModifierGroupWizard
          editingGroup={editingGroup}
          options={options}
          onClose={() => {
            setShowWizard(false);
            setEditingGroup(null);
          }}
          onCreated={handleCreated}
        />
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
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
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Eliminar grupo</h3>
              <p className="text-gray-500 mb-6 break-words">
                ¿Estás seguro de eliminar el grupo <strong>{confirmDelete.name}</strong>?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteGroup}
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

// Modifier Group Wizard Modal
function ModifierGroupWizard({ editingGroup, options, onClose, onCreated }) {
  const initialForm = {
    name: editingGroup?.name || '',
    groupType: editingGroup?.group_type || 'multiple',
    minSelect: editingGroup?.min_select ?? 1,
    maxSelect: editingGroup?.max_select ?? 3,
    isMandatory: editingGroup?.is_mandatory || false,
    options: editingGroup ? options.filter(o => o.group_id === editingGroup.id) : []
  };
  const [form, setForm] = useState(initialForm);
  const initialFormRef = useRef(initialForm);
  const [loading, setLoading] = useState(false);
  const [newOption, setNewOption] = useState('');
  const toast = useToast();
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current) || newOption.trim().length > 0;

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('El nombre es requerido');
      return;
    }
    if (form.options.length === 0) {
      toast.error('Agrega al menos una opción');
      return;
    }
    setLoading(true);
    try {
      let groupId = editingGroup?.id;
      if (editingGroup) {
        await api.settings.updateModifierGroup(editingGroup.id, {
          name: form.name,
          groupType: form.groupType,
          minSelect: form.minSelect,
          maxSelect: form.maxSelect,
          isMandatory: form.isMandatory
        });
      } else {
        const result = await api.settings.createModifierGroup({
          name: form.name,
          groupType: form.groupType,
          minSelect: form.minSelect,
          maxSelect: form.maxSelect,
          isMandatory: form.isMandatory
        });
        groupId = result.groupId;
      }
      const existingOptions = editingGroup ? options.filter(o => o.group_id === editingGroup.id) : [];
      const existingIds = new Set(existingOptions.map(o => o.id));
      const formIds = new Set(form.options.filter(o => o.id).map(o => o.id));
      for (const opt of form.options) {
        if (opt.id) {
          if (existingIds.has(opt.id)) {
            await api.settings.updateModifierOption(opt.id, { name: opt.name, priceDelta: opt.price_delta });
          }
        } else {
          await api.settings.addModifierOption(groupId, { name: opt.name, priceDelta: opt.price_delta });
        }
      }
      for (const oldOpt of existingOptions) {
        if (!formIds.has(oldOpt.id)) {
          await api.settings.deleteModifierOption(oldOpt.id);
        }
      }
      toast.success(editingGroup ? 'Grupo actualizado' : 'Grupo creado');
      onCreated();
    } catch (error) {
      console.error('Error al guardar modificador:', error);
      toast.error(error?.message || 'Error al guardar');
    } finally {
      setLoading(false);
    }
  };

  const addOption = () => {
    if (!newOption.trim()) return;
    setForm(prev => ({
      ...prev,
      options: [...prev.options, { id: null, name: newOption.trim(), price_delta: 0 }]
    }));
    setNewOption('');
  };

  const updateOptionPrice = (index, price) => {
    setForm(prev => {
      const newOptions = [...prev.options];
      newOptions[index] = { ...newOptions[index], price_delta: price };
      return { ...prev, options: newOptions };
    });
  };

  const removeOption = (index) => {
    setForm(prev => ({
      ...prev,
      options: prev.options.filter((_, i) => i !== index)
    }));
  };

  return (
    <SettingsModal
      onClose={onClose}
      title={`${editingGroup ? 'Editar' : 'Nuevo'} Grupo de Modificadores`}
      isDirty={isDirty}
      disabled={loading}
      maxWidth="sm:max-w-md"
      bodyClassName="p-5 space-y-4"
      footer={({ requestClose }) => (
        <div className="flex gap-3">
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
            className="flex-1 py-3 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      )}
    >
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Nombre del grupo</label>
        <input
          type="text"
          value={form.name}
          onChange={e => setForm({ ...form, name: e.target.value })}
          className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          placeholder="Ej: Salsas"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
          <select
            value={form.groupType}
            onChange={e => setForm({ ...form, groupType: e.target.value })}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white"
          >
            <option value="multiple">Múltiple</option>
            <option value="single">Único</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Obligatorio</label>
          <select
            value={form.isMandatory ? '1' : '0'}
            onChange={e => setForm({ ...form, isMandatory: e.target.value === '1' })}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white"
          >
            <option value="1">Sí</option>
            <option value="0">No</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Mín. selección</label>
          <input
            type="text"
            inputMode="numeric"
            value={form.minSelect}
            onFocus={e => e.target.select()}
            onChange={e => setForm({ ...form, minSelect: e.target.value === '' ? 0 : Number(e.target.value) })}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Máx. selección</label>
          <input
            type="text"
            inputMode="numeric"
            value={form.maxSelect}
            onFocus={e => e.target.select()}
            onChange={e => setForm({ ...form, maxSelect: e.target.value === '' ? 1 : Number(e.target.value) })}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Opciones</label>
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            value={newOption}
            onChange={e => setNewOption(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addOption())}
            className="flex-1 min-w-0 px-3.5 py-2 border border-gray-200 rounded-xl"
            placeholder="Nueva opción"
          />
          <button
            type="button"
            onClick={addOption}
            className="px-4 py-2 shrink-0 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-medium shadow-sm hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
            title="Agregar opción"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2">
          {form.options.map((opt, i) => (
            <div key={i} className="flex items-center gap-2 bg-gray-50/90 border border-gray-200/60 rounded-xl p-2.5 shadow-2xs">
              <span className="flex-1 min-w-0 truncate text-sm font-medium text-gray-800">{opt.name}</span>
              <span className="text-sm font-semibold text-gray-500 shrink-0">Q</span>
              <input
                type="text"
                inputMode="decimal"
                value={opt.price_delta}
                onFocus={e => e.target.select()}
                onChange={e => {
                  const val = e.target.value;
                  if (val === '' || /^\d*\.?\d{0,2}$/.test(val)) {
                    updateOptionPrice(i, val === '' ? 0 : Number(val));
                  }
                }}
                className="w-20 shrink-0 px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-sm font-semibold text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                placeholder="0.00"
              />
              <button
                type="button"
                onClick={() => removeOption(i)}
                className="p-1.5 shrink-0 text-rose-500 hover:bg-rose-50 hover:text-rose-700 rounded-lg transition-all hover:scale-110 active:scale-90 cursor-pointer"
                title="Eliminar opción"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </SettingsModal>
  );
}

// Terminal Wizard Modal
