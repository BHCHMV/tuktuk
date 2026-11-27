// Troll efekty od admina (neškodné) + oznámení
const Effects = {
  timers: {},
  init() {
    Net.on('troll', m => this.apply(m));
    Net.on('announce', m => this.announce(m.text, m.from));
  },
  cls(name, secs) {
    document.body.classList.add('t-' + name);
    clearTimeout(this.timers[name]);
    this.timers[name] = setTimeout(() => document.body.classList.remove('t-' + name), secs * 1000);
  },
  apply(m) {
    const s = m.secs || 6;
    switch (m.kind) {
      case 'shake': case 'flip': case 'spin': case 'rainbow': case 'blur': case 'mirror': this.cls(m.kind, s); break;
      case 'freeze':
        Typer.frozenUntil = Date.now() + s * 1000;
        this.overlay('❄️ Zamrzl/a jsi! Nemůžeš psát…', s);
        this.cls('frozen', s);
        break;
      case 'message': this.popup(m.text || 'Ahoj! 👋'); break;
      case 'confetti': this.confetti(); Sfx.play('win'); break;
      case 'boing': [0, 350, 700].forEach(d => setTimeout(() => Sfx.play('boing'), d)); this.cls('shake', 1.2); break;
      case 'tiny': toast('Zmenšil/a ses! 🐜'); break;
      case 'giant': toast('Jsi obr! 🦖'); break;
      case 'teleport':
        if (World.me) { World.me.x = World.me.tx = m.x; World.me.y = World.me.ty = m.y; }
        toast('Teleport do fontány! 💦'); break;
      case 'reset':
        Object.keys(this.timers).forEach(k => { clearTimeout(this.timers[k]); document.body.classList.remove('t-' + k); });
        Typer.frozenUntil = 0; $$('.troll-overlay').forEach(e => e.remove());
        break;
    }
  },
  overlay(text, secs) {
    const el = document.createElement('div');
    el.className = 'troll-overlay'; el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), secs * 1000);
  },
  popup(text) {
    const el = document.createElement('div');
    el.className = 'modal troll-popup';
    el.innerHTML = `<div class="modal-box"><div style="font-size:54px">📢</div><h2>${esc(text)}</h2><button class="btn primary">OK</button></div>`;
    $('button', el).onclick = () => el.remove();
    document.body.appendChild(el);
    Sfx.play('boing');
  },
  confetti() {
    const colors = ['#ffcc33', '#ff4f7b', '#5ff5ff', '#7c5cff', '#4ade80'];
    for (let i = 0; i < 120; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw';
      c.style.background = colors[i % colors.length];
      c.style.animationDuration = 2 + Math.random() * 2 + 's';
      c.style.animationDelay = Math.random() * 0.8 + 's';
      c.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 5000);
    }
  },
  announce(text, from) {
    const el = document.createElement('div');
    el.className = 'announce';
    el.innerHTML = `📢 <b>Oznámení${from ? ' od ' + esc(from) : ''}:</b> ${esc(text)}`;
    document.body.appendChild(el);
    Sfx.play('power');
    setTimeout(() => el.classList.add('out'), 8000);
    setTimeout(() => el.remove(), 8600);
  },
};
