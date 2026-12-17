# 🚣 Lomba Perahu Naga — Bahasa Jawa

Game edukasi multiplayer real-time untuk pembelajaran **Bahasa Jawa** (Basa Krama Inggil, Aksara Jawa, Tembang Macapat, Pewayangan, dan Paribasan).

## Struktur Folder
- `index.html` — Menu utama (pilih Guru/Host atau Siswa/Player)
- `host.html` — Layar proyektor & kontrol Guru
- `player.html` — Layar HP/Laptop Siswa
- `css/` — Gaya terpisah (`base.css`, `host.css`, `player.css`)
- `js/` — Modul JavaScript (`config.js`, `network.js`, `audio.js`, `host.js`, `player.js`)
- `data/questions.json` — Bank 20 soal Bahasa Jawa default

## Cara Upload ke GitHub Pages
1. Ekstrak seluruh isi ZIP ini ke repository GitHub kamu (pastikan `index.html` berada di folder utama/root).
2. Buka **Settings → Pages → Build and deployment**.
3. Pilih branch **`main`** dan folder **`/ (root)`**, lalu klik **Save**.
4. Tunggu 1–2 menit, lalu buka link GitHub Pages kamu:
   - Menu Utama: `https://username.github.io/nama-repo/`
   - Guru (Host): `https://username.github.io/nama-repo/host.html`
   - Siswa (Player): `https://username.github.io/nama-repo/player.html`
