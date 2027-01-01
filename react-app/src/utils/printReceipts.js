/**
 * Utilidades de impresión térmica para Cuentas, Precuentas y Comprobantes
 */

import {
  buildReceiptLogoHtml,
  buildThermalPrintTriggerScript,
  sanitizeThermalText,
} from './thermalPrintHelper';

export function printPrecheckThermal({ account, items = [], totals = {}, businessProfile = {} }) {
  const subtitle = businessProfile?.business_subtitle || 'POS RESTAURANTE & BAR';
  const restaurantName = businessProfile?.restaurant_name || account.center_name || 'RESTAURANTE';
  const address = businessProfile?.address || account.center_name || 'Ciudad de Guatemala';
  const nit = businessProfile?.tax_id || businessProfile?.nit || '8492048-2';
  const phone = businessProfile?.phone || '(502) 2345-6789';
  const receiptLogo = businessProfile?.receipt_logo_url || null;
  const logoHtml = buildReceiptLogoHtml(receiptLogo);
  const footerText = sanitizeThermalText(businessProfile?.receipt_footer || '¡Gracias por su preferencia!');

  const checkNumber = account.check_number || `CHK-${String(account.id || '').padStart(4, '0')}`;
  const tableName = account.table_code ? `Mesa ${account.table_code}` : (account.table_name || 'Mostrador / Barra');
  const waiterName = account.waiter_name || 'Personal POS';
  const nowStr = new Date().toLocaleString('es-GT');

  const subtotal = totals.subtotal !== undefined
    ? Number(totals.subtotal)
    : items.reduce((sum, i) => sum + Number(i.line_total || (i.qty * i.unit_price) || 0), 0);
  
  const discount = Number(totals.discountTotal || 0);
  const tip = Number(totals.tipAmount || (totals.tipPercent ? (subtotal * totals.tipPercent / 100) : 0));
  const total = totals.total !== undefined ? Number(totals.total) : (subtotal - discount + tip);

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>Precuenta - ${checkNumber}</title>
      <style>
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color: #000 !important;
        }
        body {
          font-family: 'Courier New', Courier, 'Lucida Console', Monaco, monospace !important;
          width: 100%;
          max-width: 68mm;
          margin: 0 auto;
          padding: 1.5mm 3mm 2mm 1mm;
          color: #000 !important;
          background: #fff !important;
          font-size: 10.5px;
          line-height: 1.3;
          -webkit-font-smoothing: none !important;
          -moz-osx-font-smoothing: grayscale !important;
          font-smooth: never !important;
          text-rendering: geometricPrecision !important;
          image-rendering: pixelated !important;
        }
        .center { text-align: center; }
        .bold { font-weight: 900; }
        .logo-box { text-align: center; margin-bottom: 4px; }
        .logo-box img { max-width: 130px; max-height: 55px; object-fit: contain; filter: grayscale(100%) contrast(300%); image-rendering: pixelated; }
        .subtitle { font-size: 10px; font-weight: bold; color: #000 !important; letter-spacing: 0; text-transform: uppercase; }
        .main-title { font-size: 17px; font-weight: 900; letter-spacing: 0; text-transform: uppercase; margin: 2px 0; color: #000 !important; line-height: 1.2; }
        .branch-info { font-size: 10px; color: #000 !important; font-weight: bold; }
        .tax-info { font-size: 10px; font-weight: bold; color: #000 !important; margin-top: 1px; }

        .doc-banner {
          background-color: #fff !important;
          color: #000 !important;
          text-align: center;
          padding: 3px 2px;
          margin: 6px 0 2px 0;
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 0;
          text-transform: uppercase;
          border: 2px solid #000 !important;
        }
        .doc-subnotice {
          text-align: center;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 0;
          padding: 1px 0;
          border-bottom: 1.5px solid #000;
          margin-bottom: 5px;
          color: #000 !important;
        }

        .meta-box {
          border: 1.5px solid #000;
          border-radius: 0;
          padding: 4px 5px;
          margin: 5px 0;
          font-size: 10.5px;
          font-weight: bold;
          color: #000 !important;
        }
        .meta-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; padding: 1px 0; color: #000 !important; }
        .meta-row span:first-child { flex: 1 1 auto; min-width: 0; }
        .meta-row span:last-child { flex: 0 0 auto; text-align: right; white-space: nowrap; }

        .items-table { width: 100%; border-collapse: collapse; margin: 5px 0; font-size: 10.5px; color: #000 !important; }
        .items-table th { border-bottom: 1.5px solid #000; padding: 2px 0; font-size: 9.5px; font-weight: 900; text-transform: uppercase; color: #000 !important; }
        .items-table td { padding: 2.5px 0; border-bottom: 1px dotted #000; color: #000 !important; font-weight: 700; vertical-align: top; }
        .items-table td:last-child { white-space: nowrap; font-variant-numeric: tabular-nums; padding-left: 4px; }

        .tot-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; padding: 1.5px 0; font-size: 10.5px; font-weight: 700; color: #000 !important; }
        .tot-row span:last-child { flex-shrink: 0; white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
        .grand-total {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
          font-size: 13.5px;
          font-weight: 900;
          border-top: 2px solid #000;
          border-bottom: 2px solid #000;
          padding: 3px 0;
          margin: 4px 0;
          color: #000 !important;
        }
        .grand-total span:last-child { flex-shrink: 0; white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }

        .footer-note {
          font-size: 10px;
          text-align: center;
          padding-top: 6px;
          margin-top: 8px;
          border-top: 1.5px dashed #000;
          line-height: 1.35;
          font-weight: 700;
          color: #000 !important;
        }

        @media print {
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color: #000 !important;
            border-color: #000 !important;
          }
          body {
            width: 100% !important;
            max-width: 68mm !important;
            margin: 0 !important;
            padding: 1mm 3mm 2mm 1mm !important;
            background: #fff !important;
            font-family: 'Courier New', Courier, 'Lucida Console', Monaco, monospace !important;
            -webkit-font-smoothing: none !important;
            text-rendering: geometricPrecision !important;
          }
          .doc-banner {
            background-color: #fff !important;
            color: #000 !important;
            border: 2px solid #000 !important;
          }
          @page { margin: 0; size: auto; }
        }
      </style>
    </head>
    <body>
      <div class="center">
        ${logoHtml}
        <div class="subtitle">${subtitle}</div>
        <div class="main-title">${restaurantName}</div>
        <div class="branch-info">${address}</div>
        <div class="tax-info">NIT: ${nit} • Tel: ${phone}</div>
      </div>

      <div class="doc-banner">*** PRE-CUENTA / ESTADO ***</div>
      <div class="doc-subnotice">DOCUMENTO DE CONTROL • NO ES FACTURA CONTABLE</div>

      <div class="meta-box">
        <div class="meta-row"><span>Comanda / Check:</span><span class="bold">#${checkNumber}</span></div>
        <div class="meta-row"><span>Mesa / Ubicación:</span><span class="bold">${tableName}</span></div>
        <div class="meta-row"><span>Atiende:</span><span>${waiterName}</span></div>
        <div class="meta-row"><span>Fecha y Hora:</span><span>${nowStr}</span></div>
      </div>

      <table class="items-table">
        <thead>
          <tr>
            <th style="text-align:left;width:15%;">Cant</th>
            <th style="text-align:left;width:60%;">Descripción</th>
            <th style="text-align:right;width:25%;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(i => `
            <tr>
              <td style="font-weight:bold;">${i.qty}x</td>
              <td>${i.product_name}</td>
              <td style="text-align:right;font-weight:bold;">Q${Number(i.line_total || (i.qty * i.unit_price) || 0).toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div style="margin-top:4px;">
        <div class="tot-row">
          <span>Subtotal:</span>
          <span>Q${subtotal.toFixed(2)}</span>
        </div>
        ${discount > 0 ? `
          <div class="tot-row">
            <span>Descuento:</span>
            <span>-Q${discount.toFixed(2)}</span>
          </div>
        ` : ''}
        ${tip > 0 ? `
          <div class="tot-row">
            <span>Propina sugerida:</span>
            <span>+Q${tip.toFixed(2)}</span>
          </div>
        ` : ''}
        <div class="grand-total">
          <span>TOTAL:</span>
          <span>Q${total.toFixed(2)}</span>
        </div>
      </div>

      <div class="footer-note">
        ${footerText}
      </div>

      ${buildThermalPrintTriggerScript('__precheckPrinted')}
    </body>
    </html>
  `;

  // 1. Usar un iframe oculto en el DOM para evitar que el bloqueador de ventanas emergentes bloquee la impresión
  try {
    const iframeId = '__precheck_thermal_print_iframe__';
    let iframe = document.getElementById(iframeId);
    if (iframe) {
      iframe.remove();
    }

    iframe = document.createElement('iframe');
    iframe.id = iframeId;
    iframe.setAttribute(
      'style',
      'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;border:none;opacity:0;pointer-events:none;'
    );
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow || iframe.contentDocument;
    const iframeDoc = doc.document || doc;
    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    setTimeout(() => {
      try {
        if (iframe.contentWindow && !iframe.contentWindow.__precheckPrinted) {
          iframe.contentWindow.__precheckPrinted = true;
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        }
      } catch (_) {}
      setTimeout(() => {
        try {
          const el = document.getElementById(iframeId);
          if (el) el.remove();
        } catch (_) {}
      }, 5000);
    }, 2000);

    return;
  } catch (err) {
    console.warn('[PRINT] Fallback a window.open para precuenta:', err);
  }

  // 2. Fallback estándar si el navegador restringe manipulación de iframes
  const win = window.open('', '_blank', 'width=400,height=600');
  if (!win) {
    throw new Error('Permite ventanas emergentes para imprimir');
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
