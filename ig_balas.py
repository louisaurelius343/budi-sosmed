"""Balas satu komentar Instagram dari antrean (ig-inbox.json). Tanpa --yes hanya DRY-RUN.

  python ig_balas.py --id <id komentar> --file balasan.txt          # dry-run
  python ig_balas.py --id <id komentar> --file balasan.txt --yes    # kirim balasan
"""
import argparse, json, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ENV = r"D:\budi\.openclaw\.env"
GRAPH = "https://graph.facebook.com/v21.0"
INBOX = Path(__file__).resolve().parent / "ig-inbox.json"

try:  # Kantor AI (opsional)
    sys.path.insert(0, r"D:\labs\kantor-ai")
    from kantor import event as kantor
except Exception:
    def kantor(*a, **k):
        pass


def envv():
    d = {}
    for l in open(ENV, encoding="utf-8-sig"):
        l = l.strip()
        if "=" in l and not l.startswith("#"):
            k, v = l.split("=", 1); d[k.strip()] = v.strip().strip('"').strip("'")
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True)
    ap.add_argument("--file", required=True)
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()

    inbox = json.loads(INBOX.read_text(encoding="utf-8")) if INBOX.exists() else []
    item = next((x for x in inbox if x["id"] == a.id), None)
    if item is None:
        kantor("kurir", "error", "Balas komentar Instagram", room="sosmed", detail="ID tidak ada di antrean")
        raise SystemExit("ID tak ada di antrean. Jalankan ig_komentar.py dulu.")
    text = open(a.file, encoding="utf-8-sig").read().strip()
    siapa = "@" + item["author"]
    if not text or len(text) > 2200:
        raise SystemExit(f"Balasan kosong atau terlalu panjang ({len(text)} karakter, maks 2200).")

    if not a.yes:
        print(f"DRY-RUN balasan Instagram untuk [{siapa}] (komentar: {item['text'][:100]}):\n{text}\n[{len(text)} karakter]")
        kantor("kurir", "done", f"Draf balasan IG untuk {siapa} menunggu persetujuan", detail=" ".join(text.split())[:60])
        return

    e = envv()
    token = e.get("IG_TOKEN") or e.get("IG_ACCESS_TOKEN")
    kantor("kurir", "start", f"Membalas komentar IG {siapa}", room="sosmed")
    try:
        data = urllib.parse.urlencode({"message": text, "access_token": token}).encode()
        req = urllib.request.Request(f"{GRAPH}/{a.id}/replies", data=data, method="POST", headers={"User-Agent": "budi-ig/1.0"})
        with urllib.request.urlopen(req, timeout=40) as r:
            rid = json.load(r).get("id")
    except urllib.error.HTTPError as ex:
        body = ex.read().decode("utf-8", "ignore")
        try:
            msg = json.loads(body)["error"]["message"]
        except Exception:
            msg = body[:200]
        kantor("kurir", "error", f"Membalas komentar IG {siapa}", room="sosmed", detail=f"HTTP {ex.code}: {msg}"[:250])
        raise SystemExit(f"Error Instagram: HTTP {ex.code}: {msg}")

    inbox = [x for x in inbox if x["id"] != a.id]
    INBOX.write_text(json.dumps(inbox, ensure_ascii=False, indent=2), encoding="utf-8")
    kantor("kurir", "done", f"Membalas komentar IG {siapa}", detail=item.get("post") or "")
    print(f"DIBALAS: komentar {siapa} di {item.get('post', '')} (id balasan {rid})")


if __name__ == "__main__":
    main()
