// PIN Hash (SHA-256) untuk akses Host (Guru).
// PIN default saat ini: "123456"
// Untuk mengganti PIN, buka Console Browser (F12) lalu jalankan:
// crypto.subtle.digest('SHA-256', new TextEncoder().encode('PIN_BARU_KAMU')).then(b => console.log([...new Uint8Array(b)].map(x => x.toString(16).padStart(2,'0')).join('')))
export const HOST_PIN_HASH = '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92';

export const MQTT_BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';
export const TOPIC_PREFIX = 'lomba-perahu-jawa-v3/room/';
export const BC_CHANNEL_NAME = 'lomba_perahu_jawa_v3';
export const SAFE_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const TEAM_PRESETS = [
  { hex: '#dc2626', hull: '#ef4444', accent: '#fbbf24' },
  { hex: '#2563eb', hull: '#3b82f6', accent: '#fde047' },
  { hex: '#16a34a', hull: '#22c55e', accent: '#facc15' },
  { hex: '#d97706', hull: '#f59e0b', accent: '#fef08a' },
  { hex: '#7c3aed', hull: '#8b5cf6', accent: '#fde047' },
  { hex: '#db2777', hull: '#ec4899', accent: '#fbcfe8' },
  { hex: '#0891b2', hull: '#06b6d4', accent: '#cffafe' },
  { hex: '#4f46e5', hull: '#6366f1', accent: '#e0e7ff' },
  { hex: '#ea580c', hull: '#f97316', accent: '#ffedd5' },
  { hex: '#0d9488', hull: '#14b8a6', accent: '#ccfbf1' },
  { hex: '#65a30d', hull: '#84cc16', accent: '#ecfccb' },
  { hex: '#475569', hull: '#64748b', accent: '#f1f5f9' }
];

export const cleanCode = (s) => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const escapeHtml = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export const generateRoomCode = () => Array.from({ length: 6 }, () => SAFE_CODE_CHARS[Math.floor(Math.random() * SAFE_CODE_CHARS.length)]).join('');

export function formatTimeMs(ms) {
  if (!ms || ms < 0) return '00:00';
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function formatFinishTime(ms) {
  if (!ms || ms <= 0) return 'Belum Finis';
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
}

export function shuffleIndices(n) {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
