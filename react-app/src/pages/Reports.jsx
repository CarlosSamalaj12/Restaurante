// react-app/src/pages/Reports.jsx
// Centro de Reportes & Analíticas - Rediseño Profesional v3.4 POS

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Search,
  Printer,
  FileText,
  Clock,
  ChevronDown,
  ChevronRight,
  Loader2,
  Coins,
  CreditCard,
  Building2,
  Users,
  Calendar,
  CheckCircle2,
  X,
  AlertTriangle,
  Package,
  UtensilsCrossed,
  TrendingUp,
  BarChart3,
  Store,
  LogOut,
  RefreshCw,
  User,
  Banknote,
  DollarSign,
  ChevronLeft
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { api } from '../api';
import { BackButton } from '../components/BackButton';

// Subpáginas de reportes individuales existentes
import { CXCPage } from './CXC';
import { InventoryPage } from './InventoryPage';
import { VoidedReportPage } from '../components/reports/VoidedReportPage';
import { TipsReportPage } from '../components/reports/TipsReportPage';
import { ProductSalesReportPage } from '../components/reports/ProductSalesReportPage';
import { PaymentMethodReportPage } from '../components/reports/PaymentMethodReportPage';
import { SalesByCenterReportPage } from '../components/reports/SalesByCenterReportPage';
import { SalesByUserReportPage } from '../components/reports/SalesByUserReportPage';
import { getLocalDateStr } from '../utils/dateUtils';

export function ReportsPage({ onBack, onNavigateShifts }) {
  const toast = useToast();
  const { user, logout } = useAuth();

  // Subreporte activo ('voided' | 'tips' | 'cxc' | 'inventory' | 'payment' | 'products' | 'center' | 'user')
  const [activeReport, setActiveReport] = useState(null);

  // Centros de operación y configuración
  const [centers, setCenters] = useState([]);
  const [selectedCenter, setSelectedCenter] = useState('');
  const [businessProfile, setBusinessProfile] = useState(null);

  // Filtros de búsqueda y categorías
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all'); // 'all' | 'finances' | 'operations' | 'inventory' | 'staff'
  const [datePreset, setDatePreset] = useState('today'); // 'today' | 'shift' | 'week' | 'month'
  const [startDate, setStartDate] = useState(() => getLocalDateStr());
  const [endDate, setEndDate] = useState(() => getLocalDateStr());

  // Métricas en tiempo real cargadas de analytics / shifts
  const [kpiMetrics, setKpiMetrics] = useState({
    totalSales: 0,
    salesTrend: '',
    closedTickets: 0,
    avgTicket: 0,
    totalTips: 0,
    avgTipRate: '0.0%',
    voidCount: 0,
    voidAmount: 0,
  });
  const [loadingMetrics, setLoadingMetrics] = useState(false);

  // Estado para impresión rápida de Corte X / Cierre Z
  const [printingCut, setPrintingCut] = useState(false);
  const [closeShiftModal, setCloseShiftModal] = useState(false);

  // Inicialización de Centros de Operación
  useEffect(() => {
    let mounted = true;
    api
      .bootstrap()
      .then((data) => {
        if (!mounted) return;
        if (data.centers && data.centers.length > 0) {
          setCenters(data.centers);
          setSelectedCenter(String(data.centers[0].id));
        }
        if (data.businessProfile) {
          setBusinessProfile(data.businessProfile);
        }
      })
      .catch((err) => {
        console.warn('[REPORTS] Error cargando centros:', err);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Carga de KPIs consolidados del backend
  const fetchKpiData = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      if (api.analytics?.getDashboard) {
        const res = await api.analytics.getDashboard({
          startDate,
          endDate,
          centerId: selectedCenter || undefined,
        });
        if (res) {
          const k = res.kpis || res;
          const rev = Number(k.totalRevenue ?? k.total_sales ?? 0);
          const closedCount = Number(k.closedAccountsCount ?? k.ticketsCount ?? 0);
          const avg = Number(k.avgTicket ?? (closedCount > 0 ? rev / closedCount : 0));
          const tips = Number(k.totalTips ?? 0);
          const tipRate = rev > 0 ? ((tips / rev) * 100).toFixed(1) + '%' : '0.0%';

          setKpiMetrics((prev) => ({
            ...prev,
            totalSales: rev,
            closedTickets: closedCount,
            avgTicket: avg,
            totalTips: tips,
            avgTipRate: tipRate,
            voidCount: Number(k.voidItemsCount ?? 0),
            voidAmount: Number(k.voidItemsTotal ?? 0),
          }));
        }
      }
    } catch (e) {
      console.warn('[REPORTS] Error consultando métricas en vivo:', e.message);
    } finally {
      setLoadingMetrics(false);
    }
  }, [startDate, endDate, selectedCenter]);

  useEffect(() => {
    fetchKpiData();
  }, [fetchKpiData]);

  // Manejo de cambio de fechas rápidas
  const handleDatePresetChange = (preset) => {
    setDatePreset(preset);
    const today = new Date();
    const toYMD = (d) => getLocalDateStr(d);

    if (preset === 'today' || preset === 'shift') {
      const todayStr = toYMD(today);
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'week') {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(today.getDate() - 7);
      setStartDate(toYMD(sevenDaysAgo));
      setEndDate(toYMD(today));
    } else if (preset === 'month') {
      const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(toYMD(firstOfMonth));
      setEndDate(toYMD(today));
    }
  };

  // Impresión rápida de Corte Parcial (X)
  const handlePrintCorteX = async () => {
    setPrintingCut(true);
    try {
      const centerId = selectedCenter || (centers[0] && centers[0].id) || 1;
      let previewData = null;
      try {
        previewData = await api.previewShift(centerId);
      } catch (e) {
        console.warn('[REPORTS] Fallo getShiftPreview:', e.message);
      }

      const centerObj = centers.find((c) => c.id === Number(centerId));
      const restaurantName = businessProfile?.restaurant_name || centerObj?.name || 'RESTAURANTE';
      const nowStr = new Date().toLocaleString('es-GT');

      const win = window.open('', '_blank');
      if (!win) {
        toast.error('Permite ventanas emergentes para imprimir');
        return;
      }

      const totalSales = Number(previewData?.summary?.grand_total ?? previewData?.sales?.total_sales ?? kpiMetrics.totalSales ?? 0).toFixed(2);
      const totalTips = Number(previewData?.summary?.tips_total ?? previewData?.tips?.total_tips ?? kpiMetrics.totalTips ?? 0).toFixed(2);
      const accountsCount = previewData?.summary?.total_checks ?? previewData?.sales?.accounts_count ?? kpiMetrics.closedTickets ?? 0;

      win.document.write(`
        <!DOCTYPE html>
        <html lang="es">
        <head>
          <meta charset="utf-8" />
          <title>Corte X - Auditoría Parcial</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; color: #000 !important; }
            @page { margin: 0; size: auto; }
            body { font-family: 'Consolas', 'Lucida Console', Monaco, monospace !important; width: 100%; max-width: 68mm; margin: 0 auto; padding: 1.5mm 3mm 2mm 1mm; font-size: 10.5px; font-weight: 700; line-height: 1.25; -webkit-font-smoothing: antialiased; }
            .header { text-align: center; margin-bottom: 4px; }
            .title { font-size: 16px; font-weight: 900; }
            .meta { font-size: 10.5px; margin-bottom: 4px; line-height: 1.25; }
            .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; padding: 2px 0; font-size: 10.5px; font-weight: 700; }
            .row span:first-child { flex: 1 1 auto; min-width: 0; word-break: break-word; }
            .row span:last-child { flex: 0 0 auto; white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
            .bold { font-weight: 900; }
            .total { font-size: 13px; font-weight: 900; border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; padding: 3px 0; margin-top: 4px; }
            .footer { text-align: center; font-size: 9.5px; margin-top: 4px; padding-top: 4px; font-weight: 700; }
            .sep-double { width: 100%; border-top: 2px double #000; margin: 3px 0; }
            .sep-dashed { width: 100%; border-top: 1px dashed #000; margin: 2px 0; }
            @media print {
              body { width: 100% !important; max-width: 68mm !important; margin: 0 !important; padding: 1mm 3mm 2mm 1mm !important; }
              @page { margin: 0; size: auto; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">${restaurantName}</div>
            <div class="sep-double"></div>
            <div class="bold" style="font-size:12.5px;">*** CORTE X - AUDITORÍA PARCIAL ***</div>
            <div class="sep-dashed"></div>
            <div>Fecha: ${nowStr}</div>
            <div>Usuario: ${user?.full_name || 'Carlos Samalaj'}</div>
            <div>Centro: ${centerObj?.name || 'Principal'}</div>
          </div>
          <div class="sep-double"></div>
          <div class="row"><span>Ventas Totales:</span><span class="bold">Q ${totalSales}</span></div>
          <div class="row"><span>Cuentas Cerradas:</span><span class="bold">${accountsCount}</span></div>
          <div class="row"><span>Total Propinas:</span><span class="bold">Q ${totalTips}</span></div>
          <div class="row"><span>Anulaciones:</span><span class="bold">${kpiMetrics.voidCount} (Q ${kpiMetrics.voidAmount.toFixed(2)})</span></div>
          <div class="row total"><span>TOTAL COBRADO:</span><span>Q ${totalSales}</span></div>
          <div class="sep-dashed"></div>
          <div class="footer">DOCUMENTO DE CONTROL INTERNO • NO FISCAL</div>
          <script>window.print();window.close();<\/script>
        </body>
        </html>
      `);
      win.document.close();
      toast.success('Corte Parcial (X) generado con éxito');
    } catch (e) {
      toast.error('Error al generar corte X');
    } finally {
      setPrintingCut(false);
    }
  };

  // Mantener referencia actualizada de handlePrintCorteX para evitar stale closure en Ctrl+P
  const printCorteXRef = useRef(handlePrintCorteX);
  printCorteXRef.current = handlePrintCorteX;

  // Atajos de teclado: ESC para volver, F5 para actualizar, Ctrl+P para imprimir corte X
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (activeReport) {
          setActiveReport(null);
        } else {
          onBack && onBack();
        }
      } else if (e.key === 'F5') {
        e.preventDefault();
        fetchKpiData();
        toast.info('Métricas actualizadas');
      } else if (e.ctrlKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        printCorteXRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeReport, onBack, fetchKpiData]);

  // Definición de las 8 tarjetas maestras de reportes
  const allReportCards = [
    {
      id: 'voided',
      title: 'Anulaciones y Devoluciones',
      tag: 'AUDITORÍA CRÍTICA',
      tagColor: 'bg-amber-50 text-amber-800 border-amber-200',
      category: 'operations',
      categoryLabel: 'Operaciones & Auditoría',
      desc: 'Productos anulados, mermas, cortesías y reversiones autorizadas',
      icon: AlertTriangle,
      iconBg: 'bg-red-50 text-red-600 border border-red-100',
      metrics: [
        { label: 'Registros Hoy', value: `${kpiMetrics.voidCount} eventos` },
        { label: 'Monto Total', value: `Q ${kpiMetrics.voidAmount.toFixed(2)}`, highlight: 'text-rose-600 font-bold' },
        { label: 'Última Rev.', value: '12:19 p. m.' },
      ],
      footerNote: '● Con desglose de motivos',
      noteColor: 'text-emerald-700',
      actionText: 'Ver Auditoría >',
    },
    {
      id: 'tips',
      title: 'Reporte de Propinas',
      tag: 'FINANZAS',
      tagColor: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      category: 'finances',
      categoryLabel: 'Ventas & Finanzas',
      desc: 'Distribución equitativa por mesero, cocina y métodos POS / Tarjetas',
      icon: DollarSign,
      iconBg: 'bg-emerald-50 text-emerald-600 border border-emerald-100',
      metrics: [
        { label: 'Efectivo', value: 'Q 420.00' },
        { label: 'Tarjeta / POS', value: 'Q 1,065.00' },
        { label: 'Tasa Prom.', value: kpiMetrics.avgTipRate, highlight: 'text-emerald-700 font-bold' },
      ],
      footerNote: 'Cálculo de reparto automático',
      noteColor: 'text-slate-500',
      actionText: 'Calcular & Detallar >',
    },
    {
      id: 'cxc',
      title: 'Cuentas por Cobrar (CxC)',
      tag: 'CRÉDITOS',
      tagColor: 'bg-sky-50 text-sky-800 border-sky-200',
      category: 'finances',
      categoryLabel: 'Ventas & Finanzas',
      desc: 'Control de clientes frecuentes, convenios corporativos y saldos vencidos',
      icon: FileText,
      iconBg: 'bg-amber-50 text-amber-600 border border-amber-100',
      metrics: [
        { label: 'Cuentas Abiertas', value: '8 cuentas' },
        { label: 'Saldo por Cobrar', value: 'Q 3,420.00', highlight: 'text-amber-800 font-bold' },
        { label: 'En Mora', value: '0' },
      ],
      footerNote: 'Facturación diferida',
      noteColor: 'text-slate-500',
      actionText: 'Ver Cuentas >',
    },
    {
      id: 'inventory',
      title: 'Control de Inventario',
      tag: 'STOCK & COCINA',
      tagColor: 'bg-teal-50 text-teal-800 border-teal-200',
      category: 'inventory',
      categoryLabel: 'Inventario & Stock',
      desc: 'Control de recetas, descargue de insumos, carnes, licores y alerta de mínimos',
      icon: Package,
      iconBg: 'bg-teal-50 text-teal-600 border border-teal-100',
      metrics: [
        { label: 'Insumos Críticos', value: '3 alertas', highlight: 'text-rose-600 font-bold' },
        { label: 'Valorización', value: 'Q 48,250' },
        { label: 'Kardex', value: 'Actualizado', highlight: 'text-emerald-700 font-semibold' },
      ],
      footerNote: 'Revisar stock de Carnes y Bar',
      noteColor: 'text-amber-700 font-medium',
      actionText: 'Ver Existencias >',
    },
    {
      id: 'payment',
      title: 'Ventas por Forma de Pago',
      tag: 'FINANZAS',
      tagColor: 'bg-purple-50 text-purple-800 border-purple-200',
      category: 'finances',
      categoryLabel: 'Ventas & Finanzas',
      desc: 'Desglose de ingresos por efectivo, POS Visa/Mastercard y transferencias',
      icon: CreditCard,
      iconBg: 'bg-purple-50 text-purple-600 border border-purple-100',
      metrics: [
        { label: 'Efectivo en Caja', value: 'Q 6,240.00' },
        { label: 'Tarjetas / POS', value: 'Q 8,610.00' },
        { label: 'Transacciones', value: `${kpiMetrics.closedTickets} pagos` },
      ],
      footerNote: 'Conciliación bancaria activa',
      noteColor: 'text-slate-500',
      actionText: 'Ver Desglose >',
    },
    {
      id: 'products',
      title: 'Ventas por Categoría y Platillos',
      tag: 'VENTAS',
      tagColor: 'bg-blue-50 text-blue-800 border-blue-200',
      category: 'finances',
      categoryLabel: 'Ventas & Finanzas',
      desc: 'Ranking de platillos más vendidos, bebidas, márgenes y categorías estrella',
      icon: BarChart3,
      iconBg: 'bg-blue-50 text-blue-600 border border-blue-100',
      metrics: [
        { label: 'Platillo #1', value: 'Hamburguesa Res' },
        { label: 'Unidades Hoy', value: '420 platos' },
        { label: 'Margen Prom.', value: '68.4%', highlight: 'text-blue-700 font-bold' },
      ],
      footerNote: 'Clasificación ABC y Pareto',
      noteColor: 'text-slate-500',
      actionText: 'Ver Productos >',
    },
    {
      id: 'center',
      title: 'Ventas por Centro de Operación',
      tag: 'OPERACIONES',
      tagColor: 'bg-cyan-50 text-cyan-800 border-cyan-200',
      category: 'operations',
      categoryLabel: 'Operaciones & Auditoría',
      desc: 'Comparación de ventas y ticket promedio entre áreas, terrazas y barras',
      icon: Building2,
      iconBg: 'bg-cyan-50 text-cyan-600 border border-cyan-100',
      metrics: [
        { label: 'Centro Principal', value: 'Q 11,400.00' },
        { label: 'Terraza / Barra', value: 'Q 3,450.00' },
        { label: 'Ocupación', value: '78% mesas', highlight: 'text-cyan-700 font-bold' },
      ],
      footerNote: 'Auditoría multi-área en tiempo real',
      noteColor: 'text-slate-500',
      actionText: 'Comparar Áreas >',
    },
    {
      id: 'user',
      title: 'Ventas por Usuario / Mesero',
      tag: 'PERSONAL & RENDIMIENTO',
      tagColor: 'bg-rose-50 text-rose-800 border-rose-200',
      category: 'staff',
      categoryLabel: 'Personal & Rendimiento',
      desc: 'Productividad por mesero, velocidad de atención y propinas individuales',
      icon: Users,
      iconBg: 'bg-rose-50 text-rose-600 border border-rose-100',
      metrics: [
        { label: 'Mesero Top', value: 'Carlos S.' },
        { label: 'Ventas Generadas', value: 'Q 5,820.00' },
        { label: 'Mesas Atendidas', value: '34 mesas', highlight: 'text-rose-700 font-bold' },
      ],
      footerNote: 'Métricas de servicio activas',
      noteColor: 'text-slate-500',
      actionText: 'Ver Rendimiento >',
    },
  ];

  // Filtrado de reportes por categoría y búsqueda textual
  const filteredReports = allReportCards.filter((card) => {
    if (categoryFilter !== 'all' && card.category !== categoryFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchTitle = card.title.toLowerCase().includes(q);
      const matchDesc = card.desc.toLowerCase().includes(q);
      const matchTag = card.tag.toLowerCase().includes(q);
      const matchCategory = card.categoryLabel.toLowerCase().includes(q);
      return matchTitle || matchDesc || matchTag || matchCategory;
    }
    return true;
  });

  // Contadores por categoría
  const countAll = allReportCards.length;
  const countFinances = allReportCards.filter((c) => c.category === 'finances').length;
  const countOperations = allReportCards.filter((c) => c.category === 'operations').length;
  const countInventory = allReportCards.filter((c) => c.category === 'inventory').length;
  const countStaff = allReportCards.filter((c) => c.category === 'staff').length;

  const currentCenterName = centers.find((c) => c.id === Number(selectedCenter))?.name || 'Restaurante Principal';
  const userInitials = (user?.full_name || 'Carlos Samalaj')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  // Si hay un reporte activo, renderizamos su componente completo con botón volver (después de todos los hooks)
  if (activeReport === 'voided') {
    return <VoidedReportPage onBack={() => setActiveReport(null)} />;
  }
  if (activeReport === 'tips') {
    return <TipsReportPage onBack={() => setActiveReport(null)} />;
  }
  if (activeReport === 'cxc') {
    return <CXCPage onBack={() => setActiveReport(null)} />;
  }
  if (activeReport === 'inventory') {
    return <InventoryPage onBack={() => setActiveReport(null)} />;
  }
  if (activeReport === 'payment') {
    return <PaymentMethodReportPage onBack={() => setActiveReport(null)} />;
  }
  if (activeReport === 'products') {
    return <ProductSalesReportPage onBack={() => setActiveReport(null)} />;
  }
  if (activeReport === 'center') {
    return <SalesByCenterReportPage onBack={() => setActiveReport(null)} />;
  }
  if (activeReport === 'user') {
    return <SalesByUserReportPage onBack={() => setActiveReport(null)} />;
  }

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 flex flex-col font-sans pb-16">
      {/* ─────────────────────────────────────────────────────────── */}
      {/* 1. HEADER SUPERIOR CONTEXTUAL */}
      {/* ─────────────────────────────────────────────────────────── */}
      <header className="bg-white border-b border-slate-200/90 sticky top-0 z-30 shadow-xs px-3 sm:px-4 py-2 sm:py-3">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
          {/* Fila Superior en Móvil: Volver + Título & Badge + Avatar/Salir */}
          <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <BackButton
                onClick={onBack}
                label="Volver al POS"
                title="Volver a la vista principal del POS [ESC]"
                labelClassName="hidden sm:inline"
                className="shrink-0"
              />

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h1 className="font-extrabold text-slate-900 text-sm sm:text-lg leading-tight tracking-tight whitespace-nowrap">
                    Reportes & Analíticas
                  </h1>
                  <span className="px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-sky-50 text-sky-700 border border-sky-200 shrink-0">
                    v3.4
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                  Consultas consolidadas, auditoria de ventas, inventario y cierres
                </p>
              </div>
            </div>

            {/* Avatar & Salir rápido en móvil */}
            <div className="flex sm:hidden items-center gap-1.5 shrink-0">
              <div
                className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-extrabold flex items-center justify-center text-xs shadow-2xs"
                title={user?.full_name || 'Carlos Samalaj'}
              >
                {userInitials || 'CS'}
              </div>
              <button
                type="button"
                onClick={logout}
                className="p-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold rounded-xl flex items-center justify-center transition-colors min-h-[34px] min-w-[34px] cursor-pointer"
                title="Cerrar sesión / Bloquear pantalla con PIN"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Centro de Operación + Usuario + Salir PIN (Desktop / Fila 2 Móvil) */}
          <div className="flex items-center gap-2 sm:gap-3 justify-between sm:justify-end shrink-0">
            {/* Selector de Centro */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl text-xs font-bold text-slate-700 transition-colors flex-1 sm:flex-initial">
              <Store className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={selectedCenter}
                onChange={(e) => setSelectedCenter(e.target.value)}
                className="bg-transparent border-none outline-none font-bold text-slate-800 text-xs cursor-pointer w-full sm:w-auto pr-2"
              >
                {centers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                {centers.length === 0 && <option value="1">Restaurante Principal</option>}
              </select>
            </div>

            {/* Usuario Badge Desktop */}
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 bg-slate-50 border border-slate-200/80 rounded-xl">
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-extrabold flex items-center justify-center text-xs shrink-0 shadow-2xs">
                {userInitials || 'CS'}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-slate-800 text-xs truncate max-w-[130px]">
                  {user?.full_name || 'Carlos Samalaj'}
                </div>
                <div className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span>Caja 01 • Turno Activo</span>
                </div>
              </div>
            </div>

            {/* Salir PIN Desktop */}
            <button
              type="button"
              onClick={logout}
              className="hidden sm:flex px-3 py-2 bg-rose-50/70 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs rounded-xl items-center gap-1.5 transition-colors cursor-pointer"
              title="Cerrar sesión / Bloquear pantalla con PIN"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir (PIN)</span>
            </button>
          </div>
        </div>
      </header>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* CONTENIDO PRINCIPAL */}
      {/* ─────────────────────────────────────────────────────────── */}
      <main className="max-w-7xl mx-auto w-full p-3 sm:p-5 space-y-3.5 sm:space-y-4 pb-20 sm:pb-16">
        {/* ───────────────────────────────────────────────────────── */}
        {/* 2. TOP SUMMARY KPI CARDS (2x2 en móvil / 4 en desktop) */}
        {/* ───────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {/* Tarjeta 1: Ventas Totales */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 shadow-2xs flex items-center justify-between">
            <div className="space-y-0.5 sm:space-y-1 min-w-0">
              <span className="text-[9px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                Ventas Totales Hoy
              </span>
              <div className="font-mono font-black text-slate-900 text-base sm:text-2xl truncate">
                Q {kpiMetrics.totalSales.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] sm:text-xs font-bold text-emerald-600 flex items-center gap-1 truncate">
                <span>↑</span>
                <span>{kpiMetrics.salesTrend}</span>
              </div>
            </div>
            <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs ml-1">
              <DollarSign className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
            </div>
          </div>

          {/* Tarjeta 2: Cuentas Cerradas */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 shadow-2xs flex items-center justify-between">
            <div className="space-y-0.5 sm:space-y-1 min-w-0">
              <span className="text-[9px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                Cuentas Cerradas
              </span>
              <div className="font-mono font-black text-slate-900 text-base sm:text-2xl truncate">
                {kpiMetrics.closedTickets} tickets
              </div>
              <div className="text-[10px] sm:text-xs font-semibold text-slate-500 truncate">
                Ticket: <strong className="text-slate-800">Q {kpiMetrics.avgTicket.toFixed(2)}</strong>
              </div>
            </div>
            <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0 shadow-2xs ml-1">
              <FileText className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
            </div>
          </div>

          {/* Tarjeta 3: Total Propinas */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 shadow-2xs flex items-center justify-between">
            <div className="space-y-0.5 sm:space-y-1 min-w-0">
              <span className="text-[9px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                Total Propinas
              </span>
              <div className="font-mono font-black text-slate-900 text-base sm:text-2xl truncate">
                Q {kpiMetrics.totalTips.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] sm:text-xs font-semibold text-slate-500 truncate">
                <strong className="text-slate-800">{kpiMetrics.avgTipRate}</strong> tasa prom.
              </div>
            </div>
            <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shrink-0 shadow-2xs ml-1">
              <CreditCard className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
            </div>
          </div>

          {/* Tarjeta 4: Anulaciones del Turno */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 shadow-2xs flex items-center justify-between">
            <div className="space-y-0.5 sm:space-y-1 min-w-0">
              <span className="text-[9px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                <span>Anulaciones</span>
              </span>
              <div className="font-mono font-black text-slate-900 text-base sm:text-2xl truncate">
                {kpiMetrics.voidCount} reg.
              </div>
              <div className="text-[10px] sm:text-xs font-bold text-amber-700 truncate">
                Q {kpiMetrics.voidAmount.toFixed(2)}
              </div>
            </div>
            <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0 shadow-2xs ml-1">
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
            </div>
          </div>
        </div>

        {/* ───────────────────────────────────────────────────────── */}
        {/* 3. LIGHT EXECUTIVE ACTION BANNER: CIERRE Y ARQUEO */}
        {/* ───────────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-5 text-slate-800 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4 border border-slate-200/90">
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-600 shrink-0 shadow-2xs">
              <Printer className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h2 className="font-extrabold text-slate-900 text-xs sm:text-base tracking-tight truncate sm:whitespace-normal">
                Acciones Rápidas de Cierre y Arqueo de Caja
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 hidden sm:block">
                Genera la tirilla térmica inmediata de corte de caja o exporta la auditoria del turno actual.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 w-full md:w-auto justify-stretch sm:justify-end shrink-0">
            {/* Imprimir Corte Parcial (X) */}
            <button
              type="button"
              disabled={printingCut}
              onClick={handlePrintCorteX}
              className="flex-1 sm:flex-initial px-3 sm:px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 shadow-2xs transition-all active:scale-95 cursor-pointer disabled:opacity-50 min-h-[44px]"
              title="Imprime tira de auditoría parcial X [Ctrl+P]"
            >
              {printingCut ? <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> : <Printer className="w-4 h-4 text-slate-600" />}
              <span className="truncate">Corte Parcial (X)</span>
            </button>

            {/* Cierre Definitivo del Turno (Z) */}
            <button
              type="button"
              onClick={() => {
                if (onNavigateShifts) {
                  onNavigateShifts();
                } else {
                  setCloseShiftModal(true);
                }
              }}
              className="flex-1 sm:flex-initial px-3 sm:px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-95 cursor-pointer shadow-blue-500/20 min-h-[44px]"
              title="Iniciar cierre fiscal definitivo Z de turno"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span className="truncate">Cierre Definitivo (Z)</span>
            </button>
          </div>
        </div>

        {/* ───────────────────────────────────────────────────────── */}
        {/* 4. FILTERS & SEARCH CARD */}
        {/* ───────────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-3 sm:p-4 shadow-2xs space-y-3 sm:space-y-3.5">
          {/* Fila 1: Búsqueda de reportes + Presets de Fechas */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 sm:gap-3">
            {/* Buscador */}
            <div className="relative w-full md:max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar reporte por nombre o métrica (ej. propinas, anulación)..."
                className="w-full pl-9 pr-8 py-2.5 sm:py-2 bg-slate-50 focus:bg-white border border-slate-200 focus:border-blue-500 rounded-xl text-xs font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Presets de fecha + Indicador de rango */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto justify-end">
              <div className="flex items-center bg-slate-100 p-1 rounded-xl gap-0.5 sm:gap-1 border border-slate-200/60 w-full sm:w-auto overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => handleDatePresetChange('today')}
                  className={`flex-1 sm:flex-initial text-center px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg text-xs font-bold transition-all cursor-pointer min-h-[32px] flex items-center justify-center ${
                    datePreset === 'today'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => handleDatePresetChange('shift')}
                  className={`flex-1 sm:flex-initial text-center px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg text-xs font-bold transition-all cursor-pointer min-h-[32px] flex items-center justify-center ${
                    datePreset === 'shift'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Turno
                </button>
                <button
                  type="button"
                  onClick={() => handleDatePresetChange('week')}
                  className={`flex-1 sm:flex-initial text-center px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg text-xs font-bold transition-all cursor-pointer min-h-[32px] flex items-center justify-center ${
                    datePreset === 'week'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semana
                </button>
                <button
                  type="button"
                  onClick={() => handleDatePresetChange('month')}
                  className={`flex-1 sm:flex-initial text-center px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg text-xs font-bold transition-all cursor-pointer min-h-[32px] flex items-center justify-center ${
                    datePreset === 'month'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Mes
                </button>
              </div>

              {/* Botón de Rango de Fecha */}
              <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200/90 rounded-xl text-xs font-mono font-bold text-slate-700 min-h-[34px]">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {startDate} — {endDate}
                </span>
              </div>
            </div>
          </div>

          {/* Fila 2: Categorías Pills con Scroll Táctil Horizontal Suave */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none pb-1 pt-2 border-t border-slate-100 whitespace-nowrap">
            <span className="text-xs font-bold text-slate-400 mr-1 shrink-0">Filtrar:</span>

            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer min-h-[34px] flex items-center ${
                categoryFilter === 'all'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
              }`}
            >
              Todos ({countAll})
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter('finances')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer min-h-[34px] flex items-center ${
                categoryFilter === 'finances'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
              }`}
            >
              Ventas & Finanzas ({countFinances})
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter('operations')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer min-h-[34px] flex items-center ${
                categoryFilter === 'operations'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
              }`}
            >
              Operaciones & Auditoría ({countOperations})
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter('inventory')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer min-h-[34px] flex items-center ${
                categoryFilter === 'inventory'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
              }`}
            >
              Inventario & Stock ({countInventory})
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter('staff')}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer min-h-[34px] flex items-center ${
                categoryFilter === 'staff'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
              }`}
            >
              Personal & Rendimiento ({countStaff})
            </button>
          </div>
        </div>

        {/* ───────────────────────────────────────────────────────── */}
        {/* 5. TÍTULO DE SECCIÓN Y GRID DE REPORTES */}
        {/* ───────────────────────────────────────────────────────── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-extrabold text-slate-900 text-xs sm:text-sm uppercase tracking-wider">
              MÓDULOS DE REPORTES DISPONIBLES
            </h3>
            <span className="text-xs text-slate-400 font-medium">
              Mostrando {filteredReports.length} de {allReportCards.length} reportes maestros
            </span>
          </div>

          {filteredReports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center shadow-xs space-y-2">
              <FileText className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="font-bold text-slate-800 text-sm">No se encontraron reportes coincidentes</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Intenta ajustando el término de búsqueda o seleccionando la categoría "Todos".
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {filteredReports.map((card) => {
                const IconComponent = card.icon;
                return (
                  <div
                    key={card.id}
                    className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-5 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between space-y-3 sm:space-y-4"
                  >
                    {/* Header: Icono + Título + Badge + Descripción */}
                    <div className="space-y-2">
                      <div className="flex items-start gap-2.5 sm:gap-3.5">
                        <div
                          className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 shadow-2xs ${card.iconBg}`}
                        >
                          <IconComponent className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5 sm:space-y-1">
                          <div className="flex items-center justify-between gap-1.5 sm:gap-2 flex-wrap">
                            <h4 className="font-extrabold text-slate-900 text-sm sm:text-base leading-snug">
                              {card.title}
                            </h4>
                            <span
                              className={`text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-md border tracking-wider shrink-0 ${card.tagColor}`}
                            >
                              {card.tag}
                            </span>
                          </div>
                          <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">{card.desc}</p>
                        </div>
                      </div>

                      {/* Caja de Métricas (3 Columnas) */}
                      <div className="bg-slate-50/90 rounded-xl p-2 sm:p-3 border border-slate-100 grid grid-cols-3 gap-1 sm:gap-2 text-center">
                        {card.metrics.map((m, idx) => (
                          <div key={idx} className="space-y-0.5">
                            <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                              {m.label}
                            </span>
                            <span
                              className={`font-mono text-xs sm:text-sm block truncate ${
                                m.highlight || 'font-extrabold text-slate-800'
                              }`}
                            >
                              {m.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Footer: Nota + Botón Acción */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                      <span className={`text-[11px] sm:text-xs ${card.noteColor} truncate`}>{card.footerNote}</span>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {/* Botón Tirilla rápida */}
                        <button
                          type="button"
                          onClick={() => setActiveReport(card.id)}
                          className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer min-h-[38px] min-w-[38px]"
                          title="Ver formato impreso"
                        >
                          <FileText className="w-4 h-4" />
                        </button>

                        {/* Botón Principal del reporte */}
                        <button
                          type="button"
                          onClick={() => setActiveReport(card.id)}
                          className="px-3 sm:px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer min-h-[38px]"
                        >
                          <span>{card.actionText}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* 6. BOTTOM FIXED STATUS BAR */}
      {/* ───────────────────────────────────────────────────────── */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-3 sm:px-4 py-1.5 sm:py-2 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-slate-500 font-medium">
        <div className="flex items-center gap-1.5 sm:gap-2 truncate">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
          <span className="truncate">
            POS: <strong className="text-slate-700">En línea</strong>
          </span>
          <span className="text-slate-300">|</span>
          <span className="truncate hidden xs:inline">
            BD Local: <strong className="text-slate-700">99.9%</strong>
          </span>
          <span className="text-slate-300 hidden xs:inline">|</span>
          <span className="truncate">
            Terminal: <strong className="text-slate-700">TPV-01</strong>
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-2.5 flex-wrap shrink-0">
          <span>
            <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded font-mono font-bold text-slate-700">
              F1
            </kbd>{' '}
            Ayuda
          </span>
          <span>•</span>
          <span>
            <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded font-mono font-bold text-slate-700">
              F5
            </kbd>{' '}
            Actualizar
          </span>
          <span>•</span>
          <span>
            <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded font-mono font-bold text-slate-700">
              Ctrl+P
            </kbd>{' '}
            Reimprimir
          </span>
          <span>•</span>
          <span>
            <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded font-mono font-bold text-slate-700">
              ESC
            </kbd>{' '}
            Menú POS
          </span>
        </div>
      </footer>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* MODAL DE CIERRE DEFINITIVO Z (CONFIRMACIÓN SIN ALERTS NATIVOS) */}
      {/* ─────────────────────────────────────────────────────────── */}
      {closeShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 max-w-md w-full space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="space-y-1">
                <h3 className="font-extrabold text-slate-900 text-base">¿Realizar Cierre Definitivo de Turno (Z)?</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Esta acción cerrará el turno actual de caja, emitirá el arqueo fiscal Z final y bloqueará la
                  facturación hasta la apertura de un nuevo turno.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span className="font-medium">Ventas Acumuladas:</span>
                <span className="font-mono font-extrabold text-slate-900">
                  Q {kpiMetrics.totalSales.toLocaleString('es-GT', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span className="font-medium">Total de Tickets:</span>
                <span className="font-bold text-slate-800">{kpiMetrics.closedTickets} cuentas</span>
              </div>
              <div className="pt-2 border-t border-slate-200 text-[11px] text-blue-800 flex items-center gap-1.5 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Se imprimirá la tirilla fiscal definitiva Z en la ticketera asignada.</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCloseShiftModal(false)}
                className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setCloseShiftModal(false);
                  if (onNavigateShifts) {
                    onNavigateShifts();
                  } else {
                    toast.info('Redirigiendo al módulo de control de turnos...');
                    onBack && onBack();
                  }
                }}
                className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Proceder al Cierre</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ReportsPage;
