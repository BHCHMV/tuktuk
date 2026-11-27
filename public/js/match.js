// Matchmaking 1v1 / 2v2 / 3v3 a samotný zápas – ničení nepřátelského krystalu psaním
const Matchmaking = {
  queued: null,
  init() {
    Net.on('queue_status', m => {
      this.queued = m.mode;
      $('#mm-status').innerHTML = `<div class="spinner"></div><div><b>Hledám hráče do ${m.mode}…</b><br>
        <span class="muted">Ve frontě ${m.count}/${m.need}${m.botIn > 0 ? ` · boti doplní za ${m.botIn} s` : ' · doplňuji boty…'}</span></div>
        <button class="btn small" onclick="Matchmaking.cancel()">Zrušit</button>`;
      $('#mm-status').classList.remove('hidden');
      $$('.mm-btn').forEach(b => b.classList.toggle('on', b.dataset.mode === m.mode));
    });
    Net.on('queue_left', () => this.clear());
    Net.on('disconnected', () => this.clear());
  },
  clear() { this.queued = null; $('#mm-status').classList.add('hidden'); $$('.mm-btn').forEach(b => b.classList.remove('on')); },
  join(mode) {
    if (!Net.send({ t: 'queue', mode })) return toast('Nejsi připojen/a k serveru.', 'bad');
  },
  cancel() { Net.send({ t: 'unqueue' }); this.clear(); },
  onHide() { if (this.queued && App.next !== 'match') this.cancel(); },
};

const Match = {
  m: null,
  init() {
    Net.on('match_start', m => this.start(m));
    Net.on('match_update', m => this.update(m));
    Net.on('match_end', m => this.end(m));
    Net.on('match_sync', s => { if (this.m && !this.m.over) { this.m.idx = s.idx; this.m.buf = ''; this.me().idx = s.idx; this.renderWords(); } });
    Net.on('match_left', m => { toast(`${m.name} opustil/a zápas.`, 'bad'); const p = this.player(m.cid); if (p) p.left = true; this.renderTeams(); });
    Net.on('disconnected', () => { if (this.m && !this.m.over) { this.m.over = true; toast('Spojení přerušeno – zápas skončil.', 'bad'); App.show('home', true); } });
  },
  player(cid) { return this.m && this.m.teams.flat().find(p => p.cid === cid); },

  start(m) {
    Matchmaking.clear();
    this.m = Object.assign(m, { idx: 0, buf: '', hp: [m.maxHp, m.maxHp], over: false, startAt: performance.now() + m.startIn, endAt: performance.now() + m.startIn + m.duration, fx: [], words: m.words });
    m.teams.flat().forEach(p => (p.idx = 0));
    App.show('match', true);
    $('#match-end').classList.add('hidden');
    $('#match-mode').textContent = m.mode;
    this.renderTeams(); this.renderWords(); this.renderHp();
    const cv = $('#match-canvas'), dpr = window.devicePixelRatio || 1;
    cv.width = 900 * dpr; cv.height = 260 * dpr;
    this.ctx = cv.getContext('2d'); this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Typer.start({ char: ch => this.onChar(ch), back: ctrl => this.onBack(ctrl), enter: () => this.onChar(' ') });
    cancelAnimationFrame(this.raf);
    const loop = () => { this.draw(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  },
  onHide() {
    cancelAnimationFrame(this.raf); Typer.stop();
    if (this.m && !this.m.over) { Net.send({ t: 'leave_match' }); this.m.over = true; toast('Opustil/a jsi zápas.', 'bad'); }
  },

  onChar(ch) {
    const m = this.m;
    if (!m || m.over || performance.now() < m.startAt) return;
    const word = m.words[m.idx];
    if (m.buf.length >= word.length) {
      // slovo hotové – odeslat mezerou (nebo Enterem)
      if (ch === ' ') {
        Net.send({ t: 'word', w: word });
        m.idx++; m.buf = '';
        this.me().idx = m.idx;
        Sfx.play('shoot');
      } else this.wrong();
    } else if (Typer.same(ch, word[m.buf.length])) {
      m.buf += word[m.buf.length];
      Sfx.play('key');
    } else this.wrong(); // špatné písmeno se nenapíše
    this.renderWords();
  },
  onBack() {},
  wrong() { Typer.flash($('#match-words')); },
  me() { return this.player(this.m.you); },

  update(u) {
    const m = this.m; if (!m) return;
    m.hp = u.hp;
    const p = this.player(u.cid);
    if (p) p.idx = u.idx;
    // projektil od týmu, který zasáhl
    m.fx.push({ from: u.team, t: 0, dmg: u.dmg, mine: u.cid === m.you });
    this.renderHp(); this.renderTeams();
  },

  renderTeams() {
    const m = this.m; if (!m) return;
    m.teams.forEach((team, ti) => {
      const el = $(ti === m.myTeam ? '#match-team-a' : '#match-team-b');
      el.innerHTML = `<h4>${ti === m.myTeam ? 'Tvůj tým' : 'Soupeři'}</h4>`;
      for (const p of team) {
        const row = document.createElement('div');
        row.className = 'mrow' + (p.cid === m.you ? ' me' : '') + (p.left ? ' left' : '');
        row.appendChild(Avatar.canvas(p, 36));
        row.insertAdjacentHTML('beforeend', `<div><b>${esc(p.name)}</b>${p.bot ? ' 🤖' : ''}<br><span class="muted">${p.idx || 0} slov</span></div>`);
        el.appendChild(row);
      }
    });
  },
  renderHp() {
    const m = this.m;
    const mine = m.hp[m.myTeam], theirs = m.hp[1 - m.myTeam];
    $('#hp-a').style.width = (100 * mine / m.maxHp) + '%';
    $('#hp-b').style.width = (100 * theirs / m.maxHp) + '%';
    $('#hp-a-t').textContent = `${mine}/${m.maxHp}`;
    $('#hp-b-t').textContent = `${theirs}/${m.maxHp}`;
  },
  renderWords() {
    const m = this.m;
    const word = m.words[m.idx] || '';
    let cur = '';
    for (let i = 0; i < word.length; i++) cur += `<span class="${i < m.buf.length ? 'ok' : i === m.buf.length ? 'cur' : ''}">${esc(word[i])}</span>`;
    if (m.buf.length >= word.length) cur += '<span class="cur sp">␣</span>';
    const next = m.words.slice(m.idx + 1, m.idx + 9).map(w => `<span class="next">${esc(w)}</span>`).join(' ');
    $('#match-words').innerHTML = `<span class="current">${cur}</span> ${next}`;
  },

  draw() {
    const m = this.m, ctx = this.ctx; if (!m || !ctx) return;
    const W = 900, H = 260, T = performance.now() / 1000;
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b1f4a'); g.addColorStop(1, '#3b2a6b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#2a2350'; ctx.fillRect(0, H - 40, W, 40);
    const crystal = (x, hp, col, flip) => {
      const pct = hp / m.maxHp;
      ctx.save(); ctx.translate(x, H - 40);
      ctx.fillStyle = '#555a7a'; ctx.fillRect(-50, -20, 100, 20);
      const h = 60 + 90 * pct;
      ctx.shadowColor = col; ctx.shadowBlur = 25 * pct;
      ctx.fillStyle = col; ctx.globalAlpha = 0.35 + 0.65 * pct;
      ctx.beginPath(); ctx.moveTo(0, -20 - h); ctx.lineTo(30, -20 - h * 0.45); ctx.lineTo(0, -20); ctx.lineTo(-30, -20 - h * 0.45); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(0, -20 - h); ctx.lineTo(-12, -20 - h * 0.5); ctx.lineTo(0, -24); ctx.fill();
      // praskliny
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2;
      const cracks = Math.floor((1 - pct) * 6);
      for (let i = 0; i < cracks; i++) { ctx.beginPath(); ctx.moveTo(-15 + i * 6, -30 - (i * 17) % h); ctx.lineTo(-5 + i * 5, -45 - (i * 23) % h); ctx.lineTo(5 + i * 3, -38 - (i * 11) % h); ctx.stroke(); }
      ctx.restore();
    };
    crystal(110, m.hp[m.myTeam], '#4fd1ff');
    crystal(W - 110, m.hp[1 - m.myTeam], '#ff4f7b');
    // postavičky
    const team = (t, x0, dir) => m.teams[t].forEach((p, i) => Avatar.draw(ctx, x0 + dir * (60 + i * 46), H - 62, 40, p, T + i, { flip: dir < 0 }));
    team(m.myTeam, 110, 1);
    team(1 - m.myTeam, W - 110, -1);
    // projektily
    for (const f of m.fx) {
      f.t += 1 / 60 / 0.55;
      const mine = f.from === m.myTeam;
      const x = mine ? 200 + (W - 400) * f.t : W - 200 - (W - 400) * f.t;
      const y = H - 120 - Math.sin(f.t * Math.PI) * 70;
      ctx.fillStyle = mine ? (f.mine ? '#ffe066' : '#7ee8ff') : '#ff7b9c';
      ctx.beginPath(); ctx.arc(x, y, 5 + f.dmg * 0.7, 0, 7); ctx.fill();
      if (f.t >= 1) { f.boom = (f.boom || 0) + 1; }
    }
    m.fx = m.fx.filter(f => f.t < 1);
    // odpočet / čas
    const now = performance.now();
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    if (now < m.startAt) {
      ctx.font = 'bold 72px Nunito, sans-serif';
      ctx.fillText(Math.ceil((m.startAt - now) / 1000), W / 2, H / 2 + 10);
      ctx.font = '18px Nunito, sans-serif'; ctx.fillText('Připrav se! Piš slova a ničíš nepřátelský krystal.', W / 2, H / 2 + 44);
    } else if (!m.over) {
      const left = Math.max(0, Math.ceil((m.endAt - now) / 1000));
      ctx.font = 'bold 22px Nunito, sans-serif';
      ctx.fillText(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, W / 2, 34);
    }
  },

  end(e) {
    const m = this.m; if (!m) return;
    m.over = true;
    Typer.stop();
    Sfx.play(e.won ? 'win' : 'hurt');
    toast(`+${e.reward} XP · ${e.won ? 'výhra!' : 'zápas'}`, 'good');
    const el = $('#match-end');
    const rows = e.stats.sort((a, b) => b.words - a.words).map(s => `<tr class="${s.cid === m.you ? 'me' : ''}"><td>${esc(s.name)}${s.bot ? ' 🤖' : ''}</td><td>${s.team === m.myTeam ? 'Tvůj' : 'Soupeř'}</td><td>${s.words}</td><td>${s.wpm}</td></tr>`).join('');
    el.innerHTML = `<h2 class="${e.won ? 'win' : e.draw ? '' : 'lose'}">${e.won ? '🏆 Výhra!' : e.draw ? 'Remíza' : '💥 Prohra'}</h2>
      <p>Odměna: <b>+${e.reward}</b> bodů a mincí</p>
      <table class="tbl"><tr><th>Hráč</th><th>Tým</th><th>Slov</th><th>Slov/min</th></tr>${rows}</table>
      <div class="row-btns"><button class="btn primary" id="me-again">Hrát znovu ${m.mode}</button><button class="btn" id="me-menu">Zpět</button></div>`;
    el.classList.remove('hidden');
    $('#me-again').onclick = () => { App.show('versus'); Matchmaking.join(m.mode); };
    $('#me-menu').onclick = () => App.show('versus');
  },
};
