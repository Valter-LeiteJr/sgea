/* Comunicação com o servidor (fetch). Escritas são enviadas em segundo plano e a leitura espera por elas. */
(function () {
  const S = window.SGEA, pend = new Set();
  S.api = async (method, path, body) => {
    const t = sessionStorage.getItem('sgea_token');
    try {
      const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) };
    } catch (e) { return { ok: false, status: 0, erro: 'Servidor indisponível.' }; }
  };
  S.save = (table, row) => { const p = S.api('PUT', `/api/${table}/${row.id}`, row).then((r) => { pend.delete(p); if (!r.ok) console.warn('Falha ao salvar', table, r.erro); }); pend.add(p); };
  S.load = async () => {
    await Promise.all([...pend]);
    const r = await S.api('GET', '/api/state'); if (!r.ok) return false;
    const M = S.model;
    Object.assign(M, { events: r.events, enrollments: r.enrollments, registrants: r.registrants, users: r.users });
    M.state.user = r.me; if (!r.me) sessionStorage.removeItem('sgea_token');
    M.state.nextId = Math.max(200, ...r.events.map((x) => x.id), ...r.enrollments.map((x) => x.id)) + 1;
    return true;
  };
})();
