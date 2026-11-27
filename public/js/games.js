// Hry – ničení psaním. Špatné písmeno = červené bliknutí a ztráta comba.
const GAME_INFO = {
  meteor:   { kind: 'words',   lives: 5,  desc: 'Sestřeluj meteority dřív, než dopadnou na město. Zlaté meteority = power-upy.' },
  castle:   { kind: 'words',   lives: 10, desc: 'Skřeti, rytíři a obři útočí na hrad. Obr má dvě slova!' },
  invaders: { kind: 'words',   lives: 5,  desc: 'Vlny vetřelců klesají k zemi. Sestřel je všechny, UFO nese bonus.' },
  gun:      { kind: 'words',   lives: 5,  desc: 'Piš slova u šipek a pohybuj se, uhýbej kulkám a piš slova nad nepřáteli = střelba. Zbraň z bedny!' },
  balloon:  { kind: 'letters', lives: 5,  desc: 'Praskej balónky s písmeny, než uletí.' },
  fruit:    { kind: 'letters', lives: 5,  desc: 'Krájej létající ovoce písmeny. Bombu nekrájej!' },
};
const POWERS = { bomb: { icon: '💣', name: 'Bomba!' }, freeze: { icon: '❄️', name: 'Zmrazení!' }, heal: { icon: '❤️', name: '+1 život' } };
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOf = a => a[Math.floor(Math.random() * a.length)];

const Games = {
  W: 960, H: 560,
  onShow() { this.menu(); },
  onHide() { this.quit(); },

  menu() {
    this.quit();
    $('#games-menu').classList.remove('hidden');
    $('#games-play').classList.add('hidden');
    const el = $('#games-list'); el.innerHTML = '';
    for (const g of CATALOG.GAMES) {
      const info = GAME_INFO[g.id];
      const c = document.createElement('div');
      c.className = 'game-card';
      c.innerHTML = `<div class="game-icon">${g.icon}</div><h3>${g.name} <span class="tag">${info.kind === 'words' ? 'slova' : 'písmena'}</span></h3><p>${info.desc}</p>
        <div class="muted">Tvůj rekord: <b>${Profile.d.best['game_' + g.id] || 0}</b></div>
        <div class="row-btns left"><button class="btn primary">Hrát</button><button class="btn small" data-lb="${g.id}">🏆 Žebříček</button></div>`;
      $('.btn.primary', c).onclick = () => this.start(g.id);
      $('[data-lb]', c).onclick = () => { App.show('leaderboard'); Leaderboard.load('game_' + g.id); };
      el.appendChild(c);
    }
  },

  start(id) {
    this.quit();
    this.id = id; this.info = GAME_INFO[id]; this.def = DEFS[id];
    this.name = CATALOG.GAMES.find(g => g.id === id).name;
    $('#games-menu').classList.add('hidden');
    $('#games-play').classList.remove('hidden');
    $('#game-over').classList.add('hidden');
    $('#game-title').textContent = this.name;
    const cv = $('#game-canvas'), dpr = window.devicePixelRatio || 1;
    cv.width = this.W * dpr; cv.height = this.H * dpr;
    this.ctx = cv.getContext('2d'); this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(this, {
      targets: [], parts: [], shots: [], texts: [], bullets: [], active: null,
      score: 0, combo: 0, best: 0, lives: this.info.lives, maxLives: this.info.lives,
      time: 0, spawnT: 1, kills: 0, typed: 0, miss: 0, over: false, paused: false, shake: 0,
      slowUntil: 0, wave: 1, banner: null,
    });
    this.stars = Array.from({ length: 90 }, () => ({ x: Math.random() * this.W, y: Math.random() * this.H, s: Math.random() * 1.8 + 0.3 }));
    this.clouds = Array.from({ length: 6 }, () => ({ x: Math.random() * this.W, y: 40 + Math.random() * 160, s: 0.6 + Math.random() * 0.8 }));
    if (this.def.init) this.def.init(this);
    this.showBanner(this.name);
    this.last = performance.now();
    Typer.start({ char: ch => this.onChar(ch), escape: () => this.togglePause(), back: () => { if (this.active && !this.active.dir) { this.active.typed = 0; this.active = null; } } });
    const loop = now => {
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (!this.paused && !this.over) this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  quit() { cancelAnimationFrame(this.raf); this.raf = 0; Typer.stop(); },
  togglePause() { if (!this.over) this.paused = !this.paused; },
  toggleMute() { $('#mute-btn').textContent = Sfx.toggle() ? '🔇' : '🔊'; },
  diff() { return 1 + this.time / 40; },
  slowF() { return this.time < this.slowUntil ? 0.35 : 1; },
  showBanner(text) { this.banner = { text, life: 1.8 }; },

  // ---------- slova ----------
  pickWord() {
    const d = this.diff(), r = Math.random();
    if (d < 1.4) return CZ_WORDS.random(r < 0.7 ? CZ_WORDS.short : CZ_WORDS.medium);
    if (d < 2.2) return CZ_WORDS.random(r < 0.35 ? CZ_WORDS.short : r < 0.85 ? CZ_WORDS.medium : CZ_WORDS.long);
    return CZ_WORDS.random(r < 0.2 ? CZ_WORDS.short : r < 0.65 ? CZ_WORDS.medium : CZ_WORDS.long);
  },
  // první písmeno se nesmí shodovat s jiným cílem
  uniqueWord(gen) {
    for (let i = 0; i < 25; i++) { const w = gen(); if (!this.targets.some(t => t.text && t.text[0] === w[0])) return w; }
    return gen();
  },
  uniqueLetter() {
    const used = new Set(this.targets.map(t => t.text));
    const free = CZ_WORDS.letters.filter(l => !used.has(l));
    return pickOf(free.length ? free : CZ_WORDS.letters);
  },
  maybePower(t, chance) { if (Math.random() < chance) t.power = pickOf(Object.keys(POWERS)); return t; },

  // ---------- vstup ----------
  onChar(ch) {
    if (this.over || this.paused) return;
    if (this.info.kind === 'letters') {
      const cand = this.targets.filter(t => !t.dead && Typer.same(ch, t.text)).sort((a, b) => this.danger(b) - this.danger(a))[0];
      if (!cand) return this.onMiss();
      this.typed++;
      return this.def.complete ? this.def.complete(this, cand) : this.destroy(cand);
    }
    if (ch === ' ' && !(this.active && this.active.text[this.active.typed] === ' ')) return;
    if (!this.active) {
      const cands = this.targets.filter(t => !t.dead && t.text && Typer.same(ch, t.text[0]));
      if (!cands.length) return this.onMiss();
      cands.sort((a, b) => this.danger(b) - this.danger(a));
      this.active = cands[0]; this.active.typed = 0;
    }
    const t = this.active;
    if (Typer.same(ch, t.text[t.typed])) {
      t.typed++; this.typed++;
      Sfx.play(t.dir || this.def.shotOnType === false ? 'key' : 'shoot');
      if (!t.dir && this.def.shotOnType !== false) this.fire(t, false);
      if (t.typed >= t.text.length) { this.active = null; this.def.complete ? this.def.complete(this, t) : this.destroy(t); }
    } else this.onMiss();
  },
  danger(t) { return this.def.danger ? this.def.danger(t) : t.y; },
  onMiss() {
    this.miss++; this.combo = 0; this.shake = Math.max(this.shake, 3);
    Typer.flash($('#games-play .canvas-wrap'));
  },

  // ---------- efekty ----------
  origin() { return this.def.origin ? this.def.origin(this) : { x: this.W / 2, y: this.H - 70 }; },
  fire(t, final, color, width) {
    const o = this.origin();
    this.shots.push({ x1: o.x, y1: o.y, x2: t.x, y2: t.y, life: 0.12, final, color, width });
  },
  destroy(t, chain) {
    if (t.dead) return;
    t.dead = true;
    const i = this.targets.indexOf(t); if (i >= 0) this.targets.splice(i, 1);
    if (this.active === t) this.active = null;
    this.kills++; this.combo++; this.best = Math.max(this.best, this.combo);
    const mult = 1 + Math.min(this.combo, 30) / 10;
    const pts = Math.round((t.points || t.text.length * 10) * mult * (t.bonus || 1));
    this.score += pts;
    this.texts.push({ x: t.x, y: t.y - 20, text: '+' + pts, life: 0.9 });
    this.explode(t.x, t.y, this.def.colors ? this.def.colors(t) : ['#ffb347', '#ff6b35', '#ffe066'], t.big ? 60 : 26);
    if (!chain && this.info.kind === 'words' && this.def.shotOnType !== false) this.fire(t, true);
    this.shake = Math.max(this.shake, t.big ? 10 : 4);
    Sfx.play(this.info.kind === 'letters' ? 'pop' : 'boom');
    if (t.power) this.applyPower(t.power, t);
  },
  applyPower(p, t) {
    Sfx.play('power');
    this.showBanner(POWERS[p].icon + ' ' + POWERS[p].name);
    if (p === 'heal') this.lives = Math.min(this.maxLives, this.lives + 1);
    if (p === 'freeze') this.slowUntil = this.time + 5;
    if (p === 'bomb') {
      this.flashScreen = 0.4;
      for (const o of [...this.targets]) if (!o.dir && !o.bomb && o !== t) this.destroy(o, true);
      this.bullets = [];
    }
  },
  explode(x, y, cols, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 240;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.6, c: cols[i % cols.length], r: 2 + Math.random() * 4 });
    }
  },
  hurt(n, t) {
    this.lives -= n; this.combo = 0; this.shake = 12;
    Sfx.play('hurt');
    Typer.flash($('#games-play .canvas-wrap'));
    if (t) { t.dead = true; const i = this.targets.indexOf(t); if (i >= 0) this.targets.splice(i, 1); if (this.active === t) this.active = null; }
    if (this.lives <= 0) { this.lives = 0; this.gameOver(); }
  },

  // ---------- smyčka ----------
  update(dt) {
    this.time += dt;
    if (this.def.waves !== false && Math.floor(this.time / 30) + 1 > this.wave) { this.wave++; this.showBanner(`Vlna ${this.wave}`); }
    this.spawnT -= dt * this.slowF();
    if (this.spawnT <= 0) this.spawnT = this.def.spawn(this);
    this.def.update(this, dt, dt * this.slowF());
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.vx *= 0.98; p.life -= dt; }
    this.parts = this.parts.filter(p => p.life > 0);
    this.shots.forEach(s => (s.life -= dt)); this.shots = this.shots.filter(s => s.life > 0);
    this.texts.forEach(s => { s.life -= dt; s.y -= 40 * dt; }); this.texts = this.texts.filter(s => s.life > 0);
    if (this.banner) { this.banner.life -= dt; if (this.banner.life <= 0) this.banner = null; }
    if (this.flashScreen) this.flashScreen = Math.max(0, this.flashScreen - dt);
    this.shake = Math.max(0, this.shake - dt * 30);
  },

  gameOver() {
    if (this.over) return;
    this.over = true;
    const xp = Math.round(this.score / 10);
    const key = 'game_' + this.id;
    const isBest = this.score > (Profile.d.best[key] || 0);
    Profile.reward('game', { amount: xp, best: { key, val: this.score } });
    Sfx.play('hurt');
    const acc = this.typed + this.miss ? Math.round((100 * this.typed) / (this.typed + this.miss)) : 100;
    const el = $('#game-over');
    el.innerHTML = `<h2>Konec hry ${isBest ? '<span class="new-badge">Nový rekord</span>' : ''}</h2>
      <div class="big-stats"><div><b>${this.score}</b><span>skóre</span></div><div><b>${this.kills}</b><span>zničeno</span></div>
      <div><b>${this.best}×</b><span>nejlepší combo</span></div><div><b>${acc}%</b><span>přesnost</span></div><div><b>+${Math.min(1500, xp)}</b><span>XP</span></div></div>
      <div class="row-btns"><button class="btn primary" id="go-again">Hrát znovu (Enter)</button><button class="btn" id="go-lb">🏆 Žebříček</button><button class="btn" id="go-menu">Zpět na hry</button></div>`;
    el.classList.remove('hidden');
    $('#go-again').onclick = () => this.start(this.id);
    $('#go-menu').onclick = () => this.menu();
    $('#go-lb').onclick = () => { App.show('leaderboard'); Leaderboard.load(key); };
    Typer.start({ enter: () => this.start(this.id), escape: () => this.menu() });
  },

  // ---------- kreslení ----------
  draw() {
    const ctx = this.ctx, W = this.W, H = this.H, T = performance.now() / 1000;
    ctx.save();
    if (this.shake) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    this.def.bg(this, ctx, T);
    for (const t of this.targets) this.def.drawTarget(this, ctx, t, T);
    if (this.def.drawOver) this.def.drawOver(this, ctx, T);
    for (const s of this.shots) {
      ctx.strokeStyle = s.color || (this.id === 'meteor' || this.id === 'invaders' ? '#5af0ff' : '#ffe696');
      ctx.globalAlpha = Math.min(1, s.life * 8);
      ctx.lineWidth = s.width || (s.final ? 5 : 2.5);
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of this.parts) { ctx.globalAlpha = Math.min(1, p.life / 0.4); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (const t of this.targets) if (this.info.kind === 'words') this.drawLabel(ctx, t); else if (this.def.drawLetter) this.def.drawLetter(this, ctx, t); else this.drawLetter(ctx, t);
    ctx.font = 'bold 20px Nunito, sans-serif'; ctx.textAlign = 'center';
    for (const s of this.texts) { ctx.globalAlpha = Math.min(1, s.life * 2); ctx.fillStyle = s.color || '#ffe066'; ctx.fillText(s.text, s.x, s.y); }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (this.time < this.slowUntil) { ctx.fillStyle = 'rgba(120,200,255,.15)'; ctx.fillRect(0, 0, W, H); }
    if (this.flashScreen) { ctx.fillStyle = `rgba(255,255,255,${this.flashScreen * 2})`; ctx.fillRect(0, 0, W, H); }
    if (this.banner) {
      ctx.globalAlpha = Math.min(1, this.banner.life * 2);
      ctx.font = 'bold 46px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.fillStyle = '#fff';
      ctx.strokeText(this.banner.text, W / 2, H / 2 - 40); ctx.fillText(this.banner.text, W / 2, H / 2 - 40);
      ctx.globalAlpha = 1;
    }
    this.drawHud(ctx, W);
    if (this.paused) {
      ctx.fillStyle = 'rgba(10,12,30,.6)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 44px Nunito, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Pauza', W / 2, H / 2); ctx.font = '18px Nunito, sans-serif'; ctx.fillText('Esc pro pokračování', W / 2, H / 2 + 34);
    }
  },
  drawHud(ctx, W) {
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, 0, W, 40);
    ctx.font = 'bold 18px Nunito, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
    ctx.fillText(`Skóre: ${this.score}`, 14, 27);
    ctx.fillText(`Combo: ${this.combo}×`, 180, 27);
    if (this.time < this.slowUntil) { ctx.fillStyle = '#7fd4ff'; ctx.fillText(`❄️ ${Math.ceil(this.slowUntil - this.time)} s`, 320, 27); }
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
    const heart = this.id === 'castle' ? '🛡️' : '❤️';
    ctx.fillText(this.maxLives > 6 ? `${heart} × ${this.lives}` : heart.repeat(this.lives) + '🖤'.repeat(Math.max(0, this.maxLives - this.lives)), W - 14, 27);
    ctx.textAlign = 'center'; ctx.fillStyle = '#9fb3ff';
    ctx.fillText(`Vlna ${this.wave}`, W / 2, 27);
  },
  labelPos(t) { return this.def.labelPos ? this.def.labelPos(t) : { x: t.x, y: t.y - (t.size || 30) - 12 }; },
  drawLabel(ctx, t) {
    const small = !!t.dir;
    ctx.font = small ? 'bold 15px Nunito, sans-serif' : 'bold 19px Nunito, sans-serif';
    ctx.textAlign = 'left';
    const icon = t.power ? POWERS[t.power].icon + ' ' : t.dir ? { left: '← ', right: '→ ', up: '↑ ', down: '↓ ' }[t.dir] : '';
    const iw = ctx.measureText(icon).width, tw = ctx.measureText(t.text).width + iw;
    const p = this.labelPos(t);
    const x = p.x - tw / 2, y = p.y;
    const act = this.active === t;
    ctx.fillStyle = t.dir ? (act ? 'rgba(20,60,90,.95)' : 'rgba(20,50,80,.8)') : act ? 'rgba(20,20,40,.92)' : 'rgba(20,20,40,.72)';
    ctx.strokeStyle = t.power ? '#ffd700' : act ? '#5ff5ff' : t.dir ? '#5fb4ff' : 'rgba(255,255,255,.15)';
    ctx.lineWidth = t.power ? 3 : 2;
    const h = small ? 24 : 28;
    const r = new Path2D(); r.roundRect(x - 8, y - h + 8, tw + 16, h, 8); ctx.fill(r); ctx.stroke(r);
    ctx.fillStyle = '#9fd8ff'; ctx.fillText(icon, x, y);
    const done = t.text.slice(0, t.typed);
    ctx.fillStyle = '#ffe066'; ctx.fillText(done, x + iw, y);
    ctx.fillStyle = '#fff'; ctx.fillText(t.text.slice(t.typed), x + iw + ctx.measureText(done).width, y);
  },
  drawLetter(ctx, t) {
    ctx.font = 'bold 30px Nunito, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 5;
    ctx.strokeText(t.text, t.x, t.y + 10); ctx.fillText(t.text, t.x, t.y + 10);
  },
};

// ---------- společné pozadí ----------
function drawSpace(G, ctx, T) {
  const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#070923'); g.addColorStop(1, '#241a4d');
  ctx.fillStyle = g; ctx.fillRect(-20, -20, G.W + 40, G.H + 40);
  for (const s of G.stars) { ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.4 * Math.sin(T * 2 + s.x)})`; ctx.fillRect(s.x, (s.y + T * 8 * s.s) % G.H, s.s, s.s); }
}
function drawCannon(G, ctx, color = '#8fa3ff') {
  const o = G.origin();
  let ang = -Math.PI / 2;
  if (G.active) ang = Math.atan2(G.active.y - o.y, G.active.x - o.x);
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(ang); ctx.fillStyle = color; ctx.fillRect(0, -7, 46, 14); ctx.restore();
  ctx.fillStyle = '#5c6bc0'; ctx.beginPath(); ctx.arc(o.x, o.y, 24, Math.PI, 0); ctx.fill();
  ctx.fillRect(o.x - 34, o.y, 68, 22);
  Avatar.draw(ctx, o.x, o.y + 4, 30, Profile.look(), performance.now() / 1000, { shadow: false });
}
function powerGlow(ctx, t, r) {
  if (!t.power) return;
  ctx.save(); ctx.shadowColor = '#ffd700'; ctx.shadowBlur = 25; ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, 7); ctx.stroke(); ctx.restore();
}

// ---------- definice her ----------
const DEFS = {
  meteor: {
    spawn(G) {
      const d = G.diff(), text = G.uniqueWord(() => G.pickWord());
      G.targets.push(G.maybePower({ text, typed: 0, x: rnd(60, G.W - 60), y: -30, vx: rnd(-10, 10), vy: 22 + d * 14 + rnd(0, 10), r: 18 + text.length * 2, rot: 0, vr: rnd(-1, 1) }, 0.08));
      return Math.max(0.75, 2.6 - d * 0.45) * rnd(0.8, 1.2);
    },
    update(G, dt, sdt) {
      for (const t of [...G.targets]) {
        t.x += t.vx * sdt; t.y += t.vy * sdt; t.rot += t.vr * sdt;
        if (t.x < 40 || t.x > G.W - 40) t.vx *= -1;
        if (t.y > G.H - 60) { G.explode(t.x, G.H - 60, ['#ff6b35', '#ffe066', '#555'], 40); G.hurt(1, t); }
      }
    },
    labelPos: t => ({ x: t.x, y: t.y + t.r + 26 }),
    colors: () => ['#ffb347', '#ff6b35', '#ffe066', '#888'],
    bg(G, ctx, T) {
      drawSpace(G, ctx, T);
      ctx.fillStyle = '#151a38';
      for (let i = 0; i < 24; i++) { const bh = 30 + ((i * 37) % 60); ctx.fillRect(i * 40, G.H - 60 - bh, 36, bh + 60); }
      ctx.fillStyle = '#ffd96a';
      for (let i = 0; i < 24; i++) for (let j = 0; j < 3; j++) if ((i * 7 + j * 3) % 4) ctx.fillRect(i * 40 + 8 + (j % 2) * 14, G.H - 70 - j * 16, 6, 6);
      ctx.fillStyle = '#2c2f5a'; ctx.fillRect(0, G.H - 50, G.W, 50);
      drawCannon(G, ctx);
    },
    drawTarget(G, ctx, t) {
      const g = ctx.createLinearGradient(t.x, t.y, t.x - t.vx, t.y - t.vy * 2.4);
      g.addColorStop(0, t.power ? 'rgba(255,215,0,.9)' : 'rgba(255,140,50,.9)'); g.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(t.x - t.r * 0.8, t.y); ctx.lineTo(t.x - t.vx * 1.2, t.y - t.vy * 2.4); ctx.lineTo(t.x + t.r * 0.8, t.y); ctx.fill();
      ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.rot);
      ctx.fillStyle = t.power ? '#c9a227' : '#7a6450'; ctx.beginPath();
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, rr = t.r * (0.82 + ((i * 37) % 10) / 50); i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(t.r * 0.3, -t.r * 0.2, t.r * 0.22, 0, 7); ctx.arc(-t.r * 0.35, t.r * 0.3, t.r * 0.15, 0, 7); ctx.fill();
      ctx.restore();
      powerGlow(ctx, t, t.r + 6);
    },
  },

  castle: {
    origin: () => ({ x: 120, y: 250 }),
    spawn(G) {
      const d = G.diff();
      const boss = G.kills > 0 && G.kills % 12 === 0 && !G.targets.some(t => t.type === 'ogre');
      const type = boss ? 'ogre' : Math.random() < 0.25 + d * 0.05 ? 'knight' : 'goblin';
      const text = type === 'ogre' ? CZ_WORDS.random(CZ_WORDS.long) + ' ' + CZ_WORDS.random(CZ_WORDS.medium)
        : G.uniqueWord(() => CZ_WORDS.random(type === 'knight' ? CZ_WORDS.medium.concat(CZ_WORDS.long) : CZ_WORDS.short));
      const speed = { goblin: 34, knight: 24, ogre: 14 }[type] * (0.9 + d * 0.18);
      const t = { text, type, typed: 0, x: G.W + 30, y: 300 + Math.floor(Math.random() * 4) * 58, vx: -speed, dmg: type === 'ogre' ? 4 : type === 'knight' ? 2 : 1, walk: Math.random() * 6, big: type === 'ogre', size: type === 'ogre' ? 58 : 34, points: type === 'ogre' ? 300 : undefined };
      if (type !== 'ogre') G.maybePower(t, 0.07);
      G.targets.push(t);
      if (boss) G.showBanner('Pozor, obr!');
      return Math.max(0.9, 2.8 - d * 0.45) * rnd(0.8, 1.2);
    },
    update(G, dt, sdt) {
      for (const t of [...G.targets]) {
        t.x += t.vx * sdt; t.walk += sdt * 8;
        if (t.x < 190) { G.explode(190, t.y, ['#aaa', '#777', '#c33'], 30); G.hurt(t.dmg, t); }
      }
    },
    danger: t => -t.x,
    colors: t => t.type === 'ogre' ? ['#7a9e5a', '#c33', '#ffe066'] : ['#7bd389', '#3d5a40', '#ffe066'],
    bg(G, ctx, T) {
      const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#87cefa'); g.addColorStop(0.45, '#cdeeff'); g.addColorStop(0.46, '#7cc46b'); g.addColorStop(1, '#4f9a45');
      ctx.fillStyle = g; ctx.fillRect(-20, -20, G.W + 40, G.H + 40);
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (const c of G.clouds) { const x = (c.x + T * 12 * c.s) % (G.W + 200) - 100; ctx.beginPath(); ctx.arc(x, c.y * 0.6, 22 * c.s, 0, 7); ctx.arc(x + 24 * c.s, c.y * 0.6 - 8, 26 * c.s, 0, 7); ctx.arc(x + 50 * c.s, c.y * 0.6, 20 * c.s, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(0,0,0,.07)'; for (let i = 0; i < 4; i++) ctx.fillRect(190, 318 + i * 58, G.W, 6);
      ctx.fillStyle = '#9aa0a6'; ctx.fillRect(30, 190, 160, 330);
      ctx.fillStyle = '#80868b'; ctx.fillRect(20, 130, 70, 390); ctx.fillRect(130, 130, 70, 390);
      ctx.fillStyle = '#9aa0a6'; for (let i = 0; i < 4; i++) { ctx.fillRect(20 + i * 18, 115, 12, 15); ctx.fillRect(130 + i * 18, 115, 12, 15); }
      ctx.fillStyle = '#4a3428'; ctx.beginPath(); ctx.arc(110, 470, 30, Math.PI, 0); ctx.fillRect(80, 470, 60, 50); ctx.fill();
      ctx.fillStyle = '#c62828'; ctx.beginPath(); ctx.moveTo(55, 130); ctx.lineTo(55, 80); ctx.lineTo(85, 92 + Math.sin(T * 4) * 4); ctx.lineTo(55, 104); ctx.fill();
      ctx.fillStyle = '#333'; ctx.fillRect(54, 78, 3, 52);
      Avatar.draw(ctx, 120, 232, 40, Profile.look(), T);
    },
    drawTarget(G, ctx, t) {
      const s = t.type === 'ogre' ? 2.2 : t.type === 'knight' ? 1.3 : 1;
      const bob = Math.abs(Math.sin(t.walk)) * 3 * s;
      ctx.save(); ctx.translate(t.x, t.y - bob);
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(0, 18 * s + bob, 14 * s, 4 * s, 0, 0, 7); ctx.fill();
      const body = t.type === 'ogre' ? '#7a9e5a' : t.type === 'knight' ? '#b0bec5' : '#6abf4b';
      ctx.fillStyle = body; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 4 * s, 12 * s, 14 * s, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -14 * s, 10 * s, 0, 7); ctx.fill(); ctx.stroke();
      if (t.type === 'knight') { ctx.fillStyle = '#78909c'; ctx.fillRect(-10 * s, -18 * s, 20 * s, 5 * s); ctx.fillStyle = '#c62828'; ctx.fillRect(-2 * s, -30 * s, 4 * s, 8 * s); }
      if (t.type === 'goblin') { ctx.fillStyle = body; for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(k * 8 * s, -16 * s); ctx.lineTo(k * 18 * s, -22 * s); ctx.lineTo(k * 8 * s, -10 * s); ctx.fill(); } }
      ctx.fillStyle = t.type === 'ogre' ? '#ff3b30' : '#fff';
      ctx.beginPath(); ctx.arc(-4 * s, -15 * s, 2.2 * s, 0, 7); ctx.arc(4 * s, -15 * s, 2.2 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.moveTo(-12 * s, 2 * s); ctx.lineTo(-20 * s, -8 * s + Math.sin(t.walk) * 4); ctx.stroke();
      ctx.restore();
      powerGlow(ctx, t, 26);
    },
  },

  invaders: {
    waves: false,
    init(G) { G.inv = { dir: 1, speed: 30, delay: 0.5 }; G.wave = 0; },
    spawnWave(G) {
      G.wave++; G.showBanner(`Vlna ${G.wave}`);
      const rows = Math.min(2 + Math.floor(G.wave / 2), 4), cols = 6;
      G.inv.speed = 22 + G.wave * 6; G.inv.dir = 1;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const list = r === 0 && G.wave > 2 ? CZ_WORDS.medium : CZ_WORDS.short;
        G.targets.push({ alien: true, row: r, text: G.uniqueWord(() => CZ_WORDS.random(list)), typed: 0, x: 170 + c * 115, y: 80 + r * 62, size: 22, phase: Math.random() * 6 });
      }
    },
    spawn(G) {
      if (G.wave > 0 && !G.targets.some(t => t.ufo)) G.targets.push({ ufo: true, power: pickOf(Object.keys(POWERS)), text: G.uniqueWord(() => CZ_WORDS.random(CZ_WORDS.medium)), typed: 0, x: -50, y: 58, vx: 90, size: 20, points: 150 });
      return rnd(12, 18);
    },
    update(G, dt, sdt) {
      const aliens = G.targets.filter(t => t.alien);
      if (!aliens.length) {
        G.inv.delay -= dt;
        if (G.inv.delay <= 0) { this.spawnWave(G); G.inv.delay = 1.5; }
      } else {
        let edge = false;
        for (const a of aliens) { a.x += G.inv.dir * G.inv.speed * sdt; if (a.x < 50 || a.x > G.W - 50) edge = true; }
        if (edge) { G.inv.dir *= -1; for (const a of aliens) { a.x = Math.max(50, Math.min(G.W - 50, a.x)); a.y += 18; } }
        for (const a of aliens) if (a.y > G.H - 120) { G.explode(a.x, a.y, ['#7cff6b', '#fff'], 30); G.hurt(1, a); }
      }
      for (const u of G.targets.filter(t => t.ufo)) { u.x += u.vx * sdt; if (u.x > G.W + 60) { u.dead = true; G.targets.splice(G.targets.indexOf(u), 1); if (G.active === u) G.active = null; } }
    },
    colors: t => t.ufo ? ['#ffd700', '#fff'] : ['#7cff6b', '#5ff5ff', '#ff6bd6'],
    bg(G, ctx, T) {
      drawSpace(G, ctx, T);
      ctx.strokeStyle = 'rgba(255,90,120,.4)'; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.moveTo(0, G.H - 120); ctx.lineTo(G.W, G.H - 120); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#1d2250'; ctx.fillRect(0, G.H - 40, G.W, 40);
      drawCannon(G, ctx, '#7cff6b');
    },
    drawTarget(G, ctx, t, T) {
      if (t.ufo) {
        ctx.fillStyle = '#c0c8ff'; ctx.beginPath(); ctx.ellipse(t.x, t.y, 34, 11, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(120,220,255,.8)'; ctx.beginPath(); ctx.arc(t.x, t.y - 6, 14, Math.PI, 0); ctx.fill();
        for (let i = -2; i <= 2; i++) { ctx.fillStyle = (Math.floor(T * 6) + i) % 2 ? '#ffd700' : '#ff4d4d'; ctx.beginPath(); ctx.arc(t.x + i * 12, t.y + 2, 3, 0, 7); ctx.fill(); }
        return powerGlow(ctx, t, 38);
      }
      const col = ['#7cff6b', '#5ff5ff', '#ff6bd6', '#ffd166'][t.row % 4];
      const s = 3.2, legs = Math.floor(T * 3 + t.phase) % 2;
      const px = [
        '..x.....x..', '...x...x...', '..xxxxxxx..', '.xx.xxx.xx.', 'xxxxxxxxxxx', 'x.xxxxxxx.x', 'x.x.....x.x',
        legs ? '...xx.xx...' : '.xx.....xx.',
      ];
      ctx.fillStyle = col;
      px.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === 'x') ctx.fillRect(t.x - 5.5 * s + rx * s, t.y - 4 * s + ry * s, s, s); }));
    },
  },

  gun: {
    waves: true,
    shotOnType: false,
    COLS: 7, ROWS: 3,
    cell(c, r) { return { x: 150 + c * 110, y: 395 + r * 62 }; },
    init(G) {
      const p = this.cell(3, 1);
      G.pl = { col: 3, row: 1, x: p.x, y: p.y, ang: -Math.PI / 2, kick: 0 };
      G.gunDef = CATALOG.gun(Profile.d.gun);
      this.refreshDirs(G);
    },
    refreshDirs(G) {
      for (const t of G.targets.filter(t => t.dir)) { if (G.active === t) G.active = null; G.targets.splice(G.targets.indexOf(t), 1); }
      const pl = G.pl;
      const dirs = [['left', pl.col > 0], ['right', pl.col < this.COLS - 1], ['up', pl.row > 0], ['down', pl.row < this.ROWS - 1]];
      for (const [d, ok] of dirs) if (ok) G.targets.push({ dir: d, text: G.uniqueWord(() => CZ_WORDS.random(CZ_WORDS.short.filter(w => w.length <= 3))), typed: 0, x: pl.x, y: pl.y });
    },
    complete(G, t) {
      if (t.dir) {
        const pl = G.pl;
        if (t.dir === 'left') pl.col--; if (t.dir === 'right') pl.col++; if (t.dir === 'up') pl.row--; if (t.dir === 'down') pl.row++;
        this.refreshDirs(G);
        return;
      }
      if (t.crate) return G.destroy(t, true);
      this.shoot(G, t);
    },
    shoot(G, t) {
      const gun = G.gunDef, pl = G.pl;
      const crit = gun.crit && Math.random() < gun.crit;
      const dmg = gun.dmg * (crit ? 2 : 1);
      pl.ang = Math.atan2(t.y - pl.y, t.x - pl.x); pl.kick = 1;
      const tip = { x: pl.x + Math.cos(pl.ang) * 30, y: pl.y - 20 + Math.sin(pl.ang) * 30 };
      G.shots.push({ x1: tip.x, y1: tip.y, x2: t.x, y2: t.y, life: 0.15, color: gun.color, width: gun.pierce ? 6 : 3.5 });
      Sfx.play(gun.splash ? 'boom' : 'shoot');
      G.texts.push({ x: t.x + 20, y: t.y - 30, text: crit ? `KRIT! -${dmg}` : `-${dmg}`, life: 0.8, color: crit ? '#ff5d7a' : '#fff' });
      const hit = (e, n) => { e.hp -= n; e.hitT = 0.15; if (e.hp <= 0) G.destroy(e, true); };
      hit(t, dmg);
      const enemies = () => G.targets.filter(e => e.enemy && e !== t && !e.dead);
      if (gun.splash) {
        G.explode(t.x, t.y, ['#ff9f43', '#ffe066', '#555'], 30);
        for (const e of enemies()) if (Math.hypot(e.x - t.x, e.y - t.y) < gun.splash) hit(e, 1);
      }
      if (gun.pierce) { const e = pickOf(enemies()); if (e) { G.shots.push({ x1: t.x, y1: t.y, x2: e.x, y2: e.y, life: 0.15, color: gun.color, width: 3 }); hit(e, 1); } }
      if (!t.dead) { t.text = G.uniqueWord(() => this.wordFor(t.kind)); t.typed = 0; }
    },
    wordFor(kind) { return CZ_WORDS.random(kind === 'boss' ? CZ_WORDS.long : kind === 'vojak' || kind === 'terc' ? CZ_WORDS.short : CZ_WORDS.medium); },
    TYPES: {
      vojak:   { hp: 1, rate: 3.4, speed: 40, look: { char: 'kocka', skin: 'cihla', acc: 'ksiltovka' }, size: 40 },
      strelec: { hp: 2, rate: 2.3, speed: 55, look: { char: 'ninja', skin: 'pulnoc', acc: 'slunecni' }, size: 42 },
      tank:    { hp: 4, rate: 3.6, speed: 18, look: { char: 'robot', skin: 'pisek', acc: 'cylindr' }, size: 58 },
      boss:    { hp: 9, rate: 1.5, speed: 30, look: { char: 'drak', skin: 'galaxie', acc: 'rohy' }, size: 74 },
    },
    spawn(G) {
      const d = G.diff();
      const enemies = G.targets.filter(t => t.enemy).length;
      if (G.kills > 0 && G.kills % 15 === 0 && !G.targets.some(t => t.kind === 'boss')) {
        this.addEnemy(G, 'boss'); G.showBanner('BOSS!');
      } else if (Math.random() < 0.18) {
        G.targets.push({ enemy: true, kind: 'terc', hp: 1, maxHp: 1, text: G.uniqueWord(() => this.wordFor('terc')), typed: 0, x: rnd(120, G.W - 120), y: rnd(90, 250), life: 7, size: 24, bonus: 2, points: 40 });
      } else if (Math.random() < 0.08) {
        G.targets.push({ crate: true, power: pickOf(Object.keys(POWERS)), text: G.uniqueWord(() => CZ_WORDS.random(CZ_WORDS.short)), typed: 0, x: rnd(120, G.W - 120), y: rnd(120, 260), life: 8, size: 20, points: 20 });
      } else if (enemies < 3 + d) {
        const r = Math.random();
        this.addEnemy(G, d > 1.8 && r < 0.18 ? 'tank' : d > 1.25 && r < 0.5 ? 'strelec' : 'vojak');
      }
      return Math.max(0.9, 2.6 - d * 0.4) * rnd(0.8, 1.2);
    },
    addEnemy(G, kind) {
      const T = this.TYPES[kind];
      const x = Math.random() < 0.5 ? -30 : G.W + 30;
      G.targets.push({ enemy: true, kind, hp: T.hp, maxHp: T.hp, text: G.uniqueWord(() => this.wordFor(kind)), typed: 0, x, y: rnd(90, 250), tx: rnd(100, G.W - 100), ty: rnd(80, 260), fireT: T.rate * rnd(0.6, 1.2), size: T.size, points: T.hp * 20, big: kind === 'boss' || kind === 'tank', flip: false });
    },
    update(G, dt, sdt) {
      const pl = G.pl, c = this.cell(pl.col, pl.row);
      pl.x += (c.x - pl.x) * Math.min(1, dt * 14); pl.y += (c.y - pl.y) * Math.min(1, dt * 14);
      pl.kick = Math.max(0, pl.kick - dt * 6);
      const off = { left: [-75, 6], right: [75, 6], up: [0, -78], down: [0, 46] };
      for (const t of G.targets) {
        if (t.dir) { t.x = pl.x + off[t.dir][0]; t.y = pl.y + off[t.dir][1]; continue; }
        if (t.hitT) t.hitT = Math.max(0, t.hitT - dt);
        if (t.life !== undefined) { t.life -= sdt; if (t.life <= 0) { t.gone = true; } }
        if (!t.enemy || t.kind === 'terc') continue;
        const T = this.TYPES[t.kind];
        const dx = t.tx - t.x, dy = t.ty - t.y, dist = Math.hypot(dx, dy);
        if (dist < 5) { t.tx = rnd(100, G.W - 100); t.ty = rnd(80, 260); }
        else { t.x += (dx / dist) * T.speed * sdt; t.y += (dy / dist) * T.speed * sdt; t.flip = dx < 0; }
        t.fireT -= sdt;
        if (t.fireT <= 0 && t.x > 0 && t.x < G.W) {
          t.fireT = T.rate * rnd(0.8, 1.2) / Math.min(1.8, 0.8 + G.diff() * 0.2);
          const n = t.kind === 'boss' ? 3 : 1;
          for (let i = 0; i < n; i++) {
            const a = Math.atan2(pl.y - 18 - t.y, pl.x - t.x) + (i - (n - 1) / 2) * 0.28, sp = 150 + G.diff() * 12;
            G.bullets.push({ x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: t.kind === 'tank' ? 9 : 6 });
          }
          Sfx.play('shoot');
        }
      }
      for (const t of G.targets.filter(t => t.gone)) { G.targets.splice(G.targets.indexOf(t), 1); if (G.active === t) G.active = null; }
      for (const b of G.bullets) {
        b.x += b.vx * sdt; b.y += b.vy * sdt;
        if (Math.hypot(b.x - pl.x, b.y - (pl.y - 18)) < 20 + b.r * 0.5) { b.dead = true; G.explode(pl.x, pl.y - 18, ['#ff5d7a', '#fff'], 18); G.hurt(1); }
        if (b.x < -20 || b.x > G.W + 20 || b.y < -20 || b.y > G.H + 20) b.dead = true;
      }
      G.bullets = G.bullets.filter(b => !b.dead);
    },
    danger: t => (t.dir ? -1000 : t.y),
    labelPos(t) { return t.dir ? { x: t.x, y: t.y } : { x: t.x, y: t.y - (t.size || 30) - 14 }; },
    colors: t => t.crate ? ['#ffd700', '#c58b3a'] : t.kind === 'terc' ? ['#ff3b30', '#fff'] : ['#ff5d7a', '#ffe066', '#888'],
    bg(G, ctx, T) {
      ctx.fillStyle = '#c9a66b'; ctx.fillRect(-20, -20, G.W + 40, G.H + 40);
      for (let x = 0; x < G.W; x += 60) for (let y = 40; y < G.H; y += 60) if (((x + y) / 60) % 2 === 0) { ctx.fillStyle = 'rgba(0,0,0,.04)'; ctx.fillRect(x, y, 60, 60); }
      // bedny a sudy jako kulisy
      [[60, 120], [900, 160], [480, 300], [70, 300], [890, 320]].forEach(([x, y], i) => {
        if (i % 2) { ctx.fillStyle = '#8d5a2b'; ctx.fillRect(x - 18, y - 18, 36, 36); ctx.strokeStyle = '#5d3a1a'; ctx.lineWidth = 3; ctx.strokeRect(x - 18, y - 18, 36, 36); ctx.beginPath(); ctx.moveTo(x - 18, y - 18); ctx.lineTo(x + 18, y + 18); ctx.stroke(); }
        else { ctx.fillStyle = '#b23a3a'; ctx.beginPath(); ctx.ellipse(x, y, 16, 20, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#7a2525'; ctx.fillRect(x - 16, y - 4, 32, 4); }
      });
      ctx.fillStyle = 'rgba(40,30,20,.18)'; ctx.fillRect(0, 352, G.W, G.H - 352);
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 352); ctx.lineTo(G.W, 352); ctx.stroke(); ctx.setLineDash([]);
      for (let c = 0; c < this.COLS; c++) for (let r = 0; r < this.ROWS; r++) { const p = this.cell(c, r); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 4, 18, 6, 0, 0, 7); ctx.fill(); }
    },
    drawTarget(G, ctx, t, T) {
      if (t.dir) return;
      if (t.crate) {
        const b = Math.sin(T * 4) * 3;
        ctx.fillStyle = '#e8b04a'; ctx.fillRect(t.x - 16, t.y - 16 + b, 32, 32); ctx.strokeStyle = '#8a5a12'; ctx.lineWidth = 3; ctx.strokeRect(t.x - 16, t.y - 16 + b, 32, 32);
        ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(POWERS[t.power].icon, t.x, t.y + 6 + b);
        return;
      }
      if (t.kind === 'terc') {
        ['#ff3b30', '#fff', '#ff3b30', '#fff'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(t.x, t.y, 22 - i * 5.5, 0, 7); ctx.fill(); });
        ctx.fillStyle = '#6d4c41'; ctx.fillRect(t.x - 2, t.y + 22, 4, 18);
        ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(t.x - 20, t.y + 42, 40 * Math.max(0, t.life / 7), 3);
        return;
      }
      const TT = this.TYPES[t.kind];
      if (t.hitT) { ctx.save(); ctx.globalAlpha = 0.5; }
      Avatar.draw(ctx, t.x, t.y, TT.size, TT.look, T + t.x * 0.01, { moving: true, flip: t.flip });
      if (t.hitT) ctx.restore();
      Avatar.gun(ctx, t.x + (t.flip ? -10 : 10), t.y + 4, Math.atan2(G.pl.y - t.y, G.pl.x - t.x), t.kind === 'boss' ? 'raketomet' : t.kind === 'tank' ? 'brokovnice' : 'pistole', TT.size / 44);
      if (t.maxHp > 1) {
        const w = TT.size;
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(t.x - w / 2, t.y + TT.size * 0.42, w, 5);
        ctx.fillStyle = '#ff5d7a'; ctx.fillRect(t.x - w / 2, t.y + TT.size * 0.42, w * (t.hp / t.maxHp), 5);
      }
    },
    drawOver(G, ctx, T) {
      for (const b of G.bullets) {
        ctx.save(); ctx.shadowColor = '#ff3b30'; ctx.shadowBlur = 12; ctx.fillStyle = '#ff6b4a';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); ctx.restore();
      }
      const pl = G.pl;
      let ang = pl.ang;
      if (G.active && !G.active.dir) ang = Math.atan2(G.active.y - pl.y, G.active.x - pl.x);
      Avatar.draw(ctx, pl.x, pl.y - 18, 48, Profile.look(), T, { flip: Math.cos(ang) < 0 });
      Avatar.gun(ctx, pl.x + Math.cos(ang) * (12 - pl.kick * 6), pl.y - 12 + Math.sin(ang) * 8, ang, G.gunDef.id, 1.1);
    },
  },

  balloon: {
    spawn(G) {
      const d = G.diff();
      G.targets.push({ text: G.uniqueLetter(), typed: 0, x: rnd(50, G.W - 50), y: G.H + 40, vy: -(30 + d * 18 + rnd(0, 15)), hue: Math.floor(Math.random() * 360), sway: Math.random() * 6 });
      return Math.max(0.35, 1.3 - d * 0.22) * rnd(0.75, 1.25);
    },
    update(G, dt, sdt) {
      for (const t of [...G.targets]) { t.y += t.vy * sdt; t.sway += sdt * 2; t.x += Math.sin(t.sway) * 15 * sdt; if (t.y < -50) G.hurt(1, t); }
    },
    danger: t => -t.y,
    colors: t => [`hsl(${t.hue},90%,60%)`, '#fff'],
    bg(G, ctx, T) {
      const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#ff9a8b'); g.addColorStop(0.5, '#ffd3a5'); g.addColorStop(1, '#a8e6cf');
      ctx.fillStyle = g; ctx.fillRect(-20, -20, G.W + 40, G.H + 40);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      for (const c of G.clouds) { const x = (c.x + T * 15 * c.s) % (G.W + 200) - 100; ctx.beginPath(); ctx.arc(x, c.y + 60, 24 * c.s, 0, 7); ctx.arc(x + 26 * c.s, c.y + 50, 30 * c.s, 0, 7); ctx.arc(x + 56 * c.s, c.y + 60, 22 * c.s, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#6bbf7a'; ctx.beginPath(); ctx.moveTo(0, G.H); for (let x = 0; x <= G.W; x += 40) ctx.lineTo(x, G.H - 40 - Math.sin(x / 90) * 18); ctx.lineTo(G.W, G.H); ctx.fill();
    },
    drawTarget(G, ctx, t) {
      ctx.strokeStyle = 'rgba(60,60,60,.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(t.x, t.y + 34); ctx.quadraticCurveTo(t.x - 8, t.y + 55, t.x + 2, t.y + 75); ctx.stroke();
      const g = ctx.createRadialGradient(t.x - 9, t.y - 12, 4, t.x, t.y, 36);
      g.addColorStop(0, `hsl(${t.hue},100%,80%)`); g.addColorStop(1, `hsl(${t.hue},80%,50%)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(t.x, t.y, 28, 34, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(t.x - 5, t.y + 36); ctx.lineTo(t.x + 5, t.y + 36); ctx.lineTo(t.x, t.y + 31); ctx.fill();
    },
  },

  fruit: {
    FRUITS: [['🍉', '#ff5d7a'], ['🍊', '#ff9f43'], ['🍎', '#ff3b30'], ['🍋', '#ffe066'], ['🍇', '#a55eea'], ['🍑', '#ffb38a'], ['🥝', '#7bd389']],
    spawn(G) {
      const d = G.diff();
      const n = Math.random() < 0.25 + d * 0.05 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const bomb = G.time > 8 && Math.random() < 0.15;
        const f = pickOf(this.FRUITS);
        const x = rnd(120, G.W - 120);
        G.targets.push({ text: G.uniqueLetter(), typed: 0, bomb, emoji: bomb ? '💣' : f[0], juice: f[1], x, y: G.H + 30, vx: (G.W / 2 - x) * rnd(0.15, 0.35), vy: -rnd(470, 560), rot: 0, vr: rnd(-3, 3), size: 30 });
      }
      return Math.max(0.6, 1.8 - d * 0.3) * rnd(0.8, 1.2);
    },
    update(G, dt, sdt) {
      for (const t of [...G.targets]) {
        t.vy += 400 * sdt; t.x += t.vx * sdt; t.y += t.vy * sdt; t.rot += t.vr * sdt;
        if (t.y > G.H + 50 && t.vy > 0) { if (t.bomb) { t.dead = true; G.targets.splice(G.targets.indexOf(t), 1); } else G.hurt(1, t); }
      }
    },
    complete(G, t) {
      if (t.bomb) { G.flashScreen = 0.4; G.explode(t.x, t.y, ['#333', '#ff6b35', '#ffe066'], 60); Sfx.play('boom'); return G.hurt(1, t); }
      G.destroy(t);
      G.parts.push({ x: t.x - 10, y: t.y, vx: -80, vy: -100, life: 0.8, c: t.juice, r: 12 }, { x: t.x + 10, y: t.y, vx: 80, vy: -100, life: 0.8, c: t.juice, r: 12 });
    },
    danger: t => (t.bomb ? -9999 : t.vy > 0 ? t.y : t.y - 600),
    colors: t => [t.juice, '#fff'],
    bg(G, ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#3e2723'); g.addColorStop(1, '#6d4c41');
      ctx.fillStyle = g; ctx.fillRect(-20, -20, G.W + 40, G.H + 40);
      ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 3;
      for (let x = 0; x < G.W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 40); ctx.lineTo(x, G.H); ctx.stroke(); }
    },
    drawTarget(G, ctx, t) {
      ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.rot);
      ctx.font = '52px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.emoji, 0, 0);
      ctx.restore();
    },
    drawLetter(G, ctx, t) {
      ctx.font = 'bold 26px Nunito, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = t.bomb ? '#ff5d7a' : '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 5;
      ctx.strokeText(t.text, t.x, t.y - 34); ctx.fillText(t.text, t.x, t.y - 34);
    },
  },
};
