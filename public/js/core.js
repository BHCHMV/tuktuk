// Přihlášení, profil (na serveru), XP a úrovně, psací vstup, síť, zvuky
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(text, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3100);
}

// ---------- Přihlášení ----------
const Auth = {
  KEY: 'tuktuk_token',
  token() { try { return localStorage.getItem(this.KEY); } catch { return null; } },
  set(t) { try { t ? localStorage.setItem(this.KEY, t) : localStorage.removeItem(this.KEY); } catch {} },
  async submit(kind) {
    const username = $('#login-user').value.trim(), password = $('#login-pass').value;
    $('#login-err').textContent = '';
    try {
      const r = await fetch('/api/' + kind, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      const j = await r.json();
      if (!r.ok) return ($('#login-err').textContent = j.error || 'Chyba.');
      this.set(j.token);
      $('#login-pass').value = '';
      Net.auth();
    } catch { $('#login-err').textContent = 'Server neodpovídá.'; }
  },
  confirmLogout() {
    if (Match.m && !Match.m.over && !confirm('Právě hraješ zápas – odhlášením prohraješ. Odhlásit?')) return;
    if (confirm('Opravdu se chceš odhlásit?')) this.logout();
  },
  logout() {
    fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: this.token() }) }).catch(() => {});
    this.set(null);
    location.reload();
  },
};

// ---------- Profil (data drží server) ----------
const Profile = {
  d: null,
  set(p) {
    const before = this.d ? this.d.level : p.level;
    const first = !this.d;
    this.d = p;
    if (!first && p.level > before) {
      Sfx.play('level');
      toast(`🎉 Nová úroveň ${p.level}!`, 'level');
      CATALOG.CHARACTERS.filter(c => c.level > before && c.level <= p.level).forEach(c => setTimeout(() => toast(`Odemčena postava: ${c.name}`, 'level'), 700));
    }
    App.updateHud();
    if (first) App.loggedIn();
    else App.refresh();
  },
  look() { return { char: this.d.char, skin: this.d.skin, acc: this.d.acc }; },
  levelOf(xp) { return Math.floor((1 + Math.sqrt(1 + (4 * xp) / 50)) / 2); },
  level() { return this.d ? this.d.level : 1; },
  progress() {
    const L = this.level(), a = 50 * L * (L - 1), b = 50 * (L + 1) * L;
    return { level: L, cur: this.d.xp - a, need: b - a, pct: (this.d.xp - a) / (b - a) };
  },
  // odměna – server ji ověří a připíše
  reward(source, data) { Net.send(Object.assign({ t: 'reward', source }, data)); },
  equip(o) { Net.send(Object.assign({ t: 'equip' }, o)); },
};

// ---------- Psací vstup: špatné písmeno se nenapíše, jen zabliká červeně ----------
const Typer = {
  el: null, h: null, composing: false, frozenUntil: 0,
  init() {
    const el = (this.el = document.createElement('textarea'));
    el.className = 'hidden-input';
    el.setAttribute('autocomplete', 'off'); el.setAttribute('autocorrect', 'off'); el.setAttribute('autocapitalize', 'off'); el.spellcheck = false;
    document.body.appendChild(el);
    const flush = () => {
      const v = el.value; el.value = '';
      if (!this.h || Date.now() < this.frozenUntil) return;
      for (const ch of v) { if (ch === '\n') this.h.enter && this.h.enter(); else this.h.char && this.h.char(ch); }
    };
    el.addEventListener('compositionstart', () => (this.composing = true));
    el.addEventListener('compositionend', () => { this.composing = false; flush(); });
    el.addEventListener('input', () => { if (!this.composing) flush(); });
    el.addEventListener('keydown', e => {
      if (!this.h) return;
      if (e.key === 'Backspace') { e.preventDefault(); this.h.back && this.h.back(e.ctrlKey); }
      else if (e.key === 'Enter') { e.preventDefault(); if (Date.now() >= this.frozenUntil) this.h.enter && this.h.enter(); }
      else if (e.key === 'Escape') this.h.escape && this.h.escape();
      else if (e.key === 'Tab') { e.preventDefault(); this.h.tab && this.h.tab(); }
    });
    const refocus = () => { if (this.h) setTimeout(() => this.h && !this.otherFocus() && el.focus(), 0); };
    el.addEventListener('blur', refocus);
    document.addEventListener('mousedown', refocus);
  },
  otherFocus() { const a = document.activeElement; return a && a !== this.el && (a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA'); },
  start(h) { this.h = h; this.el.value = ''; this.el.focus(); },
  stop() { this.h = null; this.el.blur(); },
  // obyčejná písmena: „í“ z klávesnice se počítá jako „i“ apod.
  same(typed, want) { return typed === want || CZ_WORDS.strip(typed) === want; },
  // červené bliknutí
  flash(el) {
    if (!el) return;
    el.classList.remove('flash-red'); void el.offsetWidth; el.classList.add('flash-red');
    Sfx.play('err');
  },
};

// ---------- Zvuky (syntetizované) ----------
const Sfx = {
  ctx: null, muted: false,
  init() { try { this.muted = localStorage.getItem('tuktuk_mute') === '1'; } catch {} },
  toggle() { this.muted = !this.muted; try { localStorage.setItem('tuktuk_mute', this.muted ? '1' : '0'); } catch {} return this.muted; },
  tone(freq, dur, type = 'square', vol = 0.06, slide = 0) {
    if (this.muted) return;
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur);
    } catch {}
  },
  noise(dur, vol = 0.12) {
    if (this.muted) return;
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const n = this.ctx.sampleRate * dur, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); g.gain.value = vol;
      s.buffer = b; s.connect(g).connect(this.ctx.destination); s.start();
    } catch {}
  },
  play(k) {
    switch (k) {
      case 'key': return this.tone(900, 0.03, 'square', 0.02);
      case 'shoot': return this.tone(880, 0.08, 'square', 0.03, -500);
      case 'boom': this.noise(0.35, 0.14); return this.tone(120, 0.3, 'sawtooth', 0.05, -80);
      case 'err': return this.tone(140, 0.12, 'sawtooth', 0.05);
      case 'hurt': return this.tone(220, 0.35, 'triangle', 0.1, -150);
      case 'power': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.12, 'triangle', 0.07), i * 70)); return;
      case 'level': [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.18, 'triangle', 0.08), i * 90)); return;
      case 'win': [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, 'triangle', 0.08), i * 120)); return;
      case 'pop': return this.tone(600, 0.06, 'sine', 0.08, 400);
      case 'boing': return this.tone(150, 0.6, 'sine', 0.2, 500);
    }
  },
};

// ---------- Síť ----------
const Net = {
  ws: null, cid: null, handlers: {}, open: false, authed: false,
  connect() {
    const ws = (this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host));
    ws.onopen = () => { this.open = true; this.auth(); App.updateHud(); };
    ws.onclose = () => {
      this.open = false; this.authed = false; App.updateHud();
      this.emit({ t: 'disconnected' });
      if (!this.kicked) setTimeout(() => this.connect(), 2000);
    };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.emit(m); };
  },
  auth() {
    const t = Auth.token();
    if (!t) return App.showLogin();
    if (this.open) this.ws.send(JSON.stringify({ t: 'auth', token: t }));
  },
  emit(m) {
    if (m.t === 'welcome') this.cid = m.cid;
    if (m.t === 'auth_ok') this.authed = true;
    (this.handlers[m.t] || []).forEach(fn => fn(m));
  },
  on(t, fn) { (this.handlers[t] = this.handlers[t] || []).push(fn); },
  send(o) { if (this.ws && this.ws.readyState === 1 && (this.authed || o.t === 'auth')) { this.ws.send(JSON.stringify(o)); return true; } return false; },
};
