export function makeTxId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
}

export async function callAppsScript(config, payload) {
  if (!config?.scriptUrl) {
    throw new Error('No hay URL de Apps Script configurada.');
  }
  const res = await fetch(config.scriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      token: config.token || '',
      clientTxId: payload.clientTxId || makeTxId(),
      ...payload,
    }),
  });
  if (!res.ok) {
    throw new Error(`Error HTTP ${res.status}`);
  }
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || 'Error desconocido en Apps Script');
  }
  return data;
}
