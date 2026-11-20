// Animasi edukasi: stickman menjelaskan x + 3 = 7 dengan timbangan.
// Semua gerak dihitung dari nomor frame (tanpa digambar manual).
import React from 'react';
import { AbsoluteFill, Easing, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { fontFamily } from '../font';
import { POSE, Pose, Stickman, TINGGI_PINGGUL, campur, jalan, poseDari } from './Rig';


export const DURASI_ALJABAR = 22; // detik
const TANAH = 1640;
const TINTA = '#1b1b1b';
const OREN = '#F28C28';
const BIRU = '#2F7DE1';
const MERAH = '#E5484D';

const ease = (f: number, a: number, b: number, dari: number, ke: number) =>
  interpolate(f, [a, b], [dari, ke], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });

// ---------- papan tulis ----------
const Papan: React.FC = () => (
  <AbsoluteFill style={{ background: '#F6F2E8' }}>
    <svg width={1080} height={1920}>
      <defs>
        <pattern id="kisi" width={60} height={60} patternUnits="userSpaceOnUse">
          <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#E4DCCB" strokeWidth={2} />
        </pattern>
      </defs>
      <rect width={1080} height={1920} fill="url(#kisi)" />
      <line x1={0} y1={TANAH} x2={1080} y2={TANAH} stroke={TINTA} strokeWidth={8} strokeLinecap="round" />
      {[...Array(18)].map((_, i) => (
        <line key={i} x1={i * 64 + 10} y1={TANAH + 14} x2={i * 64 - 14} y2={TANAH + 40} stroke="#C9BFAE" strokeWidth={5} strokeLinecap="round" />
      ))}
    </svg>
  </AbsoluteFill>
);

// ---------- persamaan ----------
const Suku: React.FC<{ teks: string; warna?: string; muncul?: number; coret?: number }> = ({ teks, warna = TINTA, muncul = 1, coret = 0 }) => (
  <span style={{ position: 'relative', display: 'inline-block', color: warna, transform: `scale(${muncul})`, opacity: Math.min(1, muncul * 1.4), margin: '0 10px' }}>
    {teks}
    {coret > 0 && (
      <span style={{ position: 'absolute', left: -6, top: '52%', height: 9, width: `calc(${coret * 100}% + 12px)`, background: MERAH, borderRadius: 6, transform: 'rotate(-12deg)' }} />
    )}
  </span>
);

const Persamaan: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = (f0: number) => spring({ frame: frame - f0, fps, config: { damping: 11, stiffness: 180 } });
  if (frame < 95) return null;
  const akhir = frame >= 405;
  const gaya: React.CSSProperties = { position: 'absolute', top: 300, width: '100%', textAlign: 'center', fontFamily, fontWeight: 900, fontSize: akhir ? 190 : 132, letterSpacing: 2 };
  if (akhir) {
    const s = pop(405);
    return (
      <div style={{ ...gaya, transform: `scale(${interpolate(s, [0, 1], [0.4, 1])}) rotate(${interpolate(s, [0, 1], [-8, -2])}deg)` }}>
        <Suku teks="x" warna={OREN} /><Suku teks="=" /><Suku teks="4" warna={BIRU} />
      </div>
    );
  }
  const keluar = ease(frame, 390, 405, 1, 0);
  return (
    <div style={{ ...gaya, opacity: keluar, transform: `scale(${interpolate(pop(95), [0, 1], [0.5, 1])})` }}>
      <Suku teks="x" warna={OREN} />
      <Suku teks="+ 3" coret={ease(frame, 360, 380, 0, 1)} />
      {frame >= 290 && <Suku teks="− 3" warna={MERAH} muncul={pop(290)} />}
      <Suku teks="=" />
      <Suku teks="7" />
      {frame >= 380 && <Suku teks="− 3" warna={MERAH} muncul={pop(380)} />}
    </div>
  );
};

// ---------- timbangan & balok ----------
const PUSAT = { x: 600, y: 720 }; // cukup tinggi supaya tangan stickman yang melompat tidak menyentuh piring
const LENGAN = 330;
const GANTUNG = 190;
const BALOK = 58;

function posisiBalok(i: number, sisi: -1 | 1, adaX: boolean) {
  // susun balok di atas piring: 4 per baris; kotak x (kalau ada) di paling kiri
  const mulai = adaX ? 1 : 0;
  const k = i + mulai;
  const kol = k % 4, baris = Math.floor(k / 4);
  return { dx: (kol - 1.5) * (BALOK + 6), dy: -BALOK / 2 - 8 - baris * (BALOK + 6), sisi };
}

const Timbangan: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < 150) return null;
  const muncul = spring({ frame: frame - 150, fps, config: { damping: 13, stiffness: 120 } });
  // goyang kecil setiap kali balok diambil, lalu kembali seimbang (osilasi teredam)
  const goyang = (f0: number, arah: number) => (frame < f0 ? 0 : arah * 9 * Math.exp(-(frame - f0) / 14) * Math.sin((frame - f0) / 3.2));
  const miring = goyang(292, -1) + goyang(382, 1) + goyang(165, 1) * 0.6;
  const r = (miring * Math.PI) / 180;
  const ujungKiri = { x: PUSAT.x - Math.cos(r) * LENGAN, y: PUSAT.y - Math.sin(r) * LENGAN };
  const ujungKanan = { x: PUSAT.x + Math.cos(r) * LENGAN, y: PUSAT.y + Math.sin(r) * LENGAN };
  const piring = (u: { x: number; y: number }) => ({ x: u.x, y: u.y + GANTUNG });
  const pk = piring(ujungKiri), pn = piring(ujungKanan);

  const sisaKiri = frame >= 292 ? 0 : 3;
  const sisaKanan = frame >= 382 ? 4 : 7;
  const jatuh = (i: number) => ease(frame, 160 + i * 4, 178 + i * 4, -500, 0); // balok jatuh ke piring saat timbangan muncul

  const balok = (cx: number, cy: number, warna: string, kunci: string, dy = 0, label?: string, ukuran = BALOK) => (
    <g key={kunci} transform={`translate(${cx} ${cy + dy})`}>
      <rect x={-ukuran / 2} y={-ukuran / 2} width={ukuran} height={ukuran} rx={10} fill={warna} stroke={TINTA} strokeWidth={6} />
      {label && <text x={0} y={ukuran * 0.2} textAnchor="middle" fontFamily={fontFamily} fontWeight={900} fontSize={ukuran * 0.62} fill="#fff">{label}</text>}
    </g>
  );

  // balok yang dibuang: terlempar keluar dengan gravitasi dan berputar
  const terbang = (f0: number, asal: { x: number; y: number }, n: number, arah: number, awal: number, adaX: boolean) => {
    if (frame < f0) return null;
    return [...Array(n)].map((_, i) => {
      const t = (frame - f0) / fps;
      const p = posisiBalok(awal + i, arah as -1 | 1, adaX);
      const vx = arah * (520 + random(`vx${f0}${i}`) * 380), vy = -(900 + random(`vy${f0}${i}`) * 400);
      const x = asal.x + p.dx + vx * t, y = asal.y + p.dy + vy * t + 0.5 * 2600 * t * t;
      const putar = arah * 540 * t;
      if (y > 2100) return null;
      return <g key={`${f0}-${i}`} transform={`rotate(${putar} ${x} ${y})`}>{balok(x, y, BIRU, `t${i}`, 0, '1')}</g>;
    });
  };

  return (
    <svg width={1080} height={1920} style={{ position: 'absolute', transform: `scale(${muncul})`, transformOrigin: `${PUSAT.x}px ${TANAH}px` }}>
      {/* tiang */}
      <path d={`M ${PUSAT.x - 120} ${TANAH} L ${PUSAT.x + 120} ${TANAH} M ${PUSAT.x} ${TANAH} L ${PUSAT.x} ${PUSAT.y}`} stroke={TINTA} strokeWidth={14} strokeLinecap="round" />
      <path d={`M ${PUSAT.x - 40} ${PUSAT.y + 40} L ${PUSAT.x} ${PUSAT.y - 6} L ${PUSAT.x + 40} ${PUSAT.y + 40} Z`} fill={OREN} stroke={TINTA} strokeWidth={6} />
      {/* lengan timbangan + jarum keseimbangan */}
      <line x1={ujungKiri.x} y1={ujungKiri.y} x2={ujungKanan.x} y2={ujungKanan.y} stroke={TINTA} strokeWidth={12} strokeLinecap="round" />
      <line x1={PUSAT.x} y1={PUSAT.y} x2={PUSAT.x + Math.sin(-r) * -90} y2={PUSAT.y - Math.cos(r) * 90} stroke={MERAH} strokeWidth={7} strokeLinecap="round" />
      {[ujungKiri, ujungKanan].map((u, i) => {
        const p = i ? pn : pk;
        return (
          <g key={i}>
            <path d={`M ${u.x} ${u.y} L ${p.x - 120} ${p.y} M ${u.x} ${u.y} L ${p.x + 120} ${p.y}`} stroke={TINTA} strokeWidth={4} />
            <path d={`M ${p.x - 140} ${p.y} Q ${p.x} ${p.y + 46} ${p.x + 140} ${p.y} Z`} fill="#FFFDF7" stroke={TINTA} strokeWidth={7} strokeLinejoin="round" />
          </g>
        );
      })}
      {/* isi piring kiri: kotak x + balok */}
      {balok(pk.x + posisiBalok(-1, -1, true).dx, pk.y - BALOK / 2 - 14, OREN, 'x', jatuh(0), 'x', BALOK + 18)}
      {[...Array(sisaKiri)].map((_, i) => { const p = posisiBalok(i, -1, true); return balok(pk.x + p.dx, pk.y + p.dy, BIRU, `k${i}`, jatuh(i + 1), '1'); })}
      {[...Array(sisaKanan)].map((_, i) => { const p = posisiBalok(i, 1, false); return balok(pn.x + p.dx, pn.y + p.dy, BIRU, `n${i}`, jatuh(i + 2), '1'); })}
      {terbang(292, pk, 3, -1, 0, true)}
      {terbang(382, pn, 3, 1, 4, false)}
    </svg>
  );
};

// ---------- efek ----------
const Kilat: React.FC<{ f0: number }> = ({ f0 }) => {
  const frame = useCurrentFrame();
  const a = interpolate(frame, [f0, f0 + 2, f0 + 10], [0, 0.85, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return a > 0 ? <AbsoluteFill style={{ background: '#FFFFFF', opacity: a }} /> : null;
};

const Konfeti: React.FC<{ f0: number }> = ({ f0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < f0) return null;
  const t = (frame - f0) / fps;
  const warna = [OREN, BIRU, MERAH, '#2BB673', '#F5C518'];
  return (
    <svg width={1080} height={1920} style={{ position: 'absolute' }}>
      {[...Array(70)].map((_, i) => {
        const x0 = 540 + (random(`cx${i}`) - 0.5) * 300, y0 = 420;
        const vx = (random(`vx${i}`) - 0.5) * 1500, vy = -600 - random(`vy${i}`) * 900;
        const x = x0 + vx * t, y = y0 + vy * t + 0.5 * 1500 * t * t;
        if (y > 1950) return null;
        return <rect key={i} x={x} y={y} width={18} height={30} rx={4} fill={warna[i % warna.length]}
          transform={`rotate(${(random(`r${i}`) - 0.5) * 900 * t + i * 20} ${x + 9} ${y + 15})`} />;
      })}
    </svg>
  );
};

/** Garis cepat di belakang tokoh saat melompat. */
const GarisCepat: React.FC<{ x: number; y: number; kuat: number }> = ({ x, y, kuat }) => (kuat <= 0.05 ? null : (
  <svg width={1080} height={1920} style={{ position: 'absolute' }}>
    {[-60, -20, 20, 60].map((d, i) => (
      <line key={i} x1={x + d} y1={y + 120} x2={x + d * 1.1} y2={y + 120 + 140 * kuat} stroke={TINTA} strokeWidth={6} strokeLinecap="round" opacity={0.5 * kuat} />
    ))}
  </svg>
));

// ---------- tokoh ----------
function tokoh(frame: number): { x: number; y: number; pose: Pose; wajah: 'senang' | 'biasa' | 'kaget'; lompat: number } {
  // posisi x: masuk dari kiri, berdiri di bawah piring kiri, lalu berjalan ke piring kanan
  const x = frame < 60 ? ease(frame, 0, 60, -140, 250) : frame < 300 ? 250 : ease(frame, 300, 350, 250, 900);
  const sedangJalan = (frame < 60) || (frame >= 300 && frame < 350);
  // lompatan girang (dua kali)
  const lomp = (f0: number) => (frame >= f0 && frame < f0 + 22 ? Math.sin(((frame - f0) / 22) * Math.PI) : 0);
  const naik = lomp(425) * 110 + lomp(450) * 80; // tidak terlalu tinggi supaya kepala tidak menabrak piring timbangan
  let pose: Pose;
  if (sedangJalan) {
    pose = jalan(frame * 0.32, 1.1);
  } else {
    pose = poseDari([
      { f: 60, pose: POSE.berdiri }, { f: 68, pose: POSE.lambai },
      { f: 76, pose: { ...POSE.lambai, lbkn: -10 } }, { f: 84, pose: POSE.lambai }, { f: 92, pose: { ...POSE.lambai, lbkn: -10 } },
      { f: 104, pose: POSE.tunjuk }, { f: 148, pose: POSE.tunjuk },
      { f: 165, pose: POSE.jelas1 }, { f: 195, pose: POSE.jelas2 }, { f: 225, pose: POSE.jelas1 }, { f: 255, pose: POSE.jelas2 },
      { f: 278, pose: POSE.raih }, { f: 292, pose: POSE.raih }, { f: 298, pose: POSE.berdiri },
      { f: 350, pose: POSE.berdiri }, { f: 368, pose: POSE.raih }, { f: 382, pose: POSE.raih }, { f: 392, pose: POSE.berdiri },
      { f: 405, pose: POSE.tunjuk }, { f: 418, pose: POSE.jongkok }, { f: 425, pose: POSE.lompat }, { f: 447, pose: POSE.jongkok },
      { f: 450, pose: POSE.lompat }, { f: 472, pose: POSE.jongkok }, { f: 484, pose: POSE.berdiri }, { f: 500, pose: POSE.jempol },
    ], frame);
    if (naik > 0) pose = campur(pose, POSE.lompat, Math.min(1, naik / 70));
  }
  const ayun = sedangJalan ? Math.abs(Math.sin(frame * 0.32)) * -8 : 0;
  const wajah = frame >= 405 ? 'senang' : frame >= 286 && frame < 300 ? 'kaget' : 'biasa';
  return { x, y: TANAH - TINGGI_PINGGUL + 4 + ayun - naik, pose, wajah, lompat: naik / 110 };
}

// ---------- teks narasi di layar ----------
const NARASI: [number, string][] = [
  [0, 'Hai! Yuk belajar aljabar.'],
  [95, 'Ini persamaan. Kita cari nilai x.'],
  [150, 'Bayangkan timbangan: kiri dan kanan harus SEIMBANG.'],
  [262, 'Ambil 3 dari kiri...'],
  [352, '...dan 3 juga dari kanan. Tetap seimbang!'],
  [405, 'Jadi x = 4!'],
  [485, 'Apa pun yang kamu lakukan di satu sisi, lakukan juga di sisi lain.'],
];

const Narasi: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [f0, teks] = [...NARASI].reverse().find(([f]) => frame >= f)!;
  const s = spring({ frame: frame - f0, fps, config: { damping: 14, stiffness: 200 } });
  return (
    <div style={{ position: 'absolute', top: 1700, left: 60, right: 60, textAlign: 'center', fontFamily, fontWeight: 800, fontSize: 50, lineHeight: 1.25,
      color: TINTA, opacity: s, transform: `translateY(${interpolate(s, [0, 1], [24, 0])}px)` }}>
      {teks}
    </div>
  );
};

export const Aljabar: React.FC = () => {
  const frame = useCurrentFrame();
  const t = tokoh(frame);
  // kamera: getar saat x = 4 terungkap, zoom pelan ke arah persamaan di akhir
  const getar = frame >= 405 && frame < 420 ? (random(`g${frame}`) - 0.5) * 22 : 0;
  const zoom = ease(frame, 480, 660, 1, 1.06);
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translate(${getar}px, ${getar * 0.6}px) scale(${zoom})`, transformOrigin: '50% 30%' }}>
        <Papan />
        <Timbangan />
        <Persamaan />
        <GarisCepat x={t.x} y={t.y} kuat={t.lompat} />
        <svg width={1080} height={1920} style={{ position: 'absolute' }}>
          {/* bayangan */}
          <ellipse cx={t.x} cy={TANAH + 4} rx={70 - t.lompat * 30} ry={12} fill="#000" opacity={0.12} />
          <Stickman x={t.x} y={t.y} pose={t.pose} wajah={t.wajah} aksen={OREN} />
        </svg>
        <Konfeti f0={408} />
      </AbsoluteFill>
      <Kilat f0={405} />
      <Narasi />
    </AbsoluteFill>
  );
};
