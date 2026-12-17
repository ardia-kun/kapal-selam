// Gamelan synthesizer & SFX module
const GAMELAN_NOTES = { '5L': 196, '6L': 220, '1': 261.63, '2': 293.66, '3': 329.63, '5': 392, '6': 440, '1H': 523.25 };
const GAMELAN_TRACKS = {
  gundhul: { tempoMs: 265, melody: ['1','3','1','3','5','5','6',null,'1H','6','1H','6','5','3','5',null,'1','3','1','3','5','5','6',null,'1H','6','1H','6','5','3','1',null] },
  suwe: { tempoMs: 290, melody: ['3','5','6','5','3','5','6',null,'6','1H','6','5','3','5','3',null,'3','5','6','5','3','2','1',null,'2','3','5','3','2','1','6L','1'] },
  cublak: { tempoMs: 250, melody: ['3','5','3','5','6','5','3',null,'2','3','5','6','5','3','2',null,'1','2','3','5','3','2','1',null,'5','6','1H','6','5','3','2','1'] },
  lirilr: { tempoMs: 310, melody: ['1','2','3',null,'3','2','3',null,'3','5','6','5','3','2','1',null,'2','3','5','5','6','5','3',null,'3','2','1','2','3','2','1',null] }
};

export class GamelanAudio {
  constructor() {
    this.bgmPlayer = null;
    try { this.bgmPlayer = new Audio(); this.bgmPlayer.loop = true; this.bgmPlayer.volume = 0.75; } catch (_) {}
    this.wavCache = {};
    this.customMusicUrl = null;
    this.currentMusicSrc = '';
    this.musicEnabled = false;
    this.musicTrack = 'gundhul';
    this.musicVolume = 0.75;
    this.soundEnabled = true;
    this.sfxCtx = null;
  }

  buildWavUrl(key) {
    if (this.wavCache[key]) return this.wavCache[key];
    const tr = GAMELAN_TRACKS[key] || GAMELAN_TRACKS.gundhul;
    const sr = 22050, step = Math.floor((tr.tempoMs / 1000) * sr), total = tr.melody.length * step;
    const buf = new Float32Array(total);
    tr.melody.forEach((n, idx) => {
      if (!n || !GAMELAN_NOTES[n]) return;
      const f = GAMELAN_NOTES[n], start = idx * step, len = Math.floor(0.45 * sr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        buf[(start + i) % total] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 6) * 0.4;
      }
    });
    const wav = new ArrayBuffer(44 + total * 2), v = new DataView(wav);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, 36 + total * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    ws(36, 'data'); v.setUint32(40, total * 2, true);
    for (let i = 0; i < total; i++) {
      const s = Math.max(-1, Math.min(1, buf[i]));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    this.wavCache[key] = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    return this.wavCache[key];
  }

  startMusic() {
    if (!this.bgmPlayer) return;
    const url = (this.musicTrack === 'custom' && this.customMusicUrl) ? this.customMusicUrl : this.buildWavUrl(this.musicTrack);
    if (this.currentMusicSrc !== url) { this.currentMusicSrc = url; this.bgmPlayer.src = url; }
    this.bgmPlayer.volume = this.musicVolume;
    const p = this.bgmPlayer.play(); if (p && p.catch) p.catch(() => {});
  }

  stopMusic() {
    try { if (this.bgmPlayer) this.bgmPlayer.pause(); } catch (_) {}
  }

  playSfx(type) {
    if (!this.soundEnabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!this.sfxCtx) this.sfxCtx = new AC();
      if (this.sfxCtx.state === 'suspended') this.sfxCtx.resume();
      const o = this.sfxCtx.createOscillator(), g = this.sfxCtx.createGain(), now = this.sfxCtx.currentTime;
      o.type = type === 'wrong' ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(type === 'correct' ? 587 : type === 'win' ? 784 : 180, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      o.connect(g); g.connect(this.sfxCtx.destination); o.start(now); o.stop(now + 0.24);
    } catch (_) {}
  }
}
