// react-app/src/components/public_menu/CartDrawer.jsx
// Carrito inteligente con soporte de rondas, selección de método de pago y vinculación por dispositivo

import React, { useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  X,
  Trash2,
  Send,
  CreditCard,
  Banknote,
  QrCode,
  ShoppingBag,
  CheckCircle2,
  Receipt,
  Loader2,
  AlertCircle,
  Plus,
  Minus,
} from 'lucide-react';
import api from '../../api';
import { useToast } from '../../hooks/useToast';
import { t } from '../../utils/menuTranslations';

export function CartDrawer({
  isOpen,
  onClose,
  cart,
  setCart,
  tableCode,
  tableToken = '',
  menuMode = 'interactive',
  isKiosk = false,
  sessionData,
  onOrderSuccess,
  onRequestBill,
  lang = 'es',
}) {
  const toast = useToast();
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [isSending, setIsSending] = useState(false);
  const [successInfo, setSuccessInfo] = useState(null);
  const [requestingBill, setRequestingBill] = useState(false);

  const isCatalogMode = String(menuMode || '').toLowerCase() === 'catalog';
  const resolvedToken = tableToken || new URLSearchParams(window.location.search).get('t') || '';

  const subtotal = cart.reduce((sum, it) => sum + it.unitPrice * it.qty, 0);

  const handleUpdateCartQty = (idx, delta) => {
    setCart((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const nextQty = Math.min(99, Math.max(1, Number(item.qty || 1) + delta));
        return { ...item, qty: nextQty };
      })
    );
  };

  const handleSendOrder = async () => {
    if (!cart.length || isCatalogMode || isSending) return;
    const finalMethod = paymentMethod || 'cash';
    try {
      setIsSending(true);

      const payload = {
        sessionToken: sessionData?.sessionToken,
        isKiosk,
        paymentMethod: finalMethod,
        items: cart.map((it) => ({
          productId: it.productId,
          seatNo: 1,
          qty: it.qty,
          notes: it.notes || '',
          modifierOptionIds: (it.modifiers || []).map((m) => m.id),
        })),
      };

      const result = await api.digitalMenu.sendGuestOrder(payload, resolvedToken);
      setSuccessInfo(result);
      setCart([]);
      if (onOrderSuccess) onOrderSuccess(result);
    } catch (err) {
      toast.error(err.message || 'No se pudo enviar la orden. Intenta nuevamente.');
    } finally {
      setIsSending(false);
    }
  };

  const handleBill = async () => {
    if (!sessionData?.sessionToken || isCatalogMode || requestingBill) return;
    const finalMethod = paymentMethod || 'cash';
    try {
      setRequestingBill(true);
      await api.digitalMenu.requestBill(
        { sessionToken: sessionData.sessionToken, paymentMethod: finalMethod },
        resolvedToken
      );
      if (onRequestBill) onRequestBill(finalMethod);
      toast.success('¡Cuenta solicitada! Un mesero se acercará a tu mesa con el cobro.');
      onClose();
    } catch (err) {
      toast.error(err.message || 'Error al solicitar la cuenta');
    } finally {
      setRequestingBill(false);
    }
  };

  if (!isOpen || isCatalogMode) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/80 backdrop-blur-md select-none">
      <m.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        className="relative w-full max-w-md bg-[#0B101B] h-full shadow-2xl flex flex-col border-l border-slate-800/80 overflow-hidden"
      >
        {/* Glow difuminado ambiental */}
        <div className="absolute top-0 right-0 w-72 h-72 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

        {/* Cabecera del Carrito */}
        <div className="relative z-10 p-4 sm:p-5 border-b border-slate-800/80 bg-[#0E1524]/80 backdrop-blur-md flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-inner">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-base text-white tracking-tight">
                {isKiosk
                  ? (lang === 'en' ? 'Your Kiosk Order' : 'Tu Pedido en Kiosco')
                  : (lang === 'en'
                      ? `Table ${tableCode || ''} Order`
                      : `Comanda ${tableCode ? `Mesa ${tableCode}` : ''}`)}
              </h2>
              {sessionData?.checkNumber ? (
                <span className="text-[11px] text-slate-400 font-mono">
                  {lang === 'en' ? 'Active account' : 'Cuenta activa'}: #{sessionData.checkNumber}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  {cart.length}{' '}
                  {cart.length === 1
                    ? (lang === 'en' ? 'item selected' : 'producto seleccionado')
                    : (lang === 'en' ? 'items selected' : 'productos seleccionados')}
                </span>
              )}
            </div>
          </div>

          <button
            onClick={() => {
              setSuccessInfo(null);
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition active:scale-95 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Pantalla de Éxito al Enviar Comanda */}
        {successInfo ? (
          <div className="relative z-10 flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-20 h-20 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-xl shadow-emerald-500/10">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h3 className="text-2xl font-black text-white">
              {lang === 'en' ? 'Order Sent!' : '¡Comanda Enviada!'}
            </h3>
            <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
              {lang === 'en'
                ? 'Your order entered directly into the kitchen system. We will notify you when ready.'
                : 'Tus platillos entraron directamente al sistema de cocina. Te notificaremos cuando estén listos.'}
            </p>
            <div className="p-4 bg-slate-900/80 rounded-2xl border border-slate-800 w-full max-w-xs text-xs space-y-2 shadow-inner">
              <div className="flex justify-between text-slate-400">
                <span>{lang === 'en' ? 'Account Number:' : 'Número de Cuenta:'}</span>
                <span className="font-bold text-white font-mono">{successInfo.checkNumber}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>{lang === 'en' ? 'Items sent:' : 'Platillos enviados:'}</span>
                <span className="font-bold text-emerald-400">
                  {successInfo.itemsSent} {lang === 'en' ? 'items' : 'ítems'}
                </span>
              </div>
            </div>

            <button
              onClick={() => {
                setSuccessInfo(null);
                onClose();
              }}
              className="mt-4 px-6 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow-lg shadow-blue-600/30 transition active:scale-95 cursor-pointer"
            >
              {lang === 'en' ? 'Continue Exploring Menu' : 'Seguir Explorando el Menú'}
            </button>
          </div>
        ) : (
          <>
            {/* Lista de Ítems en el Carrito */}
            <div className="relative z-10 p-4 flex-1 overflow-y-auto space-y-3">
              {cart.length === 0 ? (
                <div className="text-center py-24 text-slate-500 text-xs flex flex-col items-center gap-3">
                  <div className="w-16 h-16 rounded-3xl bg-slate-900/90 border border-slate-800 flex items-center justify-center text-3xl shadow-inner">
                    🛒
                  </div>
                  <span className="text-slate-400 font-medium">{t(lang, 'cartEmpty')}</span>
                  <span className="text-slate-500 text-[11px]">{t(lang, 'cartEmptyHint')}</span>
                </div>
              ) : (
                cart.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl bg-[#111726]/90 border border-slate-800/80 flex items-start justify-between gap-3 text-xs shadow-md transition hover:border-slate-700/80"
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-lg bg-blue-600/20 text-blue-400 font-black text-[11px] border border-blue-500/30">
                          {item.qty}x
                        </span>
                        <span className="font-black text-white text-sm">
                          {lang === 'en' && item.name_en ? item.name_en : item.name}
                        </span>
                      </div>

                      {item.modifiers && item.modifiers.length > 0 && (
                        <div className="text-[11px] text-slate-400 pl-1">
                          {item.modifiers
                            .map((m) => (lang === 'en' && m.name_en ? m.name_en : m.name))
                            .join(', ')}
                        </div>
                      )}

                      {item.notes && (
                        <div className="text-[11px] text-amber-300/90 italic pl-1">
                          "{item.notes}"
                        </div>
                      )}
                    </div>

                    <div className="text-right flex flex-col items-end gap-2 shrink-0">
                      <span className="font-black text-white text-sm font-mono">
                        Q {(item.unitPrice * item.qty).toFixed(2)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center bg-slate-900/90 border border-slate-700/80 rounded-xl p-0.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQty(idx, -1)}
                            disabled={Number(item.qty || 1) <= 1}
                            className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                            title={lang === 'en' ? 'Decrease quantity' : 'Restar cantidad'}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-bold text-xs text-white font-mono">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQty(idx, 1)}
                            className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-300 hover:bg-slate-800 transition cursor-pointer"
                            title={lang === 'en' ? 'Increase quantity' : 'Sumar cantidad'}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-400/80 hover:text-rose-300 hover:bg-rose-500/10 p-1.5 rounded-lg transition cursor-pointer"
                          title={lang === 'en' ? 'Remove item' : 'Eliminar ítem'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer con Métodos de Pago y Confirmación */}
            {cart.length > 0 && (
              <div className="relative z-10 p-5 bg-[#0A0E17]/95 border-t border-slate-800/80 backdrop-blur-md space-y-4">
                {/* Selector de Método de Pago */}
                <div>
                  <span className="text-xs font-bold text-slate-300 block mb-2">
                    {lang === 'en' ? 'Preferred payment method:' : 'Forma de pago preferida:'}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
                        paymentMethod === 'cash'
                          ? 'border-emerald-500 bg-emerald-950/40 text-emerald-300 ring-2 ring-emerald-500/40 shadow-md shadow-emerald-500/10'
                          : 'border-slate-800/80 bg-slate-900/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Banknote className="w-4 h-4 text-emerald-400" />
                      <span>{lang === 'en' ? 'Cash' : 'Efectivo'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
                        paymentMethod === 'card'
                          ? 'border-blue-500 bg-blue-950/40 text-blue-300 ring-2 ring-blue-500/40 shadow-md shadow-blue-500/10'
                          : 'border-slate-800/80 bg-slate-900/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 text-blue-400" />
                      <span>{lang === 'en' ? 'Card' : 'POS Tarjeta'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('transfer')}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
                        paymentMethod === 'transfer'
                          ? 'border-amber-500 bg-amber-950/40 text-amber-300 ring-2 ring-amber-500/40 shadow-md shadow-amber-500/10'
                          : 'border-slate-800/80 bg-slate-900/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      <QrCode className="w-4 h-4 text-amber-400" />
                      <span>{lang === 'en' ? 'Transfer' : 'Transferencia'}</span>
                    </button>
                  </div>
                </div>

                {/* Subtotal */}
                <div className="flex items-center justify-between text-sm font-bold pt-1">
                  <span className="text-slate-400">
                    {lang === 'en' ? 'Order Total:' : 'Total Comanda:'}
                  </span>
                  <span className="text-xl font-black text-white">Q {subtotal.toFixed(2)}</span>
                </div>

                {/* Botón Principal de Envío */}
                <button
                  disabled={isSending}
                  onClick={handleSendOrder}
                  className="w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-blue-600/35 active:scale-98 transition disabled:opacity-50 cursor-pointer"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{lang === 'en' ? 'Sending to Kitchen...' : 'Enviando a Cocina...'}</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>
                        {lang === 'en' ? 'Confirm and Send Order' : 'Confirmar y Enviar Comanda'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Opción de Solicitar la Cuenta en Mesa si no hay items pendientes pero la sesión existe */}
            {cart.length === 0 && sessionData?.accountId && (
              <div className="relative z-10 p-4 bg-[#0A0E17]/95 border-t border-slate-800/80 space-y-3">
                <div>
                  <span className="text-xs font-bold text-slate-300 block mb-2">
                    {lang === 'en' ? 'How would you like to pay the bill?' : '¿Cómo deseas pagar la cuenta?'}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
                        paymentMethod === 'cash'
                          ? 'border-emerald-500 bg-emerald-950/40 text-emerald-300 ring-2 ring-emerald-500/40 shadow-md'
                          : 'border-slate-800/80 bg-slate-900/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Banknote className="w-4 h-4 text-emerald-400" />
                      <span>{lang === 'en' ? 'Cash' : 'Efectivo'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
                        paymentMethod === 'card'
                          ? 'border-blue-500 bg-blue-950/40 text-blue-300 ring-2 ring-blue-500/40 shadow-md'
                          : 'border-slate-800/80 bg-slate-900/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 text-blue-400" />
                      <span>{lang === 'en' ? 'Card' : 'POS Tarjeta'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('transfer')}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-[11px] font-bold transition active:scale-95 cursor-pointer ${
                        paymentMethod === 'transfer'
                          ? 'border-amber-500 bg-amber-950/40 text-amber-300 ring-2 ring-amber-500/40 shadow-md'
                          : 'border-slate-800/80 bg-slate-900/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      <QrCode className="w-4 h-4 text-amber-400" />
                      <span>{lang === 'en' ? 'Transfer' : 'Transferencia'}</span>
                    </button>
                  </div>
                </div>

                <button
                  disabled={requestingBill}
                  onClick={handleBill}
                  className="w-full py-3.5 px-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-black text-xs flex items-center justify-center gap-2 hover:bg-amber-500/20 transition active:scale-98 shadow-lg shadow-amber-500/10 cursor-pointer"
                >
                  <Receipt className="w-4 h-4" />
                  {requestingBill
                    ? (lang === 'en' ? 'Requesting...' : 'Solicitando...')
                    : (lang === 'en' ? 'Request Bill at Table' : 'Solicitar la Cuenta en Mesa')}
                </button>
              </div>
            )}
          </>
        )}
      </m.div>
    </div>
  );
}
