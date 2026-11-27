// Svět – max 50 hráčů, chození, klikání na hráče, světový chat
const World = {
  W: 2000, H: 1400, players: new Map(), me: null, active: false, keys: {},
  init() {
    Net.on('welcome', m => { this.W = m.worldW; this.H = m.worldH; });
    Net.on('world_state', m => {
      this.players.clear();
      m.players.forEach(p => this.players.set(p.cid, this.mk(p)));
      this.me = this.players.get(m.you);
      $('#world-status').textContent = '';
      this.updateCount();
    });
    Net.on('world_full', m => { $('#world-status').textContent = `Svět je plný (${m.max}/${m.max}). Zkus to za chvíli.`; });
    Net.on('world_add', m => { this.players.set(m.p.cid, this.mk(m.p)); this.updateCount(); this.log(`<i>${esc(m.p.name)} přišel/a do světa.</i>`); });
    Net.on('world_remove', m => {
      const p = this.players.get(m.cid);
      this.players.delete(m.cid); this.updateCount();
      if (p) this.log(`<i>${esc(p.name)} odešel/a.</i>`);
      if (this.sel === m.cid) this.closePop();
    });
    Net.on('world_upd', m => { const p = this.players.get(m.p.cid); if (p) Object.assign(p, { name: m.p.name, char: m.p.char, skin: m.p.skin, acc: m.p.acc, level: m.p.level, busy: m.p.busy, scale: m.p.scale, admin: m.p.admin }); });
    Net.on('world_move', m => { const p = this.players.get(m.cid); if (p) { p.tx = m.x; p.ty = m.y; } });
    Net.on('world_chat', m => {
      const p = this.players.get(m.cid);
      if (p) { p.chat = m.text; p.chatUntil = performance.now() + 5000; }
      this.log(`<b>${esc(m.name)}:</b> ${esc(m.text)}`);
    });
    Net.on('disconnected', () => { if (this.active) { this.players.clear(); this.me = null; $('#world-status').textContent = 'Odpojeno – připojuji znovu…'; } });
    Net.on('welcome', () => { if (this.active) Net.send({ t: 'world_join' }); });

    // dekorace (deterministické)
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.deco = [];
    for (let i = 0; i < 70; i++) this.deco.push({ t: 'tree', x: rnd() * 2000, y: rnd() * 1400, s: 0.8 + rnd() * 0.6 });
    for (let i = 0; i < 40; i++) this.deco.push({ t: 'rock', x: rnd() * 2000, y: rnd() * 1400, s: 0.6 + rnd() * 0.8 });
    for (let i = 0; i < 160; i++) this.deco.push({ t: 'flower', x: rnd() * 2000, y: rnd() * 1400, c: ['#ff6b9a', '#ffd93d', '#fff', '#9b7bff'][i % 4] });
    this.deco = this.deco.filter(d => Math.hypot(d.x - 1000, d.y - 700) > 230 && !(Math.abs(d.y - 700) < 50) && !(Math.abs(d.x - 1000) < 50));
    this.deco.sort((a, b) => a.y - b.y);

    const cv = $('#world-canvas');
    cv.addEventListener('mousedown', e => this.click(e));
    window.addEventListener('keydown', e => { if (this.active && !this.typingChat()) this.keys[e.key.toLowerCase()] = true; });
    window.addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
    $('#world-chat-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') { const v = e.target.value.trim(); if (v) Net.send({ t: 'chat', text: v }); e.target.value = ''; e.target.blur(); }
      if (e.key === 'Escape') e.target.blur();
    });
    window.addEventListener('keydown', e => {
      if (this.active && e.key === 'Enter' && !this.typingChat() && !document.activeElement.closest('.chat-dock')) { e.preventDefault(); $('#world-chat-input').focus(); }
    });
  },
  typingChat() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); },
  mk(p) { return Object.assign({}, p, { tx: p.x, ty: p.y, moving: false, flip: false, chat: '', chatUntil: 0 }); },
  updateCount() { $('#world-count').textContent = `${this.players.size}/50`; },
  log(html) {
    const el = $('#world-log');
    const d = document.createElement('div'); d.innerHTML = html; el.appendChild(d);
    while (el.children.length > 60) el.firstChild.remove();
    el.scrollTop = el.scrollHeight;
  },

  onShow() {
    this.active = true; this.players.clear(); this.me = null;
    $('#world-log').innerHTML = '';
    if (!Net.send({ t: 'world_join' })) $('#world-status').textContent = 'Připojuji k serveru…';
    this.resize();
    this.onResize = () => this.resize(); window.addEventListener('resize', this.onResize);
    this.last = performance.now(); this.sendT = 0;
    const loop = now => { const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.update(dt); this.draw(now / 1000); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  },
  onHide() {
    this.active = false; cancelAnimationFrame(this.raf); this.closePop();
    window.removeEventListener('resize', this.onResize);
    Net.send({ t: 'world_leave' });
    this.players.clear(); this.me = null;
  },
  resize() {
    const cv = $('#world-canvas'), r = cv.parentElement.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    this.vw = r.width; this.vh = r.height;
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    this.ctx = cv.getContext('2d'); this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  },
  cam() {
    const m = this.me || { x: this.W / 2, y: this.H / 2 };
    return { x: Math.max(0, Math.min(this.W - this.vw, m.x - this.vw / 2)), y: Math.max(0, Math.min(this.H - this.vh, m.y - this.vh / 2)) };
  },

  click(e) {
    if (!this.me) return;
    const r = e.target.getBoundingClientRect(), c = this.cam();
    const wx = e.clientX - r.left + c.x, wy = e.clientY - r.top + c.y;
    let hit = null, hd = 1e9;
    for (const p of this.players.values()) {
      const d = Math.hypot(p.x - wx, p.y - 6 - wy);
      if (d < 30 && d < hd) { hit = p; hd = d; }
    }
    if (hit && hit !== this.me) return this.openPop(hit, e.clientX, e.clientY);
    this.closePop();
    this.me.tx = Math.max(20, Math.min(this.W - 20, wx));
    this.me.ty = Math.max(20, Math.min(this.H - 20, wy));
  },
  openPop(p, sx, sy) {
    this.sel = p.cid;
    const pop = $('#world-pop');
    pop.innerHTML = `<div class="pop-head"></div><b>${esc(p.name)}</b><div class="muted">Úroveň ${p.level || 1}${p.busy ? ' · právě hraje' : ''}</div>
      <button class="btn primary" ${p.busy ? 'disabled' : ''}>⚔️ Vyzvat na 1v1</button><button class="btn small" data-prof>👤 Profil</button><button class="btn small ghost">Zavřít</button>`;
    $('[data-prof]', pop).onclick = () => { PlayerProfile.open(p.name); this.closePop(); };
    $('.pop-head', pop).appendChild(Avatar.canvas(p, 56));
    $('.btn.primary', pop).onclick = () => { Net.send({ t: 'challenge', to: p.cid }); this.closePop(); };
    $('.btn.ghost', pop).onclick = () => this.closePop();
    const host = $('#world-wrap').getBoundingClientRect();
    pop.style.left = Math.min(host.width - 200, sx - host.left + 10) + 'px';
    pop.style.top = Math.min(host.height - 200, sy - host.top - 20) + 'px';
    pop.classList.remove('hidden');
  },
  closePop() { this.sel = null; $('#world-pop').classList.add('hidden'); },

  update(dt) {
    const me = this.me;
    if (me) {
      let kx = 0, ky = 0, k = this.keys;
      if (k['w'] || k['arrowup']) ky--; if (k['s'] || k['arrowdown']) ky++;
      if (k['a'] || k['arrowleft']) kx--; if (k['d'] || k['arrowright']) kx++;
      if (kx || ky) { const l = Math.hypot(kx, ky); me.tx = me.x + (kx / l) * 40; me.ty = me.y + (ky / l) * 40; }
      me.tx = Math.max(20, Math.min(this.W - 20, me.tx)); me.ty = Math.max(20, Math.min(this.H - 20, me.ty));
      const dx = me.tx - me.x, dy = me.ty - me.y, d = Math.hypot(dx, dy), sp = 240 * dt;
      if (d > 1) { const s = Math.min(1, sp / d); me.x += dx * s; me.y += dy * s; me.moving = true; if (Math.abs(dx) > 1) me.flip = dx < 0; }
      else me.moving = false;
      this.sendT -= dt;
      if (this.sendT <= 0 && (me.x !== me.sx || me.y !== me.sy)) { Net.send({ t: 'move', x: Math.round(me.x), y: Math.round(me.y) }); me.sx = me.x; me.sy = me.y; this.sendT = 0.08; }
    }
    for (const p of this.players.values()) {
      if (p === me) continue;
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
      if (d > 1) { const s = Math.min(1, (300 * dt) / d); p.x += dx * s; p.y += dy * s; p.moving = true; if (Math.abs(dx) > 1) p.flip = dx < 0; }
      else p.moving = false;
    }
  },

  draw(T) {
    const ctx = this.ctx; if (!ctx) return;
    const c = this.cam(), vw = this.vw, vh = this.vh;
    ctx.fillStyle = '#5fae55'; ctx.fillRect(0, 0, vw, vh);
    ctx.save(); ctx.translate(-c.x, -c.y);
    // tráva - šachovnice
    for (let x = Math.floor(c.x / 100) * 100; x < c.x + vw; x += 100)
      for (let y = Math.floor(c.y / 100) * 100; y < c.y + vh; y += 100)
        if (((x + y) / 100) % 2 === 0) { ctx.fillStyle = '#64b45a'; ctx.fillRect(x, y, 100, 100); }
    // cesty
    ctx.fillStyle = '#d8c08a';
    ctx.fillRect(0, 670, this.W, 60); ctx.fillRect(970, 0, 60, this.H);
    ctx.beginPath(); ctx.arc(1000, 700, 200, 0, 7); ctx.fill();
    // fontána
    ctx.fillStyle = '#9aa5b1'; ctx.beginPath(); ctx.arc(1000, 700, 110, 0, 7); ctx.fill();
    ctx.fillStyle = '#4fb3ff'; ctx.beginPath(); ctx.arc(1000, 700, 95, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 3; i++) { const rr = ((T * 30 + i * 30) % 90); ctx.globalAlpha = 1 - rr / 90; ctx.beginPath(); ctx.arc(1000, 700, rr, 0, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#9aa5b1'; ctx.beginPath(); ctx.arc(1000, 700, 22, 0, 7); ctx.fill();
    ctx.fillStyle = '#bde3ff'; ctx.beginPath(); ctx.arc(1000, 690 - Math.abs(Math.sin(T * 3)) * 8, 9, 0, 7); ctx.fill();
    // ohrada
    ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, this.W - 8, this.H - 8);
    // nápis
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.font = 'bold 22px Nunito, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Náměstí ŤukŤuk', 1000, 560);

    // kytky (pod vším)
    for (const d of this.deco) if (d.t === 'flower' && this.vis(d, c)) { ctx.fillStyle = d.c; ctx.beginPath(); ctx.arc(d.x, d.y, 3.5, 0, 7); ctx.fill(); ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(d.x, d.y, 1.4, 0, 7); ctx.fill(); }

    // objekty řazené podle y
    const objs = this.deco.filter(d => d.t !== 'flower' && this.vis(d, c)).map(d => ({ y: d.y, d }));
    for (const p of this.players.values()) objs.push({ y: p.y, p });
    objs.sort((a, b) => a.y - b.y);
    for (const o of objs) {
      if (o.d) this.drawDeco(ctx, o.d);
      else this.drawPlayer(ctx, o.p, T);
    }
    ctx.restore();
    // minimapa
    const mw = 150, mh = 105, mx = vw - mw - 10, my = 10;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(mx, my, mw, mh);
    for (const p of this.players.values()) { ctx.fillStyle = p === this.me ? '#ffe066' : '#fff'; ctx.fillRect(mx + (p.x / this.W) * mw - 2, my + (p.y / this.H) * mh - 2, 4, 4); }
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.strokeRect(mx + (c.x / this.W) * mw, my + (c.y / this.H) * mh, (vw / this.W) * mw, (vh / this.H) * mh);
  },
  vis(d, c) { return d.x > c.x - 80 && d.x < c.x + this.vw + 80 && d.y > c.y - 120 && d.y < c.y + this.vh + 80; },
  drawDeco(ctx, d) {
    if (d.t === 'tree') {
      const s = d.s;
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(d.x, d.y, 26 * s, 8 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7b5537'; ctx.fillRect(d.x - 6 * s, d.y - 30 * s, 12 * s, 30 * s);
      ctx.fillStyle = '#2f7d3a'; ctx.beginPath(); ctx.arc(d.x, d.y - 48 * s, 30 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#3c9a47'; ctx.beginPath(); ctx.arc(d.x - 8 * s, d.y - 58 * s, 18 * s, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = '#8e9aa6'; ctx.beginPath(); ctx.ellipse(d.x, d.y - 6 * d.s, 16 * d.s, 11 * d.s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#b0bac4'; ctx.beginPath(); ctx.ellipse(d.x - 4 * d.s, d.y - 10 * d.s, 7 * d.s, 4 * d.s, 0, 0, 7); ctx.fill();
    }
  },
  drawPlayer(ctx, p, T) {
    const sc = p.scale || 1;
    Avatar.draw(ctx, p.x, p.y - 22 * sc, 46 * sc, p, T + (+p.cid || 0), { moving: p.moving, flip: p.flip });
    ctx.save(); ctx.translate(0, -(sc - 1) * 40);
    ctx.font = 'bold 13px Nunito, sans-serif'; ctx.textAlign = 'center';
    const label = `${p.admin ? '★ ' : ''}${p.name} · ${p.level || 1}`;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = p === this.me ? 'rgba(255,200,0,.85)' : 'rgba(0,0,0,.5)';
    const r = new Path2D(); r.roundRect(p.x - w / 2, p.y - 70, w, 18, 9); ctx.fill(r);
    ctx.fillStyle = p === this.me ? '#222' : '#fff'; ctx.fillText(label, p.x, p.y - 57);
    if (p.busy) { ctx.font = '14px sans-serif'; ctx.fillText('⚔️', p.x + w / 2 + 8, p.y - 56); }
    if (p.chat && performance.now() < p.chatUntil) {
      ctx.font = '14px Nunito, sans-serif';
      const tw = Math.min(220, ctx.measureText(p.chat).width) + 18;
      ctx.fillStyle = '#fff'; const b = new Path2D(); b.roundRect(p.x - tw / 2, p.y - 104, tw, 26, 10); ctx.fill(b);
      ctx.beginPath(); ctx.moveTo(p.x - 6, p.y - 79); ctx.lineTo(p.x + 6, p.y - 79); ctx.lineTo(p.x, p.y - 72); ctx.fill();
      ctx.fillStyle = '#222'; ctx.fillText(p.chat, p.x, p.y - 86, 210);
    }
    ctx.restore();
    if (this.sel === p.cid) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p.x, p.y + 4, 22, 7, 0, 0, 7); ctx.stroke(); }
  },
};
