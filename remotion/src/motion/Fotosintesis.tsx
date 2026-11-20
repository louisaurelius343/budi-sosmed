// Explainer gaya motion graphics: shot berganti tiap kalimat dengan whip-pan, kamera terus bergerak,
// ilustrasi vektor (digambar sendiri), partikel, teks kinetik, efek suara whoosh/pop, narasi + caption.
// Tiap "beat" = satu kalimat narasi; waktunya dari suara (motion.py).
import React from 'react';
import { AbsoluteFill, Audio, Easing, Sequence, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { fontFamily } from '../font';
import { Caption, Kata } from '../pelajaran/Pelajaran';
import { POSE, Stickman, campur } from '../stickman/Rig';


export type Beat = { mulai: number; durasi: number; narasi: string };
export type PropsMotion = { audio: string; durasi: number; beats: Beat[]; kata: Kata[]; akun?: string };

const W = 1080, H = 1920;
const C = { latar1: '#0B1F1A', latar2: '#0F3B2E', daun: '#3DDC84', daunTua: '#1E9E5A', batang: '#2E8B57', kuning: '#FFC531', biru: '#38B6FF',
  abu: '#C3CDD3', merah: '#FF5C5C', putih: '#F5FFF9', tanah: '#6B4A2F', pot: '#E07A4F', lime: '#B6F23D' };
const klem = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };
const lerp = (t: number, a: number, b: number, dari: number, ke: number, e = Easing.out(Easing.cubic)) => interpolate(t, [a, b], [dari, ke], { ...klem, easing: e });
const pegas = (lt: number, mulai: number, fps: number, kaku = 180, redam = 12) => spring({ frame: Math.round((lt - mulai) * fps), fps, config: { damping: redam, stiffness: kaku } });

// ================= elemen visual =================

/** Teks kinetik: huruf muncul berurutan dengan pantulan. */
const TeksPop: React.FC<{ teks: string; lt: number; mulai: number; y: number; ukuran: number; warna?: string; jeda?: number; fps: number }> =
  ({ teks, lt, mulai, y, ukuran, warna = C.putih, jeda = 0.035, fps }) => (
    <div style={{ position: 'absolute', top: y, width: '100%', textAlign: 'center', fontFamily, fontWeight: 900, fontSize: ukuran, color: warna, letterSpacing: 1,
      textShadow: '0 12px 40px rgba(0,0,0,.45)', whiteSpace: 'pre' }}>
      {[...teks].map((h, i) => {
        const s = pegas(lt, mulai + i * jeda, fps, 260, 11);
        return <span key={i} style={{ display: 'inline-block', transform: `translateY(${(1 - s) * 70}px) scale(${0.4 + 0.6 * s}) rotate(${(1 - s) * -12}deg)`, opacity: Math.min(1, s * 2) }}>{h}</span>;
      })}
    </div>
  );

const Chip: React.FC<{ teks: string; warna: string; lt: number; mulai: number; x: number; y: number; fps: number }> = ({ teks, warna, lt, mulai, x, y, fps }) => {
  const s = pegas(lt, mulai, fps, 220, 12);
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, -50%) scale(${s})`, background: warna, color: '#0B1F1A',
      fontFamily, fontWeight: 900, fontSize: 54, padding: '14px 34px', borderRadius: 999, boxShadow: `0 0 0 6px rgba(255,255,255,.12), 0 16px 40px ${warna}66` }}>{teks}</div>
  );
};

const Daun: React.FC<{ x: number; y: number; s: number; putar: number; warna?: string }> = ({ x, y, s, putar, warna = C.daun }) => (
  <g transform={`translate(${x} ${y}) rotate(${putar}) scale(${s})`}>
    <path d="M0 0 C 50 -75, 190 -75, 240 0 C 190 75, 50 75, 0 0 Z" fill={warna} />
    <path d="M0 0 C 50 -75, 190 -75, 240 0 C 190 75, 50 75, 0 0 Z" fill="url(#kilapDaun)" />
    <path d="M 10 0 L 225 0" stroke={C.daunTua} strokeWidth={7} strokeLinecap="round" />
    {[60, 110, 160].map((k) => <path key={k} d={`M ${k} 0 L ${k + 32} -30 M ${k} 0 L ${k + 32} 30`} stroke={C.daunTua} strokeWidth={5} strokeLinecap="round" />)}
  </g>
);

/** Tanaman dalam pot. tumbuh 0..1 menggambar batang lalu memunculkan daun. akar = tampilkan akar di tanah. */
const Tanaman: React.FC<{ x: number; y: number; tumbuh: number; skala?: number; akar?: number; denyut?: number }> = ({ x, y, tumbuh, skala = 1, akar = 0, denyut = 0 }) => {
  const tinggi = 560;
  const batang = `M 0 0 C -30 -${tinggi * 0.35}, 30 -${tinggi * 0.65}, 0 -${tinggi}`;
  const daun = [
    { h: 0.38, sisi: -1, a: 0.35 }, { h: 0.55, sisi: 1, a: 0.5 }, { h: 0.72, sisi: -1, a: 0.65 }, { h: 0.88, sisi: 1, a: 0.78 }, { h: 1.0, sisi: -1, a: 0.9 },
  ];
  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      {/* akar (potongan tanah) */}
      {akar > 0 && (
        <g opacity={akar}>
          {[-70, -30, 10, 50, 85].map((dx, i) => (
            <path key={i} d={`M 0 40 C ${dx * 0.4} 90, ${dx} 120, ${dx * 1.2} ${170 + (i % 2) * 30}`} stroke="#D9B48A" strokeWidth={8} fill="none" strokeLinecap="round"
              strokeDasharray={260} strokeDashoffset={260 * (1 - akar)} />
          ))}
        </g>
      )}
      {/* pot */}
      <path d="M -150 0 L 150 0 L 120 230 L -120 230 Z" fill={C.pot} />
      <rect x={-170} y={-24} width={340} height={44} rx={14} fill="#F08F63" />
      <ellipse cx={0} cy={0} rx={140} ry={16} fill={C.tanah} />
      {/* batang tergambar dari bawah ke atas */}
      <path d={batang} stroke={C.batang} strokeWidth={22} fill="none" strokeLinecap="round" strokeDasharray={tinggi + 60} strokeDashoffset={(tinggi + 60) * (1 - Math.min(1, tumbuh * 1.4))} />
      {daun.map((d, i) => {
        const s = interpolate(tumbuh, [d.a, Math.min(1, d.a + 0.25)], [0, 1], { ...klem, easing: Easing.out(Easing.back(2.2)) });
        const py = -tinggi * d.h;
        const px = Math.sin(d.h * Math.PI * 1.2) * 18;
        return <Daun key={i} x={px} y={py} s={s * (0.62 + 0.04 * Math.sin(denyut * 6 + i))} putar={d.sisi < 0 ? 200 : -20} />;
      })}
    </g>
  );
};

const Matahari: React.FC<{ x: number; y: number; s: number; putar: number }> = ({ x, y, s, putar }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle r={210} fill={C.kuning} opacity={0.12} />
    <circle r={160} fill={C.kuning} opacity={0.18} />
    <g transform={`rotate(${putar})`}>
      {[...Array(12)].map((_, i) => <rect key={i} x={-10} y={-175} width={20} height={52} rx={10} fill={C.kuning} transform={`rotate(${i * 30})`} />)}
    </g>
    <circle r={105} fill={C.kuning} />
    <circle r={105} fill="url(#kilapBulat)" />
  </g>
);

/** Molekul: CO2 (C abu + 2 O merah), O2 (2 O merah), H2O (O merah + 2 H putih). */
const Molekul: React.FC<{ jenis: 'CO2' | 'O2' | 'H2O'; x: number; y: number; s?: number; putar?: number; alpha?: number }> = ({ jenis, x, y, s = 1, putar = 0, alpha = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${putar}) scale(${s})`} opacity={alpha}>
    {jenis === 'CO2' && (<><circle cx={-46} r={30} fill={C.merah} /><circle cx={46} r={30} fill={C.merah} /><circle r={36} fill="#5B6670" /></>)}
    {jenis === 'O2' && (<><circle cx={-24} r={32} fill={C.merah} /><circle cx={24} r={32} fill={C.merah} /></>)}
    {jenis === 'H2O' && (<><circle cx={-34} cy={-22} r={20} fill={C.putih} /><circle cx={34} cy={-22} r={20} fill={C.putih} /><circle r={34} fill={C.biru} /></>)}
  </g>
);

const Tetes: React.FC<{ x: number; y: number; s: number; alpha?: number }> = ({ x, y, s, alpha = 1 }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} opacity={alpha} d="M 0 -40 C 18 -14, 30 4, 30 18 A 30 30 0 1 1 -30 18 C -30 4, -18 -14, 0 -40 Z" fill={C.biru} />
);

const Glukosa: React.FC<{ x: number; y: number; s: number; putar: number }> = ({ x, y, s, putar }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle r={210} fill={C.lime} opacity={0.12} />
    <g transform={`rotate(${putar})`}>
      <polygon points={[...Array(6)].map((_, i) => `${Math.cos((i * Math.PI) / 3) * 150},${Math.sin((i * Math.PI) / 3) * 150}`).join(' ')} fill="none" stroke={C.lime} strokeWidth={22} strokeLinejoin="round" />
      {[...Array(6)].map((_, i) => <circle key={i} cx={Math.cos((i * Math.PI) / 3) * 150} cy={Math.sin((i * Math.PI) / 3) * 150} r={24} fill={i === 0 ? C.merah : '#5B6670'} />)}
    </g>
  </g>
);

const Defs: React.FC = () => (
  <defs>
    <linearGradient id="kilapDaun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity={0.28} /><stop offset="0.5" stopColor="#fff" stopOpacity={0} /></linearGradient>
    <radialGradient id="kilapBulat" cx="0.35" cy="0.3" r="0.7"><stop offset="0" stopColor="#fff" stopOpacity={0.45} /><stop offset="0.6" stopColor="#fff" stopOpacity={0} /></radialGradient>
  </defs>
);

/** Latar: gradasi + debu cahaya yang melayang pelan (memberi kedalaman). */
const Latar: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 38%, ${C.latar2}, ${C.latar1} 70%)` }}>
    <svg width={W} height={H}>
      {[...Array(40)].map((_, i) => {
        const x = (random(`dx${i}`) * W + t * (10 + random(`vx${i}`) * 25)) % W;
        const y = (random(`dy${i}`) * H - t * (20 + random(`vy${i}`) * 40) + H * 10) % H;
        return <circle key={i} cx={x} cy={y} r={2 + random(`r${i}`) * 4} fill={C.lime} opacity={0.08 + random(`o${i}`) * 0.18} />;
      })}
    </svg>
  </AbsoluteFill>
);

// ================= shot =================
type ShotProps = { lt: number; d: number; fps: number };

const shot: ((p: ShotProps) => React.ReactNode)[] = [
  // 1. Hook: "Tumbuhan nggak pernah makan. Terus, energinya dari mana?"
  ({ lt, d, fps }) => {
    const tanya = pegas(lt, d * 0.55, fps, 200, 8);
    return (<>
      <TeksPop teks="TUMBUHAN" lt={lt} mulai={0} y={250} ukuran={140} fps={fps} />
      <TeksPop teks={'nggak pernah makan'} lt={lt} mulai={0.45} y={420} ukuran={68} warna={C.lime} fps={fps} jeda={0.02} />
      <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
        <Tanaman x={540} y={1330} tumbuh={lerp(lt, 0.2, 1.8, 0, 1, Easing.inOut(Easing.cubic))} denyut={lt} />
      </svg>
      <div style={{ position: 'absolute', left: 720, top: 640, fontFamily, fontWeight: 900, fontSize: 260, color: C.kuning,
        transform: `scale(${tanya}) rotate(${Math.sin(lt * 6) * 10}deg)`, textShadow: '0 16px 50px rgba(0,0,0,.5)' }}>?</div>
    </>);
  },
  // 2. "Jawabannya: fotosintesis. Dapur pribadi milik tumbuhan!"
  ({ lt, d, fps }) => {
    const garis = lerp(lt, 0.7, 1.2, 0, 1);
    return (<>
      <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
        <g transform={`translate(540 980) rotate(${lt * 12}) scale(${pegas(lt, 0, fps, 120, 14) * 2.6})`} opacity={0.35}><Daun x={-120} y={0} s={1} putar={0} /></g>
      </svg>
      <TeksPop teks="FOTOSINTESIS" lt={lt} mulai={0.15} y={760} ukuran={118} warna={C.lime} fps={fps} jeda={0.045} />
      <div style={{ position: 'absolute', top: 920, left: 540 - 380 * garis, width: 760 * garis, height: 12, borderRadius: 6, background: C.kuning }} />
      <TeksPop teks="dapur pribadi tumbuhan" lt={lt} mulai={d * 0.5} y={990} ukuran={62} fps={fps} jeda={0.02} />
    </>);
  },
  // 3. "Bahan pertama: cahaya matahari."
  ({ lt, d, fps }) => {
    const sm = pegas(lt, 0, fps, 120, 13);
    const sinar = lerp(lt, 0.5, 1.3, 0, 1);
    return (<>
      <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
        <Matahari x={interpolate(sm, [0, 1], [1300, 800])} y={interpolate(sm, [0, 1], [-200, 420])} s={1} putar={lt * 40} />
        {[0, 1, 2].map((i) => (
          <line key={i} x1={760 - i * 30} y1={500 + i * 40} x2={760 - i * 30 - (420 - i * 40) * sinar} y2={500 + i * 40 + 520 * sinar}
            stroke={C.kuning} strokeWidth={14} strokeLinecap="round" strokeDasharray="30 26" strokeDashoffset={-lt * 120} opacity={0.85} />
        ))}
        <Tanaman x={330} y={1380} tumbuh={1} denyut={lt} skala={0.9} />
      </svg>
      <TeksPop teks="1" lt={lt} mulai={0} y={180} ukuran={150} warna={C.kuning} fps={fps} />
      <Chip teks="CAHAYA" warna={C.kuning} lt={lt} mulai={d * 0.35} x={760} y={760} fps={fps} />
    </>);
  },
  // 4. "Kedua: air, yang diserap akar lalu naik ke daun."
  ({ lt, d, fps }) => (<>
    <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
      <Tanaman x={540} y={1180} tumbuh={1} denyut={lt} akar={lerp(lt, 0.2, 1.0, 0, 1)} />
      {/* tetes air mengalir dari akar naik ke daun */}
      {[...Array(7)].map((_, i) => {
        const p = ((lt * 0.55 + i / 7) % 1);
        const y = 1180 + 160 - p * 720;
        const muncul = lerp(lt, 0.6, 1.0, 0, 1);
        return <Tetes key={i} x={540 + Math.sin(p * Math.PI * 2) * 22} y={y} s={0.55 + 0.25 * Math.sin(p * Math.PI)} alpha={muncul * Math.sin(p * Math.PI)} />;
      })}
    </svg>
    <TeksPop teks="2" lt={lt} mulai={0} y={180} ukuran={150} warna={C.biru} fps={fps} />
    <Chip teks="AIR" warna={C.biru} lt={lt} mulai={0.25} x={800} y={420} fps={fps} />
  </>),
  // 5. "Ketiga: karbon dioksida dari udara."
  ({ lt, fps }) => (<>
    <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
      <Tanaman x={540} y={1380} tumbuh={1} denyut={lt} />
      {[...Array(8)].map((_, i) => {
        const kiri = i % 2 === 0;
        const mulai = 0.15 + i * 0.12;
        const p = lerp(lt, mulai, mulai + 1.6, 0, 1, Easing.inOut(Easing.sin));
        const x0 = kiri ? -120 : W + 120, y0 = 500 + (i * 97) % 520;
        const x1 = 540 + (kiri ? -150 : 150), y1 = 960 + ((i * 53) % 260) - 130;
        return <Molekul key={i} jenis="CO2" x={x0 + (x1 - x0) * p} y={y0 + (y1 - y0) * p + Math.sin(lt * 3 + i) * 18} s={0.9} putar={lt * 60 + i * 40} alpha={1 - lerp(p, 0.85, 1, 0, 1)} />;
      })}
    </svg>
    <TeksPop teks="3" lt={lt} mulai={0} y={180} ukuran={150} warna={C.abu} fps={fps} />
    <Chip teks="CO₂" warna={C.abu} lt={lt} mulai={0.3} x={540} y={420} fps={fps} />
  </>),
  // 6. "Di dalam daun, klorofil mengolah semuanya menjadi gula, yaitu glukosa."
  ({ lt, d, fps }) => {
    const masuk = lerp(lt, d * 0.18, d * 0.5, 0, 1, Easing.in(Easing.cubic));
    const g = pegas(lt, d * 0.55, fps, 170, 9);
    const kilat = interpolate(lt, [d * 0.5, d * 0.53, d * 0.7], [0, 0.7, 0], klem);
    const sumber = [{ x: 180, y: 520, j: 'sun' }, { x: 900, y: 560, j: 'air' }, { x: 540, y: 1450, j: 'co2' }];
    return (<>
      <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
        {/* daun raksasa (zoom ke dalam daun) */}
        <g opacity={0.9}><Daun x={-60} y={960} s={4.9} putar={-8} /></g>
        {/* kloroplas berdenyut */}
        {[...Array(9)].map((_, i) => (
          <ellipse key={i} cx={200 + (i % 3) * 340} cy={700 + Math.floor(i / 3) * 260} rx={70 + 8 * Math.sin(lt * 4 + i)} ry={40} fill={C.daunTua} stroke="#7CF0A8" strokeWidth={6}
            opacity={0.85 * (1 - g * 0.6)} transform={`rotate(${20 + i * 15} ${200 + (i % 3) * 340} ${700 + Math.floor(i / 3) * 260})`} />
        ))}
        {/* bahan terbang ke tengah */}
        {masuk < 1 && sumber.map((s, i) => {
          const x = s.x + (540 - s.x) * masuk, y = s.y + (960 - s.y) * masuk;
          return s.j === 'sun' ? <Matahari key={i} x={x} y={y} s={0.45 * (1 - masuk * 0.6)} putar={lt * 90} />
            : s.j === 'air' ? <Tetes key={i} x={x} y={y} s={1.4 * (1 - masuk * 0.5)} /> : <Molekul key={i} jenis="CO2" x={x} y={y} s={1.3 * (1 - masuk * 0.5)} putar={lt * 90} />;
        })}
        {g > 0.01 && <Glukosa x={540} y={960} s={g} putar={lt * 25} />}
      </svg>
      <TeksPop teks="KLOROFIL" lt={lt} mulai={0.1} y={200} ukuran={110} warna={C.daun} fps={fps} />
      {g > 0.01 && <Chip teks="GLUKOSA" warna={C.lime} lt={lt} mulai={d * 0.62} x={540} y={1260} fps={fps} />}
      {kilat > 0 && <AbsoluteFill style={{ background: '#fff', opacity: kilat }} />}
    </>);
  },
  // 7. "Sisanya, oksigen, dilepas ke udara. Dan itulah yang kita hirup!"
  ({ lt, d, fps }) => {
    const hirup = (Math.sin(lt * 3) + 1) / 2;
    return (<>
      <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
        <Tanaman x={300} y={1420} tumbuh={1} denyut={lt} skala={0.85} />
        {[...Array(10)].map((_, i) => {
          const mulai = 0.1 + i * 0.2;
          const p = lerp(lt, mulai, mulai + 1.8, 0, 1, Easing.inOut(Easing.sin));
          const x0 = 300 + ((i * 41) % 140) - 70, y0 = 900;
          const kePerson = i % 2 === 0 && lt > d * 0.45;
          const x1 = kePerson ? 800 : x0 + ((i * 71) % 300) - 150, y1 = kePerson ? 1000 : 260;
          return <Molekul key={i} jenis="O2" x={x0 + (x1 - x0) * p} y={y0 + (y1 - y0) * p + Math.sin(lt * 4 + i) * 20} s={0.85} putar={lt * 50 + i * 30} alpha={1 - lerp(p, 0.8, 1, 0, 1)} />;
        })}
        <g transform={`translate(0 ${-hirup * 6})`}>
          <Stickman x={820} y={1230} pose={campur(POSE.berdiri, POSE.angkat, lerp(lt, d * 0.55, d * 0.75, 0, 1) * 0.55)} hadap={-1} wajah="senang" warna={C.putih} aksen={C.lime} />
        </g>
      </svg>
      <Chip teks="OKSIGEN" warna={C.merah} lt={lt} mulai={0.25} x={540} y={300} fps={fps} />
    </>);
  },
  // 8. Rumus: "Rumusnya: karbon dioksida dan air, dengan bantuan cahaya, menjadi glukosa dan oksigen."
  ({ lt, d, fps }) => {
    const ikon = [
      { el: (s: number) => <Molekul jenis="CO2" x={0} y={0} s={s} />, t: 0.15 },
      { el: (s: number) => <Tetes x={0} y={0} s={s * 1.3} />, t: 0.28 },
      { el: (s: number) => <Glukosa x={0} y={0} s={s * 0.42} putar={lt * 30} />, t: 0.62 },
      { el: (s: number) => <Molekul jenis="O2" x={0} y={0} s={s} />, t: 0.78 },
    ];
    const posX = [150, 380, 700, 930];
    const panah = lerp(lt, d * 0.45, d * 0.58, 0, 1);
    return (<>
      <TeksPop teks="RUMUSNYA" lt={lt} mulai={0} y={330} ukuran={110} fps={fps} />
      <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
        {ikon.map((k, i) => <g key={i} transform={`translate(${posX[i]} 900)`}>{k.el(pegas(lt, d * k.t, fps, 220, 10))}</g>)}
        {[265, 815].map((x, i) => <text key={i} x={x} y={925} textAnchor="middle" fontFamily={fontFamily} fontWeight={900} fontSize={80} fill={C.putih}
          opacity={pegas(lt, d * (i ? 0.72 : 0.22), fps)}>+</text>)}
        {/* panah tergambar, dengan matahari kecil di atasnya */}
        <line x1={480} y1={900} x2={480 + 120 * panah} y2={900} stroke={C.kuning} strokeWidth={14} strokeLinecap="round" />
        {panah > 0.95 && <path d="M 600 870 L 640 900 L 600 930" stroke={C.kuning} strokeWidth={14} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        <g transform="translate(540 780)"><Matahari x={0} y={0} s={0.28 * pegas(lt, d * 0.5, fps)} putar={lt * 60} /></g>
      </svg>
      <div style={{ position: 'absolute', top: 1110, width: '100%', textAlign: 'center', fontFamily, fontWeight: 800, fontSize: 54, color: C.putih,
        opacity: lerp(lt, d * 0.85, d * 0.95, 0, 1), letterSpacing: 1 }}>6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂</div>
    </>);
  },
  // 9. Penutup: "Jadi, setiap napasmu ada kerja keras daun di baliknya."
  ({ lt, d, fps }) => (<>
    <svg width={W} height={H} style={{ position: 'absolute' }}><Defs />
      {[...Array(6)].map((_, i) => (
        <g key={i} transform={`translate(540 960) rotate(${i * 60 + lt * 20})`}>
          <Daun x={60} y={0} s={pegas(lt, 0.1 + i * 0.07, fps, 160, 11) * 1.1} putar={0} />
        </g>
      ))}
    </svg>
    <TeksPop teks="SETIAP NAPASMU" lt={lt} mulai={0.1} y={330} ukuran={100} fps={fps} jeda={0.03} />
    <TeksPop teks="= KERJA DAUN" lt={lt} mulai={d * 0.45} y={1300} ukuran={110} warna={C.lime} fps={fps} />
  </>),
];

// ================= penyusun =================
const WHIP = 0.28; // detik transisi

export const Fotosintesis: React.FC<PropsMotion> = ({ audio, beats, kata, akun }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: C.latar1 }}>
      <Latar t={t} />
      {beats.map((b, i) => {
        const lt = t - b.mulai;
        if (lt < -WHIP || lt > b.durasi + WHIP || !shot[i]) return null;
        // whip-pan: masuk dari kanan, keluar ke kiri, dengan blur gerak
        const masuk = interpolate(lt, [-WHIP, 0], [1, 0], { ...klem, easing: Easing.out(Easing.cubic) });
        const keluar = interpolate(lt, [b.durasi, b.durasi + WHIP], [0, 1], { ...klem, easing: Easing.in(Easing.cubic) });
        const x = masuk * W - keluar * W;
        const blur = (masuk + keluar) * 40;
        // kamera: dorong pelan + sedikit miring
        const zoom = 1 + 0.07 * Math.min(1, Math.max(0, lt / b.durasi));
        const miring = (i % 2 ? -1 : 1) * 0.8 * Math.min(1, Math.max(0, lt / b.durasi));
        return (
          <AbsoluteFill key={i} style={{ transform: `translateX(${x}px) scale(${zoom}) rotate(${miring}deg)`, filter: blur > 0.5 ? `blur(${blur}px)` : undefined }}>
            {shot[i]({ lt, d: b.durasi, fps })}
          </AbsoluteFill>
        );
      })}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 72%, rgba(0,0,0,.55) 100%)' }} />
      <Caption kata={kata} t={t} fps={fps} />
      {akun ? <div style={{ position: 'absolute', bottom: 40, width: '100%', textAlign: 'center', fontFamily, fontWeight: 800, fontSize: 34, color: 'rgba(255,255,255,.6)' }}>{akun}</div> : null}
      {/* audio: narasi + whoosh di setiap pergantian shot + pop saat glukosa & rumus */}
      {audio ? <Audio src={staticFile(audio)} /> : null}
      {beats.slice(1).map((b, i) => (
        <Sequence key={`w${i}`} from={Math.max(0, Math.round((b.mulai - WHIP) * fps))} durationInFrames={Math.round(fps * 0.8)}>
          <Audio src={staticFile('sfx/whoosh.wav')} volume={0.45} />
        </Sequence>
      ))}
      {[[5, 0.55], [7, 0.15], [7, 0.28], [7, 0.62], [7, 0.78]].map(([i, p], k) => beats[i] && (
        <Sequence key={`p${k}`} from={Math.round((beats[i].mulai + beats[i].durasi * p) * fps)} durationInFrames={Math.round(fps * 0.5)}>
          <Audio src={staticFile('sfx/pop.wav')} volume={0.5} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
