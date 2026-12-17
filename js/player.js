import { TOPIC_PREFIX, TEAM_PRESETS, cleanCode, escapeHtml, formatTimeMs, shuffleIndices } from './config.js';
import { RealtimeClient } from './network.js';
import { GamelanAudio } from './audio.js';

const audio = new GamelanAudio();
const rt = new RealtimeClient();

const st = {
  myId: 'p_' + Math.random().toString(36).slice(2, 10),
  myName: '', roomCode: '', roomData: null,
  questions: [], deck: [], ptr: 0, lockUntil: 0, lockTimer: null,
  flashOpt: null, flashType: '', timer: null, findResolve: null, findCode: ''
};

let toastTimer = null;
function showToast(msg, v) {
  const b = document.getElementById('toast-box');
  b.textContent = msg; b.className = 'toast' + (v ? ' ' + v : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => b.classList.add('hidden'), 3000);
}
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const t = document.getElementById(id); if (t) t.classList.add('active');
  try { window.scrollTo(0, 0); } catch (_) {}
}
function toggleSound() {
  audio.soundEnabled = !audio.soundEnabled;
  document.getElementById('sound-icon').textContent = audio.soundEnabled ? '🔊' : '🔇';
}

rt.onStatusChange = (ok) => {
  const el = document.getElementById('conn-status');
  if (ok) { el.className = 'status-pill ready'; el.textContent = '🟢 Terhubung — Siap Bergabung'; }
  else { el.className = 'status-pill'; el.textContent = '🟡 Mode Lokal (Tab Browser Sama)'; }
};
rt.onMessage = (topic, payload) => {
  let data = null; try { data = JSON.parse(payload); } catch (_) { return; }
  if (st.findResolve && topic === TOPIC_PREFIX + st.findCode + '/state' && data && data.roomCode === st.findCode) {
    const r = st.findResolve; st.findResolve = null; return r(data);
  }
  if (st.roomCode && topic === TOPIC_PREFIX + st.roomCode + '/state') onRoomUpdate(data);
};
rt.onLocal((m) => {
  if (!m || m.type !== 'state' || !m.data) return;
  if (st.findResolve && m.data.roomCode === st.findCode) { const r = st.findResolve; st.findResolve = null; return r(m.data); }
  if (st.roomCode && m.roomCode === st.roomCode) onRoomUpdate(m.data);
});

function sendReq(code, obj) {
  rt.publish(TOPIC_PREFIX + code + '/req', obj);
  rt.postLocal({ type: 'req', roomCode: code, payload: obj });
}

async function joinRoom() {
  const name = (document.getElementById('join-name').value || '').trim();
  const code = cleanCode(document.getElementById('join-code').value);
  document.getElementById('join-code').value = code;
  if (!name) return showToast('Isi nama regu kamu dulu!', 'error');
  if (code.length !== 6) return showToast('Kode ruang harus 6 karakter!', 'error');

  const btn = document.getElementById('btn-join');
  btn.disabled = true; btn.textContent = '⏳ Mencari ruang...';

  const found = await new Promise((resolve) => {
    let done = false;
    const fin = (d) => { if (!done) { done = true; clearTimeout(tm); st.findResolve = null; st.findCode = ''; resolve(d); } };
    let pingIv = null;
    const tm = setTimeout(() => { clearInterval(pingIv); fin(null); }, 9000);
    st.findCode = code; st.findResolve = (d) => { clearInterval(pingIv); fin(d); };
    const sendPing = () => {
      if (done) return;
      rt.subscribe(TOPIC_PREFIX + code + '/state');
      rt.publish(TOPIC_PREFIX + code + '/req', { type: 'ping' });
      rt.postLocal({ type: 'req', roomCode: code, payload: { type: 'ping' } });
    };
    rt.connect().then((ok) => { if (ok && !done) { sendPing(); pingIv = setInterval(sendPing, 1500); } });
    sendPing();
  });

  btn.disabled = false; btn.textContent = '🤝 Gabung ke Ruang';
  if (!found) return showToast('Ruang "' + code + '" tidak ditemukan.', 'error');
  if (found.status !== 'lobby') return showToast('Lomba sudah dimulai atau ditutup.', 'error');

  st.myName = name; st.roomCode = code; st.roomData = found;
  rt.subscribe(TOPIC_PREFIX + code + '/state');
  sendReq(code, { type: 'join', playerId: st.myId, name, joinedAt: Date.now() });
  document.getElementById('lobby-code').textContent = code;
  document.getElementById('lobby-me-name').textContent = name;
  showScreen('screen-lobby');
}

function onRoomUpdate(data) {
  if (!data) return;
  const prev = st.roomData ? st.roomData.status : null;
  st.roomData = data;
  if (data.status === 'closed') { showToast('Ruang ditutup oleh Host.', 'error'); return leaveRoom(); }
  if (data.status === 'lobby') {
    document.getElementById('lobby-count').textContent = Object.keys(data.players || {}).length;
    if (prev !== 'lobby') { clearInterval(st.timer); showScreen('screen-lobby'); }
  } else if (data.status === 'playing') {
    if (prev !== 'playing' || !document.getElementById('screen-game').classList.contains('active')) {
      try { st.questions = JSON.parse(data.questionsJson); } catch (_) { st.questions = []; }
      st.deck = shuffleIndices(st.questions.length); st.ptr = 0; st.lockUntil = 0;
      clearInterval(st.timer);
      st.timer = setInterval(() => {
        document.getElementById('game-timer').textContent = formatTimeMs(Date.now() - (data.startedAt || Date.now()));
      }, 300);
      showScreen('screen-game');
    }
    renderRiverMini();
    renderQuiz();
  } else if (data.status === 'finished') {
    clearInterval(st.timer);
    const list = Object.values(data.players || {}).sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
      return b.steps - a.steps || b.correct - a.correct;
    });
    document.getElementById('winner-name').textContent = list[0] ? list[0].name : '-';
    document.getElementById('results-tbody').innerHTML = list.map((p, i) =>
      '<tr class="' + (p.id === st.myId ? 'me' : '') + '"><td>' + (i + 1) + '</td><td>' + escapeHtml(p.name) + '</td><td>' + p.steps + '/' + data.trackSteps + '</td><td>' + p.correct + '</td></tr>'
    ).join('');
    showScreen('screen-results');
  }
}

function renderRiverMini() {
  const players = Object.values(st.roomData.players || {});
  const steps = st.roomData.trackSteps;
  const me = st.roomData.players && st.roomData.players[st.myId];
  if (me) document.getElementById('game-score').textContent = 'Langkah: ' + me.steps + '/' + steps;
  document.getElementById('river-mini').innerHTML = players.map((p) => {
    const pct = Math.min(100, Math.round((p.steps / steps) * 100));
    const col = TEAM_PRESETS[p.colorIdx % TEAM_PRESETS.length].hex;
    return '<div class="lane-mini"><span style="width:76px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (p.id === st.myId ? '⭐ ' : '') + escapeHtml(p.name) + '</span>' +
      '<div class="lane-bar-bg"><div class="lane-bar-fill" style="width:' + pct + '%;background:' + col + ';"></div></div><span>' + p.steps + '</span></div>';
  }).join('');
}

function renderQuiz() {
  const me = st.roomData && st.roomData.players && st.roomData.players[st.myId];
  const box = document.getElementById('quiz-area');
  if (!me) return;
  if (me.finished) {
    box.innerHTML = '<div class="finish-card"><div style="font-size:48px;">🏁</div><h2 style="margin:0;">FINIS!</h2><p style="margin:0;color:#fde68a;">Benar: ' + me.correct + ' • Salah: ' + me.wrong + '</p><p style="margin:0;color:#cbd5e1;font-size:13px;">Menunggu peserta lain selesai...</p></div>';
    return;
  }
  const qObj = st.questions[st.deck[st.ptr % st.deck.length]];
  if (!qObj) return;
  const lockSec = Math.max(0, Math.ceil((st.lockUntil - Date.now()) / 1000));
  const locked = lockSec > 0;
  const letters = ['A', 'B', 'C', 'D'];
  box.innerHTML =
    (locked ? '<div class="lock-banner">🔒 Terkunci ' + lockSec + ' detik</div>' : '') +
    '<div class="question-box">' + escapeHtml(qObj.q) + '</div>' +
    '<div class="options-col">' + qObj.options.map((opt, i) =>
      '<button type="button" class="option-btn ' + (st.flashOpt === i ? (st.flashType === 'correct' ? 'correct-flash' : 'wrong-flash') : '') + '" ' + (locked ? 'disabled' : '') + ' onclick="window.answer(' + i + ')">' +
        '<span class="opt-letter">' + letters[i] + '</span><span>' + escapeHtml(opt) + '</span>' +
      '</button>'
    ).join('') + '</div>';
}

function answer(optIdx) {
  if (!st.roomData || st.roomData.status !== 'playing' || Date.now() < st.lockUntil) return;
  const me = st.roomData.players[st.myId]; if (!me || me.finished) return;
  const qObj = st.questions[st.deck[st.ptr % st.deck.length]];
  if (optIdx === qObj.answer) {
    audio.playSfx('correct');
    const nextSteps = me.steps + 1;
    const fin = nextSteps >= st.roomData.trackSteps;
    const upd = Object.assign({}, me, { correct: me.correct + 1, steps: nextSteps, finished: fin, finishTimeMs: fin ? Date.now() - (st.roomData.startedAt || Date.now()) : 0 });
    if (fin) audio.playSfx('win');
    st.roomData.players[st.myId] = upd;
    st.flashOpt = optIdx; st.flashType = 'correct';
    renderRiverMini(); renderQuiz();
    sendReq(st.roomCode, { type: 'progress', playerId: st.myId, steps: upd.steps, correct: upd.correct, wrong: upd.wrong, finished: upd.finished, finishTimeMs: upd.finishTimeMs });
    if (!fin) setTimeout(() => { st.flashOpt = null; st.ptr++; if (st.ptr >= st.deck.length) { st.deck = shuffleIndices(st.questions.length); st.ptr = 0; } renderQuiz(); }, 250);
  } else {
    audio.playSfx('wrong');
    const upd = Object.assign({}, me, { wrong: me.wrong + 1 });
    st.roomData.players[st.myId] = upd;
    st.flashOpt = optIdx; st.flashType = 'wrong';
    st.lockUntil = Date.now() + 3000;
    renderQuiz();
    sendReq(st.roomCode, { type: 'progress', playerId: st.myId, steps: upd.steps, correct: upd.correct, wrong: upd.wrong, finished: upd.finished, finishTimeMs: upd.finishTimeMs });
    clearInterval(st.lockTimer);
    st.lockTimer = setInterval(() => {
      if (Date.now() >= st.lockUntil) {
        clearInterval(st.lockTimer); st.flashOpt = null; st.ptr++;
        if (st.ptr >= st.deck.length) { st.deck = shuffleIndices(st.questions.length); st.ptr = 0; }
      }
      renderQuiz();
    }, 300);
  }
}

function leaveRoom() {
  clearInterval(st.timer); clearInterval(st.lockTimer);
  if (st.roomCode) {
    sendReq(st.roomCode, { type: 'leave', playerId: st.myId });
    rt.unsubscribe(TOPIC_PREFIX + st.roomCode + '/state');
  }
  st.roomCode = ''; st.roomData = null; showScreen('screen-join');
}

Object.assign(window, { toggleSound, joinRoom, answer, leaveRoom, cleanCode });

function boot() {
  const p = new URLSearchParams(window.location.search);
  if (p.get('room')) document.getElementById('join-code').value = cleanCode(p.get('room'));
  setTimeout(() => rt.connect(), 100);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
