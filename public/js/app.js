// Navigace, přihlášení, domů, žebříčky, profily hráčů
const Home = {
  raf: 0,
  onShow() {
    const d = Profile.d, pr = Profile.progress();
    $('#home-name').innerHTML = `${esc(d.name)}${d.admin ? ' <span class="admin-tag">ADMIN</span>' : ''}`;
    $('#home-level').textContent = pr.level;
    $('#home-xp').style.width = (pr.pct * 100).toFixed(1) + '%';
    $('#home-xp-t').textContent = `${pr.cur} / ${pr.need} XP do další úrovně`;
    $('#home-score').textContent = d.xp;
    $('#home-coins').textContent = d.coins;
    $('#home-wins').textContent = `${d.stats.wins}/${d.stats.matches}`;
    $('#home-stars').textContent = Object.values(d.lessons || {}).reduce((a, b) => a + b, 0);
    const cv = $('#home-avatar'), ctx = cv.getContext('2d');
    cancelAnimationFrame(this.raf);
    const loop = () => { ctx.clearRect(0, 0, cv.width, cv.height); Avatar.draw(ctx, cv.width / 2, cv.height * 0.56, cv.height * 0.62, Profile.look()); this.raf = requestAnimationFrame(loop); };
    loop();
  },
  onHide() { cancelAnimationFrame(this.raf); },
  refresh() { this.onShow(); },
};

const BOARDS = [
  { id: 'xp', name: '⭐ XP', unit: 'XP' }, { id: 'wins', name: '⚔️ Výhry', unit: 'výher' }, { id: 'practice_words', name: '⌨️ Rychlost', unit: 'slov/min' },
  ...CATALOG.GAMES.map(g => ({ id: 'game_' + g.id, name: g.icon + ' ' + g.name, unit: 'bodů' })),
];
const Leaderboard = {
  board: 'xp',
  onShow() { this.load(this.board); },
  async load(board) {
    this.board = board;
    const b = BOARDS.find(x => x.id === board) || BOARDS[0];
    const tabs = $('#lb-tabs'); tabs.innerHTML = '';
    BOARDS.forEach(x => { const t = document.createElement('button'); t.className = 'seg' + (x.id === board ? ' on' : ''); t.textContent = x.name; t.onclick = () => this.load(x.id); tabs.appendChild(t); });
    $('#lb-unit').textContent = b.unit;
    const el = $('#lb-body');
    el.innerHTML = '<tr><td colspan="5" class="muted">Načítám…</td></tr>';
    let list = [];
    try { list = await (await fetch('/api/leaderboard?board=' + encodeURIComponent(board))).json(); } catch { el.innerHTML = '<tr><td colspan="5">Server neodpovídá.</td></tr>'; return; }
    if (this.board !== board) return;
    el.innerHTML = list.length ? '' : '<tr><td colspan="5" class="muted">Zatím nikdo. Buď první!</td></tr>';
    list.forEach((p, i) => {
      const tr = document.createElement('tr');
      if (p.name === Profile.d.name) tr.className = 'me';
      tr.innerHTML = `<td class="rank">${['🥇', '🥈', '🥉'][i] || i + 1}</td><td class="av"></td><td><a class="plink">${esc(p.name)}</a>${p.admin ? ' <span class="admin-tag">A</span>' : ''}${p.online ? ' <span class="dot-on" title="online"></span>' : ''}</td><td>${p.level}</td><td><b>${p.value}</b></td>`;
      $('.av', tr).appendChild(Avatar.canvas(p, 36));
      $('.plink', tr).onclick = () => PlayerProfile.open(p.name);
      el.appendChild(tr);
    });
  },
};

const PlayerProfile = {
  raf: 0,
  async open(name) {
    const m = $('#profile-modal'), box = $('#profile-box');
    box.innerHTML = '<p class="muted">Načítám…</p>';
    m.classList.remove('hidden');
    let p;
    try { const r = await fetch('/api/player?name=' + encodeURIComponent(name)); p = await r.json(); if (!r.ok) throw 0; } catch { box.innerHTML = '<p>Profil se nepodařilo načíst.</p>'; return; }
    const fmt = t => t ? new Date(t).toLocaleDateString('cs-CZ') : '–';
    const games = CATALOG.GAMES.map(g => `<div><span>${g.icon} ${g.name}</span><b>${p.best['game_' + g.id] || 0}</b></div>`).join('');
    const s = p.stats;
    box.innerHTML = `
      <button class="dock-x modal-x" onclick="PlayerProfile.close()">✕</button>
      <div class="pp-head"><canvas id="pp-avatar" width="150" height="150"></canvas>
        <div><h2>${esc(p.name)} ${p.admin ? '<span class="admin-tag">ADMIN</span>' : ''}</h2>
        <div class="muted">${p.online ? '<span class="dot-on"></span> online' : 'naposledy ' + fmt(p.lastSeen)} · hraje od ${fmt(p.created)}${p.banned ? ' · <span class="warn">zablokován</span>' : ''}</div>
        <div class="pp-pills"><span class="lvl-badge">Úroveň ${p.level}</span><span class="pill">⭐ ${p.xp} XP</span><span class="pill">🏆 #${p.rank}</span></div>
        <div class="muted">Zbraň: ${CATALOG.gun(p.gun).name}</div></div></div>
      <h4>Statistiky</h4>
      <div class="pp-grid"><div><span>Zápasy / výhry</span><b>${s.matches} / ${s.wins}</b></div><div><span>Rekord slov/min</span><b>${p.best.practice_words || 0}</b></div>
        <div><span>Hvězdy z tréninku</span><b>⭐ ${p.stars}</b></div><div><span>Odehrané hry</span><b>${s.games}</b></div>
        <div><span>Otevřené bedny</span><b>${s.opened}</b></div><div><span>Předměty</span><b>${p.items.skins + p.items.accs + p.items.guns} / ${p.items.totalSkins + p.items.totalAccs + p.items.totalGuns}</b></div></div>
      <h4>Rekordy ve hrách</h4><div class="pp-grid">${games}</div>
      ${p.name !== Profile.d.name && p.online ? `<div class="row-btns"><button class="btn primary" id="pp-duel">⚔️ Vyzvat na 1v1</button></div>` : ''}`;
    const duel = $('#pp-duel');
    if (duel) duel.onclick = async () => {
      Net.send({ t: 'online' });
      const once = list => { const o = list.players.find(x => x.name === p.name); if (o) Net.send({ t: 'challenge', to: o.cid }); else toast('Hráč už není online.', 'bad'); };
      Social.pendingDuel = once;
    };
    const cv = $('#pp-avatar'), ctx = cv.getContext('2d');
    cancelAnimationFrame(this.raf);
    const loop = () => { ctx.clearRect(0, 0, 150, 150); Avatar.draw(ctx, 75, 82, 92, p); this.raf = requestAnimationFrame(loop); };
    loop();
  },
  close() { cancelAnimationFrame(this.raf); $('#profile-modal').classList.add('hidden'); },
};

const App = {
  cur: null, next: null, started: false,
  screens: { home: Home, practice: Practice, games: Games, world: World, versus: Matchmaking, match: Match, shop: Shop, wardrobe: Wardrobe, leaderboard: Leaderboard, admin: Admin },
  init() {
    Sfx.init();
    Typer.init();
    World.init(); Matchmaking.init(); Match.init(); Social.init(); Shop.init(); Admin.init(); Effects.init();
    $$('[data-go]').forEach(b => b.addEventListener('click', () => App.show(b.dataset.go)));
    $('#case-close').onclick = () => Shop.closeModal();
    $('#mute-btn').textContent = Sfx.muted ? '🔇' : '🔊';
    $('#login-pass').addEventListener('keydown', e => { if (e.key === 'Enter') Auth.submit(this.loginMode); });
    this.setLoginMode('login');
    Net.on('profile', m => Profile.set(m.profile));
    Net.on('auth_ok', m => Profile.set(m.profile));
    Net.on('auth_fail', m => { Auth.set(null); this.showLogin(m.reason || 'Přihlášení vypršelo, přihlas se znovu.'); });
    Net.on('reward_ok', m => { if (m.amount > 0) toast(`+${m.amount} XP`, 'good'); });
    Net.on('kicked', m => { Net.kicked = true; Auth.set(null); this.showLogin(m.reason); });
    if (!Auth.token()) this.showLogin();
    Net.connect();
  },
  loginMode: 'login',
  setLoginMode(m) {
    this.loginMode = m;
    $$('.login-tab').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    $('#login-btn').textContent = m === 'login' ? 'Přihlásit se' : 'Vytvořit účet';
    $('#login-hint').textContent = m === 'login' ? 'Nemáš účet? Klikni na „Registrace“.' : 'Jméno 3–16 znaků (a–z, 0–9, _), heslo aspoň 4 znaky. První účet na serveru je admin.';
  },
  showLogin(msg) {
    $('#login-screen').classList.remove('hidden');
    $('#login-err').textContent = msg || '';
    setTimeout(() => $('#login-user').focus(), 50);
  },
  loggedIn() {
    $('#login-screen').classList.add('hidden');
    $('#nav-admin').classList.toggle('hidden', !Profile.d.admin);
    if (!this.started) { this.started = true; this.show('home', true); }
  },
  refresh() {
    $('#nav-admin').classList.toggle('hidden', !Profile.d.admin);
    const s = this.screens[this.cur];
    if (s && s.refresh) s.refresh();
  },
  show(name, force) {
    if (!Profile.d) return;
    if (name === 'admin' && !Profile.d.admin) return;
    if (this.cur === name && !force) return;
    if (this.cur === 'match' && Match.m && !Match.m.over && !force && !confirm('Opravdu chceš opustit zápas? Prohraješ.')) return;
    this.next = name;
    const prev = this.screens[this.cur];
    if (prev && prev.onHide && this.cur !== name) prev.onHide();
    this.cur = name;
    $$('.screen').forEach(s => s.classList.toggle('hidden', s.id !== 'scr-' + name));
    $$('nav [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === name || (name === 'match' && b.dataset.go === 'versus')));
    const s = this.screens[name];
    if (s && s.onShow) s.onShow();
    Net.send({ t: 'screen', s: name });
    window.scrollTo(0, 0);
  },
  updateHud() {
    $('#hud-net').className = 'net-dot ' + (Net.open ? 'on' : 'off');
    $('#hud-net').title = Net.open ? 'Připojeno k serveru' : 'Odpojeno';
    if (!Profile.d) return;
    $('#hud-level').textContent = Profile.level();
    $('#hud-coins').textContent = Profile.d.coins;
    $('#hud-score').textContent = Profile.d.xp;
    $('#hud-name').textContent = Profile.d.name;
  },
};

window.addEventListener('DOMContentLoaded', () => App.init());
