import * as pdfjsLib from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { z } from './finance';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

const MONTH_MAP = {
  ene: 1, enero: 1, jan: 1,
  feb: 2, febrero: 2,
  mar: 3, marzo: 3,
  abr: 4, abril: 4, apr: 4,
  may: 5, mayo: 5,
  jun: 6, junio: 6,
  jul: 7, julio: 7,
  ago: 8, agosto: 8, aug: 8,
  sep: 9, sept: 9, septiembre: 9, set: 9,
  oct: 10, octubre: 10,
  nov: 11, noviembre: 11,
  dic: 12, diciembre: 12, dec: 12,
};

const IGNORE_LINE = /\b(saldo anterior|saldo inicial|saldo final|saldo al corte|saldo promedio|total a pagar|pago m[ií]nimo|pago para no generar|l[ií]mite de cr[eé]dito|cr[eé]dito disponible|cat promedio|tasa de inter[eé]s|resumen de|estado de cuenta|p[aá]gina \d|rfc:|clabe|sucursal|folio fiscal|subtotal|total de cargos|total de abonos|total movimientos)\b/i;

function groupPageItemsToLines(items) {
  const rows = [];
  const sorted = [...items]
    .filter(it => it.str && it.str.trim())
    .sort((a, b) => {
      const dy = b.transform[5] - a.transform[5];
      return Math.abs(dy) > 3.5 ? dy : a.transform[4] - b.transform[4];
    });

  for (const it of sorted) {
    const x = it.transform[4];
    const y = it.transform[5];
    let row = rows.find(r => Math.abs(r.y - y) <= 3.5);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, str: it.str });
  }

  return rows.map(r =>
    r.parts
      .sort((a, b) => a.x - b.x)
      .map(p => p.str.trim())
      .join(' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
  ).filter(Boolean);
}

function detectStatementContext(lines) {
  const headText = lines.slice(0, 60).join(' ');
  const yearMatches = [...headText.matchAll(/\b(202[0-9])\b/g)].map(m => +m[1]);
  const defaultYear = yearMatches.length ? Math.max(...yearMatches) : new Date().getFullYear();
  const hasJanAndDec = /\b(ene|enero)\b/i.test(headText) && /\b(dic|diciembre)\b/i.test(headText);
  return { defaultYear, hasJanAndDec };
}

function parseDateFromStart(line, ctx) {
  // 1. DD/MM/YYYY o DD-MM-YYYY
  let m = line.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b\s*(.*)$/);
  if (m) {
    const d = +m[1], mo = +m[2], y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return { iso: `${y}-${z(mo)}-${z(d)}`, rest: m[4] };
    }
  }

  // 2. YYYY-MM-DD
  m = line.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})\b\s*(.*)$/);
  if (m) {
    const y = +m[1], mo = +m[2], d = +m[3];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return { iso: `${y}-${z(mo)}-${z(d)}`, rest: m[4] };
    }
  }

  // 3. DD MMM YYYY o DD/MMM/YYYY o DD DE MMM (ej: "14 NOV", "05-DIC-2026", "12 de noviembre")
  m = line.match(/^(\d{1,2})(?:\s+de\s+|\s*[\/\-\s]\s*)([a-zA-ZáéíóúñÁÉÍÓÚÑ]{3,10})(?:\s*[\/\-\s,]\s*(\d{2,4}))?\b\s*(.*)$/i);
  if (m) {
    const d = +m[1];
    const moKey = m[2].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const mo = MONTH_MAP[moKey];
    if (mo && d >= 1 && d <= 31) {
      let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : ctx.defaultYear;
      if (!m[3] && ctx.hasJanAndDec && mo === 12) y = ctx.defaultYear - 1;
      return { iso: `${y}-${z(mo)}-${z(d)}`, rest: m[4] };
    }
  }

  // 4. DD/MM sin año (ej: "14/11")
  m = line.match(/^(\d{1,2})[\/\-](\d{1,2})\b\s*(.*)$/);
  if (m) {
    const d = +m[1], mo = +m[2];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      let y = ctx.defaultYear;
      if (ctx.hasJanAndDec && mo === 12) y = ctx.defaultYear - 1;
      return { iso: `${y}-${z(mo)}-${z(d)}`, rest: m[3] };
    }
  }

  return null;
}

function parseAmountAtEnd(text) {
  // Busca montos con centavos hacia el final de la línea: ej. "-$1,299.00", "$ 45.00", "1,025.03", "+5,000.00"
  const re = /([+\-−]?)\s*\$?\s*(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\s*([+\-−]?)\s*$/g;
  const allMatches = [...text.matchAll(/([+\-−]?)\s*\$?\s*(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})/g)];
  if (!allMatches.length) return null;

  // Si hay 2 columnas al final (ej. Cargo | Saldo, o Cargos | Abonos), la última suele ser Saldo si es muy grande,
  // pero en la mayoría de estados de cuenta de tarjeta viene un solo monto al final o Cargo + Saldo.
  // Tomamos el último monto si no hay palabra "saldo" en la línea; si hay 2 montos pegados al final y el primero es cargo:
  let chosen = allMatches[allMatches.length - 1];
  if (allMatches.length >= 2) {
    const prev = allMatches[allMatches.length - 2];
    const tailAfterPrev = text.slice(prev.index + prev[0].length, chosen.index).trim();
    // Si solo hay espacios entre los dos últimos números, el penúltimo es el movimiento y el último suele ser el saldo acumulado (ej. BBVA débito)
    if (tailAfterPrev === '' || tailAfterPrev === '$') {
      chosen = prev;
    }
  }

  const signStr = chosen[1] || '';
  const num = parseFloat(chosen[2].replace(/,/g, ''));
  if (!num || num <= 0) return null;

  const desc = text.slice(0, chosen.index).replace(/[\s\-–|]+$/, '').trim();
  const isCredit = signStr === '-' || signStr === '−' || /\b(abono|pago recibido|gracias por su pago|devoluci[oó]n|reembolso|bonificaci[oó]n|dep[oó]sito|spei recibido)\b/i.test(desc);
  return {
    desc,
    amount: isCredit ? -num : num,
  };
}

export async function parsePDFStatement(file) {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const allLines = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const pageLines = groupPageItemsToLines(tc.items || []);
    allLines.push(...pageLines);
  }

  if (allLines.length === 0) {
    return { rows: [], totalLines: 0, isScanned: true };
  }

  const ctx = detectStatementContext(allLines);
  const rows = [];

  for (const line of allLines) {
    if (IGNORE_LINE.test(line)) continue;
    const dt = parseDateFromStart(line, ctx);
    if (!dt || !dt.rest) continue;

    // Quitar una segunda fecha opcional (fecha de aplicación / proceso) al inicio de rest
    let body = dt.rest;
    const secondDt = parseDateFromStart(body, ctx);
    if (secondDt && secondDt.rest) body = secondDt.rest;

    const amt = parseAmountAtEnd(body);
    if (!amt || !amt.desc || amt.desc.length < 2) continue;

    rows.push([dt.iso, amt.desc, amt.amount]);
  }

  return { rows, totalLines: allLines.length, isScanned: false };
}
