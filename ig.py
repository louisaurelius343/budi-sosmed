"""Posting foto ke Instagram (akun Budi) lewat Instagram Graph API.

Pola sama dengan bsky.py: tanpa --yes hanya DRY-RUN (cek & pratinjau), posting hanya setelah Louis setuju.
  python ig.py --file caption.txt --image foto.png            # dry-run
  python ig.py --file caption.txt --image foto.png --yes      # posting
  python ig.py --file caption.txt --image-url https://...jpg --yes

Alur --yes: konversi ke JPEG -> unggah sementara ke budi-media (Worker) -> buat container -> tunggu
siap -> publish -> hapus file sementara. Melapor ke Kantor AI sebagai "kurir".
.env: IG_TOKEN (atau IG_ACCESS_TOKEN), IG_USER_ID, MEDIA_URL, MEDIA_TOKEN
"""
import argparse, io, json, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ENV = r"D:\budi\.openclaw\.env"
GRAPH = "https://graph.facebook.com/v21.0"
UA = "budi-ig/1.0"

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


def to_jpeg(path):
    """Instagram hanya menerima JPEG, rasio 4:5 s.d. 1.91:1, maks 8 MB. Kembalikan (bytes, info)."""
    from PIL import Image
    im = Image.open(path)
    im = im.convert("RGB")
    w, h = im.size
    r = w / h
    if r < 0.8:      # terlalu tinggi -> potong ke 4:5
        nh = int(w / 0.8); top = (h - nh) // 2; im = im.crop((0, top, w, top + nh))
    elif r > 1.91:   # terlalu lebar -> potong ke 1.91:1
        nw = int(h * 1.91); left = (w - nw) // 2; im = im.crop((left, 0, left + nw, h))
    if max(im.size) > 1440:
        im.thumbnail((1440, 1440))
    for q in (90, 82, 72, 60):
        buf = io.BytesIO(); im.save(buf, "JPEG", quality=q, optimize=True)
        if buf.tell() <= 8 * 1024 * 1024:
            return buf.getvalue(), f"{im.size[0]}x{im.size[1]} JPEG q{q}, {buf.tell() // 1024} KB"
    raise SystemExit("Gambar terlalu besar walau sudah dikompres.")


def cek_video(path):
    """Periksa syarat Reel: MP4 (H.264 + AAC), 3 dtk - 15 mnt, maks 24 MB. Kembalikan (bytes, info)."""
    import subprocess
    if not path.lower().endswith(".mp4"):
        raise SystemExit("Video harus .mp4")
    size = Path(path).stat().st_size
    if size > 24 * 1024 * 1024:
        raise SystemExit(f"Video terlalu besar: {size / 1e6:.1f} MB (maks 24 MB lewat budi-media).")
    p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height:format=duration",
                        "-of", "json", path], capture_output=True, text=True, timeout=60)
    if p.returncode != 0:
        raise SystemExit("Video tidak bisa dibaca ffprobe: " + p.stderr[-200:])
    meta = json.loads(p.stdout)
    v = next((s for s in meta["streams"] if s["codec_type"] == "video"), None)
    au = next((s for s in meta["streams"] if s["codec_type"] == "audio"), None)
    dur = float(meta["format"]["duration"])
    if not v or v["codec_name"] != "h264":
        raise SystemExit("Video harus ber-codec H.264.")
    if not 3 <= dur <= 900:
        raise SystemExit(f"Durasi {dur:.1f} detik di luar batas Reel (3 detik - 15 menit).")
    info = f"{v['width']}x{v['height']} H.264{' + ' + au['codec_name'].upper() if au else ', tanpa audio'}, {dur:.1f} dtk, {size / 1e6:.1f} MB"
    return Path(path).read_bytes(), info


def req(method, url, data=None, headers=None, timeout=60):
    r = urllib.request.Request(url, data=data, method=method, headers={"User-Agent": UA, **(headers or {})})
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            body = resp.read()
            return json.loads(body) if body else {}
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "ignore")
        try:
            msg = json.loads(body).get("error", {})
            msg = msg.get("message", body) if isinstance(msg, dict) else msg
        except ValueError:
            msg = body[:200]
        raise RuntimeError(f"HTTP {e.code}: {msg}") from None


def graph(method, path, token, **params):
    params["access_token"] = token
    q = urllib.parse.urlencode(params)
    if method == "GET":
        return req("GET", f"{GRAPH}/{path}?{q}")
    return req("POST", f"{GRAPH}/{path}", data=q.encode(), headers={"Content-Type": "application/x-www-form-urlencoded"})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", required=True, help="file caption (maks 2200 karakter, maks 30 hashtag)")
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--image", help="file gambar lokal (png/jpg/webp)")
    g.add_argument("--image-url", help="URL publik gambar JPEG")
    g.add_argument("--video", help="file MP4 lokal -> diposting sebagai Reel (9:16, 3 detik - 15 menit, maks 24 MB)")
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()

    caption = open(a.file, encoding="utf-8-sig").read().strip()
    cuplik = " ".join(caption.split())[:60]
    tags = caption.count("#")
    if len(caption) > 2200 or tags > 30:
        kantor("kurir", "error", "Draf Instagram: " + cuplik, room="sosmed", detail=f"{len(caption)} karakter, {tags} hashtag (maks 2200 / 30)")
        raise SystemExit(f"Caption tidak valid: {len(caption)} karakter, {tags} hashtag (maks 2200 / 30).")

    jenis = "Reel" if a.video else "foto"
    if a.video:
        blob, info = cek_video(a.video)
    elif a.image_url:
        blob, info = None, "URL: " + a.image_url
    else:
        blob, info = to_jpeg(a.image)

    if not a.yes:
        print(f"DRY-RUN Instagram {jenis} (tidak diposting).\nCaption:\n" + caption
              + f"\n[{len(caption)} karakter, {tags} hashtag]\nMedia: {info}")
        kantor("kurir", "done", f"Draf Instagram ({jenis}) siap, menunggu persetujuan Louis", detail=cuplik)
        return

    e = envv()
    token, uid = e.get("IG_TOKEN") or e.get("IG_ACCESS_TOKEN"), e.get("IG_USER_ID")
    if not token or not uid:
        raise SystemExit("IG_TOKEN / IG_USER_ID belum ada di .env")
    kantor("kurir", "start", f"Memposting {jenis} ke Instagram: " + cuplik, room="sosmed")
    media_key = media_ext = None
    try:
        if blob is not None:
            base, mtoken = e.get("MEDIA_URL"), e.get("MEDIA_TOKEN")
            if not base or not mtoken:
                raise RuntimeError("MEDIA_URL / MEDIA_TOKEN belum ada di .env (jalankan budi-media\\deploy.ps1)")
            up = req("PUT", base.rstrip("/") + "/upload", data=blob, timeout=180,
                     headers={"Authorization": "Bearer " + mtoken, "Content-Type": "video/mp4" if a.video else "image/jpeg"})
            media_url, media_key, media_ext = up["url"], up["key"], up.get("ext", "jpg")
        else:
            media_url = a.image_url

        if a.video:
            c = graph("POST", f"{uid}/media", token, media_type="REELS", video_url=media_url, caption=caption, share_to_feed="true")
        else:
            c = graph("POST", f"{uid}/media", token, image_url=media_url, caption=caption)
        cid = c["id"]
        for _ in range(120 if a.video else 30):  # foto: beberapa detik; video: Meta perlu mengunduh & memproses
            info_c = graph("GET", cid, token, fields="status_code,status")
            st = info_c.get("status_code")
            if st == "FINISHED":
                break
            if st in ("ERROR", "EXPIRED"):
                raise RuntimeError(f"container {st}: {info_c.get('status', '')}")
            time.sleep(3 if a.video else 2)
        else:
            raise RuntimeError("Instagram belum selesai memproses media (waktu habis)")
        pub = graph("POST", f"{uid}/media_publish", token, creation_id=cid)
        link = graph("GET", pub["id"], token, fields="permalink").get("permalink", "")
    except Exception as ex:
        kantor("kurir", "error", "Memposting ke Instagram: " + cuplik, room="sosmed", detail=str(ex)[:250])
        raise SystemExit("Error Instagram: " + str(ex))
    finally:
        if media_key:  # bersihkan file sementara (kalau gagal, tetap hilang sendiri dalam 1 jam)
            try:
                req("DELETE", f"{e['MEDIA_URL'].rstrip('/')}/m/{media_key}.{media_ext}", headers={"Authorization": "Bearer " + e["MEDIA_TOKEN"]})
            except Exception:
                pass
    kantor("kurir", "done", f"{jenis.capitalize()} terposting di Instagram", detail=link)
    print("DIPOSTING: " + link)


if __name__ == "__main__":
    main()
