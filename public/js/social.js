// Globální chat, seznam hráčů online (globální souboje) a příchozí výzvy
const Social = {
  open: false, tab: 'chat', unread: 0, pollT: 0,
  init() {
    Net.on('auth_ok', m => { $('#gchat-log').innerHTML = ''; (m.chat || []).forEach(c => this.addMsg(c, true)); });
    Net.on('gchat', m => this.addMsg(m));
    Net.on('online_list', m => { if (this.pendingDuel) { const f = this.pendingDuel; this.pendingDuel = null; f(m); } this.renderOnline(m.players); });
    Net.on('toast', m => toast(m.text, m.kind || ''));
    Net.on('challenge_in', m => this.challenge(m));

    $('#chat-toggle').onclick = () => this.toggle();
    $$('.dock-tab').forEach(b => (b.onclick = () => this.setTab(b.dataset.tab)));
    $('#gchat-input').addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const v = e.target.value.trim();
        if (!v) return;
        if (!Net.send({ t: 'gchat', text: v })) return toast('Nejsi připojen/a.', 'bad');
        e.target.value = '';
      }
      if (e.key === 'Escape') e.target.blur();
    });
  },
  toggle(force) {
    this.open = force !== undefined ? force : !this.open;
    $('#chat-dock').classList.toggle('open', this.open);
    if (this.open) { this.unread = 0; this.badge(); this.setTab(this.tab); }
    else clearInterval(this.pollT);
  },
  setTab(t) {
    this.tab = t;
    $$('.dock-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $('#dock-chat').classList.toggle('hidden', t !== 'chat');
    $('#dock-online').classList.toggle('hidden', t !== 'online');
    clearInterval(this.pollT);
    if (t === 'online') { Net.send({ t: 'online' }); this.pollT = setInterval(() => Net.send({ t: 'online' }), 3000); }
    else setTimeout(() => $('#gchat-input').focus(), 0);
  },
  badge() {
    const b = $('#chat-badge');
    b.textContent = this.unread > 9 ? '9+' : this.unread;
    b.classList.toggle('hidden', !this.unread);
  },
  addMsg(m, history) {
    const el = $('#gchat-log');
    const d = document.createElement('div');
    d.className = 'gmsg' + (m.cid === Net.cid ? ' mine' : '');
    const time = new Date(m.at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
    d.innerHTML = `<span class="gtime">${time}</span> <a class="plink">${esc(m.name)}</a>${m.admin ? '<span class="admin-tag">A</span>' : ''}<span class="glvl">${m.level}</span>: ${esc(m.text)}`;
    $('.plink', d).onclick = () => PlayerProfile.open(m.name);
    el.appendChild(d);
    while (el.children.length > 80) el.firstChild.remove();
    el.scrollTop = el.scrollHeight;
    if (!history && (!this.open || this.tab !== 'chat') && m.cid !== Net.cid) { this.unread++; this.badge(); }
  },
  renderOnline(list) {
    const el = $('#online-list');
    $('#online-count').textContent = list.length;
    el.innerHTML = '';
    list.sort((a, b) => (a.cid === Net.cid ? -1 : b.cid === Net.cid ? 1 : b.level - a.level));
    for (const p of list) {
      const row = document.createElement('div');
      row.className = 'orow' + (p.cid === Net.cid ? ' me' : '');
      row.appendChild(Avatar.canvas(p, 34));
      const where = p.busy ? '⚔️ ve hře' : p.queue ? `⏳ fronta ${p.queue}` : p.inWorld ? '🌍 ve světě' : '🏠 v menu';
      row.insertAdjacentHTML('beforeend', `<div class="oinfo"><a class="plink">${esc(p.name)}</a>${p.admin ? ' <span class="admin-tag">A</span>' : ''} <span class="glvl">${p.level}</span><br><span class="muted">${where}</span></div>`);
      $('.plink', row).onclick = () => PlayerProfile.open(p.name);
      if (p.cid !== Net.cid) {
        const b = document.createElement('button');
        b.className = 'btn small primary'; b.textContent = '⚔️ 1v1'; b.disabled = p.busy;
        b.onclick = () => { if (Match.m && !Match.m.over) return toast('Právě hraješ zápas.', 'bad'); Net.send({ t: 'challenge', to: p.cid }); };
        row.appendChild(b);
      } else row.insertAdjacentHTML('beforeend', '<span class="muted">ty</span>');
      el.appendChild(row);
    }
  },
  challenge(m) {
    if (Match.m && !Match.m.over) return Net.send({ t: 'challenge_reply', from: m.from, accept: false });
    const el = document.createElement('div');
    el.className = 'challenge-card';
    el.innerHTML = `<div>⚔️ <b>${esc(m.name)}</b> (úr. ${m.level}) tě vyzývá na <b>1v1</b>!</div>
      <div class="row-btns"><button class="btn primary">Přijmout</button><button class="btn">Odmítnout</button></div><div class="cbar"></div>`;
    const reply = accept => { clearTimeout(timer); el.remove(); Net.send({ t: 'challenge_reply', from: m.from, accept }); };
    const [yes, no] = $$('button', el);
    yes.onclick = () => reply(true); no.onclick = () => reply(false);
    const timer = setTimeout(() => reply(false), 15000);
    $('#challenges').appendChild(el);
  },
};
