/* VIEW – monta a interface e repassa eventos ao Controller */
(function () {
  const S = window.SGEA, C = () => S.controller;
  const $ = (r, s) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => (v ? 'R$ ' + v.toFixed(2).replace('.', ',') : 'Gratuito');
  const dt = (d) => d.split('-').reverse().join('/');
  const go = (h) => (location.hash = h);
  const bad = (e) => e !== undefined && e !== null;
  function field(id, label, o = {}) { // campo com erro inline: borda vermelha + texto
    const e = (o.errors || {})[id];
    return `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" type="${o.type || 'text'}" value="${esc(o.values && o.values[id])}" autocomplete="${o.ac || 'off'}"${bad(e) ? ` class="invalid" aria-invalid="true" aria-describedby="${id}-err"` : ''}>${e && e.trim() ? `<p class="err" id="${id}-err" role="alert">${esc(e)}</p>` : ''}</div>`;
  }
  const data = (form) => Object.fromEntries(new FormData(form));
  const toast = (m) => { const t = $(document, '#toast'); t.textContent = m; t.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ''), 2800); };
  const confirmDlg = (msg, yes) => { const d = $(document, '#dlg'); $(d, '#dlg-msg').textContent = msg; d.returnValue = ''; d.onclose = () => d.returnValue === 'yes' && yes(); d.showModal(); };
  const badge = (s) => `<span class="badge ${{ Confirmada: 'b-ok', Pendente: 'b-warn', Expirada: 'b-off', Cancelada: 'b-off' }[s]}">${s === 'Pendente' ? 'Inscrição pendente' : s}</span>`;

  const V = {
    login(root, ctx = {}) {
      root.innerHTML = `<section class="card narrow"><h1>Entrar</h1><p class="muted">Use seu e-mail e senha. Demo: ana@uepb.edu.br ou org@uepb.edu.br, senha 123456.</p>
      ${ctx.locked ? `<div class="alert err-box" role="alert">${esc(ctx.msg)}</div>` : ''}
      <form novalidate>${field('email', 'E-mail', { type: 'email', ac: 'username', ...ctx })}${field('senha', 'Senha', { type: 'password', ac: 'current-password', ...ctx })}
      <button class="btn" style="width:100%"${ctx.locked ? ' disabled' : ''}>Entrar</button></form>
      <div class="row between" style="margin-top:1rem"><a href="#/cadastro">Cadastre-se</a><a href="#/login" id="forgot">Esqueci minha senha</a></div></section>`;
      $(root, '#forgot').onclick = (e) => { e.preventDefault(); toast('Recuperação de senha (UC03) será implementada na próxima etapa.'); };
      $(root, 'form').onsubmit = async (e) => {
        e.preventDefault(); const d = data(e.target), r = await C().login(d.email, d.senha);
        if (r.ok) { go(S.returnTo || r.next); S.returnTo = null; } else V.login(root, { ...r, values: { email: d.email } });
      };
    },
    cadastro(root, ctx = {}) {
      root.innerHTML = `<section class="card narrow"><h1>Criar conta</h1><form novalidate>
      ${field('nome', 'Nome completo', { ac: 'name', ...ctx })}${field('email', 'E-mail', { type: 'email', ac: 'email', ...ctx })}
      ${field('senha', 'Senha', { type: 'password', ac: 'new-password', ...ctx })}${field('confirmar', 'Confirmar senha', { type: 'password', ac: 'new-password', ...ctx })}
      <button class="btn" style="width:100%">Cadastrar</button></form><p style="margin-top:1rem"><a href="#/login">Já tenho conta</a></p></section>`;
      $(root, 'form').onsubmit = async (e) => {
        e.preventDefault(); const d = data(e.target), r = await C().register(d);
        if (r.ok) { toast('Cadastro concluído. Faça login para continuar.'); go('#/login'); } else V.cadastro(root, { errors: r.errors, values: d });
      };
    },
    eventos(root) {
      root.innerHTML = `<h1>Eventos</h1><p class="muted">Encontre um evento e faça sua inscrição.</p>
      <div class="filters"><div class="field"><label for="q">Buscar por nome</label><input id="q" type="search"></div>
      <div class="field"><label for="t">Valor</label><select id="t"><option value="todos">Todos</option><option value="gratis">Gratuitos</option><option value="taxa">Com taxa</option></select></div></div><div class="grid" id="lista"></div>`;
      const draw = () => {
        const list = C().search($(root, '#q').value, $(root, '#t').value);
        $(root, '#lista').innerHTML = list.length ? list.map((ev) => {
          const left = C().seatsLeft(ev), closed = C().started(ev), pct = Math.round((ev.taken / ev.seats) * 100);
          return `<article class="card"><div class="row between"><h2>${esc(ev.title)}</h2><span class="badge ${ev.fee ? 'b-warn' : 'b-ok'}">${brl(ev.fee)}</span></div>
          <p class="muted">${dt(ev.date)} às ${ev.time} – ${esc(ev.place)}</p><p>${esc(ev.desc)}</p>
          <div class="bar ${left < 10 ? 'low' : ''}" role="img" aria-label="${pct}% das vagas ocupadas"><i style="width:${pct}%"></i></div>
          <p class="muted">${closed ? 'Evento já realizado' : left > 0 ? left + ' vagas restantes' : 'Vagas esgotadas'}</p>
          <button class="btn" data-id="${ev.id}"${left > 0 && !closed ? '' : ' disabled'}>${closed ? 'Inscrições encerradas' : left > 0 ? 'Inscrever-se' : 'Vagas esgotadas'}</button></article>`;
        }).join('') : '<p class="card">Nenhum evento encontrado. Ajuste a busca ou o filtro de valor.</p>';
      };
      draw(); $(root, '#q').oninput = draw; $(root, '#t').onchange = draw;
      $(root, '#lista').onclick = (e) => { const id = e.target.dataset.id; if (id) go('#/inscricao/' + id); };
    },
    inscricao(root, id, ctx = {}) {
      const ev = C().event(id), u = C().user();
      if (!ev) return go('#/eventos');
      if (C().started(ev)) { root.innerHTML = `<section class="card narrow"><h1>Inscrições encerradas</h1><div class="alert err-box" role="alert">O evento <b>${esc(ev.title)}</b> começou em ${dt(ev.date)} às ${ev.time}. Não é mais possível se inscrever.</div><a class="btn" href="#/eventos">Ver outros eventos</a></section>`; return; }
      root.innerHTML = `<section class="card narrow" style="max-width:560px"><h1>Inscrição</h1><p><b>${esc(ev.title)}</b><br><span class="muted">${dt(ev.date)} às ${ev.time} – ${esc(ev.place)}</span></p>
      ${ev.fee ? `<div class="alert warn-box">Evento com taxa de <b>${brl(ev.fee)}</b>. Sua inscrição ficará <b>pendente por 15 minutos</b> até o pagamento via Pix. Depois disso, a vaga é liberada.</div>` : ''}
      ${ctx.esgotado ? '<div class="alert err-box" role="alert">Vagas esgotadas. Não foi possível concluir a inscrição.</div>' : ''}
      <form novalidate>${field('nome', 'Nome completo', { values: { nome: u.nome, ...(ctx.values || {}) }, errors: ctx.errors })}${field('instituicao', 'Instituição', { ...ctx })}
      <div class="row end"><a class="btn ghost" href="#/eventos">Cancelar</a><button class="btn">${ev.fee ? 'Confirmar e gerar Pix' : 'Confirmar inscrição'}</button></div></form></section>`;
      $(root, 'form').onsubmit = (e) => {
        e.preventDefault(); const d = data(e.target), r = C().enroll(id, d);
        if (r.ok) { toast(r.enrollment.status === 'Pendente' ? 'Inscrição pendente: finalize o pagamento.' : 'Inscrição confirmada!'); go('#/minhas'); }
        else V.inscricao(root, id, { ...r, values: d });
      };
    },
    minhas(root) {
      const list = C().myEnrollments();
      root.innerHTML = `<h1>Minhas inscrições</h1><div class="list" style="margin-top:1rem">${list.length ? list.map((en) => {
        const ev = C().event(en.eventId);
        return `<article class="card"><div class="row between"><h2>${esc(ev.title)}</h2>${badge(en.status)}</div><p class="muted">${dt(ev.date)} – ${esc(ev.place)}</p>
        ${en.status === 'Pendente' ? `<div class="pix"><p><b>Pague com Pix para garantir sua vaga.</b></p><p>Tempo restante: <span class="timer" data-expires="${en.expiresAt}">--:--</span></p>
          <div class="code" id="c${en.id}">${esc(en.code)}</div><div class="row"><button class="btn" data-copy="${en.id}">Copiar código Pix</button><button class="btn ghost" data-pay="${en.id}">Simular pagamento aprovado</button><button class="btn ghost" data-cancel="${en.id}">Cancelar</button></div></div>` : ''}
        ${en.status === 'Confirmada' ? `<p>Comprovante: <b>${en.protocolo}</b></p><p>${en.presente ? '<span class="badge b-ok">Presença confirmada pelo organizador</span>' : (C().started(ev) && !C().isToday(ev)) ? '<span class="badge b-off">Presença não registrada</span>' : C().isToday(ev) ? 'Aguardando check-in: apresente-se ao organizador.' : 'O organizador confirmará sua presença no check-in, no dia do evento (' + dt(ev.date) + ').'}</p>${C().started(ev) ? '' : `<button class="btn ghost" data-cancel="${en.id}">Cancelar inscrição</button>`}` : ''}
        ${en.status === 'Expirada' ? `<div class="alert err-box" style="margin-top:.75rem">O prazo do pagamento terminou e a vaga foi liberada. <a href="#/inscricao/${ev.id}">Inscrever-se novamente</a></div>` : ''}</article>`;
      }).join('') : '<p class="card">Você ainda não tem inscrições. <a href="#/eventos">Ver eventos</a></p>'}</div>`;
      root.onclick = (e) => {
        const d = e.target.dataset;
        if (d.copy) { const t = $(root, '#c' + d.copy).textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Código Pix copiado.'), () => toast('Selecione o código e copie manualmente.')); }
        if (d.pay) { C().approvePayment(+d.pay); toast('Pagamento aprovado. Inscrição confirmada!'); V.minhas(root); }
        if (d.cancel) confirmDlg('Cancelar esta inscrição? A vaga será liberada.', () => { C().cancel(+d.cancel); toast('Inscrição cancelada.'); V.minhas(root); });
      };
    },
    organizador(root) {
      const s = C().stats();
      root.innerHTML = `<div class="row between"><h1>Painel do Organizador</h1><div class="row"><a class="btn ghost" href="#/checkin">Abrir check-in</a><a class="btn" href="#/novoevento">Novo evento</a></div></div>
      <div class="stats"><div class="card stat"><b>${s.eventos}</b>Eventos cadastrados</div><div class="card stat"><b>${s.inscritos}</b>Vagas ocupadas</div><div class="card stat"><b>${s.presentes}</b>Presenças registradas</div></div>
      <div class="card"><h2>Seus eventos</h2><table><thead><tr><th>Evento</th><th>Data</th><th>Ocupação</th><th>Situação</th></tr></thead><tbody>${S.model.events.map((e) => `<tr><td>${esc(e.title)}</td><td>${dt(e.date)}</td><td>${e.taken}/${e.seats}</td><td>${C().isToday(e) ? 'Hoje' : C().started(e) ? 'Encerrado' : 'Inscrições abertas'}</td></tr>`).join('')}</tbody></table></div>`;
    },
    novoevento(root, ctx = {}) {
      root.innerHTML = `<section class="card narrow" style="max-width:600px"><h1>Novo evento</h1><p class="muted">Só é possível cadastrar eventos com data e horário futuros.</p><form novalidate>
      ${field('title', 'Nome do evento', ctx)}${field('place', 'Local', ctx)}
      <div class="row"><div style="flex:1">${field('date', 'Data', { type: 'date', ...ctx })}</div><div style="flex:1">${field('time', 'Horário', { type: 'time', ...ctx })}</div></div>
      <div class="row"><div style="flex:1">${field('seats', 'Vagas', { type: 'number', ...ctx })}</div><div style="flex:1">${field('fee', 'Taxa em R$ (0 = gratuito)', { type: 'number', ...ctx })}</div></div>
      ${field('desc', 'Descrição', ctx)}<div class="row end"><a class="btn ghost" href="#/organizador">Cancelar</a><button class="btn">Cadastrar evento</button></div></form></section>`;
      $(root, 'form').onsubmit = (e) => {
        e.preventDefault(); const d = data(e.target), r = C().createEvent(d);
        if (r.ok) { toast('Evento cadastrado e disponível para inscrições.'); go('#/organizador'); } else V.novoevento(root, { errors: r.errors, values: d });
      };
    },
    checkin(root, ev = 3) {
      root.innerHTML = `<h1>Check-in</h1><div class="filters"><div class="field"><label for="q">Buscar inscrito</label><input id="q" type="search"></div>
      <div class="field"><label for="ev">Evento</label><select id="ev">${S.model.events.map((e) => `<option value="${e.id}"${e.id == ev ? ' selected' : ''}>${esc(e.title)}</option>`).join('')}</select></div></div><div class="card" id="reg"></div>`;
      const draw = () => {
        const e0 = C().event($(root, '#ev').value), ok = C().isToday(e0), r = C().registrants(e0.id, $(root, '#q').value);
        $(root, '#reg').innerHTML = r.length ? `<table><tbody>${r.map((x) => `<tr><td>${esc(x.nome)}</td><td>${x.presente ? '<span class="badge b-ok">Presente</span>' : '<span class="badge b-off">Ausente</span>'}</td><td><button class="btn ${x.presente ? 'ghost' : ''}" data-id="${x.id}">${x.presente ? 'Desfazer' : 'Registrar presença'}</button></td></tr>`).join('')}</tbody></table>` : '<p>Nenhum inscrito encontrado para esta busca.</p>';
        if (!ok) { $(root, '#reg').insertAdjacentHTML('afterbegin', `<div class="alert warn-box">O check-in só fica disponível no dia do evento (${dt(e0.date)}).</div>`); root.querySelectorAll('#reg button').forEach((b) => (b.disabled = true)); }
      };
      draw(); $(root, '#q').oninput = draw; $(root, '#ev').onchange = draw;
      $(root, '#reg').onclick = (e) => { if (e.target.dataset.id) { C().toggleCheckin(e.target.dataset.id); draw(); } };
    }
  };
  S.views = V;
})();
