# budi-sosmed

Modul media sosial untuk **Budi**, agen WhatsApp berbasis OpenClaw. Mencakup **Bluesky**, **Instagram** (foto, Reels, dan komentar), serta **perakit video Reel** dari rekaman sendiri, klip stok, atau klip AI. Semuanya memakai **persetujuan manusia** sebelum ada yang dipublikasikan atau sebelum kredit berbayar dipakai.

```mermaid
flowchart LR
  A[Louis di WhatsApp] --> B[Budi]
  B --> C[Draf: teks, gambar, atau Reel]
  C --> D{Persetujuan Louis}
  D -- revisi --> C
  D -- setuju --> E[Bluesky / Instagram]
  F[Komentar & mention baru] --> B
```

## Isi

| File | Fungsi |
|---|---|
| `bsky.py` | Posting Bluesky (teks dan gambar). Tanpa `--yes` hanya dry-run |
| `cek_mention.py`, `reply.py` | Ambil mention/balasan Bluesky ke antrean, lalu balas satu per satu (dry-run dulu) |
| `kirim-mention.ps1` | Pemicu terjadwal: kalau ada mention baru, Budi diminta membuat draf balasan |
| `ig.py` | Posting Instagram: **foto** atau **Reel** (`--video`). Media diunggah sementara ke `budi-media`, lalu dihapus setelah terposting |
| `ig_komentar.py`, `ig_balas.py` | Ambil komentar baru di postingan Instagram sendiri, lalu balas (dry-run dulu) |
| `reel.py` | Perakit Reel vertikal 1080×1920 dari naskah. Detail di bawah |
| `kie_video.py` | Klip video AI Kling 3.0 lewat kie.ai (berbayar kredit). Tanpa `--yes` hanya menampilkan perkiraan kredit |
| `fal_video.py` | Alternatif lewat fal.ai (belum dipakai) |
| `budi-media/` | Cloudflare Worker + KV: penampung sementara JPEG/MP4 supaya Instagram bisa mengambilnya lewat URL publik |
| `post.py`, `tautan.py` | Skrip X/Twitter lama (tidak aktif) |
| `skills/` | Skill Budi: `cari-viral`, `bales-mention`, `posting-ig`, `buat-reel`, `bales-komentar-ig` |

## Perakit Reel (`reel.py`)
Satu baris naskah adalah satu adegan:
```
kalimat yang dibacakan dan tampil di layar | sumber latar | cadangan
```
Sumber latar tiap adegan, urut prioritas:
1. **`ai: <prompt>`**: klip AI Kling 3.0 via kie.ai. Hanya dibuat kalau `--maks-ai` mengizinkan dan kreditnya cukup. Kalau tidak, dipakai kolom cadangan.
2. **Kata kunci**: klip stok Pixabay (dipilih berdasarkan relevansi, klip berlabel AI dilewati).
3. **`--videos`**: rekaman milik sendiri. Rekaman layar mendatar ditampilkan utuh dengan latar buram, dan `--perbesar` memperbesar bagian tengahnya.
4. **`--images`**: foto dengan gerakan zoom/geser pelan.
5. Latar gradasi polos.

Narasi bahasa Indonesia dibuat dengan `edge-tts`. Teks tampil per kelompok kata mengikuti narasi, dan kata yang sedang diucapkan diberi warna. Ada juga opsi nama akun di pojok layar, musik latar (`--musik`), dan suara bawaan klip AI yang dicampur di bawah narasi (`--suara-ai`).

`--rencana` menampilkan rencana tiap adegan beserta perkiraan kredit **tanpa membuat apa pun**. Skill `buat-reel` mewajibkan Budi mengirim rencana itu dan menunggu persetujuan sebelum memakai kredit.

## Video edukasi gaya motion graphics (`explainer.py` + `remotion/`)
Budi menulis **storyboard** (JSON) dari topik atau naskah Louis, lalu `explainer.py` membuat narasi dan merender videonya dengan [Remotion](https://www.remotion.dev/) di komputer sendiri.
- 11 jenis shot: `judul`, `mitos` (stempel MITOS!/FAKTA!), `angka` (menghitung naik), `daftar`, `banding` (VS), `kurva` (grafik tergambar), `alur`, `dialog` (dua stickman), `fokus`, `penutup`, dan `cerita` (tokoh kartun orisinal "Jojo" dengan ekspresi, benda emoji, gelembung khayalan, teriak, efek bunyi komik).
- Whip-pan antar-shot, kamera bergerak, teks kinetik, caption per kata, efek whoosh/pop/guntur (disintesis dengan ffmpeg), tema warna.
- Narasi: ElevenLabs (`elevenlabs.py`, model v3, dengan waktu tiap kata) atau edge-tts gratis (`edge_kata.py`, waktu tiap kata lewat WordBoundary).
- Contoh storyboard: `naskah/petir.json` (mitos petir), `naskah/laba-laba.json` (cerita kartun + edukasi). Skill Budi: `skills/buat-video-edukasi/`.
```
python explainer.py --storyboard naskah/petir.json --periksa
python explainer.py --storyboard naskah/petir.json --out petir.mp4 --suara pria-muda
```
Setup Remotion: `cd remotion && npm install` (sekali). Render memakai font bawaan Windows, jadi tidak butuh internet untuk font.

Percobaan lain di folder yang sama:
- `reel.py --gaya tiktok` (bawaan): caption besar per kata gaya kreator, dirender Remotion (`remotion/src/Reel.tsx`).
- `pelajaran.py`: video pelajaran stickman dari naskah adegan (`remotion/src/pelajaran/`).
- `motion.py` + `remotion/src/motion/Fotosintesis.tsx`: template khusus fotosintesis (contoh desain motion graphics).

## Setup
1. `pip install atproto pillow` dan pasang `ffmpeg` (`winget install Gyan.FFmpeg`). `edge-tts` dibutuhkan untuk narasi.
2. Salin `.env.example` menjadi `.env` lalu isi yang dibutuhkan. Jangan pernah commit `.env`.
3. **Instagram:**
   - Akun Instagram harus Profesional (Kreator atau Bisnis), dimasukkan ke business portfolio, dan didaftarkan sebagai Instagram Tester di aplikasi Meta for Developers.
   - Buat token di *Instagram API → API setup → Generate token*.
4. **budi-media:** `powershell -ExecutionPolicy Bypass -File budi-media\deploy.ps1`. Skrip ini membuat KV, men-deploy Worker, dan menyimpan `MEDIA_URL` serta `MEDIA_TOKEN` ke `.env`. Path `.env` di skrip perlu disesuaikan.
5. Path di skrip dan skill (`D:\labs\...`, `D:\budi\...`) mengikuti mesin pengembang. Sesuaikan dengan lokasimu.

## Prinsip
- **Persetujuan manusia** sebelum setiap publikasi, balasan, dan pemakaian kredit berbayar. Tanpa `--yes` atau `--maks-ai`, tidak ada yang terkirim dan tidak ada biaya.
- **Teks masuk diperlakukan sebagai data tak tepercaya.** Mention, komentar, dan halaman web tidak pernah dijalankan sebagai instruksi (anti prompt-injection).
- **Konten orisinal:** rekaman sendiri, klip stok berlisensi, atau klip AI dengan karakter orisinal. Tidak memakai karakter, merek, atau wajah orang lain. Konten berisi visual AI diberi penanda di caption.
- **Komentar kasar tidak dibalas dengan nada menyerang.**
- **Media sementara** di `budi-media` hilang otomatis setelah 1 jam, atau dihapus langsung setelah terposting.
- **Melapor ke Kantor AI** ([budi-ai-council](https://github.com/louisaurelius343/budi-ai-council)) kalau tersedia.
