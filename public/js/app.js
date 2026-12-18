/* Bootstrap: roteador por hash, guarda de acesso, menu e contagem regressiva */
(function () {
  const S = window.SGEA, V = S.views, root = document.getElementById('app'), nav = document.getElementById('nav');
  const open = ['login', 'cadastro'];
  function menu(route) {
    const u = S.controller.user(), a = (h, t) => `<a href="${h}"${route === h.slice(2).split('/')[0] ? ' aria-current="page"' : ''}>${t}</a>`;
    nav.innerHTML = !u ? a('#/eventos', 'Eventos') + a('#/login', 'Entrar')
      : (u.perfil === 'Organizador' ? a('#/organizador', 'Painel') + a('#/novoevento', 'Novo evento') + a('#/checkin', 'Check-in') : a('#/eventos', 'Eventos') + a('#/minhas', 'Minhas inscrições')) + '<button id="out">Sair</button>';
    const out = document.getElementById('out'); if (out) out.onclick = () => { S.controller.logout(); location.hash = '#/login'; };
  }
  let seq = 0;
  async function render() {
    const my = ++seq;
    if (!(await S.load())) { root.innerHTML = '<section class="card narrow"><h1>Servidor indisponível</h1><p>Inicie o banco de dados com <code>npm start</code> e acesse <b>http://localhost:3000</b>.</p></section>'; return; }
    if (my !== seq) return;
    const [route, id] = (location.hash.slice(2) || 'eventos').split('/');
    const protectedRoutes = ['inscricao', 'minhas', 'organizador', 'checkin', 'novoevento'];
    if (protectedRoutes.includes(route) && !S.controller.user()) { S.returnTo = location.hash; return (location.hash = '#/login'); }
    const u = S.controller.user();
    if (['organizador', 'checkin', 'novoevento'].includes(route) && u.perfil !== 'Organizador') return (location.hash = '#/eventos');
    root.onclick = null;
    const dlg = document.getElementById('dlg'); if (dlg.open) dlg.close('no');
    menu(route);
    (V[route] || V.eventos)(root, id);
    root.focus();
  }
  window.addEventListener('hashchange', render);
  setInterval(() => document.querySelectorAll('[data-expires]').forEach((el) => {
    const s = Math.floor((+el.dataset.expires - Date.now()) / 1000);
    if (s <= 0) return render(); // expirou: a lista é recalculada e a vaga liberada
    el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }), 1000);
  render();
})();
