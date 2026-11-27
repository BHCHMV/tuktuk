// ŤukŤuk – server: účty a přihlášení, profily, žebříček, svět (max 50), souboje, matchmaking, admin
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const WORDS = require('./public/js/words.js');
const CATALOG = require('./public/js/catalog.js');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA, 'db.json');
const LOG_FILE = path.join(DATA, 'activity.log');
const UP_URL = process.env.UPSTASH_REDIS_REST_URL;
const UP_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const STARTED = Date.now();
fs.mkdirSync(DATA, { recursive: true });

// ---------- Úložiště (soubor, nebo zdarma Upstash Redis pro hosting) ----------
let db = { users: {}, tokens: {} };
async function loadDb() {
  try {
    if (UP_URL) {
      const r = await fetch(`${UP_URL}/get/tuktuk_db`, { headers: { Authorization: `Bearer ${UP_TOKEN}` } });
      const j = await r.json();
      if (j.result) db = JSON.parse(j.result);
      console.log('  Úložiště: Upstash Redis');
    } else {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      console.log('  Úložiště: data/db.json');
    }
  } catch { console.log('  Nová databáze.'); }
  db.users = db.users || {}; db.tokens = db.tokens || {}; db.ipBans = db.ipBans || {};
  db.settings = Object.assign({ filter: true, words: [] }, db.settings || {});
  for (const u of Object.values(db.users)) { fixProfile(u); if (u.banned && !u.ban) u.ban = { reason: 'starý ban', until: null, by: '?', at: Date.now() }; delete u.banned; }
  buildFilter();
}
let saveTimer = null;
function saveDb() {
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    const data = JSON.stringify(db);
    try {
      if (UP_URL) await fetch(`${UP_URL}/set/tuktuk_db`, { method: 'POST', headers: { Authorization: `Bearer ${UP_TOKEN}` }, body: data });
      else fs.writeFile(DB_FILE, data, () => {});
    } catch (e) { console.error('Uložení selhalo', e.message); }
  }, UP_URL ? 3000 : 800);
}

// ---------- Log aktivit ----------
const activity = [];
function log(type, text) {
  const e = { at: Date.now(), type, text };
  activity.push(e); if (activity.length > 300) activity.shift();
  if (!UP_URL) fs.appendFile(LOG_FILE, `${new Date(e.at).toISOString()} [${type}] ${text}\n`, () => {});
}

// ---------- Účty ----------
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const levelOf = xp => Math.floor((1 + Math.sqrt(1 + (4 * xp) / 50)) / 2);
function newProfile() {
  return { xp: 0, coins: 300, char: 'kocka', skin: 'zakladni', acc: 'none', gun: 'pistole', skins: ['zakladni'], accs: ['none'], guns: ['pistole'], best: {}, lessons: {}, stats: { practice: 0, lessons: 0, games: 0, matches: 0, wins: 0, opened: 0 } };
}
// doplní chybějící pole u starších účtů
function fixProfile(u) {
  const def = newProfile();
  u.profile = Object.assign(def, u.profile || {});
  u.profile.stats = Object.assign(newProfile().stats, u.profile.stats);
  if (!u.profile.guns.includes('pistole')) u.profile.guns.unshift('pistole');
}

// ---------- Bany ----------
function getIp(req) { return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim().replace(/^::ffff:/, ''); }
function activeBan(u) {
  if (!u || !u.ban) return null;
  if (u.ban.until && Date.now() > u.ban.until) { u.ban = null; saveDb(); return null; }
  return u.ban;
}
function activeIpBan(ip) {
  const b = db.ipBans[ip];
  if (!b) return null;
  if (b.until && Date.now() > b.until) { delete db.ipBans[ip]; saveDb(); return null; }
  return b;
}
const banMsg = b => `Zablokováno ${b.until ? 'do ' + new Date(b.until).toLocaleString('cs-CZ') : 'natrvalo'}. Důvod: ${b.reason || 'neuveden'}`;

// ---------- Filtr chatu ----------
const BAD_WORDS = ['kurv', 'pic', 'curak', 'kokot', 'zmrd', 'hovn', 'srack', 'prdel', 'mrd', 'suk', 'debil', 'kreten', 'fuck', 'shit', 'bitch', 'dick', 'cunt', 'nigg', 'retard', 'whore', 'slut', 'penis', 'vagin'];
const ACC = { a: '[aá]', c: '[cč]', d: '[dď]', e: '[eéě]', i: '[ií]', n: '[nň]', o: '[oó]', r: '[rř]', s: '[sš]', t: '[tť]', u: '[uúů]', y: '[yý]', z: '[zž]' };
let filterRe = null;
function buildFilter() {
  const words = BAD_WORDS.concat((db.settings && db.settings.words) || []).map(w => WORDS.strip(String(w).toLowerCase()).replace(/[^a-z0-9]/g, '')).filter(Boolean);
  const pat = words.map(w => [...w].map(ch => ACC[ch] || ch).join('')).join('|');
  filterRe = pat ? new RegExp(`(^|[^\\p{L}])(${pat})(\\p{L}*)`, 'giu') : null;
}
function filterText(s) {
  if (!db.settings.filter || !filterRe) return s;
  return s.replace(filterRe, (m, pre, w, rest) => pre + '*'.repeat(w.length + rest.length));
}
function publicProfile(u) { return Object.assign({}, u.profile, { name: u.name, admin: !!u.admin, level: levelOf(u.profile.xp) }); }
const clean = (s, n) => String(s || '').replace(/[<>&"]/g, '').trim().slice(0, n);
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise((ok, bad) => { let b = ''; req.on('data', c => { b += c; if (b.length > 10000) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { bad(); } }); });
const loginTries = new Map();

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    const ip = getIp(req);
    if ((url.pathname === '/api/register' || url.pathname === '/api/login') && activeIpBan(ip)) return json(res, 403, { error: banMsg(activeIpBan(ip)) });
    if (url.pathname === '/api/register' && req.method === 'POST') {
      const d = await readBody(req);
      const name = String(d.username || '').trim();
      if (!/^[a-zA-Z0-9_]{3,16}$/.test(name)) return json(res, 400, { error: 'Jméno: 3–16 znaků, jen písmena bez diakritiky, čísla a _.' });
      if (filterText(name) !== name) return json(res, 400, { error: 'Toto jméno není povolené.' });
      if (String(d.password || '').length < 4) return json(res, 400, { error: 'Heslo musí mít aspoň 4 znaky.' });
      const key = name.toLowerCase();
      if (db.users[key]) return json(res, 400, { error: 'Toto jméno už někdo má.' });
      const salt = crypto.randomBytes(16).toString('hex');
      const first = Object.keys(db.users).length === 0;
      db.users[key] = { name, salt, pass: hash(String(d.password), salt), admin: first, ban: null, muted: false, created: Date.now(), lastSeen: Date.now(), ip, profile: newProfile() };
      const token = crypto.randomBytes(24).toString('hex');
      db.tokens[token] = key;
      saveDb();
      log('účet', `Nový účet ${name}${first ? ' (admin – první účet)' : ''}`);
      return json(res, 200, { token });
    }
    if (url.pathname === '/api/login' && req.method === 'POST') {
      const t = loginTries.get(ip) || { n: 0, at: 0 };
      if (t.n >= 8 && Date.now() - t.at < 60000) return json(res, 429, { error: 'Moc pokusů, zkus to za minutu.' });
      const d = await readBody(req);
      const u = db.users[String(d.username || '').trim().toLowerCase()];
      if (!u || hash(String(d.password || ''), u.salt) !== u.pass) {
        loginTries.set(ip, { n: t.n + 1, at: Date.now() });
        return json(res, 401, { error: 'Špatné jméno nebo heslo.' });
      }
      loginTries.delete(ip);
      if (activeBan(u)) return json(res, 403, { error: banMsg(activeBan(u)) });
      u.ip = ip;
      const token = crypto.randomBytes(24).toString('hex');
      db.tokens[token] = u.name.toLowerCase();
      saveDb();
      log('přihlášení', `${u.name} se přihlásil/a`);
      return json(res, 200, { token });
    }
    if (url.pathname === '/api/logout' && req.method === 'POST') {
      const d = await readBody(req);
      delete db.tokens[String(d.token)]; saveDb();
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/leaderboard') {
      // board = xp | game_<id> | practice_words | wins
      const board = String(url.searchParams.get('board') || 'xp');
      const val = u => board === 'xp' ? u.profile.xp : board === 'wins' ? u.profile.stats.wins : (u.profile.best[board] || 0);
      const list = Object.values(db.users).filter(u => !activeBan(u) && val(u) > 0)
        .map(u => ({ name: u.name, value: val(u), xp: u.profile.xp, level: levelOf(u.profile.xp), char: u.profile.char, skin: u.profile.skin, acc: u.profile.acc, online: !!onlineOf(u), admin: !!u.admin }))
        .sort((a, b) => b.value - a.value).slice(0, 100);
      return json(res, 200, list);
    }
    if (url.pathname === '/api/player') {
      const u = db.users[String(url.searchParams.get('name') || '').toLowerCase()];
      if (!u) return json(res, 404, { error: 'Hráč neexistuje.' });
      const p = u.profile;
      const rank = Object.values(db.users).filter(o => !activeBan(o) && o.profile.xp > p.xp).length + 1;
      return json(res, 200, {
        name: u.name, level: levelOf(p.xp), xp: p.xp, rank, admin: !!u.admin, banned: !!activeBan(u), online: !!onlineOf(u),
        created: u.created, lastSeen: u.lastSeen, char: p.char, skin: p.skin, acc: p.acc, gun: p.gun,
        best: p.best, stats: p.stats, stars: Object.values(p.lessons || {}).reduce((a, b) => a + b, 0),
        items: { skins: p.skins.length, accs: p.accs.length, guns: p.guns.length, totalSkins: CATALOG.SKINS.length, totalAccs: CATALOG.ACCESSORIES.length, totalGuns: CATALOG.GUNS.length },
      });
    }
  } catch { return json(res, 400, { error: 'Chybný požadavek.' }); }

  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUB, p));
  if (!fp.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------- Realtime ----------
const wss = new WebSocketServer({ server });
const clients = new Map();
const world = new Map();
const matches = new Set();
const WORLD_MAX = 50, WORLD_W = 2000, WORLD_H = 1400;
const MODES = { '1v1': 1, '2v2': 2, '3v3': 3 };
const queues = { '1v1': [], '2v2': [], '3v3': [] };
const BOT_WAIT = 15000;
let connSeq = 1, matchSeq = 1, botSeq = 1;
const chatHistory = [];

const send = (c, obj) => { if (c.ws && c.ws.readyState === 1) c.ws.send(JSON.stringify(obj)); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const onlineOf = u => [...clients.values()].find(c => c.user === u);
function syncLook(c) {
  if (!c.user) return;
  const p = c.user.profile;
  Object.assign(c, { name: c.user.name, char: p.char, skin: p.skin, acc: p.acc, level: levelOf(p.xp) });
}
const pub = c => ({ cid: c.cid, name: c.name, char: c.char, skin: c.skin, acc: c.acc, level: c.level, x: c.x, y: c.y, busy: !!c.match, scale: c.scale || 1, admin: !!(c.user && c.user.admin) });
function broadcastWorld(obj, exceptCid) { for (const c of world.values()) if (c.cid !== exceptCid) send(c, obj); }
function sendProfile(c, extra = {}) { if (c.user) send(c, Object.assign({ t: 'profile', profile: publicProfile(c.user) }, extra)); }
function profileChanged(c) {
  syncLook(c); sendProfile(c); saveDb();
  if (world.has(c.cid)) broadcastWorld({ t: 'world_upd', p: pub(c) });
}
function addXp(u, n) { u.profile.xp = Math.max(0, u.profile.xp + n); u.profile.coins = Math.max(0, u.profile.coins + n); }

function leaveWorld(c) { if (!world.has(c.cid)) return; world.delete(c.cid); broadcastWorld({ t: 'world_remove', cid: c.cid }); }
function leaveQueue(c) {
  if (!c.queue) return;
  const q = queues[c.queue]; const i = q.findIndex(e => e.c === c); if (i >= 0) q.splice(i, 1);
  const mode = c.queue; c.queue = null; send(c, { t: 'queue_left' }); queueStatus(mode);
}
function queueStatus(mode) {
  const q = queues[mode], need = MODES[mode] * 2;
  const oldest = q.length ? q[0].t : Date.now();
  const botIn = Math.max(0, Math.ceil((BOT_WAIT - (Date.now() - oldest)) / 1000));
  for (const e of q) send(e.c, { t: 'queue_status', mode, count: q.length, need, botIn });
}
function tryMatch(mode) {
  const n = MODES[mode], q = queues[mode];
  while (q.length >= n * 2) {
    const group = shuffle(q.splice(0, n * 2).map(e => e.c));
    group.forEach(c => (c.queue = null));
    new Match(mode, [group.slice(0, n), group.slice(n)]);
  }
  queueStatus(mode);
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const BOT_NAMES = ['Bot Pepa', 'Bot Jarka', 'Bot Franta', 'Bot Lida', 'Bot Tuk', 'Bot Klavesa', 'Bot Hbity', 'Bot Zofka', 'Bot Cenda', 'Bot Rizek'];
function makeBot() {
  return { cid: 'bot' + botSeq++, bot: true, ws: null, name: CATALOG.pick(BOT_NAMES), char: CATALOG.pick(CATALOG.CHARACTERS).id, skin: CATALOG.pick(CATALOG.SKINS).id, acc: CATALOG.pick(CATALOG.ACCESSORIES).id, level: 1 + Math.floor(Math.random() * 15), wpm: 22 + Math.random() * 28, nextAt: 0 };
}
setInterval(() => {
  for (const mode of Object.keys(queues)) {
    const q = queues[mode];
    if (!q.length) continue;
    if (Date.now() - q[0].t >= BOT_WAIT) {
      const n = MODES[mode];
      const humans = q.splice(0, Math.min(q.length, n * 2)).map(e => e.c);
      humans.forEach(c => (c.queue = null));
      const teams = [[], []];
      humans.forEach((c, i) => teams[humans.length <= n ? 0 : i % 2].push(c));
      for (const t of teams) while (t.length < n) t.push(makeBot());
      new Match(mode, teams);
    }
    queueStatus(mode);
  }
}, 1000);

// ---------- Zápas ----------
const MATCH_TIME = 180000;
class Match {
  constructor(mode, teams) {
    this.id = matchSeq++; this.mode = mode; this.teams = teams;
    this.maxHp = 160 * MODES[mode]; this.hp = [this.maxHp, this.maxHp];
    this.words = Array.from({ length: 600 }, () => WORDS.random());
    this.startAt = Date.now() + 4000; this.endAt = this.startAt + MATCH_TIME;
    this.over = false; this.prog = new Map();
    teams.forEach((team, ti) => team.forEach(p => {
      p.match = this; p.team = ti; this.prog.set(p.cid, { idx: 0, chars: 0 });
      if (!p.bot) { leaveWorld(p); leaveQueue(p); }
    }));
    const info = teams.map(t => t.map(p => ({ cid: p.cid, name: p.name, char: p.char, skin: p.skin, acc: p.acc, level: p.level, bot: !!p.bot })));
    for (const p of this.humans()) send(p, { t: 'match_start', id: this.id, mode, teams: info, myTeam: p.team, you: p.cid, words: this.words, maxHp: this.maxHp, startIn: 4000, duration: MATCH_TIME });
    this.timer = setInterval(() => this.tick(), 200);
    matches.add(this);
    log('zápas', `Zápas #${this.id} ${mode}: ${teams.map(t => t.map(p => p.name).join(', ')).join(' vs ')}`);
  }
  players() { return this.teams.flat(); }
  humans() { return this.players().filter(p => !p.bot); }
  broadcast(obj) { for (const p of this.humans()) send(p, obj); }
  tick() {
    if (this.over) return;
    const now = Date.now();
    if (now < this.startAt) return;
    for (const p of this.players()) {
      if (!p.bot) continue;
      if (!p.nextAt) p.nextAt = now + 800 + Math.random() * 1200;
      if (now >= p.nextAt) {
        const w = this.words[this.prog.get(p.cid).idx];
        this.applyWord(p, w);
        p.nextAt = now + ((w.length + 1) / ((p.wpm * 5) / 60)) * 1000 * (0.75 + Math.random() * 0.5);
      }
    }
    if (now >= this.endAt) this.end(this.hp[0] === this.hp[1] ? -1 : this.hp[0] > this.hp[1] ? 0 : 1);
  }
  applyWord(p, w) {
    if (this.over || Date.now() < this.startAt - 300) return;
    const pr = this.prog.get(p.cid);
    if (!pr) return;
    if (typeof w !== 'string' || w !== this.words[pr.idx]) { if (!p.bot) send(p, { t: 'match_sync', idx: pr.idx }); return; }
    pr.idx++; pr.chars += w.length + 1;
    const ot = 1 - p.team;
    this.hp[ot] = Math.max(0, this.hp[ot] - w.length);
    this.broadcast({ t: 'match_update', hp: this.hp, cid: p.cid, idx: pr.idx, dmg: w.length, team: p.team });
    if (this.hp[ot] <= 0) this.end(p.team);
  }
  end(winner, reason) {
    if (this.over) return;
    this.over = true; clearInterval(this.timer); matches.delete(this);
    const secs = Math.max(1, (Date.now() - this.startAt) / 1000);
    const stats = this.players().map(p => { const pr = this.prog.get(p.cid) || { idx: 0, chars: 0 }; return { cid: p.cid, name: p.name, team: p.team, words: pr.idx, wpm: Math.round(pr.chars / 5 / (secs / 60)), bot: !!p.bot }; });
    for (const p of this.humans()) {
      const pr = this.prog.get(p.cid);
      const won = winner === p.team;
      const reward = (won ? 120 * MODES[this.mode] : winner === -1 ? 50 : 25) + Math.floor(pr.chars / 3);
      if (p.user) {
        addXp(p.user, reward);
        p.user.profile.stats.matches++; if (won) p.user.profile.stats.wins++;
        profileChanged(p);
      }
      send(p, { t: 'match_end', winner, won, draw: winner === -1, reward, stats, reason });
      p.match = null;
    }
    this.players().forEach(p => { if (p.bot) p.match = null; });
    log('zápas', `Zápas #${this.id} skončil – ${winner === -1 ? 'remíza' : 'vyhrál tým ' + this.teams[winner].map(p => p.name).join(', ')}${reason ? ' (' + reason + ')' : ''}`);
  }
  remove(p) {
    const t = this.teams[p.team]; const i = t.indexOf(p); if (i >= 0) t.splice(i, 1);
    p.match = null;
    if (this.over) return;
    this.broadcast({ t: 'match_left', cid: p.cid, name: p.name });
    if (!this.humans().length) { this.over = true; clearInterval(this.timer); matches.delete(this); return; }
    if (!t.length) this.end(1 - p.team);
  }
}

// ---------- Admin ----------
const TROLLS = ['shake', 'flip', 'spin', 'rainbow', 'blur', 'mirror', 'freeze', 'message', 'confetti', 'boing', 'tiny', 'giant', 'teleport', 'reset'];
function adminOverview() {
  const mem = process.memoryUsage();
  return {
    t: 'admin_overview',
    uptime: Date.now() - STARTED, mem: Math.round(mem.rss / 1048576), storage: UP_URL ? 'Upstash Redis' : 'soubor data/db.json',
    online: [...clients.values()].map(c => ({ cid: c.cid, name: c.user ? c.user.name : '(nepřihlášen)', user: c.user ? c.user.name.toLowerCase() : null, where: c.match ? `zápas ${c.match.mode}` : c.queue ? `fronta ${c.queue}` : world.has(c.cid) ? 'svět' : c.screen || 'menu', level: c.level, admin: !!(c.user && c.user.admin), ip: c.ip })),
    accounts: Object.entries(db.users).map(([k, u]) => ({ key: k, name: u.name, xp: u.profile.xp, coins: u.profile.coins, level: levelOf(u.profile.xp), admin: !!u.admin, ban: activeBan(u), muted: !!u.muted, created: u.created, lastSeen: u.lastSeen, online: !!onlineOf(u), ip: u.ip, stats: u.profile.stats })),
    ipBans: Object.entries(db.ipBans).filter(([ip]) => activeIpBan(ip)).map(([ip, b]) => Object.assign({ ip }, b)),
    filter: { on: db.settings.filter, words: db.settings.words, builtin: BAD_WORDS.length },
    matches: [...matches].map(m => ({ id: m.id, mode: m.mode, hp: m.hp, maxHp: m.maxHp, teams: m.teams.map(t => t.map(p => p.name)) })),
    queues: Object.fromEntries(Object.entries(queues).map(([k, q]) => [k, q.length])),
    world: world.size, log: activity.slice(-150).reverse(),
  };
}
function handleAdmin(c, m) {
  const me = c.user.name;
  const target = m.user ? db.users[m.user] : null;
  const tc = m.cid ? clients.get(String(m.cid)) : target ? onlineOf(target) : null;
  switch (m.a) {
    case 'overview': return send(c, adminOverview());
    case 'announce': {
      const text = clean(m.text, 200); if (!text) return;
      for (const o of clients.values()) send(o, { t: 'announce', text, from: me });
      return log('admin', `${me} oznámení: ${text}`);
    }
    case 'give': {
      if (!target) return;
      const xp = Math.trunc(+m.xp || 0), coins = Math.trunc(+m.coins || 0);
      target.profile.xp = Math.max(0, target.profile.xp + xp);
      target.profile.coins = Math.max(0, target.profile.coins + coins);
      if (tc) { profileChanged(tc); send(tc, { t: 'toast', text: `Admin ti ${xp >= 0 && coins >= 0 ? 'dal' : 'změnil'}: ${xp ? xp + ' XP ' : ''}${coins ? coins + ' mincí' : ''}`, kind: 'level' }); }
      saveDb(); return log('admin', `${me} → ${target.name}: ${xp} XP, ${coins} mincí`);
    }
    case 'all_items':
      if (!target) return;
      target.profile.skins = CATALOG.SKINS.map(s => s.id); target.profile.accs = CATALOG.ACCESSORIES.map(a => a.id);
      if (tc) { profileChanged(tc); send(tc, { t: 'toast', text: 'Admin ti dal všechny předměty! 🎁', kind: 'level' }); }
      saveDb(); return log('admin', `${me} dal všechny předměty hráči ${target.name}`);
    case 'reset_profile':
      if (!target) return;
      target.profile = newProfile();
      if (tc) profileChanged(tc);
      saveDb(); return log('admin', `${me} resetoval profil ${target.name}`);
    case 'mute': case 'unmute':
      if (!target) return;
      target.muted = m.a === 'mute'; saveDb();
      if (tc) send(tc, { t: 'toast', text: target.muted ? 'Byl/a jsi umlčen/a adminem.' : 'Už můžeš psát do chatu.', kind: 'bad' });
      return log('admin', `${me} ${target.muted ? 'umlčel' : 'odmlčel'} ${target.name}`);
    case 'ban': {
      if (!target || target === c.user) return send(c, { t: 'toast', text: 'Sebe zablokovat nemůžeš.', kind: 'bad' });
      const hours = Math.max(0, +m.hours || 0);
      const ban = { reason: clean(m.reason, 120) || 'porušení pravidel', until: hours ? Date.now() + hours * 3600000 : null, by: me, at: Date.now() };
      target.ban = ban;
      for (const [tok, k] of Object.entries(db.tokens)) if (k === m.user) delete db.tokens[tok];
      if (m.ip && target.ip) db.ipBans[target.ip] = Object.assign({ user: target.name }, ban);
      if (tc) kick(tc, banMsg(ban));
      saveDb();
      return log('ban', `${me} zablokoval ${target.name} ${hours ? 'na ' + hours + ' h' : 'natrvalo'}${m.ip ? ' + IP ' + target.ip : ''} – ${ban.reason}`);
    }
    case 'unban':
      if (!target) return;
      target.ban = null;
      for (const [ip, b] of Object.entries(db.ipBans)) if (b.user === target.name) delete db.ipBans[ip];
      saveDb(); return log('ban', `${me} odblokoval ${target.name}`);
    case 'unban_ip':
      delete db.ipBans[String(m.ip)]; saveDb();
      return log('ban', `${me} odblokoval IP ${m.ip}`);
    case 'filter_toggle':
      db.settings.filter = !db.settings.filter; saveDb();
      return log('admin', `${me} ${db.settings.filter ? 'zapnul' : 'vypnul'} filtr chatu`);
    case 'filter_add': {
      const w = WORDS.strip(clean(m.word, 30).toLowerCase());
      if (w && !db.settings.words.includes(w)) { db.settings.words.push(w); buildFilter(); saveDb(); log('admin', `${me} přidal do filtru slovo`); }
      return;
    }
    case 'filter_remove':
      db.settings.words = db.settings.words.filter(w => w !== m.word); buildFilter(); saveDb();
      return log('admin', `${me} odebral slovo z filtru`);
    case 'admin': case 'unadmin':
      if (!target || target === c.user) return;
      target.admin = m.a === 'admin'; saveDb();
      if (tc) sendProfile(tc);
      return log('admin', `${me} ${target.admin ? 'udělal admina z' : 'odebral admina'} ${target.name}`);
    case 'kick':
      if (!tc || tc === c) return;
      kick(tc, 'Byl/a jsi vyhozen/a adminem.');
      return log('admin', `${me} vyhodil ${tc.name}`);
    case 'end_match': {
      const mt = [...matches].find(x => x.id === +m.id);
      if (mt) { mt.end(-1, 'ukončeno adminem'); log('admin', `${me} ukončil zápas #${mt.id}`); }
      return;
    }
    case 'troll': {
      const kind = String(m.kind);
      if (!TROLLS.includes(kind)) return;
      const targets = m.all ? [...clients.values()].filter(o => o !== c && o.user) : tc ? [tc] : [];
      for (const o of targets) {
        if (kind === 'tiny' || kind === 'giant' || kind === 'reset') {
          o.scale = kind === 'tiny' ? 0.5 : kind === 'giant' ? 2.2 : 1;
          if (world.has(o.cid)) broadcastWorld({ t: 'world_upd', p: pub(o) });
        }
        if (kind === 'teleport' && world.has(o.cid)) {
          o.x = 1000 + (Math.random() - 0.5) * 60; o.y = 700 + (Math.random() - 0.5) * 60;
          broadcastWorld({ t: 'world_move', cid: o.cid, x: o.x, y: o.y }, o.cid);
        }
        send(o, { t: 'troll', kind, text: clean(m.text, 140), secs: clamp(+m.secs || 6, 1, 30), x: o.x, y: o.y });
      }
      return log('troll', `${me} → ${m.all ? 'VŠICHNI' : targets.map(o => o.name).join(', ')}: ${kind}${m.text ? ' „' + clean(m.text, 60) + '“' : ''}`);
    }
  }
}
function kick(c, reason) { send(c, { t: 'kicked', reason }); setTimeout(() => c.ws && c.ws.close(), 100); }

// ---------- Akce hráče ----------
const REWARD_CAP = { practice: 400, lesson: 1000, game: 1500 };
function handleReward(c, m) {
  const u = c.user, p = u.profile, now = Date.now();
  if (now - (c.lastReward || 0) < 3000) return;
  c.lastReward = now;
  const src = String(m.source);
  if (!REWARD_CAP[src]) return;
  let amount;
  if (src === 'lesson') {
    const id = clean(m.lesson, 30), stars = clamp(Math.floor(+m.stars || 0), 0, 3), base = clamp(Math.floor(+m.base || 0), 0, 150);
    const prev = p.lessons[id] || 0;
    amount = Math.max(0, stars - prev) * base + (stars > 0 ? 10 : 0);
    if (stars > prev) p.lessons[id] = stars;
    p.stats.lessons++;
  } else {
    amount = clamp(Math.floor(+m.amount || 0), 0, REWARD_CAP[src]);
    p.stats[src === 'game' ? 'games' : 'practice']++;
  }
  if (m.best && typeof m.best.key === 'string') {
    const k = clean(m.best.key, 30), v = Math.floor(+m.best.val || 0);
    if (v > (p.best[k] || 0)) p.best[k] = v;
  }
  addXp(u, amount);
  profileChanged(c);
  send(c, { t: 'reward_ok', amount, source: src });
}
function handleCase(c, m) {
  const cs = CATALOG.CASES.find(x => x.id === m.id);
  const p = c.user.profile;
  if (!cs) return;
  if (p.coins < cs.price) return send(c, { t: 'toast', text: 'Nemáš dost mincí.', kind: 'bad' });
  p.coins -= cs.price; p.stats.opened++;
  const item = CATALOG.roll(cs.pool);
  const list = cs.pool === 'skins' ? p.skins : cs.pool === 'accs' ? p.accs : p.guns;
  const dup = list.includes(item.id);
  const refund = dup ? CATALOG.RARITY[item.rarity].refund : 0;
  if (dup) p.coins += refund; else list.push(item.id);
  saveDb();
  send(c, { t: 'case_result', item: item.id, pool: cs.pool, dup, refund });
  if (item.rarity === 'legendary') log('bedna', `${c.user.name} padl LEGENDÁRNÍ ${item.name}!`);
  setTimeout(() => profileChanged(c), 5500); // až po animaci
}
function handleEquip(c, m) {
  const p = c.user.profile;
  if (m.char) { const ch = CATALOG.CHARACTERS.find(x => x.id === m.char); if (ch && levelOf(p.xp) >= ch.level) p.char = ch.id; }
  if (m.skin && p.skins.includes(m.skin)) p.skin = m.skin;
  if (m.acc && p.accs.includes(m.acc)) p.acc = m.acc;
  if (m.gun && p.guns.includes(m.gun)) p.gun = m.gun;
  profileChanged(c);
}

wss.on('connection', (ws, req) => {
  const c = { cid: String(connSeq++), ws, user: null, name: 'Host', char: 'kocka', skin: 'zakladni', acc: 'none', level: 1, x: 0, y: 0, queue: null, match: null, invites: new Set(), ip: getIp(req) };
  clients.set(c.cid, c);
  send(c, { t: 'welcome', cid: c.cid, worldMax: WORLD_MAX, worldW: WORLD_W, worldH: WORLD_H });

  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'auth') {
      const key = db.tokens[String(m.token)];
      const u = key && db.users[key];
      if (!u) return send(c, { t: 'auth_fail' });
      const b = activeBan(u) || activeIpBan(c.ip);
      if (b) return send(c, { t: 'auth_fail', reason: banMsg(b) });
      u.ip = c.ip;
      const old = onlineOf(u);
      if (old && old !== c) kick(old, 'Přihlásil/a ses na jiném místě.');
      c.user = u; u.lastSeen = Date.now(); syncLook(c); saveDb();
      send(c, { t: 'auth_ok', profile: publicProfile(u), chat: chatHistory });
      return log('připojení', `${u.name} je online`);
    }
    if (!c.user) return;
    c.user.lastSeen = Date.now();
    switch (m.t) {
      case 'screen': c.screen = clean(m.s, 20); break;
      case 'reward': handleReward(c, m); break;
      case 'open_case': handleCase(c, m); break;
      case 'equip': handleEquip(c, m); break;
      case 'admin': if (c.user.admin) handleAdmin(c, m); break;
      case 'world_join': {
        if (c.match) return;
        leaveQueue(c);
        if (!world.has(c.cid) && world.size >= WORLD_MAX) return send(c, { t: 'world_full', max: WORLD_MAX });
        c.x = WORLD_W / 2 + (Math.random() - 0.5) * 300; c.y = WORLD_H / 2 + 260 + (Math.random() - 0.5) * 100;
        world.set(c.cid, c);
        send(c, { t: 'world_state', you: c.cid, players: [...world.values()].map(pub), max: WORLD_MAX });
        broadcastWorld({ t: 'world_add', p: pub(c) }, c.cid);
        break;
      }
      case 'world_leave': leaveWorld(c); break;
      case 'move':
        if (!world.has(c.cid)) return;
        c.x = clamp(+m.x || 0, 20, WORLD_W - 20); c.y = clamp(+m.y || 0, 20, WORLD_H - 20);
        broadcastWorld({ t: 'world_move', cid: c.cid, x: c.x, y: c.y }, c.cid);
        break;
      case 'chat': case 'gchat': {
        const text = filterText(clean(m.text, m.t === 'chat' ? 80 : 120)), now = Date.now();
        if (!text || now - (c.lastChat || 0) < 600) return;
        if (c.user.muted) return send(c, { t: 'toast', text: 'Jsi umlčen/a – nemůžeš psát do chatu.', kind: 'bad' });
        c.lastChat = now;
        if (m.t === 'chat') { if (world.has(c.cid)) broadcastWorld({ t: 'world_chat', cid: c.cid, name: c.name, text }); }
        else {
          const msg = { t: 'gchat', cid: c.cid, name: c.name, level: c.level, admin: !!c.user.admin, text, at: now };
          chatHistory.push(msg); if (chatHistory.length > 40) chatHistory.shift();
          for (const o of clients.values()) if (o.user) send(o, msg);
        }
        log('chat', `${c.name}${m.t === 'chat' ? ' (svět)' : ''}: ${text}`);
        break;
      }
      case 'online':
        send(c, { t: 'online_list', players: [...clients.values()].filter(o => o.user).map(o => ({ cid: o.cid, name: o.name, level: o.level, char: o.char, skin: o.skin, acc: o.acc, busy: !!o.match, inWorld: world.has(o.cid), queue: o.queue, admin: !!o.user.admin })) });
        break;
      case 'challenge': {
        const target = clients.get(String(m.to));
        if (!target || target === c || !target.user) return send(c, { t: 'toast', text: 'Hráč není dostupný.' });
        if (target.match || c.match) return send(c, { t: 'toast', text: 'Hráč právě hraje.' });
        target.invites.add(c.cid);
        send(target, { t: 'challenge_in', from: c.cid, name: c.name, level: c.level });
        send(c, { t: 'toast', text: `Výzva odeslána hráči ${target.name}.` });
        break;
      }
      case 'challenge_reply': {
        const from = clients.get(String(m.from));
        if (!c.invites.has(String(m.from))) return;
        c.invites.delete(String(m.from));
        if (!from) return send(c, { t: 'toast', text: 'Vyzyvatel už odešel.' });
        if (!m.accept) return send(from, { t: 'toast', text: `${c.name} výzvu odmítl/a.` });
        if (from.match || c.match) return send(c, { t: 'toast', text: 'Hráč už hraje jiný zápas.' });
        leaveQueue(from); leaveQueue(c);
        new Match('1v1', [[from], [c]]);
        break;
      }
      case 'queue':
        if (!MODES[m.mode] || c.match) return;
        leaveQueue(c); leaveWorld(c);
        c.queue = m.mode; queues[m.mode].push({ c, t: Date.now() });
        tryMatch(m.mode);
        break;
      case 'unqueue': leaveQueue(c); break;
      case 'word': if (c.match) c.match.applyWord(c, m.w); break;
      case 'leave_match': if (c.match) c.match.remove(c); break;
    }
  });

  ws.on('close', () => {
    leaveWorld(c); leaveQueue(c);
    if (c.match) c.match.remove(c);
    clients.delete(c.cid);
    if (c.user) { c.user.lastSeen = Date.now(); saveDb(); log('připojení', `${c.user.name} odešel/a`); }
  });
});

loadDb().then(() => server.listen(PORT, () => {
  console.log(`\n  ŤukŤuk běží na http://localhost:${PORT}`);
  console.log(Object.keys(db.users).length ? '' : '  První zaregistrovaný účet bude ADMIN.\n');
}));
