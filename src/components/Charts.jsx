import React, { useEffect, useId, useRef, useState } from 'react';
import { kfmt, money, niceMax, pctS, sum } from '../utils/finance';

function useContainerWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const nw = Math.floor(entry.contentRect.width);
        if (nw > 0) setW(nw);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function TableDetails({ caption, head, rows }) {
  return (
    <details className="mt-3">
      <summary className="text-xs muted cursor-pointer inline-flex items-center min-h-[32px] underline underline-offset-2">
        Ver datos en tabla
      </summary>
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={h} scope="col" className={`py-1 px-2 font-medium muted ${i ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri} style={{ borderTop: '1px solid rgba(103,123,124,.45)' }}>
                {r.map((c, ci) => ci ? (
                  <td key={ci} className="py-1 px-2 text-right num">{c}</td>
                ) : (
                  <th key={ci} scope="row" className="py-1 px-2 text-left font-normal">{c}</th>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const showLabel = (i, step, hl) => i === hl || (i % step === 0 && (hl < 0 || Math.abs(i - hl) >= step));

export function KpiCard({ label, value, sub, tone = '', accent = 'var(--primary)' }) {
  return (
    <div className="card kpi p-4 min-w-0" style={{ '--accent': accent }}>
      <p className="text-xs muted">{label}</p>
      <p className={`num text-lg sm:text-2xl font-semibold truncate mt-0.5 ${tone}`}>{value}</p>
      {sub ? <p className="text-xs muted mt-0.5 truncate" title={sub}>{sub}</p> : null}
    </div>
  );
}

export function BarsList({ rows, total, pct = true }) {
  if (!rows.length) return <p className="text-sm muted">Sin datos en este periodo.</p>;
  const safeTotal = total || 1;
  return (
    <ul className="space-y-3">
      {rows.map(r => (
        <li key={r.label}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate min-w-0">
              {r.label}
              {r.sub ? <span className="text-xs muted"> · {r.sub}</span> : null}
            </span>
            <span className="num whitespace-nowrap">
              {money(r.value)}
              {pct ? <span className="text-xs muted"> {pctS(r.value / safeTotal)}</span> : null}
            </span>
          </div>
          <div className="h-2.5 mt-1.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-2)' }} aria-hidden="true">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / safeTotal) * 100)}%`, background: r.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ColChart({ labels, series, stacked = false, highlight = -1, caption, palette, onTip }) {
  const [ref, w] = useContainerWidth();
  const n = labels.length;
  if (!n || !series.length) return <div ref={ref}><p className="text-sm muted">Sin datos para graficar.</p></div>;

  const width = Math.max(w, 260);
  const h = width < 500 ? 210 : 240;
  const padL = 50, padR = 8, padT = 14, padB = 28;
  const iw = Math.max(10, width - padL - padR), ih = h - padT - padB, band = iw / n;
  const tops = labels.map((_, i) => stacked ? sum(series, s => s.values[i] || 0) : Math.max(0, ...series.map(s => s.values[i] || 0)));
  const max = niceMax(Math.max(0, ...tops));
  const y = v => padT + ih - (v / max) * ih;
  const step = Math.max(1, Math.ceil(44 / band));

  return (
    <div ref={ref} className="w-full min-w-0">
      {w > 0 && (
        <>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${caption}. Abre Ver datos en tabla para el detalle.`} className="block">
            {highlight >= 0 && (
              <rect x={padL + band * highlight} y={padT} width={band} height={ih} rx="6" fill={palette.sand} fillOpacity=".15" />
            )}
            {[0, 1, 2, 3, 4].map(k => {
              const v = (max * k) / 4, yy = y(v);
              return (
                <g key={k}>
                  <line x1={padL} x2={w - padR} y1={yy} y2={yy} stroke={palette.line} strokeOpacity={k ? 0.35 : 0.9} />
                  <text x={padL - 6} y={yy + 4} textAnchor="end" fontSize="11" fill={palette.muted}>{kfmt(v)}</text>
                </g>
              );
            })}
            {labels.map((lb, i) => {
              const x0 = padL + band * i;
              let acc = 0;
              const gw = Math.min(band * 0.78, 26 * series.length), bw = gw / series.length, gx = x0 + (band - gw) / 2;
              const sbw = Math.min(band * 0.62, 44), sbx = x0 + (band - sbw) / 2;
              return (
                <g key={lb + i}>
                  {stacked ? series.map(s => {
                    const v = s.values[i] || 0;
                    if (!v) return null;
                    const y1 = y(acc + v), y0 = y(acc);
                    acc += v;
                    return (
                      <rect key={s.name} x={sbx} y={y1} width={sbw} height={Math.max(0, y0 - y1)} fill={s.color}
                        onPointerMove={e => onTip(e, `${lb}|${s.name}: ${money(v)}|Total: ${money(tops[i])}`)}
                        onPointerLeave={() => onTip(null)} />
                    );
                  }) : series.map((s, j) => {
                    const v = s.values[i] || 0, yy = y(v);
                    return (
                      <rect key={s.name} x={gx + bw * j + 1} y={yy} width={Math.max(1, bw - 2)} height={Math.max(0, padT + ih - yy)} rx="3" fill={s.color}
                        onPointerMove={e => onTip(e, `${lb}|${s.name}: ${money(v)}`)}
                        onPointerLeave={() => onTip(null)} />
                    );
                  })}
                  {showLabel(i, step, highlight) && (
                    <text x={x0 + band / 2} y={h - 9} textAnchor="middle" fontSize="11"
                      fill={i === highlight ? palette.sand : palette.muted} fontWeight={i === highlight ? '700' : '400'}>
                      {lb}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs muted mt-2" aria-hidden="true">
            {series.map(s => (
              <span key={s.name} className="inline-flex items-center gap-1.5">
                <i className="w-3 h-3 rounded-sm inline-block" style={{ background: s.color }} />{s.name}
              </span>
            ))}
          </div>
          <TableDetails caption={caption} head={['Mes', ...series.map(s => s.name)]} rows={labels.map((lb, i) => [lb, ...series.map(s => money(s.values[i] || 0))])} />
        </>
      )}
    </div>
  );
}

export function AreaChart({ labels, values, color, highlight = -1, caption, name, palette, onTip }) {
  const [ref, w] = useContainerWidth();
  const gradId = useId().replace(/:/g, '');
  const n = values.length;
  if (!n) return <div ref={ref}><p className="text-sm muted">Sin datos para graficar.</p></div>;

  const width = Math.max(w, 260);
  const h = width < 500 ? 190 : 220;
  const padL = 54, padR = 12, padT = 14, padB = 28;
  const iw = Math.max(10, width - padL - padR), ih = h - padT - padB;
  const mn = Math.min(0, ...values), mx = Math.max(0, ...values);
  const hiV = mx > 0 ? niceMax(mx) : 0, loV = mn < 0 ? -niceMax(-mn) : 0, span = (hiV - loV) || 1;
  const y = v => padT + ((hiV - v) / span) * ih;
  const x = i => padL + (n === 1 ? iw / 2 : (i * iw) / (n - 1));
  const slot = iw / Math.max(1, n - 1);
  const step = Math.max(1, Math.ceil(46 / slot));
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('L');

  return (
    <div ref={ref} className="w-full min-w-0">
      {w > 0 && (
        <>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${caption}. Abre Ver datos en tabla para el detalle.`} className="block">
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity=".45" />
                <stop offset="1" stopColor={color} stopOpacity=".03" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4].map(k => {
              const v = loV + (span * k) / 4, yy = y(v);
              return (
                <g key={k}>
                  <line x1={padL} x2={w - padR} y1={yy} y2={yy} stroke={palette.line} strokeOpacity={Math.abs(v) < 1e-6 ? 0.9 : 0.35} />
                  <text x={padL - 6} y={yy + 4} textAnchor="end" fontSize="11" fill={palette.muted}>{kfmt(v)}</text>
                </g>
              );
            })}
            {highlight >= 0 && (
              <line x1={x(highlight)} x2={x(highlight)} y1={padT} y2={padT + ih} stroke={palette.sand} strokeWidth="1.5" strokeDasharray="4 4" />
            )}
            <path d={`M${pts}L${x(n - 1).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`} fill={`url(#${gradId})`} />
            <path d={`M${pts}`} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {values.map((v, i) => {
              const hw = n === 1 ? iw : slot;
              return (
                <g key={i}>
                  <circle cx={x(i)} cy={y(v)} r={i === highlight ? 5 : 3.5} fill={i === highlight ? palette.sand : color} stroke={palette.surface} strokeWidth="1.5" />
                  <rect x={x(i) - hw / 2} y={padT} width={hw} height={ih} fill="transparent"
                    onPointerMove={e => onTip(e, `${labels[i]}|${name}: ${money(v)}`)}
                    onPointerLeave={() => onTip(null)} />
                  {showLabel(i, step, highlight) && (
                    <text x={x(i)} y={h - 9} textAnchor="middle" fontSize="11"
                      fill={i === highlight ? palette.sand : palette.muted} fontWeight={i === highlight ? '700' : '400'}>
                      {labels[i]}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <TableDetails caption={caption} head={['Mes', name]} rows={labels.map((lb, i) => [lb, money(values[i])])} />
        </>
      )}
    </div>
  );
}

export function DonutChart({ data, caption, top, bottom, forceStack = false, palette, onTip }) {
  const [ref, w] = useContainerWidth();
  const clean = data.filter(d => d.value > 0);
  const total = sum(clean, d => d.value);
  if (!total) return <div ref={ref}><p className="text-sm muted">Sin datos en este periodo.</p></div>;

  const wide = !forceStack && w >= 430;
  const size = Math.min(wide ? 190 : 200, Math.max(w, 160));
  const c = size / 2, sw = size * 0.17, r = c - sw / 2 - 2, C = 2 * Math.PI * r;
  let acc = 0;

  return (
    <div ref={ref} className="w-full min-w-0">
      {w > 0 && (
        <div className={`flex ${wide ? 'flex-row items-center' : 'flex-col items-center'} gap-5`}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" role="img"
            aria-label={`${caption}: ${clean.map(d => `${d.label} ${pctS(d.value / total)}`).join(', ')}`}>
            <circle cx={c} cy={c} r={r} fill="none" stroke={palette.surface2} strokeWidth={sw} />
            {clean.map(d => {
              const len = (d.value / total) * C;
              const gap = clean.length > 1 && len > 4 ? 2 : 0;
              const offset = -acc;
              acc += len;
              return (
                <circle key={d.label} cx={c} cy={c} r={r} fill="none" stroke={d.color} strokeWidth={sw}
                  strokeDasharray={`${Math.max(0, len - gap).toFixed(2)} ${C.toFixed(2)}`}
                  strokeDashoffset={offset.toFixed(2)} transform={`rotate(-90 ${c} ${c})`}
                  onPointerMove={e => onTip(e, `${d.label}|${money(d.value)} · ${pctS(d.value / total)}`)}
                  onPointerLeave={() => onTip(null)} />
              );
            })}
            <text x={c} y={c - 5} textAnchor="middle" fontSize="12" fill={palette.muted}>{top}</text>
            <text x={c} y={c + 16} textAnchor="middle" fontSize="18" fontWeight="700" fill={palette.text}>{bottom}</text>
          </svg>
          <ul className="w-full min-w-0 space-y-1.5 text-sm">
            {clean.map(d => (
              <li key={d.label} className="flex items-center gap-2 min-w-0">
                <i className="w-3 h-3 rounded-sm shrink-0" style={{ background: d.color }} aria-hidden="true" />
                <span className="truncate min-w-0 flex-1">{d.label}</span>
                <span className="num whitespace-nowrap">{money(d.value)}</span>
                <span className="text-xs muted w-10 text-right">{pctS(d.value / total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
