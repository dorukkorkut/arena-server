const http = require('http');
const { Server } = require('socket.io');

const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/plain' }); r.end('Blok Arena sunucusu calisiyor'); });
const io = new Server(srv, { cors: { origin: '*' } });

const P = {};
const SPW = [[-42, 42], [42, 42], [-42, -42], [42, -42], [0, 24], [0, -24], [-24, 0], [24, 0]];
// Medkitler (konumlar haritadaki boş noktalardır)
const KITS = [[-24,-8],[24,8],[-8,24],[8,-24],[-40,0],[40,0],[0,40],[-1,-40],[-24,26],[24,-24]].map(([x, z]) => ({ x, z, on: true }));
const spw = () => SPW[Math.floor(Math.random() * SPW.length)];
const clean = n => String(n || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12) || 'Oyuncu';

io.on('connection', s => {
  const sp = spw();
  P[s.id] = { id: s.id, name: 'Oyuncu' + (100 + Math.floor(Math.random() * 900)), x: sp[0], y: 0, z: sp[1], yaw: 0, hp: 100, kills: 0, deaths: 0, dead: false, color: '#3b82f6' };
  s.emit('init', { id: s.id, players: P, kits: KITS.map(k => [k.x, k.z, k.on ? 1 : 0]) });
  s.broadcast.emit('join', P[s.id]);

  s.on('name', n => {
    const p = P[s.id]; if (!p) return;
    p.name = clean(n && n.name); const c = n && n.color; if (/^#[0-9a-f]{6}$/i.test(c)) p.color = c;
    io.emit('rename', { id: s.id, name: p.name, color: p.color });
  });

  s.on('state', d => {
    const p = P[s.id]; if (!p || p.dead || !d) return;
    const f = v => Math.max(-60, Math.min(60, +v || 0));
    p.x = f(d.x); p.z = f(d.z); p.y = Math.max(0, Math.min(20, +d.y || 0)); p.yaw = +d.yaw || 0;
  });

  s.on('hit', d => {
    const a = P[s.id], v = d && P[d.id];
    if (!a || !v || a.dead || v.dead || v === a) return;
    const dmg = Math.max(0, Math.min(200, +d.dmg || 0));
    if (Math.hypot(a.x - v.x, a.z - v.z) > 130) return;
    v.hp -= dmg;
    if (v.hp <= 0) {
      v.hp = 0; v.dead = true; v.deaths++; a.kills++;
      io.emit('kill', { k: a.id, v: v.id });
      setTimeout(() => {
        if (!P[v.id]) return;
        const q = spw();
        Object.assign(v, { x: q[0], z: q[1], y: 0, hp: 100, dead: false });
        io.to(v.id).emit('respawn', { x: q[0], z: q[1] });
      }, 3000);
    }
  });

  s.on('med', i => {
    const p = P[s.id], k = KITS[i];
    if (!p || p.dead || !k || !k.on || p.hp >= 100) return;
    if (Math.hypot(p.x - k.x, p.z - k.z) > 4) return;
    p.hp = Math.min(100, p.hp + 50); k.on = false;
    io.emit('kit', { i, on: false });
    setTimeout(() => { k.on = true; io.emit('kit', { i, on: true }); }, 15000);
  });

  s.on('disconnect', () => { delete P[s.id]; io.emit('leave', s.id); });
});

// saniyede 20 kez herkesin durumunu gönder
setInterval(() => {
  const o = {};
  for (const id in P) { const p = P[id]; o[id] = [p.x, p.y, p.z, p.yaw, p.hp, p.kills, p.deaths, p.dead ? 1 : 0]; }
  io.volatile.emit('snap', o);
}, 50);

srv.listen(process.env.PORT || 3000, () => console.log('Sunucu hazir'));
