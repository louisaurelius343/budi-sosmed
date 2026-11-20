"""Render video explainer gaya motion graphics (template Remotion) dengan narasi + caption sinkron.

    python motion.py --naskah fotosintesis.txt --komposisi Fotosintesis --out foto.mp4 [--suara pria] [--mesin-suara edge]

Naskah: satu baris = satu "beat"/shot (urutannya harus cocok dengan shot di template, mis. remotion/src/motion/Fotosintesis.tsx).
Panjang tiap shot mengikuti panjang suaranya; whoosh/pop dan caption diatur template.
"""
import argparse, json, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import reel  # noqa: E402

JEDA = 0.25


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--naskah", required=True)
    ap.add_argument("--komposisi", default="Fotosintesis")
    ap.add_argument("--out", required=True)
    ap.add_argument("--suara", choices=reel.SUARA_EL, default="pria")
    ap.add_argument("--mesin-suara", choices=["auto", "elevenlabs", "edge"], default="auto")
    ap.add_argument("--akun", default="")
    a = ap.parse_args()
    baris = [l.strip() for l in open(a.naskah, encoding="utf-8-sig") if l.strip()]
    out = Path(a.out).resolve()

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        pakai_el = a.mesin_suara != "edge"
        if pakai_el:
            import elevenlabs
            if not elevenlabs.api_key():
                pakai_el = False
        tts, mulai, beats, kata, mesin = None, 0.0, [], [], set()
        with open(tmp / "daftar.txt", "w", encoding="utf-8") as f:
            for i, teks in enumerate(baris):
                w = None
                if pakai_el:
                    try:
                        w = elevenlabs.buat_suara(teks, a.suara, tmp / f"s{i}.mp3"); mesin.add("ElevenLabs")
                    except elevenlabs.ElevenError as e:
                        if a.mesin_suara == "elevenlabs":
                            reel.gagal(f"ElevenLabs gagal: {e}")
                        print(f"  ! ElevenLabs gagal ({e}): memakai edge-tts."); pakai_el = False
                if w is None:
                    tts = tts or reel.edge_tts_exe()
                    (tmp / f"t{i}.txt").write_text(teks, encoding="utf-8")
                    w = reel.edge_dengan_kata(tts, reel.SUARA["pria" if a.suara.startswith("pria") else "wanita"], tmp / f"t{i}.txt", tmp / f"s{i}.mp3")
                    mesin.add("edge-tts")
                reel.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp / f"s{i}.mp3"), "-af", f"apad=pad_dur={JEDA}",
                          "-ar", "44100", "-ac", "2", str(tmp / f"s{i}.wav")])
                d = reel.durasi(tmp / f"s{i}.wav")
                if not w:
                    ks = teks.split(); t = 0.0; w = []
                    for k in ks:
                        dd = (d - JEDA) * (len(k) + 2) / sum(len(z) + 2 for z in ks); w.append({"teks": k, "mulai": t, "akhir": t + dd}); t += dd
                kata += [{"teks": k["teks"], "mulai": round(k["mulai"] + mulai, 3), "akhir": round(k["akhir"] + mulai, 3)} for k in w]
                beats.append({"mulai": round(mulai, 3), "durasi": round(d, 3), "narasi": teks})
                mulai += d
                f.write(f"file 's{i}.wav'\n")
        reel.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "daftar.txt", "-c", "copy", "narasi.wav"], cwd=tmp)
        total = mulai + 0.6

        job = reel.REMOTION / "public" / f"job-{os.getpid()}-{int(time.time())}"
        job.mkdir(parents=True, exist_ok=True)
        try:
            shutil.copy(tmp / "narasi.wav", job / "narasi.wav")
            props = {"audio": f"{job.name}/narasi.wav", "durasi": round(total, 3), "beats": beats, "kata": kata, "akun": a.akun}
            (job / "props.json").write_text(json.dumps(props, ensure_ascii=False), encoding="utf-8")
            print(f"  merender {a.komposisi} ({total:.1f} dtk, {len(beats)} shot)...")
            cmd = ["npx.cmd" if os.name == "nt" else "npx", "remotion", "render", "src/index.ts", a.komposisi, str(out),
                   f"--props={job / 'props.json'}", "--codec=h264", "--crf=21", "--log=error"]
            for _ in (1, 2):
                p = subprocess.run(cmd, cwd=reel.REMOTION, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=1800)
                if p.returncode == 0 and out.exists():
                    break
            else:
                reel.gagal("Remotion gagal: " + (p.stderr or p.stdout)[-1200:])
        finally:
            shutil.rmtree(job, ignore_errors=True)
    print(f"VIDEO: {out}\n{len(beats)} shot, {total:.1f} detik, {out.stat().st_size / 1e6:.1f} MB, narasi: {' + '.join(sorted(mesin))}")


if __name__ == "__main__":
    main()
