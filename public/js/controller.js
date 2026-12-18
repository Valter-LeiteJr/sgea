/* CONTROLLER – regras de apresentação/validação; não manipula o DOM */
(function () {
  const S = window.SGEA, M = S.model, st = M.state;
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const has = (o) => Object.keys(o).length > 0;
  S.controller = {
    event: (id) => M.events.find((e) => e.id === +id),
    user: () => st.user,
    logout() { st.user = null; M.enrollments = []; M.registrants = []; M.users = []; sessionStorage.removeItem('sgea_token'); },
    async login(email, senha) {
      const now = Date.now();
      if (st.lockedUntil > now) return { locked: true, msg: 'Acesso bloqueado temporariamente. Aguarde alguns segundos e tente novamente.' };
      const errors = {};
      if (!email.trim()) errors.email = 'Informe o e-mail.';
      if (!senha) errors.senha = 'Informe a senha.';
      if (has(errors)) return { errors };
      const r = await S.api('POST', '/api/login', { email: email.trim().toLowerCase(), senha });
      if (r.status === 0) return { errors: { email: '', senha: 'Servidor indisponível. Inicie-o com npm start.' } };
      if (!r.ok) {
        st.attempts++;
        if (st.attempts >= 3) { st.attempts = 0; st.lockedUntil = now + 30000; return { locked: true, msg: 'Tentativas esgotadas. Acesso bloqueado por 30 segundos.' }; }
        return { errors: { email: '', senha: `E-mail ou senha inválidos. Restam ${3 - st.attempts} tentativa(s).` } };
      }
      const u = r.user; st.attempts = 0; st.user = u; sessionStorage.setItem('sgea_token', r.token);
      return { ok: true, next: u.perfil === 'Organizador' ? '#/organizador' : '#/eventos' };
    },
    async register(d) {
      const errors = {};
      if (d.nome.trim().length < 3) errors.nome = 'Informe o nome completo (mínimo de 3 letras).';
      if (!emailOk(d.email)) errors.email = 'Informe um e-mail válido, como nome@instituicao.edu.br.';
      if (d.senha.length < 6) errors.senha = 'A senha precisa ter pelo menos 6 caracteres.';
      if (d.confirmar !== d.senha) errors.confirmar = 'As senhas não coincidem.';
      if (has(errors)) return { errors };
      const r = await S.api('POST', '/api/register', { nome: d.nome, email: d.email, senha: d.senha });
      if (r.status === 409) return { errors: { email: 'E-mail já cadastrado. Faça login ou recupere a senha.' } };
      return r.ok ? { ok: true } : { errors: { email: r.erro || 'Não foi possível cadastrar. Tente novamente.' } };
    },
    sweep() { // inscrições pendentes vencidas liberam a vaga
      M.enrollments.forEach((e) => {
        if (e.status === 'Pendente' && e.expiresAt < Date.now()) { e.status = 'Expirada'; this.event(e.eventId).taken--; S.save('enrollments', e); S.save('events', this.event(e.eventId)); }
      });
    },
    seatsLeft: (ev) => ev.seats - ev.taken,
    startsAt: (ev) => new Date(ev.date + 'T' + ev.time).getTime(),
    started(ev) { return this.startsAt(ev) <= Date.now(); }, // inscrições fecham no início do evento
    isToday: (ev) => ev.date === new Date().toLocaleDateString('sv-SE'), // check-in só no dia
    search(q, tipo) {
      q = q.trim().toLowerCase();
      return M.events.filter((e) => e.title.toLowerCase().includes(q) && (tipo === 'todos' || (tipo === 'gratis' ? e.fee === 0 : e.fee > 0)));
    },
    enroll(eventId, d) {
      const ev = this.event(eventId), errors = {};
      if (this.started(ev)) return { encerrado: true };
      if (d.nome.trim().length < 3) errors.nome = 'Informe o nome completo.';
      if (!d.instituicao.trim()) errors.instituicao = 'Informe a instituição de origem.';
      if (has(errors)) return { errors };
      if (this.seatsLeft(ev) <= 0) return { esgotado: true };
      ev.taken++;
      const en = { id: st.nextId++, eventId: ev.id, email: st.user.email };
      if (ev.fee > 0) Object.assign(en, { status: 'Pendente', expiresAt: Date.now() + 15 * 60000, code: '00020126580014BR.GOV.BCB.PIX0136sgea-' + en.id + '520400005303986540' + ev.fee + '.005802BR' });
      else Object.assign(en, { status: 'Confirmada', protocolo: 'SGEA-2026-' + String(en.id).padStart(4, '0') });
      M.enrollments.push(en); S.save('enrollments', en); S.save('events', ev);
      return { ok: true, enrollment: en };
    },
    myEnrollments() { this.sweep(); return M.enrollments.filter((e) => e.email === st.user.email).reverse(); },
    approvePayment(id) { const e = M.enrollments.find((x) => x.id === id); e.status = 'Confirmada'; e.protocolo = 'SGEA-2026-' + String(id).padStart(4, '0'); S.save('enrollments', e); },
    cancel(id) { const e = M.enrollments.find((x) => x.id === id); e.status = 'Cancelada'; this.event(e.eventId).taken--; S.save('enrollments', e); S.save('events', this.event(e.eventId)); },
    createEvent(d) { // somente organizador; só aceita eventos futuros
      const errors = {}, fee = d.fee === '' ? 0 : +d.fee;
      if (d.title.trim().length < 5) errors.title = 'Informe o nome do evento (mínimo de 5 letras).';
      if (!d.place.trim()) errors.place = 'Informe o local.';
      if (!d.time) errors.time = 'Informe o horário.';
      if (!d.date) errors.date = 'Informe a data.';
      else if (d.time && new Date(d.date + 'T' + d.time) <= new Date()) errors.date = 'Cadastre apenas eventos futuros: escolha data e horário depois de agora.';
      if (!Number.isInteger(+d.seats) || +d.seats < 1) errors.seats = 'Informe o número de vagas (mínimo 1).';
      if (isNaN(fee) || fee < 0) errors.fee = 'Informe 0 para evento gratuito ou o valor da taxa.';
      if (has(errors)) return { errors };
      const ev = { id: st.nextId++, title: d.title.trim(), date: d.date, time: d.time, place: d.place.trim(), seats: +d.seats, taken: 0, fee, desc: d.desc.trim() };
      M.events.push(ev); S.save('events', ev); return { ok: true };
    },
    stats() { return { eventos: M.events.length, inscritos: M.events.reduce((a, e) => a + e.taken, 0), presentes: M.registrants.filter((r) => r.presente).length + M.enrollments.filter((e) => e.presente).length }; },
    registrants(eventId, q) { // inscritos do seed + inscrições confirmadas no sistema
      const n = q.trim().toLowerCase();
      const fromEnr = M.enrollments.filter((e) => e.eventId === +eventId && e.status === 'Confirmada')
        .map((e) => ({ id: 'e' + e.id, nome: (M.users.find((u) => u.email === e.email) || {}).nome || e.email, presente: !!e.presente }));
      return M.registrants.filter((r) => r.eventId === +eventId).concat(fromEnr).filter((r) => r.nome.toLowerCase().includes(n));
    },
    toggleCheckin(id) { // o organizador confirma a presença, somente no dia do evento
      id = String(id);
      const r = id[0] === 'e' ? M.enrollments.find((x) => 'e' + x.id === id) : M.registrants.find((x) => String(x.id) === id);
      if (!this.isToday(this.event(r.eventId))) return false;
      r.presente = !r.presente; S.save(id[0] === 'e' ? 'enrollments' : 'registrants', r); return true;
    }
  };
})();
