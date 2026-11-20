// Reel gaya kreator TikTok: video latar (sudah berisi narasi) + caption 1-3 kata yang sinkron dengan suara.
// Kata yang sedang diucapkan disorot warna aksen dan "meletup"; tiap kelompok kata muncul dengan animasi pop.
import React from 'react';
import {
  AbsoluteFill, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig,
} from 'remotion';
import { fontFamily } from './font';


export type Kata = { teks: string; mulai: number; akhir: number };
export type PropsReel = {
  latar: string;           // path video latar di folder public/ (kosong = latar gradasi untuk pratinjau)
  durasi: number;          // detik
  kata: Kata[];
  judul?: string;          // kalimat pembuka (hook) di bagian atas selama ~2,5 detik pertama
  akun?: string;           // mis. @namaakun
  warna?: string;          // warna sorotan kata aktif
};

const MAKS_KATA = 3;       // kata per kelompok caption
const JEDA_PISAH = 0.32;   // jeda (detik) yang memaksa kelompok baru

type Kelompok = { kata: Kata[]; mulai: number; akhir: number };

/** Kelompokkan kata: maksimal 3 kata, putus di tanda baca atau jeda bicara. */
function susunKelompok(kata: Kata[]): Kelompok[] {
  const hasil: Kelompok[] = [];
  let cur: Kata[] = [];
  kata.forEach((k, i) => {
    const sebelum = kata[i - 1];
    if (cur.length && (cur.length >= MAKS_KATA || (sebelum && k.mulai - sebelum.akhir > JEDA_PISAH))) {
      hasil.push({ kata: cur, mulai: cur[0].mulai, akhir: cur[cur.length - 1].akhir });
      cur = [];
    }
    cur.push(k);
    if (/[.,!?;:]$/.test(k.teks)) {
      hasil.push({ kata: cur, mulai: cur[0].mulai, akhir: cur[cur.length - 1].akhir });
      cur = [];
    }
  });
  if (cur.length) hasil.push({ kata: cur, mulai: cur[0].mulai, akhir: cur[cur.length - 1].akhir });
  // tiap kelompok tetap tampil sampai kelompok berikutnya mulai (maks 0,6 dtk setelah selesai diucapkan)
  return hasil.map((g, i) => ({ ...g, akhir: Math.min(hasil[i + 1]?.mulai ?? g.akhir + 0.6, g.akhir + 0.6) }));
}

const bersihkan = (t: string) => t.replace(/[.,;:]+$/, '');

const Caption: React.FC<{ kelompok: Kelompok[]; warna: string }> = ({ kelompok, warna }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const g = kelompok.find((x) => t >= x.mulai - 0.05 && t < x.akhir);
  if (!g) return null;
  const masuk = spring({ frame: frame - Math.round(g.mulai * fps), fps, config: { damping: 14, stiffness: 220, mass: 0.6 } });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', top: 300 }}>
      <div style={{
        display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 42px', maxWidth: 940,
        transform: `scale(${interpolate(masuk, [0, 1], [0.78, 1])}) translateY(${interpolate(masuk, [0, 1], [30, 0])}px)`,
        opacity: interpolate(masuk, [0, 1], [0, 1]),
      }}>
        {g.kata.map((k, i) => {
          const aktif = t >= k.mulai - 0.03 && t < (g.kata[i + 1]?.mulai ?? g.akhir);
          const pop = aktif ? spring({ frame: frame - Math.round(k.mulai * fps), fps, config: { damping: 10, stiffness: 300, mass: 0.5 } }) : 0;
          return (
            <span key={i} style={{
              fontFamily, fontWeight: 900, fontSize: 98, lineHeight: 1.12, textTransform: 'uppercase', letterSpacing: -1,
              color: aktif ? warna : '#FFFFFF',
              WebkitTextStroke: '14px #000', paintOrder: 'stroke fill',
              textShadow: '0 10px 28px rgba(0,0,0,.55)',
              display: 'inline-block',
              transform: `scale(${1 + 0.14 * pop}) rotate(${aktif ? -2 : 0}deg)`,
            }}>
              {bersihkan(k.teks)}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Judul: React.FC<{ teks: string }> = ({ teks }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const masuk = spring({ frame, fps, config: { damping: 12, stiffness: 160 } });
  const keluar = interpolate(frame, [fps * 2.4, fps * 2.8], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (keluar <= 0) return null;
  return (
    <AbsoluteFill style={{ alignItems: 'center', top: 230 }}>
      <div style={{
        fontFamily, fontWeight: 900, fontSize: 64, lineHeight: 1.15, textAlign: 'center', maxWidth: 900,
        background: '#FFFFFF', color: '#0B0B0B', padding: '18px 30px', borderRadius: 22,
        boxShadow: '0 16px 40px rgba(0,0,0,.45)',
        transform: `rotate(-2.5deg) scale(${interpolate(masuk, [0, 1], [0.6, 1])})`, opacity: keluar * masuk,
      }}>
        {teks}
      </div>
    </AbsoluteFill>
  );
};

const Progres: React.FC<{ warna: string }> = ({ warna }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 10, background: 'rgba(255,255,255,.18)' }}>
      <div style={{ width: `${(frame / durationInFrames) * 100}%`, height: '100%', background: warna }} />
    </div>
  );
};

export const Reel: React.FC<PropsReel> = ({ latar, kata, judul, akun, warna = '#FFD400' }) => {
  const kelompok = React.useMemo(() => susunKelompok(kata), [kata]);
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(160deg, #3a2417, #120c08)' }}>
      {latar ? <OffthreadVideo src={staticFile(latar)} /> : null}
      {/* gradasi gelap atas & bawah supaya teks selalu terbaca */}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)' }} />
      <Caption kelompok={kelompok} warna={warna} />
      {judul ? <Judul teks={judul} /> : null}
      {akun ? (
        <div style={{ position: 'absolute', bottom: 150, width: '100%', textAlign: 'center', fontFamily, fontWeight: 800, fontSize: 38,
          color: 'rgba(255,255,255,.88)', textShadow: '0 3px 10px rgba(0,0,0,.7)' }}>{akun}</div>
      ) : null}
      <Progres warna={warna} />
    </AbsoluteFill>
  );
};
