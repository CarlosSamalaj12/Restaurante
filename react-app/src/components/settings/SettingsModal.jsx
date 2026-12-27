import { useState, useEffect, useCallback } from 'react';
import { m } from 'framer-motion';
import { X, AlertTriangle } from 'lucide-react';

/**
 * Hook reutilizable para manejar cierre seguro (X, backdrop, Escape)
 * con confirmación de "¿Descartar cambios?" únicamente cuando isDirty es true.
 */
export function useDiscardGuard({ isDirty = false, onClose, disabled = false }) {
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const requestClose = useCallback(() => {
    if (disabled) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else if (onClose) {
      onClose();
    }
  }, [disabled, isDirty, onClose]);

  const confirmDiscard = useCallback(() => {
    setShowDiscardConfirm(false);
    if (onClose) onClose();
  }, [onClose]);

  const cancelDiscard = useCallback(() => {
    setShowDiscardConfirm(false);
  }, []);

  const handleBackdropClick = useCallback(
    (e) => {
      if (e.target === e.currentTarget) {
        requestClose();
      }
    },
    [requestClose]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [requestClose, showDiscardConfirm]);

  return {
    showDiscardConfirm,
    requestClose,
    confirmDiscard,
    cancelDiscard,
    handleBackdropClick,
  };
}

/**
 * Overlay ligero de confirmación cuando hay cambios sin guardar.
 */
export function DiscardConfirmOverlay({ open, onContinue, onDiscard }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onContinue();
      }}
    >
      <m.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.16 }}
        className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-2xl border border-slate-100 text-center"
      >
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center mx-auto mb-3.5">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h4 className="text-base font-bold text-slate-900">¿Descartar cambios?</h4>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          Tienes cambios sin guardar. Si sales ahora, se perderán los datos ingresados.
        </p>
        <div className="flex gap-2.5 mt-5">
          <button
            type="button"
            onClick={onContinue}
            className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            Seguir editando
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            Descartar
          </button>
        </div>
      </m.div>
    </div>
  );
}

/**
 * Contenedor estándar móvil/desktop para modales y wizards de Configuración.
 * - Botón X siempre visible arriba a la derecha
 * - Cierre por backdrop y Escape
 * - Confirmación automática si isDirty === true
 * - Scroll interno sin recortar botones (max-h-[90dvh] flex flex-col)
 * - Padding de safe-area inferior para iOS
 */
export function SettingsModal({
  onClose,
  title,
  subtitle,
  badge,
  headerExtra,
  footer,
  isDirty = false,
  disabled = false,
  maxWidth = 'sm:max-w-md',
  bodyClassName = 'p-5',
  zIndex = 'z-50',
  children,
}) {
  const {
    showDiscardConfirm,
    requestClose,
    confirmDiscard,
    cancelDiscard,
    handleBackdropClick,
  } = useDiscardGuard({ isDirty, onClose, disabled });

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/50 backdrop-blur-[1px] ${zIndex} flex items-end sm:items-center justify-center p-0 sm:p-4`}
        onClick={handleBackdropClick}
      >
        <m.div
          initial={{ y: '100%', opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.9 }}
          transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          className={`bg-white w-full ${maxWidth} sm:rounded-2xl rounded-t-3xl max-h-[92vh] max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl`}
        >
          {/* Handle solo en móvil */}
          <div className="flex justify-center pt-2.5 pb-1 sm:hidden shrink-0">
            <div className="w-10 h-1 bg-slate-300 rounded-full" />
          </div>

          {/* Encabezado fijo con botón X siempre visible */}
          <div className="px-5 sm:px-6 pt-3 sm:pt-4 pb-3 border-b border-slate-100 shrink-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900 text-lg leading-tight break-words">
                    {title}
                  </h3>
                  {badge}
                </div>
                {subtitle && (
                  <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={requestClose}
                disabled={disabled}
                aria-label="Cerrar"
                title="Cerrar / Cancelar"
                className="p-2 -mr-1.5 -mt-1 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 active:scale-95 transition-all shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {headerExtra}
          </div>

          {/* Cuerpo con scroll interno */}
          <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}>
            {children}
          </div>

          {/* Footer fijo con safe-area inferior iOS */}
          {footer && (
            <div className="shrink-0 bg-white px-5 sm:px-6 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:py-4 border-t border-slate-100">
              {typeof footer === 'function' ? footer({ requestClose }) : footer}
            </div>
          )}
        </m.div>
      </div>

      <DiscardConfirmOverlay
        open={showDiscardConfirm}
        onContinue={cancelDiscard}
        onDiscard={confirmDiscard}
      />
    </>
  );
}

export default SettingsModal;
