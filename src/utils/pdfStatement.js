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

const IGNORE_LINE = /\b(saldo anterior|saldo inicial|saldo final|saldo al corte|saldo promedio|total a pagar|pago m[ií]nimo|pago para no generar|l[ií]mite de cr[eé]dito|cr[eé]dito disponible|cat promedio|tasa de inter[eé]s|resumen de|estado de cuenta|p[aá]gina \d|clabe|sucursal|folio fiscal|subtotal|total de cargos|total de abonos|total movimientos)\b/i;

export function groupPageItemsToLines(items) {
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
  const headText = lines.slice(0, 80).join(' ');
  const yearMatches = [...headText.matchAll(/\b(202[0-9])\b/g)].map(m => +m[1]);
  const defaultYear = yearMatches.length ? Math.max(...yearMatches) : new Date().getFullYear();
  const hasJanAndDec = /\b(ene|enero)\b/i.test(headText) && /\b(dic|diciembre)\b/i.test(headText);
  return { defaultYear, hasJanAndDec };
}

function parseDateFromStart(line, ctx) {
  let m = line.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b\s*(.*)$/);
  if (m) {
    const d = +m[1], mo = +m[2], y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return { iso: `${y}-${z(mo)}-${z(d)}`, rest: m[4] };
  }

  m = line.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})\b\s*(.*)$/);
  if (m) {
    const y = +m[1], mo = +m[2], d = +m[3];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return { iso: `${y}-${z(mo)}-${z(d)}`, rest: m[4] };
  }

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

function cleanRfcAndNoise(text) {
  return String(text || '')
    .replace(/\|\s*RFC\s*:?\s*[^+\-$−]*/ig, '')
    .replace(/\bRFC\s*:?\s*[A-Z0-9.]+/ig, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function parseNuAndBankLines(allLines) {
  const ctx = detectStatementContext(allLines);
  const rows = [];
  let section = 'general'; // 'msi' | 'regular' | 'general'

  for (let idx = 0; idx < allLines.length; idx++) {
    const line = allLines[idx];

    if (/COMPRAS Y CARGOS DIFERIDOS A MESES/i.test(line)) {
      section = 'msi';
      continue;
    }
    if (/CARGOS,\s*ABONOS Y COMPRAS REGULARES/i.test(line)) {
      section = 'regular';
      continue;
    }
    if (/^(NOTAS ACLARATORIAS|GLOSARIO DE T[ÉE]RMINOS|ATENCI[ÓO]N DE QUEJAS)/i.test(line)) {
      section = 'end';
      continue;
    }
    if (section === 'end') continue;
    if (IGNORE_LINE.test(line)) continue;

    // 1. Tabla de MSI de Nu: solo nos interesan los NUEVOS (pago 1/N)
    if (section === 'msi') {
      const dt = parseDateFromStart(line, ctx);
      if (!dt || !dt.rest) continue;

      // En Nu a veces el monto original se parte en la línea anterior ("$15,253.0" / "0")
      const msiMatch = dt.rest.match(/^(.*?)\s*-\s*(\d{1,2})\/(\d{1,2})\s+(.*)$/);
      if (!msiMatch) continue;

      const desc = cleanRfcAndNoise(msiMatch[1]);
      const pagoNum = +msiMatch[2];
      const totalMeses = +msiMatch[3];
      if (pagoNum !== 1) continue; // Ignorar mensualidades anteriores (2/12, 4/9, 11/12...)

      // Buscar el primer monto en rest (Monto original)
      const amts = [...msiMatch[4].matchAll(/\$?\s*(\d{1,3}(?:,\d{3})*\.\d{2})/g)];
      if (!amts.length) continue;
      const montoOriginal = parseFloat(amts[0][1].replace(/,/g, ''));
      if (montoOriginal > 0) {
        rows.push([dt.iso, desc, montoOriginal, totalMeses]);
      }
      continue;
    }

    // 2. Movimientos regulares (o banco genérico)
    const dt = parseDateFromStart(line, ctx);
    if (!dt || !dt.rest) continue;

    let body = dt.rest;
    const secondDt = parseDateFromStart(body, ctx);
    if (secondDt && secondDt.rest) body = secondDt.rest;

    // En Nu regular, las mensualidades MSI ya vienen como "... - 11/12 | RFC: S.I. +$262.74"
    // Las omitimos porque las anteriores ya están en DB MSI y las 1/N se leyeron arriba con su monto original completo
    if (section === 'regular' && /\s-\s*\d{1,2}\/\d{1,2}\b/.test(body)) {
      continue;
    }

    const cleanedBody = cleanRfcAndNoise(body);
    const allMatches = [...cleanedBody.matchAll(/([+\-−]?)\s*\$?\s*(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})/g)];
    if (!allMatches.length) continue;

    let chosen = allMatches[allMatches.length - 1];
    if (allMatches.length >= 2) {
      const prev = allMatches[allMatches.length - 2];
      const tailAfterPrev = cleanedBody.slice(prev.index + prev[0].length, chosen.index).trim();
      if (tailAfterPrev === '' || tailAfterPrev === '$') chosen = prev;
    }

    const signStr = chosen[1] || '';
    const num = parseFloat(chosen[2].replace(/,/g, ''));
    if (!num || num <= 0) continue;

    const desc = cleanRfcAndNoise(cleanedBody.slice(0, chosen.index).replace(/[\s\-–|]+$/, ''));
    if (!desc || desc.length < 2) continue;

    const isCredit = signStr === '-' || signStr === '−' || /\b(abono|gracias por tu pago|devoluci[oó]n|reembolso|bonificaci[oó]n|dep[oó]sito|spei recibido)\b/i.test(desc);
    rows.push([dt.iso, desc, isCredit ? -num : num, 0]);
  }

  return rows;
}

export async function parsePDFStatement(file) {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const allLines = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    allLines.push(...groupPageItemsToLines(tc.items || []));
  }

  if (allLines.length === 0) {
    return { rows: [], totalLines: 0, isScanned: true };
  }

  const rows = parseNuAndBankLines(allLines);
  return { rows, totalLines: allLines.length, isScanned: false };
}
