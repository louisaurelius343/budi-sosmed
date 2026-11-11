import argparse
from atproto import Client
ENV = r"D:\budi\.openclaw\.env"

def envv():
    d = {}
    for l in open(ENV, encoding="utf-8-sig"):
        l = l.strip()
        if "=" in l and not l.startswith("#"):
            k, v = l.split("=", 1); d[k.strip()] = v.strip().strip('"').strip("'")
    return d

ap = argparse.ArgumentParser()
ap.add_argument("--file", required=True)
ap.add_argument("--image")
ap.add_argument("--alt", default="gambar")
ap.add_argument("--yes", action="store_true")
a = ap.parse_args()

text = open(a.file, encoding="utf-8-sig").read().strip()
if len(text) > 300:
    raise SystemExit("Terlalu panjang: " + str(len(text)) + " karakter (maks 300 di Bluesky).")

if not a.yes:
    print("DRY-RUN (tidak diposting). Isi:\n" + text + "\n[" + str(len(text)) + " karakter]" +
          ("\nGambar: " + a.image if a.image else ""))
    raise SystemExit(0)

e = envv()
c = Client()
c.login(e["BSKY_HANDLE"], e["BSKY_APP_PASSWORD"])
if a.image:
    with open(a.image, "rb") as f:
        post = c.send_image(text=text, image=f.read(), image_alt=a.alt)
else:
    post = c.send_post(text=text)
print("DIPOSTING: https://bsky.app/profile/" + e["BSKY_HANDLE"] + "/post/" + post.uri.split("/")[-1])
