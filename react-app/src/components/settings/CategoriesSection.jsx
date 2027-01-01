import { useState, useRef, useMemo } from 'react';
import { m } from 'framer-motion';
import api from '../../api';
import { useToast } from '../../hooks/useToast';
import { SettingsModal } from './SettingsModal';
import {
  Loader2,
  Plus,
  Edit,
  Trash2,
  X,
  Search,
  RotateCcw
} from 'lucide-react';
import { ProductIconBadge } from '../../utils/productIcons';

export function CategoriesSection({ categories, onReload, centers }) {
  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [form, setForm] = useState({ name: '', color: '#6366f1', centerId: '', isActive: true });
  const initialFormRef = useRef({ name: '', color: '#6366f1', centerId: '', isActive: true });
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [centerFilter, setCenterFilter] = useState('ALL');
  const toast = useToast();

  const hasActiveFilters = Boolean(searchQuery.trim() || statusFilter !== 'ALL' || centerFilter !== 'ALL');

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setCenterFilter('ALL');
  };

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (categories || []).filter(cat => {
      if (statusFilter === 'ACTIVE' && !cat.is_active) return false;
      if (statusFilter === 'INACTIVE' && cat.is_active) return false;

      if (centerFilter === 'NONE' && cat.operation_center_id) return false;
      if (centerFilter !== 'ALL' && centerFilter !== 'NONE') {
        if (String(cat.operation_center_id) !== String(centerFilter)) return false;
      }

      if (q) {
        const catCenter = centers?.find(c => c.id === cat.operation_center_id);
        const haystack = `${cat.name || ''} ${catCenter?.name || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [categories, centers, searchQuery, statusFilter, centerFilter]);

  const handleOpenForm = (category = null) => {
    const nextForm = category
      ? {
          name: category.name || '',
          color: category.color || '#6366f1',
          centerId: category.operation_center_id || '',
          isActive: category.is_active !== false
        }
      : { name: '', color: '#6366f1', centerId: '', isActive: true };
    setEditingCategory(category || null);
    initialFormRef.current = nextForm;
    setForm(nextForm);
    setShowForm(true);
  };

  const isFormDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current);

  const handleSave = async () => {
    if (!form.name) {
      toast.error('Nombre es requerido');
      return;
    }
    setSaving(true);
    try {
      if (editingCategory) {
        await api.settings.updateCategory(editingCategory.id, { 
          name: form.name, 
          color: form.color, 
          centerId: form.centerId || null,
          isActive: form.isActive ? 1 : 0 
        });
        toast.success('Categoría actualizada');
      } else {
        await api.settings.createCategory({ name: form.name, color: form.color, centerId: form.centerId || null });
        toast.success('Categoría creada');
      }
      setShowForm(false);
      setEditingCategory(null);
      setForm({ name: '', color: '#6366f1', centerId: '', isActive: true });
      if (onReload) onReload();
    } catch (error) {
      toast.error(error.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await api.settings.deleteCategory(confirmDelete.id);
      toast.success('Categoría eliminada');
      setConfirmDelete(null);
      if (onReload) onReload();
    } catch (error) {
      toast.error(error.message || 'No se pudo eliminar');
      setConfirmDelete(null);
    }
  };

  const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f59e0b', '#22c55e', '#14b8a6', '#3b82f6'];

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {hasActiveFilters
              ? `${filteredCategories.length} de ${categories.length} ${categories.length === 1 ? 'categoría' : 'categorías'}`
              : `${categories.length} ${categories.length === 1 ? 'categoría' : 'categorías'}`}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Organiza los grupos de productos para comandas y catálogo
          </p>
        </div>
        <button
          onClick={() => handleOpenForm(null)}
          className="group w-full sm:w-auto justify-center whitespace-nowrap shrink-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-md shadow-indigo-500/20 hover:shadow-lg hover:shadow-indigo-500/30 transition-all duration-200 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0 transition-transform group-hover:rotate-90 duration-200" />
          <span>Nueva Categoría</span>
        </button>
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
              placeholder="Buscar categoría por nombre o centro..."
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-36 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            aria-label="Filtrar por estado"
          >
            <option value="ALL">Todas ({categories.length})</option>
            <option value="ACTIVE">Activas</option>
            <option value="INACTIVE">Inactivas</option>
          </select>

          {centers && centers.length > 0 && (
            <select
              value={centerFilter}
              onChange={(e) => setCenterFilter(e.target.value)}
              className="sm:w-48 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
              aria-label="Filtrar por centro"
            >
              <option value="ALL">Todos los centros</option>
              <option value="NONE">Sin centro asignado</option>
              {centers.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-medium">
              Encontradas: <strong className="text-slate-900">{filteredCategories.length}</strong> de {categories.length}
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

      {filteredCategories.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-slate-200/80 shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Search className="w-6 h-6" />
          </div>
          <p className="font-semibold text-slate-800 text-sm">
            {hasActiveFilters ? 'No se encontraron categorías con esos filtros' : 'Aún no hay categorías creadas'}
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
        <div className="space-y-2.5">
          {filteredCategories.map(cat => {
            const catCenter = centers?.find(c => c.id === cat.operation_center_id);
            return (
              <div
                key={cat.id}
                className="group bg-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-3.5 border border-slate-200 hover:border-slate-300 transition-all duration-200 hover:shadow-sm"
              >
                <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                  <div className="shrink-0">
                    <ProductIconBadge categoryName={cat.name} size="md" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900 text-[15px] break-words">{cat.name}</p>
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        cat.is_active 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80' 
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}>
                        {cat.is_active ? 'Activa' : 'Inactiva'}
                      </span>
                      {catCenter && (
                        <span className="text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 px-2.5 py-0.5 rounded-full">
                          {catCenter.name}
                        </span>
                      )}
                      {!catCenter && cat.operation_center_id && (
                        <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 rounded-full">
                          Centro #{cat.operation_center_id}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-1.5 flex-shrink-0 pt-2 sm:pt-0 border-t border-slate-100 sm:border-t-0">
                  <button
                    onClick={() => handleOpenForm(cat)}
                    title="Editar categoría"
                    className="p-2.5 rounded-xl transition-all duration-200 bg-blue-50/70 hover:bg-blue-100 text-blue-600 hover:text-blue-700 border border-blue-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setConfirmDelete({ id: cat.id, name: cat.name })}
                    title="Eliminar categoría"
                    className="p-2.5 rounded-xl transition-all duration-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
        >
          <m.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 w-full max-w-sm relative shadow-2xl"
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
              <h3 className="text-lg font-bold text-gray-900 mb-2">¿Eliminar categoría?</h3>
              <p className="text-gray-500 mb-6 break-words">
                Estás por eliminar <strong>"{confirmDelete.name}"</strong>. Esta acción no se puede deshacer.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 px-4 py-3 border border-gray-200 rounded-xl font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 px-4 py-3 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </m.div>
        </div>
      )}

      {/* Category Form */}
      {showForm && (
        <SettingsModal
          onClose={() => {
            setShowForm(false);
            setEditingCategory(null);
          }}
          title={editingCategory ? 'Editar Categoría' : 'Nueva Categoría'}
          isDirty={isFormDirty}
          disabled={saving}
          maxWidth="sm:max-w-sm"
          bodyClassName="p-5 sm:p-6 space-y-5"
          footer={({ requestClose }) => (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={requestClose}
                disabled={saving}
                className="flex-1 py-3 text-gray-600 font-semibold rounded-xl border border-gray-200 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex-1 py-3 bg-primary-600 text-white font-semibold rounded-xl hover:bg-primary-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : editingCategory ? 'Actualizar' : 'Crear Categoría'}
              </button>
            </div>
          )}
        >
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Nombre de la categoría
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-primary-500 focus:outline-none transition-colors"
              placeholder="Ej: Bebidas"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Centro (opcional)
            </label>
            <select
              value={form.centerId}
              onChange={(e) => setForm({ ...form, centerId: e.target.value ? Number(e.target.value) : '' })}
              className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-primary-500 focus:outline-none transition-colors bg-white"
            >
              <option value="">Todos los centros</option>
              {centers && centers.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">Deja vacío para que esté disponible en todos los centros</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Color de identificación
            </label>
            <div className="flex flex-wrap gap-3">
              {COLORS.map(color => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm({ ...form, color })}
                  className={`w-10 h-10 rounded-full transition-all cursor-pointer ${
                    form.color === color ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
          {editingCategory && (
            <div>
              <label className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="w-5 h-5 rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">Categoría activa</span>
              </label>
            </div>
          )}
        </SettingsModal>
      )}
    </div>
  );
}

// Centers Section
