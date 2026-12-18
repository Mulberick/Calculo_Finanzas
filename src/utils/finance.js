export const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const money = n => MXN.format(n || 0);
export const pctS = f => Math.round((f || 0) * 100) + '%';
export const sum = (arr, fn) => arr.reduce((s, x) => s + fn(x), 0);

export const kfmt = v => {
  const a = Math.abs(v);
  const s = a >= 1e6 ? (a / 1e6).toFixed(1) + 'M'
    : a >= 1000 ? (a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k'
    : String(Math.round(a));
  return (v < 0 ? '−$' : '$') + s;
};

export const niceMax = v => {
  if (v <= 0) return 1000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};

export const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
export const MES3 = MESES.map(m => m.slice(0, 3));
export const PALETTE = ['#85CED1','#D186B8','#D1C686','#C3D186','#9AAEAF','#5FA9AC','#E3B0D2','#A89E5E','#B7E3E5','#A86393'];

export const DEFAULT_CATS = {
  Ingreso: ['Beca', 'Semana', 'Bono', 'Otros'],
  Egreso: ['Regalos', 'Medicos', 'Escuela', 'Transporte', 'Comida', 'Entretenimiento', 'Hogar', 'Gobierno/Impuestos', 'Concierto', 'Otro'],
};

export const DEFAULT_METODOS = [
  { n: 'NU', corte: 6, color: '#D186B8' },
  { n: 'BBVA', corte: 14, color: '#85CED1' },
  { n: 'Mercado Pago', corte: 0, color: '#D1C686' },
  { n: 'Banorte', corte: 2, color: '#C3D186' },
  { n: 'Efectivo', corte: 1, color: '#9AAEAF' },
  { n: 'Otro', corte: 0, color: '#677B7C' },
];

export const MSI_STATIC = [3, 6, 12];
export const MSI_ALL = [3, 6, 9, 12, 18, 24];

export const z = n => String(n).padStart(2, '0');
export const isoDate = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const parseIso = s => {
  const [y, m, d] = String(s || '').split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
};
export const fdt = d => d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
export const fdate = s => fdt(parseIso(s));

export function schedule(m, methods) {
  const met = (methods || DEFAULT_METODOS).find(x => x.n === m.metodo) || { corte: 0 };
  const d = parseIso(m.fecha);
  const c = met.corte || 1;
  let mo = d.getMonth();
  if (!met.corte || d.getDate() >= c) mo++;
  return Array.from({ length: m.meses }, (_, i) => ({
    n: i + 1,
    fecha: new Date(d.getFullYear(), mo + i, c),
    monto: m.monto / m.meses,
  }));
}

export function getCatColor(cat, cats) {
  const list = [...(cats?.Egreso || DEFAULT_CATS.Egreso), ...(cats?.Ingreso || DEFAULT_CATS.Ingreso)];
  const idx = list.indexOf(cat);
  return PALETTE[(idx >= 0 ? idx : 0) % PALETTE.length];
}

export const SAMPLE_STATEMENT = [
  ['2026-11-07', 'UBER *TRIP HELP.UBER.COM', 58.40],
  ['2026-11-09', 'OXXO SUC 2231', 45.00],
  ['2026-11-12', 'AMAZON MX MSI 3', 1299.00],
  ['2026-11-15', 'SPOTIFY', 129.00],
  ['2026-11-18', 'FARMACIA GUADALAJARA', 312.50],
  ['2026-11-22', 'PAGO RECIBIDO GRACIAS', -5000.00],
  ['2026-11-25', 'STEAM GAMES', 81.32],
  ['2026-11-28', 'WALMART EXPRESS', 1135.40],
  ['2026-12-01', 'UBER EATS', 189.00],
  ['2026-12-03', 'CFE SUMINISTRADOR', 420.00],
];

const KW = [
  [/uber eats|rappi|didi food/i, 'Comida'],
  [/uber|didi|cabify|metro|gasolina|pemex/i, 'Transporte'],
  [/oxxo|walmart|soriana|chedraui|super|costco|heb/i, 'Comida'],
  [/farmacia|doctor|hospital|dermat/i, 'Medicos'],
  [/spotify|netflix|steam|cine|xbox|playstation|disney/i, 'Entretenimiento'],
  [/cfe|telmex|izzi|totalplay|agua|gas natural|internet/i, 'Hogar'],
  [/\bsat\b|gobierno|predial/i, 'Gobierno/Impuestos'],
  [/ticketmaster|concierto/i, 'Concierto'],
  [/colegiatura|universidad|libreria/i, 'Escuela'],
];

export function suggestCat(desc, movs) {
  for (const [re, c] of KW) if (re.test(desc)) return c;
  const d = desc.toLowerCase();
  const h = (movs || []).find(m => m.tipo === 'Egreso' && m.concepto.length >= 4 && d.includes(m.concepto.toLowerCase()));
  return h ? h.cat : 'Otro';
}

export function cleanConcept(desc, movs) {
  let s = String(desc || '')
    .replace(/\|\s*RFC\s*:?\s*[^+\-$−]*/ig, '')
    .replace(/\b\d{1,2}\s*MSI\b|\bMSI\s*\d{1,2}\b/ig, '')
    .replace(/^(dlo|clip\s*mx|mercadopago|paypal|str|mp|openpay|conekta|stripe)\s*\*+\s*/ig, '')
    .replace(/\S+\.(com|mx)\S*/ig, '')
    .replace(/\b(suc|sucursal)\b.*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (/\b(uber|ubr)\b/i.test(s)) return 'Uber';

  // Buscar coincidencia con conceptos previos del usuario para unificar nombres
  const lower = s.toLowerCase();
  const prevConcepts = [...new Set((movs || []).map(m => String(m.concepto || '').trim()).filter(c => c.length >= 3))]
    .sort((a, b) => b.length - a.length);
  for (const prev of prevConcepts) {
    const pLow = prev.toLowerCase();
    if (lower.includes(pLow)) return prev;
  }

  return (s || desc).toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
}

export function parseCSVStatement(text) {
  const toISO = s => {
    s = (s || '').trim();
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${z(m[2])}-${z(m[3])}`;
    if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${z(m[2])}-${z(m[1])}`;
    return null;
  };
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];
  const delim = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';
  const split = l => {
    const out = []; let cur = '', q = false;
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === delim && !q) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur); return out.map(s => s.trim());
  };
  const head = split(lines[0]).map(h => h.toLowerCase());
  const fi = head.findIndex(h => /fecha|date/.test(h));
  const di = head.findIndex(h => /desc|concepto|detalle|establecimiento|movimiento/.test(h));
  const mi = head.findIndex(h => /monto|importe|cargo|amount/.test(h));
  const ai = head.findIndex(h => /abono|credit/.test(h));
  if (fi < 0 || di < 0 || (mi < 0 && ai < 0)) return [];
  const num = s => parseFloat(String(s || '').replace(/[$\s,]/g, '')) || 0;
  return lines.slice(1).map(split).map(c => {
    const fecha = toISO(c[fi]);
    let amt = mi >= 0 ? num(c[mi]) : 0;
    if (ai >= 0 && num(c[ai])) amt = -Math.abs(num(c[ai]));
    return fecha && amt ? [fecha, c[di] || 'Movimiento', amt] : null;
  }).filter(Boolean);
}

const DEMO_RAW = [
  ['2025-09-01','Ingreso','Otros','Saldo inicial',10000,10000,0,'Mercado Pago'],
  ['2025-09-05','Ingreso','Semana','Ingreso extra',1500,1500,0,'Efectivo'],
  ['2025-09-13','Egreso','Escuela','Material escolar',400,380,0,'Efectivo'],
  ['2025-11-18','Egreso','Hogar','Electrodoméstico',3600,3600,12,'NU'],
  ['2025-11-20','Egreso','Entretenimiento','Videojuegos',4200,4200,12,'NU'],
  ['2026-06-20','Egreso','Concierto','Boletos evento',6000,6000,6,'NU'],
  ['2026-08-25','Egreso','Escuela','Computadora',12000,12000,12,'NU'],
  ['2026-09-01','Ingreso','Otros','Sueldo',10000,10000,0,'NU'],
  ['2026-09-14','Egreso','Medicos','Farmacia',500,450,0,'NU'],
  ['2026-11-18','Egreso','Hogar','Mueble',4800,4500,6,'NU'],
  ['2026-12-01','Ingreso','Otros','Sueldo',10000,10000,0,'NU'],
  ['2026-12-05','Egreso','Comida','Supermercado',1200,1150,0,'BBVA'],
  ['2026-12-09','Egreso','Transporte','Transporte',150,140,0,'NU'],
];

export function buildDemoMovements() {
  return DEMO_RAW
    .map((r, i) => ({
      _s: i + 1, fecha: r[0], tipo: r[1], cat: r[2], concepto: r[3],
      pres: r[4], monto: r[5], meses: r[6], metodo: r[7],
      ticketUrl: '', origen: 'Manual',
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a._s - b._s)
    .map((m, i) => ({ ...m, id: 'MOV-' + (i + 1) }))
    .reverse();
}

export function advanceSubscriptionDate(iso, frecuencia, anchorDay) {
  const d = parseIso(iso);
  if (frecuencia === 'Semanal') {
    d.setDate(d.getDate() + 7);
    return isoDate(d);
  }
  const targetDay = Number(anchorDay) || d.getDate();
  if (frecuencia === 'Anual') {
    const y = d.getFullYear() + 1;
    const m = d.getMonth();
    const maxD = new Date(y, m + 1, 0).getDate();
    return isoDate(new Date(y, m, Math.min(targetDay, maxD)));
  }
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const maxD = new Date(y, m + 1, 0).getDate();
  return isoDate(new Date(y, m, Math.min(targetDay, maxD)));
}
