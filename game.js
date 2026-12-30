'use strict';
// ===== 画面 =====
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, ZOOM = 1, VW = 0, VH = 0;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = (W * DPR) | 0; cv.height = (H * DPR) | 0;
  ZOOM = clamp(Math.min(W, H) / 400, 0.8, 1.6);
  VW = W / ZOOM; VH = H / ZOOM;
}
addEventListener('resize', resize);
resize();

// ===== 状態 =====
let state = 'title'; // title | play | levelup | pause | over
let G = null, P = null;
let enemies = [], projs = [], newProjs = [], gems = [], items = [], effects = [], texts = [], sched = [];
let eidSeq = 0;

function xpNeed(lv) { return Math.floor(5 + (lv - 1) * 7 + Math.pow(lv - 1, 1.6)); }

function newGame(startDef) {
  P = { x: 0, y: 0, r: 11, hp: 100, maxHp: 100, baseSpd: 125, spd: 125, dirX: 1, faceA: 0, iframe: 0, xp: 0, lv: 1, need: xpNeed(1), weapons: [], passives: [], moving: false, regen: 0, magnet: 50, might: 1, cdMul: 1, areaMul: 1, amountAdd: 0 };
  G = { t: 0, kills: 0, spawnAcc: 0, bossIdx: 0, nextWave: 90, pendingLv: 0, pendingChest: 0, shake: 0, msg: '', msgT: 0, won: false, boss: null,
    rerolls: REROLLS, banishes: BANISHES, banished: new Set(), evos: [], dmg: 0, hurt: 0, bosses: 0, newAch: [] };
  enemies = []; projs = []; newProjs = []; gems = []; items = []; effects = []; texts = []; sched = [];
  P.weapons.push({ def: startDef, lv: 1, timer: 0.4, dmg: 0, t0: 0 });
  recalc();
  P.hp = P.maxHp;
}

function plv(id) { const p = P.passives.find(p => p.def.id === id); return p ? p.lv : 0; }
function recalc() {
  const oldMax = P.maxHp;
  P.might = 1 + 0.1 * plv('might') + (P.baseMight || 0);
  P.cdMul = 1 - 0.08 * plv('cd');
  P.areaMul = 1 + 0.1 * plv('area');
  P.amountAdd = plv('dup');
  P.spd = P.baseSpd * (1 + 0.1 * plv('wing'));
  P.maxHp = 100 + 20 * plv('heart');
  P.regen = 0.3 * plv('heart');
  P.magnet = 60 * (1 + 0.35 * plv('magnet'));
  if (P.maxHp > oldMax) P.hp += P.maxHp - oldMax;
}
function heal(v) { if (P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + v); }
function ownsWeapon(d) { return P.weapons.some(w => w.def === d || w.def.base === d); }
function evolvable() {
  return P.weapons.filter(w => w.def.evo && !w.def.base && w.lv >= MAX_WLV && plv(w.def.evo.need.id) > 0);
}
function evolve(w) {
  const evo = w.def.evo;
  w.def = evo;
  w.timer = 0.1;
  if (evo.onUpgrade) evo.onUpgrade(w);
  G.evos.push(evo.id);
  return evo;
}
function wstats(w) {
  const s = Object.assign({}, w.def.stats(w.lv));
  s.dmg *= P.might;
  if (s.cd) s.cd *= P.cdMul;
  if (s.area) s.area *= P.areaMul;
  if (s.amount) s.amount += P.amountAdd;
  return s;
}

// ===== ヘルパー =====
// ダメージ集計用：いま処理中の攻撃がどの武器によるものか
let curSrc = null;
function later(t, fn) { sched.push({ t, fn, src: curSrc }); }
function addProj(o) { o.t = 0; o.hit = new Set(); o.hitT = new Map(); newProjs.push(o); return o; }
function inView(e, m) { return Math.abs(e.x - P.x) < VW / 2 + m && Math.abs(e.y - P.y) < VH / 2 + m; }
function nearest() {
  let b = null, bd = 1e12;
  for (const e of enemies) { if (e.dead) continue; const d = (e.x - P.x) ** 2 + (e.y - P.y) ** 2; if (d < bd) { bd = d; b = e; } }
  return b;
}
function nearestN(n) {
  const arr = [];
  for (const e of enemies) if (!e.dead) arr.push([(e.x - P.x) ** 2 + (e.y - P.y) ** 2, e]);
  arr.sort((a, b) => a[0] - b[0]);
  return arr.slice(0, n).map(a => a[1]);
}
function addText(x, y, s, color) {
  if (texts.length > 70) texts.shift();
  texts.push({ x: x + rand(-4, 4), y, s, color: color || '#fff', t: 0 });
}

// ===== 空間グリッド =====
const CELL = 64;
const grid = new Map();
const gkey = (cx, cy) => cx * 65536 + cy;
function buildGrid() {
  grid.clear();
  for (const e of enemies) {
    if (e.dead) continue;
    const k = gkey(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
    let a = grid.get(k);
    if (!a) { a = []; grid.set(k, a); }
    a.push(e);
  }
}
function queryCircle(x, y, r, cb) {
  const R = r + 40;
  const x0 = Math.floor((x - R) / CELL), x1 = Math.floor((x + R) / CELL);
  const y0 = Math.floor((y - R) / CELL), y1 = Math.floor((y + R) / CELL);
  for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
    const a = grid.get(gkey(cx, cy));
    if (!a) continue;
    for (const e of a) {
      if (e.dead) continue;
      const dx = e.x - x, dy = e.y - y, rr = r + e.r;
      if (dx * dx + dy * dy < rr * rr) cb(e);
    }
  }
}
function hitRect(cx, cy, w, h, cb) {
  queryCircle(cx, cy, Math.hypot(w, h) / 2, e => {
    if (Math.abs(e.x - cx) < w / 2 + e.r && Math.abs(e.y - cy) < h / 2 + e.r) cb(e);
  });
}

// ===== ダメージ・撃破 =====
function damage(e, dmg, dx, dy, knock) {
  if (e.dead) return;
  dmg = Math.max(1, Math.round(dmg * rand(0.9, 1.1)));
  const dealt = Math.min(dmg, Math.max(0, e.hp));
  G.dmg += dealt;
  if (curSrc) curSrc.dmg = (curSrc.dmg || 0) + dealt;
  e.hp -= dmg;
  e.flash = 0.1;
  if (knock && !e.boss) {
    const l = Math.hypot(dx, dy) || 1;
    e.kx += (dx / l) * knock * 3; e.ky += (dy / l) * knock * 3;
  }
  addText(e.x, e.y - e.r, dmg);
  SFX.hit();
  if (e.hp <= 0) kill(e);
}
function explode(x, y, R, dmg) {
  queryCircle(x, y, R, e => damage(e, dmg, e.x - x, e.y - y, 70));
  effects.push({ type: 'explo', x, y, R, t: 0, life: 0.3 });
  SFX.boom();
}
function kill(e) {
  e.dead = true;
  G.kills++;
  effects.push({ type: 'pop', x: e.x, y: e.y, R: e.r, t: 0, life: 0.25 });
  if (e.boss) {
    items.push({ type: 'chest', x: e.x, y: e.y });
    G.boss = null;
    G.bosses++;
    G.shake = 0.4;
    for (let i = 0; i < 12; i++) dropGem(e.x + rand(-40, 40), e.y + rand(-40, 40), 5);
  } else {
    dropGem(e.x, e.y, e.xp);
    if (e.type === 'golem' && G.t >= 240 && Math.random() < 0.03 && !items.some(i => i.type === 'chest')) items.push({ type: 'chest', x: e.x, y: e.y });
    const r = Math.random();
    if (r < 0.006) items.push({ type: 'meat', x: e.x, y: e.y });
    else if (r < 0.008) items.push({ type: 'magnet', x: e.x, y: e.y });
  }
}
function dropGem(x, y, v) {
  if (gems.length > 450) { gems[(Math.random() * gems.length) | 0].v += v; return; }
  gems.push({ x, y, v, mag: false, sp: 0 });
}
function addXP(v) {
  P.xp += v;
  while (P.xp >= P.need) { P.xp -= P.need; P.lv++; P.need = xpNeed(P.lv); G.pendingLv++; }
}
function hurtPlayer(e) {
  if (P.iframe > 0) return;
  const dmg = Math.round(e.dmg * (1 + G.t / 600));
  P.hp -= dmg;
  G.hurt++;
  P.iframe = 0.5;
  G.shake = 0.2;
  addText(P.x, P.y - 20, dmg, '#ff5a5a');
  SFX.hurt();
  if (navigator.vibrate) try { navigator.vibrate(25); } catch (err) { /* noop */ }
  if (P.hp <= 0) { P.hp = 0; endGame(false); }
}

// ===== 敵の出現 =====
function spawnDist() { return Math.hypot(VW, VH) / 2 + 40; }
function spawnEnemy(type, ang, extraHp) {
  const T = ETYPES[type];
  const a = ang === undefined ? rand(0, TAU) : ang;
  const d = spawnDist();
  const hpMul = 1 + G.t / 240 + (G.t / 360) ** 2;
  const e = {
    id: ++eidSeq, type, x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d, r: T.r,
    hp: (extraHp || T.hp * hpMul), spd: T.spd * rand(0.9, 1.1), dmg: T.dmg, xp: T.xp, boss: !!T.boss,
    kx: 0, ky: 0, flash: 0, ph: rand(0, TAU), dead: false,
  };
  e.maxHp = e.hp;
  enemies.push(e);
  return e;
}
function pickType(t) {
  const list = [['bat', t < 120 ? 6 : 3], ['zombie', 4], ['ghost', t >= 60 ? 3 : 0], ['skeleton', t >= 150 ? 3 : 0], ['golem', t >= 270 ? (t >= 420 ? 3 : 1.5) : 0]];
  let sum = 0; for (const l of list) sum += l[1];
  let r = Math.random() * sum;
  for (const l of list) { r -= l[1]; if (r <= 0) return l[0]; }
  return 'bat';
}
function showMsg(s, t) { G.msg = s; G.msgT = t || 2.5; }
function spawnUpdate(dt) {
  const t = G.t;
  let live = 0; for (const e of enemies) if (!e.dead) live++;
  const cap = Math.min(360, 40 + t * 0.6);
  G.spawnAcc += dt * Math.min(14, 0.8 + t / 50);
  while (G.spawnAcc >= 1) { G.spawnAcc--; if (live < cap) { spawnEnemy(pickType(t)); live++; } }
  if (t >= G.nextWave) {
    G.nextWave += 75;
    const n = Math.min(60, 22 + Math.floor(t / 12));
    const type = t < 200 ? 'bat' : t < 400 ? 'ghost' : 'skeleton';
    for (let i = 0; i < n; i++) spawnEnemy(type, (i / n) * TAU);
    showMsg('包囲されている！', 2);
  }
  if (G.bossIdx < BOSS_TIMES.length && t >= BOSS_TIMES[G.bossIdx]) {
    G.boss = spawnEnemy('boss', undefined, BOSS_HP[G.bossIdx]);
    G.bossIdx++;
    showMsg('⚠ ボス出現！', 3);
    SFX.boss();
  }
  if (t >= WIN_TIME && !G.won) { G.won = true; endGame(true); }
}

// ===== 入力 =====
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if ((e.code === 'Escape' || e.code === 'KeyP') && (state === 'play' || state === 'pause')) togglePause();
});
addEventListener('keyup', e => { keys[e.code] = false; });
const joy = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };
const JOY_R = 55;
cv.addEventListener('pointerdown', e => {
  if (state !== 'play' || joy.active) return;
  e.preventDefault();
  joy.active = true; joy.id = e.pointerId; joy.ox = joy.x = e.clientX; joy.oy = joy.y = e.clientY;
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
});
cv.addEventListener('pointermove', e => {
  if (!joy.active || e.pointerId !== joy.id) return;
  joy.x = e.clientX; joy.y = e.clientY;
  const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy);
  if (d > JOY_R * 1.6) { joy.ox = joy.x - (dx / d) * JOY_R * 1.6; joy.oy = joy.y - (dy / d) * JOY_R * 1.6; }
});
function endJoy(e) { if (e.pointerId === joy.id) { joy.active = false; joy.id = -1; } }
cv.addEventListener('pointerup', endJoy);
cv.addEventListener('pointercancel', endJoy);
function resetJoy() { joy.active = false; joy.id = -1; }
document.addEventListener('gesturestart', e => e.preventDefault());

function readInput() {
  let ix = 0, iy = 0;
  if (keys.KeyA || keys.ArrowLeft) ix -= 1;
  if (keys.KeyD || keys.ArrowRight) ix += 1;
  if (keys.KeyW || keys.ArrowUp) iy -= 1;
  if (keys.KeyS || keys.ArrowDown) iy += 1;
  if (joy.active) {
    const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy);
    if (d > 6) { const m = Math.min(1, d / JOY_R); ix += (dx / d) * m; iy += (dy / d) * m; }
  }
  const l = Math.hypot(ix, iy);
  if (l > 1) { ix /= l; iy /= l; }
  return [ix, iy];
}

// ===== 更新 =====
function update(dt) {
  G.t += dt;
  const [ix, iy] = readInput();
  P.moving = Math.hypot(ix, iy) > 0.05;
  if (P.moving) {
    P.faceA = Math.atan2(iy, ix);
    if (Math.abs(ix) > 0.1) P.dirX = ix > 0 ? 1 : -1;
    P.x += ix * P.spd * dt; P.y += iy * P.spd * dt;
  }
  P.iframe -= dt;
  if (P.regen) P.hp = Math.min(P.maxHp, P.hp + P.regen * dt);
  G.shake = Math.max(0, G.shake - dt);
  G.msgT -= dt;

  for (let i = 0; i < sched.length; i++) {
    const s = sched[i];
    s.t -= dt;
    if (s.t <= 0) { sched.splice(i--, 1); curSrc = s.src; s.fn(); curSrc = null; }
  }

  spawnUpdate(dt);
  if (state !== 'play') return;
  updateEnemies(dt);
  buildGrid();
  separate();

  for (const w of P.weapons) {
    w.timer -= dt;
    if (w.timer <= 0) {
      const s = wstats(w);
      curSrc = w;
      const r = w.def.fire(w, s);
      curSrc = null;
      w.timer = Math.max(0.05, w.timer + (r !== undefined ? r : s.cd));
    }
  }
  updateProjs(dt);
  updatePickups(dt);
  if (state !== 'play') return;

  for (const f of effects) f.t += dt;
  effects = effects.filter(f => f.t < f.life);
  for (const t of texts) { t.t += dt; t.y -= 28 * dt; }
  texts = texts.filter(t => t.t < 0.6);
  if (enemies.length > 60 && enemies.some(e => e.dead)) enemies = enemies.filter(e => !e.dead);

  if (G.pendingChest > 0) openChest();
  else if (G.pendingLv > 0) openLevelUp();
}

function updateEnemies(dt) {
  const reloc = spawnDist() + 160;
  const kd = Math.min(1, dt * 8);
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = P.x - e.x, dy = P.y - e.y, d = Math.hypot(dx, dy) || 1;
    let vx = (dx / d) * e.spd, vy = (dy / d) * e.spd;
    if (e.type === 'ghost' || e.type === 'bat') {
      e.ph += dt * (e.type === 'bat' ? 7 : 3);
      const wob = Math.sin(e.ph) * e.spd * 0.6;
      vx += (-dy / d) * wob; vy += (dx / d) * wob;
    }
    e.x += (vx + e.kx) * dt; e.y += (vy + e.ky) * dt;
    e.kx -= e.kx * kd; e.ky -= e.ky * kd;
    if (e.flash > 0) e.flash -= dt;
    if (d > reloc) {
      const a = Math.atan2(dy, dx) + rand(-0.5, 0.5);
      const sd = spawnDist();
      e.x = P.x + Math.cos(a) * sd; e.y = P.y + Math.sin(a) * sd;
    }
    if (d < e.r + P.r - 2) hurtPlayer(e);
    if (state !== 'play') return;
  }
}
function separate() {
  for (const a of grid.values()) {
    const n = Math.min(a.length, 14);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const p = a[i], q = a[j];
      const dx = q.x - p.x, dy = q.y - p.y, rr = p.r + q.r, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (rr - d) * 0.25, nx = dx / d, ny = dy / d;
      if (!p.boss) { p.x -= nx * push; p.y -= ny * push; }
      if (!q.boss) { q.x += nx * push; q.y += ny * push; }
    }
  }
}

function updateProjs(dt) {
  if (newProjs.length) { projs.push(...newProjs); newProjs = []; }
  for (const o of projs) {
    if (o.dead) continue;
    curSrc = o.src;
    o.t += dt; o.life -= dt;
    switch (o.kind) {
      case 'shot': case 'fire':
        o.x += o.vx * dt; o.y += o.vy * dt; break;
      case 'axe':
        o.vy += 950 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += dt * 12; break;
      case 'boom': {
        o.rot += dt * 16;
        const T1 = 0.7;
        if (o.t < T1) { const sp = o.sp * (1 - o.t / T1); o.x += o.dx * sp * dt; o.y += o.dy * sp * dt; }
        else {
          const dx = P.x - o.x, dy = P.y - o.y, d = Math.hypot(dx, dy) || 1;
          const sp = Math.min(o.sp * 1.5, (o.t - T1) * o.sp * 3);
          o.x += (dx / d) * sp * dt; o.y += (dy / d) * sp * dt;
          if (d < P.r + 10 && o.t > T1 + 0.15) o.dead = true;
        }
        break;
      }
      case 'orbit':
        o.ang += o.spin * dt; o.x = P.x + Math.cos(o.ang) * o.R; o.y = P.y + Math.sin(o.ang) * o.R; break;
      case 'flask': {
        const k = Math.min(1, o.t / o.T);
        o.x = o.sx + (o.tx - o.sx) * k; o.y = o.sy + (o.ty - o.sy) * k - Math.sin(k * Math.PI) * 60;
        o.rot += dt * 14;
        if (k >= 1) {
          o.dead = true;
          addProj({ kind: 'pool', draw: 'pool', x: o.tx, y: o.ty, r: o.r, dmg: o.dmg, life: o.dur, maxLife: o.dur, tick: 0, src: o.src });
        }
        break;
      }
      case 'pool':
        o.tick -= dt;
        if (o.tick <= 0) { o.tick = 0.33; queryCircle(o.x, o.y, o.r, e => damage(e, o.dmg, 0, 0, 0)); }
        break;
    }
    if (o.dead) continue;
    if (o.kind === 'shot' || o.kind === 'axe') {
      queryCircle(o.x, o.y, o.r, e => {
        if (o.dead || o.hit.has(e.id)) return;
        o.hit.add(e.id);
        damage(e, o.dmg, o.vx, o.vy, o.knock);
        if (--o.pierce <= 0) o.dead = true;
      });
    } else if (o.kind === 'fire') {
      queryCircle(o.x, o.y, o.r, () => { if (!o.dead) { o.dead = true; explode(o.x, o.y, o.R, o.dmg); } });
    } else if (o.kind === 'boom' || o.kind === 'orbit') {
      queryCircle(o.x, o.y, o.r, e => {
        if (G.t < (o.hitT.get(e.id) || 0)) return;
        o.hitT.set(e.id, G.t + o.hcd);
        damage(e, o.dmg, e.x - P.x, e.y - P.y, o.knock);
      });
    }
    if (o.life <= 0 && !o.dead) { o.dead = true; if (o.kind === 'fire') explode(o.x, o.y, o.R, o.dmg); }
  }
  curSrc = null;
  projs = projs.filter(o => !o.dead);
  if (newProjs.length) { projs.push(...newProjs); newProjs = []; }
}

function updatePickups(dt) {
  const m2 = P.magnet * P.magnet;
  let got = 0;
  for (const g of gems) {
    const dx = P.x - g.x, dy = P.y - g.y, d2 = dx * dx + dy * dy;
    if (!g.mag && d2 < m2) g.mag = true;
    if (g.mag) {
      const d = Math.sqrt(d2) || 1;
      g.sp = Math.min(900, g.sp + 1100 * dt);
      const step = Math.min(d, g.sp * dt);
      g.x += (dx / d) * step; g.y += (dy / d) * step;
      if (d < P.r + 6) { g.dead = true; addXP(g.v); got++; }
    }
  }
  if (got) { gems = gems.filter(g => !g.dead); SFX.gem(); }
  for (const it of items) {
    if ((P.x - it.x) ** 2 + (P.y - it.y) ** 2 > (P.r + 16) ** 2) continue;
    it.dead = true;
    if (it.type === 'meat') { P.hp = Math.min(P.maxHp, P.hp + 30); addText(P.x, P.y - 24, '+30', '#7f7'); SFX.heal(); }
    else if (it.type === 'magnet') { for (const g of gems) g.mag = true; showMsg('🧲 経験値を引き寄せた！', 1.5); SFX.heal(); }
    else if (it.type === 'chest') { heal(50); G.pendingChest++; SFX.lv(); }
  }
  if (items.some(i => i.dead)) items = items.filter(i => !i.dead);
}
