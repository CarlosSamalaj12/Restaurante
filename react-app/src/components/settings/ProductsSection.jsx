import { useState, useEffect, useRef, useMemo } from 'react';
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
  X,
  Printer,
  Sparkles,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Search,
  Filter,
  RotateCcw,
  ArrowUpDown
} from 'lucide-react';
import { ProductIconBadge } from '../../utils/productIcons';
import { ImageUploadField } from '../common/ImageUploadField';

// Products Section
export function ProductsSection({ products, categories, productionCenters, productProductionCenters, modifierGroups, productModifierGroups, centers, printCategories = [], printers = [], onReload }) {
  const [showWizard, setShowWizard] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [destinationFilter, setDestinationFilter] = useState('ALL');
  const [printCategoryFilter, setPrintCategoryFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('name_asc');
  const toast = useToast();

  const handleCreated = () => {
    setShowWizard(false);
    setEditingProduct(null);
    if (onReload) onReload();
  };

  const handleDeleteProduct = async () => {
    if (!confirmDelete) return;
    try {
      await api.settings.deleteProduct(confirmDelete.id);
      toast.success('Producto eliminado');
      setConfirmDelete(null);
      if (onReload) onReload();
    } catch (error) {
      toast.error(error.message || 'Error al eliminar');
      setConfirmDelete(null);
    }
  };

  const getCategoryColor = (categoryId) => {
    const cat = categories.find(c => c.id === categoryId);
    return cat?.color || '#6366f1';
  };

  const productCentersMap = useMemo(() => {
    const map = new Map();
    for (const p of products || []) {
      const centerIds = (productProductionCenters || [])
        .filter(ppc => Number(ppc.product_id) === Number(p.id))
        .map(ppc => Number(ppc.center_id));
      const matched = (productionCenters || []).filter(c => centerIds.includes(Number(c.id)));
      map.set(Number(p.id), matched);
    }
    return map;
  }, [products, productProductionCenters, productionCenters]);

  const getProductCenters = (productId) => productCentersMap.get(Number(productId)) || [];

  const getCenterBadgeColor = (centerName) => {
    const name = (centerName || '').toLowerCase();
    if (name.includes('cocina')) return 'bg-orange-100 text-orange-700';
    if (name.includes('bar')) return 'bg-blue-100 text-blue-700';
    return 'bg-gray-100 text-gray-700';
  };

  // Contadores rápidos para los selectores
  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const p of products || []) {
      const key = String(p.category_id || '');
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [products]);

  const unassignedCenterCount = useMemo(() => {
    return (products || []).filter(p => {
      const assigned = productCentersMap.get(Number(p.id)) || [];
      return assigned.length === 0 && !p.centro_produccion_exclusivo_id;
    }).length;
  }, [products, productCentersMap]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    categoryFilter !== 'ALL' ||
    destinationFilter !== 'ALL' ||
    printCategoryFilter !== 'ALL'
  );

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setDestinationFilter('ALL');
    setPrintCategoryFilter('ALL');
    setSortBy('name_asc');
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = (products || []).filter(product => {
      if (categoryFilter !== 'ALL' && String(product.category_id) !== String(categoryFilter)) {
        return false;
      }

      const assignedCenters = productCentersMap.get(Number(product.id)) || [];
      const exclusiveId = product.centro_produccion_exclusivo_id ? Number(product.centro_produccion_exclusivo_id) : null;

      if (destinationFilter === 'NONE') {
        if (assignedCenters.length > 0 || exclusiveId) return false;
      } else if (destinationFilter !== 'ALL') {
        const targetId = Number(destinationFilter);
        const matchesAssigned = assignedCenters.some(c => Number(c.id) === targetId);
        const matchesExclusive = exclusiveId === targetId;
        if (!matchesAssigned && !matchesExclusive) return false;
      }

      if (printCategoryFilter === 'NONE') {
        if (product.categoria_impresion_id) return false;
      } else if (printCategoryFilter !== 'ALL') {
        if (String(product.categoria_impresion_id) !== String(printCategoryFilter)) return false;
      }

      if (q) {
        const centerNames = assignedCenters.map(c => c.name).join(' ');
        const haystack = [
          product.name,
          product.category_name,
          product.categoria_impresion_nombre,
          product.centro_exclusivo_nombre,
          centerNames,
          String(product.base_price ?? '')
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name_desc') return String(b.name || '').localeCompare(String(a.name || ''), 'es');
      if (sortBy === 'price_asc') return Number(a.base_price || 0) - Number(b.base_price || 0);
      if (sortBy === 'price_desc') return Number(b.base_price || 0) - Number(a.base_price || 0);
      return String(a.name || '').localeCompare(String(b.name || ''), 'es');
    });
  }, [products, searchQuery, categoryFilter, destinationFilter, printCategoryFilter, sortBy, productCentersMap]);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-gray-900">
            {hasActiveFilters
              ? `${filteredProducts.length} de ${products.length} ${products.length === 1 ? 'producto' : 'productos'}`
              : `${products.length} ${products.length === 1 ? 'producto' : 'productos'}`}
          </h2>
          {hasActiveFilters && (
            <p className="text-xs text-slate-500 mt-0.5">Mostrando resultados filtrados</p>
          )}
        </div>
        <button
          onClick={() => {
            setEditingProduct(null);
            setShowWizard(true);
          }}
          className="group w-full sm:w-auto justify-center whitespace-nowrap shrink-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 shadow-md shadow-indigo-500/20 hover:shadow-lg hover:shadow-indigo-500/30 transition-all duration-200 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0 transition-transform group-hover:rotate-90 duration-200" />
          <span>Nuevo Producto</span>
        </button>
      </div>

      {/* Barra de Búsqueda y Filtros */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-4 mb-4 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row gap-2.5">
          {/* Buscador */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar producto por nombre, categoría, destino o precio..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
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

          {/* Ordenar */}
          <div className="relative sm:w-44 shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 focus:bg-white focus:outline-none focus:border-indigo-500 transition-all cursor-pointer"
              aria-label="Ordenar productos"
            >
              <option value="name_asc">Nombre (A → Z)</option>
              <option value="name_desc">Nombre (Z → A)</option>
              <option value="price_asc">Precio (Menor a mayor)</option>
              <option value="price_desc">Precio (Mayor a menor)</option>
            </select>
          </div>
        </div>

        {/* Selectores de Filtros */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {/* Filtro por Categoría */}
          <div className="min-w-0">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1 flex items-center gap-1">
              <Filter className="w-3 h-3 text-slate-400" />
              Categoría
            </label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="ALL">Todas las categorías ({products.length})</option>
              {(categories || []).map(cat => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({categoryCounts[String(cat.id)] || 0})
                </option>
              ))}
            </select>
          </div>

          {/* Filtro por "Va a:" (Centro de Producción) */}
          <div className="min-w-0">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1 flex items-center gap-1">
              <ChefHat className="w-3 h-3 text-slate-400" />
              Va a (Centro de Producción)
            </label>
            <select
              value={destinationFilter}
              onChange={(e) => setDestinationFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="ALL">Todos los destinos</option>
              <option value="NONE">Sin centro asignado ({unassignedCenterCount})</option>
              {(productionCenters || []).map(pc => (
                <option key={pc.id} value={pc.id}>
                  {pc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Filtro por Categoría de Impresión */}
          <div className="min-w-0">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1 flex items-center gap-1">
              <Printer className="w-3 h-3 text-slate-400" />
              Categoría de Impresión
            </label>
            <select
              value={printCategoryFilter}
              onChange={(e) => setPrintCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="ALL">Todas las cat. impresión</option>
              <option value="NONE">Sin categoría de impresión</option>
              {(printCategories || []).map(pc => (
                <option key={pc.id} value={pc.id}>
                  {pc.nombre || pc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-medium">
              Encontrados: <strong className="text-slate-900">{filteredProducts.length}</strong> de {products.length}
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

      {/* Product List */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-slate-200/80 shadow-2xs">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Search className="w-6 h-6" />
          </div>
          <p className="font-semibold text-slate-800 text-sm">
            {hasActiveFilters ? 'No se encontraron productos con esos filtros' : 'Aún no hay productos registrados'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {hasActiveFilters
              ? 'Prueba con otro término de búsqueda o limpia los filtros activos.'
              : 'Crea tu primer producto usando el botón "Nuevo Producto".'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredProducts.map(product => {
            const centers = getProductCenters(product.id);
            return (
              <m.div
                key={product.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100/80 hover:shadow-md transition-shadow duration-200"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                    {product.image_url ? (
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                        <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <div className="shrink-0">
                        <ProductIconBadge
                          productName={product.name}
                          categoryName={product.category_name}
                          size="md"
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-semibold text-gray-900 break-words text-[15px]">{product.name}</p>
                        {product.categoria_impresion_nombre && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50/80 text-indigo-700 border border-indigo-200/60 shrink-0">
                            <Printer className="w-3 h-3 text-indigo-500 shrink-0" />
                            {product.categoria_impresion_nombre}
                          </span>
                        )}
                        {product.centro_exclusivo_nombre && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50/80 text-purple-700 border border-purple-200/60 shrink-0">
                            <Sparkles className="w-3 h-3 text-purple-500 shrink-0" />
                            Exclusivo: {product.centro_exclusivo_nombre}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{product.category_name}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 pt-2.5 sm:pt-0 border-t border-gray-100 sm:border-t-0 shrink-0">
                    <div className="text-left sm:text-right flex-shrink-0">
                      <p className="font-bold text-gray-900 text-base sm:text-sm">Q {Number(product.base_price).toFixed(2)}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          setEditingProduct(product);
                          setShowWizard(true);
                        }}
                        className="p-2.5 rounded-xl transition-all duration-200 bg-blue-50/70 hover:bg-blue-100 text-blue-600 hover:text-blue-700 border border-blue-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                        title="Editar producto"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setConfirmDelete({ id: product.id, name: product.name })}
                        className="p-2.5 rounded-xl transition-all duration-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200/60 shadow-2xs hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                        title="Eliminar producto"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
                
                {/* Centers badges */}
                {centers.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap gap-1.5">
                    <span className="text-xs text-gray-400 font-medium">Va a:</span>
                    {centers.map(center => (
                      <span 
                        key={center.id}
                        className={`text-xs font-medium px-2 py-1 rounded-lg ${getCenterBadgeColor(center.name)}`}
                      >
                        {center.name}
                      </span>
                    ))}
                  </div>
                )}
                {centers.length === 0 && (
                  <div className="mt-2 pt-2 border-t border-gray-100">
                    <span className="text-xs text-gray-400 italic">Sin centro de producción asignado</span>
                  </div>
                )}
              </m.div>
            );
          })}
        </div>
      )}

      {/* Product Wizard Modal */}
      {showWizard && (
        <ProductWizardModal
          categories={categories}
          editingProduct={editingProduct}
          productionCenters={productionCenters}
          productProductionCenters={productProductionCenters}
          modifierGroups={modifierGroups}
          productModifierGroups={productModifierGroups}
          centers={centers}
          printCategories={printCategories}
          printers={printers}
          onClose={() => {
            setShowWizard(false);
            setEditingProduct(null);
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
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Eliminar producto</h3>
              <p className="text-gray-500 mb-6 break-words">
                ¿Estás seguro de eliminar <strong>{confirmDelete.name}</strong>?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteProduct}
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

// Product Creation Wizard
function ProductWizardModal({ categories, editingProduct, productionCenters, productProductionCenters, modifierGroups, productModifierGroups, centers, printCategories = [], printers = [], onClose, onCreated }) {
  const existingProductionCenters = editingProduct
    ? (productProductionCenters?.filter(ppc => Number(ppc.product_id) === Number(editingProduct.id)).map(ppc => Number(ppc.center_id)) || [])
    : [];
  const existingModifierGroupIds = editingProduct
    ? (productModifierGroups?.filter(pmg => Number(pmg.product_id) === Number(editingProduct.id)).map(pmg => Number(pmg.group_id)) || [])
    : [];

  // Get the operation center for existing production centers (for edit mode)
  const getExistingCenterId = () => {
    if (editingProduct && existingProductionCenters.length > 0) {
      const prodCenter = productionCenters?.find(pc => pc.id === existingProductionCenters[0]);
      return prodCenter?.operation_center_id || '';
    }
    return '';
  };

  const [step, setStep] = useState(editingProduct ? 8 : 1);
  const [showAdvancedRouting, setShowAdvancedRouting] = useState(false);
  const initialForm = {
    name: editingProduct?.name || '',
    categoryId: editingProduct?.category_id || '',
    categoriaImpresionId: editingProduct?.categoria_impresion_id || '',
    centroProduccionExclusivoId: editingProduct?.centro_produccion_exclusivo_id || '',
    basePrice: editingProduct?.base_price ?? 0,
    allowDiscount: editingProduct?.allow_discount ?? true,
    trackInventory: editingProduct?.track_inventory ?? false,
    image_url: editingProduct?.image_url || '',
    description: editingProduct?.description || '',
    estimated_prep_min: editingProduct?.estimated_prep_min ?? 15,
    productionCenterIds: existingProductionCenters,
    modifierGroupIds: existingModifierGroupIds,
    recipe: [],
    operationCenterId: editingProduct?.operation_center_id || getExistingCenterId() || ''
  };
  const [form, setForm] = useState(initialForm);
  const initialFormRef = useRef(initialForm);
  const [loading, setLoading] = useState(false);
  const [modifierSearch, setModifierSearch] = useState('');
  const [inventoryItems, setInventoryItems] = useState([]);
  const toast = useToast();

  const isEditing = !!editingProduct;
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current);

  // Filter production centers by selected operation center
  const filteredProductionCenters = form.operationCenterId
    ? productionCenters?.filter(pc => Number(pc.operation_center_id) === Number(form.operationCenterId)) || []
    : productionCenters || [];

  const getCenterPrinterInfo = (center) => {
    return printers?.find(p => p.id === center.printer_id) 
      || (center.printer_ip ? { name: center.printer_name, ip: center.printer_ip, port: center.printer_port } : null);
  };

  useEffect(() => {
    if (editingProduct && editingProduct.track_inventory) {
      loadRecipe();
    }
    loadInventoryItems();
  }, []);

  const loadRecipe = async () => {
    try {
      const data = await api.inventory.getRecipe(editingProduct.id);
      const mapped = data.map(r => ({ inventoryItemId: r.inventory_item_id, quantity: r.quantity }));
      initialFormRef.current = { ...initialFormRef.current, recipe: mapped };
      setForm(prev => ({ ...prev, recipe: mapped }));
    } catch {}
  };

  const loadInventoryItems = async () => {
    try {
      const data = await api.inventory.list();
      setInventoryItems(data);
    } catch {}
  };

  const steps = [
    { num: 1, label: 'Nombre' },
    { num: 2, label: 'Categoría' },
    { num: 3, label: 'Precio' },
    { num: 4, label: 'Centro' },
    { num: 5, label: 'Producción' },
    { num: 6, label: 'Receta' },
    { num: 7, label: 'Modificadores' },
    { num: 8, label: isEditing ? 'Resumen / Foto' : 'Confirmar' }
  ];

  const handleNext = () => {
    if (step === 1 && !form.name.trim()) {
      toast.error('Ingresa el nombre del producto');
      return;
    }
    if (step === 2 && !form.categoryId) {
      toast.error('Selecciona una categoría');
      return;
    }
    if (step === 3 && (!form.basePrice || Number(form.basePrice) <= 0)) {
      toast.error('Ingresa un precio válido');
      return;
    }
    setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Ingresa el nombre del producto');
      setStep(1);
      return;
    }
    if (!form.categoryId) {
      toast.error('Selecciona una categoría');
      setStep(2);
      return;
    }
    if (!form.basePrice || Number(form.basePrice) <= 0) {
      toast.error('Ingresa un precio válido');
      setStep(3);
      return;
    }
    setLoading(true);
    try {
      let productId = editingProduct?.id;
      const payload = { 
        ...form, 
        isActive: isEditing ? (editingProduct?.is_active ?? 1) : 1,
        centerId: form.operationCenterId || null,
        categoriaImpresionId: form.categoriaImpresionId ? Number(form.categoriaImpresionId) : null,
        centroProduccionExclusivoId: form.centroProduccionExclusivoId ? Number(form.centroProduccionExclusivoId) : null,
        imageUrl: form.image_url || null,
        image_url: form.image_url || null,
        description: form.description || null,
        estimatedPrepMin: form.estimated_prep_min ? Number(form.estimated_prep_min) : 15,
        estimated_prep_min: form.estimated_prep_min ? Number(form.estimated_prep_min) : 15,
      };
      if (isEditing) {
        await api.settings.updateProduct(editingProduct.id, payload);
      } else {
        const result = await api.settings.createProduct(payload);
        productId = result.productId;
      }
      await api.updateProductProductionCenters(productId, form.productionCenterIds);
      if (isEditing) {
        await api.settings.clearProductModifierGroups(productId);
      }
      for (let i = 0; i < form.modifierGroupIds.length; i++) {
        await api.settings.setProductSteps(productId, form.modifierGroupIds[i], i + 1);
      }
      if (form.trackInventory) {
        await api.inventory.saveRecipe(productId, { ingredients: form.recipe });
      } else {
        await api.inventory.saveRecipe(productId, { ingredients: [] });
      }
      toast.success(isEditing ? '¡Producto actualizado!' : '¡Producto creado!');
      onCreated();
    } catch (error) {
      console.error('Error al guardar producto:', error);
      toast.error(error?.message || 'Error al guardar');
    } finally {
      setLoading(false);
    }
  };

  const toggleProductionCenter = (centerId) => {
    setForm(prev => {
      const isSelected = prev.productionCenterIds.includes(centerId);
      const newIds = isSelected
        ? prev.productionCenterIds.filter(id => id !== centerId)
        : [...prev.productionCenterIds, centerId];

      let exclusive = prev.centroProduccionExclusivoId;
      if (!isSelected && (!exclusive || newIds.length === 1)) {
        exclusive = centerId;
      } else if (isSelected && exclusive === centerId) {
        exclusive = newIds.length > 0 ? newIds[0] : '';
      }

      return {
        ...prev,
        productionCenterIds: newIds,
        centroProduccionExclusivoId: exclusive
      };
    });
  };

  const toggleModifierGroup = (groupId) => {
    setForm(prev => {
      const ids = prev.modifierGroupIds.includes(groupId)
        ? prev.modifierGroupIds.filter(id => id !== groupId)
        : [...prev.modifierGroupIds, groupId];
      return { ...prev, modifierGroupIds: ids };
    });
  };

  const headerSteps = isEditing ? (
    <div className="flex flex-wrap items-center gap-1.5 mt-3">
      {steps.map((s) => {
        const isCurrent = step === s.num;
        return (
          <button
            key={s.num}
            type="button"
            onClick={() => setStep(s.num)}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer ${
              isCurrent
                ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100'
            }`}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  ) : (
    <div className="flex flex-wrap items-center gap-y-2 gap-x-1 mt-3">
      {steps.map((s, idx) => {
        const isDone = step > s.num;
        const isCurrent = step === s.num;
        return (
          <div key={s.num} className="flex items-center flex-shrink-0">
            <button
              type="button"
              disabled={!isDone}
              onClick={() => isDone && setStep(s.num)}
              title={s.label}
              className={`min-w-[26px] h-6 rounded-full flex items-center justify-center text-[11px] font-bold px-1.5 transition-colors ${
                isDone
                  ? 'bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer'
                  : isCurrent
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-400 cursor-default'
              }`}
            >
              {isDone ? <Check className="w-3 h-3" /> : s.num}
            </button>
            {idx < steps.length - 1 && (
              <div className={`w-2.5 sm:w-3 h-0.5 mx-0.5 ${isDone ? 'bg-emerald-500' : 'bg-gray-200'}`} />
            )}
          </div>
        );
      })}
      <span className="text-[11px] text-gray-500 ml-1 flex-shrink-0 font-medium">
        Paso {step} de {steps.length}
      </span>
    </div>
  );

  return (
    <SettingsModal
      onClose={onClose}
      title={isEditing ? 'Editar Producto' : 'Nuevo Producto'}
      headerExtra={headerSteps}
      isDirty={isDirty}
      disabled={loading}
      maxWidth="sm:max-w-lg lg:max-w-xl"
      bodyClassName="px-5 sm:px-6 py-5 space-y-6"
      footer={({ requestClose }) => (
        <div className="flex gap-3">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={requestClose}
                disabled={loading}
                className="flex-1 py-3 bg-gray-100 text-gray-700 font-semibold rounded-xl hover:bg-gray-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={loading}
                className="flex-1 py-3 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Actualizar'}
              </button>
            </>
          ) : (
            <>
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="flex-1 py-3 bg-gray-100 text-gray-700 font-semibold rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
                >
                  Atrás
                </button>
              ) : (
                <button
                  type="button"
                  onClick={requestClose}
                  className="flex-1 py-3 bg-gray-100 text-gray-700 font-semibold rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              {step < 8 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="flex-1 py-3 bg-primary-600 text-white font-semibold rounded-xl hover:bg-primary-700 transition-colors cursor-pointer"
                >
                  Siguiente
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={loading}
                  className="flex-1 py-3 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Crear Producto'}
                </button>
              )}
            </>
          )}
        </div>
      )}
    >
          {step === 1 && (
            <div className="space-y-6">
              <div>
                {!isEditing && <p className="text-gray-500 text-sm mb-1">Paso 1 de {steps.length}</p>}
                <h4 className="text-lg font-semibold text-gray-900">¿Cómo se llama el producto?</h4>
              </div>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                className="w-full px-4 py-4 border-2 border-gray-200 rounded-xl text-lg focus:border-primary-500 focus:outline-none transition-colors"
                placeholder="Ej: Hamburguesa clasica"
                autoFocus
              />

              {/* Foto Opcional al crear */}
              <div className="pt-2">
                <ImageUploadField
                  label="Foto del Platillo (Opcional)"
                  value={form.image_url}
                  onChange={(url) => setForm({ ...form, image_url: url })}
                  type="products"
                  aspectRatio="square"
                  helperText="Formatos: PNG, JPG o WebP (conversión automática a WebP optimizado)"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                {!isEditing && <p className="text-gray-500 text-sm mb-1">Paso 2 de {steps.length}</p>}
                <h4 className="text-lg font-semibold text-gray-900">¿A qué categoría pertenece?</h4>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {categories.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, categoryId: cat.id });
                      if (!isEditing) setStep(3);
                    }}
                    className={`p-4 rounded-xl border-2 text-left transition-all ${
                      form.categoryId === cat.id
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <ProductIconBadge
                      categoryName={cat.name}
                      size="sm"
                      className="mb-2"
                    />
                    <p className="font-medium text-gray-900 break-words text-sm">{cat.name}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                {!isEditing && <p className="text-gray-500 text-sm mb-1">Paso 3 de {steps.length}</p>}
                <h4 className="text-lg font-semibold text-gray-900">¿Cuál es el precio?</h4>
              </div>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-gray-400">Q</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={form.basePrice}
                  onFocus={e => e.target.select()}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^\d*\.?\d{0,2}$/.test(val)) {
                      setForm({ ...form, basePrice: val });
                    }
                  }}
                  className="w-full pl-10 pr-4 py-4 border-2 border-gray-200 rounded-xl text-2xl font-bold focus:border-primary-500 focus:outline-none transition-colors"
                  placeholder="0.00"
                  autoFocus
                />
              </div>
              <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                <input
                  type="checkbox"
                  checked={form.allowDiscount}
                  onChange={(e) => setForm({ ...form, allowDiscount: e.target.checked })}
                  className="w-5 h-5 rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">Permite descuento</span>
              </label>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                {!isEditing && <p className="text-gray-500 text-sm mb-1">Paso 4 de {steps.length}</p>}
                <h4 className="text-lg font-semibold text-gray-900">¿A qué centro pertenece?</h4>
                <p className="text-xs text-gray-400 mt-1">Selecciona el local/restaurant donde estará disponible este producto</p>
              </div>
              {!centers?.length ? (
                <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-xl">
                  <p>No hay centros configurados.</p>
                  <p className="text-xs mt-1">Crea centros en la pestaña "Centros"</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {centers.map(center => (
                    <button
                      key={center.id}
                      onClick={() => {
                        setForm({ ...form, operationCenterId: center.id, productionCenterIds: [] });
                      }}
                      className={`w-full p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3 ${
                        form.operationCenterId === center.id
                          ? 'border-primary-500 bg-primary-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        form.operationCenterId === center.id
                          ? 'border-primary-500 bg-primary-500'
                          : 'border-gray-300'
                      }`}>
                        {form.operationCenterId === center.id && (
                          <Check className="w-3 h-3 text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">{center.name}</p>
                        <p className="text-xs text-gray-500">Centro de Venta</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-xs text-gray-400 text-center">Las áreas de preparación se mostrarán en el siguiente paso según el centro de venta seleccionado</p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div>
                {!isEditing && <p className="text-gray-500 text-sm mb-1">Paso 5 de {steps.length}</p>}
                <h4 className="text-lg font-semibold text-gray-900">¿Dónde se prepara / elabora este producto?</h4>
                <p className="text-xs text-gray-500 mt-1">
                  Selecciona la cocina, barra o estación responsable. La comanda se imprimirá automáticamente en su ticketera asignada.
                </p>
              </div>

              {/* Selector directo de estaciones */}
              <div className="space-y-2.5">
                {!filteredProductionCenters.length ? (
                  <div className="text-center py-6 px-4 bg-amber-50 border border-amber-200 rounded-2xl">
                    <AlertCircle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-amber-800">No hay áreas de preparación registradas</p>
                    <p className="text-xs text-amber-600 mt-1">
                      Crea tus áreas de preparación (ej. Cocina, Barra) en Infraestructura y Piso antes de continuar.
                    </p>
                  </div>
                ) : (
                  filteredProductionCenters.map(center => {
                    const printer = getCenterPrinterInfo(center);
                    const isSelected = form.productionCenterIds.includes(center.id);
                    return (
                      <button
                        key={center.id}
                        type="button"
                        onClick={() => toggleProductionCenter(center.id)}
                        className={`w-full p-4 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${
                          isSelected
                            ? 'border-primary-500 bg-primary-50/40 shadow-sm ring-1 ring-primary-500/50'
                            : 'border-gray-200 hover:border-gray-300 bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'
                          }`}>
                            <ChefHat className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className={`font-semibold text-sm ${isSelected ? 'text-primary-950' : 'text-gray-900'}`}>
                                {center.name}
                              </p>
                              {form.centroProduccionExclusivoId === center.id && (
                                <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded">
                                  Principal
                                </span>
                              )}
                            </div>
                            
                            {/* Printer connection info */}
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {printer ? (
                                <span className="inline-flex flex-wrap items-center gap-1 max-w-full break-all text-xs font-mono font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-lg">
                                  <Printer className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>{printer.name || center.printer_name}</span>
                                  <span className="text-emerald-600 text-[11px]">({printer.ip}:{printer.port || 9100})</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs text-amber-700 bg-amber-50 border border-amber-200/70 px-2 py-0.5 rounded-lg">
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                  <span>Sin ticketera (Solo pantalla KDS)</span>
                                </span>
                              )}
                            </div>

                            {isSelected && (
                              <p className="text-[11px] text-primary-700 font-medium mt-1.5 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5 text-primary-600 shrink-0" />
                                <span>Los tickets se enviarán a esta estación</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-1 transition-colors ${
                          isSelected ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 bg-white'
                        }`}>
                          {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Opciones avanzadas de enrutamiento */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvancedRouting(!showAdvancedRouting)}
                  className="w-full flex items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100/80 text-left transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    <span className="text-xs font-bold text-slate-700">
                      Opciones Avanzadas (Enrutamiento por Matriz de Áreas/Barra)
                    </span>
                  </div>
                  {showAdvancedRouting ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {showAdvancedRouting && (
                  <div className="p-4 bg-white border-t border-slate-200 space-y-4">
                    {/* Categoría de Impresión (Enrutamiento dinámico) */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-800">
                        Categoría de Impresión (Matriz Dinámica)
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Permite que el producto cambie de impresora según el área donde se ordene (ej. Bar Piscina vs Bar Principal).
                      </p>
                      <select
                        value={form.categoriaImpresionId}
                        onChange={e => setForm({ ...form, categoriaImpresionId: e.target.value ? Number(e.target.value) : '' })}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-primary-500 font-medium"
                      >
                        <option value="">Heredar de categoría del menú ({categories.find(c => c.id === form.categoryId)?.name || 'General'})...</option>
                        {printCategories.map(pc => (
                          <option key={pc.id} value={pc.id}>🖨️ {pc.nombre}</option>
                        ))}
                      </select>
                    </div>

                    {/* Override centro exclusivo */}
                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <label className="block text-xs font-bold text-purple-900">
                        Forzar Área de Preparación Exclusiva (Override)
                      </label>
                      <p className="text-[11px] text-purple-700/80">
                        Garantiza que siempre saldrá en esta área fija sin importar el área de la orden.
                      </p>
                      <select
                        value={form.centroProduccionExclusivoId}
                        onChange={e => setForm({ ...form, centroProduccionExclusivoId: e.target.value ? Number(e.target.value) : '' })}
                        className="w-full px-3.5 py-2 bg-purple-50/50 border border-purple-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 font-medium"
                      >
                        <option value="">Automático (Según área de preparación seleccionada)</option>
                        {productionCenters.map(center => (
                          <option key={center.id} value={center.id}>
                            {center.name} {center.printer_name ? `(${center.printer_name})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-6">
              <div>
                {!isEditing && <p className="text-gray-500 text-sm mb-1">Paso 6 de {steps.length}</p>}
                <h4 className="text-lg font-semibold text-gray-900">¿Controlar inventario?</h4>
              </div>
              <label className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                <input
                  type="checkbox"
                  checked={form.trackInventory}
                  onChange={(e) => setForm({ ...form, trackInventory: e.target.checked })}
                  className="w-5 h-5 rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">Descontar del inventario al vender</span>
              </label>

              {form.trackInventory && (
                <>
                  <p className="text-xs text-gray-400">Agrega los insumos que consume este producto</p>
                  {inventoryItems.length === 0 ? (
                    <p className="text-sm text-gray-500 text-center py-6 bg-gray-50 rounded-xl">No hay insumos registrados. Crea insumos en Reportes &gt; Inventario</p>
                  ) : (
                    <div className="space-y-3">
                      {form.recipe.map((ing, idx) => (
                        <div key={idx} className="flex items-center gap-2 bg-gray-50 rounded-xl p-3">
                          <select
                            value={ing.inventoryItemId}
                            onChange={e => {
                              const recipe = [...form.recipe];
                              recipe[idx] = { ...recipe[idx], inventoryItemId: Number(e.target.value) };
                              setForm({ ...form, recipe });
                            }}
                            className="flex-1 min-w-0 border border-gray-200 rounded-lg px-2.5 py-2 text-sm bg-white"
                          >
                            <option value="">Seleccionar...</option>
                            {inventoryItems.map(item => (
                              <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={ing.quantity}
                            onChange={e => {
                              const recipe = [...form.recipe];
                              recipe[idx] = { ...recipe[idx], quantity: Number(e.target.value) };
                              setForm({ ...form, recipe });
                            }}
                            className="w-20 shrink-0 border border-gray-200 rounded-lg px-2.5 py-2 text-sm bg-white"
                            placeholder="0"
                          />
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, recipe: form.recipe.filter((_, i) => i !== idx) })}
                            className="p-2 shrink-0 text-red-500 hover:bg-red-50 rounded-lg"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      <button
                        onClick={() => setForm({ ...form, recipe: [...form.recipe, { inventoryItemId: '', quantity: 0 }] })}
                        className="w-full py-3 border-2 border-dashed border-gray-300 rounded-xl text-sm text-gray-500 hover:border-primary-400 hover:text-primary-600 transition-colors"
                      >
                        + Agregar insumo
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {step === 7 && (
            <div className="space-y-6">
              <div>
                {!isEditing && <p className="text-gray-500 text-sm mb-1">Paso 7 de {steps.length}</p>}
                <h4 className="text-lg font-semibold text-gray-900">¿Qué modificadores necesita?</h4>
                <p className="text-xs text-gray-400 mt-1">Selecciona los grupos de opciones disponibles para este producto</p>
              </div>
              {modifierGroups?.length > 5 && (
                <input
                  type="text"
                  value={modifierSearch}
                  onChange={(e) => setModifierSearch(e.target.value)}
                  placeholder="Buscar modificador..."
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                />
              )}
              {!modifierGroups?.length ? (
                <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-xl">
                  <p>No hay modificadores configurados.</p>
                  <p className="text-xs mt-1">Crea modificadores en la pestaña "Modificadores"</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-1">
                  {modifierGroups?.filter(g => g.name.toLowerCase().includes(modifierSearch.toLowerCase())).map(group => (
                    <button
                      key={group.id}
                      onClick={() => toggleModifierGroup(group.id)}
                      className={`w-full p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3 ${
                        form.modifierGroupIds.includes(group.id)
                          ? 'border-primary-500 bg-primary-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                        form.modifierGroupIds.includes(group.id)
                          ? 'border-primary-500 bg-primary-500'
                          : 'border-gray-300'
                      }`}>
                        {form.modifierGroupIds.includes(group.id) && (
                          <Check className="w-3 h-3 text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">{group.name}</p>
                        <p className="text-xs text-gray-500">
                          {group.is_mandatory ? 'Obligatorio' : 'Opcional'} • Min: {group.min_select} / Max: {group.max_select}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 8 && (
            <div className="space-y-5">
              <div>
                <h4 className="text-lg font-semibold text-gray-900">
                  {isEditing ? 'Resumen y Foto del Producto' : 'Confirma los datos'}
                </h4>
              </div>
              <div className="bg-gray-50 rounded-xl p-4 sm:p-5 space-y-3.5">
                <div className="flex justify-between items-start gap-3">
                  <span className="text-gray-500 text-sm shrink-0">Producto</span>
                  <span className="font-bold text-gray-900 text-right break-words min-w-0">{form.name}</span>
                </div>
                <div className="flex justify-between items-start gap-3">
                  <span className="text-gray-500 text-sm shrink-0">Centro</span>
                  <span className="font-medium text-gray-900 text-right break-words min-w-0">
                    {centers?.find(c => c.id === form.operationCenterId)?.name || 'No asignado'}
                  </span>
                </div>
                <div className="flex justify-between items-start gap-3">
                  <span className="text-gray-500 text-sm shrink-0">Categoría</span>
                  <span className="font-medium text-gray-900 text-right break-words min-w-0">
                    {categories.find(c => c.id === form.categoryId)?.name}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-3">
                  <span className="text-gray-500 text-sm shrink-0">Precio</span>
                  <span className="font-bold text-primary-600 whitespace-nowrap">Q {Number(form.basePrice).toFixed(2)}</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1.5 py-1">
                  <span className="text-gray-500 text-sm shrink-0">Estación y Ticketera</span>
                  <div className="sm:text-right space-y-1 min-w-0">
                    {form.productionCenterIds.length > 0 ? (
                      form.productionCenterIds.map(id => {
                        const c = productionCenters.find(pc => pc.id === id);
                        const p = getCenterPrinterInfo(c || {});
                        return (
                          <div key={id} className="text-sm font-medium text-gray-900 flex flex-wrap items-center sm:justify-end gap-1.5">
                            <span>{c?.name}</span>
                            {p ? (
                              <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-1.5 py-0.5 rounded font-mono break-all">
                                🖨️ {p.name || 'Ticketera'} ({p.ip})
                              </span>
                            ) : (
                              <span className="text-[11px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                📺 KDS
                              </span>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
                        ⚠️ Sin estación asignada
                      </span>
                    )}
                  </div>
                </div>
                {form.categoriaImpresionId && (
                  <div className="flex justify-between items-start gap-3 py-1">
                    <span className="text-gray-500 text-sm shrink-0">Cat. Impresión</span>
                    <span className="font-medium text-gray-900 text-right text-sm break-words min-w-0">
                      {printCategories.find(pc => pc.id === form.categoriaImpresionId)?.nombre}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center gap-3">
                  <span className="text-gray-500 text-sm shrink-0">Inventario</span>
                  <span className="font-medium text-gray-900 text-right text-sm">{form.trackInventory ? `Sí (${form.recipe.length} insumos)` : 'No'}</span>
                </div>
                <div className="flex justify-between items-start gap-3">
                  <span className="text-gray-500 text-sm shrink-0">Modificadores</span>
                  <span className="font-medium text-gray-900 text-right text-sm break-words min-w-0">
                    {form.modifierGroupIds.length > 0
                      ? form.modifierGroupIds.map(id => modifierGroups?.find(g => g.id === id)?.name).join(', ')
                      : 'Ninguno'}
                  </span>
                </div>

                {/* Multimedia y Presencia en Menú Digital */}
                <div className="pt-3 border-t border-gray-200 space-y-3">
                  <span className="text-xs font-bold text-gray-800 block">
                    Foto y Presencia en Menú Digital (Auto-Comanda y QR)
                  </span>
                  <ImageUploadField
                    label="Foto del Platillo"
                    value={form.image_url}
                    onChange={(url) => setForm({ ...form, image_url: url })}
                    type="products"
                    aspectRatio="square"
                    helperText="PNG, JPG o WebP (se optimiza y guarda en formato WebP de alta fidelidad)"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Descripción para comensales:
                      </label>
                      <textarea
                        rows={2}
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        placeholder="Descripción atractiva de ingredientes..."
                        className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-primary-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Tiempo aprox. de preparación (min):
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="180"
                        value={form.estimated_prep_min}
                        onChange={(e) => setForm({ ...form, estimated_prep_min: e.target.value })}
                        placeholder="15"
                        className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-primary-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
    </SettingsModal>
  );
}

// Categories Section
