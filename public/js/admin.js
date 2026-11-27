// Admin panel: přehled, hráči, bany, filtr chatu, log, troll akce
const TROLL_LIST = [
  ['shake', '📳 Třes'], ['flip', '🙃 Vzhůru nohama'], ['spin', '🌀 Točení'], ['rainbow', '🌈 Duha'], ['blur', '🌫️ Rozmazání'],
  ['mirror', '🪞 Zrcadlo'], ['freeze', '❄️ Zmrazit psaní'], ['message', '📢 Falešná zpráva'], ['confetti', '🎉 Konfety'],
  ['boing', '🔊 Boing'], ['tiny', '🐜 Zmenšit (svět)'], ['giant', '🦖 Obr (svět)'], ['teleport', '💦 Do fontány (svět)'], ['reset', '♻️ Zrušit vše'],
];
const Admin = {
  tab: 'overview', data: null, poll: 0, logFilter: '',
  init() {
    Net.on('admin_overview', d => { this.data = d; this.render(); });
    $$('.adm-tab').forEach(b => (b.onclick = () => this.setTab(b.dataset.tab)));
    $('#adm-announce-btn').onclick = () => { const v = $('#adm-announce').value.trim(); if (v) { this.cmd({ a: 'announce', text: v }); $('#adm-announce').value = ''; } };
    $('#adm-filter-add').onclick = () => { const v = $('#adm-filter-word').value.trim(); if (v) { this.cmd({ a: 'filter_add', word: v }); $('#adm-filter-word').value = ''; } };
    $('#adm-filter-toggle').onclick = () => this.cmd({ a: 'filter_toggle' });
    $('#adm-search').oninput = () => this.render();
    $('#adm-log-filter').onchange = e => { this.logFilter = e.target.value; this.render(); };
    // troll všem
    const all = $('#adm-troll-all');
    TROLL_LIST.forEach(([k, n]) => { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = n; b.onclick = () => this.troll(null, k, true); all.appendChild(b); });
  },
  onShow() { this.setTab(this.tab); this.refreshNow(); this.poll = setInterval(() => this.refreshNow(), 2500); },
  onHide() { clearInterval(this.poll); },
  refreshNow() { if (!$('#adm-modal') || $('#adm-modal').classList.contains('hidden')) Net.send({ t: 'admin', a: 'overview' }); },
  cmd(o) { Net.send(Object.assign({ t: 'admin' }, o)); setTimeout(() => Net.send({ t: 'admin', a: 'overview' }), 250); },
  setTab(t) {
    this.tab = t;
    $$('.adm-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $$('.adm-pane').forEach(p => p.classList.toggle('hidden', p.id !== 'admp-' + t));
    this.render();
  },
  fmtTime(ms) { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`; },
  fmtDate(t) { return t ? new Date(t).toLocaleString('cs-CZ') : '–'; },

  render() {
    const d = this.data; if (!d) return;
    if (this.tab === 'overview') {
      $('#adm-cards').innerHTML = [
        ['🟢 Online', d.online.length], ['🌍 Ve světě', `${d.world}/50`], ['⚔️ Zápasy', d.matches.length],
        ['⏳ Fronty', Object.entries(d.queues).map(([k, v]) => `${k}: ${v}`).join(' · ')], ['👤 Účty', d.accounts.length],
        ['⛔ Bany', d.accounts.filter(a => a.ban).length + d.ipBans.length], ['⏱️ Běží', this.fmtTime(d.uptime)], ['💾 Paměť', d.mem + ' MB'], ['🗄️ Úložiště', d.storage],
      ].map(([k, v]) => `<div class="adm-card"><span>${k}</span><b>${v}</b></div>`).join('');
      $('#adm-online').innerHTML = d.online.map(o => `<tr><td>${esc(o.name)}${o.admin ? ' <span class="admin-tag">A</span>' : ''}</td><td>${o.level || ''}</td><td>${esc(o.where)}</td><td class="muted">${esc(o.ip || '')}</td>
        <td>${o.user && o.cid !== Net.cid ? `<button class="btn small" data-troll="${o.cid}">😈 Troll</button> <button class="btn small" data-kick="${o.cid}">👢 Kick</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nikdo</td></tr>';
      $('#adm-matches').innerHTML = d.matches.map(m => `<tr><td>#${m.id}</td><td>${m.mode}</td><td>${m.teams.map(t => esc(t.join(', '))).join(' <b>vs</b> ')}</td><td>${m.hp.join(' : ')}</td><td><button class="btn small" data-end="${m.id}">Ukončit</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Žádné zápasy</td></tr>';
    }
    if (this.tab === 'players') {
      const q = $('#adm-search').value.trim().toLowerCase();
      const list = d.accounts.filter(a => !q || a.key.includes(q)).sort((a, b) => b.online - a.online || b.xp - a.xp);
      $('#adm-players').innerHTML = list.map(a => {
        const on = d.online.find(o => o.user === a.key);
        const status = [a.online ? '<span class="dot-on"></span>online' : 'offline', a.admin ? '<span class="admin-tag">ADMIN</span>' : '', a.ban ? '<span class="warn">BAN</span>' : '', a.muted ? '🔇' : ''].join(' ');
        return `<tr><td><a class="plink" data-prof="${esc(a.name)}">${esc(a.name)}</a></td><td>${a.level}</td><td>${a.xp}</td><td>${a.coins}</td><td>${status}</td><td class="muted">${this.fmtDate(a.lastSeen)}</td>
          <td class="adm-actions">
            <button class="btn small" data-give="${a.key}">💰 Dát</button>
            <button class="btn small" data-items="${a.key}">🎁 Vše</button>
            <button class="btn small" data-mute="${a.key}">${a.muted ? '🔊 Odmlčet' : '🔇 Umlčet'}</button>
            ${a.ban ? `<button class="btn small" data-unban="${a.key}">✅ Odbanovat</button>` : `<button class="btn small danger" data-ban="${a.key}">⛔ Ban</button>`}
            ${on && on.cid !== Net.cid ? `<button class="btn small" data-troll="${on.cid}">😈 Troll</button><button class="btn small" data-kick="${on.cid}">👢 Kick</button>` : ''}
            <button class="btn small" data-admin="${a.key}">${a.admin ? '⬇ Odebrat admina' : '⬆ Admin'}</button>
            <button class="btn small ghost" data-reset="${a.key}">♻ Reset</button>
          </td></tr>`;
      }).join('');
    }
    if (this.tab === 'bans') {
      const banned = d.accounts.filter(a => a.ban);
      $('#adm-bans').innerHTML = banned.map(a => `<tr><td>${esc(a.name)}</td><td>${esc(a.ban.reason)}</td><td>${a.ban.until ? this.fmtDate(a.ban.until) : '<b>natrvalo</b>'}</td><td>${esc(a.ban.by)}</td><td>${this.fmtDate(a.ban.at)}</td><td><button class="btn small" data-unban="${a.key}">Odbanovat</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nikdo není zablokovaný.</td></tr>';
      $('#adm-ipbans').innerHTML = d.ipBans.map(b => `<tr><td>${esc(b.ip)}</td><td>${esc(b.user || '')}</td><td>${esc(b.reason)}</td><td>${b.until ? this.fmtDate(b.until) : 'natrvalo'}</td><td><button class="btn small" data-unbanip="${esc(b.ip)}">Odblokovat IP</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Žádné IP bany.</td></tr>';
    }
    if (this.tab === 'filter') {
      $('#adm-filter-state').innerHTML = d.filter.on ? '<span class="good-t">ZAPNUTÝ</span>' : '<span class="warn">VYPNUTÝ</span>';
      $('#adm-filter-toggle').textContent = d.filter.on ? 'Vypnout filtr' : 'Zapnout filtr';
      $('#adm-filter-builtin').textContent = d.filter.builtin;
      $('#adm-filter-words').innerHTML = d.filter.words.map(w => `<span class="chip">${esc(w)} <button data-unfilter="${esc(w)}">✕</button></span>`).join('') || '<span class="muted">Žádná vlastní slova.</span>';
    }
    if (this.tab === 'log') {
      const types = [...new Set(d.log.map(l => l.type))];
      const sel = $('#adm-log-filter');
      if (sel.options.length !== types.length + 1) sel.innerHTML = '<option value="">Vše</option>' + types.map(t => `<option ${t === this.logFilter ? 'selected' : ''}>${t}</option>`).join('');
      $('#adm-log').innerHTML = d.log.filter(l => !this.logFilter || l.type === this.logFilter).map(l => `<div><span class="gtime">${new Date(l.at).toLocaleTimeString('cs-CZ')}</span> <span class="log-type t-${l.type}">${l.type}</span> ${esc(l.text)}</div>`).join('');
    }
    this.bind();
  },

  bind() {
    const on = (attr, fn) => $$(`#scr-admin [data-${attr}]`).forEach(b => (b.onclick = () => fn(b.dataset[attr])));
    on('kick', cid => confirm('Vyhodit hráče?') && this.cmd({ a: 'kick', cid }));
    on('end', id => this.cmd({ a: 'end_match', id }));
    on('troll', cid => this.trollMenu(cid));
    on('prof', n => PlayerProfile.open(n));
    on('give', user => this.giveMenu(user));
    on('items', user => confirm('Dát hráči všechny skiny, doplňky a zbraně?') && this.cmd({ a: 'all_items', user }));
    on('mute', user => this.cmd({ a: this.data.accounts.find(a => a.key === user).muted ? 'unmute' : 'mute', user }));
    on('ban', user => this.banMenu(user));
    on('unban', user => this.cmd({ a: 'unban', user }));
    on('unbanip', ip => this.cmd({ a: 'unban_ip', ip }));
    on('admin', user => { const a = this.data.accounts.find(x => x.key === user); if (confirm(a.admin ? `Odebrat admina hráči ${a.name}?` : `Udělat z ${a.name} admina?`)) this.cmd({ a: a.admin ? 'unadmin' : 'admin', user }); });
    on('reset', user => confirm('Opravdu resetovat celý profil (XP, mince, předměty)? Nelze vrátit.') && this.cmd({ a: 'reset_profile', user }));
    on('unfilter', word => this.cmd({ a: 'filter_remove', word }));
  },

  modal(html) {
    const m = $('#adm-modal');
    $('#adm-modal-box').innerHTML = `<button class="dock-x modal-x" onclick="Admin.closeModal()">✕</button>` + html;
    m.classList.remove('hidden');
  },
  closeModal() { $('#adm-modal').classList.add('hidden'); },
  name(user) { const a = this.data.accounts.find(x => x.key === user); return a ? a.name : user; },

  giveMenu(user) {
    this.modal(`<h3>💰 Dát / vzít – ${esc(this.name(user))}</h3><p class="muted">Záporné číslo body odebere.</p>
      <label>XP</label><input id="g-xp" type="number" value="100"><label>Mince</label><input id="g-coins" type="number" value="100">
      <div class="row-btns"><button class="btn primary" id="g-ok">Potvrdit</button></div>`);
    $('#g-ok').onclick = () => { this.cmd({ a: 'give', user, xp: +$('#g-xp').value, coins: +$('#g-coins').value }); this.closeModal(); };
  },
  banMenu(user) {
    this.modal(`<h3>⛔ Zablokovat – ${esc(this.name(user))}</h3>
      <label>Důvod</label><input id="b-reason" maxlength="120" placeholder="např. nadávky v chatu">
      <label>Délka</label><select id="b-hours"><option value="1">1 hodina</option><option value="24">1 den</option><option value="168">7 dní</option><option value="720">30 dní</option><option value="0">Natrvalo</option></select>
      <label class="opt"><input type="checkbox" id="b-ip"> Zablokovat i IP adresu (nové účty ze stejného počítače/sítě)</label>
      <div class="row-btns"><button class="btn danger" id="b-ok">Zablokovat</button></div>`);
    $('#b-ok').onclick = () => { this.cmd({ a: 'ban', user, reason: $('#b-reason').value, hours: +$('#b-hours').value, ip: $('#b-ip').checked }); this.closeModal(); };
  },
  trollMenu(cid) {
    const o = this.data.online.find(x => x.cid === cid);
    this.modal(`<h3>😈 Troll – ${esc(o ? o.name : '')}</h3>
      <div class="row"><label>Délka (s)</label><input id="t-secs" type="number" value="8" min="1" max="30" style="width:90px"></div>
      <label>Text falešné zprávy</label><input id="t-text" maxlength="140" placeholder="Tvůj počítač má virus! 😱">
      <div class="troll-grid"></div>`);
    const g = $('#adm-modal-box .troll-grid');
    TROLL_LIST.forEach(([k, n]) => { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = n; b.onclick = () => this.troll(cid, k, false); g.appendChild(b); });
  },
  troll(cid, kind, all) {
    const secs = +((all ? $('#t-secs-all') : $('#t-secs')) || {}).value || 8;
    const text = ((all ? $('#adm-troll-text') : $('#t-text')) || {}).value || '';
    this.cmd({ a: 'troll', cid, kind, all, secs, text });
    toast(`Troll „${kind}“ odeslán${all ? ' všem' : ''} 😈`);
  },
};
