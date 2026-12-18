import React, { useMemo, useState } from 'react';
import { fdate, isoDate, money, parseIso, sum } from '../utils/finance';

const FREQS = ['Semanal', 'Mensual', 'Anual'];

export default function SubscriptionsTab({
  subscriptions = [],
  categories,
  methods,
  busy,
  hasScript,
  onSaveSubscription,
  onDeleteSubscription,
  onToggleSubscription,
  onRunSubscriptions,
  onInstallTrigger,
}) {
  const todayIso = isoDate(new Date());
  const defaultCat = (categories?.Egreso || [])[0] || 'Servicios';
  const defaultMet = (methods || [])[0]?.n || 'NU';

  const [editingId, setEditingId] = useState(null);
  const [tipo, setTipo] = useState('Egreso');
  const [monto, setMonto] = useState('');
  const [cat, setCat] = useState(defaultCat);
  const [concepto, setConcepto] = useState('');
  const [metodo, setMetodo] = useState(defaultMet);
  const [frecuencia, setFrecuencia] = useState('Mensual');
  const [proximoCobro, setProximoCobro] = useState(todayIso);
  const [activa, setActiva] = useState(true);
  const [confirmDelId, setConfirmDelId] = useState(null);

  const activeSubs = useMemo(() => subscriptions.filter(s => s.activa), [subscriptions]);
  const dueCount = useMemo(
    () => activeSubs.filter(s => s.proximoCobro && s.proximoCobro <= todayIso).length,
    [activeSubs, todayIso]
  );

  const estMonthly = useMemo(() => {
    return sum(
      activeSubs.filter(s => s.tipo === 'Egreso'),
      s => {
        if (s.frecuencia === 'Semanal') return s.monto * 4.3333;
        if (s.frecuencia === 'Anual') return s.monto / 12;
        return s.monto;
      }
    );
  }, [activeSubs]);

  const nextSub = useMemo(() => {
    const sorted = [...activeSubs]
      .filter(s => s.proximoCobro)
      .sort((a, b) => a.proximoCobro.localeCompare(b.proximoCobro));
    return sorted[0] || null;
  }, [activeSubs]);

  function resetForm() {
    setEditingId(null);
    setTipo('Egreso');
    setMonto('');
    setCat((categories?.Egreso || [])[0] || 'Servicios');
    setConcepto('');
    setMetodo((methods || [])[0]?.n || 'NU');
    setFrecuencia('Mensual');
    setProximoCobro(todayIso);
    setActiva(true);
  }

  function startEdit(s) {
    setEditingId(s.id);
    setTipo(s.tipo || 'Egreso');
    setMonto(String(s.monto || ''));
    setCat(s.cat || defaultCat);
    setConcepto(s.concepto || '');
    setMetodo(s.metodo || defaultMet);
    setFrecuencia(s.frecuencia || 'Mensual');
    setProximoCobro(s.proximoCobro || todayIso);
    setActiva(s.activa !== false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const valMonto = parseFloat(monto);
    if (!(valMonto > 0) || !concepto.trim() || !proximoCobro) return;
    const ok = await onSaveSubscription({
      id: editingId || undefined,
      activa,
      tipo,
      cat,
      concepto: concepto.trim(),
      pres: valMonto,
      monto: valMonto,
      metodo,
      frecuencia,
      proximoCobro,
      diaAncla: parseIso(proximoCobro).getDate(),
    });
    if (ok) resetForm();
  }

  return (
    <div className="space-y-5">
      {/* KPIs de suscripciones */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-4" style={{ borderLeft: '3px solid var(--primary)' }}>
          <p className="text-xs muted">Suscripciones activas</p>
          <p className="text-2xl font-bold num mt-1">{activeSubs.length}</p>
          <p className="text-xs muted mt-0.5">{subscriptions.length} en total</p>
        </div>
        <div className="card p-4" style={{ borderLeft: '3px solid var(--red)' }}>
          <p className="text-xs muted">Gasto mensual estimado</p>
          <p className="text-2xl font-bold num t-neg mt-1">{money(estMonthly)}</p>
          <p className="text-xs muted mt-0.5">Prorrateo semanal / mensual / anual</p>
        </div>
        <div className="card p-4" style={{ borderLeft: '3px solid var(--sand)' }}>
          <p className="text-xs muted">Próximo cobro</p>
          <p className="text-lg font-bold num t-pri mt-1 truncate">
            {nextSub ? `${fdate(nextSub.proximoCobro)}` : '—'}
          </p>
          <p className="text-xs muted mt-0.5 truncate">
            {nextSub ? `${nextSub.concepto} (${money(nextSub.monto)})` : 'Sin suscripciones activas'}
          </p>
        </div>
      </div>

      {/* Automatización */}
      <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-sm">Registro automático en Google Sheets</h2>
          <p className="text-xs muted">
            {dueCount > 0
              ? `Hay ${dueCount} suscripción(es) con cobro pendiente hasta hoy (${fdate(todayIso)}).`
              : 'Cuando llegue la fecha de cobro, el movimiento se registrará en DB con origen "Suscripción".'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !activeSubs.length} onClick={onRunSubscriptions} className="btn btn-primary">
            {dueCount > 0 ? `Registrar cobros pendientes (${dueCount})` : 'Revisar cobros de hoy'}
          </button>
          {hasScript && (
            <button type="button" disabled={busy} onClick={onInstallTrigger} className="btn">
              ⏱ Activar diario automático
            </button>
          )}
        </div>
      </div>

      {/* Formulario crear / editar suscripción */}
      <form onSubmit={handleSubmit} className="card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{editingId ? `Editar ${editingId}` : 'Nueva suscripción'}</h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="btn">Cancelar edición</button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="radiogroup" aria-label="Tipo de suscripción" className="grid grid-cols-2 gap-1 p-1 rounded-full w-full sm:w-auto" style={{ background: 'var(--surface-2)' }}>
            {['Egreso', 'Ingreso'].map(t => (
              <button key={t} type="button" role="radio" aria-checked={tipo === t}
                onClick={() => { setTipo(t); setCat((categories?.[t] || [])[0] || ''); }} className="chip">
                {t}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={activa} onChange={e => setActiva(e.target.checked)} className="w-5 h-5" />
            Suscripción activa
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm mb-1.5">Concepto</label>
            <input type="text" required value={concepto} onChange={e => setConcepto(e.target.value)}
              placeholder="Ej. Spotify, Netflix, Gimnasio…" className="field" />
          </div>
          <div>
            <label className="block text-sm mb-1.5">Monto ($)</label>
            <input type="number" step="0.01" min="0.01" required inputMode="decimal" value={monto}
              onChange={e => setMonto(e.target.value)} placeholder="0.00" className="field num no-spin" />
          </div>
          <div>
            <label className="block text-sm mb-1.5">Categoría</label>
            <select value={cat} onChange={e => setCat(e.target.value)} className="field">
              {(categories?.[tipo] || []).map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1.5">Método de pago</label>
            <select value={metodo} onChange={e => setMetodo(e.target.value)} className="field">
              {(methods || []).map(m => <option key={m.n}>{m.n}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1.5">Frecuencia</label>
            <select value={frecuencia} onChange={e => setFrecuencia(e.target.value)} className="field">
              {FREQS.map(f => <option key={f}>{f}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1.5">Fecha del próximo cobro</label>
            <input type="date" required value={proximoCobro} onChange={e => setProximoCobro(e.target.value)} className="field" />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="btn btn-primary w-full sm:w-auto">
            {busy ? 'Guardando…' : editingId ? 'Actualizar suscripción' : '+ Guardar suscripción'}
          </button>
        </div>
      </form>

      {/* Lista de suscripciones */}
      <div className="space-y-2.5">
        <h2 className="font-semibold text-sm muted">Tus suscripciones ({subscriptions.length})</h2>
        {subscriptions.length === 0 ? (
          <div className="card p-6 text-center text-sm muted">
            Aún no tienes suscripciones registradas. Agrega una arriba (semanal, mensual o anual) para que se registre automáticamente en su fecha de cobro.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {subscriptions.map(s => (
              <li key={s.id} className={`card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${s.activa ? '' : 'opacity-65'}`}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs muted">{s.id}</span>
                    <span className={`badge ${s.activa ? 'b-ok' : 'b-sand'}`}>{s.activa ? 'Activa' : 'Pausada'}</span>
                    <span className="badge b-pri">{s.frecuencia}</span>
                  </div>
                  <p className="font-semibold truncate">{s.concepto}</p>
                  <p className="text-xs muted">
                    {s.cat} · {s.metodo} · Próximo cobro: <strong>{s.proximoCobro ? fdate(s.proximoCobro) : '—'}</strong>
                    {s.ultimoRegistro ? ` · Último: ${fdate(s.ultimoRegistro)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                  <span className={`num font-bold text-base mr-2 ${s.tipo === 'Ingreso' ? 't-ok' : 't-neg'}`}>
                    {s.tipo === 'Ingreso' ? '+' : '−'}{money(s.monto)}
                  </span>
                  <button type="button" disabled={busy} onClick={() => onToggleSubscription(s)} className="btn">
                    {s.activa ? 'Pausar' : 'Reanudar'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => startEdit(s)} className="btn">
                    Editar
                  </button>
                  {confirmDelId === s.id ? (
                    <button type="button" disabled={busy} onClick={() => { setConfirmDelId(null); onDeleteSubscription(s.id); }} className="btn btn-danger">
                      Confirmar
                    </button>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => setConfirmDelId(s.id)} className="btn btn-danger">
                      Eliminar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
