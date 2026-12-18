import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CATS, DEFAULT_METODOS, MESES, MSI_ALL, MSI_STATIC, SAMPLE_STATEMENT,
  advanceSubscriptionDate, buildDemoMovements, cleanConcept, fdate, fdt, isoDate,
  money, parseCSVStatement, parseIso, pctS, schedule, suggestCat, sum,
} from './utils/finance';
import { applyThemeToDom, getPalette } from './utils/themes';
import { callAppsScript, makeTxId } from './utils/api';
import { parsePDFStatement } from './utils/pdfStatement';
import { DashboardGeneral, DashboardMsi } from './components/Dashboards';
import ConfigTab from './components/ConfigTab';
import SubscriptionsTab from './components/SubscriptionsTab';

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

const ICON = {
  registrar: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  movimientos: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  general: '<path d="M3 20h18"/><rect x="5" y="11" width="3" height="7" rx="1"/><rect x="10.5" y="6" width="3" height="12" rx="1"/><rect x="16" y="13" width="3" height="5" rx="1"/>',
  msi: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>',
  conexion: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
};

const TABS = [
  { id: 'registrar', short: 'Registrar', long: 'Registrar' },
  { id: 'movimientos', short: 'Movim.', long: 'Movimientos' },
  { id: 'general', short: 'General', long: 'Dashboard General' },
  { id: 'msi', short: 'MSI', long: 'Dashboard MSI' },
  { id: 'conexion', short: 'Config.', long: 'Configuración' },
];

const origenBadge = o => o === 'Estado de cuenta'
  ? <span className="badge b-sand">Estado de cuenta</span>
  : o === 'Suscripción'
    ? <span className="badge b-ok">Suscripción</span>
    : o === 'Ticket'
      ? <span className="badge b-pri">Ticket</span>
      : <span className="badge b-neu">Manual</span>;

export default function App() {
  const appRef = useRef(null);
  const regFormRef = useRef(null);
  const ticketInputRef = useRef(null);

  const [config, setConfig] = useState(() => {
    try {
      const s = localStorage.getItem('pp_config_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return { scriptUrl: '', token: '', driveRoot: 'presupuestos_personales', driveTickets: 'tickets', quality: 70, pinEnabled: false, pin: '' };
  });

  const [themeState, setThemeState] = useState(() => {
    try {
      const s = localStorage.getItem('pp_theme_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return { id: 'principal', mode: 'dark', custom: { bg: '#524D36', surface: '#46412D', primary: '#85CED1', sand: '#D1C686', ok: '#C3D186', red: '#D18885' } };
  });

  const [unlocked, setUnlocked] = useState(() => !(config.pinEnabled && config.pin));
  const [pinAttempt, setPinAttempt] = useState('');

  const [tab, setTab] = useState('registrar');
  const [regSubTab, setRegSubTab] = useState('manual');
  const [categories, setCategories] = useState(() => {
    try {
      const s = localStorage.getItem('pp_cats_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return DEFAULT_CATS;
  });
  const [methods, setMethods] = useState(() => {
    try {
      const s = localStorage.getItem('pp_metodos_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return DEFAULT_METODOS;
  });
  const [movs, setMovs] = useState(() => buildDemoMovements());
  const [msiRowsCount, setMsiRowsCount] = useState(0);
  const [connStatus, setConnStatus] = useState({ connected: false, message: 'Usando datos de ejemplo locales. Configura la URL de Apps Script en Configuración.', sheetName: '', sheetId: '', sheetUrl: '' });
  const [busy, setBusy] = useState(false);

  const [toastState, setToastState] = useState({ msg: '', kind: 'ok', visible: false });
  const toastTimer = useRef(null);
  const [tip, setTip] = useState(null);

  // Registro rápido state
  const [tipo, setTipo] = useState('Egreso');
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(isoDate(TODAY));
  const [cat, setCat] = useState(DEFAULT_CATS.Egreso[0]);
  const [concepto, setConcepto] = useState('');
  const [pres, setPres] = useState('');
  const [metodo, setMetodo] = useState(methods[0]?.n || 'NU');
  const [pagoModo, setPagoModo] = useState('contado');
  const [mesesModo, setMesesModo] = useState('3');
  const [customMeses, setCustomMeses] = useState('9');
  const [ticketFile, setTicketFile] = useState(null); // { name, origKb, compKb, w, h, dataUrl }
  const [formErr, setFormErr] = useState({ monto: false, concepto: false });
  const [subscriptions, setSubscriptions] = useState(() => {
    try {
      const s = localStorage.getItem('pp_subs_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return [];
  });
  const [subRepeat, setSubRepeat] = useState(false);
  const [subFreq, setSubFreq] = useState('Mensual');
  const [pendingBatch, setPendingBatch] = useState(() => {
    try {
      const s = localStorage.getItem('pp_queue_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return [];
  });
  const [pendingEdits, setPendingEdits] = useState(() => {
    try {
      const s = localStorage.getItem('pp_edits_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return {};
  });
  const pendingEditsRef = useRef(pendingEdits);
  pendingEditsRef.current = pendingEdits;
  const savingLockRef = useRef(false);

  // Cola de guardado en segundo plano (0 ms de espera al registrar)
  const [bgQueue, setBgQueue] = useState(() => {
    try {
      const s = localStorage.getItem('pp_bg_queue_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return [];
  });
  const [bgSyncing, setBgSyncing] = useState(false);
  const [bgError, setBgError] = useState('');
  const bgQueueRef = useRef(bgQueue);
  bgQueueRef.current = bgQueue;
  const bgRunningRef = useRef(false);
  const bgPausedRef = useRef(false);

  // Estado de cuenta state (auto-guardado en localStorage para no perder ediciones si se recarga)
  const [savedImport] = useState(() => {
    try {
      const s = localStorage.getItem('pp_import_drafts_v1');
      if (s) return JSON.parse(s);
    } catch (_) {}
    return null;
  });
  const [impMetodo, setImpMetodo] = useState(savedImport?.impMetodo || 'NU');
  const [impFile, setImpFile] = useState(savedImport?.impFile || '');
  const [drafts, setDrafts] = useState(Array.isArray(savedImport?.drafts) ? savedImport.drafts : []);

  // Movimientos filters & modals
  const [mSearch, setMSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [fx, setFx] = useState({ anio: 'Todos', mes: 'Todos', tipo: 'Todos', cat: 'Todas', metodo: 'Todos', origen: 'Todos', orden: 'desc' });
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [ticketModal, setTicketModal] = useState(null); // { mov, dataUrl, loading, error }

  const palette = useMemo(() => getPalette(themeState), [themeState]);

  useEffect(() => {
    applyThemeToDom(appRef.current, themeState);
    try { localStorage.setItem('pp_theme_v1', JSON.stringify(themeState)); } catch (_) {}
  }, [themeState]);

  useEffect(() => {
    try { localStorage.setItem('pp_config_v1', JSON.stringify(config)); } catch (_) {}
  }, [config]);

  useEffect(() => {
    try { localStorage.setItem('pp_metodos_v1', JSON.stringify(methods)); } catch (_) {}
  }, [methods]);

  useEffect(() => {
    try { localStorage.setItem('pp_cats_v1', JSON.stringify(categories)); } catch (_) {}
  }, [categories]);

  useEffect(() => {
    try { localStorage.setItem('pp_subs_v1', JSON.stringify(subscriptions)); } catch (_) {}
  }, [subscriptions]);

  useEffect(() => {
    try { localStorage.setItem('pp_queue_v1', JSON.stringify(pendingBatch)); } catch (_) {}
  }, [pendingBatch]);

  useEffect(() => {
    try {
      if (drafts.length > 0) {
        localStorage.setItem('pp_import_drafts_v1', JSON.stringify({ impMetodo, impFile, drafts }));
      } else {
        localStorage.removeItem('pp_import_drafts_v1');
      }
    } catch (_) {}
  }, [drafts, impFile, impMetodo]);

  useEffect(() => {
    try {
      const keys = Object.keys(pendingEdits);
      if (keys.length > 0) localStorage.setItem('pp_edits_v1', JSON.stringify(pendingEdits));
      else localStorage.removeItem('pp_edits_v1');
    } catch (_) {}
  }, [pendingEdits]);

  useEffect(() => {
    try {
      if (bgQueue.length > 0) localStorage.setItem('pp_bg_queue_v1', JSON.stringify(bgQueue));
      else localStorage.removeItem('pp_bg_queue_v1');
    } catch (_) {}
  }, [bgQueue]);

  useEffect(() => {
    const onBeforeUnload = e => {
      if (
        busy || savingLockRef.current || bgSyncing || bgQueue.length > 0 ||
        drafts.length > 0 || pendingBatch.length > 0 || Object.keys(pendingEdits).length > 0
      ) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [busy, bgSyncing, bgQueue.length, drafts.length, pendingBatch.length, pendingEdits]);

  function toast(msg, kind = 'ok') {
    setToastState({ msg, kind, visible: true });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastState(s => ({ ...s, visible: false })), 3800);
  }

  function handleTip(e, text) {
    if (!e || !text) { setTip(null); return; }
    setTip({ text, x: e.clientX, y: e.clientY });
  }

  function applyRemoteData(data, editsOverride, bgOverride) {
    if (data.categories) setCategories(data.categories);
    if (data.methods?.length) setMethods(data.methods);
    if (data.movements) {
      const edMap = editsOverride !== undefined ? editsOverride : pendingEditsRef.current;
      const hasEd = edMap && Object.keys(edMap).length > 0;
      let nextMovs = hasEd ? data.movements.map(m => (edMap[m.id] ? { ...m, ...edMap[m.id] } : m)) : data.movements;
      const remainingBg = bgOverride !== undefined ? bgOverride : bgQueueRef.current;
      if (Array.isArray(remainingBg) && remainingBg.length > 0) {
        const bgOptimistic = remainingBg.map(q => ({
          ...q.movement,
          id: '⏳',
          _bgQid: q.qid,
          ticketUrl: q.ticketBase64 || '',
        })).reverse();
        nextMovs = [...bgOptimistic, ...nextMovs];
      }
      setMovs(nextMovs);
    }
    if (Array.isArray(data.subscriptions)) setSubscriptions(data.subscriptions);
    if (typeof data.msiRowsCount === 'number') setMsiRowsCount(data.msiRowsCount);
    if (data.sheetUrl || data.sheetName || data.sheetId) {
      setConnStatus(s => ({
        ...s,
        sheetName: data.sheetName || s.sheetName,
        sheetId: data.sheetId || s.sheetId,
        sheetUrl: data.sheetUrl || s.sheetUrl,
      }));
    }
  }

  async function syncFromSheet(urlOverride, tokenOverride) {
    const cfg = { ...config, scriptUrl: urlOverride ?? config.scriptUrl, token: tokenOverride ?? config.token };
    if (!cfg.scriptUrl) {
      toast('Pega primero la URL del Web App en Configuración', 'info');
      return;
    }
    setBusy(true);
    try {
      const data = await callAppsScript(cfg, { action: 'getData' });
      applyRemoteData(data);
      setConnStatus({
        connected: true,
        message: `Conectado · ${data.movements.length} movimientos sincronizados`,
        sheetName: data.sheetName || 'Google Sheet conectado',
        sheetId: data.sheetId || '',
        sheetUrl: data.sheetUrl || '',
      });
      toast('✓ Datos sincronizados desde Google Sheets');
    } catch (err) {
      setConnStatus(s => ({ ...s, connected: false, message: `Error: ${err.message}` }));
      toast(err.message, 'err');
    } finally {
      setBusy(false);
    }
  }

  async function testConnection(urlOverride, tokenOverride) {
    const cfg = { ...config, scriptUrl: urlOverride ?? config.scriptUrl, token: tokenOverride ?? config.token };
    if (!cfg.scriptUrl) return toast('Pega primero la URL del Web App de Apps Script', 'info');
    setBusy(true);
    try {
      const data = await callAppsScript(cfg, { action: 'ping' });
      setConnStatus({
        connected: true,
        message: `Conexión exitosa · ${data.sheetName} (${data.dbRows} movs, ${data.msiRows} MSI)`,
        sheetName: data.sheetName || '',
        sheetId: data.sheetId || '',
        sheetUrl: data.sheetUrl || '',
      });
      toast('✓ Conexión verificada');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      setBusy(false);
    }
  }

  // Cargar automáticamente al iniciar si ya hay URL guardada
  useEffect(() => {
    if (config.scriptUrl) {
      syncFromSheet();
    }
  }, []);

  // Mantener categoría válida al cambiar tipo
  useEffect(() => {
    const list = categories[tipo] || [];
    if (list.length && !list.includes(cat)) setCat(list[0]);
    if (tipo === 'Ingreso' && pagoModo === 'msi') setPagoModo('contado');
  }, [tipo, categories]);

  const activeMeses = pagoModo === 'msi' && tipo === 'Egreso'
    ? (mesesModo === 'otro' ? Math.max(2, Math.min(60, parseInt(customMeses, 10) || 2)) : Number(mesesModo))
    : 0;

  const msiPreviewList = useMemo(() => {
    if (!activeMeses) return [];
    return schedule({ fecha: fecha || isoDate(TODAY), metodo, meses: activeMeses, monto: parseFloat(monto) || 0 }, methods);
  }, [activeMeses, fecha, metodo, monto, methods]);

  // Flujo con Enter
  function handleFormKeyDown(e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); regFormRef.current?.requestSubmit(); return; }
    const t = e.target;
    const step = t.dataset.step;
    if (t.id === 'btnSave' || step === undefined) return;
    e.preventDefault();
    const nextStep = Number(step) + 1;
    const form = regFormRef.current;
    for (let s = nextStep; s <= 10; s++) {
      const els = [...form.querySelectorAll(`[data-step="${s}"]`)].filter(el => el.offsetWidth || el.offsetHeight);
      if (!els.length) continue;
      const target = els.find(x => x.getAttribute('aria-checked') === 'true') || els[0];
      target.focus();
      if (target.tagName === 'INPUT' && target.type !== 'date') { try { target.select(); } catch (_) {} }
      return;
    }
    form.querySelector('#btnSave')?.focus();
  }

  function handleTicketSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/jpeg', (config.quality || 70) / 100);
      setTicketFile({
        name: file.name,
        origKb: Math.round(file.size / 1024),
        compKb: Math.round((dataUrl.length * 3) / 4 / 1024),
        w: c.width,
        h: c.height,
        dataUrl,
      });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => toast('No se pudo leer la imagen', 'err');
    img.src = url;
  }

  function buildDraftFromForm() {
    const valMonto = parseFloat(monto);
    const valConcepto = concepto.trim();
    const b1 = !(valMonto > 0), b2 = !valConcepto;
    setFormErr({ monto: b1, concepto: b2 });
    if (b1 || b2) return null;
    return {
      _qid: makeTxId(),
      fecha: fecha || isoDate(TODAY),
      tipo,
      cat,
      concepto: valConcepto,
      pres: parseFloat(pres) || valMonto,
      monto: valMonto,
      meses: activeMeses,
      metodo,
      origen: ticketFile ? 'Ticket' : 'Manual',
      ticketBase64: ticketFile?.dataUrl || '',
      ticketName: ticketFile?.name || '',
    };
  }

  function clearRegForm() {
    setMonto(''); setConcepto(''); setPres(''); setTicketFile(null);
    if (ticketInputRef.current) ticketInputRef.current.value = '';
    setPagoModo('contado'); setFecha(isoDate(TODAY)); setSubRepeat(false);
  }

  function handleAddToQueue() {
    const item = buildDraftFromForm();
    if (!item) return;
    setPendingBatch(q => [...q, item]);
    clearRegForm();
    toast(`+ "${item.concepto}" agregado a la lista (${pendingBatch.length + 1})`, 'info');
  }

  async function handleSaveQueue() {
    if (!pendingBatch.length || savingLockRef.current) return;
    savingLockRef.current = true;
    const txId = makeTxId();
    const payload = pendingBatch.map(({ _qid, ticketName, ...rest }) => rest);

    if (config.scriptUrl) {
      setBusy(true);
      try {
        const res = await callAppsScript(config, {
          action: 'importBatch',
          clientTxId: txId,
          movements: payload,
          driveConfig: { root: config.driveRoot, tickets: config.driveTickets },
        });
        applyRemoteData(res);
        setPendingBatch([]);
        toast(`✓ ${payload.length} movimientos guardados en Google Sheets`);
      } catch (err) {
        toast(`Error al guardar lote (tu lista sigue intacta): ${err.message}`, 'err');
      } finally {
        setBusy(false);
        savingLockRef.current = false;
      }
    } else {
      const merged = [...movs, ...payload.map((p, idx) => ({ ...p, _s: Date.now() + idx, ticketUrl: p.ticketBase64 || '' }))]
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map((m, i) => ({ ...m, id: 'MOV-' + (i + 1) }))
        .reverse();
      setMovs(merged);
      setPendingBatch([]);
      savingLockRef.current = false;
      toast(`✓ ${payload.length} movimientos guardados localmente`);
    }
  }

  async function processBgQueue() {
    if (bgRunningRef.current || bgPausedRef.current || !config.scriptUrl) return;
    const batch = [...bgQueueRef.current];
    if (!batch.length) return;
    bgRunningRef.current = true;
    setBgSyncing(true);
    setBgError('');
    try {
      let res;
      if (batch.length === 1) {
        const job = batch[0];
        res = await callAppsScript(config, {
          action: 'saveMovement',
          clientTxId: job.qid,
          movement: job.movement,
          ticketBase64: job.ticketBase64 || '',
          driveConfig: job.driveConfig || { root: config.driveRoot, tickets: config.driveTickets },
        });
      } else {
        res = await callAppsScript(config, {
          action: 'importBatch',
          clientTxId: batch.map(j => j.qid).join('_').slice(0, 120),
          movements: batch.map(j => ({ ...j.movement, ticketBase64: j.ticketBase64 || '' })),
          driveConfig: batch[0].driveConfig || { root: config.driveRoot, tickets: config.driveTickets },
        });
      }

      // Procesar suscripciones ligadas si las hubiera
      for (const job of batch) {
        if (job.subscription) {
          const subRes = await callAppsScript(config, {
            action: 'saveSubscription',
            clientTxId: 'sub_' + job.qid,
            subscription: job.subscription,
          });
          if (subRes && Array.isArray(subRes.subscriptions)) {
            res = { ...res, subscriptions: subRes.subscriptions };
          }
        }
      }

      const doneIds = new Set(batch.map(j => j.qid));
      const remaining = bgQueueRef.current.filter(j => !doneIds.has(j.qid));
      bgQueueRef.current = remaining;
      setBgQueue(remaining);
      applyRemoteData(res, undefined, remaining);

      if (remaining.length === 0) {
        toast(`✓ ${batch.length === 1 ? (res.id || 'Movimiento') + ' guardado' : batch.length + ' movimientos guardados'} en Google Sheets`);
      }
    } catch (err) {
      bgPausedRef.current = true;
      setBgError(err.message || 'Error de conexión');
      toast(`Guardado en espera (${bgQueueRef.current.length}): ${err.message}`, 'err');
    } finally {
      bgRunningRef.current = false;
      setBgSyncing(false);
    }
  }

  useEffect(() => {
    if (bgQueue.length > 0 && config.scriptUrl && !bgRunningRef.current && !bgPausedRef.current) {
      processBgQueue();
    }
  }, [bgQueue, config.scriptUrl]);

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    const item = buildDraftFromForm();
    if (!item) return;
    const { _qid, ticketName, ticketBase64, ...newMov } = item;

    const subPayload = subRepeat && newMov.meses === 0
      ? {
          activa: true,
          tipo: newMov.tipo,
          cat: newMov.cat,
          concepto: newMov.concepto,
          pres: newMov.pres,
          monto: newMov.monto,
          metodo: newMov.metodo,
          frecuencia: subFreq,
          proximoCobro: advanceSubscriptionDate(newMov.fecha, subFreq, parseIso(newMov.fecha).getDate()),
          ultimoRegistro: newMov.fecha,
          diaAncla: parseIso(newMov.fecha).getDate(),
        }
      : null;

    if (config.scriptUrl) {
      // Guardado instantáneo en pantalla + envío automático en segundo plano
      const optimistic = { ...newMov, id: '⏳', _bgQid: _qid, ticketUrl: ticketBase64 || '' };
      setMovs(prev => [optimistic, ...prev]);
      clearRegForm();
      bgPausedRef.current = false;
      setBgError('');
      setBgQueue(prev => [
        ...prev,
        {
          qid: _qid,
          movement: newMov,
          ticketBase64: ticketBase64 || '',
          driveConfig: { root: config.driveRoot, tickets: config.driveTickets },
          subscription: subPayload,
        },
      ]);
      toast(`✓ Guardado (sincronizando en segundo plano…)`, 'info');
    } else {
      const next = [...movs, { ...newMov, _s: Date.now(), ticketUrl: ticketBase64 || '' }]
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map((m, i) => ({ ...m, id: 'MOV-' + (i + 1) }))
        .reverse();
      setMovs(next);
      if (subPayload) {
        await handleSaveSubscription(subPayload, true);
      }
      toast(`✓ Guardado en modo local${newMov.meses ? ` · ${newMov.meses} MSI` : subRepeat ? ` · Suscripción ${subFreq}` : ''}`);
      clearRegForm();
    }
  }

  // Estado de cuenta
  function startStatementReview(rows, fname) {
    setImpFile(fname);
    const created = rows.map(([f, desc, amt, detectedMsi = 0], i) => {
      const pago = amt < 0 && /pago|abono|gracias|pymt/i.test(desc);
      const t = amt < 0 ? 'Ingreso' : 'Egreso';
      const m = Math.abs(amt);
      const mm = desc.match(/\b(\d{1,2})\s*MSI\b|\bMSI\s*(\d{1,2})\b/i);
      const msi = detectedMsi > 0 ? detectedMsi : (mm ? +(mm[1] || mm[2]) : 0);
      const dup = movs.find(x => x.fecha === f && Math.abs(x.monto - m) < 0.01);
      return {
        i, fecha: f, desc, concepto: cleanConcept(desc, movs), tipo: t,
        cat: t === 'Ingreso' ? 'Otros' : suggestCat(desc, movs),
        monto: m, meses: MSI_ALL.includes(msi) ? msi : 0, msiDetect: msi,
        metodo: impMetodo, pago, dup: dup?.id || null, inc: !pago && !dup,
      };
    });
    setDrafts(created);
  }

  async function handleImportSave() {
    const sel = drafts.filter(d => d.inc && d.monto > 0);
    if (!sel.length || savingLockRef.current) return;
    savingLockRef.current = true;
    const payload = sel.map(d => ({
      fecha: d.fecha, tipo: d.tipo, cat: d.cat, concepto: d.concepto,
      pres: d.monto, monto: d.monto, meses: d.tipo === 'Egreso' ? d.meses : 0,
      metodo: d.metodo, origen: 'Estado de cuenta',
    }));

    if (config.scriptUrl) {
      setBusy(true);
      try {
        const res = await callAppsScript(config, { action: 'importBatch', clientTxId: makeTxId(), movements: payload });
        applyRemoteData(res);
        toast(`✓ ${sel.length} movimientos importados a Google Sheets`);
      } catch (err) {
        toast(`Error al importar: ${err.message}`, 'err');
        setBusy(false);
        savingLockRef.current = false;
        return;
      } finally {
        setBusy(false);
        savingLockRef.current = false;
      }
    } else {
      const merged = [...movs, ...payload.map((p, idx) => ({ ...p, _s: Date.now() + idx, ticketUrl: '' }))]
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map((m, i) => ({ ...m, id: 'MOV-' + (i + 1) }))
        .reverse();
      setMovs(merged);
      savingLockRef.current = false;
      toast(`✓ ${sel.length} movimientos importados (modo local)`);
    }
    setDrafts([]); setImpFile('');
    setFx(f => ({ ...f, origen: 'Estado de cuenta' }));
    setTab('movimientos');
  }

  // Movimientos filtrados
  const yearsList = useMemo(() => [...new Set(movs.map(m => +m.fecha.slice(0, 4)))].sort(), [movs]);
  const filteredMovs = useMemo(() => {
    const q = mSearch.trim().toLowerCase();
    let list = movs.filter(x => {
      const d = parseIso(x.fecha);
      return (fx.anio === 'Todos' || d.getFullYear() === +fx.anio)
        && (fx.mes === 'Todos' || d.getMonth() === +fx.mes)
        && (fx.tipo === 'Todos' || x.tipo === fx.tipo)
        && (fx.cat === 'Todas' || x.cat === fx.cat)
        && (fx.metodo === 'Todos' || x.metodo === fx.metodo)
        && (fx.origen === 'Todos' || x.origen === fx.origen)
        && (!q || [x.id, x.concepto, x.cat].join(' ').toLowerCase().includes(q));
    });
    if (fx.orden === 'asc') list = [...list].reverse();
    if (fx.orden === 'monto') list = [...list].sort((a, b) => b.monto - a.monto);
    return list;
  }, [movs, mSearch, fx]);

  const activeFilterCount = [fx.anio !== 'Todos', fx.mes !== 'Todos', fx.tipo !== 'Todos', fx.cat !== 'Todas', fx.metodo !== 'Todos', fx.origen !== 'Todos'].filter(Boolean).length;

  function handleSaveEdit(e) {
    e.preventDefault();
    if (!editing || savingLockRef.current) return;
    if (!movs.some(m => m.id === editing.id)) {
      toast(`No se encontró ${editing.id} en la tabla actual (no se duplicó).`, 'err');
      return;
    }
    const updated = {
      ...editing,
      meses: editing.tipo === 'Ingreso' ? 0 : Number(editing.meses) || 0,
      pres: Number(editing.pres) || 0,
      monto: Number(editing.monto) || 0,
    };
    // Actualización local inmediata sin renumerar IDs para poder editar varios seguidos sin perder el ID real del Sheet
    setMovs(prev => prev.map(m => (m.id === updated.id ? updated : m)));
    const nextEdits = { ...pendingEdits, [updated.id]: updated };
    setPendingEdits(nextEdits);
    setEditing(null);
    const n = Object.keys(nextEdits).length;
    toast(`✓ Cambio agregado (${n} ${n === 1 ? 'edición por guardar' : 'ediciones por guardar'})`, 'info');
  }

  async function handleFlushEdits() {
    const list = Object.values(pendingEdits);
    if (!list.length || savingLockRef.current) return;
    if (bgQueueRef.current.length > 0 || bgRunningRef.current) {
      toast('Espera un segundo a que termine el guardado en segundo plano.', 'info');
      return;
    }
    if (config.scriptUrl) {
      savingLockRef.current = true;
      setBusy(true);
      try {
        const res = await callAppsScript(config, {
          action: 'batchUpdateMovements',
          clientTxId: makeTxId(),
          edits: list,
        });
        setPendingEdits({});
        applyRemoteData(res, {});
        toast(`✓ ${list.length} ${list.length === 1 ? 'cambio guardado' : 'cambios guardados'} en Google Sheets`);
      } catch (err) {
        toast(`No se pudieron guardar los cambios: ${err.message}`, 'err');
      } finally {
        setBusy(false);
        savingLockRef.current = false;
      }
    } else {
      const next = [...movs]
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map((m, i) => ({ ...m, id: 'MOV-' + (i + 1) }))
        .reverse();
      setMovs(next);
      setPendingEdits({});
      toast(`✓ ${list.length} ${list.length === 1 ? 'cambio guardado' : 'cambios guardados'} (modo local)`);
    }
  }

  function handleDiscardEdits() {
    setPendingEdits({});
    if (config.scriptUrl) {
      syncFromSheet();
    }
    toast('Cambios pendientes descartados', 'info');
  }

  // Suscripciones recurrentes
  async function handleSaveSubscription(sub, silent = false) {
    if (config.scriptUrl) {
      setBusy(true);
      try {
        const res = await callAppsScript(config, {
          action: 'saveSubscription',
          clientTxId: makeTxId(),
          subscription: sub,
        });
        applyRemoteData(res);
        if (!silent) toast(`✓ Suscripción ${res.id || sub.id || ''} guardada`);
        return true;
      } catch (err) {
        toast(`Error al guardar suscripción: ${err.message}`, 'err');
        return false;
      } finally {
        setBusy(false);
      }
    }
    setSubscriptions(prev => {
      if (sub.id) return prev.map(x => (x.id === sub.id ? { ...x, ...sub } : x));
      const maxN = prev.reduce((mx, x) => {
        const m = String(x.id).match(/^SUB-(\d+)$/i);
        return m ? Math.max(mx, Number(m[1])) : mx;
      }, 0);
      return [...prev, { ...sub, id: 'SUB-' + (maxN + 1) }];
    });
    if (!silent) toast('✓ Suscripción guardada (modo local)');
    return true;
  }

  async function handleDeleteSubscription(id) {
    if (config.scriptUrl) {
      setBusy(true);
      try {
        const res = await callAppsScript(config, {
          action: 'deleteSubscription',
          clientTxId: makeTxId(),
          id,
        });
        applyRemoteData(res);
        toast(`✓ Suscripción ${id} eliminada`);
      } catch (err) {
        toast(`Error al eliminar suscripción: ${err.message}`, 'err');
      } finally {
        setBusy(false);
      }
      return;
    }
    setSubscriptions(prev => prev.filter(x => x.id !== id));
    toast(`✓ Suscripción ${id} eliminada (modo local)`);
  }

  async function handleToggleSubscription(sub) {
    return handleSaveSubscription({ ...sub, activa: !sub.activa });
  }

  async function handleRunSubscriptions() {
    if (config.scriptUrl) {
      setBusy(true);
      try {
        const res = await callAppsScript(config, {
          action: 'runSubscriptions',
          clientTxId: makeTxId(),
        });
        applyRemoteData(res);
        toast(res.generated > 0
          ? `✓ Se registraron ${res.generated} cobro(s) de suscripciones`
          : 'Al día: no había cobros vencidos pendientes', 'info');
      } catch (err) {
        toast(`Error al procesar suscripciones: ${err.message}`, 'err');
      } finally {
        setBusy(false);
      }
      return;
    }
    const todayIso = isoDate(TODAY);
    let generated = 0;
    const newMovs = [];
    const nextSubs = subscriptions.map(sub => {
      if (!sub.activa || !sub.proximoCobro || sub.monto <= 0) return sub;
      let nextIso = sub.proximoCobro;
      let ultimo = sub.ultimoRegistro || '';
      let guard = 0;
      while (nextIso && nextIso <= todayIso && guard < 52) {
        guard++;
        if (!ultimo || nextIso > ultimo) {
          newMovs.push({
            _s: Date.now() + generated,
            fecha: nextIso,
            tipo: sub.tipo || 'Egreso',
            cat: sub.cat || 'Servicios',
            concepto: sub.concepto,
            pres: sub.pres || sub.monto,
            monto: sub.monto,
            meses: 0,
            metodo: sub.metodo || 'NU',
            ticketUrl: '',
            origen: 'Suscripción',
          });
          ultimo = nextIso;
          generated++;
        }
        nextIso = advanceSubscriptionDate(nextIso, sub.frecuencia, sub.diaAncla);
      }
      return { ...sub, proximoCobro: nextIso, ultimoRegistro: ultimo };
    });
    if (generated > 0) {
      const merged = [...movs, ...newMovs]
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map((m, i) => ({ ...m, id: 'MOV-' + (i + 1) }))
        .reverse();
      setMovs(merged);
      setSubscriptions(nextSubs);
      toast(`✓ ${generated} cobro(s) de suscripciones registrados (modo local)`);
    } else {
      toast('Al día: no había cobros vencidos pendientes', 'info');
    }
  }

  async function handleInstallSubscriptionTrigger() {
    if (!config.scriptUrl) return;
    setBusy(true);
    try {
      const res = await callAppsScript(config, { action: 'installSubscriptionTrigger' });
      if (res.triggerInstalled) {
        toast('✓ Activador diario configurado (corre todos los días a las 7 AM)');
      } else {
        toast('Ejecuta "setupSubscriptionTrigger" una vez en Apps Script para autorizar el activador diario.', 'info');
      }
    } catch (err) {
      toast(`Para activarlo automáticamente, ejecuta "setupSubscriptionTrigger" una vez en Apps Script (${err.message})`, 'info');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteEdit() {
    if (!editing || savingLockRef.current) return;
    if (bgQueueRef.current.length > 0 || bgRunningRef.current) {
      toast('Espera un segundo a que termine el guardado en segundo plano.', 'info');
      return;
    }
    if (!confirmDel) { setConfirmDel(true); return; }
    const id = editing.id;
    const otherEdits = Object.keys(pendingEdits).filter(k => k !== id);
    if (otherEdits.length > 0) {
      toast('Primero guarda o descarta tus ediciones pendientes antes de eliminar.', 'err');
      return;
    }
    if (pendingEdits[id]) {
      setPendingEdits({});
    }
    const snapshot = movs;
    // Eliminación optimista inmediata
    const optimistic = movs.filter(m => m.id !== id)
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((m, i) => ({ ...m, id: 'MOV-' + (i + 1) }))
      .reverse();
    setMovs(optimistic);
    setEditing(null);
    setConfirmDel(false);

    if (config.scriptUrl) {
      savingLockRef.current = true;
      setBusy(true);
      try {
        const res = await callAppsScript(config, { action: 'deleteMovement', clientTxId: makeTxId(), id });
        applyRemoteData(res);
        toast(`${id} eliminado · IDs recalculados`, 'info');
      } catch (err) {
        setMovs(snapshot);
        toast(`No se pudo eliminar: ${err.message}`, 'err');
      } finally {
        setBusy(false);
        savingLockRef.current = false;
      }
    } else {
      toast(`${id} eliminado`, 'info');
    }
  }

  async function openTicketViewer(m) {
    if (!m.ticketUrl) return;
    if (m.ticketUrl.startsWith('data:')) {
      setTicketModal({ mov: m, dataUrl: m.ticketUrl, loading: false });
      return;
    }
    if (config.scriptUrl) {
      setTicketModal({ mov: m, dataUrl: '', loading: true });
      try {
        const res = await callAppsScript(config, { action: 'getTicket', url: m.ticketUrl });
        setTicketModal({ mov: m, dataUrl: res.dataUrl, loading: false });
      } catch (err) {
        setTicketModal({ mov: m, dataUrl: '', loading: false, error: err.message });
      }
    } else {
      setTicketModal({ mov: m, dataUrl: '', loading: false });
    }
  }

  async function handleSaveMethods(newMethods) {
    setMethods(newMethods);
    if (!newMethods.some(m => m.n === metodo)) setMetodo(newMethods[0]?.n || 'NU');
    if (config.scriptUrl) {
      setBusy(true);
      try {
        const res = await callAppsScript(config, { action: 'saveMethods', methods: newMethods });
        applyRemoteData(res);
        toast('✓ Bancos y colores guardados en Google Sheets');
      } catch (err) {
        toast(`Error al guardar bancos: ${err.message}`, 'err');
      } finally {
        setBusy(false);
      }
    } else {
      toast('✓ Bancos guardados localmente');
    }
  }

  async function handleSaveCategories(newCats, renames = []) {
    setCategories(newCats);
    if (renames.length > 0) {
      setMovs(prev => prev.map(m => {
        const hit = renames.find(r => r.tipo === m.tipo && r.from === m.cat);
        return hit ? { ...m, cat: hit.to } : m;
      }));
    }
    if (config.scriptUrl) {
      setBusy(true);
      try {
        const res = await callAppsScript(config, { action: 'saveCategories', categories: newCats, renames });
        applyRemoteData(res);
        toast(renames.length ? '✓ Categorías y registros actualizados en cascada' : '✓ Categorías guardadas en Google Sheets');
      } catch (err) {
        toast(`Error al guardar categorías: ${err.message}`, 'err');
      } finally {
        setBusy(false);
      }
    } else {
      toast(renames.length ? '✓ Categorías y registros actualizados localmente' : '✓ Categorías guardadas localmente');
    }
  }

  function exportCsv() {
    const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Indice','Fecha','Tipo','Categoria','Concepto','Presupuesto','Monto','Num_meses','Metodo_pago','Ticket_URL','Origen'];
    const rows = movs.map(m => [m.id, m.fecha, m.tipo, m.cat, m.concepto, m.pres, m.monto, m.meses, m.metodo, m.ticketUrl || '', m.origen].map(escCsv).join(','));
    const blob = new Blob(['\ufeff' + [head.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `presupuestos_respaldo_${isoDate(TODAY)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('✓ Respaldo CSV descargado');
  }

  // Resumen del mes actual en sidebar de Registrar
  const curMonthStats = useMemo(() => {
    const y = TODAY.getFullYear(), mo = TODAY.getMonth();
    const M = movs.filter(m => { const d = parseIso(m.fecha); return d.getFullYear() === y && d.getMonth() === mo; });
    const i = sum(M.filter(m => m.tipo === 'Ingreso'), m => m.monto);
    const e = sum(M.filter(m => m.tipo === 'Egreso'), m => m.monto);
    return { title: `${MESES[mo]} ${y}`, i, e, bal: i - e };
  }, [movs]);

  if (!unlocked) {
    return (
      <div ref={appRef} className="app flex items-center justify-center p-4">
        <form onSubmit={e => {
          e.preventDefault();
          if (pinAttempt === config.pin) { setUnlocked(true); setPinAttempt(''); }
          else toast('PIN incorrecto', 'err');
        }} className="card p-6 w-full max-w-xs space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl mx-auto grid place-items-center font-bold text-xl" style={{ background: 'var(--primary)', color: 'var(--on-primary)' }}>$</div>
          <h1 className="font-semibold text-lg">Presupuestos Personales</h1>
          <p className="text-xs muted">Ingresa tu PIN para continuar</p>
          <input type="password" inputMode="numeric" maxLength={6} value={pinAttempt} autoFocus
            onChange={e => setPinAttempt(e.target.value)} placeholder="PIN" className="field num text-center text-xl tracking-widest" />
          <button type="submit" className="btn btn-primary w-full">Entrar</button>
        </form>
      </div>
    );
  }

  const currentTabObj = TABS.find(t => t.id === tab);

  return (
    <div ref={appRef} className="app antialiased">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn-primary btn">Saltar al contenido</a>

      <div className="md:flex">
        {/* Sidebar escritorio */}
        <aside className="hidden md:flex md:flex-col w-60 shrink-0 sticky top-0 self-start h-screen p-4 gap-1" style={{ background: 'var(--bar)', borderRight: '1px solid var(--line)' }}>
          <div className="flex items-center gap-3 px-2 pb-5">
            <div className="w-10 h-10 rounded-xl grid place-items-center font-bold text-lg" style={{ background: 'var(--primary)', color: 'var(--on-primary)' }} aria-hidden="true">$</div>
            <div><p className="font-semibold leading-tight">Presupuestos</p><p className="text-xs muted">Personales</p></div>
          </div>
          <nav aria-label="Navegación principal" className="flex flex-col gap-1">
            {TABS.map(t => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className="nav-item flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-left">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: ICON[t.id] }} />
                {t.long}
              </button>
            ))}
          </nav>
          <div className="mt-auto card p-3 text-xs muted">
            {connStatus.connected ? '✓ Conectado a Google Sheets' : 'Modo local · configura tu Sheet en Configuración'}
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          {/* Barra superior sólida */}
          <header className="sticky top-0 z-30 px-4 md:px-8 py-3 flex items-center justify-between gap-3" style={{ background: 'var(--bar)', borderBottom: '1px solid var(--line)' }}>
            <div className="min-w-0">
              <p className="text-xs muted md:hidden">Presupuestos Personales</p>
              <h1 className="text-lg md:text-xl font-semibold truncate">{currentTabObj?.long}</h1>
            </div>
            <div className="flex items-center gap-2">
              {bgQueue.length > 0 && (
                <button type="button"
                  onClick={() => { if (bgError) { bgPausedRef.current = false; setBgError(''); processBgQueue(); } }}
                  title={bgError || 'Guardando movimientos pendientes en segundo plano (no recargues)'}
                  className={`badge min-h-[28px] px-2.5 ${bgError ? 'b-neg cursor-pointer' : 'b-sand'}`}>
                  {bgError ? `⚠ ${bgQueue.length} pendiente(s) · Reintentar` : `⏳ Guardando (${bgQueue.length})…`}
                </button>
              )}
              <button type="button" onClick={() => setTab('conexion')} title={connStatus.message}
                aria-label={`Estado de conexión: ${busy ? 'Sincronizando' : connStatus.connected ? 'Conectado a Google Sheets' : 'Modo local'}. Abrir configuración`}
                className={`badge cursor-pointer min-h-[28px] px-2.5 ${busy ? 'b-sand' : connStatus.connected ? 'b-ok' : 'b-sand'}`}>
                <i className={`w-2 h-2 rounded-full inline-block ${busy ? 'animate-pulse' : ''}`}
                  style={{ background: busy ? 'var(--sand)' : connStatus.connected ? 'var(--ok)' : 'var(--red)' }} aria-hidden="true" />
                <span>{busy ? 'Sincronizando…' : connStatus.connected ? 'Conectado' : 'Modo local'}</span>
              </button>
              <span className="badge b-pri hidden sm:inline-flex">Hoy · {fdt(TODAY)}</span>
            </div>
          </header>

          <main id="main" tabIndex={-1} className="pb-28 md:pb-10 px-4 md:px-8 py-5">
            {/* ============ REGISTRAR ============ */}
            {tab === 'registrar' && (
              <div>
                <div role="tablist" aria-label="Forma de registro" className="flex gap-1 p-1 rounded-xl mb-5 max-w-xl" style={{ background: 'var(--surface-2)' }}>
                  <button role="tab" aria-selected={regSubTab === 'manual'} onClick={() => setRegSubTab('manual')} className="tabbtn flex-1">Registro rápido</button>
                  <button role="tab" aria-selected={regSubTab === 'import'} onClick={() => setRegSubTab('import')} className="tabbtn flex-1">Estado de cuenta</button>
                  <button role="tab" aria-selected={regSubTab === 'subs'} onClick={() => setRegSubTab('subs')} className="tabbtn flex-1">
                    Suscripciones {subscriptions.filter(s => s.activa).length > 0 ? `(${subscriptions.filter(s => s.activa).length})` : ''}
                  </button>
                </div>

                {regSubTab === 'subs' ? (
                  <SubscriptionsTab
                    subscriptions={subscriptions}
                    categories={categories}
                    methods={methods}
                    busy={busy}
                    hasScript={Boolean(config.scriptUrl)}
                    onSaveSubscription={handleSaveSubscription}
                    onDeleteSubscription={handleDeleteSubscription}
                    onToggleSubscription={handleToggleSubscription}
                    onRunSubscriptions={handleRunSubscriptions}
                    onInstallTrigger={handleInstallSubscriptionTrigger}
                  />
                ) : regSubTab === 'manual' ? (
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
                    <form ref={regFormRef} onSubmit={handleRegisterSubmit} onKeyDown={handleFormKeyDown} className="space-y-5 min-w-0 w-full max-w-2xl" noValidate>
                      <div role="radiogroup" aria-label="Tipo de movimiento" className="grid grid-cols-2 gap-1 p-1 rounded-xl" style={{ background: 'var(--surface-2)' }}>
                        {['Egreso', 'Ingreso'].map(t => (
                          <button key={t} type="button" role="radio" data-value={t} data-step="0" aria-checked={tipo === t}
                            onClick={() => setTipo(t)} className="seg">
                            {t === 'Egreso' ? '− Egreso' : '+ Ingreso'}
                          </button>
                        ))}
                      </div>

                      <div className="card p-4 text-center">
                        <label htmlFor="fMonto" className="text-sm muted">Monto</label>
                        <div className="flex items-center justify-center gap-1 mt-1">
                          <span className="text-3xl font-semibold muted" aria-hidden="true">$</span>
                          <input id="fMonto" data-step="1" type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00"
                            value={monto} onChange={e => { setMonto(e.target.value); setFormErr(f => ({ ...f, monto: false })); }}
                            aria-invalid={formErr.monto} className="no-spin num w-full max-w-[260px] bg-transparent text-4xl font-semibold text-center rounded-lg" style={{ color: 'var(--text)' }} />
                        </div>
                        {formErr.monto && <p className="text-sm t-neg mt-1" role="alert">Escribe un monto mayor a 0.</p>}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="fFecha" className="block text-sm mb-1.5">Fecha</label>
                          <div className="flex gap-2">
                            <input id="fFecha" data-step="2" type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="field flex-1 min-w-0" />
                            <button type="button" onClick={() => setFecha(isoDate(TODAY))} className="btn">Hoy</button>
                          </div>
                          {fecha !== isoDate(TODAY) && (
                            <p className="text-xs t-warn mt-1">Fecha distinta · volverá a hoy después de guardar</p>
                          )}
                        </div>
                        <div>
                          <label htmlFor="fCat" className="block text-sm mb-1.5">Categoría</label>
                          <select id="fCat" data-step="3" value={cat} onChange={e => setCat(e.target.value)} className="field">
                            {(categories[tipo] || []).map(c => <option key={c}>{c}</option>)}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label htmlFor="fConcepto" className="block text-sm mb-1.5">Concepto</label>
                          <input id="fConcepto" data-step="4" list="conceptList" value={concepto}
                            onChange={e => { setConcepto(e.target.value); setFormErr(f => ({ ...f, concepto: false })); }}
                            placeholder="Ej. Uber, Farmacia, Steam…" aria-invalid={formErr.concepto} className="field" autoComplete="off" />
                          <datalist id="conceptList">
                            {[...new Set(movs.filter(m => m.tipo === tipo).map(m => m.concepto))].map(c => <option key={c} value={c} />)}
                          </datalist>
                          {formErr.concepto && <p className="text-xs t-neg mt-1" role="alert">Escribe un concepto.</p>}
                        </div>
                        <div className="sm:col-span-2">
                          <label htmlFor="fPres" className="block text-sm mb-1.5">Presupuesto</label>
                          <div className="flex gap-2">
                            <input id="fPres" data-step="5" type="number" inputMode="decimal" step="0.01" min="0"
                              value={pres} onChange={e => setPres(e.target.value)} placeholder="Igual al monto si lo dejas vacío" className="field num flex-1 min-w-0" />
                            <button type="button" onClick={() => setPres(monto)} className="btn">= Monto</button>
                          </div>
                        </div>
                      </div>

                      <div>
                        <p className="text-sm mb-2">Método de pago</p>
                        <div role="radiogroup" aria-label="Método de pago" className="flex flex-wrap gap-2">
                          {methods.map(m => (
                            <button key={m.n} type="button" role="radio" data-step="6" aria-checked={metodo === m.n}
                              onClick={() => setMetodo(m.n)} className="chip">{m.n}</button>
                          ))}
                        </div>
                      </div>

                      {tipo === 'Egreso' && (
                        <div className="card p-4 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium">Forma de pago</p>
                              <p className="text-xs muted">Las compras a meses generan sus mensualidades según el día de corte</p>
                            </div>
                            <div role="radiogroup" aria-label="Forma de pago" className="grid grid-cols-2 gap-1 p-1 rounded-full w-full sm:w-auto" style={{ background: 'var(--surface-2)' }}>
                              {[['contado', 'De contado'], ['msi', 'A meses (MSI)']].map(([v, lbl]) => (
                                <button key={v} type="button" role="radio" data-step="7" aria-checked={pagoModo === v}
                                  onClick={() => setPagoModo(v)} className="chip">{lbl}</button>
                              ))}
                            </div>
                          </div>
                          {pagoModo === 'msi' && (
                            <div className="space-y-3">
                              <p className="text-sm">Número de meses</p>
                              <div role="radiogroup" aria-label="Número de meses" className="flex flex-wrap gap-2">
                                {MSI_STATIC.map(n => (
                                  <button key={n} type="button" role="radio" data-step="8" aria-checked={mesesModo === String(n)}
                                    onClick={() => setMesesModo(String(n))} className="chip">{n} meses</button>
                                ))}
                                <button type="button" role="radio" data-step="8" aria-checked={mesesModo === 'otro'}
                                  onClick={() => setMesesModo('otro')} className="chip">Otro</button>
                              </div>
                              {mesesModo === 'otro' && (
                                <div className="flex items-center gap-3">
                                  <label htmlFor="fMesesCustom" className="text-sm muted whitespace-nowrap">Meses personalizados</label>
                                  <input id="fMesesCustom" data-step="8" type="number" inputMode="numeric" min={2} max={60}
                                    value={customMeses} onChange={e => setCustomMeses(e.target.value)} className="field num w-28" />
                                </div>
                              )}
                              {msiPreviewList.length > 0 && (
                                <div className="rounded-xl p-3 text-sm space-y-1" style={{ background: 'rgba(133,206,209,.12)', border: '1px solid rgba(133,206,209,.4)' }}>
                                  <div className="flex justify-between gap-3"><span className="muted">Cuota mensual</span><strong className="num t-pri">{money((parseFloat(monto) || 0) / activeMeses)}</strong></div>
                                  <div className="flex justify-between gap-3"><span className="muted">Primer pago</span><strong>{fdt(msiPreviewList[0].fecha)}</strong></div>
                                  <div className="flex justify-between gap-3"><span className="muted">Último pago</span><strong>{fdt(msiPreviewList[msiPreviewList.length - 1].fecha)}</strong></div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {pagoModo === 'contado' && (
                        <div className="card p-3.5 flex flex-wrap items-center justify-between gap-3">
                          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                            <input type="checkbox" checked={subRepeat} onChange={e => setSubRepeat(e.target.checked)} className="w-5 h-5" />
                            <span>Repetir automáticamente como suscripción</span>
                          </label>
                          {subRepeat && (
                            <select value={subFreq} onChange={e => setSubFreq(e.target.value)} className="field w-auto min-w-[130px]" aria-label="Frecuencia de suscripción">
                              <option value="Semanal">Semanal</option>
                              <option value="Mensual">Mensual</option>
                              <option value="Anual">Anual</option>
                            </select>
                          )}
                        </div>
                      )}

                      <div className="card p-4" style={{ borderStyle: 'dashed' }}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium">Foto del ticket <span className="text-xs muted">(opcional)</span></p>
                            <p className="text-xs muted">Se comprime antes de subirse a Drive › {config.driveRoot} › {config.driveTickets}</p>
                          </div>
                          <button type="button" data-step="9" onClick={() => ticketInputRef.current?.click()} className="btn">📷 Tomar o elegir foto</button>
                        </div>
                        <input ref={ticketInputRef} type="file" accept="image/*" capture="environment" onChange={handleTicketSelect} className="sr-only" />
                        {ticketFile && (
                          <div className="mt-3 flex items-center gap-3">
                            <img src={ticketFile.dataUrl} alt="Vista previa del ticket" className="w-16 h-16 object-cover rounded-lg" style={{ border: '1px solid var(--line)' }} />
                            <div className="text-xs flex-1 min-w-0">
                              <p className="font-medium truncate">{ticketFile.name}</p>
                              <p className="muted">{ticketFile.origKb} KB → <strong className="t-ok">{ticketFile.compKb} KB</strong> ({ticketFile.w}×{ticketFile.h})</p>
                            </div>
                            <button type="button" onClick={() => setTicketFile(null)} className="btn">Quitar</button>
                          </div>
                        )}
                      </div>

                      {ticketFile && (() => {
                        const sameDate = movs.filter(m => m.fecha === (fecha || isoDate(TODAY)));
                        return sameDate.length > 0 ? (
                          <div className="rounded-xl p-3 text-xs space-y-1.5" style={{ background: 'rgba(209,198,134,.14)', border: '1px solid var(--sand)' }}>
                            <p className="font-semibold t-warn">Ya hay {sameDate.length} movimiento(s) el {fdate(fecha || isoDate(TODAY))}:</p>
                            <ul className="space-y-1">
                              {sameDate.map(m => (
                                <li key={m.id} className="flex justify-between gap-2">
                                  <span className="truncate">{m.id} · {m.concepto} ({m.metodo})</span>
                                  <span className="num whitespace-nowrap">{money(m.monto)}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null;
                      })()}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button type="button" onClick={handleAddToQueue} disabled={busy} className="btn w-full" style={{ minHeight: 52, fontSize: 15 }}>
                          + Agregar a la lista {pendingBatch.length > 0 ? `(${pendingBatch.length})` : ''}
                        </button>
                        <button id="btnSave" type="submit" disabled={busy} className="btn btn-primary w-full" style={{ minHeight: 52, fontSize: 16 }}>
                          {busy ? 'Guardando…' : 'Guardar ahora'}
                        </button>
                      </div>

                      {pendingBatch.length > 0 && (() => {
                        const qDates = new Set(pendingBatch.map(x => x.fecha));
                        const existingOnDates = movs.filter(m => qDates.has(m.fecha));
                        return (
                          <div className="card p-4 space-y-3" style={{ borderColor: 'var(--primary)' }}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h2 className="font-semibold">Lista por guardar ({pendingBatch.length})</h2>
                                <p className="text-xs muted">Se enviarán todos juntos en una sola petición (guardado en este dispositivo)</p>
                              </div>
                              <button type="button" onClick={() => setPendingBatch([])} disabled={busy} className="btn btn-danger" style={{ minHeight: 36, fontSize: 12 }}>
                                Vaciar lista
                              </button>
                            </div>
                            <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
                              {pendingBatch.map((q, idx) => (
                                <li key={q._qid} className="rounded-xl p-2.5 flex items-center justify-between gap-2 text-sm" style={{ background: 'var(--surface-2)' }}>
                                  <div className="min-w-0 flex-1">
                                    <p className="font-medium truncate">
                                      {q.concepto} {q.ticketBase64 ? '🧾' : ''} {q.meses > 0 ? <span className="badge b-pri ml-1">{q.meses} MSI</span> : null}
                                    </p>
                                    <p className="text-xs muted truncate">{fdate(q.fecha)} · {q.cat} · {q.metodo}</p>
                                  </div>
                                  <span className={`num font-semibold whitespace-nowrap ${q.tipo === 'Ingreso' ? 't-ok' : 't-neg'}`}>
                                    {q.tipo === 'Ingreso' ? '+' : '−'}{money(q.monto)}
                                  </span>
                                  <button type="button" onClick={() => setPendingBatch(b => b.filter((_, i) => i !== idx))}
                                    aria-label={`Quitar ${q.concepto}`} className="btn btn-danger w-9 px-0" style={{ minHeight: 36 }}>✕</button>
                                </li>
                              ))}
                            </ul>
                            {existingOnDates.length > 0 && (
                              <details className="rounded-xl p-2.5 text-xs" style={{ background: 'rgba(209,198,134,.12)', border: '1px solid var(--sand)' }}>
                                <summary className="cursor-pointer font-semibold t-warn">
                                  ⚠ Ver {existingOnDates.length} movimiento(s) ya registrados en esas fechas
                                </summary>
                                <ul className="mt-2 space-y-1">
                                  {existingOnDates.map(m => (
                                    <li key={m.id} className="flex justify-between gap-2">
                                      <span className="truncate">{fdate(m.fecha)} · {m.id} · {m.concepto}</span>
                                      <span className="num whitespace-nowrap">{money(m.monto)}</span>
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            )}
                            <button type="button" onClick={handleSaveQueue} disabled={busy} className="btn btn-primary w-full" style={{ minHeight: 48 }}>
                              {busy ? 'Guardando lote…' : `Guardar todos (${pendingBatch.length}) en Google Sheets`}
                            </button>
                          </div>
                        );
                      })()}
                    </form>

                    <aside className="space-y-4 min-w-0">
                      <div className="card p-4">
                        <h2 className="font-semibold mb-3">{curMonthStats.title}</h2>
                        <dl className="space-y-2 text-sm">
                          <div className="flex justify-between"><dt className="muted">Ingresos</dt><dd className="num t-ok">{money(curMonthStats.i)}</dd></div>
                          <div className="flex justify-between"><dt className="muted">Egresos</dt><dd className="num t-neg">{money(curMonthStats.e)}</dd></div>
                          <div className="flex justify-between pt-2" style={{ borderTop: '1px solid var(--line)' }}>
                            <dt>Balance</dt><dd className={`num font-semibold ${curMonthStats.bal < 0 ? 't-neg' : 't-pri'}`}>{money(curMonthStats.bal)}</dd>
                          </div>
                        </dl>
                        <div className="h-2.5 mt-3 rounded-full overflow-hidden" style={{ background: 'var(--surface-2)' }}>
                          <div className="h-full rounded-full" style={{ width: `${curMonthStats.i ? Math.min(100, (curMonthStats.e / curMonthStats.i) * 100) : 0}%`, background: curMonthStats.e > curMonthStats.i ? 'var(--red)' : 'var(--primary)' }} />
                        </div>
                      </div>
                      <div className="card p-4">
                        <h2 className="font-semibold mb-2">Últimos registros</h2>
                        <ul className="space-y-1">
                          {movs.slice(0, 5).map(m => (
                            <li key={m.id}>
                              <button type="button" onClick={() => { setEditing(m); setConfirmDel(false); }}
                                className="w-full text-left flex items-center gap-3 p-2 rounded-lg min-h-[44px] hover:bg-[rgba(133,206,209,.08)]">
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate">{m.concepto}</span>
                                  <span className="block text-xs muted">{m.id} · {fdate(m.fecha)}</span>
                                </span>
                                <span className={`num text-sm whitespace-nowrap ${m.tipo === 'Ingreso' ? 't-ok' : 't-neg'}`}>
                                  {m.tipo === 'Ingreso' ? '+' : '−'}{money(m.monto)}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </aside>
                  </div>
                ) : (
                  <div className="max-w-5xl">
                    {!drafts.length ? (
                      <div className="card p-5 space-y-4 max-w-2xl">
                        <h2 className="font-semibold text-lg">Importar estado de cuenta</h2>
                        {Object.keys(pendingEdits).length > 0 && (
                  <div className="card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--primary)' }}>
                    <div>
                      <p className="font-semibold text-sm">
                        {Object.keys(pendingEdits).length} {Object.keys(pendingEdits).length === 1 ? 'movimiento editado' : 'movimientos editados'} sin guardar en Google Sheets
                      </p>
                      <p className="text-xs muted">Puedes seguir editando otros y guardar todo junto en una sola petición</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={handleDiscardEdits} className="btn">
                        Descartar
                      </button>
                      <button type="button" disabled={busy} onClick={handleFlushEdits} className="btn btn-primary">
                        {busy ? 'Guardando…' : `Guardar cambios (${Object.keys(pendingEdits).length})`}
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-sm muted">Cada compra detectada se convierte en un ticket borrador editable antes de guardarse. Al guardar se registra <strong style={{ color: 'var(--text)' }}>solo el total de cada compra</strong>.</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="impMetodo" className="block text-sm mb-1.5">Tarjeta o cuenta</label>
                            <select id="impMetodo" value={impMetodo} onChange={e => setImpMetodo(e.target.value)} className="field">
                              {methods.filter(m => m.n !== 'Efectivo').map(m => <option key={m.n}>{m.n}</option>)}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="impFile" className="block text-sm mb-1.5">Archivo (PDF o CSV)</label>
                            <input id="impFile" type="file" accept=".pdf,.csv" className="field" onChange={async e => {
                              const f = e.target.files?.[0]; if (!f) return;
                              if (/\.pdf$/i.test(f.name)) {
                                setBusy(true);
                                toast('Leyendo estado de cuenta PDF…', 'info');
                                try {
                                  const res = await parsePDFStatement(f);
                                  if (res.isScanned) {
                                    toast('Este PDF parece ser una imagen escaneada sin texto seleccionable.', 'err');
                                    return;
                                  }
                                  if (!res.rows.length) {
                                    toast('No pude detectar filas de movimientos con fecha y monto en este PDF.', 'err');
                                    return;
                                  }
                                  startStatementReview(res.rows, f.name);
                                  toast(`✓ ${res.rows.length} movimientos detectados del PDF`);
                                } catch (err) {
                                  toast(`Error al leer PDF: ${err.message}`, 'err');
                                } finally {
                                  setBusy(false);
                                }
                              } else {
                                const rows = parseCSVStatement(await f.text());
                                if (!rows.length) return toast('No encontré movimientos en el CSV (necesita fecha, descripción y monto).', 'err');
                                startStatementReview(rows, f.name);
                              }
                            }} />
                          </div>
                        </div>
                        <button type="button" onClick={() => startStatementReview(SAMPLE_STATEMENT, 'estado_cuenta_ejemplo.csv')} className="btn">
                          Probar con estado de cuenta de ejemplo
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2 className="font-semibold">{impFile} · {impMetodo}</h2>
                            <p className="text-xs muted">{drafts.length} movimientos detectados</p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" className="btn" onClick={() => {
                              const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
                              const head = ['Fecha','Descripcion','Tipo','Categoria','Monto','MSI','Metodo'];
                              const lines = drafts.map(d => [d.fecha, d.concepto, d.tipo, d.cat, d.tipo === 'Ingreso' ? -d.monto : d.monto, d.meses, d.metodo].map(escCsv).join(','));
                              const blob = new Blob(['\ufeff' + [head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
                              const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${impFile.replace(/\.[^.]+$/, '')}_movimientos.csv`; a.click();
                              URL.revokeObjectURL(a.href);
                            }}>⤓ Descargar CSV</button>
                            <button type="button" className="btn" onClick={() => { const all = drafts.every(d => d.inc); setDrafts(drafts.map(d => ({ ...d, inc: !all }))); }}>
                              {drafts.every(d => d.inc) ? 'Quitar selección' : 'Seleccionar todo'}
                            </button>
                            <button type="button" className="btn" onClick={() => { setDrafts([]); setImpFile(''); }}>Cancelar</button>
                          </div>
                        </div>
                        {(() => {
                          const dates = new Set(drafts.map(d => d.fecha));
                          const existing = movs.filter(m => dates.has(m.fecha));
                          return existing.length > 0 ? (
                            <details className="card p-3 sm:p-4 text-xs" style={{ borderColor: 'var(--sand)' }}>
                              <summary className="cursor-pointer font-semibold t-warn">
                                ⚠ Ya hay {existing.length} movimiento(s) registrados en las fechas de este estado de cuenta (toca para revisar y evitar duplicados)
                              </summary>
                              <ul className="mt-2.5 space-y-1.5 max-h-48 overflow-y-auto">
                                {existing.map(m => (
                                  <li key={m.id} className="flex justify-between gap-2 py-1" style={{ borderTop: '1px solid rgba(103,123,124,.35)' }}>
                                    <span className="truncate">{fdate(m.fecha)} · {m.id} · {m.concepto} ({m.metodo})</span>
                                    <span className="num whitespace-nowrap">{money(m.monto)}</span>
                                  </li>
                                ))}
                              </ul>
                            </details>
                          ) : null;
                        })()}
                        <datalist id="impConceptList">
                          {[...new Set(movs.map(m => m.concepto).filter(Boolean))].sort().map(c => <option key={c} value={c} />)}
                        </datalist>
                        <ul className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                          {drafts.map((d, idx) => (
                            <li key={d.i} className={`card p-3 sm:p-4 space-y-3 ${d.inc ? '' : 'opacity-60'}`}>
                              <div className="flex items-start gap-3">
                                <input type="checkbox" checked={d.inc} onChange={e => setDrafts(drafts.map((x, i) => i === idx ? { ...x, inc: e.target.checked } : x))} className="w-6 h-6 mt-0.5 shrink-0" />
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <input list="impConceptList" value={d.concepto} aria-label="Concepto del movimiento"
                                    onChange={e => setDrafts(drafts.map((x, i) => i === idx ? { ...x, concepto: e.target.value } : x))}
                                    className="field font-medium" style={{ minHeight: 38 }} />
                                  <p className="text-xs muted truncate">
                                    Ticket {idx + 1} · {fdate(d.fecha)} · “{d.desc}”
                                    {d.pago ? ' · Pago a tarjeta' : ''}
                                    {d.dup ? ` · Posible duplicado (${d.dup})` : ''}
                                    {d.msiDetect ? ` · ${d.msiDetect} MSI` : ''}
                                  </p>
                                </div>
                                <p className={`num font-semibold whitespace-nowrap ${d.tipo === 'Ingreso' ? 't-ok' : 't-neg'}`}>
                                  {d.tipo === 'Ingreso' ? '+' : '−'}{money(d.monto)}
                                </p>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <select value={d.cat} onChange={e => setDrafts(drafts.map((x, i) => i === idx ? { ...x, cat: e.target.value } : x))} className="field">
                                  {(categories[d.tipo] || []).map(c => <option key={c}>{c}</option>)}
                                </select>
                                <select value={d.meses} disabled={d.tipo === 'Ingreso'} onChange={e => setDrafts(drafts.map((x, i) => i === idx ? { ...x, meses: +e.target.value } : x))} className="field">
                                  <option value={0}>De contado</option>
                                  {MSI_ALL.map(n => <option key={n} value={n}>{n} meses sin intereses</option>)}
                                </select>
                              </div>
                              <details>
                                <summary className="btn text-sm">✎ Editar ticket</summary>
                                <div className="grid grid-cols-2 gap-3 mt-3">
                                  <div className="col-span-2">
                                    <label className="block text-xs muted mb-1">Concepto</label>
                                    <input value={d.concepto} onChange={e => setDrafts(drafts.map((x, i) => i === idx ? { ...x, concepto: e.target.value } : x))} className="field" />
                                  </div>
                                  <div>
                                    <label className="block text-xs muted mb-1">Fecha</label>
                                    <input type="date" value={d.fecha} onChange={e => setDrafts(drafts.map((x, i) => i === idx ? { ...x, fecha: e.target.value } : x))} className="field" />
                                  </div>
                                  <div>
                                    <label className="block text-xs muted mb-1">Monto total</label>
                                    <input type="number" step="0.01" value={d.monto} onChange={e => setDrafts(drafts.map((x, i) => i === idx ? { ...x, monto: Math.abs(parseFloat(e.target.value) || 0) } : x))} className="field num" />
                                  </div>
                                  <div className="col-span-2">
                                    <label className="block text-xs muted mb-1">Tipo</label>
                                    <select value={d.tipo} onChange={e => setDrafts(drafts.map((x, i) => i === idx ? { ...x, tipo: e.target.value, cat: (categories[e.target.value] || [])[0] || 'Otro', meses: e.target.value === 'Ingreso' ? 0 : x.meses } : x))} className="field">
                                      <option>Egreso</option><option>Ingreso</option>
                                    </select>
                                  </div>
                                </div>
                              </details>
                            </li>
                          ))}
                        </ul>
                        <div className="sticky bottom-[76px] md:bottom-4 z-20 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-lg" style={{ background: 'var(--bar)', border: '1px solid var(--line)' }}>
                          <p className="text-sm"><strong>{drafts.filter(d => d.inc).length}</strong> de {drafts.length} tickets seleccionados</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button type="button" disabled={busy} onClick={() => { setDrafts([]); setImpFile(''); }} className="btn">
                              Cancelar
                            </button>
                            <button type="button" disabled={busy || !drafts.some(d => d.inc)} onClick={handleImportSave} className="btn btn-primary">
                              Guardar seleccionados
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ============ MOVIMIENTOS ============ */}
            {tab === 'movimientos' && (
              <div className="space-y-5">
                <div className="flex flex-wrap gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <input type="search" value={mSearch} onChange={e => setMSearch(e.target.value)} placeholder="Buscar concepto, categoría o MOV-#" className="field" />
                  </div>
                  <div className="flex gap-3">
                    <button type="button" onClick={() => setShowFilters(s => !s)} className="btn">
                      Filtros {activeFilterCount > 0 && <span className="badge b-pri">{activeFilterCount}</span>}
                    </button>
                    <button type="button" onClick={() => { setTab('registrar'); setRegSubTab('import'); }} className="btn">
                      ⇪ <span className="hidden sm:inline">Importar estado de cuenta</span><span className="sm:hidden">Importar</span>
                    </button>
                  </div>
                </div>

                {showFilters && (
                  <div className="card p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-4">
                    <div><label className="block text-xs muted mb-1.5">Año</label>
                      <select value={fx.anio} onChange={e => setFx({ ...fx, anio: e.target.value })} className="field">
                        <option>Todos</option>{yearsList.map(y => <option key={y}>{y}</option>)}
                      </select></div>
                    <div><label className="block text-xs muted mb-1.5">Mes</label>
                      <select value={fx.mes} onChange={e => setFx({ ...fx, mes: e.target.value })} className="field">
                        <option value="Todos">Todos</option>{MESES.map((m, i) => <option key={m} value={String(i)}>{m}</option>)}
                      </select></div>
                    <div><label className="block text-xs muted mb-1.5">Tipo</label>
                      <select value={fx.tipo} onChange={e => setFx({ ...fx, tipo: e.target.value })} className="field">
                        <option>Todos</option><option>Egreso</option><option>Ingreso</option>
                      </select></div>
                    <div><label className="block text-xs muted mb-1.5">Categoría</label>
                      <select value={fx.cat} onChange={e => setFx({ ...fx, cat: e.target.value })} className="field">
                        <option>Todas</option>{[...(categories.Egreso || []), ...(categories.Ingreso || [])].map(c => <option key={c}>{c}</option>)}
                      </select></div>
                    <div><label className="block text-xs muted mb-1.5">Método</label>
                      <select value={fx.metodo} onChange={e => setFx({ ...fx, metodo: e.target.value })} className="field">
                        <option>Todos</option>{methods.map(m => <option key={m.n}>{m.n}</option>)}
                      </select></div>
                    <div><label className="block text-xs muted mb-1.5">Origen</label>
                      <select value={fx.origen} onChange={e => setFx({ ...fx, origen: e.target.value })} className="field">
                        <option>Todos</option><option>Manual</option><option>Ticket</option><option>Estado de cuenta</option><option>Suscripción</option>
                      </select></div>
                    <div><label className="block text-xs muted mb-1.5">Ordenar</label>
                      <select value={fx.orden} onChange={e => setFx({ ...fx, orden: e.target.value })} className="field">
                        <option value="desc">Más reciente</option><option value="asc">Más antiguo</option><option value="monto">Mayor monto</option>
                      </select></div>
                    <button type="button" onClick={() => { setFx({ anio: 'Todos', mes: 'Todos', tipo: 'Todos', cat: 'Todas', metodo: 'Todos', origen: 'Todos', orden: 'desc' }); setMSearch(''); }} className="btn col-span-full">
                      Limpiar filtros
                    </button>
                  </div>
                )}

                {Object.keys(pendingEdits).length > 0 && (
                  <div className="card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--primary)' }}>
                    <div>
                      <p className="font-semibold text-sm">
                        {Object.keys(pendingEdits).length} {Object.keys(pendingEdits).length === 1 ? 'movimiento editado' : 'movimientos editados'} sin guardar en Google Sheets
                      </p>
                      <p className="text-xs muted">Puedes seguir editando otros y guardar todo junto en una sola petición</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={handleDiscardEdits} className="btn">
                        Descartar
                      </button>
                      <button type="button" disabled={busy} onClick={handleFlushEdits} className="btn btn-primary">
                        {busy ? 'Guardando…' : `Guardar cambios (${Object.keys(pendingEdits).length})`}
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-sm muted">
                  {filteredMovs.length} movimientos · <span className="t-ok">+{money(sum(filteredMovs.filter(x => x.tipo === 'Ingreso'), x => x.monto))}</span> · <span className="t-neg">−{money(sum(filteredMovs.filter(x => x.tipo === 'Egreso'), x => x.monto))}</span>
                </p>

                <div className="hidden lg:block card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead style={{ background: 'var(--bar)', color: 'var(--text)', borderBottom: '2px solid var(--primary)' }}>
                        <tr className="text-left text-xs uppercase tracking-wider">
                          <th className="px-3 py-2.5">ID</th><th className="px-3 py-2.5">Fecha</th><th className="px-3 py-2.5">Tipo</th>
                          <th className="px-3 py-2.5">Categoría</th><th className="px-3 py-2.5">Concepto</th><th className="px-3 py-2.5 text-right">Presupuesto</th>
                          <th className="px-3 py-2.5 text-right">Monto</th><th className="px-3 py-2.5">MSI</th><th className="px-3 py-2.5">Método</th>
                          <th className="px-3 py-2.5">Origen</th><th className="px-3 py-2.5">Ticket</th><th className="px-3 py-2.5"><span className="sr-only">Acciones</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredMovs.map((x, i) => (
                          <tr key={x.id} style={i % 2 ? { background: 'var(--surface-2)' } : undefined}>
                            <td className="px-3 py-1.5 font-mono text-xs">
                              {x.id}
                              {pendingEdits[x.id] && <span className="badge b-sand ml-1.5">Editado</span>}
                            </td>
                            <td className="px-3 py-1.5 whitespace-nowrap">{fdate(x.fecha)}</td>
                            <td className="px-3 py-1.5">{x.tipo}</td>
                            <td className="px-3 py-1.5">{x.cat}</td>
                            <td className="px-3 py-1.5 max-w-[220px] truncate" title={x.concepto}>{x.concepto}</td>
                            <td className="px-3 py-1.5 text-right num muted">{money(x.pres)}</td>
                            <td className={`px-3 py-1.5 text-right num whitespace-nowrap ${x.tipo === 'Ingreso' ? 't-ok' : 't-neg'}`}>
                              {x.tipo === 'Ingreso' ? '+' : '−'}{money(x.monto)}
                            </td>
                            <td className="px-3 py-1.5">{x.meses ? <span className="badge b-pri">{x.meses}m</span> : <span className="muted">—</span>}</td>
                            <td className="px-3 py-1.5 whitespace-nowrap">{x.metodo}</td>
                            <td className="px-3 py-1.5">{origenBadge(x.origen)}</td>
                            <td className="px-3 py-1.5">{x.ticketUrl ? <button type="button" onClick={() => openTicketViewer(x)} className="btn w-11 px-0">🧾</button> : <span className="muted">—</span>}</td>
                            <td className="px-3 py-1.5">
                              {x._bgQid
                                ? <span className="text-xs muted">Sincronizando…</span>
                                : <button type="button" onClick={() => { setEditing({ ...x }); setConfirmDel(false); }} className="btn">Editar</button>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <ul className="lg:hidden space-y-2">
                  {filteredMovs.map(x => (
                    <li key={x.id} className="card p-3 flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs muted">
                          <span className="font-mono">{x.id}</span>
                          {pendingEdits[x.id] && <span className="badge b-sand">Editado</span>}
                          <span>{fdate(x.fecha)}</span>
                          {x.meses > 0 && <span className="badge b-pri">{x.meses} MSI</span>}
                        </div>
                        <p className="font-medium truncate mt-0.5">{x.concepto}</p>
                        <p className="text-xs muted truncate">{x.cat} · {x.metodo}</p>
                      </div>
                      <div className={`text-right num font-semibold whitespace-nowrap ${x.tipo === 'Ingreso' ? 't-ok' : 't-neg'}`}>
                        {x.tipo === 'Ingreso' ? '+' : '−'}{money(x.monto)}
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        {x.ticketUrl && <button type="button" onClick={() => openTicketViewer(x)} className="btn w-11 px-0">🧾</button>}
                        {!x._bgQid && <button type="button" onClick={() => { setEditing({ ...x }); setConfirmDel(false); }} className="btn w-11 px-0">✎</button>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tab === 'general' && <DashboardGeneral movs={movs} categories={categories} methods={methods} palette={palette} onTip={handleTip} />}
            {tab === 'msi' && <DashboardMsi movs={movs} categories={categories} methods={methods} palette={palette} onTip={handleTip} active={tab === 'msi'} />}
            {tab === 'conexion' && (
              <ConfigTab
                config={config} setConfig={setConfig} connStatus={connStatus}
                onTestConnection={testConnection} onSync={syncFromSheet} busy={busy}
                themeState={themeState} setThemeState={setThemeState}
                methods={methods} onSaveMethods={handleSaveMethods}
                categories={categories} onSaveCategories={handleSaveCategories}
                movs={movs} msiRowsCount={msiRowsCount}
                onExportCsv={exportCsv}
                onResetDemo={() => { setMovs(buildDemoMovements()); toast('Datos de ejemplo restaurados', 'info'); }}
                toast={toast}
              />
            )}
          </main>
        </div>
      </div>

      {/* Barra inferior móvil */}
      <nav aria-label="Navegación principal" className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 pb-safe" style={{ background: 'var(--bar)', borderTop: '1px solid var(--line)' }}>
        {TABS.map(t => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className="nav-item flex flex-col items-center justify-center gap-1 min-h-[62px] text-xs">
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: ICON[t.id] }} />
            {t.short}
          </button>
        ))}
      </nav>

      {/* Tooltip */}
      {tip && (
        <div className="fixed z-[60] pointer-events-none px-3 py-2 rounded-lg text-xs shadow-lg leading-5"
          style={{ background: '#F5F1E3', color: '#2B2818', maxWidth: 240, left: Math.min(tip.x + 14, window.innerWidth - 250), top: Math.max(8, tip.y - 60) }}>
          {tip.text.split('|').map((s, i) => <div key={i} className={i === 0 ? 'font-bold' : ''}>{s}</div>)}
        </div>
      )}

      {/* Toast */}
      {toastState.visible && (
        <div role="status" aria-live="polite" className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-6 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold max-w-[92vw]"
          style={{ background: toastState.kind === 'err' ? 'var(--red)' : toastState.kind === 'info' ? 'var(--primary)' : 'var(--ok)', color: '#1F1D14' }}>
          {toastState.msg}
        </div>
      )}

      {/* Modal Editar */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(24,22,13,.78)' }} onClick={() => setEditing(null)}>
          <form onSubmit={handleSaveEdit} onClick={e => e.stopPropagation()} className="card w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="font-semibold text-lg">Editar {editing.id}</h2><div className="mt-1">{origenBadge(editing.origen)}</div></div>
              <button type="button" onClick={() => setEditing(null)} className="btn w-11 px-0">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-xs muted mb-1">Fecha</label><input type="date" value={editing.fecha} onChange={e => setEditing({ ...editing, fecha: e.target.value })} className="field" /></div>
              <div><label className="block text-xs muted mb-1">Tipo</label>
                <select value={editing.tipo} onChange={e => setEditing({ ...editing, tipo: e.target.value, cat: (categories[e.target.value] || [])[0] || '' })} className="field">
                  <option>Egreso</option><option>Ingreso</option>
                </select></div>
              <div><label className="block text-xs muted mb-1">Categoría</label>
                <select value={editing.cat} onChange={e => setEditing({ ...editing, cat: e.target.value })} className="field">
                  {(categories[editing.tipo] || []).map(c => <option key={c}>{c}</option>)}
                </select></div>
              <div><label className="block text-xs muted mb-1">Método</label>
                <select value={editing.metodo} onChange={e => setEditing({ ...editing, metodo: e.target.value })} className="field">
                  {methods.map(m => <option key={m.n}>{m.n}</option>)}
                </select></div>
              <div className="col-span-2"><label className="block text-xs muted mb-1">Concepto</label><input value={editing.concepto} onChange={e => setEditing({ ...editing, concepto: e.target.value })} className="field" /></div>
              <div><label className="block text-xs muted mb-1">Presupuesto</label><input type="number" step="0.01" value={editing.pres} onChange={e => setEditing({ ...editing, pres: e.target.value })} className="field num" /></div>
              <div><label className="block text-xs muted mb-1">Monto</label><input type="number" step="0.01" value={editing.monto} onChange={e => setEditing({ ...editing, monto: e.target.value })} className="field num" /></div>
              <div className="col-span-2"><label className="block text-xs muted mb-1">Forma de pago</label>
                <select value={editing.meses} disabled={editing.tipo === 'Ingreso'} onChange={e => setEditing({ ...editing, meses: +e.target.value })} className="field">
                  <option value={0}>De contado</option>
                  {MSI_ALL.map(n => <option key={n} value={n}>{n} meses sin intereses</option>)}
                </select></div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-between pt-2">
              <button type="button" onClick={handleDeleteEdit} disabled={busy} className="btn btn-danger">{confirmDel ? '¿Seguro? Toca otra vez' : 'Eliminar'}</button>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(null)} className="btn flex-1">Cancelar</button>
                <button type="submit" disabled={busy} className="btn btn-primary flex-1 px-6">Guardar</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal Ticket */}
      {ticketModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(24,22,13,.78)' }} onClick={() => setTicketModal(null)}>
          <div onClick={e => e.stopPropagation()} className="card w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold truncate">{ticketModal.mov.id} · {ticketModal.mov.concepto}</h2>
              <button type="button" onClick={() => setTicketModal(null)} className="btn w-11 px-0">✕</button>
            </div>
            {ticketModal.loading && <p className="text-sm muted">Cargando foto desde Google Drive…</p>}
            {ticketModal.error && <p className="text-sm t-neg">{ticketModal.error}</p>}
            {ticketModal.dataUrl && <img src={ticketModal.dataUrl} alt="Foto del ticket" className="w-full rounded-xl paper p-1 max-h-[65vh] object-contain" />}
            {ticketModal.mov.ticketUrl && !ticketModal.mov.ticketUrl.startsWith('data:') && (
              <a href={ticketModal.mov.ticketUrl} target="_blank" rel="noopener noreferrer" className="btn w-full">Abrir archivo original en Drive ↗</a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
