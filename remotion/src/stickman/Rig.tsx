// Rig stickman 2D: kerangka sendi yang digambar dengan SVG.
// Yang dianimasikan hanya SUDUT tiap sendi (derajat), jadi badan selalu tersambung rapi.
//
// Konvensi sudut: 0 = lurus ke bawah, positif = berputar ke kanan layar.
// Lengan/kaki bawah memakai sudut RELATIF terhadap bagian atasnya (siku/lutut).
// Badan memakai sudut dari arah atas (0 = tegak, positif = condong ke kanan).
import React from 'react';
import { Easing, interpolate } from 'remotion';

export type Pose = {
  badan: number;   // condong badan
  kepala: number;  // tengok kepala (relatif badan)
  lka: number; lbka: number;  // lengan atas/bawah kiri
  lkn: number; lbkn: number;  // lengan atas/bawah kanan
  kka: number; kbka: number;  // kaki atas/bawah kiri
  kkn: number; kbkn: number;  // kaki atas/bawah kanan
};

export const UKURAN = { badan: 150, leher: 12, kepala: 38, lenganAtas: 82, lenganBawah: 76, kakiAtas: 98, kakiBawah: 96 };
export const TINGGI_PINGGUL = UKURAN.kakiAtas + UKURAN.kakiBawah; // pinggul di atas tanah saat berdiri tegak

// ---------- pustaka pose ----------
// Sudut positif = ke arah hadap stickman (90 = lurus ke depan, 180 = ke atas). "kiri" = anggota belakang, "kanan" = depan.
export const POSE: Record<string, Pose> = {
  berdiri:   { badan: 0, kepala: 0, lka: -10, lbka: 6, lkn: 12, lbkn: -6, kka: -8, kbka: 0, kkn: 8, kbkn: 0 },
  lambai:    { badan: -3, kepala: 4, lka: -12, lbka: 6, lkn: 150, lbkn: 25, kka: -8, kbka: 0, kkn: 8, kbkn: 0 },
  tunjuk:    { badan: 4, kepala: 8, lka: -15, lbka: 8, lkn: 135, lbkn: 5, kka: -10, kbka: 0, kkn: 10, kbkn: 0 },
  jelas1:    { badan: 2, kepala: 6, lka: 35, lbka: 70, lkn: 60, lbkn: 70, kka: -9, kbka: 0, kkn: 9, kbkn: 0 },
  jelas2:    { badan: -2, kepala: -4, lka: 15, lbka: 90, lkn: 85, lbkn: 40, kka: -9, kbka: 0, kkn: 9, kbkn: 0 },
  raih:      { badan: 14, kepala: 10, lka: -20, lbka: 10, lkn: 140, lbkn: 10, kka: -16, kbka: -4, kkn: 18, kbkn: 0 },
  angkat:    { badan: 0, kepala: -4, lka: -165, lbka: -10, lkn: 165, lbkn: 10, kka: -10, kbka: 0, kkn: 10, kbkn: 0 },
  jongkok:   { badan: 14, kepala: -6, lka: 30, lbka: 30, lkn: 45, lbkn: 30, kka: 60, kbka: -105, kkn: 75, kbkn: -115 },
  lompat:    { badan: 0, kepala: -8, lka: -160, lbka: -10, lkn: 160, lbkn: 10, kka: -30, kbka: -50, kkn: 40, kbkn: -70 },
  jempol:    { badan: -4, kepala: -6, lka: -12, lbka: 6, lkn: 70, lbkn: 95, kka: -9, kbka: 0, kkn: 9, kbkn: 0 },
};

export function campur(a: Pose, b: Pose, t: number): Pose {
  const hasil = {} as Pose;
  (Object.keys(a) as (keyof Pose)[]).forEach((k) => { hasil[k] = a[k] + (b[k] - a[k]) * t; });
  return hasil;
}

/** Siklus jalan/lari prosedural. fase dalam radian; kuat 1 = jalan, 1.6 = lari. */
export function jalan(fase: number, kuat = 1): Pose {
  const s = Math.sin(fase), c = Math.cos(fase);
  return {
    badan: 4 * kuat, kepala: 0,
    lka: -28 * s * kuat, lbka: -20 - 10 * kuat, lkn: 28 * s * kuat, lbkn: 20 + 10 * kuat,
    kka: 30 * s * kuat, kbka: Math.max(0, -c) * -40 * kuat,
    kkn: -30 * s * kuat, kbkn: Math.max(0, c) * -40 * kuat,
  };
}

export type Kunci = { f: number; pose: Pose };

/** Pose pada frame tertentu dari daftar pose kunci (diisi otomatis dengan easing di antaranya). */
export function poseDari(kunci: Kunci[], frame: number): Pose {
  if (frame <= kunci[0].f) return kunci[0].pose;
  for (let i = 0; i < kunci.length - 1; i++) {
    const a = kunci[i], b = kunci[i + 1];
    if (frame <= b.f) {
      const t = interpolate(frame, [a.f, b.f], [0, 1], { easing: Easing.inOut(Easing.cubic) });
      return campur(a.pose, b.pose, t);
    }
  }
  return kunci[kunci.length - 1].pose;
}

const rad = (d: number) => (d * Math.PI) / 180;
const ujung = (x: number, y: number, sudut: number, panjang: number) =>
  [x + Math.sin(rad(sudut)) * panjang, y + Math.cos(rad(sudut)) * panjang] as const;

/** Gambar stickman. (x, y) = posisi pinggul. hadap = 1 kanan, -1 kiri. */
export const Stickman: React.FC<{
  x: number; y: number; pose: Pose; hadap?: 1 | -1; warna?: string; tebal?: number; skala?: number;
  wajah?: 'senang' | 'biasa' | 'kaget'; aksen?: string;
}> = ({ x, y, pose, hadap = 1, warna = '#1b1b1b', tebal = 15, skala = 1, wajah = 'biasa', aksen }) => {
  const U = UKURAN;
  // badan: dari pinggul ke atas
  const [bx, by] = ujung(0, 0, 180 + pose.badan, U.badan);
  const [lx, ly] = ujung(bx, by, 180 + pose.badan, U.leher);
  const [kx, ky] = ujung(lx, ly, 180 + pose.badan + pose.kepala, U.kepala);
  const bahu = [bx, by + 8] as const;
  const anggota = (sx: number, sy: number, a1: number, a2: number, p1: number, p2: number) => {
    const [ex, ey] = ujung(sx, sy, a1, p1);
    const [hx, hy] = ujung(ex, ey, a1 + a2, p2);
    return `M ${sx} ${sy} L ${ex} ${ey} L ${hx} ${hy}`;
  };
  const garis = { stroke: warna, strokeWidth: tebal, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const arahMata = Math.sin(rad(pose.kepala)) * 8 + 9;
  return (
    <g transform={`translate(${x} ${y}) scale(${hadap * skala} ${skala})`}>
      {/* lengan & kaki belakang sedikit lebih tipis supaya ada kesan kedalaman */}
      <path d={anggota(bahu[0], bahu[1], pose.lka, pose.lbka, U.lenganAtas, U.lenganBawah)} {...garis} strokeWidth={tebal * 0.92} />
      <path d={anggota(0, 0, pose.kka, pose.kbka, U.kakiAtas, U.kakiBawah)} {...garis} strokeWidth={tebal * 0.92} />
      <path d={`M 0 0 L ${bx} ${by} L ${lx} ${ly}`} {...garis} stroke={aksen ?? warna} />
      <path d={anggota(0, 0, pose.kkn, pose.kbkn, U.kakiAtas, U.kakiBawah)} {...garis} />
      <path d={anggota(bahu[0], bahu[1], pose.lkn, pose.lbkn, U.lenganAtas, U.lenganBawah)} {...garis} />
      {/* kepala */}
      <circle cx={kx} cy={ky - U.kepala * 0.05} r={U.kepala} fill="#fffdf7" stroke={warna} strokeWidth={tebal * 0.9} />
      <circle cx={kx + arahMata} cy={ky - 8} r={5.5} fill={warna} />
      <circle cx={kx + arahMata - 18} cy={ky - 8} r={5.5} fill={warna} />
      {wajah === 'senang' && <path d={`M ${kx + arahMata - 22} ${ky + 9} Q ${kx + arahMata - 9} ${ky + 24} ${kx + arahMata + 4} ${ky + 9}`} {...garis} strokeWidth={5} />}
      {wajah === 'biasa' && <path d={`M ${kx + arahMata - 18} ${ky + 14} L ${kx + arahMata} ${ky + 14}`} {...garis} strokeWidth={5} />}
      {wajah === 'kaget' && <circle cx={kx + arahMata - 9} cy={ky + 15} r={7} fill="none" stroke={warna} strokeWidth={5} />}
    </g>
  );
};
