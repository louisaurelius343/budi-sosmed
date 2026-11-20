"""Rakit Reel vertikal (1080x1920) dari naskah. Gratis, dirakit lokal.

Tiap baris naskah = satu adegan. Format baris:
    Kalimat yang dibacakan dan tampil di layar | sumber latar (opsional) | cadangan (opsional)

Sumber latar tiap adegan (urut prioritas):
  0. 'ai: <prompt bahasa Inggris>' -> klip video AI (Kling 3.0 via kie.ai, BERBAYAR kredit). Hanya dibuat kalau
                    --maks-ai mengizinkan dan kreditnya cukup; kalau tidak, dipakai kolom cadangan (kata kunci Pixabay).
                    --rencana menampilkan rencana + perkiraan kredit tanpa membuat apa pun.
  1. kata kunci  -> klip video stok dari Pixabay (butuh PIXABAY_API_KEY di .env)
  2. --videos    -> video milik sendiri (rekaman layar/HP). Dipakai bersambung untuk adegan tanpa kata kunci,
                    atau pilih file tertentu dengan '| video:2'. Video mendatar ditampilkan utuh dengan latar
                    buram (perbesar bagian tengah dengan --perbesar 1.6); video vertikal dipotong penuh.
  3. --images    -> gambar diam yang digerakkan pelan (dipakai bergiliran)
  4. tanpa semuanya -> latar gradasi polos

  python reel.py --naskah naskah.txt --out reel.mp4
  python reel.py --naskah naskah.txt --out reel.mp4 --images a.jpg b.jpg --suara pria --akun "@namaakun"
  python reel.py --naskah naskah.txt --out reel.mp4 --musik lagu.mp3 --tanpa-suara

Teks muncul per kelompok kata mengikuti narasi, kata yang sedang diucapkan diberi warna.
Batas: 2-8 baris, tiap kalimat maks 140 karakter. Hasil biasanya 15-40 detik, < 24 MB.

Narasi: ElevenLabs (suara natural + waktu tiap kata, butuh ELEVENLABS_API_KEY) bila tersedia, kalau gagal/kuota habis
otomatis kembali ke edge-tts. Pilih manual dengan --mesin-suara elevenlabs|edge.
Gaya teks: --gaya tiktok (bawaan; caption besar per 1-3 kata dengan kata aktif disorot, dirender Remotion di folder
remotion/) atau --gaya klasik (teks digambar langsung, tanpa Remotion). --judul menambah kalimat pembuka di atas.
"""
import argparse, glob, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1080, 1920, 24
JEDA = 0.35          # jeda setelah tiap kalimat (detik)
TRANSISI = 8         # frame crossfade antar-adegan
KATA_PER_LAYAR = 4
FONT = r"C:\Windows\Fonts\segoeuib.ttf"
SUARA = {"wanita": "id-ID-GadisNeural", "pria": "id-ID-ArdiNeural"}   # edge-tts
SUARA_EL = ["wanita", "pria", "pria-muda", "pria-2", "pria-3"]            # ElevenLabs (lihat elevenlabs.py)
REMOTION = Path(__file__).resolve().parent / "remotion"
ENV = r"D:\budi\.openclaw\.env"
CACHE = Path(__file__).resolve().parent / "klip-cache"
AKSEN = (255, 176, 92, 255)
PUTIH = (255, 252, 245, 255)

try:  # Kantor AI (opsional)
    sys.path.insert(0, r"D:\labs\kantor-ai")
    from kantor import tugas
except Exception:
    from contextlib import nullcontext

    def tugas(*a, **k):
        return nullcontext()


def gagal(msg):
    raise SystemExit("Error: " + msg)


def run(cmd, **kw):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120, **kw)
    except subprocess.TimeoutExpired:
        gagal(f"{Path(cmd[0]).name} tidak selesai dalam 120 detik.")
    if p.returncode != 0:
        gagal(f"{Path(cmd[0]).name} gagal: {(p.stderr or p.stdout)[-400:]}")
    return p.stdout


def envv():
    d = {}
    try:
        for l in open(ENV, encoding="utf-8-sig"):
            l = l.strip()
            if "=" in l and not l.startswith("#"):
                k, v = l.split("=", 1); d[k.strip().upper()] = v.strip().strip('"').strip("'")
    except OSError:
        pass
    return d


def edge_tts_exe():
    env = os.environ.get("EDGE_TTS")
    if env and os.path.exists(env):
        return env
    hits = glob.glob(r"D:\hermes\data\installs\**\edge-tts.exe", recursive=True)
    if not hits:
        gagal("edge-tts.exe tidak ditemukan (set variabel EDGE_TTS atau pakai --tanpa-suara).")
    return hits[0]


def edge_python(exe):
    """python.exe di instalasi edge-tts yang sama (punya library edge_tts untuk waktu per kata)."""
    py = Path(exe).with_name("python.exe")
    return str(py) if py.exists() else None


def edge_dengan_kata(exe, suara, teks_file, out):
    """edge-tts + waktu per kata (WordBoundary). Kembalikan daftar kata, atau None kalau hanya audio yang berhasil."""
    py = edge_python(exe)
    if py:
        try:
            p = subprocess.run([py, str(Path(__file__).resolve().parent / "edge_kata.py"), suara, str(teks_file), str(out)],
                               capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)
            if p.returncode == 0:
                return json.loads(p.stdout)
        except Exception:  # noqa: BLE001
            pass
    run([exe, "--voice", suara, "--file", str(teks_file), "--write-media", str(out)])
    return None


def durasi(path):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]).strip())


# ---------- klip stok Pixabay ----------

def cari_klip(kata, min_dur, key, terpakai):
    """Cari klip yang cocok; kembalikan path file lokal (di-cache) atau None."""
    for lang in ("id", "en"):
        q = urllib.parse.urlencode({"key": key, "q": kata[:100], "lang": lang, "per_page": 20, "safesearch": "true"})
        try:
            with urllib.request.urlopen(urllib.request.Request("https://pixabay.com/api/videos/?" + q,
                                                               headers={"User-Agent": "budi-reel/1.0"}), timeout=30) as r:
                hits = json.load(r).get("hits", [])
        except Exception as e:  # noqa: BLE001
            print(f"  ! pencarian klip '{kata}' gagal: {e}")
            return None
        # buang yang sudah dipakai dan klip buatan AI (sering aneh/tidak relevan)
        hits = [(rank, h) for rank, h in enumerate(hits)
                if h["id"] not in terpakai and not any(t.strip().lower().startswith("ai") for t in h.get("tags", "").split(","))]
        if hits:
            break
    if not hits:
        return None

    def nilai(item):
        # Urutan Pixabay (relevansi) adalah pertimbangan utama. Potret dan durasi cukup hanya bonus kecil,
        # supaya klip yang relevan tidak dikalahkan klip potret yang tidak nyambung.
        rank, h = item
        v = h["videos"]["small"]
        return -rank + (3 if v["height"] > v["width"] else 0) + (2 if h["duration"] >= min_dur else 0)

    _, h = max(hits, key=nilai)
    terpakai.add(h["id"])
    # rendisi terkecil yang tingginya >= 1080 (supaya potongan 9:16 tidak terlalu pecah)
    pilihan = sorted((v for v in h["videos"].values() if v.get("url")), key=lambda v: v["height"])
    v = next((x for x in pilihan if x["height"] >= 1080), pilihan[-1])
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"{h['id']}_{v['height']}.mp4"
    if not path.exists():
        req = urllib.request.Request(v["url"], headers={"User-Agent": "budi-reel/1.0"})
        with urllib.request.urlopen(req, timeout=120) as r, open(path, "wb") as f:
            while chunk := r.read(1 << 16):
                f.write(chunk)
    print(f"  klip '{kata}': pixabay #{h['id']} ({h['duration']} dtk, {v['width']}x{v['height']}) tag: {h.get('tags', '')[:70]}")
    return path


def ukuran_video(path):
    out = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
               "-of", "csv=p=0", str(path)]).strip().split(",")
    return int(out[0]), int(out[1])


class LatarKlip:
    """Frame dari klip video, diulang kalau lebih pendek dari adegan.
    mode 'potong': dipotong tengah ke 9:16 (untuk klip yang sudah vertikal / klip stok).
    mode 'muat'  : video utuh di tengah dengan latar buram (untuk rekaman layar mendatar, supaya isinya tidak terpotong).
    mulai        : detik awal di dalam file (rekaman panjang dipakai bersambung antar-adegan)."""

    def __init__(self, path, n, mode="potong", mulai=0.0, perbesar=1.0):
        if mode == "muat":
            # perbesar > 1: video dilebarkan melebihi layar lalu dipotong tengahnya, supaya isi rekaman layar terbaca di HP
            lebar = int(W * perbesar) // 2 * 2
            vf = (f"split[a][b];[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=24:4,eq=brightness=-0.12[bg];"
                  f"[b]scale={lebar}:-2,crop={W}:ih[fg];[bg][fg]overlay=(W-w)/2:(H-h)*0.42,fps={FPS}")
        else:
            vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS}"
        cmd = ["ffmpeg", "-loglevel", "error", "-nostats", "-stream_loop", "-1"]
        if mulai > 0:
            cmd += ["-ss", f"{mulai:.2f}"]
        cmd += ["-i", str(path), "-an", "-vf", vf, "-frames:v", str(n), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
        self.p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.last = None

    def frame(self, i, n):
        buf = self.p.stdout.read(W * H * 3)
        if len(buf) == W * H * 3:
            self.last = Image.frombytes("RGB", (W, H), buf)
        elif self.last is None:
            self.last = Image.new("RGB", (W, H), (30, 22, 16))
        return self.last.copy()

    def tutup(self):
        self.p.kill()
        self.p.wait()


class LatarGambar:
    """Gambar diam dengan zoom/geser pelan."""

    def __init__(self, path, arah):
        if path:
            im = Image.open(path).convert("RGB")
        else:  # gradasi polos
            im = Image.new("RGB", (W, H))
            d = ImageDraw.Draw(im)
            a, b = [((184, 97, 47), (48, 30, 20)), ((92, 112, 72), (28, 40, 26)), ((70, 92, 140), (20, 26, 52))][arah % 3]
            for y in range(H):
                t = y / H
                d.line([(0, y), (W, y)], fill=tuple(int(a[k] * (1 - t) + b[k] * t) for k in range(3)))
        bw, bh = int(W * 1.12), int(H * 1.12)
        r = max(bw / im.width, bh / im.height)
        im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
        x, y = (im.width - bw) // 2, (im.height - bh) // 2
        self.bg, self.arah = im.crop((x, y, x + bw, y + bh)), arah

    def frame(self, i, n):
        t = i / max(1, n - 1)
        z = 1.0 + 0.10 * (t if self.arah % 2 == 0 else 1 - t)
        cw, ch = self.bg.width / z, self.bg.height / z
        px = (0.5 + 0.35 * (t - 0.5) * (1 if self.arah % 4 < 2 else -1)) * (self.bg.width - cw)
        py = (0.5 + 0.25 * (t - 0.5) * (1 if self.arah % 3 == 0 else -1)) * (self.bg.height - ch)
        return self.bg.crop((round(px), round(py), round(px + cw), round(py + ch))).resize((W, H), Image.BILINEAR)

    def tutup(self):
        pass


# ---------- teks ----------

class Teks:
    """Lapisan teks per kelompok kata; kata yang sedang diucapkan diberi warna aksen."""

    def __init__(self, kalimat, dur_bicara, akun, waktu=None):
        self.kata = kalimat.split()
        self.font = ImageFont.truetype(FONT, 78)
        self.akun = akun
        self.cache = {}
        # perkiraan waktu tiap kata: sebanding panjang hurufnya
        bobot = [len(k) + 2 for k in self.kata]
        total, t, self.mulai = sum(bobot), 0.0, []
        for b in bobot:
            self.mulai.append(t)
            t += dur_bicara * b / total
        if waktu and len(waktu) == len(self.kata):  # waktu kata dari ElevenLabs: tepat mengikuti suara
            self.mulai = [w["mulai"] for w in waktu]
        self.gelap = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        g = ImageDraw.Draw(self.gelap)
        for y in range(int(H * 0.45), H):  # gradasi gelap di bawah agar teks terbaca di atas video apa pun
            a = int(150 * ((y - H * 0.45) / (H * 0.55)) ** 1.4)
            g.line([(0, y), (W, y)], fill=(0, 0, 0, a))
        if akun:
            f2 = ImageFont.truetype(FONT, 38)
            g.text((W - 40 - g.textlength(akun, font=f2), 70), akun, font=f2, fill=(255, 255, 255, 210),
                   stroke_width=3, stroke_fill=(0, 0, 0, 160))

    def lapisan(self, t):
        idx = max(i for i, m in enumerate(self.mulai) if m <= t) if t >= 0 else 0
        if idx in self.cache:
            return self.cache[idx]
        awal = idx // KATA_PER_LAYAR * KATA_PER_LAYAR
        grup = self.kata[awal:awal + KATA_PER_LAYAR]
        lay = self.gelap.copy()
        d = ImageDraw.Draw(lay)
        # susun jadi baris (maks ~900 px)
        baris, cur, lebar = [], [], 0
        spasi = d.textlength(" ", font=self.font)
        for n, k in enumerate(grup):
            wk = d.textlength(k, font=self.font)
            if cur and lebar + spasi + wk > 900:
                baris.append(cur); cur, lebar = [], 0
            cur.append((awal + n, k, wk)); lebar += (spasi if len(cur) > 1 else 0) + wk
        if cur:
            baris.append(cur)
        y = H * 0.70 - len(baris) * 50
        for row in baris:
            total = sum(w for _, _, w in row) + spasi * (len(row) - 1)
            x = (W - total) / 2
            for i, k, wk in row:
                d.text((x, y), k, font=self.font, fill=AKSEN if i == idx else PUTIH, stroke_width=6, stroke_fill=(0, 0, 0, 230))
                x += wk + spasi
            y += 100
        self.cache[idx] = lay
        return lay


def render_remotion(latar, out, props):
    """Render template remotion/src/Reel.tsx: video latar + caption gaya TikTok."""
    if not (REMOTION / "node_modules").exists():
        gagal("Remotion belum terpasang: jalankan 'npm install' di folder remotion (atau pakai --gaya klasik).")
    job = REMOTION / "public" / f"job-{os.getpid()}-{int(time.time())}"
    job.mkdir(parents=True, exist_ok=True)
    try:
        shutil.copy(latar, job / "latar.mp4")
        props = {**props, "latar": f"{job.name}/latar.mp4"}
        (job / "props.json").write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
        print("  merender caption gaya TikTok dengan Remotion (1-3 menit)...")
        cmd = ["npx.cmd" if os.name == "nt" else "npx", "remotion", "render", "src/index.ts", "Reel", str(Path(out).resolve()),
               f"--props={job / 'props.json'}", "--codec=h264", "--crf=23", "--log=error"]
        for coba in (1, 2):  # pembaca video Remotion kadang macet sesaat; satu kali coba ulang biasanya cukup
            try:
                p = subprocess.run(cmd, cwd=REMOTION, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=1200)
            except subprocess.TimeoutExpired:
                gagal("Remotion tidak selesai dalam 20 menit.")
            if p.returncode == 0 and Path(out).exists():
                break
            if coba == 1:
                print("  ! render Remotion gagal, mencoba sekali lagi...")
        else:
            gagal("Remotion gagal: " + (p.stderr or p.stdout)[-1500:])
    finally:
        shutil.rmtree(job, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--naskah", required=True, help="satu baris = satu adegan: 'kalimat | kata kunci klip'")
    ap.add_argument("--out", required=True)
    ap.add_argument("--images", nargs="*", default=[])
    ap.add_argument("--videos", nargs="*", default=[],
                    help="video milik sendiri (rekaman layar/HP) untuk adegan tanpa kata kunci; dipakai bersambung")
    ap.add_argument("--perbesar", type=float, default=1.0,
                    help="untuk video sendiri yang mendatar: 1.0 = tampil utuh, 1.5-2.0 = bagian tengah diperbesar (sisi kiri-kanan terpotong)")
    ap.add_argument("--suara", choices=SUARA_EL, default="wanita",
                    help="wanita/pria (edge-tts & ElevenLabs); pria-muda, pria-2, pria-3 khusus ElevenLabs")
    ap.add_argument("--mesin-suara", choices=["auto", "elevenlabs", "edge"], default="auto",
                    help="auto = ElevenLabs kalau ada kuncinya, kalau gagal kembali ke edge-tts")
    ap.add_argument("--gaya", choices=["tiktok", "klasik"], default="tiktok",
                    help="tiktok = caption besar per kata dirender Remotion; klasik = teks digambar langsung")
    ap.add_argument("--judul", help="kalimat pembuka (hook) di atas layar selama ~2,5 detik pertama (gaya tiktok)")
    ap.add_argument("--warna", default="#FFD400", help="warna sorotan kata aktif (gaya tiktok)")
    ap.add_argument("--tanpa-suara", action="store_true", help="tanpa narasi; tiap adegan 3,5 detik")
    ap.add_argument("--tanpa-teks", action="store_true", help="jangan tampilkan teks overlay; narasi tetap ada")
    ap.add_argument("--musik", help="file musik latar (mp3/wav), dicampur pelan di bawah narasi")
    ap.add_argument("--akun", help="tanda nama akun di pojok atas, mis. @namaakun")
    ap.add_argument("--maks-ai", type=int, default=0,
                    help="jumlah maksimal klip AI (kie.ai, berbayar) di Reel ini. Default 0 = adegan 'ai:' memakai cadangannya")
    ap.add_argument("--suara-ai", action="store_true",
                    help="klip AI dibuat dengan suara bawaan (+50%% kredit); suaranya dicampur di bawah narasi")
    ap.add_argument("--rencana", action="store_true",
                    help="tampilkan rencana tiap adegan + perkiraan kredit AI, tanpa membuat apa pun")
    a = ap.parse_args()

    # Format baris:  kalimat | sumber | cadangan
    #   sumber   : kata kunci Pixabay, 'video:N', atau 'ai: <prompt bahasa Inggris>'
    #   cadangan : (khusus 'ai:') kata kunci Pixabay bila klip AI tidak dibuat
    adegan = []
    for l in open(a.naskah, encoding="utf-8-sig").read().splitlines():
        if l.strip():
            bag = [x.strip() for x in l.split("|")]
            kal, kunci, cad = (bag + ["", ""])[:3]
            ai = kunci[3:].strip() if kunci.lower().startswith("ai:") else None
            adegan.append({"kal": kal, "kunci": "" if ai else kunci, "ai": ai, "cad": cad})
    if not 2 <= len(adegan) <= 8:
        gagal(f"naskah harus 2-8 baris (sekarang {len(adegan)}).")
    if any(len(x["kal"]) > 140 or not x["kal"] for x in adegan):
        gagal("tiap kalimat wajib ada dan maksimal 140 karakter.")
    if any(x["ai"] is not None and len(x["ai"]) < 15 for x in adegan):
        gagal("prompt 'ai:' terlalu pendek; tulis adegan yang jelas dalam bahasa Inggris.")

    # Klip AI: hanya sebanyak --maks-ai, dan hanya kalau kreditnya cukup. Sisanya memakai cadangan.
    jatah_ai = [i for i, x in enumerate(adegan) if x["ai"]][:max(0, a.maks_ai)]
    sisa_kredit = None
    if jatah_ai:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import kie_video
        sisa_kredit = kie_video.saldo()
        if sisa_kredit is None:
            print("  ! kie.ai tidak bisa dicek (key/koneksi): semua adegan 'ai:' memakai cadangan.")
            jatah_ai = []

    if a.rencana:
        perkiraan_total = 0.0
        print(f"RENCANA ({len(adegan)} adegan). Durasi klip AI mengikuti panjang narasi; perkiraan memakai 5 detik.")
        for i, x in enumerate(adegan, 1):
            if (i - 1) in jatah_ai:
                k = kie_video.perkiraan(5, a.suara_ai)
                perkiraan_total += k
                src = f"KLIP AI (~{k:.0f} kredit{', bersuara' if a.suara_ai else ''}): {x['ai'][:70]}"
            elif x["ai"]:
                src = f"cadangan Pixabay '{x['cad']}'" if x["cad"] else "cadangan: foto/video/latar polos"
            else:
                src = f"Pixabay '{x['kunci']}'" if x["kunci"] and not x["kunci"].lower().startswith("video:") else (x["kunci"] or "foto/video/latar polos")
            print(f"{i}. {x['kal']}\n   latar: {src}")
        if jatah_ai:
            print(f"Perkiraan kredit AI: ~{perkiraan_total:.0f} (sisa saldo: {sisa_kredit:.1f}). "
                  "Kalau saldo kurang, adegan AI otomatis memakai cadangan.")
        else:
            print("Tidak ada klip AI (gratis).")
        return
    for g in a.images + a.videos:
        if not os.path.exists(g):
            gagal("file tidak ada: " + g)
    # info tiap video sendiri: mode tampil, durasi, dan posisi pakai berikutnya
    vid = []
    for v in a.videos:
        w, h = ukuran_video(v)
        vid.append({"path": v, "mode": "muat" if w > h else "potong", "dur": durasi(v), "pos": 0.0})
    if a.musik and not os.path.exists(a.musik):
        gagal("file musik tidak ada: " + a.musik)
    key = envv().get("PIXABAY_API_KEY")
    if any(x["kunci"] or x["cad"] for x in adegan) and not key:
        print("  ! PIXABAY_API_KEY tidak ada: kata kunci klip diabaikan.")

    with tugas("kurir", f"Merakit Reel ({len(adegan)} adegan)", room="sosmed"), tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        # 1. Narasi per kalimat
        dur, bicara, waktu = [], [], []
        mesin_dipakai = set()
        if a.tanpa_suara:
            dur, bicara, narasi = [3.5] * len(adegan), [3.0] * len(adegan), None
            waktu = [None] * len(adegan)
        else:
            pakai_el = a.mesin_suara != "edge"
            if pakai_el:
                sys.path.insert(0, str(Path(__file__).resolve().parent))
                import elevenlabs
                if not elevenlabs.api_key():
                    if a.mesin_suara == "elevenlabs":
                        gagal("ELEVENLABS_API_KEY belum ada di .env")
                    pakai_el = False
            tts = None
            with open(tmp / "daftar.txt", "w", encoding="utf-8") as f:
                for i, x in enumerate(adegan):
                    w = None
                    if pakai_el:
                        try:
                            w = elevenlabs.buat_suara(x["kal"], a.suara, tmp / f"s{i}.mp3")
                            mesin_dipakai.add("ElevenLabs")
                        except elevenlabs.ElevenError as e:
                            if a.mesin_suara == "elevenlabs":
                                gagal(f"ElevenLabs gagal: {e}")
                            print(f"  ! ElevenLabs gagal ({e}): sisa narasi memakai edge-tts.")
                            pakai_el = False
                    if w is None:
                        tts = tts or edge_tts_exe()
                        (tmp / f"t{i}.txt").write_text(x["kal"], encoding="utf-8")
                        w = edge_dengan_kata(tts, SUARA["pria" if a.suara.startswith("pria") else "wanita"], tmp / f"t{i}.txt", tmp / f"s{i}.mp3")
                        mesin_dipakai.add("edge-tts")
                    waktu.append(w)
                    bicara.append(durasi(tmp / f"s{i}.mp3"))
                    run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp / f"s{i}.mp3"), "-af", f"apad=pad_dur={JEDA}",
                         "-ar", "44100", "-ac", "2", str(tmp / f"s{i}.wav")])
                    dur.append(durasi(tmp / f"s{i}.wav"))
                    f.write(f"file 's{i}.wav'\n")
            narasi = tmp / "narasi.wav"
            run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "daftar.txt", "-c", "copy", "narasi.wav"], cwd=tmp)

        # 2. Latar tiap adegan
        terpakai, latar, sumber = set(), [], []
        klip_suara = {}      # adegan -> file klip AI yang punya suara bawaan
        kredit_ai = 0.0
        for s, x in enumerate(adegan):
            n = max(2, round(dur[s] * FPS))
            klip_ai = None
            if s in jatah_ai:
                d_ai = kie_video.durasi_klip(dur[s])
                butuh = kie_video.perkiraan(d_ai, a.suara_ai)
                if butuh is not None and sisa_kredit is not None and sisa_kredit >= butuh:
                    out_ai = tmp / f"ai{s}.mp4"
                    try:
                        pakai = kie_video.buat_klip(x["ai"], out_ai, d_ai, a.suara_ai)
                        klip_ai = out_ai
                        kredit_ai += float(pakai or butuh)
                        sisa_kredit -= float(pakai or butuh)
                        print(f"  klip AI adegan {s + 1}: {d_ai} dtk, {pakai} kredit")
                    except kie_video.KieError as e:
                        print(f"  ! klip AI adegan {s + 1} gagal ({e}): memakai cadangan.")
                else:
                    print(f"  ! kredit kie.ai tidak cukup untuk adegan {s + 1} (butuh ~{butuh:.0f}, sisa {sisa_kredit}): memakai cadangan.")
            if klip_ai:
                latar.append(LatarKlip(klip_ai, n)); sumber.append("klip AI")
                if a.suara_ai:
                    klip_suara[s] = klip_ai
                continue
            kunci = x["cad"] if x["ai"] else x["kunci"]
            m = re.fullmatch(r"video:(\d+)", kunci.lower()) if kunci else None
            klip = cari_klip(kunci, dur[s], key, terpakai) if kunci and key and not m else None
            if klip:
                latar.append(LatarKlip(klip, n)); sumber.append("klip stok")
            elif vid and (m or not kunci):
                # 'video:2' memilih file ke-2; tanpa kata kunci -> file dipakai bergiliran, bagiannya bersambung
                v = vid[(int(m.group(1)) - 1) % len(vid)] if m else vid[sum(1 for x in sumber if x == "video sendiri") % len(vid)]
                if v["pos"] + dur[s] > v["dur"]:
                    v["pos"] = 0.0  # rekaman habis -> ulang dari awal
                latar.append(LatarKlip(v["path"], n, v["mode"], v["pos"], a.perbesar)); sumber.append("video sendiri")
                v["pos"] += dur[s]
            else:
                gbr = a.images[s % len(a.images)] if a.images else None
                latar.append(LatarGambar(gbr, s)); sumber.append("gambar" if gbr else "gradasi")

        # 2b. Suara bawaan klip AI: potong per adegan, adegan lain diisi hening, lalu dicampur pelan di bawah narasi
        total = sum(dur)
        if klip_suara:
            with open(tmp / "amb.txt", "w", encoding="utf-8") as f:
                for s in range(len(adegan)):
                    seg = tmp / f"amb{s}.wav"
                    if s in klip_suara:
                        run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(klip_suara[s]), "-vn", "-af",
                             f"apad,atrim=0:{dur[s]:.3f},afade=t=in:d=0.2,afade=t=out:st={max(0, dur[s] - 0.3):.3f}:d=0.3",
                             "-ar", "44100", "-ac", "2", str(seg)])
                    else:
                        run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
                             "-t", f"{dur[s]:.3f}", str(seg)])
                    f.write(f"file 'amb{s}.wav'\n")
            amb = tmp / "ambien.wav"
            run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "amb.txt", "-c", "copy", "ambien.wav"], cwd=tmp)
            if narasi:  # narasi tetap dominan; suara klip jadi suasana
                campur = tmp / "narasi_ambien.wav"
                run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(narasi), "-i", str(amb), "-filter_complex",
                     "[1:a]volume=0.35[b];[0:a][b]amix=inputs=2:duration=first:normalize=0", str(campur)])
                narasi = campur
            else:
                narasi = amb

        # 3. Render frame -> ffmpeg
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-nostats", "-f", "rawvideo", "-pix_fmt", "rgb24",
               "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-"]
        if narasi:
            cmd += ["-i", str(narasi)]
        if a.musik:
            cmd += ["-stream_loop", "-1", "-i", a.musik]
        peta = ["-map", "0:v"]
        if narasi and a.musik:
            cmd += ["-filter_complex", f"[2:a]volume=0.12,afade=t=out:st={max(0, total - 1.5):.2f}:d=1.5[m];[1:a][m]amix=inputs=2:duration=first:normalize=0[a]"]
            peta += ["-map", "[a]"]
        elif narasi:
            peta += ["-map", "1:a"]
        elif a.musik:
            cmd += ["-filter_complex", f"[1:a]volume=0.5,afade=t=out:st={max(0, total - 1.5):.2f}:d=1.5[a]"]
            peta += ["-map", "[a]"]
        cmd += peta + ["-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                       "-t", f"{total:.2f}"]
        if narasi or a.musik:
            cmd += ["-c:a", "aac", "-b:a", "128k"]
        tiktok = a.gaya == "tiktok" and not a.tanpa_teks
        out_latar = tmp / "latar.mp4" if tiktok else Path(a.out)
        cmd += [str(out_latar)]
        # log ke file: kalau stderr dipipa tanpa dibaca, ffmpeg dan skrip ini saling menunggu
        log = open(tmp / "ffmpeg.log", "w+b")
        ff = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=log)
        prev = None
        try:
            for s, x in enumerate(adegan):
                teks = None if (a.tanpa_teks or tiktok) else Teks(x["kal"], bicara[s], a.akun, waktu[s])
                n = max(2, round(dur[s] * FPS))
                fr = None
                for i in range(n):
                    fr = latar[s].frame(i, n)
                    if teks is not None:
                        lay = teks.lapisan(i / FPS)
                        fr.paste(lay, (0, 0), lay)
                    if prev is not None and i < TRANSISI:
                        fr = Image.blend(prev, fr, (i + 1) / (TRANSISI + 1))
                    ff.stdin.write(fr.tobytes())
                prev = fr
                latar[s].tutup()
            ff.stdin.close()
        except BrokenPipeError:
            pass
        finally:
            for l in latar:
                l.tutup()
        try:
            kode = ff.wait(timeout=300)
        except subprocess.TimeoutExpired:
            ff.kill(); kode = "timeout"
        log.seek(0); err = log.read().decode("utf-8", "replace"); log.close()
        if kode != 0:
            gagal(f"ffmpeg gagal ({kode}): " + err[-400:])

        # 4. Gaya TikTok: caption per kata di atas video latar, dirender Remotion
        if tiktok:
            kata, ofs = [], 0.0
            for s, x in enumerate(adegan):
                w = waktu[s]
                if not w:  # tanpa waktu kata (edge-tts / tanpa suara): bagi rata menurut panjang huruf
                    k = x["kal"].split(); bobot = [len(z) + 2 for z in k]; t = 0.0; w = []
                    for z, b in zip(k, bobot):
                        d = bicara[s] * b / sum(bobot); w.append({"teks": z, "mulai": t, "akhir": t + d}); t += d
                kata += [{"teks": z["teks"], "mulai": round(z["mulai"] + ofs, 3), "akhir": round(z["akhir"] + ofs, 3)} for z in w]
                ofs += dur[s]
            render_remotion(out_latar, a.out, {"durasi": round(total, 3), "kata": kata, "judul": a.judul or "",
                                                "akun": a.akun or "", "warna": a.warna})

    mb = os.path.getsize(a.out) / 1e6
    print(f"REEL: {a.out}\n{len(adegan)} adegan ({', '.join(sumber)}), {total:.1f} detik, {mb:.1f} MB, {W}x{H}")
    if mesin_dipakai:
        print("Narasi: " + " + ".join(sorted(mesin_dipakai)) + (f" (suara {a.suara})" if "ElevenLabs" in mesin_dipakai else ""))
    print("Gaya teks: " + ("TikTok (Remotion)" if a.gaya == "tiktok" and not a.tanpa_teks else "klasik" if not a.tanpa_teks else "tanpa teks"))
    if "klip stok" in sumber:
        print("Klip video: Pixabay (lisensi konten Pixabay, bebas dipakai).")
    if "klip AI" in sumber:
        print(f"Klip AI: Kling 3.0 via kie.ai, {kredit_ai:.1f} kredit terpakai, sisa ~{sisa_kredit:.1f}. Video berisi konten buatan AI.")
    if mb > 24:
        print("PERINGATAN: lebih dari 24 MB, tidak bisa diunggah lewat budi-media. Kurangi adegan atau panjang naskah.")


if __name__ == "__main__":
    main()
