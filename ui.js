'use strict';
const $ = id => document.getElementById(id);
function show(id, on) { $(id).classList.toggle('show', on); }
const fmtTime = t => { const s = Math.floor(t); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

// ===== タイトル =====
function loadBest() { try { return JSON.parse(localStorage.getItem('ns_best') || 'null'); } catch (e) { return null; } }
function renderTitle() {
  const b = loadBest();
  $('best').textContent = b ? `🏆 ベスト：${fmtTime(b.time)} 生存 / Lv ${b.lv} / ${b.kills} 体撃破${b.won ? '（クリア）' : ''}` : '';
  const box = $('wpick');
  box.innerHTML = '';
  for (const d of WEAPONS) {
    const el = document.createElement('button');
    el.className = 'card mini';
    el.innerHTML = `<div class="ic">${d.icon}</div><div class="nm">${d.name}</div>`;
    el.onclick = () => startGame(d);
    box.appendChild(el);
  }
  updateMuteBtns();
  updateFxBtns();
  const got = loadAch();
  $('achBtn').textContent = `🏆 実績 ${ACHIEVEMENTS.filter(a => got[a.id]).length}/${ACHIEVEMENTS.length}`;
}
function startGame(def) {
  initAudio();
  newGame(def);
  G.startId = def.id;
  G.usage = loadUsage();
  state = 'play';
  resetJoy();
  for (const id of ['title', 'result', 'pause', 'levelup', 'chest', 'records', 'help', 'ach']) show(id, false);
  $('hud').style.display = 'block';
  renderSlots();
  lastT = performance.now();
}

// ===== HUD =====
let hudCache = '';
function updateHud() {
  if (!G) return;
  $('xpfill').style.width = (100 * P.xp / P.need).toFixed(1) + '%';
  if (G.t - (G.achT || 0) >= 0.5) { G.achT = G.t; checkAch(false); }
  const k = `${P.lv}|${Math.floor(G.t)}|${G.kills}`;
  if (k === hudCache) return;
  hudCache = k;
  $('lvtxt').textContent = 'Lv ' + P.lv;
  $('time').textContent = fmtTime(G.t);
  $('killtxt').textContent = '💀 ' + G.kills;
}
function renderSlots() {
  let h = '';
  for (let i = 0; i < MAX_WSLOTS; i++) {
    const w = P.weapons[i];
    h += w ? `<div class="slot">${w.def.icon}<span class="lv">${w.def.base ? '★' : w.lv >= MAX_WLV ? 'MAX' : w.lv}</span></div>` : '<div class="slot empty"></div>';
  }
  h += '<div class="sep"></div>';
  for (let i = 0; i < MAX_PSLOTS; i++) {
    const p = P.passives[i];
    h += p ? `<div class="slot p">${p.def.icon}<span class="lv">${p.lv >= p.def.max ? 'MAX' : p.lv}</span></div>` : '<div class="slot p empty"></div>';
  }
  $('slots').innerHTML = h;
}

// ===== 誤タップ防止ロック =====
function lockPanel(panelId, barSel) {
  const panel = $(panelId), bar = document.querySelector(barSel);
  panel.classList.add('locked');
  bar.style.transition = 'none'; bar.style.width = '100%';
  void bar.offsetWidth;
  bar.style.transition = `width ${LOCK_MS}ms linear`; bar.style.width = '0%';
  clearTimeout(panel._lt);
  panel._lt = setTimeout(() => panel.classList.remove('locked'), LOCK_MS);
}

// ===== レベルアップ =====
function wpick(list, n) {
  const out = [], pool = list.slice();
  while (out.length < n && pool.length) {
    let sum = 0; for (const c of pool) sum += c.w;
    let r = Math.random() * sum, i = 0;
    for (; i < pool.length - 1; i++) { r -= pool[i].w; if (r <= 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
const ckey = c => c.kind + ':' + (c.def.id || c.kind);
// 過去のプレイであまり使っていない武器・アイテムほど出やすくする
function loadUsage() {
  const st = loadStats(), u = { w: {}, p: {} };
  const fill = (defs, src, dst) => {
    const n = defs.map(d => (src[d.id] && src[d.id].runs) || 0);
    const avg = n.reduce((a, b) => a + b, 0) / defs.length;
    defs.forEach((d, i) => { dst[d.id] = clamp((avg + 2) / (n[i] + 2), 0.5, 3); });
  };
  fill(WEAPONS, st.weapons, u.w);
  fill(PASSIVES, st.passives || {}, u.p);
  return u;
}
const freshMul = (kind, id) => (G.usage && G.usage[kind][id]) || 1;
function candidates() {
  const c = [];
  for (const w of P.weapons) if (w.lv < MAX_WLV) c.push({ kind: 'w', def: w.def, lv: w.lv + 1, w: 3 });
  if (P.weapons.length < MAX_WSLOTS) for (const d of WEAPONS) if (!ownsWeapon(d)) c.push({ kind: 'w', def: d, lv: 1, w: 1.2 * freshMul('w', d.id) });
  for (const p of P.passives) if (p.lv < p.def.max) c.push({ kind: 'p', def: p.def, lv: p.lv + 1, w: 2 });
  if (P.passives.length < MAX_PSLOTS) for (const d of PASSIVES) if (!P.passives.some(p => p.def === d)) c.push({ kind: 'p', def: d, lv: 1, w: 0.9 * freshMul('p', d.id) });
  return c.filter(x => !G.banished.has(ckey(x)));
}
function fallbackChoices() {
  return [{ kind: 'heal', def: { name: '回復の薬', icon: '🍖' } }, { kind: 'might', def: { name: '修練', icon: '✨' } }];
}
function buildChoices() {
  const out = wpick(candidates(), 3);
  return out.length ? out : fallbackChoices();
}
function evoLine(def) {
  const e = def.evo;
  if (!e) return '';
  const ok = plv(e.need.id) > 0 ? '✅' : '';
  return `<div class="evo">進化：Lv MAX ＋ ${e.need.icon}${e.need.name}${ok} → ${e.icon}${e.name}</div>`;
}
function choiceHTML(c) {
  let tag = '', ds = '', extra = '';
  const fresh = c.lv === 1 && (c.kind === 'w' || c.kind === 'p') && freshMul(c.kind, c.def.id) >= 1.5 ? '<span class="tag fr">出現率UP</span>' : '';
  if (c.kind === 'w') {
    tag = c.lv === 1 ? '<span class="tag">NEW 武器</span>' + fresh : `<span class="tag up">Lv${c.lv - 1}→${c.lv}</span>`;
    ds = c.lv === 1 ? c.def.desc : diffText(c.def, c.lv - 1, c.lv);
    extra = evoLine(c.def);
  } else if (c.kind === 'p') {
    tag = c.lv === 1 ? '<span class="tag ps">NEW アイテム</span>' + fresh : `<span class="tag ps">Lv${c.lv - 1}→${c.lv}</span>`;
    ds = c.def.desc;
    if (c.lv === 1) {
      const evs = P.weapons.filter(w => w.def.evo && !w.def.base && w.def.evo.need === c.def).map(w => w.def.evo);
      if (evs.length) extra = `<div class="evo">🔓 ${evs.map(e => e.icon + e.name).join('・')} の進化に必要</div>`;
    }
  } else if (c.kind === 'heal') ds = 'HP を 50 回復する';
  else ds = '攻撃力が永続的に +3%';
  return `<div class="ic">${c.def.icon}</div><div><div class="nm">${c.def.name}${tag}</div><div class="ds">${ds}</div>${extra}</div>`;
}
let curChoices = [], banishMode = false;
function setBanishMode(on) {
  banishMode = on;
  $('lvPanel').classList.toggle('banish', on);
  $('banishBtn').classList.toggle('on', on);
  $('lvSub').textContent = on ? '除外する候補をタップ（このプレイ中は二度と出ません）' : '強化を 1 つ選んでください';
}
function renderChoices() {
  const box = $('choices');
  box.innerHTML = '';
  curChoices.forEach((c, i) => {
    const el = document.createElement('button');
    el.className = 'card';
    el.innerHTML = choiceHTML(c);
    el.onclick = () => onChoice(i);
    box.appendChild(el);
  });
  const real = curChoices.some(c => c.kind === 'w' || c.kind === 'p');
  const rb = $('rerollBtn'), bb = $('banishBtn');
  rb.textContent = `🎲 引き直し（残り ${G.rerolls}）`;
  rb.disabled = G.rerolls <= 0 || !real;
  bb.textContent = banishMode ? '✖ 除外をやめる' : `🚫 除外（残り ${G.banishes}）`;
  bb.disabled = !banishMode && (G.banishes <= 0 || !real);
}
function openLevelUp() {
  state = 'levelup';
  resetJoy();
  SFX.lv();
  effects.push({ type: 'ring', x: P.x, y: P.y, t: 0, life: 0.5 });
  $('lvTitle').textContent = `レベルアップ！ Lv ${P.lv}`;
  curChoices = buildChoices();
  setBanishMode(false);
  renderChoices();
  // 移動中の指で誤タップしないよう一定時間入力を無効化
  lockPanel('lvPanel', '#lockbar div');
  show('levelup', true);
}
const isLocked = id => $(id).classList.contains('locked');
function onChoice(i) {
  if (isLocked('lvPanel')) return;
  const c = curChoices[i];
  if (!banishMode) { pickChoice(c); return; }
  if (c.kind !== 'w' && c.kind !== 'p') return;
  G.banished.add(ckey(c));
  G.banishes--;
  const shown = new Set(curChoices.map(ckey));
  const rep = wpick(candidates().filter(x => !shown.has(ckey(x))), 1)[0];
  if (rep) curChoices[i] = rep; else curChoices.splice(i, 1);
  if (!curChoices.length) curChoices = fallbackChoices();
  setBanishMode(false);
  renderChoices();
}
$('rerollBtn').onclick = () => {
  if (G.rerolls <= 0 || isLocked('lvPanel')) return;
  G.rerolls--;
  setBanishMode(false);
  curChoices = buildChoices();
  renderChoices();
};
$('banishBtn').onclick = () => {
  if ((!banishMode && G.banishes <= 0) || isLocked('lvPanel')) return;
  setBanishMode(!banishMode);
  renderChoices();
};
function resumeOrNext() {
  if (G.pendingChest > 0) openChest();
  else if (G.pendingLv > 0) openLevelUp();
  else { state = 'play'; lastT = performance.now(); }
}
function pickChoice(c) {
  if (c.kind === 'w') {
    const w = P.weapons.find(w => w.def === c.def);
    if (w) { w.lv++; if (c.def.onUpgrade) c.def.onUpgrade(w); }
    else P.weapons.push({ def: c.def, lv: 1, timer: 0.2, dmg: 0, t0: G.t });
  } else if (c.kind === 'p') {
    const p = P.passives.find(p => p.def === c.def);
    if (p) p.lv++; else P.passives.push({ def: c.def, lv: 1 });
    recalc();
  } else if (c.kind === 'heal') {
    heal(50);
  } else {
    P.baseMight = (P.baseMight || 0) + 0.03;
    recalc();
  }
  G.pendingLv--;
  renderSlots();
  show('levelup', false);
  resumeOrNext();
}

// ===== 宝箱・進化 =====
function openChest() {
  G.pendingChest--;
  state = 'chest';
  resetJoy();
  const cand = evolvable();
  let html;
  if (cand.length) {
    const w = cand[(Math.random() * cand.length) | 0];
    const from = w.def, evo = evolve(w);
    html = `<div class="evocard"><span>${from.icon}</span><span class="arrow">▶</span><span>${evo.icon}</span></div>`
      + `<div class="evoname">${from.name} が ${evo.name} に進化！</div><p class="hint">${evo.desc}<br>HP が 50 回復した</p>`;
    effects.push({ type: 'ring', x: P.x, y: P.y, t: 0, life: 0.6 });
    SFX.boss();
    renderSlots();
  } else {
    G.pendingLv++;
    const tips = P.weapons.filter(w => !w.def.base).map(w => {
      const e = w.def.evo, has = plv(e.need.id) > 0;
      return `<span>${w.def.icon} Lv${w.lv}/${MAX_WLV}${w.lv >= MAX_WLV ? '✅' : ''} ＋ ${e.need.icon}${has ? '✅' : '❌'} → ${e.icon}</span>`;
    }).join('');
    html = `<p class="hint">HP が 50 回復した！<br>ボーナスとして強化を 1 回獲得</p>`
      + (tips ? `<div class="sub">進化の条件（武器 Lv MAX ＋ 対応アイテム）</div><div class="inv">${tips}</div>` : '');
  }
  $('chestBody').innerHTML = html;
  lockPanel('chestPanel', '#chestLock div');
  show('chest', true);
}
$('chestBtn').onclick = () => { if (isLocked('chestPanel')) return; show('chest', false); resumeOrNext(); };

// ===== ポーズ =====
const fmtNum = n => Math.round(n).toLocaleString('ja-JP');
const dps = (d, t) => fmtNum(t > 0 ? d / t : 0);
function invHTML() {
  const ws = P.weapons.map(w => `<span>${w.def.icon} ${w.def.name} ${w.def.base ? '★進化' : 'Lv' + w.lv}</span>`).join('');
  const ps = P.passives.map(p => `<span>${p.def.icon} ${p.def.name} Lv${p.lv}</span>`).join('');
  return `<div class="inv">${ws}</div>${ps ? `<div class="inv">${ps}</div>` : ''}`;
}
function dmgHTML() {
  const tot = G.dmg || 1;
  const rows = P.weapons.slice().sort((a, b) => (b.dmg || 0) - (a.dmg || 0)).map(w => {
    const d = w.dmg || 0, share = Math.round((100 * d) / tot);
    return `<tr><td>${w.def.icon} ${w.def.name}</td><td>${fmtNum(d)}<div class="bar"><i style="width:${share}%"></i></div></td><td>${share}%</td><td>${dps(d, G.t - (w.t0 || 0))}</td></tr>`;
  }).join('');
  return `<table class="rec"><tr><th>武器</th><th>ダメージ</th><th>割合</th><th>DPS</th></tr>${rows}</table>`;
}
function togglePause() {
  if ($('help').classList.contains('show')) return;
  if (state === 'play') {
    state = 'pause'; resetJoy();
    $('pauseInv').innerHTML = `<div class="stats"><div>生存時間<b>${fmtTime(G.t)}</b></div><div>撃破数<b>${G.kills}</b></div>`
      + `<div>総ダメージ<b>${fmtNum(G.dmg)}</b></div><div>DPS<b>${dps(G.dmg, G.t)}</b></div></div>` + invHTML();
    show('pause', true);
  } else if (state === 'pause') {
    state = 'play'; lastT = performance.now();
    show('pause', false);
  }
}
$('pauseBtn').onclick = togglePause;
$('resumeBtn').onclick = togglePause;
$('quitBtn').onclick = () => { show('pause', false); endGame(false); };
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') togglePause(); });

// ===== 終了 =====
function endGame(won) {
  state = 'over';
  resetJoy();
  const rec = { time: Math.min(G.t, WIN_TIME), lv: P.lv, kills: G.kills, won };
  const b = loadBest();
  const isBest = !b || rec.time > b.time || (rec.time === b.time && rec.kills > b.kills);
  if (isBest) localStorage.setItem('ns_best', JSON.stringify(rec));
  saveRunStats(rec);
  checkAch(true);
  const newAch = G.newAch.length ? `<h3>🏆 新しい実績</h3><div class="inv">${G.newAch.map(a => `<span>${a.icon} ${a.name}</span>`).join('')}</div>` : '';
  $('resTitle').textContent = won ? '🌅 夜明けだ！ クリア！' : 'GAME OVER';
  $('resBody').innerHTML = `<div class="stats"><div>生存時間<b>${fmtTime(rec.time)}</b></div><div>レベル<b>${rec.lv}</b></div><div>撃破数<b>${rec.kills}</b></div><div>記録<b>${isBest ? '🏆 ベスト更新' : '-'}</b></div>`
    + `<div>総ダメージ<b>${fmtNum(G.dmg)}</b></div><div>DPS<b>${dps(G.dmg, G.t)}</b></div></div>` + newAch + dmgHTML() + invHTML();
  setTimeout(() => { $('hud').style.display = 'none'; show('result', true); }, won ? 300 : 700);
}
$('retryBtn').onclick = () => { show('result', false); G = null; renderTitle(); show('title', true); state = 'title'; };

// ===== プレイ記録 =====
function loadStats() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem('ns_stats') || 'null'); } catch (e) { s = null; }
  return s && s.weapons ? s : { runs: 0, wins: 0, kills: 0, time: 0, weapons: {} };
}
function saveRunStats(rec) {
  const st = loadStats();
  st.runs++; if (rec.won) st.wins++;
  st.kills += rec.kills; st.time += rec.time;
  st.dmg = (st.dmg || 0) + Math.round(G.dmg);
  for (const w of P.weapons) {
    const base = w.def.base || w.def;
    const r = st.weapons[base.id] || (st.weapons[base.id] = { runs: 0, wins: 0, best: 0, evo: 0, start: 0 });
    r.runs++;
    if (rec.won) r.wins++;
    r.best = Math.max(r.best, rec.time);
    if (w.def.base) r.evo++;
    if (base.id === G.startId) r.start++;
  }
  st.passives = st.passives || {};
  for (const p of P.passives) {
    const r = st.passives[p.def.id] || (st.passives[p.def.id] = { runs: 0 });
    r.runs++;
  }
  localStorage.setItem('ns_stats', JSON.stringify(st));
}
const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '-');
function renderRecords() {
  const st = loadStats();
  let h = `<div class="stats"><div>プレイ回数<b>${st.runs}</b></div><div>クリア<b>${st.wins}（${pct(st.wins, st.runs)}）</b></div>`
    + `<div>総撃破数<b>${st.kills}</b></div><div>総プレイ時間<b>${fmtTime(st.time)}</b></div></div>`;
  h += '<table class="rec"><tr><th>武器</th><th>使用</th><th>クリア率</th><th>最長生存</th><th>進化</th></tr>';
  const rows = WEAPONS.map(d => [d, st.weapons[d.id] || { runs: 0, wins: 0, best: 0, evo: 0 }]).sort((a, b) => b[1].runs - a[1].runs);
  for (const [d, r] of rows) {
    h += `<tr class="${r.runs ? '' : 'none'}"><td>${d.icon} ${d.name}</td><td>${r.runs}</td><td>${pct(r.wins, r.runs)}${r.runs ? `<br><small>${r.wins}/${r.runs}</small>` : ''}</td>`
      + `<td>${r.runs ? fmtTime(r.best) : '-'}</td><td>${r.evo ? d.evo.icon + '×' + r.evo : '-'}</td></tr>`;
  }
  h += '</table>';
  const ps = st.passives || {};
  h += '<table class="rec"><tr><th>アイテム</th><th>使用</th></tr>'
    + PASSIVES.map(d => { const n = (ps[d.id] && ps[d.id].runs) || 0; return `<tr class="${n ? '' : 'none'}"><td>${d.icon} ${d.name}</td><td>${n}</td></tr>`; }).join('')
    + '</table><p class="hint">「使用」はプレイ終了時に装備していた回数です<br>使用回数が少ないものほど、レベルアップで出やすくなります</p>';
  $('recBody').innerHTML = h;
}
$('recBtn').onclick = () => { renderRecords(); show('title', false); show('records', true); };
$('recClose').onclick = () => { show('records', false); renderTitle(); show('title', true); };

// ===== 実績 =====
function loadAch() { try { return JSON.parse(localStorage.getItem('ns_ach') || '{}') || {}; } catch (e) { return {}; } }
function runInfo() {
  return {
    t: G.t, kills: G.kills, lv: P.lv, won: !!G.won && state === 'over', evos: G.evos.length, bosses: G.bosses,
    dmg: G.dmg, hurt: G.hurt, tools: (REROLLS - G.rerolls) + (BANISHES - G.banishes),
    nW: P.weapons.length, nP: P.passives.length, nMax: P.weapons.filter(w => w.def.base || w.lv >= MAX_WLV).length,
  };
}
function checkAch(final) {
  const got = loadAch(), r = runInfo(), st = final ? loadStats() : null;
  let changed = false;
  for (const a of ACHIEVEMENTS) {
    if (got[a.id]) continue;
    const ok = a.run ? a.run(r) : final && a.tot(st);
    if (!ok) continue;
    got[a.id] = Date.now(); changed = true;
    G.newAch.push(a);
    if (!final) toast(a);
  }
  if (changed) localStorage.setItem('ns_ach', JSON.stringify(got));
}
const toastQ = [];
function toast(a) {
  toastQ.push(a);
  if (toastQ.length === 1) nextToast();
}
function nextToast() {
  const a = toastQ[0];
  if (!a) return;
  const el = $('toast');
  el.innerHTML = `<span class="ic">${a.icon}</span><div><small>🏆 実績解除</small><b>${a.name}</b></div>`;
  el.classList.add('show');
  SFX.ach();
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => { toastQ.shift(); nextToast(); }, 300); }, 2500);
}
function renderAch() {
  const got = loadAch(), st = loadStats();
  const n = ACHIEVEMENTS.filter(a => got[a.id]).length;
  let h = `<p class="sub">${n} / ${ACHIEVEMENTS.length} 解除</p><div class="bar big"><i style="width:${(100 * n) / ACHIEVEMENTS.length}%"></i></div><div class="achs">`;
  for (const a of ACHIEVEMENTS) {
    const t = got[a.id];
    let sub = '';
    if (t) { const d = new Date(t); sub = `<small>${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} 解除</small>`; }
    else if (a.prog) { const [c, m] = a.prog(st); sub = `<small>${fmtNum(Math.min(c, m))} / ${fmtNum(m)}</small><div class="bar"><i style="width:${(100 * Math.min(c, m)) / m}%"></i></div>`; }
    h += `<div class="ach ${t ? 'on' : ''}"><span class="ic">${t ? a.icon : '🔒'}</span><div><b>${a.name}</b><div class="ds">${a.desc}</div>${sub}</div></div>`;
  }
  $('achBody').innerHTML = h + '</div>';
}
$('achBtn').onclick = () => { renderAch(); show('title', false); show('ach', true); $('ach').scrollTop = 0; };
$('achClose').onclick = () => { show('ach', false); renderTitle(); show('title', true); };
// 実績追加前のベスト記録から、判定できるものだけ初回に反映
(function migrateAch() {
  const b = loadBest();
  if (localStorage.getItem('ns_ach') || !b) return;
  const r = { t: b.time, kills: b.kills, lv: b.lv, won: !!b.won, evos: 0, bosses: 0, dmg: 0, hurt: 1e9, tools: 1e9, nW: 0, nP: 0, nMax: 0 };
  const got = {};
  for (const a of ACHIEVEMENTS) if (a.run && a.run(r)) got[a.id] = Date.now();
  localStorage.setItem('ns_ach', JSON.stringify(got));
})();
$('recReset').onclick = () => {
  if (!confirm('プレイ記録とベスト記録をリセットしますか？')) return;
  localStorage.removeItem('ns_stats'); localStorage.removeItem('ns_best');
  renderRecords();
};

// ===== エフェクト濃さ =====
function updateFxBtns() { for (const id of ['fxBtn', 'fxBtn2']) $(id).textContent = `✨ エフェクト ${Math.round(fxAlpha * 100)}%`; }
for (const id of ['fxBtn', 'fxBtn2']) $(id).onclick = () => {
  fxAlpha = FX_LEVELS[(FX_LEVELS.indexOf(fxAlpha) + 1) % FX_LEVELS.length];
  localStorage.setItem('ns_fx', String(fxAlpha));
  updateFxBtns();
};

// ===== ヘルプ =====
let helpFrom = 'title';
function renderHelp() {
  const evo = EVOLUTIONS.map(e => `<tr><td>${e.base.icon} ${e.base.name}<br><small>Lv MAX</small></td><td>${e.need.icon} ${e.need.name}</td><td>${e.icon} <b>${e.name}</b><br><small>${e.desc}</small></td></tr>`).join('');
  const ws = WEAPONS.map(d => `<tr><td>${d.icon} ${d.name}</td><td>${d.desc}</td></tr>`).join('');
  const ps = PASSIVES.map(d => `<tr><td>${d.icon} ${d.name}</td><td>${d.desc}（最大 Lv${d.max}）</td></tr>`).join('');
  $('helpBody').innerHTML = `
<h3>🎮 操作</h3>
<ul><li>画面のどこでもドラッグして移動（PC は WASD / 矢印キー）</li><li>攻撃は自動。⏸ で一時停止</li></ul>
<h3>📜 ルール</h3>
<ul><li>夜明けまで <b>10 分間</b>生き延びればクリア</li><li>3・6・9 分にボス「夜の魔王」が出現。倒すと宝箱を落とす</li>
<li>4 分以降はゴーレムもまれに宝箱を落とす</li><li>🍖 肉で HP 回復、🧲 磁石で経験値をまとめて回収</li></ul>
<h3>⚔️ 装備と強化</h3>
<ul><li>武器は最大 <b>${MAX_WSLOTS} つ</b>、アイテムは最大 <b>${MAX_PSLOTS} つ</b></li><li>武器は Lv${MAX_WLV} まで強化できる</li>
<li>🎲 引き直し・🚫 除外はそれぞれ 1 プレイ ${REROLLS} 回まで。除外した候補はそのプレイ中は出ない</li>
<li>過去のプレイであまり使っていない武器・アイテムは出やすくなる（「出現率UP」）</li>
<li>レベルアップ・宝箱の画面は、誤タップ防止のため 0.5 秒間は選べない</li></ul>
<h3>🌟 進化</h3>
<p class="hint">武器を Lv MAX にし、対応するアイテムを持った状態で宝箱を開けると進化します。</p>
<table class="rec help"><tr><th>武器</th><th>必要アイテム</th><th>進化後</th></tr>${evo}</table>
<h3>🗡️ 武器</h3><table class="rec help">${ws}</table>
<h3>💎 アイテム</h3><table class="rec help">${ps}</table>
<h3>✨ 設定</h3>
<ul><li>エフェクトの濃さを 100% / 60% / 30% に切り替え可能。自キャラとボスは常に最前面に表示</li></ul>
<h3>🏆 実績</h3>
<ul><li>条件を満たすと実績が解除される。一覧はタイトルの「🏆 実績」から確認できる</li></ul>`;
}
function openHelp(from) {
  helpFrom = from;
  renderHelp();
  show(from, false);
  show('help', true);
  $('help').scrollTop = 0;
}
$('helpBtn').onclick = () => openHelp('title');
$('helpBtn2').onclick = () => openHelp('pause');
$('helpClose').onclick = () => { show('help', false); show(helpFrom, true); };

// ===== サウンド切替 =====
function updateMuteBtns() { for (const id of ['muteBtn', 'muteBtn2']) $(id).textContent = muted ? '🔇 サウンド OFF' : '🔊 サウンド ON'; }
for (const id of ['muteBtn', 'muteBtn2']) $(id).onclick = () => { muted = !muted; localStorage.setItem('ns_muted', muted ? '1' : '0'); initAudio(); updateMuteBtns(); };

renderTitle();
requestAnimationFrame(frame);
