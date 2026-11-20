"""Video pelajaran stickman dari sebuah topik: AI menulis naskah adegan, lalu suara + animasi dibuat otomatis.

    python pelajaran.py "persamaan linear satu variabel" --out pelajaran.mp4
    python pelajaran.py "fotosintesis" --out foto.mp4 --suara pria --mesin-suara edge --akun "@akunmu"
    python pelajaran.py --naskah-json adegan.json --out x.mp4     # pakai naskah yang sudah ada (tanpa AI)

Alur:
  1. Model di 9router menulis naskah adegan (JSON): narasi per adegan + aksi (pose, rumus, poin, timbangan, rayakan, ...).
     Naskahnya disimpan di samping video (<out>.json) supaya bisa diperiksa/diedit lalu dirender ulang.
  2. Tiap narasi dibacakan (ElevenLabs bila ada kuncinya, kalau gagal edge-tts) beserta waktu tiap kata.
  3. Remotion merender komposisi 'Pelajaran' (remotion/src/pelajaran/Pelajaran.tsx): panjang adegan = panjang suaranya.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path

DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(DIR))
import reel  # noqa: E402  (pakai ulang: edge-tts, durasi, run, REMOTION, envv)

ROUTER = os.environ.get("ROUTER_URL", "http://127.0.0.1:20128/v1")
MODEL = os.environ.get("PELAJARAN_MODEL", "holver/gpt-6-luna")
CADANGAN = ["gemini/gemini-3.5-flash-lite", "groq/openai/gpt-oss-120b"]
JEDA = 0.45
POSE = ["berdiri", "lambai", "tunjuk", "jelaskan", "raih", "angkat", "jempol", "jongkok", "bingung"]

PANDUAN = """Kamu penulis naskah video edukasi pendek (Reels/TikTok, vertikal) yang dibawakan seorang tokoh stickman
di depan papan tulis. Bahasa Indonesia santai, jelas, untuk pelajar. Tulis naskah sebagai JSON SAJA (tanpa teks lain):

{"judul": "maks 4 kata", "adegan": [ {"narasi": "...", "aksi": [ ... ]}, ... ]}

Aturan:
- 5-7 adegan, total narasi 70-120 kata. Tiap narasi 1-2 kalimat pendek (maks 22 kata), enak dibacakan.
- Adegan 1 membuka dengan sapaan + pertanyaan pemancing. Adegan terakhir merangkum dalam satu kalimat yang mudah diingat.
- Konsep harus BENAR. Pakai contoh konkret dan angka sederhana. Jangan mengarang fakta.
- Tiap adegan punya 1-4 aksi. "pada" = kapan aksi terjadi di dalam adegan (0 = awal, 0.5 = tengah, 1 = akhir), boleh dihilangkan (0).
Aksi yang tersedia (hanya ini):
  {"jenis":"pose","pose":"berdiri|lambai|tunjuk|jelaskan|raih|angkat|jempol|jongkok|bingung"}
  {"jenis":"jalan","ke":0.15-0.85}            stickman berjalan ke posisi horizontal layar
  {"jenis":"wajah","ekspresi":"senang|biasa|kaget"}
  {"jenis":"rumus","teks":"x + 3 = 7"}         rumus/teks pendek besar di atas (maks 18 karakter). {merah:...} = sorot merah, ~~...~~ = coret
  {"jenis":"poin","isi":["maks 5 poin","tiap poin maks 6 kata"]}
  {"jenis":"timbangan","kiri":["x","1","1","1"],"kanan":["1","1","1","1","1","1","1"]}   cocok untuk persamaan; maks 12 item per sisi;
        item yang dihapus di aksi timbangan berikutnya akan terlempar keluar
  {"jenis":"gelembung","teks":"maks 4 kata"}   gelembung bicara di atas kepala stickman
  {"jenis":"rayakan"}                          confetti + lompat girang (pakai saat jawaban/inti ditemukan)
  {"jenis":"bersihkan"}                        kosongkan area tengah (poin/timbangan) sebelum visual baru
- Variasikan pose supaya hidup: "jelaskan" saat menerangkan, "tunjuk" saat rumus muncul, "bingung" saat bertanya.
- Area tengah hanya menampilkan SATU visual (poin ATAU timbangan); pakai "bersihkan" atau ganti visual saat pindah konsep.
- Jangan pakai emoji."""


def tanya_llm(topik):
    key = reel.envv().get("NINEROUTER_API_KEY")
    if not key:
        reel.gagal("NINEROUTER_API_KEY belum ada di .env")
    galat = None
    for model in [MODEL] + [m for m in CADANGAN if m != MODEL]:
        body = {"model": model, "temperature": 0.6, "max_tokens": 3000, "stream": False,
                "messages": [{"role": "system", "content": PANDUAN}, {"role": "user", "content": f"Topik: {topik}"}]}
        req = urllib.request.Request(f"{ROUTER}/chat/completions", data=json.dumps(body).encode(), method="POST",
                                     headers={"authorization": f"Bearer {key}", "content-type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                teks = json.load(r)["choices"][0]["message"]["content"]
            teks = re.sub(r"<think>[\s\S]*?</think>", "", teks)
            data = json.loads(re.search(r"\{[\s\S]*\}", teks).group(0))
            print(f"  naskah ditulis oleh {model}")
            return data
        except urllib.error.URLError as e:
            if "10061" in str(e) or "refused" in str(e).lower():
                reel.gagal("9router tidak menyala. Nyalakan dulu (start-9router.cmd), atau pakai --naskah-json.")
            galat = e
            print(f"  ! {model} gagal menulis naskah ({str(e)[:100]})")
        except Exception as e:  # noqa: BLE001
            galat = e
            print(f"  ! {model} gagal menulis naskah ({str(e)[:100]})")
    reel.gagal(f"tidak ada model yang berhasil menulis naskah: {galat}")


def rapikan(data):
    """Validasi ringan: buang aksi yang tidak dikenal, batasi panjang, supaya renderer tidak rusak."""
    adegan = []
    for a in (data.get("adegan") or [])[:8]:
        narasi = str(a.get("narasi", "")).strip()
        if not narasi:
            continue
        aksi = []
        for x in (a.get("aksi") or [])[:5]:
            j = x.get("jenis")
            if j == "pose" and x.get("pose") in POSE:
                aksi.append(x)
            elif j == "jalan":
                aksi.append({**x, "ke": max(0.12, min(0.88, float(x.get("ke", 0.5))))})
            elif j == "wajah" and x.get("ekspresi") in ("senang", "biasa", "kaget"):
                aksi.append(x)
            elif j == "rumus" and x.get("teks"):
                aksi.append({**x, "teks": str(x["teks"])[:40]})
            elif j == "poin" and isinstance(x.get("isi"), list):
                aksi.append({**x, "isi": [str(p)[:60] for p in x["isi"][:5]]})
            elif j == "timbangan":
                aksi.append({**x, "kiri": [str(v)[:3] for v in (x.get("kiri") or [])[:12]],
                             "kanan": [str(v)[:3] for v in (x.get("kanan") or [])[:12]]})
            elif j == "gelembung" and x.get("teks"):
                aksi.append({**x, "teks": str(x["teks"])[:40]})
            elif j in ("rayakan", "bersihkan"):
                aksi.append(x)
        adegan.append({"narasi": narasi[:220], "aksi": aksi})
    if len(adegan) < 2:
        reel.gagal("naskah dari AI tidak valid (kurang dari 2 adegan).")
    return {"judul": str(data.get("judul", ""))[:40], "adegan": adegan}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("topik", nargs="?", help="topik pelajaran, mis. 'persamaan linear satu variabel'")
    ap.add_argument("--naskah-json", help="pakai naskah adegan yang sudah ada (lewati AI)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--suara", choices=reel.SUARA_EL, default="pria")
    ap.add_argument("--mesin-suara", choices=["auto", "elevenlabs", "edge"], default="auto")
    ap.add_argument("--akun", default="")
    a = ap.parse_args()
    if not a.topik and not a.naskah_json:
        reel.gagal("isi topik, atau --naskah-json.")

    naskah = rapikan(json.load(open(a.naskah_json, encoding="utf-8")) if a.naskah_json else tanya_llm(a.topik))
    out = Path(a.out).resolve()
    out.with_suffix(".json").write_text(json.dumps(naskah, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"  {len(naskah['adegan'])} adegan, naskah disimpan: {out.with_suffix('.json')}")

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        # narasi per adegan + waktu kata
        pakai_el = a.mesin_suara != "edge"
        if pakai_el:
            import elevenlabs
            if not elevenlabs.api_key():
                if a.mesin_suara == "elevenlabs":
                    reel.gagal("ELEVENLABS_API_KEY belum ada di .env")
                pakai_el = False
        tts, mulai, kata, mesin = None, 0.0, [], set()
        daftar = open(tmp / "daftar.txt", "w", encoding="utf-8")
        for i, ad in enumerate(naskah["adegan"]):
            w = None
            if pakai_el:
                try:
                    w = elevenlabs.buat_suara(ad["narasi"], a.suara, tmp / f"s{i}.mp3"); mesin.add("ElevenLabs")
                except elevenlabs.ElevenError as e:
                    if a.mesin_suara == "elevenlabs":
                        reel.gagal(f"ElevenLabs gagal: {e}")
                    print(f"  ! ElevenLabs gagal ({e}): memakai edge-tts.")
                    pakai_el = False
            if w is None:
                tts = tts or reel.edge_tts_exe()
                (tmp / f"t{i}.txt").write_text(ad["narasi"], encoding="utf-8")
                w = reel.edge_dengan_kata(tts, reel.SUARA["pria" if a.suara.startswith("pria") else "wanita"], tmp / f"t{i}.txt", tmp / f"s{i}.mp3")
                mesin.add("edge-tts")
            reel.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp / f"s{i}.mp3"), "-af", f"apad=pad_dur={JEDA}",
                      "-ar", "44100", "-ac", "2", str(tmp / f"s{i}.wav")])
            d = reel.durasi(tmp / f"s{i}.wav")
            if not w:  # tanpa waktu kata: bagi rata
                ks = ad["narasi"].split(); bicara = d - JEDA; t = 0.0; w = []
                for k in ks:
                    dd = bicara * (len(k) + 2) / sum(len(z) + 2 for z in ks); w.append({"teks": k, "mulai": t, "akhir": t + dd}); t += dd
            kata += [{"teks": k["teks"], "mulai": round(k["mulai"] + mulai, 3), "akhir": round(k["akhir"] + mulai, 3)} for k in w]
            ad["mulai"], ad["durasi"] = round(mulai, 3), round(d, 3)
            mulai += d
            daftar.write(f"file 's{i}.wav'\n")
        daftar.close()
        total = mulai + 1.0  # sedikit ruang di akhir untuk perayaan
        reel.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "daftar.txt", "-c", "copy", "narasi.wav"], cwd=tmp)

        # render Remotion
        job = reel.REMOTION / "public" / f"job-{os.getpid()}-{int(time.time())}"
        job.mkdir(parents=True, exist_ok=True)
        try:
            shutil.copy(tmp / "narasi.wav", job / "narasi.wav")
            props = {"judul": naskah["judul"], "audio": f"{job.name}/narasi.wav", "durasi": round(total, 3),
                     "adegan": naskah["adegan"], "kata": kata, "akun": a.akun}
            (job / "props.json").write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
            print(f"  merender animasi ({total:.1f} dtk)...")
            cmd = ["npx.cmd" if os.name == "nt" else "npx", "remotion", "render", "src/index.ts", "Pelajaran", str(out),
                   f"--props={job / 'props.json'}", "--codec=h264", "--crf=22", "--log=error"]
            for coba in (1, 2):
                p = subprocess.run(cmd, cwd=reel.REMOTION, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=1800)
                if p.returncode == 0 and out.exists():
                    break
            else:
                reel.gagal("Remotion gagal: " + (p.stderr or p.stdout)[-1200:])
        finally:
            shutil.rmtree(job, ignore_errors=True)

    print(f"PELAJARAN: {out}\n{len(naskah['adegan'])} adegan, {total:.1f} detik, {out.stat().st_size / 1e6:.1f} MB")
    print("Narasi: " + " + ".join(sorted(mesin)))
    for i, ad in enumerate(naskah["adegan"], 1):
        print(f"  {i}. {ad['narasi']}")


if __name__ == "__main__":
    main()
