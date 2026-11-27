// Kreslení postaviček: postava + skin + doplněk
(function () {
  const TAU = Math.PI * 2;

  function rr(p, x, y, w, h, r) {
    p.moveTo(x + r, y); p.arcTo(x + w, y, x + w, y + h, r); p.arcTo(x + w, y + h, x, y + h, r);
    p.arcTo(x, y + h, x, y, r); p.arcTo(x, y, x + w, y, r); p.closePath();
  }

  function bodyPath(ch, x, y, r) {
    const p = new Path2D();
    if (ch === 'robot') rr(p, x - r, y - r * 0.95, 2 * r, 1.9 * r, r * 0.32);
    else if (ch === 'sliz') {
      p.moveTo(x - r, y + r * 0.8);
      p.bezierCurveTo(x - r * 1.1, y - r * 1.35, x + r * 1.1, y - r * 1.35, x + r, y + r * 0.8);
      p.quadraticCurveTo(x, y + r * 1.05, x - r, y + r * 0.8);
    } else if (ch === 'duch') {
      p.moveTo(x - r, y + r * 0.9); p.lineTo(x - r, y - r * 0.1);
      p.arc(x, y - r * 0.1, r, Math.PI, 0); p.lineTo(x + r, y + r * 0.9);
      const w = (2 * r) / 4;
      for (let i = 0; i < 4; i++) p.quadraticCurveTo(x + r - (i + 0.5) * w, y + r * 0.55, x + r - (i + 1) * w, y + r * 0.9);
      p.closePath();
    } else p.arc(x, y, r, 0, TAU);
    return p;
  }

  function headTop(ch, y, r) {
    if (ch === 'sliz') return y - r * 0.78;
    if (ch === 'robot') return y - r * 0.95;
    if (ch === 'duch') return y - r * 1.1;
    return y - r;
  }

  function shade(hex, amt) {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const n = parseInt(c, 16);
    const f = v => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  function skinOverlay(ctx, skin, x, y, r, t) {
    switch (skin.fx) {
      case 'gradient': {
        const g = ctx.createLinearGradient(x, y - r, x, y + r);
        g.addColorStop(0, skin.alt); g.addColorStop(1, skin.base);
        ctx.fillStyle = g; ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3); break;
      }
      case 'stripes':
        ctx.fillStyle = skin.alt;
        for (let i = -4; i <= 4; i++) {
          ctx.beginPath();
          const sx = x + i * r * 0.45;
          ctx.moveTo(sx - r * 0.1, y - r * 1.4); ctx.lineTo(sx + r * 0.08, y - r * 1.4);
          ctx.lineTo(sx + r * 0.35, y + r * 1.4); ctx.lineTo(sx + r * 0.15, y + r * 1.4); ctx.fill();
        }
        break;
      case 'dots':
        ctx.fillStyle = skin.alt;
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
          ctx.beginPath(); ctx.arc(x + i * r * 0.55 + (j % 2 ? r * 0.27 : 0), y + j * r * 0.5, r * 0.11, 0, TAU); ctx.fill();
        }
        break;
      case 'ice': {
        const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, skin.base); g.addColorStop(1, '#7ccfff');
        ctx.fillStyle = g; ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3);
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = Math.max(1, r * 0.04);
        ctx.beginPath(); ctx.moveTo(x - r * 0.6, y + r * 0.2); ctx.lineTo(x - r * 0.3, y - r * 0.1); ctx.lineTo(x - r * 0.1, y + r * 0.3);
        ctx.moveTo(x + r * 0.3, y + r * 0.5); ctx.lineTo(x + r * 0.55, y + r * 0.2); ctx.stroke();
        break;
      }
      case 'gold': {
        const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
        g.addColorStop(0, '#fff0a8'); g.addColorStop(0.5, skin.base); g.addColorStop(1, '#b8860b');
        ctx.fillStyle = g; ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3);
        const s = ((t * 0.6) % 2) - 0.5;
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        ctx.beginPath(); const sx = x - r * 1.5 + s * r * 3;
        ctx.moveTo(sx, y - r * 1.5); ctx.lineTo(sx + r * 0.35, y - r * 1.5); ctx.lineTo(sx - r * 0.25, y + r * 1.5); ctx.lineTo(sx - r * 0.6, y + r * 1.5); ctx.fill();
        break;
      }
      case 'rainbow': {
        const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
        for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(i * 60 + t * 90) % 360},90%,62%)`);
        ctx.fillStyle = g; ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3); break;
      }
      case 'galaxy': {
        const g = ctx.createRadialGradient(x + r * 0.3, y - r * 0.2, r * 0.1, x, y, r * 1.3);
        g.addColorStop(0, skin.alt); g.addColorStop(1, skin.base);
        ctx.fillStyle = g; ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3);
        for (let i = 0; i < 14; i++) {
          const a = i * 2.39996, d = (0.15 + (i * 0.37) % 0.85) * r;
          const tw = 0.5 + 0.5 * Math.sin(t * 3 + i);
          ctx.fillStyle = `rgba(255,255,255,${0.35 + tw * 0.65})`;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.7, r * 0.035 * (1 + tw)), 0, TAU); ctx.fill();
        }
        break;
      }
    }
  }

  function eye(ctx, ex, ey, r, look) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1b1b2a'; ctx.beginPath(); ctx.arc(ex + look * r * 0.25, ey + r * 0.1, r * 0.52, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + look * r * 0.25 + r * 0.18, ey - r * 0.12, r * 0.17, 0, TAU); ctx.fill();
  }

  function drawBehind(ctx, ch, x, y, r, base, line) {
    ctx.lineWidth = line; ctx.strokeStyle = 'rgba(0,0,0,.35)';
    if (ch === 'kocka' || ch === 'liska') {
      const tall = ch === 'liska' ? 1.55 : 1.3;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * r * 0.85, y - r * 0.35); ctx.lineTo(x + s * r * 0.72, y - r * tall); ctx.lineTo(x + s * r * 0.2, y - r * 0.85);
        ctx.closePath(); ctx.fillStyle = base; ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + s * r * 0.72, y - r * 0.6); ctx.lineTo(x + s * r * 0.68, y - r * (tall - 0.25)); ctx.lineTo(x + s * r * 0.4, y - r * 0.82);
        ctx.closePath(); ctx.fillStyle = ch === 'liska' ? '#fff' : '#ffb3c7'; ctx.fill();
      }
    }
    if (ch === 'drak') {
      ctx.fillStyle = shade(base.startsWith('#') ? base : '#6fd16f', -0.15);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * r * 0.8, y); ctx.lineTo(x + s * r * 1.55, y - r * 0.7); ctx.lineTo(x + s * r * 1.35, y + r * 0.05);
        ctx.lineTo(x + s * r * 1.5, y + r * 0.2); ctx.lineTo(x + s * r * 0.85, y + r * 0.45); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#ffd36b';
      for (const k of [-0.45, 0, 0.45]) {
        ctx.beginPath(); ctx.moveTo(x + k * r - r * 0.15, y - r * 0.93); ctx.lineTo(x + k * r, y - r * 1.3 + Math.abs(k) * r * 0.3); ctx.lineTo(x + k * r + r * 0.15, y - r * 0.93); ctx.fill(); ctx.stroke();
      }
    }
    if (ch === 'robot') {
      ctx.strokeStyle = '#555'; ctx.lineWidth = Math.max(1.5, r * 0.08);
      ctx.beginPath(); ctx.moveTo(x, y - r * 0.95); ctx.lineTo(x, y - r * 1.35); ctx.stroke();
      ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.arc(x, y - r * 1.4, r * 0.13, 0, TAU); ctx.fill();
    }
  }

  function drawFace(ctx, ch, x, y, r, t) {
    const look = Math.sin(t * 0.7) * 0.6;
    const blink = (t % 4) > 3.85;
    const ey = y - r * 0.12, ex = r * 0.36, er = r * 0.2;
    ctx.lineCap = 'round';
    if (ch === 'robot') {
      ctx.fillStyle = '#1d2533'; const p = new Path2D(); rr(p, x - r * 0.72, ey - r * 0.25, r * 1.44, r * 0.5, r * 0.18); ctx.fill(p);
      ctx.fillStyle = '#5ff5ff';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * ex + look * r * 0.08, ey, blink ? r * 0.03 : r * 0.12, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#1d2533'; ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.beginPath(); ctx.moveTo(x - r * 0.3, y + r * 0.45); ctx.lineTo(x + r * 0.3, y + r * 0.45); ctx.stroke();
      return;
    }
    if (ch === 'ninja') {
      ctx.fillStyle = '#20202c'; const p = new Path2D(); rr(p, x - r * 0.98, ey - r * 0.32, r * 1.96, r * 0.6, r * 0.2); ctx.fill(p);
      ctx.strokeStyle = '#20202c'; ctx.lineWidth = Math.max(1.5, r * 0.12);
      ctx.beginPath(); ctx.moveTo(x + r * 0.95, ey); ctx.quadraticCurveTo(x + r * 1.3, ey - r * 0.1 + Math.sin(t * 5) * r * 0.1, x + r * 1.5, ey + r * 0.25); ctx.stroke();
    }
    if (ch === 'duch') {
      ctx.fillStyle = '#1b1b2a';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + s * ex, ey, r * 0.13, blink ? r * 0.03 : r * 0.2, 0, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(x, y + r * 0.35, r * 0.12, r * 0.16 + Math.sin(t * 3) * r * 0.03, 0, 0, TAU); ctx.fill();
      return;
    }
    if (ch === 'liska') {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 0.55, r * 0.42, 0, 0, TAU); ctx.fill();
    }
    for (const s of [-1, 1]) {
      if (blink) { ctx.strokeStyle = '#1b1b2a'; ctx.lineWidth = Math.max(1, r * 0.07); ctx.beginPath(); ctx.moveTo(x + s * ex - er, ey); ctx.lineTo(x + s * ex + er, ey); ctx.stroke(); }
      else eye(ctx, x + s * ex, ey, ch === 'sliz' ? er * 1.25 : er, look);
    }
    ctx.strokeStyle = '#1b1b2a'; ctx.lineWidth = Math.max(1, r * 0.07);
    if (ch === 'kocka' || ch === 'liska') {
      ctx.fillStyle = '#1b1b2a'; ctx.beginPath(); ctx.moveTo(x - r * 0.08, y + r * 0.18); ctx.lineTo(x + r * 0.08, y + r * 0.18); ctx.lineTo(x, y + r * 0.28); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y + r * 0.28); ctx.quadraticCurveTo(x - r * 0.1, y + r * 0.42, x - r * 0.22, y + r * 0.34);
      ctx.moveTo(x, y + r * 0.28); ctx.quadraticCurveTo(x + r * 0.1, y + r * 0.42, x + r * 0.22, y + r * 0.34); ctx.stroke();
      if (ch === 'kocka') {
        ctx.lineWidth = Math.max(0.8, r * 0.03); ctx.strokeStyle = 'rgba(30,30,40,.6)';
        for (const s of [-1, 1]) for (const k of [-0.06, 0.06]) {
          ctx.beginPath(); ctx.moveTo(x + s * r * 0.35, y + r * 0.25 + k * r); ctx.lineTo(x + s * r * 0.85, y + r * 0.2 + k * r * 2.5); ctx.stroke();
        }
      }
    } else if (ch === 'drak') {
      ctx.fillStyle = '#1b1b2a';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * r * 0.12, y + r * 0.28, r * 0.05, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.arc(x, y + r * 0.35, r * 0.3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    } else if (ch !== 'ninja') {
      ctx.beginPath(); ctx.arc(x, y + r * 0.22, r * 0.25, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
    if (ch === 'sliz') {
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(x - r * 0.5, y - r * 0.5, r * 0.15, r * 0.08, -0.6, 0, TAU); ctx.fill();
    }
  }

  function drawAcc(ctx, acc, ch, x, y, r, t) {
    const top = headTop(ch, y, r);
    const ey = y - r * 0.12, ex = r * 0.36;
    const lw = Math.max(1.2, r * 0.07);
    ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(0,0,0,.45)';
    switch (acc) {
      case 'ksiltovka':
        ctx.fillStyle = '#e63946';
        ctx.beginPath(); ctx.arc(x, top + r * 0.42, r * 0.68, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(x + r * 0.55, top + r * 0.4, r * 0.55, r * 0.12, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, top - r * 0.27, r * 0.08, 0, TAU); ctx.fill();
        break;
      case 'cylindr':
        ctx.fillStyle = '#1c1c24';
        ctx.fillRect(x - r * 0.45, top - r * 0.9, r * 0.9, r * 0.95); ctx.strokeRect(x - r * 0.45, top - r * 0.9, r * 0.9, r * 0.95);
        ctx.fillStyle = '#c1121f'; ctx.fillRect(x - r * 0.45, top - r * 0.2, r * 0.9, r * 0.18);
        ctx.fillStyle = '#1c1c24'; ctx.beginPath(); ctx.ellipse(x, top + r * 0.05, r * 0.8, r * 0.13, 0, 0, TAU); ctx.fill(); ctx.stroke();
        break;
      case 'koruna': {
        const g = ctx.createLinearGradient(x, top - r * 0.7, x, top + r * 0.1);
        g.addColorStop(0, '#fff3a0'); g.addColorStop(1, '#e0a400');
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(x - r * 0.6, top + r * 0.12); ctx.lineTo(x - r * 0.65, top - r * 0.5); ctx.lineTo(x - r * 0.32, top - r * 0.2);
        ctx.lineTo(x, top - r * 0.7); ctx.lineTo(x + r * 0.32, top - r * 0.2); ctx.lineTo(x + r * 0.65, top - r * 0.5); ctx.lineTo(x + r * 0.6, top + r * 0.12);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ['#e63946', '#3d8bff', '#2ecc71'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + (i - 1) * r * 0.35, top - r * 0.05, r * 0.08, 0, TAU); ctx.fill(); });
        const sp = (t * 2) % 3;
        ctx.fillStyle = `rgba(255,255,255,${Math.max(0, 1 - Math.abs(sp - 1))})`;
        ctx.beginPath(); ctx.arc(x, top - r * 0.62, r * 0.07, 0, TAU); ctx.fill();
        break;
      }
      case 'party': {
        ctx.save(); ctx.translate(x + r * 0.15, top + r * 0.1); ctx.rotate(0.2);
        ctx.beginPath(); ctx.moveTo(-r * 0.4, 0); ctx.lineTo(0, -r * 1.05); ctx.lineTo(r * 0.4, 0); ctx.closePath();
        ctx.fillStyle = '#ffcc00'; ctx.fill(); ctx.save(); ctx.clip();
        ctx.fillStyle = '#ff4fa3'; for (let i = 0; i < 4; i++) ctx.fillRect(-r, -r * (0.2 + i * 0.27), r * 2, r * 0.12);
        ctx.restore(); ctx.stroke();
        ctx.fillStyle = '#3df2ff'; ctx.beginPath(); ctx.arc(0, -r * 1.07, r * 0.13, 0, TAU); ctx.fill();
        ctx.restore(); break;
      }
      case 'kouzelnik':
        ctx.fillStyle = '#4b2a9a';
        ctx.beginPath(); ctx.ellipse(x, top + r * 0.1, r * 0.95, r * 0.18, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - r * 0.55, top + r * 0.08); ctx.quadraticCurveTo(x - r * 0.1, top - r * 0.6, x + r * 0.45, top - r * 1.15);
        ctx.quadraticCurveTo(x + r * 0.15, top - r * 0.5, x + r * 0.55, top + r * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe066';
        [[-0.15, -0.2], [0.15, -0.55], [0.05, 0]].forEach(([a, b], i) => star(ctx, x + a * r, top + b * r, r * (0.1 + 0.03 * Math.sin(t * 4 + i))));
        break;
      case 'rohy':
        ctx.fillStyle = '#d62828';
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(x + s * r * 0.55, top + r * 0.3); ctx.quadraticCurveTo(x + s * r * 0.95, top - r * 0.1, x + s * r * 0.8, top - r * 0.55);
          ctx.quadraticCurveTo(x + s * r * 0.6, top - r * 0.05, x + s * r * 0.25, top + r * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        break;
      case 'svatozar': {
        const hy = top - r * 0.35 + Math.sin(t * 2) * r * 0.06;
        ctx.save(); ctx.shadowColor = '#ffe066'; ctx.shadowBlur = r * 0.5;
        ctx.strokeStyle = '#ffe066'; ctx.lineWidth = Math.max(2, r * 0.13);
        ctx.beginPath(); ctx.ellipse(x, hy, r * 0.55, r * 0.15, 0, 0, TAU); ctx.stroke(); ctx.restore();
        break;
      }
      case 'celenka':
        ctx.fillStyle = '#e63946';
        ctx.fillRect(x - r * 0.97, top + r * 0.38, r * 1.94, r * 0.2);
        ctx.beginPath(); ctx.moveTo(x - r * 0.9, top + r * 0.45); ctx.lineTo(x - r * 1.35, top + r * 0.3 + Math.sin(t * 5) * r * 0.1); ctx.lineTo(x - r * 1.3, top + r * 0.62); ctx.fill();
        break;
      case 'sluchatka':
        ctx.strokeStyle = '#2b2d42'; ctx.lineWidth = Math.max(2, r * 0.13);
        ctx.beginPath(); ctx.arc(x, y - r * 0.05, r * 1.0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#2b2d42'; ctx.beginPath(); ctx.ellipse(x + s * r * 0.98, y - r * 0.05, r * 0.2, r * 0.32, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ef476f'; ctx.beginPath(); ctx.ellipse(x + s * r * 1.04, y - r * 0.05, r * 0.08, r * 0.18, 0, 0, TAU); ctx.fill();
        }
        break;
      case 'bryle':
        ctx.strokeStyle = '#2b2d42'; ctx.lineWidth = Math.max(1.5, r * 0.07);
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * ex, ey, r * 0.26, 0, TAU); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(x - ex + r * 0.26, ey); ctx.lineTo(x + ex - r * 0.26, ey); ctx.stroke();
        break;
      case 'slunecni':
        ctx.fillStyle = '#111'; ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(1.5, r * 0.07);
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(x + s * (ex - r * 0.3), ey - r * 0.15); ctx.lineTo(x + s * (ex + r * 0.3), ey - r * 0.15);
          ctx.quadraticCurveTo(x + s * (ex + r * 0.28), ey + r * 0.25, x + s * ex, ey + r * 0.22); ctx.quadraticCurveTo(x + s * (ex - r * 0.3), ey + r * 0.2, x + s * (ex - r * 0.3), ey - r * 0.15); ctx.fill();
        }
        ctx.beginPath(); ctx.moveTo(x - ex + r * 0.3, ey - r * 0.1); ctx.lineTo(x + ex - r * 0.3, ey - r * 0.1); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x - ex - r * 0.18, ey - r * 0.08, r * 0.12, r * 0.05);
        break;
      case 'motylek': {
        const by = y + r * 0.78;
        ctx.fillStyle = '#e63946';
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x + s * r * 0.35, by - r * 0.2); ctx.lineTo(x + s * r * 0.35, by + r * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(x, by, r * 0.08, 0, TAU); ctx.fill(); ctx.stroke();
        break;
      }
    }
  }

  function star(ctx, x, y, s) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? s * 0.45 : s;
      i ? ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) : ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath(); ctx.fill();
  }

  // x,y = střed těla, size = přibližná výška postavy
  function drawAvatar(ctx, x, y, size, look, t = performance.now() / 1000, opts = {}) {
    const ch = look.char || 'kocka';
    const skin = CATALOG.skin(look.skin);
    const r = size * 0.36;
    const bob = opts.moving ? Math.abs(Math.sin(t * 10)) * r * 0.12 : Math.sin(t * 2) * r * 0.03;
    y -= bob;
    const line = Math.max(1.2, r * 0.07);
    ctx.save();
    if (opts.shadow !== false) {
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + bob + r * 0.98, r * 0.8, r * 0.18, 0, 0, TAU); ctx.fill();
    }
    if (opts.flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
    drawBehind(ctx, ch, x, y, r, skin.base, line);
    const body = bodyPath(ch, x, y, r);
    if (ch === 'duch') ctx.globalAlpha = 0.88;
    ctx.fillStyle = skin.base; ctx.fill(body);
    ctx.save(); ctx.clip(body); skinOverlay(ctx, skin, x, y, r, t);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.45, r * 0.45, r * 0.3, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.1)'; ctx.beginPath(); ctx.ellipse(x + r * 0.3, y + r * 0.75, r * 0.9, r * 0.4, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.lineWidth = line; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke(body);
    drawFace(ctx, ch, x, y, r, t);
    if (look.acc && look.acc !== 'none') drawAcc(ctx, look.acc, ch, x, y, r, t);
    ctx.restore();
  }

  // jednorázový náhled do malého canvasu
  function avatarCanvas(look, px = 64, opts = {}) {
    const c = document.createElement('canvas');
    const dpr = window.devicePixelRatio || 1;
    c.width = px * dpr; c.height = px * dpr; c.style.width = px + 'px'; c.style.height = px + 'px';
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    drawAvatar(ctx, px / 2, px * 0.56, px * 0.72, look, opts.t || 1, { shadow: false });
    return c;
  }

  // zbraň: x,y = rukojeť, ang = směr, s = měřítko
  function drawGun(ctx, x, y, ang, gunId, s = 1) {
    const g = CATALOG.gun(gunId);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    if (Math.cos(ang) < 0) ctx.scale(1, -1);
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.fillStyle = g.body;
    ctx.fillRect(-4, 0, 7, 10); ctx.strokeRect(-4, 0, 7, 10);                 // rukojeť
    ctx.fillRect(-6, -6, g.len * 0.55, 8); ctx.strokeRect(-6, -6, g.len * 0.55, 8); // tělo
    ctx.fillStyle = g.id === 'zlata' ? '#ffec80' : '#2b2b33';
    ctx.fillRect(-6 + g.len * 0.55, -4.5, g.len * 0.6, 4.5);                   // hlaveň
    if (g.id === 'odstrelovacka') { ctx.fillStyle = '#111'; ctx.fillRect(4, -11, 12, 4); }
    if (g.id === 'raketomet') { ctx.fillStyle = '#558b2f'; ctx.fillRect(-10, -9, g.len, 11); ctx.fillStyle = '#ff5d3a'; ctx.beginPath(); ctx.arc(g.len - 8, -3.5, 4, 0, TAU); ctx.fill(); }
    if (g.id === 'laser') { ctx.fillStyle = g.color; ctx.fillRect(-2, -4, g.len * 0.4, 2); }
    if (g.id === 'kuse') { ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(g.len * 0.6, -2, 10, -1.2, 1.2); ctx.stroke(); }
    if (g.id === 'brokovnice') { ctx.fillStyle = '#2b2b33'; ctx.fillRect(-6 + g.len * 0.55, 0, g.len * 0.6, 3); }
    ctx.restore();
  }
  function gunCanvas(gunId, px = 64) {
    const c = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
    c.width = px * dpr; c.height = px * dpr; c.style.width = px + 'px'; c.style.height = px + 'px';
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    const g = CATALOG.gun(gunId);
    const s = px / 48;
    drawGun(ctx, px / 2 - (g.len * 1.15 * s) / 2 + 6 * s, px / 2 - 2 * s, 0, gunId, s);
    return c;
  }

  window.Avatar = { draw: drawAvatar, canvas: avatarCanvas, star, gun: drawGun, gunCanvas };
})();
