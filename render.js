'use strict';
// ===== スプライト生成 =====
function makeCanvas(size, fn) {
  const c = document.createElement('canvas');
  c.width = c.height = size * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.lineJoin = 'round'; g.lineCap = 'round';
  fn(g, size / 2);
  return c;
}
function flashOf(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  return c;
}
function circ(g, x, y, r, fill, stroke, lw) {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1.5; g.stroke(); }
}
const ENEMY_DRAW = {
  bat(g, c, f) {
    g.fillStyle = '#3b1d52'; g.strokeStyle = '#000a'; g.lineWidth = 1.2;
    const wy = f ? -9 : 3;
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(c + s * 3, c - 1); g.lineTo(c + s * 15, c + wy); g.lineTo(c + s * 11, c + 3); g.lineTo(c + s * 7, c + 1); g.lineTo(c + s * 4, c + 5); g.closePath(); g.fill(); g.stroke();
    }
    circ(g, c, c, 6.5, '#5b2d7c', '#000a');
    circ(g, c - 2.3, c - 1, 1.4, '#ff3b3b'); circ(g, c + 2.3, c - 1, 1.4, '#ff3b3b');
  },
  zombie(g, c, f) {
    const sw = f ? 1.5 : -1.5;
    g.fillStyle = '#4c7a3c';
    g.fillRect(c - 12, c + 1 + sw, 6, 4); g.fillRect(c + 6, c + 1 - sw, 6, 4);
    circ(g, c, c + 2, 10.5, '#5f9449', '#0008');
    circ(g, c, c - 6, 7.5, '#7db267', '#0008');
    circ(g, c - 2.8, c - 7, 1.7, '#ffef3a'); circ(g, c + 2.8, c - 7, 1.7, '#ffef3a');
    g.strokeStyle = '#2d4a23'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(c - 3, c - 3); g.lineTo(c + 3, c - 2.4); g.stroke();
    g.fillStyle = '#3e5f86'; g.fillRect(c - 7, c + 6, 14, 5);
  },
  ghost(g, c, f) {
    g.fillStyle = 'rgba(222,232,255,0.88)'; g.strokeStyle = '#7a88b0'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(c, c - 2, 10, Math.PI, 0);
    const o = f ? 2 : -2;
    g.lineTo(c + 10, c + 10); g.quadraticCurveTo(c + 7, c + 6 + o, c + 5, c + 10); g.quadraticCurveTo(c + 2.5, c + 6 - o, c, c + 10);
    g.quadraticCurveTo(c - 2.5, c + 6 + o, c - 5, c + 10); g.quadraticCurveTo(c - 7, c + 6 - o, c - 10, c + 10);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#1b1f33';
    g.beginPath(); g.ellipse(c - 3.5, c - 2, 2, 3, 0, 0, TAU); g.ellipse(c + 3.5, c - 2, 2, 3, 0, 0, TAU); g.fill();
    circ(g, c, c + 4, 1.6, '#1b1f33');
  },
  skeleton(g, c, f) {
    g.strokeStyle = '#d8d2c0'; g.lineWidth = 2;
    const sw = f ? 2 : -2;
    g.beginPath(); g.moveTo(c, c + 2); g.lineTo(c, c + 11);
    for (let i = 0; i < 3; i++) { g.moveTo(c - 5, c + 4 + i * 2.6); g.lineTo(c + 5, c + 4 + i * 2.6); }
    g.moveTo(c - 6, c + 4); g.lineTo(c - 10, c + 9 + sw); g.moveTo(c + 6, c + 4); g.lineTo(c + 10, c + 9 - sw);
    g.moveTo(c, c + 11); g.lineTo(c - 4, c + 15); g.moveTo(c, c + 11); g.lineTo(c + 4, c + 15);
    g.stroke();
    circ(g, c, c - 5, 8, '#efe9d8', '#0007');
    g.fillStyle = '#efe9d8'; g.fillRect(c - 4.5, c + 0.5, 9, 4);
    circ(g, c - 3, c - 5.5, 2.3, '#111'); circ(g, c + 3, c - 5.5, 2.3, '#111');
    circ(g, c - 3, c - 5.5, 0.8, '#f33'); circ(g, c + 3, c - 5.5, 0.8, '#f33');
    g.strokeStyle = '#555'; g.lineWidth = 0.8; g.beginPath();
    for (let i = -3; i <= 3; i += 2) { g.moveTo(c + i, c + 1); g.lineTo(c + i, c + 4); }
    g.stroke();
  },
  golem(g, c, f) {
    g.fillStyle = '#6e604f'; g.strokeStyle = '#2a2219'; g.lineWidth = 1.8;
    const s = f ? 1 : -1;
    g.beginPath();
    const pts = [[-17, -4], [-11, -16], [0, -19], [12, -15], [18, -3], [15, 12], [4, 18], [-9, 17], [-17, 9]];
    pts.forEach(([x, y], i) => (i ? g.lineTo(c + x, c + y + (i % 2 ? s : -s) * 0.6) : g.moveTo(c + x, c + y)));
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#8a7a64';
    g.beginPath(); g.moveTo(c - 9, c - 10); g.lineTo(c + 2, c - 14); g.lineTo(c + 6, c - 6); g.lineTo(c - 6, c - 4); g.closePath(); g.fill();
    g.fillStyle = '#4c4236'; g.fillRect(c - 10, c + 4, 8, 6); g.fillRect(c + 4, c + 6, 7, 5);
    circ(g, c - 5, c - 3, 2.6, '#ff9a1f'); circ(g, c + 5, c - 3, 2.6, '#ff9a1f');
    circ(g, c - 5, c - 3, 1.1, '#fff6b0'); circ(g, c + 5, c - 3, 1.1, '#fff6b0');
  },
  boss(g, c, f) {
    const s = f ? 2 : 0;
    g.fillStyle = '#4a0d18';
    for (const d of [-1, 1]) {
      g.beginPath(); g.moveTo(c + d * 16, c - 6); g.lineTo(c + d * 40, c - 22 + s); g.lineTo(c + d * 36, c + 2); g.lineTo(c + d * 28, c - 4); g.lineTo(c + d * 24, c + 10); g.closePath(); g.fill();
    }
    circ(g, c, c + 4, 27, '#8a1428', '#2a0008', 2.5);
    g.fillStyle = '#efe2c8';
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(c + d * 12, c - 16); g.lineTo(c + d * 24, c - 38); g.lineTo(c + d * 20, c - 13); g.closePath(); g.fill(); }
    g.fillStyle = '#ffde3a';
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(c + d * 4, c - 4); g.lineTo(c + d * 16, c - 9); g.lineTo(c + d * 13, c); g.closePath(); g.fill(); }
    g.fillStyle = '#240006'; g.beginPath(); g.ellipse(c, c + 14, 12, 6 + s, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff';
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(c + i * 4.5 - 2, c + 9); g.lineTo(c + i * 4.5 + 2, c + 9); g.lineTo(c + i * 4.5, c + 14); g.fill(); }
  },
};
const SPR = {};
for (const k in ENEMY_DRAW) {
  const size = ETYPES[k].size;
  SPR[k] = [0, 1].map(f => makeCanvas(size, (g, c) => ENEMY_DRAW[k](g, c, f)));
  SPR[k + '_w'] = SPR[k].map(flashOf);
}
function glow(size, inner, outer) {
  return makeCanvas(size, (g, c) => {
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
  });
}
SPR.orb = glow(28, '#8fe0ff', 'rgba(40,120,255,0)');
SPR.fire = glow(34, '#ffb347', 'rgba(255,60,0,0)');
SPR.book = makeCanvas(26, (g, c) => {
  g.fillStyle = '#7a1f2b'; g.fillRect(c - 8, c - 10, 16, 20);
  g.strokeStyle = '#ffd54a'; g.lineWidth = 1.5; g.strokeRect(c - 8, c - 10, 16, 20);
  g.fillStyle = '#ffd54a'; g.fillRect(c - 1, c - 6, 2, 10); g.fillRect(c - 4, c - 3, 8, 2);
  g.fillStyle = '#f5ecd5'; g.fillRect(c + 6, c - 9, 2, 18);
});
SPR.axe = makeCanvas(36, (g, c) => {
  g.strokeStyle = '#7a4a22'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(c - 12, c + 12); g.lineTo(c + 8, c - 8); g.stroke();
  g.fillStyle = '#c9d2dc'; g.strokeStyle = '#3a4048'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(c + 2, c - 12); g.quadraticCurveTo(c + 16, c - 14, c + 15, c + 1); g.lineTo(c + 9, c - 4); g.lineTo(c + 5, c - 8); g.closePath(); g.fill(); g.stroke();
});
SPR.boom = makeCanvas(32, (g, c) => {
  g.strokeStyle = '#8a5a2b'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(c - 12, c + 8); g.quadraticCurveTo(c, c - 14, c + 12, c + 8); g.stroke();
  g.strokeStyle = '#e6b36a'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(c - 12, c + 8); g.quadraticCurveTo(c, c - 14, c + 12, c + 8); g.stroke();
});
SPR.flask = makeCanvas(20, (g, c) => {
  circ(g, c, c + 2, 6, '#5ab8ff', '#1d4f80');
  g.fillStyle = '#cfe8ff'; g.fillRect(c - 2, c - 8, 4, 5);
  g.fillStyle = '#8a5a2b'; g.fillRect(c - 2.5, c - 9, 5, 2);
});
SPR.meat = makeCanvas(26, (g, c) => {
  g.fillStyle = '#f2ead8'; g.fillRect(c + 3, c + 3, 8, 3); circ(g, c + 11, c + 3, 2.2, '#f2ead8'); circ(g, c + 11, c + 6, 2.2, '#f2ead8');
  circ(g, c - 2, c - 1, 8, '#b8562f', '#5a2410'); circ(g, c - 4, c - 3, 3, '#d9845a');
});
SPR.magnet = makeCanvas(26, (g, c) => {
  g.strokeStyle = '#e33'; g.lineWidth = 5; g.beginPath(); g.arc(c, c - 1, 7, Math.PI, 0); g.stroke();
  g.fillStyle = '#e33'; g.fillRect(c - 9.5, c - 1, 5, 6); g.fillRect(c + 4.5, c - 1, 5, 6);
  g.fillStyle = '#ddd'; g.fillRect(c - 9.5, c + 5, 5, 4); g.fillRect(c + 4.5, c + 5, 5, 4);
});
SPR.chest = makeCanvas(34, (g, c) => {
  g.fillStyle = '#8a4b1c'; g.fillRect(c - 13, c - 6, 26, 16); g.fillStyle = '#a85d24'; g.fillRect(c - 13, c - 12, 26, 8);
  g.strokeStyle = '#ffd54a'; g.lineWidth = 2; g.strokeRect(c - 13, c - 12, 26, 22); g.beginPath(); g.moveTo(c - 13, c - 4); g.lineTo(c + 13, c - 4); g.stroke();
  g.fillStyle = '#ffd54a'; g.fillRect(c - 3, c - 6, 6, 6);
});
const GEM_COLORS = [['#58c8ff', '#1f6fb8'], ['#6dff8a', '#1d8a3a'], ['#ff6b8a', '#a8163a']];
SPR.gems = GEM_COLORS.map(([a, b]) => makeCanvas(16, (g, c) => {
  g.fillStyle = a; g.strokeStyle = b; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(c, c - 6); g.lineTo(c + 4.5, c); g.lineTo(c, c + 6); g.lineTo(c - 4.5, c); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff9'; g.beginPath(); g.moveTo(c, c - 4); g.lineTo(c + 2, c - 0.5); g.lineTo(c - 1, c - 0.5); g.fill();
}));

// ===== 背景タイル =====
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TILE = 320;
const bgTile = makeCanvas(TILE, g => {
  const r = mulberry(1234);
  g.fillStyle = '#18261b'; g.fillRect(0, 0, TILE, TILE);
  for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? '#1c2d1f' : '#152218'; g.beginPath(); g.arc(r() * TILE, r() * TILE, 10 + r() * 30, 0, TAU); g.fill(); }
  g.strokeStyle = '#2a4430'; g.lineWidth = 1.2;
  for (let i = 0; i < 90; i++) { const x = r() * TILE, y = r() * TILE; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y - 5); g.moveTo(x, y); g.lineTo(x + 2, y - 5); g.stroke(); }
  for (let i = 0; i < 6; i++) { const x = r() * TILE, y = r() * TILE; circ(g, x, y, 3 + r() * 4, '#3a3f44', '#22262a'); }
  for (let i = 0; i < 10; i++) { const x = r() * TILE, y = r() * TILE; circ(g, x, y, 1.6, r() < 0.5 ? '#c9b8ff' : '#ffe38a'); }
});
const bgPattern = ctx.createPattern(bgTile, 'repeat');
if (bgPattern.setTransform) bgPattern.setTransform(new DOMMatrix().scale(0.5));

// ===== 描画 =====
const FX_LEVELS = [1, 0.6, 0.3];
let fxAlpha = FX_LEVELS.includes(+localStorage.getItem('ns_fx')) ? +localStorage.getItem('ns_fx') : 1;
function drawSpr(img, x, y, size, rot) {
  if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.restore(); }
  else ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}
function drawPlayer() {
  const x = P.x, y = P.y, d = P.dirX;
  const bob = P.moving ? Math.abs(Math.sin(G.t * 12)) * 2.5 : Math.sin(G.t * 3) * 0.6;
  ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(x, y + 12, 10, 4, 0, 0, TAU); ctx.fill();
  if (P.iframe > 0 && Math.floor(G.t * 24) % 2) ctx.globalAlpha = 0.45;
  const yy = y - bob;
  // マント
  ctx.fillStyle = '#a3243a';
  ctx.beginPath(); ctx.moveTo(x - 9, yy - 3); ctx.lineTo(x + 9, yy - 3); ctx.lineTo(x + 11 - d * 4, yy + 11); ctx.lineTo(x - 11 - d * 4, yy + 11); ctx.closePath(); ctx.fill();
  // 体
  ctx.fillStyle = '#2f4f9a'; ctx.strokeStyle = '#0a1430'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 7, yy - 4, 14, 14, 4) : ctx.rect(x - 7, yy - 4, 14, 14); ctx.fill(); ctx.stroke();
  // 頭
  circ(ctx, x, yy - 10, 7.5, '#ffd9b3', '#5a3a20', 1.3);
  ctx.fillStyle = '#4a2a14';
  ctx.beginPath(); ctx.arc(x, yy - 12, 8, Math.PI, 0); ctx.lineTo(x + 8 - d * 10, yy - 11); ctx.closePath(); ctx.fill();
  circ(ctx, x + d * 2.5, yy - 9.5, 1.3, '#222');
  circ(ctx, x + d * 5.5, yy - 9.5, 1.3, '#222');
  ctx.globalAlpha = 1;
  // HP バー
  const w = 30, hpR = clamp(P.hp / P.maxHp, 0, 1);
  ctx.fillStyle = '#000a'; ctx.fillRect(x - w / 2 - 1, y + 17, w + 2, 5);
  ctx.fillStyle = hpR > 0.5 ? '#4cff6a' : hpR > 0.25 ? '#ffd23a' : '#ff4040';
  ctx.fillRect(x - w / 2, y + 18, w * hpR, 3);
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0d17'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!G) return;
  let sx = 0, sy = 0;
  if (G.shake > 0) { sx = rand(-1, 1) * G.shake * 30 * DPR; sy = rand(-1, 1) * G.shake * 30 * DPR; }
  const z = DPR * ZOOM;
  ctx.setTransform(z, 0, 0, z, (DPR * W) / 2 - P.x * z + sx, (DPR * H) / 2 - P.y * z + sy);
  const L = P.x - VW / 2 - 40, T = P.y - VH / 2 - 40;
  ctx.fillStyle = bgPattern; ctx.fillRect(L, T, VW + 80, VH + 80);
  const vis = (x, y, m) => Math.abs(x - P.x) < VW / 2 + m && Math.abs(y - P.y) < VH / 2 + m;

  // ニンニクのオーラ
  ctx.globalAlpha = fxAlpha;
  for (const w of P.weapons) if (w.def.aura) {
    const R = w.def.aura * wstats(w).area;
    const col = w.def.base ? '255,90,120' : '255,245,210';
    ctx.fillStyle = `rgba(${col},0.10)`; ctx.beginPath(); ctx.arc(P.x, P.y, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(${col},0.35)`; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -G.t * 20;
    ctx.stroke(); ctx.setLineDash([]);
  }
  // 聖水
  for (const o of projs) if (o.kind === 'pool' && vis(o.x, o.y, o.r)) {
    const a = Math.min(1, o.life * 3, (o.maxLife - o.life) * 8);
    ctx.globalAlpha = a * fxAlpha;
    ctx.fillStyle = 'rgba(80,170,255,0.30)'; ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r, o.r * 0.8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(170,225,255,0.7)'; ctx.lineWidth = 2;
    const rr = (o.t * 1.5) % 1;
    ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r * rr, o.r * 0.8 * rr, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // アイテム・ジェム
  for (const it of items) if (vis(it.x, it.y, 20)) {
    const b = Math.sin(G.t * 4) * 2;
    drawSpr(SPR[it.type], it.x, it.y + b, it.type === 'chest' ? 34 : 24);
  }
  for (const g of gems) if (vis(g.x, g.y, 10)) drawSpr(SPR.gems[g.v >= 6 ? 2 : g.v >= 2 ? 1 : 0], g.x, g.y, 14);

  // 敵（ボスは最後に手前へ描く）
  const drawEnemy = e => {
    const f = ((G.t * 5 + e.id * 0.37) | 0) % 2;
    const size = ETYPES[e.type].size;
    ctx.fillStyle = '#0005'; ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r * 0.9, e.r * 0.8, e.r * 0.3, 0, 0, TAU); ctx.fill();
    const img = (e.flash > 0 ? SPR[e.type + '_w'] : SPR[e.type])[f];
    if (e.x > P.x) { ctx.save(); ctx.translate(e.x, e.y); ctx.scale(-1, 1); ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.restore(); }
    else ctx.drawImage(img, e.x - size / 2, e.y - size / 2, size, size);
  };
  const bosses = [];
  for (const e of enemies) {
    if (e.dead || !vis(e.x, e.y, 50)) continue;
    if (e.boss) bosses.push(e); else drawEnemy(e);
  }

  // 弾（エフェクトの濃さを反映）
  ctx.globalAlpha = fxAlpha;
  for (const o of projs) {
    if (o.kind === 'pool' || !vis(o.x, o.y, 30)) continue;
    switch (o.draw) {
      case 'orb': drawSpr(SPR.orb, o.x, o.y, 26); break;
      case 'fire':
        ctx.globalAlpha = 0.4 * fxAlpha; drawSpr(SPR.fire, o.x - o.vx * 0.04, o.y - o.vy * 0.04, 26); ctx.globalAlpha = fxAlpha;
        drawSpr(SPR.fire, o.x, o.y, 32); break;
      case 'knife': {
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(Math.atan2(o.vy, o.vx));
        ctx.fillStyle = '#e8eef5'; ctx.strokeStyle = '#4a5560'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(0, -3); ctx.lineTo(-2, 0); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#7a4a22'; ctx.fillRect(-8, -1.5, 6, 3);
        ctx.restore(); break;
      }
      case 'axe': drawSpr(SPR.axe, o.x, o.y, 34 * o.sc, o.rot); break;
      case 'boom': drawSpr(SPR.boom, o.x, o.y, 30 * o.sc, o.rot); break;
      case 'book': drawSpr(SPR.book, o.x, o.y, 24 * (o.r / 12)); break;
      case 'flask': drawSpr(SPR.flask, o.x, o.y, 18, o.rot); break;
    }
  }
  ctx.globalAlpha = 1;

  // エフェクト
  for (const f of effects) {
    const k = clamp(f.t / f.life, 0, 1);
    ctx.globalAlpha = Math.max(0, 1 - k) * fxAlpha;
    if (f.type === 'whip') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.d, 1);
      ctx.fillStyle = f.evo ? 'rgba(255,70,90,0.85)' : 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(0, 0, f.w / 2, f.h / 2 * (1 - k * 0.5), 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.ellipse(0, f.h * 0.15, f.w / 2 * 0.92, f.h / 2 * 0.55, 0, Math.PI * 1.95, Math.PI * 1.05, true);
      ctx.fill(); ctx.restore();
    } else if (f.type === 'bolt') {
      ctx.strokeStyle = '#fff8a0'; ctx.lineWidth = 4; ctx.shadowColor = '#ffe23a'; ctx.shadowBlur = 12;
      ctx.beginPath(); f.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,240,140,0.5)'; ctx.beginPath(); ctx.arc(f.x, f.y, f.R * (0.6 + k * 0.4), 0, TAU); ctx.fill();
    } else if (f.type === 'explo') {
      ctx.fillStyle = 'rgba(255,140,40,0.55)'; ctx.beginPath(); ctx.arc(f.x, f.y, f.R * (0.4 + k * 0.6), 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,160,0.8)'; ctx.beginPath(); ctx.arc(f.x, f.y, f.R * 0.4 * (1 - k), 0, TAU); ctx.fill();
    } else if (f.type === 'pop') {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, f.R * (0.5 + k), 0, TAU); ctx.stroke();
    } else if (f.type === 'ring') {
      ctx.strokeStyle = '#9ff3ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(P.x, P.y, 20 + k * 120, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ダメージ数字
  ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textAlign = 'center';
  for (const t of texts) {
    ctx.globalAlpha = Math.max(0, 1 - t.t / 0.6);
    ctx.fillStyle = '#000'; ctx.fillText(t.s, t.x + 1, t.y + 1);
    ctx.fillStyle = t.color; ctx.fillText(t.s, t.x, t.y);
  }
  ctx.globalAlpha = 1;

  // ボスと自キャラは常に最前面
  for (const e of bosses) drawEnemy(e);
  drawPlayer();

  // ===== 画面座標 =====
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const hpR = P.hp / P.maxHp;
  if (hpR < 0.3 && state === 'play') {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,0,0,${0.25 + Math.sin(G.t * 6) * 0.1})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (G.boss && !G.boss.dead) {
    const bw = Math.min(W - 40, 360), bx = (W - bw) / 2, by = H - 48;
    ctx.fillStyle = '#000b'; ctx.fillRect(bx - 2, by - 2, bw + 4, 14);
    ctx.fillStyle = '#d0203a'; ctx.fillRect(bx, by, bw * clamp(G.boss.hp / G.boss.maxHp, 0, 1), 10);
    ctx.font = 'bold 12px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText('夜の魔王', W / 2, by - 6);
  }
  if (G.msgT > 0) {
    ctx.globalAlpha = Math.min(1, G.msgT * 2);
    ctx.font = 'bold 22px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#000'; ctx.fillText(G.msg, W / 2 + 2, H * 0.32 + 2);
    ctx.fillStyle = '#ffe36a'; ctx.fillText(G.msg, W / 2, H * 0.32);
    ctx.globalAlpha = 1;
  }
  if (joy.active && state === 'play') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.arc(joy.ox, joy.oy, JOY_R, 0, TAU); ctx.fill(); ctx.stroke();
    const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy), m = Math.min(d, JOY_R) / (d || 1);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.arc(joy.ox + dx * m, joy.oy + dy * m, 22, 0, TAU); ctx.fill();
  }
}

// ===== メインループ =====
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  requestAnimationFrame(frame);
  try {
    if (state === 'play') { update(dt); updateHud(); }
    render();
  } catch (err) { console.error(err); }
}
