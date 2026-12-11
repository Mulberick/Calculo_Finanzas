import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MES3, MESES, PALETTE, fdt, getCatColor, isoDate, kfmt, money, parseIso, pctS, schedule, sum,
} from '../utils/finance';
import { AreaChart, BarsList, ColChart, DonutChart, KpiCard } from './Charts';

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

export function DashboardGeneral({ movs, categories, methods, palette, onTip }) {
  const years = useMemo(() => [...new Set(movs.map(m => +m.fecha.slice(0, 4)))].sort(), [movs]);
  const [mes, setMes] = useState('Anual');
  const [anio, setAnio] = useState('Total');

  const L = useMemo(() => movs.filter(m => {
    const d = parseIso(m.fecha);
    return (anio === 'Total' || d.getFullYear() === +anio) && (mes === 'Anual' || d.getMonth() === +mes);
  }), [movs, mes, anio]);

  const I = useMemo(() => L.filter(m => m.tipo === 'Ingreso'), [L]);
  const E = useMemo(() => L.filter(m => m.tipo === 'Egreso'), [L]);
  const ing = sum(I, m => m.monto), eg = sum(E, m => m.monto);
  const presE = sum(E, m => m.pres), presI = sum(I, m => m.pres);
  const dif = presE - eg, bal = ing - eg;

  const months = useMemo(() => {
    if (anio !== 'Total') return Array.from({ length: 12 }, (_, i) => ({ y: +anio, m: i }));
    const ld = parseIso(movs.reduce((d, m) => (m.fecha > d ? m.fecha : d), isoDate(TODAY)));
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(ld.getFullYear(), ld.getMonth() - 11 + i, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }, [movs, anio]);

  const agg = useMemo(() => {
    const map = {};
    movs.forEach(x => {
      const d = parseIso(x.fecha), k = d.getFullYear() * 100 + d.getMonth();
      map[k] = map[k] || { I: 0, E: 0 };
      map[k][x.tipo === 'Ingreso' ? 'I' : 'E'] += x.monto;
    });
    return map;
  }, [movs]);

  const labels = months.map(p => anio === 'Total' ? `${MES3[p.m]} ${String(p.y).slice(2)}` : MES3[p.m]);
  const vI = months.map(p => (agg[p.y * 100 + p.m] || {}).I || 0);
  const vE = months.map(p => (agg[p.y * 100 + p.m] || {}).E || 0);
  const hl = mes === 'Anual' ? -1 : months.findIndex(p => p.m === +mes);

  const firstK = months[0].y * 100 + months[0].m;
  let acc = sum(movs.filter(x => { const d = parseIso(x.fecha); return d.getFullYear() * 100 + d.getMonth() < firstK; }), x => x.tipo === 'Ingreso' ? x.monto : -x.monto);
  const vB = months.map((_, i) => (acc += vI[i] - vE[i]));

  const cats = useMemo(() => (categories.Egreso || []).map(c => {
    const r = E.filter(m => m.cat === c);
    return { c, pres: sum(r, m => m.pres), monto: sum(r, m => m.monto), rows: r };
  }).filter(x => x.monto > 0).sort((a, b) => b.monto - a.monto), [E, categories]);

  const maxCat = Math.max(1, ...cats.map(x => Math.max(x.pres, x.monto)));
  const mets = methods.map(mt => ({ label: mt.n, value: sum(E.filter(m => m.metodo === mt.n), m => m.monto), color: mt.color }))
    .filter(x => x.value > 0).sort((a, b) => b.value - a.value);

  const top = useMemo(() => {
    const tc = {};
    E.forEach(m => {
      const k = m.concepto.trim().toLowerCase();
      tc[k] = tc[k] || { label: m.concepto, value: 0, n: 0 };
      tc[k].value += m.monto; tc[k].n++;
    });
    return Object.values(tc).sort((a, b) => b.value - a.value).slice(0, 5)
      .map((x, i) => ({ ...x, color: PALETTE[i], sub: x.n + (x.n === 1 ? ' compra' : ' compras') }));
  }, [E]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-4">
        <div>
          <label htmlFor="gMes" className="block text-xs muted mb-1.5">Mes a analizar</label>
          <select id="gMes" value={mes} onChange={e => setMes(e.target.value)} className="field w-auto min-w-[150px]">
            <option value="Anual">Anual</option>
            {MESES.map((m, i) => <option key={m} value={String(i)}>{m}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="gAnio" className="block text-xs muted mb-1.5">Año a analizar</label>
          <select id="gAnio" value={anio} onChange={e => setAnio(e.target.value)} className="field w-auto min-w-[120px]">
            <option value="Total">Total</option>
            {years.map(y => <option key={y} value={String(y)}>{y}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Ingresos totales" value={money(ing)} sub={`Presupuesto ${money(presI)}`} tone="t-ok" accent="var(--ok)" />
        <KpiCard label="Egresos totales" value={money(eg)} sub={`Presupuesto ${money(presE)}`} tone="t-neg" accent="var(--red)" />
        <KpiCard label="Diferencia vs presupuesto" value={money(dif)} sub={dif < 0 ? 'Te pasaste del presupuesto' : 'Dentro del presupuesto'} tone={dif < 0 ? 't-neg' : 't-ok'} accent="var(--sand)" />
        <KpiCard label="Balance del periodo" value={money(bal)} sub={ing ? `Ahorraste ${pctS(Math.max(0, bal) / ing)} de tus ingresos` : `${L.length} movimientos`} tone={bal < 0 ? 't-neg' : 't-pri'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4 lg:col-span-2 min-w-0">
          <h2 className="font-semibold">Ingresos vs egresos por mes</h2>
          <p className="text-xs muted">{anio === 'Total' ? 'Últimos 12 meses con datos' : `Año ${anio}`}</p>
          <div className="mt-3">
            <ColChart labels={labels} highlight={hl} caption="Ingresos y egresos por mes" palette={palette} onTip={onTip}
              series={[{ name: 'Ingresos', color: palette.ok, values: vI }, { name: 'Egresos', color: palette.red, values: vE }]} />
          </div>
        </div>
        <div className="card p-4 min-w-0">
          <h2 className="font-semibold">Egresos por categoría</h2>
          <div className="mt-4">
            <DonutChart data={cats.map(x => ({ label: x.c, value: x.monto, color: getCatColor(x.c, categories) }))}
              caption="Egresos por categoría" top="Egresos" bottom={kfmt(eg)} palette={palette} onTip={onTip} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4 lg:col-span-2 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-semibold">Presupuesto vs gasto por categoría</h2>
            <div className="flex flex-wrap gap-3 text-xs muted" aria-hidden="true">
              <span className="inline-flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm inline-block" style={{ background: 'var(--line)' }} />Presupuesto</span>
              <span className="inline-flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm inline-block" style={{ background: 'var(--primary)' }} />Gasto</span>
              <span className="inline-flex items-center gap-1.5"><i className="w-3 h-3 rounded-sm inline-block" style={{ background: 'var(--red)' }} />Excedido</span>
            </div>
          </div>
          {cats.length ? (
            <ul className="space-y-3.5">
              {cats.map(x => {
                const over = x.monto > x.pres + 0.005;
                return (
                  <li key={x.c}>
                    <div className="flex justify-between gap-3 text-sm">
                      <span className="truncate min-w-0">{x.c}</span>
                      <span className={`num whitespace-nowrap ${over ? 't-neg' : ''}`}>
                        {money(x.monto)} <span className="text-xs muted">/ {money(x.pres)}</span>
                      </span>
                    </div>
                    <div className="relative h-3 mt-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-2)' }}
                      onPointerMove={e => onTip(e, `${x.c}|Gasto: ${money(x.monto)}|Presupuesto: ${money(x.pres)}${over ? '|Excedido: ' + money(x.monto - x.pres) : ''}`)}
                      onPointerLeave={() => onTip(null)}>
                      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(x.pres / maxCat) * 100}%`, background: 'var(--line)' }} />
                      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(x.monto / maxCat) * 100}%`, background: over ? 'var(--red)' : 'var(--primary)' }} />
                      <div className="absolute inset-y-0 w-0.5" style={{ left: `calc(${(x.pres / maxCat) * 100}% - 1px)`, background: 'var(--text)' }} aria-hidden="true" />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm muted">Sin egresos en este periodo.</p>}
        </div>
        <div className="card p-4 min-w-0">
          <h2 className="font-semibold mb-4">Gasto por método de pago</h2>
          <BarsList rows={mets} total={eg || 1} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4 lg:col-span-2 min-w-0">
          <h2 className="font-semibold">Balance acumulado</h2>
          <p className="text-xs muted">Ingresos menos egresos, acumulado mes a mes</p>
          <div className="mt-3">
            <AreaChart labels={labels} values={vB} color={palette.primary} highlight={hl} caption="Balance acumulado por mes" name="Balance acumulado" palette={palette} onTip={onTip} />
          </div>
        </div>
        <div className="card p-4 min-w-0">
          <h2 className="font-semibold mb-4">Top 5 conceptos de gasto</h2>
          <BarsList rows={top} total={top.length ? top[0].value : 1} pct={false} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4 min-w-0">
          <h2 className="font-semibold mb-3">Resumen de ingresos</h2>
          <table className="w-full text-sm">
            <caption className="sr-only">Ingresos por categoría</caption>
            <thead>
              <tr className="text-xs muted">
                <th scope="col" className="text-left font-medium pb-1">Categoría</th>
                <th scope="col" className="text-right font-medium">Presupuesto</th>
                <th scope="col" className="text-right font-medium">Monto</th>
              </tr>
            </thead>
            <tbody>
              {(categories.Ingreso || []).map(c => {
                const r = I.filter(m => m.cat === c);
                return (
                  <tr key={c} style={{ borderTop: '1px solid rgba(103,123,124,.5)' }}>
                    <th scope="row" className="text-left font-normal py-2">{c}</th>
                    <td className="text-right num muted">{money(sum(r, m => m.pres))}</td>
                    <td className="text-right num t-ok">{money(sum(r, m => m.monto))}</td>
                  </tr>
                );
              })}
              <tr style={{ borderTop: '2px solid var(--line-strong)' }}>
                <th scope="row" className="text-left py-2">Total</th>
                <td className="text-right num">{money(presI)}</td>
                <td className="text-right num font-semibold t-ok">{money(ing)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-2 min-w-0">
          <h2 className="font-semibold mb-2">Detalle por categoría</h2>
          {cats.length ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {cats.map(x => (
                <details key={x.c} className="card group">
                  <summary className="cursor-pointer flex items-center justify-between gap-2 p-3 min-h-[48px]">
                    <span className="flex items-center gap-2 min-w-0">
                      <i className="w-3 h-3 rounded-sm shrink-0" style={{ background: getCatColor(x.c, categories) }} aria-hidden="true" />
                      <span className="font-medium truncate">{x.c}</span>
                      <span className="text-xs muted">({x.rows.length})</span>
                    </span>
                    <span className="num text-sm whitespace-nowrap">{money(x.monto)} ▾</span>
                  </summary>
                  <div className="px-3 pb-3 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead><tr className="text-xs muted"><th className="text-left py-1">Concepto</th><th className="text-right">Presupuesto</th><th className="text-right">Monto</th></tr></thead>
                      <tbody>
                        {[...x.rows].sort((a, b) => b.monto - a.monto).map(r => (
                          <tr key={r.id} style={{ borderTop: '1px solid rgba(103,123,124,.5)' }}>
                            <td className="py-1.5 pr-2">{r.concepto}</td>
                            <td className="text-right num muted">{money(r.pres)}</td>
                            <td className={`text-right num ${r.monto > r.pres + 0.005 ? 't-neg' : ''}`}>{money(r.monto)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))}
            </div>
          ) : <p className="text-sm muted">Sin egresos en este periodo.</p>}
        </div>
      </div>
    </div>
  );
}

export function DashboardMsi({ movs, categories, methods, palette, onTip, active }) {
  const [metodo, setMetodo] = useState('Todos');
  const [anio, setAnio] = useState('Total');
  const [msiFilter, setMsiFilter] = useState('todos');
  const [mobileMatrixMode, setMobileMatrixMode] = useState('cards'); // 'cards' | 'table'
  const [carouselIdx, setCarouselIdx] = useState(0);
  const carouselRef = useRef(null);
  const wrapRef = useRef(null);
  const listRef = useRef(null);
  const matrixCardRef = useRef(null);

  const all = useMemo(() => movs.filter(m => m.meses > 0 && m.tipo === 'Egreso').map(m => ({ m, s: schedule(m, methods) })), [movs, methods]);
  const metOpts = useMemo(() => ['Todos', ...new Set(all.map(x => x.m.metodo))], [all]);
  const yrOpts = useMemo(() => ['Total', ...[...new Set(all.flatMap(x => x.s.map(p => p.fecha.getFullYear())))].sort().map(String)], [all]);

  const inY = p => anio === 'Total' || p.fecha.getFullYear() === +anio;
  const pk = p => p.fecha.getFullYear() * 100 + p.fecha.getMonth();
  const L = useMemo(() => all.filter(x => (metodo === 'Todos' || x.m.metodo === metodo) && x.s.some(inY)), [all, metodo, anio]);
  const pays = useMemo(() => L.flatMap(x => x.s.filter(inY).map(p => ({ ...p, m: x.m }))), [L, anio]);

  const total = sum(pays, p => p.monto);
  const pagado = sum(pays.filter(p => p.fecha <= TODAY), p => p.monto);
  const pend = total - pagado;
  const fut = pays.filter(p => p.fecha > TODAY).sort((a, b) => a.fecha - b.fecha);
  const prox = fut[0];
  const proxM = prox ? sum(fut.filter(p => +p.fecha === +prox.fecha), p => p.monto) : 0;

  const keys = useMemo(() => {
    const ks = [...new Set(pays.map(pk))].sort((a, b) => a - b);
    const out = [];
    if (ks.length) {
      let y = Math.floor(ks[0] / 100), mo = ks[0] % 100;
      while (y * 100 + mo <= ks[ks.length - 1]) {
        out.push(y * 100 + mo);
        if (++mo > 11) { mo = 0; y++; }
      }
    }
    return out;
  }, [pays]);

  const curK = TODAY.getFullYear() * 100 + TODAY.getMonth();
  const hl = keys.indexOf(curK);
  const lbl = k => `${MES3[k % 100]} ${String(Math.floor(k / 100)).slice(2)}`;
  const tarjetas = [...new Set(L.map(x => x.m.metodo))];
  const metColor = n => (methods.find(m => m.n === n) || {}).color || '#677B7C';

  let paidAcc = 0;
  const vS = keys.map(k => { paidAcc += sum(pays.filter(p => pk(p) === k), p => p.monto); return Math.max(0, total - paidAcc); });
  const lastPay = pays.length ? pays.reduce((a, p) => (p.fecha > a ? p.fecha : a), pays[0].fecha) : null;

  const cm = {};
  pays.forEach(p => { cm[p.m.cat] = (cm[p.m.cat] || 0) + p.monto; });

  const LFiltered = useMemo(() => L.filter(({ s }) => {
    const fin = s.every(p => p.fecha <= TODAY);
    return msiFilter === 'todos' ? true : msiFilter === 'liquidado' ? fin : !fin;
  }), [L, msiFilter]);
  const paysFiltered = useMemo(() => LFiltered.flatMap(x => x.s.filter(inY).map(p => ({ ...p, m: x.m }))), [LFiltered, anio]);
  const carouselKeys = useMemo(() => keys.filter(k => paysFiltered.some(p => pk(p) === k)), [keys, paysFiltered]);

  // Auto-scroll horizontal al mes actual (tabla y carrusel móvil)
  useEffect(() => {
    if (!active) return;
    requestAnimationFrame(() => {
      const wrap = wrapRef.current;
      if (wrap) {
        const nowTh = wrap.querySelector('thead th.col-now');
        const sticky = wrap.querySelector('thead th.sticky-col');
        if (nowTh) wrap.scrollLeft = Math.max(0, nowTh.offsetLeft - (sticky ? sticky.offsetWidth : 0));
      }
      if (carouselRef.current && carouselKeys.length) {
        const idxNow = carouselKeys.findIndex(k => k >= curK);
        const targetIdx = idxNow >= 0 ? idxNow : carouselKeys.length - 1;
        setCarouselIdx(targetIdx);
        const card = carouselRef.current.children[targetIdx];
        if (card) carouselRef.current.scrollTo({ left: card.offsetLeft, behavior: 'auto' });
      }
      if (listRef.current && matrixCardRef.current) {
        listRef.current.style.maxHeight = window.innerWidth >= 1024
          ? `${Math.max(260, matrixCardRef.current.clientHeight - 90)}px`
          : '360px';
      }
    });
  }, [active, LFiltered, keys]);

  function goToCarousel(idx) {
    if (!carouselRef.current || !carouselKeys.length) return;
    const clamped = Math.max(0, Math.min(carouselKeys.length - 1, idx));
    setCarouselIdx(clamped);
    const card = carouselRef.current.children[clamped];
    if (card) carouselRef.current.scrollTo({ left: card.offsetLeft, behavior: 'smooth' });
  }

  function handleListPointerDown(e) {
    if (e.pointerType === 'touch' || !listRef.current) return;
    const el = listRef.current;
    const startY = e.clientY, startTop = el.scrollTop;
    const onMove = ev => { el.scrollTop = startTop - (ev.clientY - startY); };
    const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-4">
        <div>
          <label htmlFor="sMetodo" className="block text-xs muted mb-1.5">Método de pago</label>
          <select id="sMetodo" value={metodo} onChange={e => setMetodo(e.target.value)} className="field w-auto min-w-[150px]">
            {metOpts.map(m => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="sAnio" className="block text-xs muted mb-1.5">Año</label>
          <select id="sAnio" value={anio} onChange={e => setAnio(e.target.value)} className="field w-auto min-w-[120px]">
            {yrOpts.map(y => <option key={y}>{y}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Total a meses" value={money(total)} sub={`${L.length} compras`} accent="var(--primary)" />
        <KpiCard label="Pagado a la fecha" value={money(pagado)} sub={`${total ? pctS(pagado / total) : '0%'} liquidado`} tone="t-ok" accent="var(--ok)" />
        <KpiCard label="Por pagar" value={money(pend)} sub="Saldo pendiente" tone="t-warn" accent="var(--sand)" />
        <KpiCard label="Próximo pago" value={prox ? money(proxM) : '—'} sub={prox ? `${fdt(prox.fecha)} · ${prox.m.metodo}` : 'Sin pagos pendientes'} tone="t-pri" accent="var(--pink)" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4 lg:col-span-2 min-w-0">
          <h2 className="font-semibold">Pagos a meses por mes</h2>
          <p className="text-xs muted">Apilado por tarjeta · la columna resaltada es el mes actual</p>
          <div className="mt-3">
            <ColChart labels={keys.map(lbl)} stacked highlight={hl} caption="Pagos a meses por mes" palette={palette} onTip={onTip}
              series={tarjetas.map(t => ({ name: t, color: metColor(t), values: keys.map(k => sum(pays.filter(p => p.m.metodo === t && pk(p) === k), p => p.monto)) }))} />
          </div>
        </div>
        <div className="card p-4 min-w-0">
          <h2 className="font-semibold">Avance de pagos</h2>
          <div className="mt-4">
            <DonutChart data={[{ label: 'Pagado', value: pagado, color: palette.ok }, { label: 'Por pagar', value: pend, color: palette.sand }]}
              caption="Avance de pagos" top="Liquidado" bottom={total ? pctS(pagado / total) : '0%'} forceStack palette={palette} onTip={onTip} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4 lg:col-span-2 min-w-0">
          <h2 className="font-semibold">Saldo pendiente proyectado</h2>
          <p className="text-xs muted">{lastPay ? (lastPay > TODAY ? `Terminas de pagar todo el ${fdt(lastPay)}` : 'Todo liquidado ✓') : ''}</p>
          <div className="mt-3">
            <AreaChart labels={keys.map(lbl)} values={vS} color={palette.sand} highlight={hl} caption="Saldo pendiente al cierre de cada mes" name="Saldo pendiente" palette={palette} onTip={onTip} />
          </div>
        </div>
        <div className="card p-4 min-w-0">
          <h2 className="font-semibold">MSI por categoría</h2>
          <div className="mt-4">
            <DonutChart data={Object.entries(cm).sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ label: c, value: v, color: getCatColor(c, categories) }))}
              caption="Compras a meses por categoría" top="Total" bottom={kfmt(total)} palette={palette} onTip={onTip} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:items-start">
        <div className="card p-4 min-w-0 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-semibold">Compras a meses</h2>
            <div role="radiogroup" aria-label="Filtrar compras a meses" className="flex gap-1 p-1 rounded-full" style={{ background: 'var(--surface-2)' }}>
              {[['todos', 'Todos'], ['pendiente', 'Por liquidar'], ['liquidado', 'Liquidados']].map(([v, t]) => (
                <button key={v} type="button" role="radio" aria-checked={msiFilter === v} onClick={() => setMsiFilter(v)}
                  className="chip" style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <ul ref={listRef} onPointerDown={handleListPointerDown}
            className="space-y-3 overflow-y-auto pr-1 cursor-grab active:cursor-grabbing select-none" style={{ maxHeight: 380 }}>
            {LFiltered.length ? LFiltered.map(({ m, s }) => {
              const done = s.filter(p => p.fecha <= TODAY).length, fin = done === s.length;
              return (
                <li key={m.id} className="rounded-xl p-3" style={{ background: 'var(--surface-2)' }}>
                  <div className="flex justify-between gap-3">
                    <p className="font-medium truncate min-w-0">{m.concepto}</p>
                    <p className="num text-sm whitespace-nowrap">{money(m.monto / m.meses)}<span className="text-xs muted">/mes</span></p>
                  </div>
                  <p className="text-xs muted truncate"><span className="font-mono">{m.id}</span> · {m.metodo} · {m.cat} · total {money(m.monto)}</p>
                  <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
                    <div className="h-full rounded-full" style={{ width: `${(done / s.length) * 100}%`, background: fin ? 'var(--ok)' : metColor(m.metodo) }} />
                  </div>
                  <p className={`text-xs mt-1 ${fin ? 't-ok' : 'muted'}`}>
                    {done}/{s.length} pagos{fin ? ' · Liquidado ✓' : ` · termina ${fdt(s[s.length - 1].fecha)}`}
                  </p>
                </li>
              );
            }) : <li className="text-sm muted">Sin compras a meses con estos filtros.</li>}
          </ul>
        </div>

        <div ref={matrixCardRef} className="card p-4 lg:col-span-2 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <h2 className="font-semibold">Historial mensual de pagos</h2>
            <div role="radiogroup" aria-label="Vista en móvil" className="md:hidden flex gap-1 p-1 rounded-full" style={{ background: 'var(--surface-2)' }}>
              {[['cards', 'Por mes'], ['table', 'Tabla']].map(([v, t]) => (
                <button key={v} type="button" role="radio" aria-checked={mobileMatrixMode === v}
                  onClick={() => setMobileMatrixMode(v)} className="chip" style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs muted mb-3">
            <span className="hidden md:inline">Inicia en el mes actual · desliza a la izquierda para meses anteriores · columna resaltada = mes actual</span>
            <span className="md:hidden">{mobileMatrixMode === 'cards' ? 'Desliza izquierda/derecha para ver meses pasados o futuros' : 'Desliza horizontalmente · columna resaltada = mes actual'}</span>
          </p>

          {/* Vista móvil: Carrusel horizontal cronológico que arranca en el mes actual */}
          {mobileMatrixMode === 'cards' && (
            <div className="md:hidden space-y-3">
              {carouselKeys.length ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => goToCarousel(carouselIdx - 1)} disabled={carouselIdx <= 0}
                      className="btn px-3" aria-label="Mes anterior">‹ Ant.</button>
                    <div className="text-center min-w-0">
                      <p className="text-xs muted">{carouselIdx + 1} de {carouselKeys.length}</p>
                      {carouselKeys[carouselIdx] !== curK && carouselKeys.includes(curK) && (
                        <button type="button" onClick={() => goToCarousel(carouselKeys.indexOf(curK))}
                          className="text-xs t-pri underline">Ir al mes actual</button>
                      )}
                    </div>
                    <button type="button" onClick={() => goToCarousel(carouselIdx + 1)} disabled={carouselIdx >= carouselKeys.length - 1}
                      className="btn px-3" aria-label="Mes siguiente">Sig. ›</button>
                  </div>

                  <div ref={carouselRef}
                    onScroll={e => {
                      const el = e.currentTarget;
                      const w = el.clientWidth || 1;
                      const idx = Math.round(el.scrollLeft / w);
                      if (idx !== carouselIdx && idx >= 0 && idx < carouselKeys.length) setCarouselIdx(idx);
                    }}
                    className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1"
                    style={{ scrollbarWidth: 'none' }}
                    role="region" aria-label="Carrusel de pagos mensuales">
                    {carouselKeys.map(k => {
                      const monthPays = paysFiltered.filter(p => pk(p) === k);
                      const monthTotal = sum(monthPays, p => p.monto);
                      const isNow = k === curK;
                      const isPast = k < curK;
                      return (
                        <article key={k} className="snap-start shrink-0 w-full rounded-xl p-4 space-y-3"
                          style={{ background: 'var(--surface-2)', border: `1px solid ${isNow ? 'var(--sand)' : 'var(--line)'}` }}>
                          <div className="flex items-center justify-between gap-2 pb-2" style={{ borderBottom: '1px solid rgba(103,123,124,.45)' }}>
                            <div className="flex items-center gap-2 min-w-0">
                              <h3 className="font-semibold text-base">{MESES[k % 100]} {Math.floor(k / 100)}</h3>
                              {isNow && <span className="badge b-sand">Mes actual</span>}
                              {isPast && <span className="badge b-ok">Pagado</span>}
                            </div>
                            <span className={`num font-semibold text-base whitespace-nowrap ${isPast ? 'muted' : 't-pri'}`}>
                              {money(monthTotal)}
                            </span>
                          </div>
                          <ul className="space-y-2.5">
                            {monthPays.map((p, idx) => (
                              <li key={p.m.id + idx} className="flex items-center justify-between gap-3 text-sm">
                                <div className="min-w-0">
                                  <p className="truncate font-medium">{p.m.concepto}</p>
                                  <p className="text-xs muted">{p.m.metodo} · Pago {p.n}/{p.m.meses}</p>
                                </div>
                                <span className={`num whitespace-nowrap ${p.fecha <= TODAY ? 'muted' : ''}`}>{money(p.monto)}</span>
                              </li>
                            ))}
                          </ul>
                        </article>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-sm muted py-2">Sin compras a meses con estos filtros.</p>
              )}
            </div>
          )}

          {/* Vista tabla (escritorio siempre, móvil si elige "Tabla") */}
          <div ref={wrapRef} className={`${mobileMatrixMode === 'cards' ? 'hidden md:block' : 'block'} overflow-x-auto rounded-lg`}
            tabIndex={0} role="region" aria-label="Historial mensual de pagos">
            <table className="mx text-sm whitespace-nowrap">
              {keys.length && LFiltered.length ? (
                <>
                  <thead>
                    <tr className="text-xs muted">
                      <th scope="col" className="sticky-col text-left px-3 py-2 font-medium"><div className="w-[140px] sm:w-[190px]">Compra</div></th>
                      {keys.map(k => (
                        <th key={k} scope="col" className={`px-3 py-2 text-right font-medium ${k === curK ? 'col-now' : ''}`}
                          aria-current={k === curK ? 'date' : undefined}>
                          {lbl(k)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {LFiltered.map(x => (
                      <tr key={x.m.id}>
                        <th scope="row" className="sticky-col text-left font-normal px-3 py-2">
                          <div className="w-[140px] sm:w-[190px] truncate" title={x.m.concepto}>{x.m.concepto}</div>
                          <div className="text-xs muted">{x.m.id} · {x.m.metodo} · {x.m.meses}m</div>
                        </th>
                        {keys.map(k => {
                          const p = x.s.find(q => pk(q) === k && inY(q));
                          return (
                            <td key={k} className={`px-3 py-2 text-right num ${k === curK ? 'col-now' : ''} ${p && p.fecha <= TODAY ? 'muted' : ''}`}>
                              {p ? money(p.monto) : ''}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    <tr className="total font-semibold">
                      <th scope="row" className="sticky-col text-left px-3 py-2">Total</th>
                      {keys.map(k => (
                        <td key={k} className={`px-3 py-2 text-right num ${k === curK ? 'col-now' : ''}`}>
                          {money(sum(paysFiltered.filter(p => pk(p) === k), p => p.monto))}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </>
              ) : (
                <tbody><tr><td className="p-4 muted">Sin compras a meses con estos filtros.</td></tr></tbody>
              )}
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
