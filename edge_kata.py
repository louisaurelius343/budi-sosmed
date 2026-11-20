"""Narasi edge-tts + waktu tiap kata (WordBoundary). Dijalankan dengan python milik instalasi edge-tts.

    python edge_kata.py <suara> <file-teks> <out.mp3>   -> mencetak JSON [{"teks","mulai","akhir"}, ...]

Suara Indonesia asli: id-ID-ArdiNeural (pria), id-ID-GadisNeural (wanita). Gratis, butuh internet.
"""
import asyncio, json, sys

import edge_tts


async def utama(suara, teks, out):
    kom = edge_tts.Communicate(teks, suara, boundary="WordBoundary")
    kata = []
    with open(out, "wb") as f:
        async for c in kom.stream():
            if c["type"] == "audio":
                f.write(c["data"])
            elif c["type"] == "WordBoundary":
                m = c["offset"] / 1e7
                kata.append({"teks": c["text"], "mulai": round(m, 3), "akhir": round(m + c["duration"] / 1e7, 3)})
    return kata


if __name__ == "__main__":
    suara, file_teks, out = sys.argv[1:4]
    teks = open(file_teks, encoding="utf-8").read()
    kata = asyncio.run(utama(suara, teks, out))
    # WordBoundary membuang tanda baca; pakai kata asli dari naskah bila jumlahnya cocok (supaya caption sama dengan naskah)
    asli = teks.split()
    if len(asli) == len(kata):
        for k, a in zip(kata, asli):
            k["teks"] = a
    print(json.dumps(kata, ensure_ascii=False))
