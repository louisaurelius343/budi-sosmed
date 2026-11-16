"""Cek komentar baru di postingan Instagram akun Budi (hanya membaca).

  python ig_komentar.py            # periksa 15 postingan terakhir, catat komentar baru ke antrean
  python ig_komentar.py --semua    # tampilkan juga komentar yang sudah pernah dilihat

Komentar dari akun sendiri dan komentar yang sudah dibalas akun sendiri dilewati.
Antrean: ig-inbox.json (dibalas lewat ig_balas.py). Riwayat: ig-seen.json.
.env: IG_TOKEN (atau IG_ACCESS_TOKEN), IG_USER_ID
"""
import argparse, json, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ENV = r"D:\budi\.openclaw\.env"
GRAPH = "https://graph.facebook.com/v21.0"
HERE = Path(__file__).resolve().parent
INBOX, SEEN = HERE / "ig-inbox.json", HERE / "ig-seen.json"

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


def load(p, default):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return default


def get(path, token, **params):
    params["access_token"] = token
    url = f"{GRAPH}/{path}?{urllib.parse.urlencode(params)}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "budi-ig/1.0"}), timeout=40) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "ignore")
        try:
            msg = json.loads(body)["error"]["message"]
        except Exception:
            msg = body[:200]
        raise RuntimeError(f"HTTP {e.code}: {msg}") from None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--semua", action="store_true")
    a = ap.parse_args()
    e = envv()
    token, uid = e.get("IG_TOKEN") or e.get("IG_ACCESS_TOKEN"), e.get("IG_USER_ID")
    if not token or not uid:
        raise SystemExit("Error: IG_TOKEN / IG_USER_ID belum ada di .env")

    kantor("kurir", "start", "Cek komentar Instagram", room="sosmed")
    try:
        me = get(uid, token, fields="username")["username"]
        media = get(f"{uid}/media", token, fields="id,caption,permalink,comments_count", limit=15).get("data", [])
        seen, inbox = set(load(SEEN, [])), load(INBOX, [])
        antre = {it["id"] for it in inbox}
        baru = 0
        for m in media:
            if not m.get("comments_count"):
                continue
            cs = get(f"{m['id']}/comments", token, fields="id,text,username,timestamp,replies{username}", limit=50).get("data", [])
            for c in cs:
                if c.get("username") == me:
                    seen.add(c["id"]); continue
                dibalas = any(r.get("username") == me for r in (c.get("replies") or {}).get("data", []))
                if dibalas:
                    seen.add(c["id"])
                    inbox = [it for it in inbox if it["id"] != c["id"]]  # sudah dibalas (mis. manual dari HP)
                    continue
                if c["id"] in antre or (c["id"] in seen and not a.semua):
                    continue
                if c["id"] not in antre:
                    inbox.append({"id": c["id"], "author": c.get("username", "?"), "text": c.get("text", ""),
                                  "time": c.get("timestamp"), "post": m.get("permalink"),
                                  "post_caption": " ".join((m.get("caption") or "").split())[:80]})
                    antre.add(c["id"])
                    if c["id"] not in seen:
                        baru += 1
                seen.add(c["id"])
    except Exception as ex:
        kantor("kurir", "error", "Cek komentar Instagram", room="sosmed", detail=str(ex)[:250])
        raise SystemExit("Error Instagram: " + str(ex))

    SEEN.write_text(json.dumps(sorted(seen)), encoding="utf-8")
    INBOX.write_text(json.dumps(inbox, ensure_ascii=False, indent=2), encoding="utf-8")
    kantor("kurir", "done", "Cek komentar Instagram", detail=f"{baru} baru, {len(inbox)} antre belum dibalas")
    print(f"{baru} komentar baru. Antre belum dibalas: {len(inbox)}  ({len(media)} postingan diperiksa)")
    for it in inbox:
        print(f"- [@{it['author']}] {it['text'][:140]}  (id={it['id']})\n    di: {it['post_caption'] or it['post']}")


if __name__ == "__main__":
    main()
