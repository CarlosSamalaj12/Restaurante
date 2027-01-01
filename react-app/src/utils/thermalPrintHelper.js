/**
 * Utilidades compartidas para impresión térmica (80mm) desde navegador.
 * Resuelve:
 *  - Recortes en el borde derecho causados por `@page { size: 80mm }` + `width: 72mm; margin: 0 auto`
 *  - Palabra "Logo" rota cuando una imagen relativa falla o no alcanza a cargar en iframe/popup
 *  - Espera segura de carga de imágenes antes de invocar `window.print()`
 */

/**
 * Convierte una URL de logo (relativa o absoluta) en una URL válida dentro de
 * iframes/popups `about:blank`.
 */
export function resolveReceiptLogoUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return null;
  if (/^(data:|blob:|https?:\/\/)/i.test(clean)) return clean;
  try {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return new URL(clean, window.location.origin).href;
    }
  } catch (_) {}
  return clean;
}

/**
 * Genera el bloque HTML del logo térmico con `alt=""` y ocultamiento automático
 * si la imagen falla al cargar (evita imprimir la palabra literal "Logo").
 */
export function buildReceiptLogoHtml(rawUrl) {
  const resolved = resolveReceiptLogoUrl(rawUrl);
  if (!resolved) return '';
  const safeSrc = resolved.replace(/"/g, '&quot;');
  return `
    <div class="logo-box">
      <img src="${safeSrc}" alt="" onerror="if(this.parentElement){this.parentElement.style.display='none';}else{this.style.display='none';}" />
    </div>
  `;
}

/**
 * Script inline que espera la carga de imágenes (máx. 1500 ms), oculta imágenes rotas
 * y dispara `window.print()` una sola vez.
 */
export function buildThermalPrintTriggerScript(flagName = '__thermalPrinted') {
  return `
    <script>
      (function() {
        var flag = ${JSON.stringify(flagName)};
        function runPrint() {
          if (window[flag]) return;
          window[flag] = true;
          try {
            var imgs = document.querySelectorAll('img');
            for (var i = 0; i < imgs.length; i++) {
              if (!imgs[i].complete || imgs[i].naturalWidth === 0) {
                var box = imgs[i].parentElement;
                if (box && box.classList && box.classList.contains('logo-box')) {
                  box.style.display = 'none';
                } else {
                  imgs[i].style.display = 'none';
                }
              }
            }
          } catch (e) {}
          try { window.focus(); } catch (e) {}
          try { window.print(); } catch (e) {}
          if (window.self === window.top) {
            setTimeout(function() {
              try { window.close(); } catch (e) {}
            }, 500);
          }
        }

        function waitImagesAndPrint() {
          var imgs = Array.prototype.slice.call(document.querySelectorAll('img'));
          var pending = imgs.filter(function(img) { return !img.complete; });
          if (pending.length === 0) {
            setTimeout(runPrint, 60);
            return;
          }
          var remaining = pending.length;
          var done = function() {
            remaining--;
            if (remaining <= 0) setTimeout(runPrint, 60);
          };
          pending.forEach(function(img) {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
          setTimeout(runPrint, 1500);
        }

        if (document.readyState === 'complete') {
          waitImagesAndPrint();
        } else {
          window.addEventListener('load', waitImagesAndPrint, { once: true });
          setTimeout(runPrint, 1800);
        }
      })();
    <\/script>
  `;
}

/**
 * Quita emojis incompatibles con fuentes térmicas monoespaciadas (p.ej. 💡 que imprime "¡").
 */
export function sanitizeThermalText(text) {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
