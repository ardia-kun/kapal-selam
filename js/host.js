import { HOST_PIN_HASH, TOPIC_PREFIX, TEAM_PRESETS, escapeHtml, generateRoomCode, formatTimeMs, formatFinishTime } from './config.js';
import { RealtimeClient } from './network.js';
import { GamelanAudio } from './audio.js';

const audio = new GamelanAudio();
const rt = new RealtimeClient();

const appState = {
  trackSteps: 12,
  maxPlayers: 30,
  lobbyView: 'list',
  questions: []
};
const mp = { roomCode: '', roomData: null, mqttReady: false, timer: null };

let defaultQuestions = [];
async function loadQuestions() {
  try {
    const res = await fetch('data/questions.json');
    if (res.ok) {
      defaultQuestions = await res.json();
    }
  } catch (_) {}
  if (!defaultQuestions.length) {
    defaultQuestions = [
      { q: 'Basa krama inggile tembung "mangan" yaiku...', options: ['Dhahar', 'Sare', 'Kondur', 'Tindak'], answer: 0 },
      { q: 'Basa krama inggile tembung "turu" yaiku...', options: ['Mlampah', 'Sare', 'Ngunjuk', 'Mirsani'], answer: 1 },
      { q: 'Cacahe aksara Jawa nglegena ana...', options: ['18', '20', '22', '26'], answer: 1 },
      { q: 'Cacahe tembang Macapat ana...', options: ['9', '10', '11', '12'], answer: 2 }
    ];
  }
  appState.questions = defaultQuestions.map(q => ({ q: q.q, options: q.options.slice(), answer: q.answer }));
  renderSetup();
}

let toastTimer = null;
function showToast(msg, variant) {
  const box = document.getElementById('toast-box');
  if (!box) return;
  box.textContent = msg;
  box.className = 'toast' + (variant ? ' ' + variant : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add('hidden'), 3200);
}

let modalCb = null;
function openModal(title, msg, label, cb) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-msg').textContent = msg;
  document.getElementById('modal-confirm-btn').textContent = label || 'Ya';
  modalCb = cb;
  document.getElementById('custom-modal').classList.remove('hidden');
}
function closeModal() { document.getElementById('custom-modal').classList.add('hidden'); modalCb = null; }

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const t = document.getElementById(id);
  if (t) t.classList.add('active');
  try { window.scrollTo(0, 0); } catch (_) {}
}

async function toggleFullscreen() {
  const isNative = !!(document.fullscreenElement || document.webkitFullscreenElement);
  const isCss = document.body.classList.contains('css-fullscreen');
  if (isNative) {
    try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (_) {}
    document.body.classList.remove('css-fullscreen');
  } else if (isCss) {
    document.body.classList.remove('css-fullscreen');
  } else {
    try {
      const r = document.documentElement;
      if (r.requestFullscreen) await r.requestFullscreen();
      else if (r.webkitRequestFullscreen) await r.webkitRequestFullscreen();
      else throw new Error();
    } catch (_) {
      document.body.classList.add('css-fullscreen');
    }
  }
  const active = !!(document.fullscreenElement || document.webkitFullscreenElement || document.body.classList.contains('css-fullscreen'));
  document.querySelectorAll('.fs-label').forEach(el => el.textContent = active ? 'Keluar Penuh' : 'Layar Penuh');
}

function updateMusicUI() {
  document.querySelectorAll('.music-icon').forEach(el => el.textContent = audio.musicEnabled ? '⏸️' : '🎵');
  document.querySelectorAll('.music-label').forEach(el => el.textContent = audio.musicEnabled ? 'Matikan Musik Jawa' : 'Putar Musik Jawa');
  document.querySelectorAll('.music-label-short').forEach(el => el.textContent = audio.musicEnabled ? 'Mati' : 'Musik');
  document.querySelectorAll('.volume-val').forEach(el => el.textContent = Math.round(audio.musicVolume * 100) + '%');
}

function toggleMusic() { audio.musicEnabled = !audio.musicEnabled; updateMusicUI(); audio.musicEnabled ? audio.startMusic() : audio.stopMusic(); }
function setMusicTrack(k) { audio.musicTrack = k; audio.musicEnabled = true; audio.currentMusicSrc = ''; updateMusicUI(); audio.startMusic(); }
function setMusicVolume(v) { audio.musicVolume = Math.max(0, Math.min(100, Number(v) || 0)) / 100; if (audio.bgmPlayer) audio.bgmPlayer.volume = audio.musicVolume; updateMusicUI(); }
function handleCustomMusicUpload(e) {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  if (audio.customMusicUrl) URL.revokeObjectURL(audio.customMusicUrl);
  audio.customMusicUrl = URL.createObjectURL(f);
  document.querySelectorAll('.opt-custom-music').forEach(o => { o.classList.remove('hidden'); o.textContent = 'MP3: ' + f.name.slice(0, 18); });
  setMusicTrack('custom');
}
function toggleSound() {
  audio.soundEnabled = !audio.soundEnabled;
  document.querySelectorAll('.sound-icon').forEach(el => el.textContent = audio.soundEnabled ? '🔊' : '🔇');
  document.querySelectorAll('.sound-label').forEach(el => el.textContent = audio.soundEnabled ? 'Suara: Hidup' : 'Suara: Mati');
}

function renderSetup() {
  document.getElementById('question-count-badge').textContent = appState.questions.length;
  document.querySelectorAll('#track-btns .choice-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.steps) === appState.trackSteps));
  document.querySelectorAll('#max-btns .choice-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.max) === appState.maxPlayers));
}
function setTrackSteps(n) { appState.trackSteps = n; renderSetup(); }
function setMaxPlayers(n) { appState.maxPlayers = n; renderSetup(); }

function openEditor() { renderEditor(); showScreen('screen-editor'); }
function closeEditor() {
  const v = appState.questions.filter(q => q.q.trim().length > 0);
  if (v.length < 4) return showToast('Minimal 4 soal!', 'error');
  appState.questions = v; renderSetup(); showScreen('screen-setup');
  showToast('Bank soal disimpan (' + v.length + ' soal).', 'success');
}
function renderEditor() {
  const letters = ['A', 'B', 'C', 'D'];
  document.getElementById('editor-list').innerHTML = appState.questions.map((item, idx) =>
    '<div class="question-editor-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<strong style="color:#92400e;">Soal ' + (idx + 1) + '</strong>' +
        '<button type="button" class="btn btn-danger btn-sm" onclick="window.deleteQuestion(' + idx + ')">🗑️ Hapus</button>' +
      '</div>' +
      '<textarea rows="2" class="text-input" oninput="window.updateQuestionText(' + idx + ', this.value)">' + escapeHtml(item.q) + '</textarea>' +
      '<div class="editor-opts-grid">' + item.options.map((opt, oi) =>
        '<label class="editor-opt-row ' + (item.answer === oi ? 'is-answer' : '') + '">' +
          '<input type="radio" name="ans-' + idx + '" ' + (item.answer === oi ? 'checked' : '') + ' onchange="window.updateQuestionAnswer(' + idx + ', ' + oi + ')" />' +
          '<strong>' + letters[oi] + '</strong>' +
          '<input type="text" class="text-input" style="padding:6px 10px;" value="' + escapeHtml(opt) + '" oninput="window.updateQuestionOption(' + idx + ', ' + oi + ', this.value)" />' +
        '</label>'
      ).join('') + '</div>' +
    '</div>'
  ).join('');
}
function addNewQuestion() { appState.questions.push({ q: 'Pertanyaan Bahasa Jawa anyar...', options: ['A', 'B', 'C', 'D'], answer: 0 }); renderEditor(); }
function deleteQuestion(i) { if (appState.questions.length <= 4) return showToast('Minimal 4 soal.', 'error'); appState.questions.splice(i, 1); renderEditor(); }
function confirmResetQuestions() {
  openModal('Reset Soal?', 'Kembalikan ke soal Bahasa Jawa bawaan?', 'Ya, Reset', () => {
    appState.questions = defaultQuestions.map(q => ({ q: q.q, options: q.options.slice(), answer: q.answer }));
    renderEditor();
  });
}

function updateStatus() {
  const bar = document.getElementById('mp-status-bar');
  const txt = document.getElementById('mp-status-text');
  const ll = document.getElementById('lobby-engine-label');
  const label = mp.mqttReady ? '🟢 Online Siap (Lintas Perangkat iOS / Android / Desktop)' : '🟡 Mode Lokal (Tab Browser Sama)';
  const cls = mp.mqttReady ? 'ready' : 'localonly';
  if (bar) bar.className = 'mp-status-bar ' + cls;
  if (txt) txt.textContent = label;
  if (ll) ll.textContent = label;
}

rt.onStatusChange = (ok) => {
  mp.mqttReady = ok; updateStatus();
  if (ok && mp.roomCode && mp.roomData) {
    rt.subscribe(TOPIC_PREFIX + mp.roomCode + '/req');
    rt.publish(TOPIC_PREFIX + mp.roomCode + '/state', mp.roomData, true);
  }
};
rt.onMessage = (topic, payload) => {
  if (!mp.roomCode || topic !== TOPIC_PREFIX + mp.roomCode + '/req') return;
  try { processRequest(JSON.parse(payload)); } catch (_) {}
};
rt.onLocal((m) => {
  if (m && m.type === 'req' && m.roomCode === mp.roomCode) processRequest(m.payload);
});

async function reconnectMultiplayer() {
  rt.connected = false; rt.connecting = false;
  await rt.connect(); updateStatus();
}

function broadcast(roomObj) {
  mp.roomData = roomObj;
  rt.publish(TOPIC_PREFIX + roomObj.roomCode + '/state', roomObj, true);
  rt.postLocal({ type: 'state', roomCode: roomObj.roomCode, data: roomObj });
}

function getPlayers(data) {
  return Object.values((data && data.players) || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

function processRequest(req) {
  if (!mp.roomData || !req) return;
  if (req.type === 'ping') return broadcast(mp.roomData);
  if (req.type === 'join' && mp.roomData.status === 'lobby') {
    const players = Object.assign({}, mp.roomData.players || {});
    const list = Object.values(players);
    if (list.length >= mp.roomData.maxPlayers && !players[req.playerId]) return;
    const cIdx = players[req.playerId] ? players[req.playerId].colorIdx : (list.length % TEAM_PRESETS.length);
    players[req.playerId] = {
      id: req.playerId, name: req.name || ('Regu ' + (list.length + 1)), colorIdx: cIdx,
      steps: 0, correct: 0, wrong: 0, finished: false, finishTimeMs: 0, joinedAt: req.joinedAt || Date.now()
    };
    broadcast(Object.assign({}, mp.roomData, { players, updatedAt: Date.now() }));
    renderLobbyUI();
  } else if (req.type === 'progress' && mp.roomData.status === 'playing') {
    const players = Object.assign({}, mp.roomData.players || {});
    if (!players[req.playerId]) return;
    players[req.playerId] = Object.assign({}, players[req.playerId], {
      steps: req.steps, correct: req.correct, wrong: req.wrong, finished: req.finished, finishTimeMs: req.finishTimeMs
    });
    const upd = Object.assign({}, mp.roomData, { players, updatedAt: Date.now() });
    const all = Object.values(players);
    if (all.length > 0 && all.every(p => p.finished)) upd.status = 'finished';
    broadcast(upd);
    if (upd.status === 'finished') showResults(all);
    else renderArena();
  } else if (req.type === 'leave' && mp.roomData.status === 'lobby') {
    const players = Object.assign({}, mp.roomData.players || {});
    delete players[req.playerId];
    broadcast(Object.assign({}, mp.roomData, { players, updatedAt: Date.now() }));
    renderLobbyUI();
  }
}

async function createRoom() {
  const btn = document.getElementById('btn-create-room');
  btn.disabled = true; btn.textContent = '⏳ Membuat ruang...';
  try {
    if (!rt.connected) await rt.connect();
    updateStatus();
    const code = generateRoomCode();
    mp.roomCode = code;
    const roomObj = {
      roomCode: code, hostPlays: false, trackSteps: appState.trackSteps, maxPlayers: appState.maxPlayers,
      status: 'lobby', startedAt: 0, questionsJson: JSON.stringify(appState.questions),
      players: {}, updatedAt: Date.now()
    };
    rt.subscribe(TOPIC_PREFIX + code + '/req');
    broadcast(roomObj);
    document.getElementById('lobby-room-code').textContent = code;
    document.getElementById('lobby-max-count').textContent = appState.maxPlayers;
    document.getElementById('lobby-meta-info').textContent = 'Lintasan: ' + appState.trackSteps + ' Langkah • ' + appState.questions.length + ' Soal Bahasa Jawa';
    renderLobbyUI();
    showScreen('screen-lobby');
    showToast('Ruang dibuat! Kode: ' + code, 'success');
  } finally {
    btn.disabled = false; btn.textContent = '🚀 Buat Ruang Lomba';
  }
}

function setLobbyView(v) { appState.lobbyView = v; renderLobbyUI(); }
function renderLobbyUI() {
  if (!mp.roomData) return;
  const q = (document.getElementById('lobby-search').value || '').trim().toLowerCase();
  const all = getPlayers(mp.roomData);
  const list = q ? all.filter(p => p.name.toLowerCase().includes(q)) : all;
  document.getElementById('lobby-player-count').textContent = all.length;
  const el = document.getElementById('lobby-player-list');
  el.className = 'lobby-player-list' + (appState.lobbyView === 'grid' ? ' grid-view' : '');
  if (list.length === 0) {
    el.innerHTML = '<div style="text-align:center;padding:20px;color:#64748b;font-weight:600;">Menunggu siswa bergabung via <strong>player.html</strong>...</div>';
  } else {
    el.innerHTML = list.map(p => {
      const pr = TEAM_PRESETS[p.colorIdx % TEAM_PRESETS.length];
      return '<div class="lobby-player-item" style="border-left:5px solid ' + pr.hex + ';">' +
        '<span style="display:flex;align-items:center;gap:8px;"><span class="color-dot" style="background:' + pr.hex + ';"></span>' + escapeHtml(p.name) + '</span>' +
        '<span class="tag-pill">Siap</span></div>';
    }).join('');
  }
  document.getElementById('btn-mp-start').disabled = all.length < 1;
}

function copyRoomCode() {
  try {
    const ta = document.createElement('textarea'); ta.value = mp.roomCode; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    showToast('Kode ' + mp.roomCode + ' disalin!', 'success');
  } catch (_) { showToast('Kode: ' + mp.roomCode); }
}

function hostStartGame() {
  if (!mp.roomData) return;
  const players = Object.assign({}, mp.roomData.players || {});
  Object.keys(players).forEach(k => { players[k] = Object.assign({}, players[k], { steps: 0, correct: 0, wrong: 0, finished: false, finishTimeMs: 0 }); });
  broadcast(Object.assign({}, mp.roomData, { status: 'playing', startedAt: Date.now(), players, updatedAt: Date.now() }));
  document.getElementById('game-room-badge').textContent = 'Ruang: ' + mp.roomCode;
  showScreen('screen-game');
  clearInterval(mp.timer);
  mp.timer = setInterval(() => {
    if (mp.roomData && mp.roomData.startedAt)
      document.getElementById('game-timer').textContent = '⏱️ ' + formatTimeMs(Date.now() - mp.roomData.startedAt);
  }, 300);
  renderArena();
  if (audio.musicEnabled) audio.startMusic();
}

function boatSVG(idx) {
  const p = TEAM_PRESETS[idx % TEAM_PRESETS.length];
  return '<svg class="boat-svg" viewBox="0 0 110 46"><path d="M12 24 L86 24 Q94 34 78 36 L22 36 Q10 34 12 24 Z" fill="' + p.hull + '" stroke="#1e293b" stroke-width="2"/><path d="M82 24 Q94 12 105 16 Q101 23 106 27 Q95 33 84 32 Z" fill="' + p.accent + '" stroke="#1e293b" stroke-width="1.5"/><circle cx="96" cy="19" r="2" fill="#111"/></svg>';
}

function renderArena() {
  if (!mp.roomData) return;
  const players = getPlayers(mp.roomData);
  const steps = mp.roomData.trackSteps;
  document.getElementById('river-lanes').innerHTML = players.map(p => {
    const pct = Math.min(100, Math.round((p.steps / steps) * 100));
    const pr = TEAM_PRESETS[p.colorIdx % TEAM_PRESETS.length];
    return '<div class="river-lane"><div class="lane-score-badge" style="border-color:' + pr.hex + ';">' + p.steps + '/' + steps + '</div>' +
      '<div class="lane-track"><div class="boat-wrapper" style="left:calc(' + pct + '% * 0.84);">' + boatSVG(p.colorIdx) +
      '<span class="boat-name-tag" style="border-color:' + pr.hex + ';">' + escapeHtml(p.name) + (p.finished ? ' 🏁' : '') + '</span></div></div></div>';
  }).join('');

  const ranked = players.slice().sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
    return b.steps - a.steps || b.correct - a.correct;
  });
  document.getElementById('spectator-grid').innerHTML = ranked.map((p, i) => {
    const pr = TEAM_PRESETS[p.colorIdx % TEAM_PRESETS.length];
    const pct = Math.min(100, Math.round((p.steps / steps) * 100));
    return '<div class="spectator-card" style="border-color:' + pr.hex + ';">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
      '<strong style="color:' + pr.hex + ';">#' + (i + 1) + ' ' + escapeHtml(p.name) + '</strong>' +
      '<span class="tag-pill">' + (p.finished ? '🏁 Finis' : '🚣 Berlomba') + '</span></div>' +
      '<div class="progress-bar-bg"><div class="progress-bar-fill" style="width:' + pct + '%;background:' + pr.hex + ';"></div></div>' +
      '<div style="font-size:13px;font-weight:700;color:#475569;display:flex;justify-content:space-between;">' +
      '<span>' + p.steps + '/' + steps + '</span><span>✅ ' + p.correct + ' | ❌ ' + p.wrong + '</span></div></div>';
  }).join('');
}

function confirmEndRace() {
  openModal('Akhiri Lomba?', 'Tampilkan Papan Juara di semua perangkat?', 'Ya, Akhiri', () => {
    if (!mp.roomData) return;
    broadcast(Object.assign({}, mp.roomData, { status: 'finished', updatedAt: Date.now() }));
    showResults(getPlayers(mp.roomData));
  });
}

function showResults(list) {
  clearInterval(mp.timer);
  const ranked = list.slice().sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
    return b.steps - a.steps || b.correct - a.correct;
  });
  const w = ranked[0];
  document.getElementById('winner-name').textContent = w ? w.name : '-';
  document.getElementById('winner-detail').textContent = w ? ('Benar: ' + w.correct + ' • Salah: ' + w.wrong + ' • ' + (w.finished ? formatFinishTime(w.finishTimeMs) : w.steps + '/' + mp.roomData.trackSteps)) : '';
  const medals = ['🥇 1', '🥈 2', '🥉 3'];
  document.getElementById('results-tbody').innerHTML = ranked.map((p, i) =>
    '<tr class="' + (i === 0 ? 'rank-1' : '') + '"><td>' + (medals[i] || (i + 1)) + '</td><td>' + escapeHtml(p.name) + '</td><td>' + p.steps + '/' + mp.roomData.trackSteps + '</td><td style="color:#15803d;">' + p.correct + '</td><td style="color:#dc2626;">' + p.wrong + '</td><td>' + formatFinishTime(p.finishTimeMs) + '</td></tr>'
  ).join('');
  showScreen('screen-results');
}

function playAgain() {
  if (!mp.roomData) return;
  const players = Object.assign({}, mp.roomData.players || {});
  Object.keys(players).forEach(k => { players[k] = Object.assign({}, players[k], { steps: 0, correct: 0, wrong: 0, finished: false, finishTimeMs: 0 }); });
  broadcast(Object.assign({}, mp.roomData, { status: 'lobby', startedAt: 0, players, updatedAt: Date.now() }));
  renderLobbyUI(); showScreen('screen-lobby');
}
function confirmCloseRoom() {
  openModal('Tutup Ruang?', 'Semua pemain akan kembali ke layar awal.', 'Tutup', () => {
    if (mp.roomData) broadcast(Object.assign({}, mp.roomData, { status: 'closed', updatedAt: Date.now() }));
    returnToSetup();
  });
}
function returnToSetup() {
  clearInterval(mp.timer);
  if (mp.roomCode) rt.unsubscribe(TOPIC_PREFIX + mp.roomCode + '/req');
  mp.roomCode = ''; mp.roomData = null; renderSetup(); showScreen('screen-setup');
}

// Expose to window for inline HTML handlers

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function checkHostAuth() {
  const overlay = document.getElementById('host-auth-overlay');
  if (!overlay) return;
  if (sessionStorage.getItem('host_unlocked') === HOST_PIN_HASH) {
    overlay.classList.add('hidden');
  } else {
    overlay.classList.remove('hidden');
    const inp = document.getElementById('host-pin-input');
    if (inp) setTimeout(() => inp.focus(), 100);
  }
}

async function verifyHostPin(e) {
  if (e) e.preventDefault();
  const inp = document.getElementById('host-pin-input');
  const err = document.getElementById('host-pin-error');
  const val = (inp.value || '').trim();
  if (!val) return;
  const hash = await sha256Hex(val);
  if (hash === HOST_PIN_HASH) {
    sessionStorage.setItem('host_unlocked', HOST_PIN_HASH);
    document.getElementById('host-auth-overlay').classList.add('hidden');
    err.textContent = '';
    inp.value = '';
    showToast('Selamat datang, Host!', 'success');
  } else {
    err.textContent = '❌ PIN salah! Akses ditolak.';
    inp.value = '';
    inp.focus();
  }
}

function lockHost() {
  sessionStorage.removeItem('host_unlocked');
  checkHostAuth();
}

Object.assign(window, {
  verifyHostPin, lockHost,
  toggleSound, toggleFullscreen, toggleMusic, setMusicTrack, setMusicVolume, handleCustomMusicUpload,
  reconnectMultiplayer, setTrackSteps, setMaxPlayers, openEditor, closeEditor, addNewQuestion, deleteQuestion,
  confirmResetQuestions, createRoom, setLobbyView, renderLobbyUI, copyRoomCode, hostStartGame,
  confirmEndRace, playAgain, confirmCloseRoom, returnToSetup, closeModal,
  updateQuestionText: (i, val) => { appState.questions[i].q = val; },
  updateQuestionOption: (i, oi, val) => { appState.questions[i].options[oi] = val; },
  updateQuestionAnswer: (i, oi) => { appState.questions[i].answer = oi; renderEditor(); }
});

document.getElementById('modal-confirm-btn').addEventListener('click', () => { const c = modalCb; closeModal(); if (c) c(); });

function bootApp() {
  checkHostAuth();
  updateMusicUI();
  loadQuestions();
  showScreen('screen-setup');
  setTimeout(() => { rt.connect().then(updateStatus); }, 120);
  setInterval(() => {
    if (mp.roomCode && mp.roomData && mp.roomData.status === 'lobby' && rt.connected) {
      rt.publish(TOPIC_PREFIX + mp.roomCode + '/state', mp.roomData, true);
    }
  }, 4000);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootApp);
else bootApp();
