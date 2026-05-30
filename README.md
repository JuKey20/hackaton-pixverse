# FilmVerse — Interactive Web Series Prototype

FilmVerse adalah prototype “choose your own adventure” player di browser untuk web series thriller. Aplikasi ini berjalan di frontend (single-file HTML) dan bisa memakai video MP4 lokal. Opsional: kamu bisa generate clip 1–15 detik lewat PixVerse CLI dari dalam UI (melalui service lokal).

## Fitur

- Player branching berbasis graph (root → branch A / branch B)
- State machine: INIT_LOAD → MAIN_PLAYING → CHOICE_SCREEN → BRANCH_ROUTING → END_STATE
- Preloading sederhana untuk mengurangi jeda saat branching
- Story progress map + Remix mode (side-by-side)
- Community vote widget (Firebase opsional, ada mock fallback)
- PixVerse Generator (opsional) untuk membuat clip dari prompt dan attach ke node/segmen
- Persist demo state ke `localStorage` + tombol Reset Demo

## Struktur File

- `index.html` — seluruh UI + logic FilmVerse
- `assets/` — tempat video default
- `assets/generated/` — output hasil generate/download PixVerse (di-ignore oleh git)
- `filmverse-service/` — service lokal untuk menjalankan PixVerse CLI
- `README_PIXVERSE_SETUP.md` — setup detail PixVerse CLI + service lokal

## Quick Start (Tanpa PixVerse)

1) Siapkan 3 file MP4 dan taruh di folder `assets/`:

- `assets/cold_open_1st.mp4`
- `assets/cold_open_2nd.mp4`
- `assets/open_code_20s.mp4`
- `assets/shut_laptop_20s.mp4`

2) Jalankan lewat web server lokal (contoh Laragon) dan buka di browser:

- `http://pixverse-hackathon-project.test/` (atau vhost kamu)

## Quick Start (Dengan PixVerse Generator)

Persyaratan:
- Node.js 20+
- PixVerse account + subscription/credits

Langkah:

1) Install PixVerse CLI:

```bash
npm install -g pixverse
```

2) Login OAuth:

```bash
pixverse auth login
pixverse auth status --json
```

3) Jalankan service lokal:

```bash
cd filmverse-service
npm run start
```

4) Buka FilmVerse (Laragon), lalu gunakan panel **PIXVERSE GENERATOR**:

- Pilih `Node` (root/branch A/branch B)
- `Replace` untuk mengganti segmen tertentu, `Append` untuk menambah segmen baru
- Klik **Attach & Play** agar langsung diputar setelah selesai generate

Catatan:
- Karena PixVerse max 15 detik/clip, FilmVerse memakai “segment playlist” per node.
- Hasil generate disimpan otomatis ke `assets/generated/<nodeId>/seg-*.mp4` dan akan dipakai ulang setelah refresh (karena state tersimpan di `localStorage`).

## Reset Demo

Tombol **Reset Demo** akan:
- Menghapus FilmVerse state di `localStorage` (termasuk mock votes)
- Mengembalikan playlist node ke default bawaan

File MP4 di `assets/generated/` tidak dihapus dari disk (hanya tidak dipakai lagi sampai kamu attach ulang).

## Firebase Voting (Opsional)

Jika ingin voting realtime:
- Isi konfigurasi Firebase di browser dengan `window.FILMVERSE_FIREBASE_CONFIG`.
- Jika tidak diisi, widget akan berjalan dalam mock mode.

## Troubleshooting

- `spawn EINVAL` / service tidak bisa menjalankan PixVerse CLI:
  - Pastikan PixVerse CLI terinstall, dan coba `pixverse --version`.
  - Pastikan kamu sudah `pixverse auth login`.
  - Restart service `filmverse-service`.
- Video hasil generate tidak tampil:
  - Untuk pertama kali, pakai `Mode = Replace` dan pilih `Segment 1`.
  - Pastikan file MP4 bisa dibuka langsung lewat URL: `http://<vhost>/assets/generated/...mp4`.
