'use strict';
// ===== 共通ヘルパー =====
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LV = (arr, lv) => arr[Math.min(lv, arr.length) - 1];
const TAU = Math.PI * 2;

// ===== サウンド（WebAudio の簡易効果音） =====
let actx = null;
let muted = localStorage.getItem('ns_muted') === '1';
function initAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume();
}
const sndLast = {};
function beep(name, freq, dur, type, vol, slide, minGap) {
  if (muted || !actx) return;
  const now = actx.currentTime;
  if (sndLast[name] && now - sndLast[name] < (minGap || 0.05)) return;
  sndLast[name] = now;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, now);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + dur);
  g.gain.setValueAtTime(vol || 0.05, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g).connect(actx.destination);
  o.start(now); o.stop(now + dur + 0.02);
}
const SFX = {
  hit: () => beep('hit', 260, 0.05, 'square', 0.02, -120, 0.045),
  gem: () => beep('gem', 900 + Math.random() * 250, 0.06, 'sine', 0.035, 300, 0.035),
  lv: () => { beep('lv1', 523, 0.12, 'triangle', 0.08); setTimeout(() => beep('lv2', 659, 0.12, 'triangle', 0.08), 90); setTimeout(() => beep('lv3', 784, 0.22, 'triangle', 0.08), 180); },
  hurt: () => beep('hurt', 150, 0.16, 'sawtooth', 0.06, -70, 0.12),
  boom: () => beep('boom', 95, 0.25, 'sawtooth', 0.05, -50, 0.08),
  zap: () => beep('zap', 1300, 0.09, 'square', 0.03, -1000, 0.06),
  heal: () => beep('heal', 660, 0.25, 'sine', 0.07, 500, 0.1),
  ach: () => { beep('a1', 784, 0.1, 'triangle', 0.07); setTimeout(() => beep('a2', 1047, 0.1, 'triangle', 0.07), 100); setTimeout(() => beep('a3', 1319, 0.3, 'triangle', 0.07), 200); },
  boss: () => { beep('b1', 110, 0.5, 'sawtooth', 0.07, -40); setTimeout(() => beep('b2', 98, 0.7, 'sawtooth', 0.07, -40), 350); },
};

// ===== 武器 10 種 =====
// stats(lv) は Lv1〜5 の基本性能。area は倍率、cd は秒。
const MAX_WLV = 5;
const WEAPONS = [
  {
    id: 'wand', name: '魔法の杖', icon: '🪄', desc: '最も近い敵へ魔法弾を自動で発射する',
    stats: lv => ({ dmg: LV([10, 13, 15, 18, 22], lv), cd: LV([1.0, 0.9, 0.85, 0.75, 0.65], lv), amount: LV([1, 1, 2, 2, 3], lv), pierce: LV([1, 1, 1, 2, 2], lv), speed: 380 }),
    fire(w, s) {
      const ts = nearestN(s.amount);
      for (let i = 0; i < s.amount; i++) later(i * 0.09, () => {
        let t = ts[i % Math.max(1, ts.length)];
        if (!t || t.dead) t = nearest();
        const a = t ? Math.atan2(t.y - P.y, t.x - P.x) : P.faceA;
        addProj({ kind: 'shot', draw: 'orb', x: P.x, y: P.y, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, r: 7, dmg: s.dmg, pierce: s.pierce, life: 1.6, knock: 50, src: w });
      });
    },
  },
  {
    id: 'knife', name: '投げナイフ', icon: '🔪', desc: '向いている方向へ高速のナイフを投げる',
    stats: lv => ({ dmg: LV([7, 9, 10, 12, 15], lv), cd: LV([0.6, 0.55, 0.5, 0.45, 0.4], lv), amount: LV([1, 2, 2, 3, 4], lv), pierce: LV([1, 1, 2, 2, 3], lv), speed: 560 }),
    fire(w, s) {
      for (let i = 0; i < s.amount; i++) later(i * 0.06, () => {
        const a = P.faceA, off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 7;
        const px = -Math.sin(a) * off, py = Math.cos(a) * off;
        addProj({ kind: 'shot', draw: 'knife', x: P.x + px, y: P.y + py, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, r: 6, dmg: s.dmg, pierce: s.pierce, life: 0.9, knock: 30, src: w });
      });
    },
  },
  {
    id: 'whip', name: '革のムチ', icon: '〰️', desc: '左右を横一文字に薙ぎ払う。範囲が広い',
    stats: lv => ({ dmg: LV([14, 18, 22, 27, 33], lv), cd: LV([1.25, 1.15, 1.05, 1.0, 0.9], lv), amount: LV([1, 2, 2, 2, 2], lv), area: LV([1, 1, 1.15, 1.25, 1.4], lv) }),
    fire(w, s) {
      const d0 = P.dirX >= 0 ? 1 : -1;
      for (let i = 0; i < s.amount; i++) later(i * 0.15, () => {
        const d = i % 2 ? -d0 : d0;
        const ww = 150 * s.area, hh = 44 * s.area;
        const cx = P.x + d * (ww / 2 + 6), cy = P.y - 6 + Math.floor(i / 2) * 24;
        hitRect(cx, cy, ww, hh, e => { damage(e, s.dmg, d, 0, 90); if (s.leech) heal(s.leech); });
        effects.push({ type: 'whip', x: cx, y: cy, w: ww, h: hh, d, t: 0, life: 0.22, evo: !!s.leech });
      });
    },
  },
  {
    id: 'bible', name: '聖なる書', icon: '📖', desc: '自分の周囲を回転する書で敵を弾き飛ばす',
    stats: lv => ({ dmg: LV([9, 11, 13, 15, 19], lv), cd: 2.5, amount: LV([1, 2, 2, 3, 4], lv), area: LV([1, 1, 1.15, 1.15, 1.3], lv), dur: LV([4, 4.5, 5, 5.5, 7], lv) }),
    fire(w, s) {
      for (const o of projs) if (o.src === w) o.dead = true;
      for (let i = 0; i < s.amount; i++) {
        addProj({ kind: 'orbit', draw: 'book', ang: i * TAU / s.amount, R: 75 * s.area, r: 12 * Math.sqrt(s.area), spin: 3.4, dmg: s.dmg, life: s.dur, hcd: 0.5, knock: 70, x: P.x, y: P.y, src: w });
      }
      return s.cd + s.dur;
    },
    onUpgrade(w) { for (const o of projs) if (o.src === w) o.dead = true; w.timer = 0.1; },
  },
  {
    id: 'garlic', name: 'ニンニク', icon: '🧄', desc: '周囲の敵に継続ダメージを与えて押し返す',
    stats: lv => ({ dmg: LV([5, 6, 7, 9, 11], lv), cd: LV([0.6, 0.55, 0.5, 0.5, 0.45], lv), area: LV([1, 1.15, 1.3, 1.45, 1.65], lv) }),
    aura: 52,
    fire(w, s) {
      const R = 52 * s.area;
      let n = 0;
      queryCircle(P.x, P.y, R, e => { damage(e, s.dmg, e.x - P.x, e.y - P.y, 45); n++; });
      if (s.leech && n) heal(Math.min(4, n * s.leech));
    },
  },
  {
    id: 'axe', name: '手斧', icon: '🪓', desc: '放物線を描いて飛ぶ重い斧。貫通力が高い',
    stats: lv => ({ dmg: LV([18, 22, 26, 31, 38], lv), cd: LV([1.4, 1.3, 1.25, 1.15, 1.0], lv), amount: LV([1, 1, 2, 2, 3], lv), pierce: LV([3, 3, 4, 5, 6], lv), area: LV([1, 1.1, 1.1, 1.2, 1.3], lv) }),
    fire(w, s) {
      for (let i = 0; i < s.amount; i++) later(i * 0.12, () => {
        addProj({ kind: 'axe', draw: 'axe', x: P.x, y: P.y, vx: rand(-170, 170) + P.dirX * 60, vy: -rand(470, 570), r: 13 * s.area, sc: s.area, rot: 0, dmg: s.dmg, pierce: s.pierce, life: 2.2, knock: 60, src: w });
      });
    },
  },
  {
    id: 'boomerang', name: 'ブーメラン', icon: '🪃', desc: '敵に向かって飛び、手元に戻ってくる',
    stats: lv => ({ dmg: LV([10, 13, 15, 18, 22], lv), cd: LV([1.4, 1.3, 1.2, 1.1, 0.95], lv), amount: LV([1, 1, 2, 2, 3], lv), area: LV([1, 1.1, 1.1, 1.2, 1.3], lv), speed: 480 }),
    fire(w, s) {
      const ts = nearestN(s.amount);
      for (let i = 0; i < s.amount; i++) later(i * 0.1, () => {
        let t = ts[i % Math.max(1, ts.length)];
        let a = t && !t.dead ? Math.atan2(t.y - P.y, t.x - P.x) : P.faceA + (i - (s.amount - 1) / 2) * 0.5;
        addProj({ kind: 'boom', draw: 'boom', x: P.x, y: P.y, dx: Math.cos(a), dy: Math.sin(a), sp: s.speed, r: 12 * s.area, sc: s.area, rot: 0, dmg: s.dmg, life: 3, hcd: 0.3, knock: 40, src: w });
      });
    },
  },
  {
    id: 'fireball', name: '火球の杖', icon: '🔥', desc: '着弾すると爆発し、周囲を巻き込む',
    stats: lv => ({ dmg: LV([16, 20, 24, 29, 35], lv), cd: LV([1.6, 1.5, 1.4, 1.3, 1.1], lv), amount: LV([1, 1, 1, 2, 2], lv), area: LV([1, 1.1, 1.2, 1.3, 1.45], lv), speed: 300 }),
    fire(w, s) {
      const vis = enemies.filter(e => !e.dead && inView(e, -20));
      if (!vis.length) return 0.3;
      for (let i = 0; i < s.amount; i++) later(i * 0.15, () => {
        const t = vis[(Math.random() * vis.length) | 0];
        const a = Math.atan2(t.y - P.y, t.x - P.x);
        addProj({ kind: 'fire', draw: 'fire', x: P.x, y: P.y, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, r: 9, dmg: s.dmg, R: 50 * s.area, life: 2, src: w });
      });
    },
  },
  {
    id: 'lightning', name: '雷の指輪', icon: '⚡', desc: '画面内のランダムな敵に雷を落とす',
    stats: lv => ({ dmg: LV([15, 18, 22, 26, 32], lv), cd: LV([1.8, 1.7, 1.6, 1.5, 1.3], lv), amount: LV([2, 3, 3, 4, 5], lv), area: LV([1, 1, 1.15, 1.15, 1.3], lv) }),
    fire(w, s) {
      const vis = enemies.filter(e => !e.dead && inView(e, -10));
      if (!vis.length) return 0.3;
      for (let i = vis.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [vis[i], vis[j]] = [vis[j], vis[i]]; }
      for (let i = 0; i < s.amount; i++) later(i * 0.08, () => {
        const t = vis[i % vis.length];
        const x = t.x, y = t.y, R = 34 * s.area;
        queryCircle(x, y, R, e => damage(e, s.dmg, e.x - x, e.y - y, 20));
        const pts = []; let px = x + rand(-30, 30);
        for (let k = 0; k <= 8; k++) { pts.push([px, y - VH * (1 - k / 8) - 20]); px = x + rand(-18, 18) * (1 - k / 8); }
        pts[pts.length - 1] = [x, y];
        effects.push({ type: 'bolt', x, y, R, pts, t: 0, life: 0.25 });
        SFX.zap();
      });
    },
  },
  {
    id: 'holywater', name: '聖水', icon: '💧', desc: '地面に聖なる水たまりを作り継続ダメージ',
    stats: lv => ({ dmg: LV([6, 8, 10, 12, 15], lv), cd: LV([3.2, 3.0, 2.8, 2.6, 2.3], lv), amount: LV([1, 1, 2, 2, 3], lv), area: LV([1, 1.1, 1.1, 1.25, 1.4], lv), dur: LV([2, 2.5, 2.5, 3, 3.5], lv) }),
    fire(w, s) {
      const near = enemies.filter(e => !e.dead && (e.x - P.x) ** 2 + (e.y - P.y) ** 2 < 230 * 230);
      for (let i = 0; i < s.amount; i++) later(i * 0.12, () => {
        let tx, ty;
        const t = near.length ? near[(Math.random() * near.length) | 0] : null;
        if (t && !t.dead) { tx = t.x; ty = t.y; } else { const a = rand(0, TAU), d = rand(60, 150); tx = P.x + Math.cos(a) * d; ty = P.y + Math.sin(a) * d; }
        addProj({ kind: 'flask', draw: 'flask', sx: P.x, sy: P.y, tx, ty, x: P.x, y: P.y, T: 0.35, rot: 0, r: 42 * s.area, dmg: s.dmg, dur: s.dur, life: 1, src: w });
      });
    },
  },
];

// ===== パッシブアイテム =====
const PASSIVES = [
  { id: 'might', name: '力の腕輪', icon: '💪', max: 5, desc: '攻撃力 +10%' },
  { id: 'cd', name: '時の砂', icon: '⏳', max: 5, desc: '攻撃間隔 -8%' },
  { id: 'area', name: '拡大の水晶', icon: '🔮', max: 5, desc: '攻撃範囲 +10%' },
  { id: 'dup', name: '複製の指輪', icon: '💍', max: 2, desc: '発射数 +1' },
  { id: 'wing', name: '疾風の靴', icon: '👟', max: 5, desc: '移動速度 +10%' },
  { id: 'heart', name: '生命の心臓', icon: '❤️', max: 5, desc: '最大HP +20・自動回復 +0.3/秒' },
  { id: 'magnet', name: '磁石の石', icon: '🧲', max: 5, desc: '経験値の回収範囲 +35%' },
];
const MAX_WSLOTS = 3, MAX_PSLOTS = 5;
const REROLLS = 3, BANISHES = 3;
const LOCK_MS = 500;

// ===== 武器の進化 =====
// 武器が Lv MAX かつ need のアイテムを所持していると、宝箱から進化する。
const EVOLUTIONS = [
  { base: 'wand', need: 'might', id: 'holywand', name: '聖なる魔杖', icon: '🌟', desc: '魔法弾を絶え間なく連射する', st: { dmg: 26, cd: 0.16, amount: 1, pierce: 3, speed: 460 } },
  { base: 'knife', need: 'wing', id: 'thousand', name: '千本ナイフ', icon: '🗡️', desc: 'ナイフの雨を前方へ浴びせる', st: { dmg: 16, cd: 0.12, amount: 2, pierce: 4, speed: 640 } },
  { base: 'whip', need: 'heart', id: 'bloodwhip', name: '血のムチ', icon: '🩸', desc: '巨大な薙ぎ払い。命中するたび HP を吸収', st: { dmg: 42, cd: 0.8, amount: 2, area: 1.7, leech: 0.6 } },
  { base: 'bible', need: 'cd', id: 'eternal', name: '不滅の聖典', icon: '📜', desc: '途切れることなく周囲を回り続ける', st: { dmg: 28, cd: 0, amount: 4, area: 1.5, dur: 10 } },
  { base: 'garlic', need: 'heart', id: 'souleater', name: '魂喰らい', icon: '👻', desc: '広い範囲を蝕み、敵の生命を吸い取る', st: { dmg: 16, cd: 0.4, area: 2.3, leech: 0.25 } },
  { base: 'axe', need: 'area', id: 'cyclone', name: '旋風の大斧', icon: '🌀', desc: '巨大な斧が全てを貫く', st: { dmg: 52, cd: 0.8, amount: 4, pierce: 99, area: 1.8 } },
  { base: 'boomerang', need: 'magnet', id: 'moonring', name: '流星の円月輪', icon: '🌙', desc: '多数の円月輪が敵を切り裂いて戻る', st: { dmg: 30, cd: 0.7, amount: 4, area: 1.6, speed: 580 } },
  { base: 'fireball', need: 'area', id: 'inferno', name: '地獄の業火', icon: '☄️', desc: '大爆発する火球を連続で放つ', st: { dmg: 46, cd: 0.7, amount: 3, area: 2.2, speed: 360 } },
  { base: 'lightning', need: 'dup', id: 'thor', name: '雷神の怒り', icon: '🌩️', desc: '画面中に落雷の嵐を呼ぶ', st: { dmg: 40, cd: 0.8, amount: 8, area: 1.6 } },
  { base: 'holywater', need: 'magnet', id: 'spring', name: '聖なる泉', icon: '⛲', desc: '巨大な聖域をいくつも生み出す', st: { dmg: 20, cd: 1.6, amount: 4, area: 1.8, dur: 4.5 } },
];
for (const e of EVOLUTIONS) {
  const b = WEAPONS.find(w => w.id === e.base);
  e.base = b; e.need = PASSIVES.find(p => p.id === e.need); e.evo = true;
  e.stats = () => e.st;
  e.fire = b.fire; e.onUpgrade = b.onUpgrade; e.aura = b.aura;
  b.evo = e;
}

// ===== 敵 =====
const ETYPES = {
  bat: { hp: 4, spd: 80, r: 9, dmg: 4, xp: 1, size: 32 },
  zombie: { hp: 10, spd: 42, r: 12, dmg: 6, xp: 2, size: 32 },
  ghost: { hp: 8, spd: 64, r: 11, dmg: 5, xp: 2, size: 32 },
  skeleton: { hp: 20, spd: 52, r: 12, dmg: 8, xp: 3, size: 32 },
  golem: { hp: 55, spd: 34, r: 18, dmg: 12, xp: 6, size: 46 },
  boss: { hp: 1200, spd: 50, r: 32, dmg: 18, xp: 40, size: 84, boss: true },
};
const BOSS_TIMES = [180, 360, 540];
const BOSS_HP = [1200, 3600, 8000];
const WIN_TIME = 600;

// ===== 実績 =====
// run: 1 プレイの記録 r で判定（プレイ中も判定）、tot: 累計記録 st で判定（終了時のみ）、prog: 累計の進捗 [現在, 目標]
const nWith = (o, f) => Object.values(o || {}).filter(f).length;
const ACHIEVEMENTS = [
  { id: 'surv3', icon: '⏱️', name: '夜に慣れた', desc: '3 分間生き延びる', run: r => r.t >= 180 },
  { id: 'surv5', icon: '🌙', name: '真夜中', desc: '5 分間生き延びる', run: r => r.t >= 300 },
  { id: 'clear1', icon: '🌅', name: '夜明けを見た', desc: 'はじめてクリアする', run: r => r.won },
  { id: 'clear5', icon: '👑', name: '夜の支配者', desc: '累計 5 回クリアする', tot: st => st.wins >= 5, prog: st => [st.wins, 5] },
  { id: 'notool', icon: '🎯', name: '運命に従う', desc: '引き直し・除外を使わずにクリア', run: r => r.won && r.tools === 0 },
  { id: 'iron', icon: '🛡️', name: '鉄壁', desc: '被弾 20 回以下でクリア', run: r => r.won && r.hurt <= 20 },
  { id: 'solo', icon: '☝️', name: '一本勝負', desc: '武器 1 つだけでクリア', run: r => r.won && r.nW === 1 },
  { id: 'k100', icon: '💀', name: '駆け出しハンター', desc: '1 プレイで 100 体倒す', run: r => r.kills >= 100 },
  { id: 'k1000', icon: '⚔️', name: '千体斬り', desc: '1 プレイで 1,000 体倒す', run: r => r.kills >= 1000 },
  { id: 'k3000', icon: '🗡️', name: '殲滅者', desc: '1 プレイで 3,000 体倒す', run: r => r.kills >= 3000 },
  { id: 'k10000', icon: '☠️', name: '死屍累々', desc: '累計 10,000 体倒す', tot: st => st.kills >= 10000, prog: st => [st.kills, 10000] },
  { id: 'boss1', icon: '😈', name: '魔王討伐', desc: 'ボスを倒す', run: r => r.bosses >= 1 },
  { id: 'boss3', icon: '🔥', name: '三度の勝利', desc: '1 プレイでボスを 3 体倒す', run: r => r.bosses >= 3 },
  { id: 'evo1', icon: '🌟', name: '覚醒', desc: '武器を進化させる', run: r => r.evos >= 1 },
  { id: 'evo3', icon: '✨', name: '進化の極み', desc: '1 プレイで武器を 3 つ進化させる', run: r => r.evos >= 3 },
  { id: 'evoall', icon: '📚', name: '進化図鑑', desc: '10 種類すべての進化を達成する', tot: st => nWith(st.weapons, w => w.evo > 0) >= 10, prog: st => [nWith(st.weapons, w => w.evo > 0), 10] },
  { id: 'lv20', icon: '⬆️', name: '成長期', desc: 'Lv 20 に到達する', run: r => r.lv >= 20 },
  { id: 'lv40', icon: '🚀', name: '限界突破', desc: 'Lv 40 に到達する', run: r => r.lv >= 40 },
  { id: 'full', icon: '🎒', name: 'フル装備', desc: '武器 3 つ・アイテム 5 つをそろえる', run: r => r.nW >= 3 && r.nP >= 5 },
  { id: 'allmax', icon: '💪', name: '極限', desc: '武器 3 つをすべて Lv MAX にする', run: r => r.nMax >= 3 },
  { id: 'd100k', icon: '💥', name: '破壊の化身', desc: '1 プレイで総ダメージ 100,000', run: r => r.dmg >= 100000 },
  { id: 'd1m', icon: '🌋', name: '百万の一撃', desc: '累計ダメージ 1,000,000', tot: st => (st.dmg || 0) >= 1e6, prog: st => [st.dmg || 0, 1e6] },
  { id: 'runs10', icon: '🎮', name: '常連', desc: '10 回プレイする', tot: st => st.runs >= 10, prog: st => [st.runs, 10] },
  { id: 'allw', icon: '🧰', name: '武器マスター', desc: '10 種類すべての武器を使う', tot: st => nWith(st.weapons, w => w.runs > 0) >= 10, prog: st => [nWith(st.weapons, w => w.runs > 0), 10] },
  { id: 'allwin', icon: '🏅', name: '全武器制覇', desc: '10 種類すべての武器でクリアする（装備してクリア）', tot: st => nWith(st.weapons, w => w.wins > 0) >= 10, prog: st => [nWith(st.weapons, w => w.wins > 0), 10] },
];

const STAT_LABELS = {
  dmg: ['ダメージ', v => Math.round(v)],
  amount: ['数', v => v],
  pierce: ['貫通', v => v],
  area: ['範囲', v => Math.round(v * 100) + '%'],
  cd: ['間隔', v => v.toFixed(2) + '秒'],
  dur: ['持続', v => v + '秒'],
};
function diffText(def, a, b) {
  const A = def.stats(a), B = def.stats(b), parts = [];
  for (const k in STAT_LABELS) {
    if (A[k] !== undefined && A[k] !== B[k]) { const [l, f] = STAT_LABELS[k]; parts.push(`${l} ${f(A[k])}→${f(B[k])}`); }
  }
  return parts.join('、');
}
