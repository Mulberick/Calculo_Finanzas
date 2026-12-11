import React, { useState } from 'react';
import { THEMES, buildCustomPalette } from '../utils/themes';
import { isoDate } from '../utils/finance';

export default function ConfigTab({
  config, setConfig, connStatus, onTestConnection, onSync, busy,
  themeState, setThemeState, methods, onSaveMethods, categories, onSaveCategories,
  movs, msiRowsCount, onExportCsv, onResetDemo, toast,
}) {
  const [editBanks, setEditBanks] = useState(false);
  const [draftMethods, setDraftMethods] = useState(methods);
  const [newMet, setNewMet] = useState({ n: '', corte: '', color: '#85CED1' });
  const [editCats, setEditCats] = useState(false);
  const [draftCats, setDraftCats] = useState({ Ingreso: [], Egreso: [] });
  const [confirmDelCat, setConfirmDelCat] = useState(null); // { tipo, idx, count }
  const [newCat, setNewCat] = useState({ tipo: 'Egreso', name: '' });
  const [pinInput, setPinInput] = useState(config.pin || '');
  const [urlInput, setUrlInput] = useState(config.scriptUrl || '');
  const [tokenInput, setTokenInput] = useState(config.token || '');

  const mode = themeState.mode || 'dark';
  const themeCards = [
    ...Object.entries(THEMES).map(([id, t]) => ({ id, name: t.name, p: t[mode] })),
    { id: 'custom', name: 'Personalizada', p: buildCustomPalette(themeState.custom, mode) },
  ];

  function toggleEditBanks() {
    if (!editBanks) {
      setDraftMethods(methods.map(m => ({ ...m })));
      setEditBanks(true);
    } else {
      onSaveMethods(draftMethods);
      setEditBanks(false);
    }
  }

  function addNewMethod(e) {
    e.preventDefault();
    const n = newMet.n.trim();
    if (!n) return toast('Escribe el nombre del método de pago', 'err');
    if (draftMethods.some(m => m.n.toLowerCase() === n.toLowerCase())) return toast('Ese método ya existe', 'err');
    const next = [...draftMethods, { n, corte: Math.max(0, Math.min(31, parseInt(newMet.corte, 10) || 0)), color: newMet.color }];
    setDraftMethods(next);
    setNewMet({ n: '', corte: '', color: '#85CED1' });
  }

  function toggleEditCats() {
    if (!editCats) {
      setDraftCats({
        Ingreso: (categories.Ingreso || []).map(name => ({ orig: name, name })),
        Egreso: (categories.Egreso || []).map(name => ({ orig: name, name })),
      });
      setConfirmDelCat(null);
      setEditCats(true);
    } else {
      const renames = [];
      const clean = { Ingreso: [], Egreso: [] };
      ['Ingreso', 'Egreso'].forEach(t => {
        (draftCats[t] || []).forEach(item => {
          const nw = item.name.trim();
          if (!nw) return;
          clean[t].push(nw);
          if (item.orig && item.orig !== nw) {
            renames.push({ tipo: t, from: item.orig, to: nw });
          }
        });
      });
      onSaveCategories(clean, renames);
      setConfirmDelCat(null);
      setEditCats(false);
    }
  }

  function addNewCat(e) {
    e.preventDefault();
    const name = newCat.name.trim();
    if (!name) return toast('Escribe el nombre de la categoría', 'err');
    const list = draftCats[newCat.tipo] || [];
    if (list.some(c => c.name.toLowerCase() === name.toLowerCase())) return toast('Esa categoría ya existe', 'err');
    setDraftCats({ ...draftCats, [newCat.tipo]: [...list, { orig: null, name }] });
    setNewCat({ ...newCat, name: '' });
  }

  function requestDeleteCat(t, idx) {
    const item = draftCats[t][idx];
    const origName = item.orig || item.name;
    const count = movs.filter(m => m.tipo === t && m.cat === origName).length;
    if (confirmDelCat && confirmDelCat.tipo === t && confirmDelCat.idx === idx) {
      setDraftCats({ ...draftCats, [t]: draftCats[t].filter((_, i) => i !== idx) });
      setConfirmDelCat(null);
    } else {
      setConfirmDelCat({ tipo: t, idx, count, name: item.name });
    }
  }

  function saveConnForm(e) {
    e.preventDefault();
    const next = { ...config, scriptUrl: urlInput.trim(), token: tokenInput.trim() };
    setConfig(next);
    toast(next.scriptUrl ? '✓ Configuración guardada' : 'Guardado en modo prototipo (sin URL)', next.scriptUrl ? 'ok' : 'info');
  }

  return (
    <div className="max-w-5xl space-y-5">
      {/* Estado de conexión */}
      <div className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
        style={{ borderLeft: `4px solid ${connStatus.connected ? 'var(--ok)' : 'var(--sand)'}` }}>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-base">Estado de la conexión</h2>
            <span className={`badge ${connStatus.connected ? 'b-ok' : 'b-sand'}`}>
              {connStatus.connected ? 'Conectado a Google Sheets' : 'Modo local / ejemplo'}
            </span>
          </div>
          <p className="text-xs muted">{connStatus.message}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onTestConnection(urlInput.trim(), tokenInput.trim())} disabled={busy} className="btn">
            Probar conexión
          </button>
          <button type="button" onClick={() => onSync(urlInput.trim(), tokenInput.trim())} disabled={busy} className="btn btn-primary">
            {busy ? 'Sincronizando…' : 'Sincronizar ahora'}
          </button>
        </div>
      </div>

      {/* Paleta de colores */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Paleta de colores y apariencia</h2>
            <p className="text-xs muted">Se guarda en este dispositivo y se mantiene al salir y volver a entrar</p>
          </div>
          <div role="radiogroup" aria-label="Modo claro u oscuro" className="grid grid-cols-2 gap-1 p-1 rounded-full" style={{ background: 'var(--surface-2)' }}>
            {[['dark', '☾ Oscuro'], ['light', '☀ Claro']].map(([v, lbl]) => (
              <button key={v} type="button" role="radio" aria-checked={mode === v}
                onClick={() => setThemeState({ ...themeState, mode: v })}
                className="chip" style={{ minHeight: 36, padding: '0 14px', fontSize: 13 }}>
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <div role="radiogroup" aria-label="Paleta de colores" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {themeCards.map(o => {
            const on = themeState.id === o.id;
            return (
              <button key={o.id} type="button" role="radio" aria-checked={on}
                onClick={() => setThemeState({ ...themeState, id: o.id })}
                className="rounded-xl p-2.5 text-left transition cursor-pointer min-h-[68px]"
                style={{ background: o.p.surface, color: o.p.text, border: `2px solid ${on ? 'var(--primary)' : 'var(--line)'}` }}>
                <div className="flex gap-1 mb-2" aria-hidden="true">
                  <span className="w-4 h-4 rounded-full" style={{ background: o.p.bg, border: `1px solid ${o.p.lineStrong}` }} />
                  <span className="w-4 h-4 rounded-full" style={{ background: o.p.primary }} />
                  <span className="w-4 h-4 rounded-full" style={{ background: o.p.ok }} />
                  <span className="w-4 h-4 rounded-full" style={{ background: o.p.red }} />
                </div>
                <span className="text-xs font-semibold block truncate">{o.name}</span>
              </button>
            );
          })}
        </div>
        {themeState.id === 'custom' && (
          <div className="rounded-xl p-4 space-y-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
            <p className="text-xs muted">Elige tus colores personalizados (incluye verde para ingresos y rojo para egresos):</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              {[['bg','Fondo'],['surface','Tarjetas'],['primary','Principal'],['sand','Detalle'],['ok','Ingresos'],['red','Egresos']].map(([k, lbl]) => (
                <label key={k} className="flex items-center gap-2 cursor-pointer">
                  <input type="color" value={themeState.custom[k]}
                    onChange={e => setThemeState({ ...themeState, custom: { ...themeState.custom, [k]: e.target.value } })} />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Google Sheets & Drive / PIN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={saveConnForm} className="card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Google Sheets y Apps Script</h2>
            {connStatus.sheetUrl ? (
              <a href={connStatus.sheetUrl} target="_blank" rel="noopener noreferrer" className="btn" style={{ minHeight: 36, fontSize: 12 }}>
                Abrir Sheet ↗
              </a>
            ) : (
              <span className="text-xs muted">Sin vincular</span>
            )}
          </div>
          <div>
            <label htmlFor="cxSheetName" className="block text-xs muted mb-1.5">Hoja vinculada</label>
            <input id="cxSheetName" className="field text-sm" value={connStatus.sheetName || 'Sin conectar (modo local)'} readOnly />
            <p className="text-xs muted mt-1 font-mono truncate">
              {connStatus.sheetId ? `ID: ${connStatus.sheetId}` : 'Conecta tu Apps Script para obtener el enlace de tu Sheet'}
            </p>
          </div>
          <div>
            <label htmlFor="cxScriptUrl" className="block text-xs muted mb-1.5">URL del Web App (Apps Script)</label>
            <input id="cxScriptUrl" type="url" value={urlInput} onChange={e => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec" className="field text-sm" />
          </div>
          <div>
            <label htmlFor="cxToken" className="block text-xs muted mb-1.5">Clave secreta / Token del Script</label>
            <input id="cxToken" type="password" value={tokenInput} onChange={e => setTokenInput(e.target.value)}
              placeholder="El mismo SECRET_TOKEN de Code.gs" className="field text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
            <div className="rounded-xl p-2.5" style={{ background: 'var(--surface-2)' }}><p className="muted">DB</p><p className="font-semibold num mt-0.5">{movs.length} filas</p></div>
            <div className="rounded-xl p-2.5" style={{ background: 'var(--surface-2)' }}><p className="muted">DB MSI</p><p className="font-semibold num mt-0.5">{msiRowsCount} cuotas</p></div>
            <div className="rounded-xl p-2.5" style={{ background: 'var(--surface-2)' }}><p className="muted">Listas</p><p className="font-semibold mt-0.5 t-ok">{connStatus.connected ? 'En vivo' : 'Local'}</p></div>
          </div>
          <button type="submit" className="btn btn-primary w-full">Guardar configuración</button>
        </form>

        <div className="space-y-5">
          <div className="card p-4 sm:p-5 space-y-4">
            <h2 className="font-semibold">Google Drive (Tickets y Estados de cuenta)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cxDriveRoot" className="block text-xs muted mb-1.5">Carpeta raíz</label>
                <input id="cxDriveRoot" className="field text-sm" value={config.driveRoot}
                  onChange={e => setConfig({ ...config, driveRoot: e.target.value })} />
              </div>
              <div>
                <label htmlFor="cxDriveTickets" className="block text-xs muted mb-1.5">Subcarpeta de tickets</label>
                <input id="cxDriveTickets" className="field text-sm" value={config.driveTickets}
                  onChange={e => setConfig({ ...config, driveTickets: e.target.value })} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="cxQuality" className="muted">Compresión de fotos de ticket</label>
                <span className="font-semibold t-pri num">{config.quality}% · máx 1280 px</span>
              </div>
              <input id="cxQuality" type="range" min="40" max="90" step="10" value={config.quality}
                onChange={e => setConfig({ ...config, quality: Number(e.target.value) })}
                className="w-full" style={{ accentColor: 'var(--primary)' }} />
            </div>
            <p className="text-xs muted">Ruta final: <span className="font-mono">Drive › {config.driveRoot || 'presupuestos_personales'} › {config.driveTickets || 'tickets'}</span></p>
            <p className="text-xs muted">Las fotos se guardan en el Google Drive de la cuenta dueña del Apps Script.</p>
          </div>

          <div className="card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">PIN de acceso rápido</h2>
                <p className="text-xs muted">Protege tus finanzas al abrir la app en este navegador</p>
              </div>
              <button type="button" role="switch" aria-checked={!!config.pinEnabled}
                onClick={() => setConfig({ ...config, pinEnabled: !config.pinEnabled })}
                className="relative w-14 h-8 rounded-full transition shrink-0"
                style={{ background: config.pinEnabled ? 'var(--primary)' : 'var(--surface-2)', border: '1px solid var(--line-strong)' }}>
                <span className="absolute top-1 left-1 w-5 h-5 rounded-full transition"
                  style={{ transform: config.pinEnabled ? 'translateX(24px)' : 'none', background: config.pinEnabled ? 'var(--on-primary)' : 'var(--text)' }} />
              </button>
            </div>
            {config.pinEnabled && (
              <div className="flex gap-2">
                <label htmlFor="cxPin" className="sr-only">PIN de 4 a 6 dígitos</label>
                <input id="cxPin" type="password" inputmode="numeric" maxLength={6} value={pinInput}
                  onChange={e => setPinInput(e.target.value)} placeholder="PIN (4-6 dígitos)" className="field num flex-1" />
                <button type="button" className="btn" onClick={() => {
                  if (!/^\d{4,6}$/.test(pinInput.trim())) return toast('El PIN debe tener entre 4 y 6 dígitos', 'err');
                  setConfig({ ...config, pin: pinInput.trim(), pinEnabled: true });
                  toast('✓ PIN guardado en este dispositivo');
                }}>Aplicar PIN</button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Métodos de pago y Respaldo */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-4 sm:p-5 space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold">Métodos de pago y días de corte</h2>
                <span className="badge b-pink">Hoja Listas</span>
              </div>
              <p className="text-xs muted">Se sincronizan en tu Google Sheet para todos tus dispositivos</p>
            </div>
            <button type="button" onClick={toggleEditBanks} disabled={busy}
              className={`btn ${editBanks ? 'btn-primary' : ''}`} style={{ minHeight: 38, fontSize: 13 }}>
              {editBanks ? '✓ Listo' : '✎ Editar bancos'}
            </button>
          </div>

          {!editBanks ? (
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {methods.map(m => (
                <li key={m.n} className="rounded-xl p-2.5 flex items-center justify-between gap-2" style={{ background: 'var(--surface-2)' }}>
                  <span className="flex items-center gap-2 min-w-0">
                    <i className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: m.color }} aria-hidden="true" />
                    <span className="truncate font-medium">{m.n}</span>
                  </span>
                  <span className="muted whitespace-nowrap">{m.corte ? `Corte ${m.corte}` : 'Sin corte'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="space-y-3">
              <ul className="space-y-2.5">
                {draftMethods.map((m, idx) => (
                  <li key={idx} className="rounded-xl p-2.5 flex flex-wrap items-center gap-2" style={{ background: 'var(--surface-2)' }}>
                    <input type="color" value={m.color} aria-label={`Color de ${m.n}`}
                      onChange={e => setDraftMethods(draftMethods.map((x, i) => i === idx ? { ...x, color: e.target.value } : x))} />
                    <input value={m.n} aria-label="Nombre del método" className="field flex-1 min-w-[110px]"
                      onChange={e => setDraftMethods(draftMethods.map((x, i) => i === idx ? { ...x, n: e.target.value } : x))} />
                    <label className="flex items-center gap-1.5 text-xs muted">
                      Corte
                      <input type="number" inputMode="numeric" min={0} max={31} value={m.corte}
                        onChange={e => setDraftMethods(draftMethods.map((x, i) => i === idx ? { ...x, corte: Math.max(0, Math.min(31, parseInt(e.target.value, 10) || 0)) } : x))}
                        className="field num w-20 text-center" />
                    </label>
                    <button type="button" disabled={draftMethods.length <= 1} aria-label={`Eliminar ${m.n}`}
                      onClick={() => setDraftMethods(draftMethods.filter((_, i) => i !== idx))}
                      className="btn btn-danger w-11 px-0">✕</button>
                  </li>
                ))}
              </ul>
              <form onSubmit={addNewMethod} className="flex flex-wrap gap-2 pt-2" style={{ borderTop: '1px solid var(--line)' }}>
                <input type="color" value={newMet.color} aria-label="Color del nuevo método"
                  onChange={e => setNewMet({ ...newMet, color: e.target.value })} />
                <input value={newMet.n} placeholder="Nuevo método (ej. Amex)" className="field flex-1 min-w-[140px]"
                  onChange={e => setNewMet({ ...newMet, n: e.target.value })} />
                <input type="number" inputMode="numeric" min={0} max={31} value={newMet.corte} placeholder="Día corte"
                  onChange={e => setNewMet({ ...newMet, corte: e.target.value })} className="field num w-28" />
                <button type="submit" className="btn btn-primary">+ Agregar</button>
              </form>
            </div>
          )}
        </div>

        <div className="card p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h2 className="font-semibold">Respaldo y datos</h2>
            <p className="text-xs muted">Descarga una copia de tus movimientos en CSV ({isoDate(new Date())}).</p>
          </div>
          <div className="flex flex-col gap-2">
            <button type="button" onClick={onExportCsv} className="btn">⤓ Exportar respaldo (.CSV)</button>
            {!connStatus.connected && (
              <button type="button" onClick={onResetDemo} className="btn btn-danger">Reiniciar datos de ejemplo</button>
            )}
          </div>
        </div>
      </div>

      {/* Categorías de Ingresos y Egresos */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold">Categorías de ingresos y egresos</h2>
              <span className="badge b-pink">Hoja Listas</span>
            </div>
            <p className="text-xs muted">Se sincronizan en tu Google Sheet (columnas D y F de Listas)</p>
          </div>
          <button type="button" onClick={toggleEditCats} disabled={busy}
            className={`btn ${editCats ? 'btn-primary' : ''}`} style={{ minHeight: 38, fontSize: 13 }}>
            {editCats ? '✓ Listo' : '✎ Editar categorías'}
          </button>
        </div>

        {!editCats ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold t-neg mb-2">Egresos ({(categories.Egreso || []).length})</p>
              <div className="flex flex-wrap gap-1.5">
                {(categories.Egreso || []).map(c => <span key={c} className="badge b-neu">{c}</span>)}
              </div>
            </div>
            <div>
              <p className="font-semibold t-ok mb-2">Ingresos ({(categories.Ingreso || []).length})</p>
              <div className="flex flex-wrap gap-1.5">
                {(categories.Ingreso || []).map(c => <span key={c} className="badge b-ok">{c}</span>)}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {['Egreso', 'Ingreso'].map(t => (
                <div key={t} className="space-y-2">
                  <p className={`text-xs font-semibold ${t === 'Ingreso' ? 't-ok' : 't-neg'}`}>{t === 'Ingreso' ? 'Ingresos' : 'Egresos'}</p>
                  <ul className="space-y-2">
                    {(draftCats[t] || []).map((c, idx) => {
                      const isConfirming = confirmDelCat && confirmDelCat.tipo === t && confirmDelCat.idx === idx;
                      return (
                        <li key={idx} className="space-y-1">
                          <div className="flex items-center gap-2">
                            <input value={c.name} aria-label={`Categoría ${t}`} className="field flex-1"
                              onChange={e => setDraftCats({ ...draftCats, [t]: draftCats[t].map((x, i) => i === idx ? { ...x, name: e.target.value } : x) })} />
                            <button type="button" disabled={(draftCats[t] || []).length <= 1} aria-label={`Eliminar ${c.name}`}
                              onClick={() => requestDeleteCat(t, idx)}
                              className={`btn btn-danger ${isConfirming ? 'px-3 text-xs' : 'w-11 px-0'}`}>
                              {isConfirming ? '¿Confirmar?' : '✕'}
                            </button>
                          </div>
                          {isConfirming && (
                            <p className="text-xs t-warn">
                              {confirmDelCat.count > 0
                                ? `⚠ Tiene ${confirmDelCat.count} registro(s). Si la eliminas, esos registros conservarán "${confirmDelCat.name}" hasta que los edites.`
                                : 'Toca "¿Confirmar?" otra vez para eliminar.'}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <form onSubmit={addNewCat} className="flex flex-wrap gap-2 pt-2" style={{ borderTop: '1px solid var(--line)' }}>
              <select value={newCat.tipo} onChange={e => setNewCat({ ...newCat, tipo: e.target.value })} className="field w-auto">
                <option>Egreso</option><option>Ingreso</option>
              </select>
              <input value={newCat.name} onChange={e => setNewCat({ ...newCat, name: e.target.value })}
                placeholder="Nueva categoría (ej. Mascotas)" className="field flex-1 min-w-[160px]" />
              <button type="submit" className="btn btn-primary">+ Agregar</button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
