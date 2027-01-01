import{a as E}from"./index-BHc3pdIu.js";import{b as T,s as z,a as A}from"./thermalPrintHelper-WuP72tT8.js";function D({account:e,items:i=[],totals:r={},businessProfile:t={}}){const c=(t==null?void 0:t.business_subtitle)||"POS RESTAURANTE & BAR",m=(t==null?void 0:t.restaurant_name)||e.center_name||"RESTAURANTE",o=(t==null?void 0:t.address)||e.center_name||"Ciudad de Guatemala",l=(t==null?void 0:t.tax_id)||(t==null?void 0:t.nit)||"8492048-2",b=(t==null?void 0:t.phone)||"(502) 2345-6789",v=(t==null?void 0:t.receipt_logo_url)||null,y=T(v),_=z((t==null?void 0:t.receipt_footer)||"¡Gracias por su preferencia!"),w=e.check_number||`CHK-${String(e.id||"").padStart(4,"0")}`,$=e.table_code?`Mesa ${e.table_code}`:e.table_name||"Mostrador / Barra",k=e.waiter_name||"Personal POS",N=new Date().toLocaleString("es-GT"),s=r.subtotal!==void 0?Number(r.subtotal):i.reduce((a,n)=>a+Number(n.line_total||n.qty*n.unit_price||0),0),g=Number(r.discountTotal||0),x=Number(r.tipAmount||(r.tipPercent?s*r.tipPercent/100:0)),C=r.total!==void 0?Number(r.total):s-g+x,f=`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>Precuenta - ${w}</title>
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
        ${y}
        <div class="subtitle">${c}</div>
        <div class="main-title">${m}</div>
        <div class="branch-info">${o}</div>
        <div class="tax-info">NIT: ${l} • Tel: ${b}</div>
      </div>

      <div class="doc-banner">*** PRE-CUENTA / ESTADO ***</div>
      <div class="doc-subnotice">DOCUMENTO DE CONTROL • NO ES FACTURA CONTABLE</div>

      <div class="meta-box">
        <div class="meta-row"><span>Comanda / Check:</span><span class="bold">#${w}</span></div>
        <div class="meta-row"><span>Mesa / Ubicación:</span><span class="bold">${$}</span></div>
        <div class="meta-row"><span>Atiende:</span><span>${k}</span></div>
        <div class="meta-row"><span>Fecha y Hora:</span><span>${N}</span></div>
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
          ${i.map(a=>`
            <tr>
              <td style="font-weight:bold;">${a.qty}x</td>
              <td>${a.product_name}</td>
              <td style="text-align:right;font-weight:bold;">Q${Number(a.line_total||a.qty*a.unit_price||0).toFixed(2)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>

      <div style="margin-top:4px;">
        <div class="tot-row">
          <span>Subtotal:</span>
          <span>Q${s.toFixed(2)}</span>
        </div>
        ${g>0?`
          <div class="tot-row">
            <span>Descuento:</span>
            <span>-Q${g.toFixed(2)}</span>
          </div>
        `:""}
        ${x>0?`
          <div class="tot-row">
            <span>Propina sugerida:</span>
            <span>+Q${x.toFixed(2)}</span>
          </div>
        `:""}
        <div class="grand-total">
          <span>TOTAL:</span>
          <span>Q${C.toFixed(2)}</span>
        </div>
      </div>

      <div class="footer-note">
        ${_}
      </div>

      ${A("__precheckPrinted")}
    </body>
    </html>
  `;try{const a="__precheck_thermal_print_iframe__";let n=document.getElementById(a);n&&n.remove(),n=document.createElement("iframe"),n.id=a,n.setAttribute("style","position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;border:none;opacity:0;pointer-events:none;"),document.body.appendChild(n);const u=n.contentWindow||n.contentDocument,h=u.document||u;h.open(),h.write(f),h.close(),setTimeout(()=>{try{n.contentWindow&&!n.contentWindow.__precheckPrinted&&(n.contentWindow.__precheckPrinted=!0,n.contentWindow.focus(),n.contentWindow.print())}catch{}setTimeout(()=>{try{const d=document.getElementById(a);d&&d.remove()}catch{}},5e3)},2e3);return}catch(a){console.warn("[PRINT] Fallback a window.open para precuenta:",a)}const p=window.open("","_blank","width=400,height=600");if(!p)throw new Error("Permite ventanas emergentes para imprimir");p.document.open(),p.document.write(f),p.document.close()}async function R({accountId:e,selectedTerminal:i=null,businessProfile:r={},toast:t=null}){const c=(i==null?void 0:i.id)||null,m=(i==null?void 0:i.name)||"terminal";try{const o=await E.printPrecheck(e,c);if(o!=null&&o.printedDirectly)return t&&t.success(`Precuenta impresa en ${o.terminalName||m}`),{ok:!0,printedDirectly:!0};const l=(o==null?void 0:o.printError)||"Impresora no conectada";return t&&t.warning(`${l}: usando impresión del navegador.`),D({account:(o==null?void 0:o.account)||{},items:(o==null?void 0:o.items)||[],totals:(o==null?void 0:o.totals)||{},businessProfile:(o==null?void 0:o.businessProfile)||r}),{ok:!0,printedDirectly:!1,fallback:!0}}catch(o){throw t&&t.error(o.message||"Error al procesar precuenta"),o}}export{R as e};
