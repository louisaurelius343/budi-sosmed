// Shot "cerita": tokoh kartun orisinal (bukan stickman) + benda emoji + aksi bercerita.
// Dipakai Explainer untuk adegan lucu/absurd/hiperbola sebelum bagian edukasi.
//
// Field shot cerita:
//   latar: jalan | taman | kamar | polos        tokoh: {baju?: "#hex", celana?: "#hex", rambut?: "#hex"}
//   sambung: true   -> tanpa whip-pan dari shot sebelumnya (adegan berlanjut)
//   aksi: [ {aksi, pada 0..1, ...}, ... ]   (urutan bebas, diurutkan menurut "pada")
// Aksi:
//   jalan {ke?: 0.15..0.85}   tanpa "ke" = jalan di tempat dengan latar bergulir
//   lari  {ke?: ...}          seperti jalan tapi cepat
//   berhenti
//   pose {pose: berdiri|lambai|tunjuk|angkat|jempol|jongkok|bingung|pahlawan|panik}
//   ekspresi {wajah: senang|biasa|kaget|melotot|teriak|berbinar|nangis|nyengir}
//   objek {emoji, di: tangan|kepala|tanah|udara, gerak?: merayap|jatuh|terbang|muncul, ukuran?}
//   gigit                     objek di tangan menggigit (NYUT! + guncang)
//   hilang_objek
//   khayal {kostum?: pahlawan|raja|astronot, teks?: "...", emoji?: "..."}   gelembung khayalan dari kepala
//   khayal_selesai            gelembung pecah (POP!)
//   teriak {teks?: "AHHHHH"}  teks raksasa bergetar + panik
//   bunyi {teks: "KRIK KRIK"} teks efek bunyi komik
//   bicara {teks}             gelembung bicara
//   zoom {ke: wajah|normal}
//   lompat
import React from 'react';
import { AbsoluteFill, Easing, interpolate, random, spring } from 'remotion';
import { fontFamily } from '../font';
import { POSE, Pose, campur, jalan as siklusJalan } from '../stickman/Rig';

const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const W = 1080, H = 1920, TANAH = 1500;
const klem = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };
const KULIT = '#F2C29B', GARIS = '#2A1E17';

export type Wajah = 'senang' | 'biasa' | 'kaget' | 'melotot' | 'teriak' | 'berbinar' | 'nangis' | 'nyengir';
type AksiT = { aksi: string; t: number; [k: string]: any };

const POSE_K: Record<string, Pose> = {
  ...POSE,
  pahlawan: { badan: -4, kepala: -10, lka: -20, lbka: -150, lkn: 175, lbkn: 0, kka: -22, kbka: 0, kkn: 26, kbkn: 0 },
  panik: { badan: 6, kepala: 10, lka: -150, lbka: -40, lkn: 150, lbkn: 40, kka: -14, kbka: -20, kkn: 30, kbkn: -40 },
};

// ================= tokoh =================
const U = { badan: 210, leher: 14, kepala: 118, lenganAtas: 100, lenganBawah: 92, kakiAtas: 118, kakiBawah: 112 };
export const TINGGI_PINGGUL_K = U.kakiAtas + U.kakiBawah;
const rad = (d: number) => (d * Math.PI) / 180;
const ujung = (x: number, y: number, a: number, p: number) => [x + Math.sin(rad(a)) * p, y + Math.cos(rad(a)) * p] as const;

/** Posisi sendi (koordinat lokal, pinggul = 0,0, menghadap kanan). */
export function sendi(pose: Pose) {
  const leher = ujung(0, 0, 180 + pose.badan, U.badan);
  const kepala = ujung(leher[0], leher[1], 180 + pose.badan + pose.kepala, U.leher + U.kepala);
  const bahu = [leher[0] * 0.92, leher[1] + 26] as const;
  const lengan = (a1: number, a2: number) => { const s = ujung(bahu[0], bahu[1], a1, U.lenganAtas); return [s, ujung(s[0], s[1], a1 + a2, U.lenganBawah)] as const; };
  const kaki = (a1: number, a2: number) => { const s = ujung(0, 0, a1, U.kakiAtas); return [s, ujung(s[0], s[1], a1 + a2, U.kakiBawah)] as const; };
  return { leher, kepala, bahu, lb: lengan(pose.lka, pose.lbka), ld: lengan(pose.lkn, pose.lbkn), kb: kaki(pose.kka, pose.kbka), kd: kaki(pose.kkn, pose.kbkn) };
}

const Mata: React.FC<{ x: number; y: number; wajah: Wajah; t: number; lirik: number }> = ({ x, y, wajah, t, lirik }) => {
  const kedip = (t * 1.0) % 3.4 < 0.12 && wajah !== 'melotot' && wajah !== 'teriak';
  if (wajah === 'nyengir' || (wajah === 'senang' && kedip)) return <path d={`M ${x - 22} ${y + 4} Q ${x} ${y - 18} ${x + 22} ${y + 4}`} stroke={GARIS} strokeWidth={9} fill="none" strokeLinecap="round" />;
  if (kedip) return <line x1={x - 22} y1={y} x2={x + 22} y2={y} stroke={GARIS} strokeWidth={9} strokeLinecap="round" />;
  const besar = wajah === 'melotot' || wajah === 'teriak' ? 1.55 : wajah === 'kaget' ? 1.3 : 1;
  const pupil = wajah === 'melotot' || wajah === 'teriak' ? 7 : 13;
  const getar = wajah === 'teriak' ? Math.sin(t * 70) * 3 : 0;
  return (
    <g>
      <ellipse cx={x} cy={y} rx={26 * besar} ry={31 * besar} fill="#fff" stroke={GARIS} strokeWidth={6} />
      <circle cx={x + lirik * 9 * besar + getar} cy={y + 3} r={pupil} fill={GARIS} />
      {wajah === 'berbinar' && <path d={`M ${x + 6} ${y - 14} l 6 10 l 11 2 l -8 7 l 2 11 l -11 -5 l -11 5 l 2 -11 l -8 -7 l 11 -2 z`} fill="#FFD84D" />}
      <circle cx={x + lirik * 9 * besar - 5} cy={y - 6} r={4} fill="#fff" />
    </g>
  );
};

const Mulut: React.FC<{ x: number; y: number; wajah: Wajah; t: number }> = ({ x, y, wajah, t }) => {
  const g = { stroke: GARIS, strokeWidth: 8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (wajah) {
    case 'teriak': {
      const buka = 64 + Math.sin(t * 40) * 6;
      return (<g>
        <ellipse cx={x} cy={y + 16} rx={46} ry={buka / 1.5} fill="#7A1C1C" {...g} />
        <rect x={x - 30} y={y + 16 - buka / 1.5 + 4} width={60} height={14} rx={5} fill="#fff" />
        <ellipse cx={x} cy={y + 16 + buka / 2.6} rx={24} ry={12} fill="#F07A8A" />
      </g>);
    }
    case 'kaget': case 'melotot': return <ellipse cx={x} cy={y + 10} rx={20} ry={wajah === 'melotot' ? 14 : 26} fill="#7A1C1C" {...g} />;
    case 'nyengir': return (<g><path d={`M ${x - 46} ${y} Q ${x} ${y + 46} ${x + 46} ${y} Z`} fill="#fff" {...g} /><line x1={x - 40} y1={y + 8} x2={x + 40} y2={y + 8} stroke={GARIS} strokeWidth={4} /></g>);
    case 'nangis': return <path d={`M ${x - 34} ${y + 22} Q ${x - 17} ${y + Math.sin(t * 20) * 6} ${x} ${y + 14} Q ${x + 17} ${y + Math.cos(t * 20) * 6} ${x + 34} ${y + 22}`} fill="none" {...g} />;
    case 'biasa': return <line x1={x - 22} y1={y + 12} x2={x + 22} y2={y + 12} {...g} />;
    default: return <path d={`M ${x - 34} ${y} Q ${x} ${y + 36} ${x + 34} ${y}`} fill="none" {...g} />;
  }
};

/** Tokoh kartun. (x,y) = pinggul. kostum: biasa | pahlawan | raja | astronot. */
export const Tokoh: React.FC<{ x: number; y: number; pose: Pose; wajah: Wajah; t: number; hadap?: 1 | -1; skala?: number; melar?: number;
  baju?: string; celana?: string; rambut?: string; kostum?: string }> =
  ({ x, y, pose, wajah, t, hadap = 1, skala = 1, melar = 1, baju = '#FF7A45', celana = '#2B3A67', rambut = '#3B2A20', kostum = 'biasa' }) => {
    const S = sendi(pose);
    const pahlawan = kostum === 'pahlawan';
    const warnaBaju = pahlawan ? '#2BB673' : kostum === 'astronot' ? '#E9EEF5' : baju;
    const warnaCelana = pahlawan ? '#2BB673' : kostum === 'astronot' ? '#E9EEF5' : celana;
    const anggota = (a: readonly [readonly [number, number], readonly [number, number]], awal: readonly [number, number], warna: string, tebal: number) => (
      <path d={`M ${awal[0]} ${awal[1]} L ${a[0][0]} ${a[0][1]} L ${a[1][0]} ${a[1][1]}`} stroke={warna} strokeWidth={tebal} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    );
    const garisLuar = (el: React.ReactNode) => el;
    const [kx, ky] = S.kepala;
    const tangan = (p: readonly [number, number]) => <circle cx={p[0]} cy={p[1]} r={22} fill={pahlawan ? '#FFD23F' : KULIT} stroke={GARIS} strokeWidth={6} />;
    const sepatu = (p: readonly [number, number]) => <ellipse cx={p[0] + 16} cy={p[1] + 8} rx={36} ry={20} fill={pahlawan ? '#FFD23F' : '#1E1E2A'} />;
    return (
      <g transform={`translate(${x} ${y}) scale(${hadap * skala} ${skala * melar}) translate(0 ${(1 - melar) * 120})`}>
        {/* jubah (di belakang badan) */}
        {(pahlawan || kostum === 'raja') && (
          <path d={`M ${S.bahu[0] - 30} ${S.bahu[1] - 10} Q ${-120 + Math.sin(t * 9) * 30} ${-40} ${-170 + Math.sin(t * 7) * 40} ${60} L ${-40} ${40} Z`}
            fill={pahlawan ? '#E5484D' : '#7B4BC4'} stroke={GARIS} strokeWidth={6} strokeLinejoin="round" />
        )}
        {/* anggota belakang */}
        {anggota(S.kb, [0, 0], GARIS, 54)}{anggota(S.kb, [0, 0], warnaCelana, 40)}{sepatu(S.kb[1])}
        {anggota(S.lb, S.bahu, GARIS, 46)}{anggota(S.lb, S.bahu, pahlawan ? warnaBaju : KULIT, 32)}{tangan(S.lb[1])}
        {/* badan */}
        <path d={`M ${-58} ${10} Q ${-74} ${-120} ${S.leher[0] - 56} ${S.leher[1] + 20} Q ${S.leher[0]} ${S.leher[1] - 6} ${S.leher[0] + 56} ${S.leher[1] + 20} Q ${74} ${-120} ${58} ${10} Q 0 ${36} ${-58} ${10} Z`}
          fill={warnaBaju} stroke={GARIS} strokeWidth={8} strokeLinejoin="round" />
        {pahlawan && <><rect x={-62} y={-30} width={124} height={22} rx={8} fill="#FFD23F" stroke={GARIS} strokeWidth={5} />
          <circle cx={S.leher[0] * 0.5} cy={-120} r={30} fill="#FFD23F" stroke={GARIS} strokeWidth={5} />
          <text x={S.leher[0] * 0.5} y={-108} textAnchor="middle" fontFamily={fontFamily} fontWeight={900} fontSize={34} fill={GARIS}>J</text></>}
        {/* anggota depan */}
        {anggota(S.kd, [0, 0], GARIS, 54)}{anggota(S.kd, [0, 0], warnaCelana, 40)}{sepatu(S.kd[1])}
        {anggota(S.ld, S.bahu, GARIS, 46)}{anggota(S.ld, S.bahu, pahlawan ? warnaBaju : KULIT, 32)}{tangan(S.ld[1])}
        {/* kepala */}
        <g>
          <circle cx={kx - 104} cy={ky + 6} r={26} fill={KULIT} stroke={GARIS} strokeWidth={6} />
          <circle cx={kx} cy={ky} r={U.kepala} fill={KULIT} stroke={GARIS} strokeWidth={8} />
          {kostum === 'astronot' ? (
            <circle cx={kx} cy={ky} r={U.kepala + 34} fill="rgba(170,220,255,.25)" stroke="#E9EEF5" strokeWidth={14} />
          ) : kostum === 'raja' ? (
            <path d={`M ${kx - 80} ${ky - 96} L ${kx - 80} ${ky - 170} L ${kx - 40} ${ky - 130} L ${kx} ${ky - 185} L ${kx + 40} ${ky - 130} L ${kx + 80} ${ky - 170} L ${kx + 80} ${ky - 96} Z`}
              fill="#FFD23F" stroke={GARIS} strokeWidth={7} strokeLinejoin="round" />
          ) : (
            <path d={`M ${kx - 112} ${ky - 30} Q ${kx - 120} ${ky - 130} ${kx - 20} ${ky - 128} L ${kx - 4} ${ky - 158} L ${kx + 18} ${ky - 124} L ${kx + 46} ${ky - 150} L ${kx + 60} ${ky - 112}
              Q ${kx + 120} ${ky - 96} ${kx + 116} ${ky - 40} Q ${kx + 60} ${ky - 82} ${kx - 112} ${ky - 30} Z`} fill={rambut} stroke={GARIS} strokeWidth={6} strokeLinejoin="round" />
          )}
          {pahlawan && <path d={`M ${kx - 100} ${ky - 30} Q ${kx + 10} ${ky - 60} ${kx + 116} ${ky - 30} L ${kx + 112} ${ky + 18} Q ${kx + 10} ${ky - 6} ${kx - 96} ${ky + 18} Z`} fill="#FFD23F" stroke={GARIS} strokeWidth={6} />}
          <Mata x={kx + 6} y={ky - 8} wajah={wajah} t={t} lirik={1} />
          <Mata x={kx + 74} y={ky - 8} wajah={wajah} t={t} lirik={1} />
          {(wajah === 'senang' || wajah === 'nyengir' || wajah === 'berbinar') && <><ellipse cx={kx - 8} cy={ky + 44} rx={16} ry={9} fill="#F48A8A" opacity={0.6} /><ellipse cx={kx + 92} cy={ky + 44} rx={14} ry={8} fill="#F48A8A" opacity={0.6} /></>}
          {wajah === 'nangis' && [0, 1].map((i) => <path key={i} d={`M ${kx + 6 + i * 68} ${ky + 18} q ${-8 + i * 16} ${40 + ((t * 120) % 60)} 0 ${90}`} stroke="#5FC3FF" strokeWidth={12} fill="none" strokeLinecap="round" opacity={0.85} />)}
          {(wajah === 'melotot' || wajah === 'teriak' || wajah === 'kaget') && <><line x1={kx - 16} y1={ky - 66} x2={kx + 26} y2={ky - 78} stroke={GARIS} strokeWidth={9} strokeLinecap="round" />
            <line x1={kx + 56} y1={ky - 78} x2={kx + 96} y2={ky - 66} stroke={GARIS} strokeWidth={9} strokeLinecap="round" /></>}
          <Mulut x={kx + 42} y={ky + 50} wajah={wajah} t={t} />
        </g>
        {garisLuar(null)}
      </g>
    );
  };

// ================= latar =================
const Latar: React.FC<{ jenis: string; geser: number }> = ({ jenis, geser }) => {
  if (jenis === 'polos') return <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 40%, #FFF3D6, #FFD9A8)' }} />;
  if (jenis === 'kamar') return (
    <AbsoluteFill style={{ background: '#F6E7D2' }}>
      <svg width={W} height={H}>
        <rect y={TANAH} width={W} height={H - TANAH} fill="#B9835A" />
        <rect x={120} y={360} width={360} height={300} rx={14} fill="#BFE6FF" stroke="#8C5A3C" strokeWidth={16} />
        <line x1={300} y1={360} x2={300} y2={660} stroke="#8C5A3C" strokeWidth={12} />
        <rect x={640} y={980} width={340} height={TANAH - 980} rx={16} fill="#7FA36B" />
        <rect x={660} y={900} width={140} height={100} rx={30} fill="#F2F2F2" />
      </svg>
    </AbsoluteFill>
  );
  const taman = jenis === 'taman';
  const pola = (lebar: number, f: (i: number) => React.ReactNode, kecepatan: number) =>
    [...Array(Math.ceil(W / lebar) + 2)].map((_, i) => <g key={i} transform={`translate(${((i * lebar - geser * kecepatan) % (W + lebar) + W + lebar) % (W + lebar) - lebar} 0)`}>{f(i)}</g>);
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, #8FD3FF 0%, #DDF3FF 62%)' }}>
      <svg width={W} height={H}>
        <circle cx={860} cy={300} r={90} fill="#FFE27A" />
        {pola(420, (i) => <g opacity={0.9}><ellipse cx={120} cy={260 + (i % 2) * 70} rx={110} ry={42} fill="#fff" /><ellipse cx={180} cy={240 + (i % 2) * 70} rx={70} ry={50} fill="#fff" /></g>, 0.15)}
        {!taman && pola(300, (i) => <rect x={20} y={TANAH - 520 - (i * 137) % 260} width={220} height={520 + (i * 137) % 260} rx={8}
          fill={['#9DB4D6', '#B7C7E0', '#8FA7CC'][i % 3]} />, 0.35)}
        {pola(360, (i) => <g><rect x={170} y={TANAH - 260} width={24} height={260} fill="#7A5232" /><circle cx={182} cy={TANAH - 300} r={taman ? 120 : 95} fill={i % 2 ? '#5FBF63' : '#4CAF50'} /></g>, 0.7)}
        <rect y={TANAH} width={W} height={H - TANAH} fill={taman ? '#7BC96F' : '#BFC6CF'} />
        {!taman && pola(160, () => <rect x={30} y={TANAH + 70} width={90} height={14} rx={7} fill="#E9EDF1" />, 1)}
      </svg>
    </AbsoluteFill>
  );
};

// ================= adegan =================
const Emoji: React.FC<{ e: string; x: number; y: number; u: number; putar?: number; s?: number }> = ({ e, x, y, u, putar = 0, s = 1 }) => (
  <div style={{ position: 'absolute', left: x - u / 2, top: y - u / 2, width: u, height: u, fontFamily: EMOJI, fontSize: u * 0.86, lineHeight: `${u}px`, textAlign: 'center',
    transform: `rotate(${putar}deg) scale(${s})` }}>{e}</div>
);

const Komik: React.FC<{ teks: string; x: number; y: number; u: number; sp: number; warna: string; getar?: number }> = ({ teks, x, y, u, sp, warna, getar = 0 }) => (
  <div style={{ position: 'absolute', left: 0, right: 0, top: y, textAlign: 'center', transform: `translateX(${x - 540}px)` }}>
    <span style={{ display: 'inline-block', fontFamily, fontWeight: 900, fontSize: u, color: warna, WebkitTextStroke: `${Math.round(u / 9)}px ${GARIS}`, paintOrder: 'stroke fill',
      transform: `scale(${sp}) rotate(${-6 + getar}deg) translate(${getar * 3}px, ${-getar * 2}px)`, letterSpacing: 2, textShadow: '0 12px 0 rgba(0,0,0,.18)' }}>{teks}</span>
  </div>
);

export const Cerita: React.FC<{ s: any; lt: number; d: number; fps: number }> = ({ s, lt, d, fps }) => {
  const aksi: AksiT[] = (s.aksi || []).map((a: any) => ({ ...a, t: Math.max(0, Math.min(1, Number(a.pada) || 0)) * d })).sort((a: AksiT, b: AksiT) => a.t - b.t);
  const sudah = aksi.filter((a) => a.t <= lt);
  const akhir = (nama: string[]) => [...sudah].reverse().find((a) => nama.includes(a.aksi));
  const pg = (t0: number, k = 200, r = 11) => spring({ frame: Math.round((lt - t0) * fps), fps, config: { damping: r, stiffness: k } });
  const tk = s.tokoh || {};

  // --- posisi & jalan ---
  let x = 0.35, dari = 0.35, mulaiGerak = -99, durGerak = 1, cepat = 1, ditempat = false, hadap: 1 | -1 = 1;
  for (const a of sudah.filter((z) => ['jalan', 'lari', 'berhenti'].includes(z.aksi))) {
    const kini = interpolate(a.t, [mulaiGerak, mulaiGerak + durGerak], [dari, x], klem);
    dari = kini;
    if (a.aksi === 'berhenti') { x = kini; ditempat = false; mulaiGerak = a.t; durGerak = 0.01; continue; }
    cepat = a.aksi === 'lari' ? 1.9 : 1;
    ditempat = a.ke === undefined || a.ke === null;
    x = ditempat ? kini : Math.max(0.15, Math.min(0.85, Number(a.ke)));
    mulaiGerak = a.t; durGerak = ditempat ? 99 : Math.max(0.6, Math.abs(x - dari) * 3.2 / cepat);
    if (!ditempat) hadap = x >= dari ? 1 : -1;
  }
  const berjalanAktif = lt >= mulaiGerak && lt < mulaiGerak + durGerak && (ditempat || Math.abs(x - dari) > 0.01);
  const px = (dari + (x - dari) * interpolate(lt, [mulaiGerak, mulaiGerak + durGerak], [0, 1], { ...klem, easing: Easing.inOut(Easing.sin) })) * W;
  const geser = ditempat && berjalanAktif ? (lt - mulaiGerak) * 260 * cepat : 0;

  // --- pose & ekspresi ---
  const pA = akhir(['pose']);
  let pose: Pose = POSE_K[String(pA?.pose ?? 'berdiri')] || POSE.berdiri;
  const pB = pA ? [...sudah].reverse().find((z) => z.aksi === 'pose' && z.t < pA.t) : undefined;
  if (pA && pB) pose = campur(POSE_K[String(pB.pose)] || POSE.berdiri, pose, interpolate(lt, [pA.t, pA.t + 0.3], [0, 1], klem));
  if (berjalanAktif) pose = siklusJalan(lt * 9 * cepat, 1.2 * cepat);
  let wajah = (String(akhir(['ekspresi'])?.wajah ?? 'senang')) as any;
  const teriak = akhir(['teriak']);
  const lamaTeriak = teriak ? lt - teriak.t : 99;
  let naik = 0, melar = 1;
  if (lamaTeriak < 2.4) {
    wajah = 'teriak';
    pose = campur(POSE_K.panik, POSE_K.angkat, (Math.sin(lamaTeriak * 14) + 1) / 2);
    naik = Math.abs(Math.sin(lamaTeriak * 9)) * 90;
    melar = 1 + Math.sin(lamaTeriak * 18) * 0.06;
  }
  const lompat = akhir(['lompat']);
  if (lompat && lt - lompat.t < 0.7) { const p = (lt - lompat.t) / 0.7; naik = Math.sin(p * Math.PI) * 220; melar = p < 0.12 ? 0.85 : p > 0.9 ? 0.88 : 1.06; }
  const y = TANAH - TINGGI_PINGGUL_K - naik + (berjalanAktif ? -Math.abs(Math.sin(lt * 9 * cepat)) * 10 : 0);
  const skala = 1;

  // --- titik tempel (koordinat dunia) ---
  const S = sendi(pose);
  const dunia = (p: readonly [number, number]) => [px + p[0] * hadap * skala, y + p[1] * skala] as const;
  const posTangan = dunia(S.ld[1]);
  const posKepala = dunia([S.kepala[0], S.kepala[1] - U.kepala - 40]);

  // --- objek ---
  const ob = akhir(['objek', 'hilang_objek']);
  let objek: React.ReactNode = null;
  const gigit = akhir(['gigit']);
  const lamaGigit = gigit ? lt - gigit.t : 99;
  if (ob && ob.aksi === 'objek') {
    const u = Number(ob.ukuran) || 110;
    const lama = lt - ob.t;
    const tuju = ob.di === 'kepala' ? posKepala : ob.di === 'tanah' ? [px + 170 * hadap, TANAH - 40] as const : ob.di === 'udara' ? [px + 200 * hadap, 700] as const : posTangan;
    let ox = tuju[0], oy = tuju[1] - (ob.di === 'tangan' ? 40 : 0), putar = 0, sk = 1;
    if (ob.gerak === 'merayap') {
      const p = interpolate(lama, [0, 1.6], [0, 1], { ...klem, easing: Easing.inOut(Easing.sin) });
      const awal = [px + 140 * hadap, TANAH - 30];
      ox = awal[0] + (tuju[0] - awal[0]) * p + Math.sin(lama * 18) * 6 * (1 - p); oy = awal[1] + (tuju[1] - 40 - awal[1]) * p;
      putar = Math.sin(lama * 20) * 14;
    } else if (ob.gerak === 'jatuh') {
      const p = interpolate(lama, [0, 0.7], [0, 1], { ...klem, easing: Easing.in(Easing.quad) });
      oy = -150 + (oy + 150) * p; putar = p * 360;
    } else if (ob.gerak === 'terbang') {
      ox += Math.sin(lama * 3) * 120; oy += Math.cos(lama * 4) * 60 - 200;
    } else sk = pg(ob.t, 260, 9);
    if (lamaGigit < 1.2) { sk *= 1 + Math.abs(Math.sin(lamaGigit * 30)) * 0.25 * (1 - lamaGigit / 1.2); putar += Math.sin(lamaGigit * 50) * 20; }
    objek = <Emoji e={String(ob.emoji || '❓')} x={ox} y={oy} u={u} putar={putar} s={sk} />;
  }

  // --- khayalan ---
  const kh = akhir(['khayal', 'khayal_selesai']);
  let khayalan: React.ReactNode = null;
  if (kh) {
    const lama = lt - kh.t;
    const selesai = kh.aksi === 'khayal_selesai';
    const asal = sudah.filter((z) => z.aksi === 'khayal').pop();
    const besar = selesai ? interpolate(lama, [0, 0.25], [1, 1.35], klem) : pg(kh.t + 0.35, 160, 12);
    const alpha = selesai ? interpolate(lama, [0, 0.25], [1, 0], klem) : 1;
    if (asal && alpha > 0) {
      const cx = 540, cy = 560;
      const awan = [...Array(9)].map((_, i) => { const a = (i / 9) * Math.PI * 2; return <circle key={i} cx={cx + Math.cos(a) * 330} cy={cy + Math.sin(a) * 250} r={120 + Math.sin(lt * 3 + i) * 8} fill="#FFFFFF" />; });
      khayalan = (
        <>
          <svg width={W} height={H} style={{ position: 'absolute' }} opacity={alpha}>
            {/* gelembung kecil dari kepala */}
            {[0, 1, 2].map((i) => <circle key={i} cx={posKepala[0] + (cx - posKepala[0]) * (0.2 + i * 0.22)} cy={posKepala[1] + (cy + 260 - posKepala[1]) * (0.2 + i * 0.22)}
              r={(18 + i * 14) * Math.min(1, pg(asal.t + i * 0.1, 260, 12))} fill="#fff" stroke="#D9E3F0" strokeWidth={6} />)}
            <g transform={`translate(${cx} ${cy}) scale(${besar}) translate(${-cx} ${-cy})`}>
              {awan}
              <ellipse cx={cx} cy={cy} rx={380} ry={290} fill="#FFFFFF" />
              <ellipse cx={cx} cy={cy} rx={340} ry={250} fill="url(#mimpi)" />
              <defs><radialGradient id="mimpi"><stop offset="0" stopColor="#FFF4C2" /><stop offset="1" stopColor="#FFD6F2" /></radialGradient></defs>
              {[...Array(10)].map((_, i) => <path key={i} transform={`translate(${cx + Math.cos(i * 0.63 + lt) * 260} ${cy + Math.sin(i * 0.9 + lt) * 180}) scale(${0.6 + 0.4 * Math.sin(lt * 5 + i)})`}
                d="M0 -18 L5 -5 L18 0 L5 5 L0 18 L-5 5 L-18 0 L-5 -5 Z" fill="#FFC531" />)}
              <g transform={`translate(${cx - 120} ${cy + 130}) scale(0.62)`}>
                <Tokoh x={0} y={0} pose={campur(POSE_K.pahlawan, POSE_K.angkat, (Math.sin(lt * 3) + 1) / 4)} wajah="berbinar" t={lt} kostum={String(asal.kostum || 'pahlawan')} baju={tk.baju} rambut={tk.rambut} />
              </g>
              {asal.emoji && <foreignObject x={cx + 90} y={cy - 160} width={200} height={200}><div style={{ fontFamily: EMOJI, fontSize: 150, lineHeight: '200px', textAlign: 'center' }}>{String(asal.emoji)}</div></foreignObject>}
            </g>
          </svg>
          {asal.teks && !selesai && <Komik teks={String(asal.teks)} x={640} y={760} u={66} sp={pg(asal.t + 0.6, 220, 10) * besar} warna="#FFD23F" />}
        </>
      );
    }
    if (selesai && lama < 0.7) khayalan = <>{khayalan}<Komik teks="POP!" x={540} y={480} u={150} sp={pg(kh.t, 300, 8)} warna="#FFFFFF" /></>;
  }

  // --- teks komik: teriak / bunyi / bicara / nyut ---
  const bunyi = akhir(['bunyi']);
  const bicara = akhir(['bicara']);
  const getar = lamaTeriak < 2.4 ? (random(`t${Math.round(lt * 30)}`) - 0.5) * 16 : 0;

  // --- kamera ---
  const zm = akhir(['zoom']);
  const zoomKe = zm?.ke === 'wajah' ? 1.6 : 1;
  const zoomDari = zm ? (([...sudah].reverse().find((z) => z.aksi === 'zoom' && z.t < zm.t)?.ke === 'wajah') ? 1.6 : 1) : 1;
  let zoom = zm ? interpolate(lt, [zm.t, zm.t + 0.35], [zoomDari, zoomKe], { ...klem, easing: Easing.out(Easing.cubic) }) : 1;
  if (lamaTeriak < 0.5) zoom = Math.max(zoom, interpolate(lamaTeriak, [0, 0.12], [1, 1.35], klem));
  else if (lamaTeriak < 2.4) zoom = Math.max(zoom, 1.35);
  const fokus = zoom > 1.01 ? posKepala : [540, 960];
  // geser kamera ke wajah, tapi jangan sampai keluar dari gambar (tidak ada tepi kosong)
  const tx = Math.max(W - W * zoom, Math.min(0, 540 - fokus[0] * zoom));
  const ty = Math.max(H - H * zoom, Math.min(0, 900 - fokus[1] * zoom));
  const kamera = `translate(${tx}px, ${ty}px) scale(${zoom})`;

  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translate(${getar}px, ${getar * 0.7}px)` }}>
        <AbsoluteFill style={{ transformOrigin: '0 0', transform: zoom > 1.01 ? kamera : undefined }}>
          <Latar jenis={String(s.latar || 'jalan')} geser={geser} />
          <svg width={W} height={H} style={{ position: 'absolute' }}>
            <ellipse cx={px} cy={TANAH + 10} rx={130 - naik / 3} ry={22} fill="#000" opacity={0.13} />
            <Tokoh x={px} y={y} pose={pose} wajah={wajah} t={lt} hadap={hadap} melar={melar} baju={tk.baju} celana={tk.celana} rambut={tk.rambut} />
          </svg>
          {objek}
          {lamaGigit < 1.4 && <Komik teks="NYUT!" x={posTangan[0] + 60 * hadap} y={posTangan[1] - 230} u={110} sp={pg(gigit!.t, 320, 8)} warna="#FF4D5E" />}
          {bicara && lt - bicara.t < 2.6 && (
            <div style={{ position: 'absolute', left: Math.max(30, Math.min(W - 520, posKepala[0] - 120)), top: posKepala[1] - 290, width: 490, transform: `scale(${pg(bicara.t, 240, 11)})`,
              transformOrigin: '30% 100%', background: '#fff', border: `7px solid ${GARIS}`, borderRadius: 36, padding: '24px 30px', fontFamily, fontWeight: 900, fontSize: 48, color: GARIS }}>
              {String(bicara.teks)}
            </div>
          )}
        </AbsoluteFill>
        {khayalan}
        {lamaTeriak < 2.4 && (() => {
          const tks = String(teriak!.teks || 'AHHHHH!');
          return <Komik teks={tks} x={540} y={300} u={Math.min(190, Math.floor(1500 / Math.max(4, tks.length)))} sp={pg(teriak!.t, 320, 7)} warna="#FFD23F" getar={getar} />;
        })()}
        {bunyi && lt - bunyi.t < 2 && <Komik teks={String(bunyi.teks)} x={540} y={420} u={110} sp={pg(bunyi.t, 260, 9)} warna="#FFFFFF" />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
