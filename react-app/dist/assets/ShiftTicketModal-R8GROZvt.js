import{R as et,r as P,j as t}from"./vendor-react-BEew3l_z.js";import{u as nt}from"./index-BHc3pdIu.js";import{s as st,b as rt,a as ct}from"./thermalPrintHelper-WuP72tT8.js";import{ap as it,c as lt,bA as dt,X as pt}from"./vendor-icons-YfAJhnSa.js";function c(d){const o=Number(d);return Number.isNaN(o)?"Q0.00":`Q${o.toLocaleString("es-GT",{minimumFractionDigits:2,maximumFractionDigits:2})}`}function B(d){if(!d)return"";try{const o=new Date(d);return Number.isNaN(o.getTime())?"":o.toLocaleTimeString("es-GT",{hour:"2-digit",minute:"2-digit",hour12:!0}).replace(/\s*a\.\s*m\.?/i," AM").replace(/\s*p\.\s*m\.?/i," PM")}catch{return""}}function xt({type:d="X",shiftData:o={},businessProfile:s={},centerName:e="Sucursal Principal",cashierName:a="Cajero",terminalInfo:x={code:"POS-01",name:"Lado A"}}){const i=d==="Z",p=i?"CORTE Z - CIERRE DEFINITIVO":"CORTE X - ARQUEO PARCIAL",N=i?"CIERRE FISCAL Y DE AUDITORÍA DEFINITIVO":"DOCUMENTO DE CONTROL INTERNO - NO CIERRA TURNO",Z=(s==null?void 0:s.business_subtitle)||"POS RESTAURANTE & BAR",M=(s==null?void 0:s.restaurant_name)||"SAMAPOS ARQUEO",A=(s==null?void 0:s.tax_id)||(s==null?void 0:s.nit)||"8492048-2",K=(s==null?void 0:s.phone)||"(502) 2345-6789",j=(s==null?void 0:s.address)||"Ciudad de Guatemala",W=(s==null?void 0:s.receipt_logo_url)||null,z=o.shiftId||o.id||"0001",X=o.openedAt?new Date(o.openedAt).toLocaleString("es-GT"):"---",Q=new Date,J=Q.toLocaleTimeString("es-GT",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:!1}),q=i?o.closedAt?new Date(o.closedAt).toLocaleString("es-GT"):Q.toLocaleString("es-GT"):`EN CURSO (${J})`,H=Number(o.openingCash||0),R=Number(o.cash_total||o.cashTotal||0),V=Number(o.expensesTotal||0),O=Number(o.expectedCash||H+R-V),S=o.closingCash!==null&&o.closingCash!==void 0?Number(o.closingCash):O,T=S-O,Y=Math.abs(T)<.01?"(Cuadrado)":T>0?"(Sobrante)":"(Faltante)",I=o.methods||[{code:"cash",label:"Efectivo"},{code:"card",label:"Tarjeta"},{code:"room_charge",label:"Cargo Habitación"},{code:"cxc",label:"Crédito / CxC"},{code:"courtesy",label:"Exento / Consumos"},{code:"transfer",label:"Transferencia"},{code:"other",label:"Otro"}],E=o.paymentsDetail||[],u=Number(o.grand_total||o.grandTotal||I.reduce((h,g)=>h+Number(o[g.code+"_total"]||0),0));let k="",_=1;for(const h of I){const g=E.filter(L=>L.method===h.code),f=Number(o[h.code+"_total"]||0);if(g.length>0||f>0){const L=u>0?(f/u*100).toFixed(1):"0.0";k+=`
        <div style="margin-top:3px;page-break-inside:avoid;break-inside:avoid;">
          <div class="method-banner">
            <span class="row-left">${_}. ${h.label.toUpperCase()} (${g.length} CHK • ${L}%)</span>
            <span class="row-right">Q${f.toFixed(2)}</span>
          </div>
          <div class="sep-dashed"></div>
          <div style="padding:1px 0;">
            ${g.length>0?g.map((n,l)=>{const m=n.payment_time?B(n.payment_time):n.closed_at?B(n.closed_at):"",b=n.check_number||`CHK-${String(n.account_id).padStart(4,"0")}`;let v="";n.method==="card"&&n.reference_no?v=` • Ref:${n.reference_no}`:n.method==="room_charge"&&(n.room_number||n.reference_no)?v=` • Hab:${n.room_number||n.reference_no}`:n.reference_no&&(v=` • ${n.reference_no}`);const r=l===g.length-1;return`
                <div class="chk-row">
                  <span class="row-left bold">
                    ${b}${m?` ${m}`:""}${v}
                  </span>
                  <span class="row-right bold">Q${Number(n.amount).toFixed(2)}</span>
                </div>
                ${r?"":'<div class="sep-dotted"></div>'}
              `}).join(""):`
              <div class="chk-row">
                <span class="row-left">Total transacciones ${h.label}</span>
                <span class="row-right bold">Q${f.toFixed(2)}</span>
              </div>
            `}
          </div>
        </div>
      `,_++}}const w=o.totalAccounts||(o.paidAccounts?o.paidAccounts.length:E.length?new Set(E.map(h=>h.account_id)).size:0),D=w>0?u/w:0,$=Number(o.discountsTotal||0),C=Number(o.tipsTotal||0),y=st((s==null?void 0:s.shift_receipt_footer)||"Arqueo parcial completado: Todos los cheques han sido consolidados según las formas de pago configuradas en el turno actual."),F=rt(W);return`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>${p} - Turno #${z}</title>
      <style>
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          color: #000 !important;
        }
        @page {
          size: auto;
          margin: 0;
        }
        html, body {
          width: 100% !important;
          height: auto !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #fff !important;
          overflow: visible !important;
        }
        body {
          font-family: 'Consolas', 'Lucida Console', Monaco, monospace !important;
          font-size: 10.5px;
          font-weight: 700;
          line-height: 1.25;
          -webkit-font-smoothing: antialiased !important;
          -moz-osx-font-smoothing: grayscale !important;
          text-rendering: geometricPrecision !important;
        }
        .ticket-wrapper {
          width: 100%;
          max-width: 68mm;
          margin: 0 auto;
          padding: 1.5mm 3mm 2mm 1mm;
        }
        .center { text-align: center; }
        .bold { font-weight: 900; }
        .logo-box { text-align: center; margin-bottom: 3px; }
        .logo-box img { max-width: 115px; max-height: 44px; object-fit: contain; filter: grayscale(100%) contrast(300%); }
        .subtitle { font-size: 10.5px; font-weight: 700; color: #000 !important; text-transform: uppercase; }
        .main-title { font-size: 16px; font-weight: 900; text-transform: uppercase; margin: 1px 0; color: #000 !important; line-height: 1.15; }
        .branch-info { font-size: 10px; color: #000 !important; font-weight: 700; }
        .tax-info { font-size: 10px; font-weight: 700; color: #000 !important; }

        .sep-double {
          width: 100%;
          border-top: 2px double #000;
          margin: 3px 0;
        }
        .sep-dashed {
          width: 100%;
          border-top: 1px dashed #000;
          margin: 2px 0;
        }
        .sep-dotted {
          width: 100%;
          border-top: 1px dotted #000;
          margin: 1.5px 0;
        }

        .row-left {
          flex: 1 1 auto;
          min-width: 0;
          padding-right: 6px;
          word-break: break-word;
        }
        .row-right {
          flex: 0 0 auto;
          text-align: right;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }

        .doc-banner {
          background-color: #fff !important;
          color: #000 !important;
          text-align: center;
          padding: 3px 3px;
          margin: 2px 0 1px 0;
          border: 1.5px solid #000 !important;
        }
        .doc-banner .title {
          font-size: 12.5px;
          font-weight: 900;
          text-transform: uppercase;
          color: #000 !important;
        }
        .doc-subnotice {
          text-align: center;
          font-size: 9px;
          font-weight: 700;
          padding: 1px 0;
          margin-bottom: 2px;
          color: #000 !important;
          word-break: break-word;
        }

        .meta-box {
          border: 1.5px solid #000;
          padding: 3px 4px;
          margin: 2px 0;
          font-size: 10px;
          font-weight: 700;
          color: #000 !important;
        }
        .meta-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 6px;
          padding: 1px 0;
          color: #000 !important;
        }

        .section-box {
          border: 1.5px solid #000;
          padding: 3px 4px;
          margin: 2px 0;
          color: #000 !important;
        }
        .section-title {
          font-weight: 900;
          font-size: 11.5px;
          text-transform: uppercase;
          text-align: center;
          border-bottom: 1.5px solid #000;
          padding-bottom: 2px;
          margin-bottom: 2px;
          color: #000 !important;
        }

        .row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 6px;
          padding: 1px 0;
          font-size: 10.5px;
          font-weight: 700;
          color: #000 !important;
        }
        .row.highlight {
          font-size: 12px;
          font-weight: 900;
          border-top: 1.5px solid #000;
          border-bottom: 1.5px solid #000;
          padding: 2px 0;
          margin: 2px 0;
          color: #000 !important;
        }

        .method-banner {
          font-weight: 900;
          font-size: 10.5px;
          background-color: #fff !important;
          color: #000 !important;
          padding: 2px 1px;
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 6px;
          text-transform: uppercase;
          border-top: 1.5px solid #000;
          border-bottom: 1.5px solid #000;
        }
        .chk-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 6px;
          font-size: 10.5px;
          padding: 1.5px 0;
          color: #000 !important;
        }

        .totals-group {
          margin-top: 3px;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }

        .grand-banner {
          background-color: #fff !important;
          color: #000 !important;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
          padding: 3px 4px;
          border: 1.5px solid #000 !important;
        }
        .grand-banner .label-col {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        .grand-banner .small-label {
          font-size: 8.5px;
          font-weight: 900;
          color: #000 !important;
          text-transform: uppercase;
        }
        .grand-banner .big-label {
          font-size: 12.5px;
          font-weight: 900;
          color: #000 !important;
        }
        .grand-banner .amount {
          font-size: 14.5px;
          font-weight: 900;
          color: #000 !important;
          white-space: nowrap;
          flex-shrink: 0;
          font-variant-numeric: tabular-nums;
        }

        .stats-box {
          border-top: 1.5px solid #000;
          border-bottom: 1.5px solid #000;
          padding: 3px 1px;
          margin-top: 2px;
          font-size: 11px;
          color: #000 !important;
        }
        .stat-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 6px;
          padding: 1px 0;
          font-weight: 900;
          color: #000 !important;
        }

        .footer-note {
          font-size: 9.5px;
          line-height: 1.3;
          margin-top: 3px;
          text-align: center;
          color: #000 !important;
          font-weight: 700;
          padding: 2px 1px 0 1px;
          word-break: break-word;
        }

        @media print {
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color: #000 !important;
            border-color: #000 !important;
          }
          html, body {
            width: 100% !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            font-family: 'Consolas', 'Lucida Console', Monaco, monospace !important;
            -webkit-font-smoothing: antialiased !important;
            text-rendering: geometricPrecision !important;
          }
          .ticket-wrapper {
            width: 100% !important;
            max-width: 68mm !important;
            margin: 0 !important;
            padding: 1mm 3mm 2mm 1mm !important;
          }
          .totals-group {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .doc-banner, .grand-banner {
            background-color: #fff !important;
            color: #000 !important;
            border: 1.5px solid #000 !important;
          }
          .method-banner {
            background-color: #fff !important;
            color: #000 !important;
            border-top: 1.5px solid #000 !important;
            border-bottom: 1.5px solid #000 !important;
          }
          @page {
            margin: 0;
            size: auto;
          }
        }
      </style>
    </head>
    <body>
      <div class="ticket-wrapper">
        <!-- 1. ENCABEZADO -->
        <div class="center">
          ${F}
          <div class="subtitle">${Z}</div>
          <div class="main-title">${M}</div>
          <div class="branch-info">${e} • ${j}</div>
          <div class="tax-info">NIT: ${A} • Tel: ${K}</div>
        </div>

        <div class="sep-double"></div>

        <!-- 2. FRANJA CORTE -->
        <div class="doc-banner">
          <div class="title">${p}</div>
        </div>
        <div class="doc-subnotice">${N}</div>

        <!-- 3. METADATOS DEL TURNO -->
        <div class="meta-box">
          <div class="meta-row">
            <span class="row-left">TURNO: #TRN-${String(z).padStart(4,"0")}</span>
            <span class="row-right bold">#${x.code||"POS-01"}</span>
          </div>
          <div class="meta-row">
            <span class="row-left">CAJERO:</span>
            <span class="row-right bold">${a}</span>
          </div>
          <div class="meta-row">
            <span class="row-left">APERTURA:</span>
            <span class="row-right">${X}</span>
          </div>
          <div class="meta-row">
            <span class="row-left">${i?"CIERRE TURNO:":"HORA IMPRESIÓN:"}</span>
            <span class="row-right bold">${q}</span>
          </div>
        </div>

        <div class="sep-double"></div>

        <!-- 4. ARQUEO DE EFECTIVO EN CAJA -->
        <div class="section-box">
          <div class="section-title">ARQUEO DE EFECTIVO EN CAJA</div>
          <div class="row"><span class="row-left">Fondo Inicial (Base):</span><span class="row-right bold">Q${H.toFixed(2)}</span></div>
          <div class="row"><span class="row-left">(+) Ventas Efectivo:</span><span class="row-right bold">+Q${R.toFixed(2)}</span></div>
          <div class="row"><span class="row-left">(-) Retiros Caja Chica:</span><span class="row-right bold">-Q${V.toFixed(2)}</span></div>
          <div class="row highlight">
            <span class="row-left">EFECTIVO ESPERADO:</span>
            <span class="row-right">Q${O.toFixed(2)}</span>
          </div>
          <div class="row" style="padding-top:1px;">
            <span class="row-left">Efectivo Contado (Físico):</span>
            <span class="row-right bold">Q${S.toFixed(2)}</span>
          </div>
          <div class="row" style="padding-top:1px;">
            <span class="row-left">Diferencia:</span>
            <span class="row-right bold">${T>0?"+":""}Q${T.toFixed(2)} ${Y}</span>
          </div>
        </div>

        <div class="sep-double"></div>

        <!-- 5. DETALLE DE CHEQUES POR FORMA DE PAGO -->
        <div style="margin-top:2px;">
          <div class="bold center" style="font-size:11.5px;text-transform:uppercase;color:#000;margin-bottom:2px;">
            DETALLE DE CHEQUES POR FORMA DE PAGO
          </div>
          ${k||'<div style="text-align:center;padding:4px 0;font-weight:bold;color:#000;">Sin transacciones registradas</div>'}
        </div>

        <div class="sep-double"></div>

        <!-- 6. TOTALES Y MÉTRICAS OPERATIVAS (UNIFICADOS) -->
        <div class="totals-group">
          <div class="grand-banner">
            <div class="label-col">
              <span class="small-label">TOTAL FACTURADO</span>
              <span class="big-label">VENTAS BRUTAS:</span>
            </div>
            <div class="amount">Q${u.toFixed(2)}</div>
          </div>

          <div class="stats-box">
            <div class="stat-row">
              <span class="row-left">TOTAL CUENTAS:</span>
              <span class="row-right bold">${w}</span>
            </div>
            <div class="stat-row">
              <span class="row-left">TICKET PROMEDIO:</span>
              <span class="row-right bold">Q${D.toFixed(2)}</span>
            </div>
            ${$>0?`
            <div class="stat-row">
              <span class="row-left">DESCUENTOS APLICADOS:</span>
              <span class="row-right bold">-Q${$.toFixed(2)}</span>
            </div>
            `:""}
            ${C>0?`
            <div class="stat-row">
              <span class="row-left">PROPINAS RECIBIDAS:</span>
              <span class="row-right bold">+Q${C.toFixed(2)}</span>
            </div>
            `:""}
          </div>

          <div class="sep-dashed"></div>

          <div class="footer-note">
            ${y}
          </div>
        </div>
      </div>

      ${ct("__shiftPrinted")}
    </body>
    </html>
  `}function mt(d){const o=xt(d);try{const e="__shift_thermal_print_iframe__";let a=document.getElementById(e);a&&a.remove(),a=document.createElement("iframe"),a.id=e,a.setAttribute("style","position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;border:none;opacity:0;pointer-events:none;"),document.body.appendChild(a);const x=a.contentWindow||a.contentDocument,i=x.document||x;i.open(),i.write(o),i.close(),setTimeout(()=>{try{a.contentWindow&&!a.contentWindow.__shiftPrinted&&(a.contentWindow.__shiftPrinted=!0,a.contentWindow.focus(),a.contentWindow.print())}catch{}setTimeout(()=>{try{const p=document.getElementById(e);p&&p.remove()}catch{}},5e3)},2e3);return}catch(e){console.warn("[PRINT] Fallback a window.open para ticket de turno:",e)}const s=window.open("","_blank","width=420,height=650");if(!s)throw new Error("Permite ventanas emergentes para imprimir");s.document.open(),s.document.write(o),s.document.close()}function vt({isOpen:d,onClose:o,type:s="X",shiftData:e={},businessProfile:a={},centerName:x="Sucursal Principal",cashierName:i="Cajero",terminalInfo:p={code:"POS-01",name:"Lado A"}}){const N=nt(),[Z,M]=et.useState(!1),A=P.useCallback(()=>{try{mt({type:s,shiftData:e,businessProfile:a,centerName:x,cashierName:i,terminalInfo:p})}catch(n){N.error(n.message||"Error al lanzar impresión")}},[s,e,a,x,i,p,N]),K=P.useCallback(()=>{const n=s==="Z",l=e.shiftId||e.id||"0001",m=Number(e.openingCash||0),b=Number(e.cash_total||e.cashTotal||0),v=Number(e.expectedCash||m+b),r=Number(e.grand_total||e.grandTotal||0),U=`📊 *${n?"CORTE Z - CIERRE DEFINITIVO":"CORTE X - ARQUEO PARCIAL"}*
Turno #${l} • ${x}
Cajero: ${i}
----------------------------
Fondo Inicial: ${c(m)}
Ventas Efectivo: ${c(b)}
Efectivo Esperado: ${c(v)}
VENTAS BRUTAS: ${c(r)}
----------------------------
SamaPos POS`;navigator.share?navigator.share({title:`${n?"Corte Z":"Corte X"} - Turno #${l}`,text:U}).catch(()=>{}):(navigator.clipboard.writeText(U),M(!0),N.success("Resumen copiado al portapapeles"),setTimeout(()=>M(!1),2500))},[s,e,x,i,N]);if(P.useEffect(()=>{const n=l=>{l.key==="Escape"&&(o==null||o()),(l.ctrlKey||l.metaKey)&&l.key.toLowerCase()==="p"&&(l.preventDefault(),A())};return d&&window.addEventListener("keydown",n),()=>window.removeEventListener("keydown",n)},[d,o,A]),!d)return null;const j=s==="Z",W=j?"CORTE Z - CIERRE DEFINITIVO":"CORTE X - ARQUEO PARCIAL",z=j?"CIERRE FISCAL Y DE AUDITORÍA DEFINITIVO":"DOCUMENTO DE CONTROL INTERNO - NO CIERRA TURNO",X=(a==null?void 0:a.business_subtitle)||"POS RESTAURANTE & BAR",Q=(a==null?void 0:a.restaurant_name)||"SAMAPOS ARQUEO",J=(a==null?void 0:a.tax_id)||(a==null?void 0:a.nit)||"8492048-2",q=(a==null?void 0:a.phone)||"(502) 2345-6789",H=(a==null?void 0:a.address)||"Ciudad de Guatemala",R=(a==null?void 0:a.receipt_logo_url)||null,V=e.shiftId||e.id||"0001",O=e.openedAt?new Date(e.openedAt).toLocaleString("es-GT"):"---",S=new Date,T=S.toLocaleTimeString("es-GT",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:!1}),Y=j?e.closedAt?new Date(e.closedAt).toLocaleString("es-GT"):S.toLocaleString("es-GT"):`EN CURSO (${T})`,I=Number(e.openingCash||0),E=Number(e.cash_total||e.cashTotal||0),u=Number(e.expensesTotal||0),k=Number(e.expectedCash||I+E-u),_=e.closingCash!==null&&e.closingCash!==void 0?Number(e.closingCash):k,w=_-k,D=Math.abs(w)<.01?"(Cuadrado)":w>0?"(Sobrante)":"(Faltante)",$=e.methods||[{code:"cash",label:"Efectivo"},{code:"card",label:"Tarjeta"},{code:"room_charge",label:"Cargo Habitación"},{code:"cxc",label:"Crédito / CxC"},{code:"courtesy",label:"Exento / Consumos"},{code:"transfer",label:"Transferencia"},{code:"other",label:"Otro"}],C=e.paymentsDetail||[],y=Number(e.grand_total||e.grandTotal||$.reduce((n,l)=>n+Number(e[l.code+"_total"]||0),0)),F=e.totalAccounts||(e.paidAccounts?e.paidAccounts.length:C.length?new Set(C.map(n=>n.account_id)).size:0),h=F>0?y/F:0,g=Number(e.discountsTotal||0),f=Number(e.tipsTotal||0),L=(a==null?void 0:a.shift_receipt_footer)||"💡 Arqueo parcial completado: Todos los cheques han sido consolidados según las formas de pago configuradas en el turno actual.";return t.jsx("div",{className:"fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200",children:t.jsxs("div",{className:"relative w-full max-w-[420px] max-h-[92vh] flex flex-col bg-slate-900 rounded-2xl shadow-2xl border border-slate-700/80 overflow-hidden",children:[t.jsxs("div",{className:"flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 shrink-0",children:[t.jsxs("div",{className:"flex items-center gap-2.5",children:[t.jsxs("span",{className:"relative flex h-2.5 w-2.5",children:[t.jsx("span",{className:"animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"}),t.jsx("span",{className:"relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"})]}),t.jsxs("div",{className:"text-left",children:[t.jsx("div",{className:"text-xs font-bold tracking-wider text-slate-200 uppercase flex items-center gap-1.5",children:"Terminal en Línea"}),t.jsxs("div",{className:"text-[10px] text-slate-400",children:["#",p.code||"POS-01"," • ",x]})]})]}),t.jsxs("div",{className:"flex items-center gap-1.5",children:[t.jsxs("button",{type:"button",onClick:A,className:"px-3 py-1.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer",title:"Imprimir ticket en impresora térmica (Ctrl+P)",children:[t.jsx(it,{className:"w-3.5 h-3.5"}),t.jsx("span",{children:"Imprimir"})]}),t.jsx("button",{type:"button",onClick:K,className:"p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition-all cursor-pointer",title:"Compartir o copiar resumen",children:Z?t.jsx(lt,{className:"w-4 h-4 text-emerald-400"}):t.jsx(dt,{className:"w-4 h-4"})}),t.jsx("button",{type:"button",onClick:o,className:"p-1.5 bg-slate-800 hover:bg-rose-950/80 hover:text-rose-400 text-slate-400 rounded-xl transition-all cursor-pointer ml-1",title:"Cerrar vista previa (ESC)",children:t.jsx(pt,{className:"w-4 h-4"})})]})]}),t.jsx("div",{className:"flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-950/60",children:t.jsxs("div",{className:"w-[330px] mx-auto bg-white text-black p-4 pb-6 mb-6 rounded-sm shadow-xl select-text h-auto",style:{fontFamily:"'Consolas', 'Lucida Console', Monaco, monospace",fontSize:"11px",lineHeight:1.25,fontWeight:700},children:[t.jsxs("div",{className:"text-center pb-1",children:[R&&t.jsx("div",{className:"mb-2 flex justify-center",children:t.jsx("img",{src:R,alt:"",onError:n=>{n.currentTarget.style.display="none"},className:"max-h-14 max-w-[150px] object-contain grayscale contrast-200"})}),t.jsx("div",{className:"text-[11px] font-bold text-black uppercase tracking-wider",children:X}),t.jsx("div",{className:"text-[18px] font-black uppercase tracking-tight text-black my-0.5",children:Q}),t.jsxs("div",{className:"text-[11px] text-black font-bold",children:[x," • ",H]}),t.jsxs("div",{className:"text-[11px] font-bold text-black",children:["NIT: ",J," • Tel: ",q]})]}),t.jsx("div",{className:"text-center font-black tracking-tighter text-[11px] text-black my-1 select-none overflow-hidden whitespace-nowrap",children:"=========================================="}),t.jsx("div",{className:"bg-white text-black text-center py-1 px-1 border-2 border-black",children:t.jsx("div",{className:"text-[14px] font-black tracking-wide uppercase",children:W})}),t.jsx("div",{className:"text-center text-[10px] font-bold tracking-tight py-0.5 mb-1 uppercase text-black",children:z}),t.jsxs("div",{className:"border-[1.5px] border-black p-1.5 mb-1 space-y-0.5 text-[11px] font-bold",children:[t.jsxs("div",{className:"flex justify-between",children:[t.jsxs("span",{className:"text-black",children:["TURNO: #TRN-",String(V).padStart(4,"0")]}),t.jsxs("span",{className:"font-black text-black",children:["CAJERO: ",i]})]}),t.jsxs("div",{className:"flex justify-between",children:[t.jsxs("span",{className:"text-black",children:["TERMINAL: #",p.code||"POS-01"]}),t.jsx("span",{className:"text-black",children:O})]}),t.jsxs("div",{className:"flex justify-between",children:[t.jsx("span",{className:"text-black",children:j?"CIERRE TURNO:":"HORA IMPRESIÓN:"}),t.jsx("span",{className:"font-black text-black",children:Y})]})]}),t.jsx("div",{className:"text-center font-black tracking-tighter text-[11px] text-black my-1 select-none overflow-hidden whitespace-nowrap",children:"=========================================="}),t.jsxs("div",{className:"border-[1.5px] border-black p-1.5 my-1 space-y-0.5 text-[11px]",children:[t.jsx("div",{className:"font-black text-center text-[13px] uppercase tracking-wider border-b-[1.5px] border-black pb-1 mb-1 text-black",children:"ARQUEO DE EFECTIVO EN CAJA"}),t.jsxs("div",{className:"flex justify-between text-[11px]",children:[t.jsx("span",{children:"Fondo Inicial (Base):"}),t.jsx("span",{className:"font-bold",children:c(I)})]}),t.jsxs("div",{className:"flex justify-between text-[11px]",children:[t.jsx("span",{children:"(+) Ventas Efectivo:"}),t.jsxs("span",{className:"font-bold text-black",children:["+",c(E)]})]}),t.jsxs("div",{className:"flex justify-between text-[11px]",children:[t.jsx("span",{children:"(-) Retiros Caja Chica:"}),t.jsxs("span",{className:"font-bold text-black",children:["-",c(u)]})]}),t.jsxs("div",{className:"border-t-[1.5px] border-b-[1.5px] border-black py-0.5 my-0.5 flex justify-between font-black text-[13px]",children:[t.jsx("span",{children:"EFECTIVO ESPERADO:"}),t.jsx("span",{children:c(k)})]}),t.jsxs("div",{className:"flex justify-between text-[12px] pt-0.5",children:[t.jsx("span",{children:"Efectivo Contado (Físico):"}),t.jsx("span",{className:"font-black text-[12px]",children:c(_)})]}),t.jsxs("div",{className:"flex justify-between text-[12px] font-bold pt-0.5",children:[t.jsx("span",{children:"Diferencia (Sobrante/Faltante):"}),t.jsxs("span",{className:"font-black text-black",children:[w>0?"+":"",c(w)," ",D]})]})]}),t.jsx("div",{className:"text-center font-black tracking-tighter text-[11px] text-black my-1 select-none overflow-hidden whitespace-nowrap",children:"=========================================="}),t.jsxs("div",{children:[t.jsx("div",{className:"font-black text-center text-[13px] uppercase tracking-wider text-black",children:"DETALLE DE CHEQUES POR FORMA DE PAGO"}),$.map((n,l)=>{const m=C.filter(r=>r.method===n.code),b=Number(e[n.code+"_total"]||0);if(m.length===0&&b===0)return null;const v=y>0?(b/y*100).toFixed(1):"0.0";return t.jsxs("div",{className:"mt-1.5 text-[11px]",children:[t.jsxs("div",{className:"bg-white text-black px-1 py-0.5 flex justify-between font-black uppercase text-[12px] border-t-[1.5px] border-b-[1.5px] border-black",children:[t.jsxs("span",{children:[l+1,". ",n.label," (",m.length," CHK • ",v,"%)"]}),t.jsx("span",{children:c(b)})]}),t.jsx("div",{className:"text-center font-black tracking-tighter text-[10px] text-black my-0.5 select-none overflow-hidden whitespace-nowrap",children:"------------------------------------------"}),t.jsx("div",{className:"px-0.5 py-0.5 space-y-0.5",children:m.length>0?m.map((r,U)=>{const tt=r.payment_time?B(r.payment_time):r.closed_at?B(r.closed_at):"",at=r.check_number||`CHK-${String(r.account_id).padStart(4,"0")}`;let G="";r.method==="card"&&r.reference_no?G=` • ${r.reference_no}`:r.method==="room_charge"&&r.room_number?G=` • Hab: ${r.room_number}`:r.reference_no&&(G=` • ${r.reference_no}`);const ot=U===m.length-1;return t.jsxs(et.Fragment,{children:[t.jsxs("div",{className:"flex justify-between items-start text-[11px]",children:[t.jsxs("span",{className:"font-bold text-black",children:[at,tt?` • ${tt}`:"",G]}),t.jsx("span",{className:"font-black text-black ml-2 whitespace-nowrap",children:c(r.amount)})]}),!ot&&t.jsx("div",{className:"text-center font-bold tracking-tighter text-[10px] text-black my-0.5 select-none overflow-hidden whitespace-nowrap",children:"------------------------------------------"})]},r.id||U)}):t.jsxs("div",{className:"flex justify-between text-black py-0.5 text-[11px]",children:[t.jsxs("span",{children:["Ventas ",n.label]}),t.jsx("span",{className:"font-bold",children:c(b)})]})})]},n.code)})]}),t.jsx("div",{className:"text-center font-black tracking-tighter text-[11px] text-black my-1 select-none overflow-hidden whitespace-nowrap",children:"=========================================="}),t.jsxs("div",{className:"mt-1",children:[t.jsxs("div",{className:"bg-white text-black p-1.5 flex justify-between items-center border-2 border-black",children:[t.jsxs("div",{children:[t.jsx("div",{className:"text-[9px] font-black text-black uppercase tracking-widest",children:"TOTAL FACTURADO"}),t.jsx("div",{className:"text-[14px] font-black",children:"VENTAS BRUTAS:"})]}),t.jsx("div",{className:"text-[16px] font-black text-black",children:c(y)})]}),t.jsxs("div",{className:"border-t-[1.5px] border-b-[1.5px] border-black py-1.5 my-1.5 space-y-0.5 text-[12px] font-black text-black",children:[t.jsxs("div",{className:"flex justify-between",children:[t.jsx("span",{children:"TOTAL CUENTAS:"}),t.jsx("span",{className:"font-black",children:F})]}),t.jsxs("div",{className:"flex justify-between",children:[t.jsx("span",{children:"TICKET PROMEDIO:"}),t.jsx("span",{className:"font-black",children:c(h)})]}),g>0&&t.jsxs("div",{className:"flex justify-between",children:[t.jsx("span",{children:"DESCUENTOS APLICADOS:"}),t.jsxs("span",{className:"font-black",children:["-",c(g)]})]}),f>0&&t.jsxs("div",{className:"flex justify-between",children:[t.jsx("span",{children:"PROPINAS RECIBIDAS:"}),t.jsxs("span",{className:"font-black",children:["+",c(f)]})]})]}),t.jsx("div",{className:"text-center font-black tracking-tighter text-[10px] text-black my-1 select-none overflow-hidden whitespace-nowrap",children:"------------------------------------------"}),t.jsx("div",{className:"mt-1 text-[10px] font-bold leading-tight text-center text-black pt-1",children:L})]})]})})]})})}export{vt as S,mt as p};
