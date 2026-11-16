"""Buat satu klip video AI lewat fal.ai (bayar per klip). Tanpa --yes hanya menampilkan rencana & perkiraan biaya.

  python fal_video.py --prompt "..." --out klip.mp4                 # rencana saja, TIDAK ada biaya
  python fal_video.py --prompt "..." --out klip.mp4 --yes           # benar-benar membuat (berbayar)
  Opsi: --model <id fal>, --durasi 5, --rasio 9:16, --audio

.env: FAL_KEY
Harga per detik di bawah diambil dari fal.ai/pricing (16 Nov 2026) dan bisa berubah; cek dashboard fal untuk tagihan sebenarnya.
"""
import argparse, json, sys, time, urllib.error, urllib.request
from pathlib import Path

ENV = r"D:\budi\.openclaw\.env"
HARGA = {  # USD per detik video
    "fal-ai/kling-video/v3/pro/text-to-video": 0.14,
}
MAKS_USD = 1.50  # pengaman: tolak permintaan yang perkiraannya di atas ini

try:  # Kantor AI (opsional)
    sys.path.insert(0, r"D:\labs\kantor-ai")
    from kantor import event as kantor
except Exception:
    def kantor(*a, **k):
        pass


def fal_key():
    for l in open(ENV, encoding="utf-8-sig"):
        l = l.strip()
        if "=" in l and not l.startswith("#"):
            k, v = l.split("=", 1)
            if k.strip().upper() == "FAL_KEY":
                return v.strip().strip('"').strip("'")
    raise SystemExit("Error: FAL_KEY belum ada di .env")


def call(method, url, key, body=None, timeout=60):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Key " + key, "Content-Type": "application/json", "User-Agent": "budi-reel/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Error fal.ai HTTP {e.code}: {e.read().decode('utf-8', 'ignore')[:400]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="fal-ai/kling-video/v3/pro/text-to-video")
    ap.add_argument("--durasi", type=int, default=5, choices=range(3, 16))
    ap.add_argument("--rasio", default="9:16", choices=["9:16", "16:9", "1:1"])
    ap.add_argument("--audio", action="store_true", help="minta audio bawaan model (bisa menambah biaya)")
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()

    per_dtk = HARGA.get(a.model)
    kira = per_dtk * a.durasi if per_dtk else None
    print(f"Model : {a.model}\nDurasi: {a.durasi} dtk, rasio {a.rasio}, audio {'ya' if a.audio else 'tidak'}\nPrompt: {a.prompt}")
    print("Perkiraan biaya: " + (f"${kira:.2f} (${per_dtk}/dtk)" if kira else "tidak diketahui untuk model ini"))
    if not a.yes:
        print("RENCANA SAJA (tidak ada yang dibuat, tidak ada biaya). Tambahkan --yes untuk membuat.")
        return
    if kira is None or kira > MAKS_USD:
        raise SystemExit(f"Error: perkiraan biaya tidak diketahui atau di atas batas ${MAKS_USD}. Dibatalkan.")

    key = fal_key()
    kantor("kurir", "start", f"Membuat klip AI ({a.durasi} dtk)", room="sosmed", detail=a.model.split("/")[1] + f", ~${kira:.2f}")
    try:
        job = call("POST", "https://queue.fal.run/" + a.model, key, {
            "prompt": a.prompt, "duration": str(a.durasi), "aspect_ratio": a.rasio, "generate_audio": a.audio})
        t0 = time.time()
        while True:
            st = call("GET", job["status_url"], key)
            if st.get("status") == "COMPLETED":
                break
            if st.get("status") not in ("IN_QUEUE", "IN_PROGRESS"):
                raise SystemExit("Error fal.ai: status " + json.dumps(st)[:300])
            if time.time() - t0 > 900:
                raise SystemExit("Error: belum selesai setelah 15 menit. request_id=" + job.get("request_id", "?"))
            time.sleep(5)
        res = call("GET", job["response_url"], key)
        url = res["video"]["url"]
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "budi-reel/1.0"}), timeout=300) as r:
            Path(a.out).write_bytes(r.read())
    except SystemExit as e:
        kantor("kurir", "error", "Membuat klip AI", room="sosmed", detail=str(e)[:250])
        raise
    dur = time.time() - t0
    kantor("kurir", "done", "Klip AI selesai", detail=f"{dur:.0f} dtk, ~${kira:.2f}")
    print(f"KLIP: {a.out} ({Path(a.out).stat().st_size / 1e6:.1f} MB, dibuat dalam {dur:.0f} dtk, perkiraan biaya ${kira:.2f})")


if __name__ == "__main__":
    main()
