/* Servidor + banco de dados SQLite (arquivo sgea.db criado na primeira execução) */
const express = require('express'), { DatabaseSync } = require('node:sqlite'), crypto = require('crypto'), path = require('path');
const db = new DatabaseSync(path.join(__dirname, 'sgea.db')); // SQLite embutido no Node (22.13+), sem compilar nada
db.exec('PRAGMA foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE, senha TEXT NOT NULL, perfil TEXT NOT NULL DEFAULT 'Participante');
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, place TEXT NOT NULL, seats INTEGER NOT NULL, taken INTEGER NOT NULL DEFAULT 0, fee REAL NOT NULL DEFAULT 0, "desc" TEXT);
CREATE TABLE IF NOT EXISTS enrollments(id INTEGER PRIMARY KEY, eventId INTEGER NOT NULL REFERENCES events(id), email TEXT NOT NULL, status TEXT NOT NULL, expiresAt INTEGER, code TEXT, protocolo TEXT, presente INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS registrants(id INTEGER PRIMARY KEY, eventId INTEGER NOT NULL REFERENCES events(id), nome TEXT NOT NULL, presente INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, email TEXT NOT NULL);`);

const hash = (p) => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(p, s, 32).toString('hex'); };
const check = (p, h) => { const [s, k] = h.split(':'); return crypto.timingSafeEqual(Buffer.from(k, 'hex'), crypto.scryptSync(p, s, 32)); };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };

if (!db.prepare('SELECT COUNT(*) n FROM users').get().n) { // dados iniciais de demonstração
  const u = db.prepare('INSERT INTO users(nome,email,senha,perfil) VALUES (?,?,?,?)');
  u.run('Ana Souza', 'ana@uepb.edu.br', hash('123456'), 'Participante'); u.run('Carlos Lima', 'org@uepb.edu.br', hash('123456'), 'Organizador');
  const e = db.prepare('INSERT INTO events(id,title,date,time,place,seats,taken,fee,"desc") VALUES (?,?,?,?,?,?,?,?,?)');
  e.run(1, 'Semana de Computação 2026', day(-20), '08:00', 'Auditório do CCT', 120, 120, 0, 'Palestras, mesas-redondas e minicursos da semana científica.');
  e.run(2, 'Congresso de Interação Humano-Computador', day(20), '09:00', 'Centro de Convenções', 80, 52, 40, 'Trabalhos, workshops e oficinas sobre usabilidade e design de interfaces.');
  e.run(3, 'Minicurso de Git e GitHub', day(0), '23:59', 'Laboratório 3', 30, 12, 0, 'Versionamento de código na prática, do commit ao pull request.');
  e.run(4, 'Simpósio de Engenharia de Software', day(35), '08:30', 'Auditório Central', 60, 58, 25, 'Arquitetura, testes e qualidade de software.');
  const n = db.prepare('INSERT INTO enrollments(id,eventId,email,status,expiresAt,code,protocolo) VALUES (?,?,?,?,?,?,?)');
  n.run(101, 2, 'ana@uepb.edu.br', 'Pendente', Date.now() + 14 * 60000, '00020126580014BR.GOV.BCB.PIX0136sgea-demo-congresso-ihc-0001520400005303986540540.005802BR5905SGEA6009CAMPINA', null);
  n.run(102, 3, 'ana@uepb.edu.br', 'Confirmada', null, null, 'SGEA-2026-0102');
  const r = db.prepare('INSERT INTO registrants(id,eventId,nome,presente) VALUES (?,?,?,?)');
  [[1, 2, 'Beatriz Alves', 0], [2, 2, 'Diego Ferreira', 1], [3, 2, 'Fernanda Rocha', 0], [4, 3, 'Gabriel Nunes', 0], [5, 3, 'Helena Costa', 0]].forEach((x) => r.run(...x));
}

const app = express();
app.use(express.json());
const tokenOf = (req) => (req.headers.authorization || '').replace('Bearer ', '');
const userOf = (req) => db.prepare('SELECT u.nome,u.email,u.perfil FROM sessions s JOIN users u ON u.email=s.email WHERE s.token=?').get(tokenOf(req));
const auth = (req, res, next) => ((req.user = userOf(req)) ? next() : res.status(401).json({ erro: 'Faça login.' }));

app.post('/api/register', (req, res) => {
  const { nome = '', email = '', senha = '' } = req.body;
  if (nome.trim().length < 3 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || senha.length < 6) return res.status(400).json({ erro: 'Dados inválidos.' });
  try { db.prepare('INSERT INTO users(nome,email,senha) VALUES (?,?,?)').run(nome.trim(), email.trim().toLowerCase(), hash(senha)); res.json({ ok: true }); }
  catch (e) { res.status(409).json({ erro: 'E-mail já cadastrado.' }); }
});
app.post('/api/login', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(req.body.email || '').toLowerCase());
  if (!u || !check(String(req.body.senha || ''), u.senha)) return res.status(401).json({ erro: 'Credenciais inválidas.' });
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions(token,email) VALUES (?,?)').run(token, u.email);
  res.json({ token, user: { nome: u.nome, email: u.email, perfil: u.perfil } });
});
app.get('/api/state', (req, res) => { // cada perfil recebe só o que pode ver
  const me = userOf(req) || null, org = me && me.perfil === 'Organizador', all = (t) => db.prepare(`SELECT * FROM ${t}`).all();
  const bool = (rows) => rows.map((r) => ({ ...r, presente: !!r.presente }));
  res.json({
    me, events: db.prepare('SELECT * FROM events ORDER BY date,time').all(),
    enrollments: bool(!me ? [] : org ? all('enrollments') : db.prepare('SELECT * FROM enrollments WHERE email=?').all(me.email)),
    registrants: org ? bool(all('registrants')) : [],
    users: !me ? [] : org ? db.prepare('SELECT nome,email,perfil FROM users').all() : [me]
  });
});
const T = { events: ['title', 'date', 'time', 'place', 'seats', 'taken', 'fee', 'desc'], enrollments: ['eventId', 'email', 'status', 'expiresAt', 'code', 'protocolo', 'presente'], registrants: ['eventId', 'nome', 'presente'] };
app.put('/api/:t/:id', auth, (req, res) => {
  const t = req.params.t, cols = T[t], id = +req.params.id, b = req.body, org = req.user.perfil === 'Organizador';
  if (!cols) return res.status(404).json({ erro: 'Recurso inválido.' });
  if (t === 'registrants' && !org) return res.status(403).json({ erro: 'Apenas o organizador.' });
  if (t === 'enrollments' && !org && b.email !== req.user.email) return res.status(403).json({ erro: 'Inscrição de outro usuário.' });
  if (t === 'events') {
    if (db.prepare('SELECT 1 FROM events WHERE id=?').get(id) && !org) { db.prepare('UPDATE events SET taken=? WHERE id=?').run(+b.taken, id); return res.json({ ok: true }); }
    if (!org) return res.status(403).json({ erro: 'Apenas o organizador cadastra eventos.' });
    if (!b.title || !b.date || !b.time || !b.place || !(+b.seats >= 1) || +b.fee < 0) return res.status(400).json({ erro: 'Evento inválido.' });
    if (new Date(b.date + 'T' + b.time) <= new Date()) return res.status(400).json({ erro: 'Cadastre apenas eventos futuros.' });
  }
  const vals = cols.map((c) => (typeof b[c] === 'boolean' ? +b[c] : b[c] === undefined ? (c === 'presente' ? 0 : null) : b[c]));
  db.prepare(`INSERT INTO ${t}(id,${cols.map((c) => `"${c}"`)}) VALUES (?${',?'.repeat(cols.length)}) ON CONFLICT(id) DO UPDATE SET ${cols.map((c) => `"${c}"=excluded."${c}"`)}`).run(id, ...vals);
  res.json({ ok: true });
});
app.use(express.static(path.join(__dirname, 'public')));
app.listen(3000, () => console.log('SGEA rodando em http://localhost:3000'));
