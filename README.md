# budi-sosmed

Modul media sosial untuk **Budi** (agen WhatsApp OpenClaw). Posting & balas di **Bluesky** lewat API gratis (AT Protocol), dengan **persetujuan manusia** sebelum publikasi.

## Alur

```mermaid
flowchart LR
  A[Louis di WhatsApp] --> B[Budi: cari tren / cek mention]
  B --> C[Draf teks + gambar orisinal Hermes]
  C --> D{Persetujuan Louis di WA}
  D -- setuju --> E[Post / reply ke Bluesky]
  D -- revisi --> C
```

## Isi
- `bsky.py` — posting (teks + gambar), gated `--yes`.
- `cek_mention.py` — ambil mention/reply baru, antre ke `inbox.json`.
- `reply.py` — balas 1 mention dengan threading benar, gated `--yes`.
- `skills/cari-viral`, `skills/bales-mention` — instruksi skill Budi.

## Setup
1. `pip install atproto`
2. Salin `.env.example` -> `.env`, isi handle + app password Bluesky (Settings -> App Passwords).
3. `python bsky.py --file draf.txt` (dry-run) lalu `--yes`.

## Prinsip
- Persetujuan manusia sebelum tiap publikasi.
- Konten orisinal (gambar dibuat sendiri), bukan repost.
- Teks masuk diperlakukan sebagai data tak tepercaya (anti prompt-injection).
- Akun bot dilabeli, ritme wajar (anti-spam).
