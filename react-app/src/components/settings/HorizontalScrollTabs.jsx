import { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Barra horizontal de pestañas con:
 * - Flechas < > automáticas cuando hay desbordamiento horizontal
 * - Degradado suave en bordes para indicar que hay más opciones
 * - Desplazamiento horizontal con la rueda del mouse en PC + swipe táctil en móvil
 */
export function HorizontalScrollTabs({
  children,
  className = '',
  innerClassName = 'flex items-center gap-1.5',
  fadeFrom = 'from-white',
  ariaLabel = 'Pestañas de navegación',
}) {
  const scrollRef = useRef(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 2);
    setCanRight(maxScroll > 2 && el.scrollLeft < maxScroll - 2);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollState();

    const onScroll = () => updateScrollState();
    const onWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth + 2) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        el.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateScrollState());
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }
    window.addEventListener('resize', updateScrollState);

    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', updateScrollState);
      if (ro) ro.disconnect();
    };
  }, [updateScrollState, children]);

  const scrollByDir = (dir) => {
    const el = scrollRef.current;
    if (!el) return;
    const amount = Math.max(180, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: dir * amount, behavior: 'smooth' });
  };

  return (
    <div className={`relative max-w-full ${className}`} role="region" aria-label={ariaLabel}>
      {canLeft && (
        <div
          className={`absolute left-0 top-0 bottom-0 z-10 flex items-center pl-1 pr-4 bg-gradient-to-r ${fadeFrom} via-white/85 to-transparent pointer-events-none rounded-l-inherit`}
        >
          <button
            type="button"
            onClick={() => scrollByDir(-1)}
            aria-label="Desplazar pestañas a la izquierda"
            className="pointer-events-auto w-7 h-7 rounded-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-sm flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}

      <div
        ref={scrollRef}
        className={`overflow-x-auto scrollbar-none scroll-smooth ${innerClassName}`}
      >
        {children}
      </div>

      {canRight && (
        <div
          className={`absolute right-0 top-0 bottom-0 z-10 flex items-center pr-1 pl-4 bg-gradient-to-l ${fadeFrom} via-white/85 to-transparent pointer-events-none rounded-r-inherit`}
        >
          <button
            type="button"
            onClick={() => scrollByDir(1)}
            aria-label="Desplazar pestañas a la derecha"
            className="pointer-events-auto w-7 h-7 rounded-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-sm flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default HorizontalScrollTabs;
