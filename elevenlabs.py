"""Narasi ElevenLabs + waktu tiap kata (untuk caption yang sinkron dengan suara).

    from elevenlabs import buat_suara, ElevenError
    kata = buat_suara("Halo semuanya.", "wanita", "s0.mp3")   # -> [{"teks": "Halo", "mulai": 0.05, "akhir": 0.42}, ...]

.env: ELEVENLABS_API_KEY (cukup izin Text to Speech).
Model: eleven_multilingual_v2 (mendukung bahasa Indonesia). Kuota dihitung per karakter teks.
"""
import base64, json, urllib.error, urllib.request

ENV = r"D:\budi\.openclaw\.env"
MODEL = "eleven_v3"   # paling natural untuk bahasa non-Inggris; cadangan: eleven_multilingual_v2
# Suara bawaan ElevenLabs yang tersedia untuk semua akun (bisa juga isi voice_id lain secara langsung).
SUARA = {
    "wanita": "EXAVITQu4vr4xnSDxMaL",   # Sarah: hangat, jelas
    "pria": "nPczCjzI2devNBz1zQrb",     # Brian: tenang, dalam
    "pria-muda": "TX3LPaxmHKxFdv7VOQHJ",  # Liam: energik
    "pria-2": "pNInz6obpgDQGcFmaJgB",   # Adam
    "pria-3": "CwhRBWXzGAHq8TQ4Fs17",   # Roger
}


class ElevenError(Exception):
    pass


def api_key():
    try:
        for l in open(ENV, encoding="utf-8-sig"):
            l = l.strip()
            if l.upper().startswith("ELEVENLABS_API_KEY") and "=" in l:
                return l.split("=", 1)[1].strip().strip('"').strip("'") or None
    except OSError:
        pass
    return None


def kata_dari_alignment(al):
    """Gabungkan waktu per huruf menjadi waktu per kata (dipisah spasi)."""
    huruf = al.get("characters") or []
    mulai = al.get("character_start_times_seconds") or []
    akhir = al.get("character_end_times_seconds") or []
    hasil, cur = [], None
    for c, m, a in zip(huruf, mulai, akhir):
        if c.isspace():
            if cur:
                hasil.append(cur); cur = None
            continue
        if cur is None:
            cur = {"teks": c, "mulai": float(m), "akhir": float(a)}
        else:
            cur["teks"] += c; cur["akhir"] = float(a)
    if cur:
        hasil.append(cur)
    return hasil


def buat_suara(teks, suara, out_mp3, kecepatan=1.0):
    """Buat narasi ke out_mp3; kembalikan daftar kata dengan waktu mulai/akhir (detik)."""
    key = api_key()
    if not key:
        raise ElevenError("ELEVENLABS_API_KEY belum ada di .env")
    vid = SUARA.get(suara, suara)
    body = {"text": teks, "model_id": MODEL, "language_code": "id",
            "voice_settings": {"stability": 0.45, "similarity_boost": 0.8, "style": 0.25, "speed": kecepatan}}
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{vid}/with-timestamps?output_format=mp3_44100_128",
        data=json.dumps(body).encode(), method="POST",
        headers={"xi-api-key": key, "content-type": "application/json", "User-Agent": "budi-reel/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            d = json.load(r)
    except urllib.error.HTTPError as e:
        isi = e.read().decode("utf-8", "replace")
        try:
            pesan = json.loads(isi).get("detail", {}).get("message", isi)
        except Exception:  # noqa: BLE001
            pesan = isi
        if e.code == 401 and "quota" in pesan.lower():
            raise ElevenError("kuota ElevenLabs habis") from None
        raise ElevenError(f"HTTP {e.code}: {pesan[:160]}") from None
    except Exception as e:  # noqa: BLE001
        raise ElevenError(f"tidak bisa menghubungi ElevenLabs ({e})") from None
    with open(out_mp3, "wb") as f:
        f.write(base64.b64decode(d["audio_base64"]))
    # 'alignment' memakai teks asli (mis. "50 ribu"), cocok untuk caption; 'normalized_alignment' sudah dieja ulang.
    return kata_dari_alignment(d.get("alignment") or d.get("normalized_alignment") or {})


if __name__ == "__main__":
    import sys
    k = buat_suara(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "wanita", "uji-elevenlabs.mp3")
    print(json.dumps(k, ensure_ascii=False, indent=1))
