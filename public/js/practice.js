// Trénink: sekce s úrovněmi (hvězdy + XP) a volný test. Špatné písmeno se nenapíše – jen zabliká červeně.
const HOME = 'asdfghjkl', TOP = 'qwertzuiop', BOTTOM = 'yxcvbnm';
const SECTIONS = [
  { id: 'home', name: 'Základní řada', icon: '🏠', desc: 'a s d f g h j k l', known: '', goals: [12, 20],
    levels: [{ keys: 'fj' }, { keys: 'dk' }, { keys: 'sl' }, { keys: 'a' }, { keys: 'gh' }, { words: true }] },
  { id: 'top', name: 'Horní řada', icon: '⬆️', desc: 'q w e r t z u i o p', known: HOME, goals: [12, 20],
    levels: [{ keys: 'ei' }, { keys: 'ru' }, { keys: 'tz' }, { keys: 'wo' }, { keys: 'qp' }, { words: true }] },
  { id: 'bottom', name: 'Dolní řada', icon: '⬇️', desc: 'y x c v b n m', known: HOME + TOP, goals: [12, 20],
    levels: [{ keys: 'vn' }, { keys: 'cm' }, { keys: 'xb' }, { keys: 'y' }, { words: true }] },
  { id: 'words', name: 'Slova', icon: '📝', desc: 'krátká, střední, dlouhá', goals: [20, 30],
    levels: [{ list: 'short', n: 15 }, { list: 'short', n: 25 }, { list: 'medium', n: 15 }, { list: 'medium', n: 25 }, { list: 'long', n: 15 }, { list: 'list', n: 35 }] },
  { id: 'sent', name: 'Věty', icon: '💬', desc: 'velká písmena a tečky', goals: [20, 32],
    levels: [{ sent: 2 }, { sent: 3 }, { sent: 4 }, { sent: 5 }, { sent: 7 }] },
  { id: 'speed', name: 'Rychlost', icon: '⚡', desc: 'dosáhni cílové rychlosti', speed: true,
    levels: [{ timed: 30, goal: 20 }, { timed: 30, goal: 30 }, { timed: 30, goal: 40 }, { timed: 60, goal: 50 }, { timed: 60, goal: 60 }, { timed: 60, goal: 75 }] },
];

const Practice = {
  run: null, timer: 0, freeMode: 'words', freeDur: 30,
  onShow() { this.menu(); },
  onHide() { this.stop(); Typer.stop(); },
  stop() { clearInterval(this.timer); if (this.run) this.run.running = false; },
  lessonId(si, li) { return SECTIONS[si].id + '-' + li; },
  stars(si, li) { return (Profile.d.lessons || {})[this.lessonId(si, li)] || 0; },
  baseXp(si) { return 30 + si * 10; },

  menu() {
    this.stop(); Typer.stop();
    this.show('menu');
    const el = $('#pr-sections'); el.innerHTML = '';
    let totalStars = 0, maxStars = 0;
    SECTIONS.forEach((sec, si) => {
      const card = document.createElement('div');
      card.className = 'sec-card';
      const got = sec.levels.reduce((s, _, li) => s + this.stars(si, li), 0);
      totalStars += got; maxStars += sec.levels.length * 3;
      card.innerHTML = `<div class="sec-head"><span class="sec-icon">${sec.icon}</span><div><h3>${sec.name}</h3><span class="muted">${sec.desc}</span></div><span class="sec-stars">⭐ ${got}/${sec.levels.length * 3}</span></div><div class="lvls"></div>`;
      const lv = $('.lvls', card);
      sec.levels.forEach((L, li) => {
        const st = this.stars(si, li);
        const open = li === 0 || this.stars(si, li - 1) > 0;
        const b = document.createElement('button');
        b.className = 'lvl' + (st ? ' done' : '') + (open ? '' : ' locked');
        b.innerHTML = `<b>${open ? li + 1 : '🔒'}</b><span class="st">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span><em>${this.levelLabel(sec, L)}</em>`;
        b.onclick = () => open ? this.startLesson(si, li) : toast('Nejdřív dokonči předchozí úroveň.', 'bad');
        lv.appendChild(b);
      });
      el.appendChild(card);
    });
    $('#pr-total').textContent = `⭐ ${totalStars}/${maxStars} hvězd`;
  },
  levelLabel(sec, L) {
    if (L.keys) return L.keys.split('').join(' ');
    if (L.words) return 'slova';
    if (L.list) return `${L.n} slov`;
    if (L.sent) return `${L.sent} věty`;
    if (L.timed) return `${L.goal} sl/min`;
    return '';
  },
  show(v) { ['menu', 'run', 'result'].forEach(x => $('#pr-' + x).classList.toggle('hidden', x !== v)); },

  // ---------- generování textu ----------
  genLesson(si, li) {
    const sec = SECTIONS[si], L = sec.levels[li];
    const pick = s => s[Math.floor(Math.random() * s.length)];
    if (L.keys || L.words) {
      const sectionKeys = sec.levels.slice(0, li + 1).map(x => x.keys || '').join('');
      const known = (sec.known || '') + sectionKeys;
      if (L.words) {
        const all = sec.known + sec.levels.map(x => x.keys || '').join('');
        const ok = CZ_WORDS.list.filter(w => [...w].every(c => all.includes(c)));
        if (ok.length >= 8) return Array.from({ length: 22 }, () => pick(ok)).join(' ');
      }
      const fresh = L.keys || sectionKeys;
      const groups = [];
      for (let i = 0; i < 24; i++) {
        let g = '';
        const len = 2 + Math.floor(Math.random() * 4);
        for (let j = 0; j < len; j++) g += Math.random() < 0.55 ? pick(fresh) : pick(known);
        groups.push(g);
      }
      return groups.join(' ');
    }
    if (L.list) return Array.from({ length: L.n }, () => CZ_WORDS.random(CZ_WORDS[L.list])).join(' ');
    if (L.sent) { const s = [...CZ_WORDS.sentences].sort(() => Math.random() - 0.5); return s.slice(0, L.sent).join(' '); }
    if (L.timed) return Array.from({ length: 200 }, () => CZ_WORDS.random()).join(' ');
  },

  startLesson(si, li) {
    const L = SECTIONS[si].levels[li];
    this.begin({ text: this.genLesson(si, li), timed: L.timed || 0, lesson: { si, li }, title: `${SECTIONS[si].icon} ${SECTIONS[si].name} – úroveň ${li + 1}` });
  },
  startFree() {
    const text = this.freeMode === 'words'
      ? Array.from({ length: 200 }, () => CZ_WORDS.random()).join(' ')
      : Array.from({ length: 300 }, () => CZ_WORDS.random(CZ_WORDS.letters)).join('');
    this.begin({ text, timed: this.freeDur, letters: this.freeMode === 'letters', title: `🆓 Volný test – ${this.freeMode === 'words' ? 'slova' : 'písmena'} ${this.freeDur} s` });
  },
  setFree(k, v) {
    this[k] = v;
    $$(`[data-free="${k}"]`).forEach(b => b.classList.toggle('on', String(b.dataset.v) === String(v)));
  },

  // ---------- běh ----------
  begin(cfg) {
    this.stop();
    this.run = Object.assign({ pos: 0, correct: 0, errors: 0, started: 0, running: false, left: cfg.timed }, cfg);
    this.show('run');
    $('#pr-title').textContent = cfg.title;
    $('#pr-time-box').classList.toggle('hidden', !cfg.timed);
    this.render();
    this.updateStats();
    Typer.start({ char: ch => this.onChar(ch), escape: () => this.again(), tab: () => this.again() });
  },
  again() { const r = this.run; if (!r) return; if (r.lesson) this.startLesson(r.lesson.si, r.lesson.li); else this.startFree(); },

  render() {
    const r = this.run, box = $('#pr-text');
    box.className = 'type-text' + (r.letters ? ' letters' : '');
    let html = '', i = 0;
    if (r.letters) html = [...r.text].map(c => `<span data-i="${i++}">${esc(c)}</span>`).join('');
    else for (const w of r.text.split(' ')) {
      html += '<span class="w">';
      for (const c of w) html += `<span data-i="${i++}">${esc(c)}</span>`;
      html += '</span>';
      if (i < r.text.length) html += `<span data-i="${i++}" class="sp"> </span>`;
    }
    box.innerHTML = html;
    this.spans = $$('[data-i]', box);
    box.scrollTop = 0; box.scrollLeft = 0;
    this.cursor();
  },
  cursor() {
    const box = $('#pr-text');
    $$('.cur', box).forEach(s => s.classList.remove('cur'));
    const s = this.spans[this.run.pos];
    if (!s) return;
    s.classList.add('cur');
    if (this.run.letters) box.scrollLeft = s.offsetLeft - box.clientWidth / 2;
    else box.scrollTop = Math.max(0, s.offsetTop - box.offsetTop - s.offsetHeight * 1.6);
  },
  onChar(ch) {
    const r = this.run;
    if (!r || r.done) return;
    if (!r.running) {
      r.running = true; r.started = performance.now();
      this.timer = setInterval(() => {
        if (r.timed) { r.left = Math.max(0, r.timed - (performance.now() - r.started) / 1000); if (r.left <= 0) this.finish(); }
        this.updateStats();
      }, 100);
    }
    const want = r.text[r.pos];
    if (want === undefined) return;
    if (Typer.same(ch, want)) {
      this.spans[r.pos].classList.add('ok');
      r.pos++; r.correct++;
      Sfx.play('key');
      this.cursor();
      if (r.pos >= r.text.length) return this.finish();
    } else {
      // špatně → nic se nenapíše, jen červené bliknutí
      r.errors++;
      Typer.flash($('#pr-area'));
      Typer.flash(this.spans[r.pos]);
    }
    this.updateStats();
  },
  calc() {
    const r = this.run;
    const mins = r.started ? Math.max(1 / 60, (performance.now() - r.started) / 60000) : 0;
    return {
      wpm: mins ? Math.round(r.correct / 5 / mins) : 0,
      cpm: mins ? Math.round(r.correct / mins) : 0,
      acc: r.correct + r.errors ? Math.round((100 * r.correct) / (r.correct + r.errors)) : 100,
    };
  },
  updateStats() {
    const r = this.run, s = this.calc();
    $('#pr-time').textContent = Math.ceil(r.left || 0);
    $('#pr-wpm').textContent = r.letters ? s.cpm : s.wpm;
    $('#pr-wpm-l').textContent = r.letters ? 'znaků/min' : 'slov/min';
    $('#pr-acc').textContent = s.acc + '%';
    $('#pr-prog').style.width = r.timed ? (100 * (1 - r.left / r.timed)) + '%' : (100 * r.pos / r.text.length) + '%';
  },

  finish() {
    const r = this.run;
    if (!r || r.done) return;
    r.done = true; this.stop(); Typer.stop();
    const s = this.calc();
    const speed = r.letters ? s.cpm : s.wpm;
    let html;
    if (r.lesson) {
      const { si, li } = r.lesson, sec = SECTIONS[si], L = sec.levels[li];
      let stars = 0;
      if (sec.speed) { if (s.wpm >= L.goal && s.acc >= 85) stars = 1 + (s.acc >= 95 ? 1 : 0) + (s.wpm >= L.goal * 1.25 ? 1 : 0); }
      else if (s.acc >= 85) stars = 1 + (s.wpm >= sec.goals[0] ? 1 : 0) + (s.wpm >= sec.goals[1] ? 1 : 0);
      const prev = this.stars(si, li), base = this.baseXp(si);
      const xp = Math.max(0, stars - prev) * base + (stars ? 10 : 0);
      Profile.reward('lesson', { lesson: this.lessonId(si, li), stars, base });
      Sfx.play(stars ? 'win' : 'hurt');
      const need = sec.speed ? `${L.goal} slov/min a přesnost 85 %` : `přesnost aspoň 85 %`;
      const hasNext = li + 1 < sec.levels.length;
      html = `<h2>${stars ? 'Úroveň splněna!' : 'Zkus to znovu'}</h2>
        <div class="big-stars">${[0, 1, 2].map(i => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('')}</div>
        <div class="big-stats"><div><b>${s.wpm}</b><span>slov/min</span></div><div><b>${s.acc}%</b><span>přesnost</span></div><div><b>${r.errors}</b><span>chyb</span></div><div><b>+${xp}</b><span>XP</span></div></div>
        <p class="muted">${stars ? (sec.speed ? `★★ přesnost 95 % · ★★★ ${Math.round(L.goal * 1.25)} slov/min` : `★★ ${sec.goals[0]} slov/min · ★★★ ${sec.goals[1]} slov/min`) : 'Potřebuješ ' + need + '.'}</p>
        <div class="row-btns">${stars && hasNext ? `<button class="btn primary" onclick="Practice.startLesson(${si},${li + 1})">Další úroveň →</button>` : ''}
        <button class="btn ${stars && hasNext ? '' : 'primary'}" onclick="Practice.again()">Znovu (Tab)</button><button class="btn" onclick="Practice.menu()">Sekce</button></div>`;
    } else {
      const key = 'practice_' + (r.letters ? 'letters' : 'words');
      const xp = Math.round(r.correct * (s.acc / 100) * 0.5 * (r.timed === 60 ? 1.1 : 1));
      const isBest = speed > (Profile.d.best[key] || 0);
      Profile.reward('practice', { amount: xp, best: { key, val: speed } });
      html = `<h2>Hotovo! ${isBest ? '<span class="new-badge">Nový rekord</span>' : ''}</h2>
        <div class="big-stats"><div><b>${speed}</b><span>${r.letters ? 'znaků/min' : 'slov/min'}</span></div><div><b>${s.acc}%</b><span>přesnost</span></div><div><b>${r.correct}</b><span>správně</span></div><div><b>+${xp}</b><span>XP</span></div></div>
        <div class="row-btns"><button class="btn primary" onclick="Practice.again()">Znovu (Tab)</button><button class="btn" onclick="Practice.menu()">Sekce</button></div>`;
    }
    this.show('result');
    $('#pr-result').innerHTML = html;
    Typer.start({ tab: () => this.again(), enter: () => this.again(), escape: () => this.menu() });
  },
};
