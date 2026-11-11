import argparse, json
from atproto import Client, models
ENV = r"D:\budi\.openclaw\.env"
INBOX = r"D:\labs\sosmed\inbox.json"

def envv():
    d = {}
    for l in open(ENV, encoding="utf-8-sig"):
        l = l.strip()
        if "=" in l and not l.startswith("#"):
            k, v = l.split("=", 1); d[k.strip()] = v.strip().strip('"').strip("'")
    return d

ap = argparse.ArgumentParser()
ap.add_argument("--id", required=True); ap.add_argument("--file", required=True)
ap.add_argument("--yes", action="store_true")
a = ap.parse_args()

inbox = json.load(open(INBOX, encoding="utf-8"))
item = next((x for x in inbox if x["id"] == a.id), None)
if item is None: raise SystemExit("ID tak ada di antre. Jalankan cek_mention.py dulu.")

text = open(a.file, encoding="utf-8-sig").read().strip()
if len(text) > 300: raise SystemExit("Terlalu panjang: " + str(len(text)) + " karakter (maks 300).")

if not a.yes:
    print("DRY-RUN balasan untuk [" + item["author"] + "]:\n" + text + "\n[" + str(len(text)) + " karakter]")
    raise SystemExit(0)

e = envv()
c = Client(); c.login(e["BSKY_HANDLE"], e["BSKY_APP_PASSWORD"])
parent = models.ComAtprotoRepoStrongRef.Main(uri=item["id"], cid=item["cid"])
root = models.ComAtprotoRepoStrongRef.Main(uri=item["root_uri"], cid=item["root_cid"])
post = c.send_post(text=text, reply_to=models.AppBskyFeedPost.ReplyRef(parent=parent, root=root))

inbox = [x for x in inbox if x["id"] != a.id]
json.dump(inbox, open(INBOX, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("DIBALAS: https://bsky.app/profile/" + e["BSKY_HANDLE"] + "/post/" + post.uri.split("/")[-1])
