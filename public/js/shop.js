// Bedny (skiny, doplňky, zbraně) – losuje server. Výběr postavy, skinu, doplňku a zbraně.
function itemCanvas(pool, id, px) {
  if (pool === 'guns') return Avatar.gunCanvas(id, px);
  const d = Profile.d;
  return Avatar.canvas(pool === 'skins' ? { char: d.char, skin: id, acc: 'none' } : { char: d.char, skin: d.skin, acc: id }, px);
}
function ownedList(pool) { const d = Profile.d; return pool === 'skins' ? d.skins : pool === 'accs' ? d.accs : d.guns; }

const Shop = {
  opening: null,
  init() { Net.on('case_result', m => this.reveal(m)); },
  onShow() { this.render(); },
  render() {
    const el = $('#shop-cases');
    el.innerHTML = '';
    for (const cs of CATALOG.CASES) {
      const items = CATALOG.poolItems(cs.pool).filter(i => !['zakladni', 'none', 'pistole'].includes(i.id));
      const owned = ownedList(cs.pool);
      const card = document.createElement('div');
      card.className = 'case-card';
      card.style.setProperty('--case', cs.color);
      card.innerHTML = `
        <div class="case-box"><div class="case-lid"></div><div class="case-body">${cs.pool === 'guns' ? '🔫' : '?'}</div></div>
        <h3>${cs.name}</h3>
        <div class="muted">Máš ${items.filter(i => owned.includes(i.id)).length}/${items.length}</div>
        <div class="case-odds">${Object.entries(CATALOG.RARITY).map(([k, r]) => `<span style="color:${r.color}">${r.name} ${r.weight}%</span>`).join('')}</div>
        <div class="case-items"></div>
        <button class="btn primary">Otevřít za 🪙 ${cs.price}</button>`;
      const list = $('.case-items', card);
      items.forEach(i => {
        const w = document.createElement('div');
        w.className = 'mini-item' + (owned.includes(i.id) ? ' owned' : '');
        w.style.borderColor = CATALOG.RARITY[i.rarity].color;
        w.title = `${i.name} (${CATALOG.RARITY[i.rarity].name})${i.dmg ? ` · poškození ${i.dmg}` : ''}`;
        w.appendChild(itemCanvas(cs.pool, i.id, 40));
        list.appendChild(w);
      });
      $('button', card).onclick = () => this.open(cs);
      el.appendChild(card);
    }
  },
  open(cs) {
    if (this.opening) return;
    if (Profile.d.coins < cs.price) return toast('Nemáš dost mincí – zahraj si hry nebo trénink!', 'bad');
    this.opening = cs;
    Net.send({ t: 'open_case', id: cs.id });
    // když server bednu odmítne, odemknout tlačítko
    setTimeout(() => { if (this.opening === cs && $('#case-modal').classList.contains('hidden')) this.opening = null; }, 4000);
  },
  reveal(m) {
    const cs = CATALOG.CASES.find(c => c.pool === m.pool) || this.opening;
    const win = CATALOG.poolItems(m.pool).find(i => i.id === m.item);
    const strip = $('#case-strip');
    strip.innerHTML = ''; strip.style.transition = 'none'; strip.style.transform = 'translateX(0)';
    $('#case-result').innerHTML = '';
    $('#case-close').classList.add('hidden');
    $('#case-modal').classList.remove('hidden');
    const N = 50, WIN_I = 42, W = 110;
    for (let i = 0; i < N; i++) {
      const it = i === WIN_I ? win : CATALOG.roll(m.pool);
      const d = document.createElement('div');
      d.className = 'strip-item';
      d.style.setProperty('--rc', CATALOG.RARITY[it.rarity].color);
      d.appendChild(itemCanvas(m.pool, it.id, 80));
      const n = document.createElement('span'); n.textContent = it.name; d.appendChild(n);
      strip.appendChild(d);
    }
    const viewW = $('#case-window').clientWidth;
    const target = WIN_I * W + W / 2 - viewW / 2 + (Math.random() - 0.5) * W * 0.7;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      strip.style.transition = 'transform 5.2s cubic-bezier(.08,.75,.12,1)';
      strip.style.transform = `translateX(${-target}px)`;
    }));
    let ticks = 0; const tick = setInterval(() => { Sfx.play('key'); if (++ticks > 30) clearInterval(tick); }, 160);
    setTimeout(() => {
      const r = CATALOG.RARITY[win.rarity];
      Sfx.play(win.rarity === 'legendary' || win.rarity === 'epic' ? 'level' : 'win');
      $('#case-result').innerHTML = `<div class="win-rarity" style="color:${r.color}">${r.name}</div><div class="win-name">${esc(win.name)}</div>
        ${win.dmg ? `<div class="muted">Poškození ${win.dmg}${win.splash ? ' · plošné' : ''}${win.pierce ? ' · průstřel' : ''}${win.crit ? ` · kritický zásah ${Math.round(win.crit * 100)} %` : ''}</div>` : ''}
        <div class="${m.dup ? 'muted' : 'new-badge'}">${m.dup ? `Duplikát – vráceno 🪙 ${m.refund}` : 'NOVÉ! Vybav si to v Postavě.'}</div>`;
      $('#case-close').classList.remove('hidden');
      strip.children[WIN_I].classList.add('winner');
      this.opening = null;
    }, 5400);
  },
  closeModal() { $('#case-modal').classList.add('hidden'); this.render(); },
};

const Wardrobe = {
  raf: 0,
  onShow() {
    this.render();
    const cv = $('#ward-preview'), ctx = cv.getContext('2d');
    const loop = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      const T = performance.now() / 1000;
      Avatar.draw(ctx, cv.width / 2 - 10, cv.height * 0.55, cv.height * 0.6, Profile.look(), T);
      Avatar.gun(ctx, cv.width / 2 + 45, cv.height * 0.6, -0.15 + Math.sin(T * 2) * 0.05, Profile.d.gun, 2);
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf); loop();
  },
  onHide() { cancelAnimationFrame(this.raf); },
  refresh() { if (App.cur === 'wardrobe') this.render(); },
  render() {
    const d = Profile.d, lvl = Profile.level();
    $('#ward-name').textContent = d.name;
    const grid = (sel, items, isOwned, isSel, canvas, onPick, lockText) => {
      const el = $(sel); el.innerHTML = '';
      for (const it of items) {
        const own = isOwned(it);
        const b = document.createElement('button');
        b.className = 'pick' + (isSel(it) ? ' sel' : '') + (own ? '' : ' locked');
        if (it.rarity) b.style.setProperty('--rc', CATALOG.RARITY[it.rarity].color);
        b.appendChild(canvas(it));
        b.insertAdjacentHTML('beforeend', `<span>${it.name}</span>${own ? (it.dmg ? `<em>⚔ ${it.dmg}${it.splash ? ' 💥' : ''}${it.pierce ? ' ➶' : ''}${it.crit ? ' ✦' : ''}</em>` : '') : `<em>🔒 ${lockText(it)}</em>`}`);
        b.onclick = () => own ? onPick(it) : toast(`Zamčeno – ${lockText(it)}.`, 'bad');
        el.appendChild(b);
      }
    };
    grid('#ward-chars', CATALOG.CHARACTERS, c => lvl >= c.level, c => d.char === c.id, c => Avatar.canvas({ char: c.id, skin: d.skin, acc: 'none' }, 64), c => Profile.equip({ char: c.id }), c => `úroveň ${c.level}`);
    grid('#ward-skins', CATALOG.SKINS, s => d.skins.includes(s.id), s => d.skin === s.id, s => itemCanvas('skins', s.id, 56), s => Profile.equip({ skin: s.id }), () => 'z Bedny skinů');
    grid('#ward-accs', CATALOG.ACCESSORIES, a => d.accs.includes(a.id), a => d.acc === a.id, a => itemCanvas('accs', a.id, 56), a => Profile.equip({ acc: a.id }), () => 'z Bedny doplňků');
    grid('#ward-guns', CATALOG.GUNS, g => d.guns.includes(g.id), g => d.gun === g.id, g => Avatar.gunCanvas(g.id, 56), g => Profile.equip({ gun: g.id }), () => 'z Bedny zbraní');
  },
};
