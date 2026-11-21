"""Video explainer edukatif gaya motion graphics dari STORYBOARD (JSON). Dipakai Budi (skill buat-video-edukasi).

    python explainer.py --storyboard F\\storyboard.json --out F\\video.mp4 [--suara pria-muda] [--mesin-suara auto|elevenlabs|edge] [--akun "@akun"]
    python explainer.py --storyboard F\\storyboard.json --periksa      # cek storyboard saja (tanpa membuat apa pun)

Storyboard:
{"judul": "maks 5 kata", "tema": "biru|hijau|ungu|oranye|merah",
 "shots": [ {"tipe": "...", "narasi": "kalimat yang dibacakan", ...isi sesuai tipe...}, ... ]}

Tipe shot dan isinya (semua teks pendek; emoji = satu emoji):
  judul    : judul, sub?, emoji
  mitos    : pernyataan, vonis (mitos|fakta|setengah benar), emoji
  angka    : angka (bilangan), awalan?, akhiran?, label, emoji
  daftar   : judul?, isi: [{emoji, teks}] (2-4)
  banding  : judul?, kiri: {emoji, judul, teks}, kanan: {emoji, judul, teks}
  kurva    : judul?, label_x, label_y, titik: [{x 0..1, y 0..1, label?}] (3-6, x naik)
  alur     : judul?, langkah: [{emoji, teks}] (2-4)
  dialog   : judul?, a (kalimat tokoh kiri), b (balasan tokoh kanan), reaksi (kaget|senang|biasa)
  fokus    : emoji, teks
  penutup  : teks, cta?, emoji?
Tambahan opsional di shot mana pun: stempel (teks komik, maks 3 kata), efek (kilat|goyang|konfeti).
"""
import argparse, json, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import reel  # noqa: E402

JEDA = 0.25
KATA_PER_DETIK = 2.2   # dikalibrasi dari render nyata (edge-tts & ElevenLabs: 2,0-2,4 kata/detik)


def perkiraan_detik(shots):
    kata = sum(len(s["narasi"].split()) for s in shots)
    return kata / KATA_PER_DETIK + JEDA * len(shots) + 0.6
TIPE = {"cerita", "garis_waktu", "judul", "mitos", "angka", "daftar", "banding", "kurva", "alur", "dialog", "fokus", "penutup"}
TEMA = {"biru", "hijau", "ungu", "oranye", "merah"}


def teks(v, n):
    return str(v or "").strip()[:n]


def rapikan(sb):
    """Validasi + potong supaya renderer tidak rusak. Kembalikan (storyboard, daftar peringatan)."""
    warn, shots = [], []
    for i, s in enumerate((sb.get("shots") or [])[:14], 1):
        t = s.get("tipe")
        narasi = teks(s.get("narasi"), 240)
        if t not in TIPE:
            warn.append(f"shot {i}: tipe '{t}' tidak dikenal, diganti 'fokus'"); t = "fokus"
        if not narasi:
            warn.append(f"shot {i}: tanpa narasi, dilewati"); continue
        x = {"tipe": t, "narasi": narasi}
        e = lambda k="emoji": teks(s.get(k), 8)  # noqa: E731
        if t == "judul":
            x.update(judul=teks(s.get("judul"), 40), sub=teks(s.get("sub"), 60), emoji=e())
        elif t == "mitos":
            v = str(s.get("vonis", "mitos")).lower()
            x.update(pernyataan=teks(s.get("pernyataan"), 90), vonis=v if v in ("mitos", "fakta", "setengah benar") else "mitos", emoji=e())
        elif t == "angka":
            try:
                ang = float(str(s.get("angka")).replace(",", "."))
            except ValueError:
                warn.append(f"shot {i}: angka tidak valid, diganti 0"); ang = 0
            x.update(angka=ang, awalan=teks(s.get("awalan"), 6), akhiran=teks(s.get("akhiran"), 8), label=teks(s.get("label"), 50), emoji=e())
        elif t in ("daftar", "alur"):
            kunci = "isi" if t == "daftar" else "langkah"
            isi = [{"emoji": teks(z.get("emoji"), 8), "teks": teks(z.get("teks"), 50)} for z in (s.get(kunci) or [])[:4] if isinstance(z, dict) and z.get("teks")]
            if len(isi) < 2:
                warn.append(f"shot {i}: {kunci} kurang dari 2 butir")
            x.update(judul=teks(s.get("judul"), 30), **{kunci: isi})
        elif t == "banding":
            sisi = lambda z: {"emoji": teks((z or {}).get("emoji"), 8), "judul": teks((z or {}).get("judul"), 18), "teks": teks((z or {}).get("teks"), 50)}  # noqa: E731
            x.update(judul=teks(s.get("judul"), 30), kiri=sisi(s.get("kiri")), kanan=sisi(s.get("kanan")))
        elif t == "kurva":
            titik = []
            for z in (s.get("titik") or [])[:6]:
                try:
                    titik.append({"x": max(0.0, min(1.0, float(z["x"]))), "y": max(0.0, min(1.0, float(z["y"]))), "label": teks(z.get("label"), 22)})
                except (KeyError, TypeError, ValueError):
                    pass
            titik.sort(key=lambda z: z["x"])
            if len(titik) < 3:
                warn.append(f"shot {i}: kurva butuh minimal 3 titik")
            x.update(judul=teks(s.get("judul"), 30), label_x=teks(s.get("label_x"), 20), label_y=teks(s.get("label_y"), 20), titik=titik)
        elif t == "dialog":
            r = str(s.get("reaksi", "kaget"))
            x.update(judul=teks(s.get("judul"), 24), a=teks(s.get("a"), 80), b=teks(s.get("b"), 80), reaksi=r if r in ("kaget", "senang", "biasa") else "kaget")
        elif t == "fokus":
            x.update(emoji=e(), teks=teks(s.get("teks"), 40))
        elif t == "garis_waktu":
            per = [{"tahun": teks(z.get("tahun"), 10), "teks": teks(z.get("teks"), 50), "emoji": teks(z.get("emoji"), 8)}
                   for z in (s.get("peristiwa") or [])[:5] if isinstance(z, dict) and z.get("teks")]
            if len(per) < 2:
                warn.append(f"shot {i}: garis_waktu butuh 2-5 peristiwa")
            x.update(judul=teks(s.get("judul"), 30), peristiwa=per)
        elif t == "cerita":
            AKSI = {"jalan", "lari", "berhenti", "pose", "ekspresi", "objek", "gigit", "hilang_objek", "khayal", "khayal_selesai",
                    "teriak", "bunyi", "bicara", "zoom", "lompat"}
            aksi = []
            for z in (s.get("aksi") or [])[:14]:
                if not isinstance(z, dict) or z.get("aksi") not in AKSI:
                    warn.append(f"shot {i}: aksi '{(z or {}).get('aksi') if isinstance(z, dict) else z}' tidak dikenal, dilewati"); continue
                z = {k: (teks(v, 40) if isinstance(v, str) else v) for k, v in z.items()}
                try:
                    z["pada"] = max(0.0, min(1.0, float(z.get("pada", 0))))
                except (TypeError, ValueError):
                    z["pada"] = 0.0
                aksi.append(z)
            tk = s.get("tokoh") if isinstance(s.get("tokoh"), dict) else {}
            x.update(latar=s.get("latar") if s.get("latar") in ("jalan", "taman", "kamar", "polos") else "jalan",
                     tokoh={k: teks(tk.get(k), 9) for k in ("baju", "celana", "rambut") if tk.get(k)}, aksi=aksi, sambung=bool(s.get("sambung")))
        elif t == "penutup":
            x.update(teks=teks(s.get("teks"), 70), cta=teks(s.get("cta"), 32), emoji=e())
        if s.get("gaya_teks") in ("pecah", "ketik", "acak", "gelombang", "zoom") and t in ("judul", "fokus", "penutup"):
            x["gaya_teks"] = s["gaya_teks"]
        if s.get("stempel"):
            x["stempel"] = teks(s.get("stempel"), 22)
        if s.get("efek") in ("kilat", "goyang", "konfeti"):
            x["efek"] = s["efek"]
        shots.append(x)
    if not 3 <= len(shots) <= 14:
        reel.gagal(f"storyboard harus berisi 3-14 shot yang valid (sekarang {len(shots)}).")
    kata = sum(len(s["narasi"].split()) for s in shots)
    if kata > 170:
        warn.append(f"narasi total {kata} kata (> 170): video bisa lebih dari 60 detik")
    tema = sb.get("tema") if sb.get("tema") in TEMA else "biru"
    return {"judul": teks(sb.get("judul"), 40), "tema": tema, "shots": shots}, warn


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--storyboard", required=True)
    ap.add_argument("--out")
    ap.add_argument("--suara", choices=reel.SUARA_EL, default="pria-muda")
    ap.add_argument("--mesin-suara", choices=["auto", "elevenlabs", "edge"], default="auto")
    ap.add_argument("--akun", default="")
    ap.add_argument("--periksa", action="store_true", help="hanya validasi storyboard")
    ap.add_argument("--maks-detik", type=float, default=50, help="batas durasi yang diinginkan (peringatan kalau perkiraan melebihi)")
    a = ap.parse_args()
    try:
        sb = json.load(open(a.storyboard, encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError) as e:
        reel.gagal(f"storyboard tidak bisa dibaca sebagai JSON: {e}")
    sb, warn = rapikan(sb)
    for w in warn:
        print("  ! " + w)
    kata = sum(len(s["narasi"].split()) for s in sb["shots"])
    perkiraan = perkiraan_detik(sb["shots"])
    print(f"  {len(sb['shots'])} shot, {kata} kata narasi, perkiraan {perkiraan:.0f} detik, tema {sb['tema']}")
    if perkiraan > a.maks_detik:
        kelebihan = int((perkiraan - a.maks_detik) * KATA_PER_DETIK) + 1
        warn.append(f"perkiraan durasi {perkiraan:.0f} detik melebihi target {a.maks_detik:.0f} detik: "
                    f"pangkas narasi sekitar {kelebihan} kata (kalimat lebih pendek atau kurangi shot)")
        print("  ! " + warn[-1])
    if a.periksa:
        print("STORYBOARD OK" if not warn else "STORYBOARD OK (dengan peringatan di atas: perbaiki dulu sebelum render)")
        return
    if not a.out:
        reel.gagal("--out wajib diisi (kecuali --periksa).")
    out = Path(a.out).resolve()

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        pakai_el = a.mesin_suara != "edge"
        if pakai_el:
            import elevenlabs
            if not elevenlabs.api_key():
                if a.mesin_suara == "elevenlabs":
                    reel.gagal("ELEVENLABS_API_KEY belum ada di .env")
                pakai_el = False
        tts, mulai, kata_w, mesin = None, 0.0, [], set()
        with open(tmp / "daftar.txt", "w", encoding="utf-8") as f:
            for i, s in enumerate(sb["shots"]):
                w = None
                if pakai_el:
                    try:
                        w = elevenlabs.buat_suara(s["narasi"], a.suara, tmp / f"s{i}.mp3"); mesin.add("ElevenLabs")
                    except elevenlabs.ElevenError as e:
                        if a.mesin_suara == "elevenlabs":
                            reel.gagal(f"ElevenLabs gagal: {e}")
                        print(f"  ! ElevenLabs gagal ({e}): sisa narasi memakai edge-tts."); pakai_el = False
                if w is None:
                    tts = tts or reel.edge_tts_exe()
                    (tmp / f"t{i}.txt").write_text(s["narasi"], encoding="utf-8")
                    w = reel.edge_dengan_kata(tts, reel.SUARA["pria" if a.suara.startswith("pria") else "wanita"], tmp / f"t{i}.txt", tmp / f"s{i}.mp3")
                    mesin.add("edge-tts")
                reel.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp / f"s{i}.mp3"), "-af", f"apad=pad_dur={JEDA}",
                          "-ar", "44100", "-ac", "2", str(tmp / f"s{i}.wav")])
                d = reel.durasi(tmp / f"s{i}.wav")
                if not w:
                    ks = s["narasi"].split(); t = 0.0; w = []
                    for k in ks:
                        dd = (d - JEDA) * (len(k) + 2) / sum(len(z) + 2 for z in ks); w.append({"teks": k, "mulai": t, "akhir": t + dd}); t += dd
                kata_w += [{"teks": k["teks"], "mulai": round(k["mulai"] + mulai, 3), "akhir": round(k["akhir"] + mulai, 3)} for k in w]
                s["mulai"], s["durasi"] = round(mulai, 3), round(d, 3)
                mulai += d
                f.write(f"file 's{i}.wav'\n")
        reel.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "daftar.txt", "-c", "copy", "narasi.wav"], cwd=tmp)
        total = mulai + 0.6

        job = reel.REMOTION / "public" / f"job-{os.getpid()}-{int(time.time())}"
        job.mkdir(parents=True, exist_ok=True)
        try:
            shutil.copy(tmp / "narasi.wav", job / "narasi.wav")
            props = {**sb, "audio": f"{job.name}/narasi.wav", "durasi": round(total, 3), "kata": kata_w, "akun": a.akun}
            (job / "props.json").write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
            print(f"  merender {len(sb['shots'])} shot ({total:.1f} dtk)...")
            cmd = ["npx.cmd" if os.name == "nt" else "npx", "remotion", "render", "src/index.ts", "Explainer", str(out),
                   f"--props={job / 'props.json'}", "--codec=h264", "--crf=23", "--log=error", "--timeout=60000"]
            for _ in (1, 2):
                p = subprocess.run(cmd, cwd=reel.REMOTION, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=1800)
                if p.returncode == 0 and out.exists():
                    break
            else:
                reel.gagal("Remotion gagal: " + (p.stderr or p.stdout)[-1200:])
        finally:
            shutil.rmtree(job, ignore_errors=True)
    mb = out.stat().st_size / 1e6
    print(f"VIDEO: {out}\n{len(sb['shots'])} shot, {total:.1f} detik, {mb:.1f} MB, narasi: {' + '.join(sorted(mesin))}")
    if mb > 24:
        print("PERINGATAN: lebih dari 24 MB, tidak bisa diunggah ke Instagram lewat budi-media. Kurangi jumlah shot.")


if __name__ == "__main__":
    main()
