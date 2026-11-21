// Explainer generik gaya motion graphics, digerakkan STORYBOARD (data). Tiap shot = satu kalimat narasi.
// Jenis shot: judul, mitos, angka, daftar, banding, kurva, alur, dialog, fokus, penutup.
// Tambahan per shot: stempel (teks komik besar), efek: kilat | goyang | konfeti.
// Ikon memakai emoji berwarna (Segoe UI Emoji), jadi topik apa pun punya ikon tanpa menggambar.
import React from 'react';
import { AbsoluteFill, Audio, Easing, Sequence, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { fontFamily } from '../font';
import { POSE, Stickman, campur } from '../stickman/Rig';
import { Cerita } from './Kartun';
import { GAYA_TEKS, GarisWaktu, TeksGsap } from './Gsap';

const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

export type Kata = { teks: string; mulai: number; akhir: number };
export type Shot = { tipe: string; narasi: string; mulai: number; durasi: number; [k: string]: any };
export type PropsExplainer = { judul: string; tema?: string; audio: string; durasi: number; shots: Shot[]; kata: Kata[]; akun?: string };

const TEMA: Record<string, { a: string; b: string; aksen: string; aksen2: string }> = {
  hijau: { a: '#0B1F1A', b: '#0F3B2E', aksen: '#B6F23D', aksen2: '#3DDC84' },
  biru: { a: '#0A1428', b: '#13315C', aksen: '#4FD1FF', aksen2: '#FFC531' },
  ungu: { a: '#160F2A', b: '#35195E', aksen: '#C38BFF', aksen2: '#FF7AC6' },
  oranye: { a: '#1F120A', b: '#4A2410', aksen: '#FFB238', aksen2: '#FF6B3D' },
  merah: { a: '#1E0B0F', b: '#4A1420', aksen: '#FF5C7A', aksen2: '#FFD166' },
};
const PUTIH = '#F7FBFF', GELAP = '#10141A', MERAH = '#FF4D5E', HIJAU = '#2BD67B';
const W = 1080, H = 1920, WHIP = 0.28;
const klem = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };
const lerp = (t: number, a: number, b: number, dari: number, ke: number, e = Easing.out(Easing.cubic)) => interpolate(t, [a, b], [dari, ke], { ...klem, easing: e });
const pegas = (lt: number, mulai: number, fps: number, kaku = 180, redam = 12) => spring({ frame: Math.round((lt - mulai) * fps), fps, config: { damping: redam, stiffness: kaku } });

type Ctx = { lt: number; d: number; fps: number; T: (typeof TEMA)['hijau']; s: Shot };

// ================= elemen dasar =================
function pecahBaris(teks: string, maks: number) {
  const baris: string[] = [];
  let cur = '';
  for (const k of String(teks || '').split(/\s+/)) {
    if (cur && (cur + ' ' + k).length > maks) { baris.push(cur); cur = k; } else cur = cur ? `${cur} ${k}` : k;
  }
  if (cur) baris.push(cur);
  return baris;
}

/** Teks kinetik multi-baris: huruf muncul berurutan dengan pantulan. */
const TeksPop: React.FC<{ c: Ctx; teks: string; mulai: number; y: number; ukuran: number; warna?: string; maks?: number; jeda?: number; tebal?: number }> =
  ({ c, teks, mulai, y, ukuran, warna = PUTIH, maks = 14, jeda = 0.028, tebal = 900 }) => {
    const baris = pecahBaris(teks, maks);
    // kecilkan otomatis kalau ada baris/kata yang terlalu panjang untuk lebar layar (~1000 px)
    const terpanjang = Math.max(1, ...baris.map((b) => b.length));
    ukuran = Math.min(ukuran, Math.floor(1000 / (terpanjang * 0.66)));
    let n = 0;
    return (
      <div style={{ position: 'absolute', top: y, left: 40, right: 40, textAlign: 'center', fontFamily, fontWeight: tebal, fontSize: ukuran, lineHeight: 1.12, color: warna,
        textShadow: '0 12px 40px rgba(0,0,0,.45)' }}>
        {baris.map((b, bi) => (
          <div key={bi} style={{ whiteSpace: 'pre' }}>
            {[...b].map((h, i) => {
              const s = pegas(c.lt, mulai + (n++) * jeda, c.fps, 260, 11);
              return <span key={i} style={{ display: 'inline-block', transform: `translateY(${(1 - s) * 60}px) scale(${0.4 + 0.6 * s}) rotate(${(1 - s) * -10}deg)`, opacity: Math.min(1, s * 2) }}>{h}</span>;
            })}
          </div>
        ))}
      </div>
    );
  };

const Emoji: React.FC<{ e: string; ukuran: number; style?: React.CSSProperties }> = ({ e, ukuran, style }) => (
  <span style={{ fontFamily: EMOJI, fontSize: ukuran, lineHeight: 1, display: 'inline-block', ...style }}>{e}</span>
);

const Chip: React.FC<{ c: Ctx; teks: string; warna: string; mulai: number; x: number; y: number; ukuran?: number }> = ({ c, teks, warna, mulai, x, y, ukuran = 50 }) => {
  const s = pegas(c.lt, mulai, c.fps, 220, 12);
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%, -50%) scale(${s})`, background: warna, color: GELAP, whiteSpace: 'nowrap',
      fontFamily, fontWeight: 900, fontSize: ukuran, padding: '12px 32px', borderRadius: 999, boxShadow: `0 0 0 6px rgba(255,255,255,.12), 0 16px 40px ${warna}55` }}>{teks}</div>
  );
};

/** Kartu kaca dengan pantulan masuk. */
const Kartu: React.FC<{ c: Ctx; mulai: number; x: number; y: number; w: number; h: number; dari?: 'kiri' | 'kanan' | 'bawah'; warna?: string; children: React.ReactNode }> =
  ({ c, mulai, x, y, w, h, dari = 'bawah', warna = 'rgba(255,255,255,.08)', children }) => {
    const s = pegas(c.lt, mulai, c.fps, 170, 14);
    const geser = dari === 'kiri' ? `translateX(${(1 - s) * -500}px)` : dari === 'kanan' ? `translateX(${(1 - s) * 500}px)` : `translateY(${(1 - s) * 200}px)`;
    return (
      <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 34, background: warna, border: '2px solid rgba(255,255,255,.14)',
        backdropFilter: 'blur(6px)', boxShadow: '0 24px 60px rgba(0,0,0,.35)', transform: `${geser} scale(${0.85 + 0.15 * s})`, opacity: Math.min(1, s * 1.6), overflow: 'hidden' }}>
        {children}
      </div>
    );
  };

/** Teks utama shot: pakai efek GSAP kalau shot punya gaya_teks, kalau tidak pakai TeksPop biasa. */
const TeksUtama: React.FC<{ c: Ctx; teks: string; mulai: number; y: number; ukuran: number; warna?: string; maks?: number }> = (p) => {
  const g = String(p.c.s.gaya_teks || '');
  if ((GAYA_TEKS as readonly string[]).includes(g)) {
    return (
      <Sequence from={Math.round((p.c.s.mulai + p.mulai) * p.c.fps)} layout="none">
        <TeksGsap teks={p.teks} gaya={g} y={p.y} ukuran={p.ukuran} warna={p.warna} aksen={p.c.T.aksen} maks={p.maks} />
      </Sequence>
    );
  }
  return <TeksPop c={p.c} teks={p.teks} mulai={p.mulai} y={p.y} ukuran={p.ukuran} warna={p.warna} maks={p.maks} />;
};

// ================= shot =================
const SHOT: Record<string, (c: Ctx) => React.ReactNode> = {
  cerita: (c) => <Cerita s={c.s} lt={c.lt} d={c.d} fps={c.fps} />,
  garis_waktu: (c) => (<>
    {c.s.judul && <TeksPop c={c} teks={String(c.s.judul).toUpperCase()} mulai={0} y={250} ukuran={86} maks={17} />}
    <Sequence from={Math.round(c.s.mulai * c.fps)} layout="none">
      <GarisWaktu peristiwa={c.s.peristiwa || []} d={c.d} aksen={c.T.aksen} aksen2={c.T.aksen2} />
    </Sequence>
  </>),
  judul: (c) => {
    const { lt, d, T, s } = c;
    const e = pegas(lt, 0.05, c.fps, 200, 9);
    return (<>
      <AbsoluteFill style={{ background: `repeating-conic-gradient(from ${lt * 20}deg at 50% 33%, ${T.aksen}14 0deg 10deg, transparent 10deg 20deg)` }} />
      <div style={{ position: 'absolute', top: 360, width: '100%', textAlign: 'center', transform: `scale(${e}) translateY(${Math.sin(lt * 3) * 12}px) rotate(${Math.sin(lt * 2) * 6}deg)` }}>
        <Emoji e={s.emoji || '💡'} ukuran={300} />
      </div>
      <TeksUtama c={c} teks={String(s.judul || '').toUpperCase()} mulai={0.15} y={820} ukuran={String(s.judul || '').length > 18 ? 100 : 124} warna={PUTIH} maks={13} />
      {s.sub && <TeksPop c={c} teks={s.sub} mulai={d * 0.45} y={1180} ukuran={58} warna={T.aksen} maks={24} jeda={0.015} tebal={800} />}
    </>);
  },

  mitos: (c) => {
    const { lt, d, T, s } = c;
    const vonis = String(s.vonis || 'mitos').toLowerCase();
    const warnaV = vonis === 'fakta' ? HIJAU : vonis === 'mitos' ? MERAH : T.aksen2;
    const labelV = vonis === 'fakta' ? 'FAKTA!' : vonis === 'mitos' ? 'MITOS!' : 'SETENGAH BENAR';
    const tStempel = d * 0.55;
    const st = pegas(lt, tStempel, c.fps, 260, 10);
    const goyang = lt > tStempel && lt < tStempel + 0.3 ? Math.sin(lt * 90) * 8 : 0;
    return (<>
      <Chip c={c} teks="BENARKAH?" warna={T.aksen} mulai={0} x={540} y={430} ukuran={54} />
      <Kartu c={c} mulai={0.08} x={90} y={540} w={900} h={620}>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 60, transform: `rotate(${goyang * 0.3}deg)` }}>
          <div style={{ textAlign: 'center' }}>
            <Emoji e={s.emoji || '🤔'} ukuran={150} />
            <div style={{ fontFamily, fontWeight: 900, fontSize: String(s.pernyataan || '').length > 50 ? 56 : 66, lineHeight: 1.18, color: PUTIH, marginTop: 24 }}>
              “{s.pernyataan}”
            </div>
          </div>
        </div>
      </Kartu>
      {lt > tStempel - 0.05 && (
        <div style={{ position: 'absolute', top: 1180, width: '100%', textAlign: 'center' }}>
          <span style={{ display: 'inline-block', fontFamily, fontWeight: 900, fontSize: vonis === 'setengah benar' ? 84 : 130, color: warnaV, padding: '6px 38px',
            border: `14px solid ${warnaV}`, borderRadius: 26, transform: `rotate(-8deg) scale(${interpolate(st, [0, 1], [3, 1])})`, opacity: Math.min(1, st * 2),
            textShadow: '0 10px 30px rgba(0,0,0,.4)', background: 'rgba(0,0,0,.25)' }}>{labelV}</span>
        </div>
      )}
    </>);
  },

  angka: (c) => {
    const { lt, d, T, s } = c;
    const target = Number(s.angka) || 0;
    const p = lerp(lt, d * 0.12, d * 0.62, 0, 1, Easing.out(Easing.exp));
    const nilai = target * p;
    const desimal = Math.abs(target) < 10 && !Number.isInteger(target) ? 1 : 0;
    const teks = nilai.toLocaleString('id-ID', { maximumFractionDigits: desimal, minimumFractionDigits: desimal });
    const besar = `${s.awalan || ''}${teks}${s.akhiran || ''}`;
    const r = 330, keliling = 2 * Math.PI * r;
    return (<>
      <div style={{ position: 'absolute', top: 230, width: '100%', textAlign: 'center', transform: `scale(${pegas(lt, 0, c.fps, 200, 10)})` }}><Emoji e={s.emoji || '📊'} ukuran={170} /></div>
      <svg width={W} height={H} style={{ position: 'absolute' }}>
        <circle cx={540} cy={860} r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={34} />
        <circle cx={540} cy={860} r={r} fill="none" stroke={T.aksen} strokeWidth={34} strokeLinecap="round"
          strokeDasharray={keliling} strokeDashoffset={keliling * (1 - p)} transform="rotate(-90 540 860)" />
      </svg>
      <div style={{ position: 'absolute', top: 860 - 110, width: '100%', textAlign: 'center', fontFamily, fontWeight: 900, color: PUTIH,
        fontSize: besar.length > 9 ? 120 : 170, textShadow: '0 12px 40px rgba(0,0,0,.45)', transform: `scale(${1 + 0.06 * Math.sin(Math.min(1, p) * Math.PI)})` }}>{besar}</div>
      <TeksPop c={c} teks={s.label || ''} mulai={d * 0.5} y={1250} ukuran={64} warna={T.aksen} maks={22} jeda={0.015} tebal={800} />
    </>);
  },

  daftar: (c) => {
    const { d, T, s } = c;
    const isi = (s.isi || []).slice(0, 4);
    const tinggi = 190, jarak = 34, awal = 640 - ((isi.length - 1) * (tinggi + jarak)) / 2 + 120;
    return (<>
      {s.judul && <TeksPop c={c} teks={String(s.judul).toUpperCase()} mulai={0} y={250} ukuran={92} maks={16} />}
      {isi.map((it: any, i: number) => (
        <Kartu key={i} c={c} mulai={0.12 + i * Math.min(0.5, d * 0.14)} x={70} y={awal + i * (tinggi + jarak)} w={940} h={tinggi} dari="kanan">
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: 34, padding: '0 40px' }}>
            <div style={{ flex: 'none', width: 128, height: 128, borderRadius: 999, display: 'grid', placeItems: 'center', background: `${[T.aksen, T.aksen2][i % 2]}26` }}>
              <Emoji e={it.emoji || '•'} ukuran={78} />
            </div>
            <div style={{ fontFamily, fontWeight: 800, fontSize: String(it.teks).length > 34 ? 46 : 54, lineHeight: 1.15, color: PUTIH }}>{it.teks}</div>
          </div>
        </Kartu>
      ))}
    </>);
  },

  banding: (c) => {
    const { lt, d, T, s } = c;
    const sisi = (x: any, i: number) => (
      <Kartu c={c} mulai={i ? d * 0.38 : 0.08} x={i ? 560 : 60} y={560} w={460} h={760} dari={i ? 'kanan' : 'kiri'} warna={i ? `${T.aksen2}1f` : `${T.aksen}1f`}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '50px 30px', gap: 26, textAlign: 'center' }}>
          <Emoji e={x?.emoji || (i ? '✅' : '❌')} ukuran={150} />
          <div style={{ fontFamily, fontWeight: 900, fontSize: 58, color: i ? T.aksen2 : T.aksen, lineHeight: 1.05 }}>{String(x?.judul || '').toUpperCase()}</div>
          <div style={{ fontFamily, fontWeight: 700, fontSize: 44, color: PUTIH, lineHeight: 1.22 }}>{x?.teks}</div>
        </div>
      </Kartu>
    );
    const vs = pegas(lt, d * 0.3, c.fps, 260, 9);
    return (<>
      {s.judul && <TeksPop c={c} teks={String(s.judul).toUpperCase()} mulai={0} y={260} ukuran={88} maks={16} />}
      {sisi(s.kiri, 0)}{sisi(s.kanan, 1)}
      <div style={{ position: 'absolute', left: 540 - 85, top: 860, width: 170, height: 170, borderRadius: 999, background: PUTIH, color: GELAP, display: 'grid', placeItems: 'center',
        fontFamily, fontWeight: 900, fontSize: 72, transform: `scale(${vs}) rotate(${(1 - vs) * 90}deg)`, boxShadow: '0 16px 40px rgba(0,0,0,.4)' }}>VS</div>
    </>);
  },

  kurva: (c) => {
    const { lt, d, T, s } = c;
    const titik: { x: number; y: number; label?: string }[] = (s.titik || []).slice(0, 6);
    const X0 = 140, X1 = 960, Y0 = 1330, Y1 = 560;
    const px = (t: { x: number; y: number }) => [X0 + (X1 - X0) * t.x, Y0 - (Y0 - Y1) * t.y] as const;
    // kurva halus (Catmull-Rom -> Bezier)
    let jalur = '';
    const P = titik.map(px);
    P.forEach((p, i) => {
      if (!i) { jalur = `M ${p[0]} ${p[1]}`; return; }
      const p0 = P[i - 2] || P[i - 1], p1 = P[i - 1], p3 = P[i + 1] || p;
      const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6], c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6];
      jalur += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p[0]} ${p[1]}`;
    });
    const sumbu = lerp(lt, 0, 0.5, 0, 1);
    const p = lerp(lt, d * 0.12, d * 0.85, 0, 1, Easing.inOut(Easing.cubic));
    return (<>
      {s.judul && <TeksPop c={c} teks={String(s.judul).toUpperCase()} mulai={0} y={240} ukuran={82} maks={18} />}
      <svg width={W} height={H} style={{ position: 'absolute' }}>
        <path d={`M ${X0} ${Y1 - 40} L ${X0} ${Y0} L ${X1 + 40} ${Y0}`} stroke="rgba(255,255,255,.55)" strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={2000} strokeDashoffset={2000 * (1 - sumbu)} />
        <path d={jalur} stroke={T.aksen} strokeWidth={16} fill="none" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p}
          style={{ filter: `drop-shadow(0 0 18px ${T.aksen}88)` }} />
        <text x={X0} y={Y1 - 64} fontFamily={fontFamily} fontWeight={800} fontSize={38} fill="rgba(255,255,255,.75)">{s.label_y || ''}</text>
        <text x={X1 + 30} y={Y0 + 70} textAnchor="end" fontFamily={fontFamily} fontWeight={800} fontSize={38} fill="rgba(255,255,255,.75)">{s.label_x || ''}</text>
      </svg>
      {titik.map((t, i) => {
        const [x, y] = px(t);
        const mulai = d * 0.12 + (d * 0.73) * t.x;
        const sp = pegas(lt, mulai, c.fps, 240, 10);
        const atas = y > 820;
        return t.label ? (
          <div key={i} style={{ position: 'absolute', left: Math.max(150, Math.min(930, x)), top: y + (atas ? -110 : 50), transform: `translateX(-50%) scale(${sp})`,
            background: i % 2 ? T.aksen2 : PUTIH, color: GELAP, fontFamily, fontWeight: 900, fontSize: 38, padding: '10px 22px', borderRadius: 18, whiteSpace: 'nowrap',
            boxShadow: '0 10px 30px rgba(0,0,0,.4)' }}>{t.label}</div>
        ) : null;
      })}
    </>);
  },

  alur: (c) => {
    const { lt, d, T, s } = c;
    const langkah = (s.langkah || []).slice(0, 4);
    const n = langkah.length;
    const jarak = Math.min(300, 900 / Math.max(1, n - 1));
    const y0 = 820 - ((n - 1) * jarak) / 2 + 60;
    return (<>
      {s.judul && <TeksPop c={c} teks={String(s.judul).toUpperCase()} mulai={0} y={240} ukuran={86} maks={17} />}
      <svg width={W} height={H} style={{ position: 'absolute' }}>
        {langkah.slice(1).map((_: any, i: number) => {
          const mulai = 0.15 + (i + 0.6) * (d * 0.75 / n);
          const p = lerp(lt, mulai, mulai + 0.35, 0, 1);
          const ya = y0 + i * jarak + 80, yb = y0 + (i + 1) * jarak - 80;
          return (
            <g key={i} opacity={p}>
              <line x1={210} y1={ya} x2={210} y2={ya + (yb - ya) * p} stroke={T.aksen} strokeWidth={12} strokeLinecap="round" strokeDasharray="22 18" strokeDashoffset={-lt * 90} />
              {p > 0.95 && <path d={`M 186 ${yb - 18} L 210 ${yb + 6} L 234 ${yb - 18}`} stroke={T.aksen} strokeWidth={12} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            </g>
          );
        })}
      </svg>
      {langkah.map((it: any, i: number) => {
        const mulai = 0.15 + i * (d * 0.75 / n);
        const sp = pegas(lt, mulai, c.fps, 220, 11);
        return (
          <div key={i} style={{ position: 'absolute', left: 90, top: y0 + i * jarak - 80, display: 'flex', alignItems: 'center', gap: 40, opacity: Math.min(1, sp * 1.5),
            transform: `translateX(${(1 - sp) * -120}px)` }}>
            <div style={{ width: 240, height: 160, borderRadius: 40, background: `${[T.aksen, T.aksen2][i % 2]}2a`, border: `4px solid ${[T.aksen, T.aksen2][i % 2]}`,
              display: 'grid', placeItems: 'center', transform: `scale(${sp})` }}><Emoji e={it.emoji || '➡️'} ukuran={92} /></div>
            <div style={{ width: 640, fontFamily, fontWeight: 800, fontSize: String(it.teks).length > 30 ? 46 : 56, lineHeight: 1.15, color: PUTIH }}>{it.teks}</div>
          </div>
        );
      })}
    </>);
  },

  dialog: (c) => {
    const { lt, d, T, s } = c;
    const ketik = (teks: string, mulai: number, dur: number) => String(teks || '').slice(0, Math.round(String(teks || '').length * lerp(lt, mulai, mulai + dur, 0, 1, Easing.linear)));
    const bA = pegas(lt, 0.05, c.fps, 220, 11), bB = pegas(lt, d * 0.5, c.fps, 220, 11);
    const bicaraA = lt < d * 0.5, bicaraB = lt >= d * 0.5;
    const gerak = (Math.sin(lt * 3.4) + 1) / 2;
    const reaksi = String(s.reaksi || 'kaget') as 'senang' | 'biasa' | 'kaget';
    const gelembung = (teks: string, x: number, sp: number, warna: string, ekor: 'kiri' | 'kanan') => (
      <div style={{ position: 'absolute', left: x, top: 470, width: 470, transform: `scale(${sp})`, transformOrigin: ekor === 'kiri' ? '20% 100%' : '80% 100%' }}>
        <div style={{ background: warna, color: GELAP, borderRadius: 34, padding: '28px 32px', fontFamily, fontWeight: 800, fontSize: 44, lineHeight: 1.2, minHeight: 120,
          boxShadow: '0 16px 40px rgba(0,0,0,.4)' }}>{teks}</div>
        <div style={{ position: 'absolute', bottom: -34, [ekor === 'kiri' ? 'left' : 'right']: 70, width: 0, height: 0, borderLeft: '26px solid transparent',
          borderRight: '26px solid transparent', borderTop: `40px solid ${warna}` }} />
      </div>
    );
    return (<>
      {s.judul && <Chip c={c} teks={String(s.judul).toUpperCase()} warna={T.aksen} mulai={0} x={540} y={330} ukuran={52} />}
      {gelembung(ketik(s.a, 0.1, d * 0.35), 50, bA, PUTIH, 'kiri')}
      {lt > d * 0.48 && gelembung(ketik(s.b, d * 0.52, d * 0.3), 560, bB, T.aksen2, 'kanan')}
      <svg width={W} height={H} style={{ position: 'absolute' }}>
        <line x1={60} y1={1450} x2={1020} y2={1450} stroke="rgba(255,255,255,.25)" strokeWidth={6} strokeLinecap="round" />
        <Stickman x={290} y={1260} hadap={1} warna={PUTIH} aksen={T.aksen} wajah={bicaraA ? 'senang' : 'biasa'}
          pose={bicaraA ? campur(POSE.jelas1, POSE.jelas2, gerak) : POSE.berdiri} />
        <Stickman x={790} y={1260} hadap={-1} warna={PUTIH} aksen={T.aksen2} wajah={bicaraB ? reaksi : 'biasa'}
          pose={bicaraB ? (reaksi === 'kaget' ? campur(POSE.berdiri, POSE.angkat, 0.5) : campur(POSE.jelas1, POSE.jelas2, gerak)) : POSE.berdiri} />
      </svg>
    </>);
  },

  fokus: (c) => {
    const { lt, d, T, s } = c;
    const e = pegas(lt, 0.05, c.fps, 160, 8);
    return (<>
      <svg width={W} height={H} style={{ position: 'absolute' }}>
        {[0, 1, 2].map((i) => {
          const fase = ((lt * 0.8 + i / 3) % 1);
          return <circle key={i} cx={540} cy={760} r={180 + fase * 360} fill="none" stroke={T.aksen} strokeWidth={8} opacity={(1 - fase) * 0.5} />;
        })}
      </svg>
      <div style={{ position: 'absolute', top: 760 - 190, width: '100%', textAlign: 'center', transform: `scale(${e}) rotate(${Math.sin(lt * 2.5) * 5}deg)` }}>
        <Emoji e={s.emoji || '⭐'} ukuran={340} />
      </div>
      <TeksUtama c={c} teks={String(s.teks || '').toUpperCase()} mulai={d * 0.25} y={1150} ukuran={String(s.teks || '').length > 20 ? 84 : 104} warna={PUTIH} maks={15} />
    </>);
  },

  penutup: (c) => {
    const { lt, d, T, s } = c;
    return (<>
      {[...Array(14)].map((_, i) => {
        const a = (i / 14) * Math.PI * 2 + lt * 0.4;
        const r = 380 + Math.sin(lt * 2 + i) * 30;
        return <div key={i} style={{ position: 'absolute', left: 540 + Math.cos(a) * r - 40, top: 820 + Math.sin(a) * r - 40, opacity: pegas(lt, i * 0.04, c.fps) * 0.9 }}>
          <Emoji e={(s.emoji || '✨')} ukuran={70} /></div>;
      })}
      <TeksUtama c={c} teks={s.teks || ''} mulai={0.1} y={650} ukuran={String(s.teks || '').length > 40 ? 76 : 92} warna={PUTIH} maks={16} />
      {s.cta && <Chip c={c} teks={s.cta} warna={T.aksen} mulai={d * 0.55} x={540} y={1330} ukuran={46} />}
    </>);
  },
};

// ================= tambahan: stempel & efek =================
const Stempel: React.FC<{ c: Ctx }> = ({ c }) => {
  const { lt, d, s, T } = c;
  if (!s.stempel) return null;
  const t0 = d * (Number(s.stempel_pada) || 0.62);
  if (lt < t0) return null;
  const sp = pegas(lt, t0, c.fps, 280, 9);
  return (
    <div style={{ position: 'absolute', top: 1450, width: '100%', textAlign: 'center', pointerEvents: 'none' }}>
      <span style={{ display: 'inline-block', fontFamily, fontWeight: 900, fontSize: 80, color: GELAP, background: T.aksen2, padding: '8px 34px', borderRadius: 18,
        transform: `rotate(${-6 + Math.sin(lt * 8) * 1.5}deg) scale(${interpolate(sp, [0, 1], [2.6, 1])})`, opacity: Math.min(1, sp * 2), boxShadow: '0 16px 40px rgba(0,0,0,.45)',
        border: `6px solid ${GELAP}` }}>{String(s.stempel).toUpperCase()}</span>
    </div>
  );
};

function efek(c: Ctx) {
  const { lt, d, s } = c;
  const t0 = d * (Number(s.efek_pada) || 0.3);
  const dt = lt - t0;
  return {
    kilat: s.efek === 'kilat' ? interpolate(dt, [0, 0.05, 0.12, 0.18, 0.45], [0, 0.95, 0.2, 0.8, 0], klem) : 0,
    getar: (s.efek === 'goyang' || s.efek === 'kilat') && dt > 0 && dt < 0.5 ? (random(`g${Math.round(lt * 30)}`) - 0.5) * 34 * (1 - dt / 0.5) : 0,
    konfeti: s.efek === 'konfeti' && dt > 0 ? dt : -1,
  };
}

const Konfeti: React.FC<{ dt: number; warna: string[] }> = ({ dt, warna }) => (dt < 0 || dt > 3 ? null : (
  <svg width={W} height={H} style={{ position: 'absolute' }}>
    {[...Array(70)].map((_, i) => {
      const x = 540 + (random(`cx${i}`) - 0.5) * 300 + (random(`vx${i}`) - 0.5) * 1500 * dt;
      const y = 520 - (600 + random(`vy${i}`) * 900) * dt + 750 * dt * dt;
      return y > 1950 ? null : <rect key={i} x={x} y={y} width={18} height={30} rx={4} fill={warna[i % warna.length]} transform={`rotate(${(random(`r${i}`) - 0.5) * 900 * dt + i * 20} ${x + 9} ${y + 15})`} />;
    })}
  </svg>
));

// caption per 1-3 kata, kata aktif disorot warna aksen
function kelompok(kata: Kata[]) {
  const hasil: { kata: Kata[]; mulai: number; akhir: number }[] = [];
  let cur: Kata[] = [];
  kata.forEach((k, i) => {
    if (cur.length && (cur.length >= 3 || k.mulai - kata[i - 1].akhir > 0.32)) { hasil.push({ kata: cur, mulai: cur[0].mulai, akhir: cur[cur.length - 1].akhir }); cur = []; }
    cur.push(k);
    if (/[.,!?;:]$/.test(k.teks)) { hasil.push({ kata: cur, mulai: cur[0].mulai, akhir: cur[cur.length - 1].akhir }); cur = []; }
  });
  if (cur.length) hasil.push({ kata: cur, mulai: cur[0].mulai, akhir: cur[cur.length - 1].akhir });
  return hasil.map((g, i) => ({ ...g, akhir: Math.min(hasil[i + 1]?.mulai ?? g.akhir + 0.6, g.akhir + 0.6) }));
}

const Caption: React.FC<{ kata: Kata[]; t: number; fps: number; aksen: string }> = ({ kata, t, fps, aksen }) => {
  const kel = React.useMemo(() => kelompok(kata), [kata]);
  const g = kel.find((x) => t >= x.mulai - 0.05 && t < x.akhir);
  if (!g) return null;
  const s = spring({ frame: Math.round((t - g.mulai) * fps), fps, config: { damping: 14, stiffness: 220, mass: 0.6 } });
  return (
    <div style={{ position: 'absolute', top: 1600, left: 30, right: 30, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 40px',
      transform: `scale(${interpolate(s, [0, 1], [0.8, 1])})`, opacity: s }}>
      {g.kata.map((k, i) => {
        const aktif = t >= k.mulai - 0.03 && t < (g.kata[i + 1]?.mulai ?? g.akhir);
        return <span key={i} style={{ fontFamily, fontWeight: 900, fontSize: 80, textTransform: 'uppercase', color: aktif ? aksen : '#fff', WebkitTextStroke: '12px #000',
          paintOrder: 'stroke fill', display: 'inline-block', transform: `scale(${aktif ? 1.06 : 1})` }}>{k.teks.replace(/[.,;:]+$/, '')}</span>;
      })}
    </div>
  );
};

const Latar: React.FC<{ t: number; T: (typeof TEMA)['hijau'] }> = ({ t, T }) => (
  <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 38%, ${T.b}, ${T.a} 72%)` }}>
    <svg width={W} height={H}>
      {[...Array(40)].map((_, i) => {
        const x = (random(`dx${i}`) * W + t * (10 + random(`vx${i}`) * 25)) % W;
        const y = (random(`dy${i}`) * H - t * (20 + random(`vy${i}`) * 40) + H * 10) % H;
        return <circle key={i} cx={x} cy={y} r={2 + random(`r${i}`) * 4} fill={T.aksen} opacity={0.08 + random(`o${i}`) * 0.18} />;
      })}
    </svg>
  </AbsoluteFill>
);

export const Explainer: React.FC<PropsExplainer> = ({ judul, tema = 'biru', audio, shots, kata, akun }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const T = TEMA[tema] || TEMA.biru;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: T.a }}>
      <Latar t={t} T={T} />
      {shots.map((s, i) => {
        const lt = t - s.mulai;
        if (lt < -WHIP || lt > s.durasi + WHIP) return null;
        const c: Ctx = { lt, d: s.durasi, fps, T, s };
        // adegan cerita yang "sambung" dipotong langsung (tanpa whip) supaya ceritanya mengalir
        const potongMasuk = Boolean(s.sambung), potongKeluar = Boolean(shots[i + 1]?.sambung);
        if ((potongMasuk && lt < 0) || (potongKeluar && lt >= s.durasi)) return null;
        const masuk = potongMasuk ? 0 : interpolate(lt, [-WHIP, 0], [1, 0], { ...klem, easing: Easing.out(Easing.cubic) });
        const keluar = potongKeluar ? 0 : interpolate(lt, [s.durasi, s.durasi + WHIP], [0, 1], { ...klem, easing: Easing.in(Easing.cubic) });
        const arah = i % 3 === 2 ? 'y' : 'x';
        const geser = arah === 'x' ? `translateX(${masuk * W - keluar * W}px)` : `translateY(${masuk * H * 0.6 - keluar * H * 0.6}px)`;
        const blur = (masuk + keluar) * 40;
        const zoom = s.tipe === 'cerita' ? 1 : 1 + 0.07 * Math.min(1, Math.max(0, lt / s.durasi));
        const ef = efek(c);
        const render = SHOT[s.tipe] || SHOT.fokus;
        return (
          <AbsoluteFill key={i} style={{ transform: `${geser} translate(${ef.getar}px, ${ef.getar * 0.6}px) scale(${zoom}) rotate(${s.tipe === 'cerita' ? 0 : (i % 2 ? -1 : 1) * 0.8 * Math.min(1, Math.max(0, lt / s.durasi))}deg)`,
            filter: blur > 0.5 ? `blur(${blur}px)` : undefined }}>
            {render(c)}
            <Stempel c={c} />
            <Konfeti dt={ef.konfeti} warna={[T.aksen, T.aksen2, PUTIH, MERAH, HIJAU]} />
            {ef.kilat > 0 && <AbsoluteFill style={{ background: '#fff', opacity: ef.kilat }} />}
          </AbsoluteFill>
        );
      })}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 70%, rgba(0,0,0,.6) 100%)' }} />
      <Caption kata={kata} t={t} fps={fps} aksen={T.aksen} />
      <div style={{ position: 'absolute', top: 70, width: '100%', textAlign: 'center', fontFamily, fontWeight: 800, fontSize: 34, letterSpacing: 3, color: 'rgba(255,255,255,.45)' }}>
        {String(judul || '').toUpperCase()}
      </div>
      {akun ? <div style={{ position: 'absolute', bottom: 40, width: '100%', textAlign: 'center', fontFamily, fontWeight: 800, fontSize: 34, color: 'rgba(255,255,255,.6)' }}>{akun}</div> : null}
      {audio ? <Audio src={staticFile(audio)} /> : null}
      {shots.slice(1).filter((s) => !s.sambung).map((s, i) => (
        <Sequence key={`w${i}`} from={Math.max(0, Math.round((s.mulai - WHIP) * fps))} durationInFrames={Math.round(fps * 0.8)}>
          <Audio src={staticFile('sfx/whoosh.wav')} volume={0.4} />
        </Sequence>
      ))}
      {shots.flatMap((s, i) => {
        // pop saat elemen utama muncul + saat stempel/vonis jatuh
        const waktu = [s.mulai + 0.1];
        if (s.stempel) waktu.push(s.mulai + s.durasi * (Number(s.stempel_pada) || 0.62));
        if (s.tipe === 'mitos') waktu.push(s.mulai + s.durasi * 0.55);
        return waktu.map((w, k) => (
          <Sequence key={`p${i}-${k}`} from={Math.round(w * fps)} durationInFrames={Math.round(fps * 0.5)}>
            <Audio src={staticFile('sfx/pop.wav')} volume={0.45} />
          </Sequence>
        ));
      })}
      {shots.filter((s) => s.efek === 'kilat').map((s, i) => (
        <Sequence key={`k${i}`} from={Math.round((s.mulai + s.durasi * (Number(s.efek_pada) || 0.3)) * fps)} durationInFrames={Math.round(fps * 1.2)}>
          <Audio src={staticFile('sfx/guntur.wav')} volume={0.6} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
