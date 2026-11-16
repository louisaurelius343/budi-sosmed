"""Buat satu klip video AI lewat kie.ai (Kling 3.0, bayar dengan kredit). Tanpa --yes hanya rencana.

  python kie_video.py --saldo                                        # lihat sisa kredit (gratis)
  python kie_video.py --prompt "..." --out klip.mp4                  # rencana saja, TIDAK memakai kredit
  python kie_video.py --prompt "..." --out klip.mp4 --yes            # benar-benar membuat (memakai kredit)
  Opsi: --durasi 5 (3-15), --rasio 9:16, --mode std|pro, --suara

Juga dipakai reel.py lewat fungsi saldo(), perkiraan(), buat_klip().
.env: KIE_API_KEY
Kredit per detik (kie.ai/kling-3-0, 16 Nov 2026; 1 kredit ~ $0,005):
  std 720p: 15,1 tanpa suara / 22,7 dengan suara     pro 1080p: 20,2 tanpa suara / 30,2 dengan suara
Tagihan sebenarnya: field creditsConsumed / kie.ai/logs. Tugas gagal tidak dikenai kredit.
Hasil di server kie.ai dihapus setelah 14 hari, jadi langsung diunduh.
"""
import argparse, json, math, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ENV = r"D:\budi\.openclaw\.env"
API = "https://api.kie.ai"
MODEL = "kling-3.0/video"
KREDIT_PER_DTK = {("std", False): 15.1, ("std", True): 22.7, ("pro", False): 20.2, ("pro", True): 30.2}
MAKS_KREDIT = 200  # pengaman per klip

try:  # Kantor AI (opsional)
    sys.path.insert(0, r"D:\labs\kantor-ai")
    from kantor import event as kantor
except Exception:
    def kantor(*a, **k):
        pass


class KieError(RuntimeError):
    pass


def api_key():
    try:
        for l in open(ENV, encoding="utf-8-sig"):
            l = l.strip()
            if "=" in l and not l.startswith("#"):
                k, v = l.split("=", 1)
                if k.strip().upper() == "KIE_API_KEY":
                    return v.strip().strip('"').strip("'")
    except OSError:
        pass
    return None


def _call(method, path, key, body=None, timeout=60):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "budi-reel/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            d = json.load(r)
    except urllib.error.HTTPError as e:
        raise KieError(f"HTTP {e.code}: {e.read().decode('utf-8', 'ignore')[:200]}") from None
    except (urllib.error.URLError, TimeoutError) as e:
        raise KieError(f"tidak bisa menghubungi kie.ai: {e}") from None
    if d.get("code") != 200:  # kie.ai mengembalikan HTTP 200 dengan kode error di body
        raise KieError(f"kode {d.get('code')}: {d.get('msg')}")
    return d.get("data")


def saldo():
    """Sisa kredit, atau None kalau key tidak ada / kie.ai tidak bisa dihubungi."""
    key = api_key()
    if not key:
        return None
    try:
        return float(_call("GET", "/api/v1/chat/credit", key))
    except (KieError, TypeError, ValueError):
        return None


def durasi_klip(detik):
    """Kling menerima 3-15 detik bulat; dibulatkan ke atas supaya klip tidak perlu diulang."""
    return max(3, min(15, math.ceil(detik)))


def perkiraan(durasi, suara=False, mode="std"):
    per = KREDIT_PER_DTK.get((mode, suara))
    return per * durasi if per else None


def buat_klip(prompt, out, durasi=5, suara=False, mode="std", rasio="9:16"):
    """Buat klip dan unduh ke `out`. Kembalikan kredit terpakai. Gagal -> KieError."""
    key = api_key()
    if not key:
        raise KieError("KIE_API_KEY belum ada di .env")
    kira = perkiraan(durasi, suara, mode)
    if kira is None or kira > MAKS_KREDIT:
        raise KieError(f"perkiraan biaya tidak diketahui atau di atas batas {MAKS_KREDIT} kredit")
    kantor("kurir", "start", f"Membuat klip AI Kling 3.0 ({durasi} dtk)", room="sosmed", detail=f"~{kira:.0f} kredit")
    t0 = time.time()
    try:
        tid = _call("POST", "/api/v1/jobs/createTask", key, {"model": MODEL, "input": {
            "prompt": prompt[:2500], "sound": suara, "duration": str(durasi), "aspect_ratio": rasio,
            "mode": mode, "multi_shots": False}})["taskId"]
        while True:
            d = _call("GET", "/api/v1/jobs/recordInfo?" + urllib.parse.urlencode({"taskId": tid}), key)
            st = d.get("state")
            if st == "success":
                break
            if st == "fail":
                raise KieError(f"tugas gagal: {d.get('failMsg')} (tidak dikenai kredit)")
            if time.time() - t0 > 900:
                raise KieError(f"belum selesai setelah 15 menit (taskId {tid})")
            time.sleep(6)
        url = json.loads(d["resultJson"])["resultUrls"][0]
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "budi-reel/1.0"}), timeout=300) as r:
            Path(out).write_bytes(r.read())
    except KieError as e:
        kantor("kurir", "error", "Membuat klip AI", room="sosmed", detail=str(e)[:250])
        raise
    pakai = d.get("creditsConsumed")
    kantor("kurir", "done", "Klip AI selesai", detail=f"{time.time() - t0:.0f} dtk, {pakai} kredit")
    return pakai


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--saldo", action="store_true")
    ap.add_argument("--prompt")
    ap.add_argument("--out")
    ap.add_argument("--durasi", type=int, default=5, choices=range(3, 16))
    ap.add_argument("--rasio", default="9:16", choices=["9:16", "16:9", "1:1"])
    ap.add_argument("--mode", default="std", choices=["std", "pro"])
    ap.add_argument("--suara", action="store_true", help="audio bawaan model (sekitar +50% kredit)")
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()

    if a.saldo:
        s = saldo()
        print("Sisa kredit kie.ai:", s if s is not None else "tidak diketahui (cek KIE_API_KEY / koneksi)")
        return
    if not a.prompt or not a.out:
        raise SystemExit("Error: --prompt dan --out wajib (atau pakai --saldo).")
    kira = perkiraan(a.durasi, a.suara, a.mode)
    print(f"Model : {MODEL} (mode {a.mode}, {a.durasi} dtk, rasio {a.rasio}, suara {'ya' if a.suara else 'tidak'})\nPrompt: {a.prompt}")
    print("Perkiraan: " + (f"{kira:.1f} kredit (~${kira * 0.005:.2f})" if kira else "tidak diketahui"))
    if not a.yes:
        print("RENCANA SAJA (tidak ada yang dibuat, kredit tidak terpakai). Tambahkan --yes untuk membuat.")
        return
    t0 = time.time()
    try:
        pakai = buat_klip(a.prompt, a.out, a.durasi, a.suara, a.mode, a.rasio)
    except KieError as e:
        raise SystemExit("Error kie.ai: " + str(e))
    print(f"KLIP: {a.out} ({Path(a.out).stat().st_size / 1e6:.1f} MB, dibuat dalam {time.time() - t0:.0f} dtk, kredit terpakai: {pakai})")


if __name__ == "__main__":
    main()
