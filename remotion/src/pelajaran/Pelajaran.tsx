// Video pelajaran stickman yang digerakkan NASKAH ADEGAN (data), bukan timeline manual.
// Naskah ditulis AI (pelajaran.py), tiap adegan punya narasi + daftar aksi. Panjang adegan = panjang suaranya.
//
// Aksi yang dikenal (pada = posisi 0..1 di dalam adegan, bawaan 0):
//   {jenis:"pose", pose:"tunjuk|lambai|jelaskan|raih|angkat|jempol|berdiri|jongkok|bingung"}
//   {jenis:"jalan", ke: 0.1..0.9}                     stickman berjalan ke posisi horizontal (pecahan lebar layar)
//   {jenis:"wajah", ekspresi:"senang|biasa|kaget"}
//   {jenis:"rumus", teks:"x + 3 = 7"}                  rumus besar di atas; {merah:...} = sorot merah, ~~...~~ = dicoret
//   {jenis:"poin", isi:["...", "..."]}                 daftar poin di tengah (muncul satu per satu)
//   {jenis:"timbangan", kiri:["x","1","1"], kanan:["1","1"]}   item yang hilang dari aksi sebelumnya terlempar keluar
//   {jenis:"gelembung", teks:"Hmm?"}                   gelembung bicara di atas kepala (2,5 detik)
//   {jenis:"rayakan"}                                  kilat + confetti + lompat girang
//   {jenis:"bersihkan"}                                kosongkan area tengah (poin & timbangan)
import React from 'react';
import { AbsoluteFill, Audio, Easing, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { fontFamily } from '../font';
import { POSE, Pose, Stickman, TINGGI_PINGGUL, campur, jalan } from '../stickman/Rig';


export type Aksi = { jenis: string; pada?: number; [k: string]: unknown };
export type Adegan = { narasi: string; mulai: number; durasi: number; aksi: Aksi[] };
export type Kata = { teks: string; mulai: number; akhir: number };
export type PropsPelajaran = { judul: string; audio: string; durasi: number; adegan: Adegan[]; kata: Kata[]; akun?: string };

const TANAH = 1560;
const TINTA = '#1b1b1b';
const OREN = '#F28C28';
const BIRU = '#2F7DE1';
const MERAH = '#E5484D';
const HIJAU = '#2BB673';
const JALAN_DTK = 1.3;

type AksiWaktu = Aksi & { t: number };
const klem = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };

/** Semua aksi dengan waktu absolut (detik), urut waktu. */
function ratakan(adegan: Adegan[]): AksiWaktu[] {
  return adegan.flatMap((a) => (a.aksi || []).map((x) => ({ ...x, t: a.mulai + Math.max(0, Math.min(1, Number(x.pada) || 0)) * a.durasi })))
    .sort((a, b) => a.t - b.t);
}
const terakhir = (aksi: AksiWaktu[], jenis: string[], t: number) => [...aksi].reverse().find((x) => jenis.includes(x.jenis) && x.t <= t);
const sebelum = (aksi: AksiWaktu[], jenis: string[], x: AksiWaktu) => [...aksi].reverse().find((y) => jenis.includes(y.jenis) && y.t < x.t);

// ---------- stickman ----------
const POSE_EKSTRA: Record<string, Pose> = {
  bingung: { ...POSE.berdiri, kepala: 14, lkn: 150, lbkn: 70, badan: -3 },
};
function poseNamed(nama: string, t: number): Pose {
  if (nama === 'jelaskan') return campur(POSE.jelas1, POSE.jelas2, (Math.sin(t * 3.4) + 1) / 2);
  return POSE[nama] || POSE_EKSTRA[nama] || POSE.berdiri;
}

function tokoh(aksi: AksiWaktu[], t: number) {
  // posisi: ikuti aksi "jalan" berurutan
  let x = 0.22, dari = 0.22, mulaiJalan = -99, hadap: 1 | -1 = 1;
  for (const a of aksi.filter((z) => z.jenis === 'jalan' && z.t <= t)) {
    const posSekarang = interpolate(a.t, [mulaiJalan, mulaiJalan + JALAN_DTK], [dari, x], klem);
    dari = posSekarang; x = Math.max(0.1, Math.min(0.9, Number(a.ke) || 0.5)); mulaiJalan = a.t;
    hadap = x >= dari ? 1 : -1;
  }
  const kemajuan = interpolate(t, [mulaiJalan, mulaiJalan + JALAN_DTK], [0, 1], { ...klem, easing: Easing.inOut(Easing.sin) });
  const px = (dari + (x - dari) * kemajuan) * 1080;
  const sedangJalan = t >= mulaiJalan && t < mulaiJalan + JALAN_DTK && Math.abs(x - dari) > 0.01;

  // pose: pose terakhir, berbaur 0,35 dtk dari pose sebelumnya
  const pA = terakhir(aksi, ['pose'], t);
  const pB = pA ? sebelum(aksi, ['pose'], pA) : undefined;
  let pose = poseNamed(String(pA?.pose ?? 'lambai'), t);
  if (pA && pB) pose = campur(poseNamed(String(pB.pose), t), pose, interpolate(t, [pA.t, pA.t + 0.35], [0, 1], klem));
  if (sedangJalan) pose = jalan(t * 9.5, 1.1);

  // rayakan: dua lompatan
  const r = terakhir(aksi, ['rayakan'], t);
  let naik = 0;
  if (r) {
    const d = t - r.t;
    naik = (d > 0.1 && d < 0.6 ? Math.sin(((d - 0.1) / 0.5) * Math.PI) * 110 : 0) + (d > 0.7 && d < 1.15 ? Math.sin(((d - 0.7) / 0.45) * Math.PI) * 80 : 0);
    if (d < 1.4) pose = campur(POSE.jongkok, POSE.lompat, naik > 0 ? 1 : 0.4);
  }
  const ayun = sedangJalan ? Math.abs(Math.sin(t * 9.5)) * -8 : 0;
  const w = terakhir(aksi, ['wajah'], t);
  const wajah = (r && t - r.t < 3 ? 'senang' : String(w?.ekspresi ?? 'senang')) as 'senang' | 'biasa' | 'kaget';
  return { x: px, y: TANAH - TINGGI_PINGGUL + 4 + ayun - naik, pose, wajah, hadap, naik };
}

// ---------- rumus ----------
function tokenRumus(teks: string) {
  // {merah:...} -> merah, ~~...~~ -> dicoret, huruf tunggal -> variabel (oren)
  const hasil: { teks: string; warna: string; coret: boolean }[] = [];
  const re = /\{merah:([^}]*)\}|~~([^~]*)~~|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(teks))) {
    if (m[1] !== undefined) hasil.push({ teks: m[1], warna: MERAH, coret: false });
    else if (m[2] !== undefined) hasil.push({ teks: m[2], warna: TINTA, coret: true });
    else hasil.push({ teks: m[3], warna: /^[a-zA-Z]$/.test(m[3]) ? OREN : /^\d+([.,]\d+)?$/.test(m[3]) ? BIRU : TINTA, coret: false });
  }
  return hasil;
}

const Rumus: React.FC<{ aksi: AksiWaktu[]; t: number; fps: number }> = ({ aksi, t, fps }) => {
  const a = terakhir(aksi, ['rumus'], t);
  if (!a || !a.teks) return null;
  const s = spring({ frame: Math.round((t - a.t) * fps), fps, config: { damping: 12, stiffness: 170 } });
  const tok = tokenRumus(String(a.teks));
  const panjang = tok.reduce((n, x) => n + x.teks.length + 1, 0);
  const ukuran = Math.max(64, Math.min(140, 1500 / Math.max(6, panjang)));
  return (
    <div style={{ position: 'absolute', top: 210, left: 40, right: 40, textAlign: 'center', fontFamily, fontWeight: 900, fontSize: ukuran, lineHeight: 1.2,
      transform: `scale(${interpolate(s, [0, 1], [0.55, 1])}) rotate(${interpolate(s, [0, 1], [-5, 0])}deg)`, opacity: Math.min(1, s * 1.5) }}>
      {tok.map((x, i) => (
        <span key={i} style={{ position: 'relative', display: 'inline-block', color: x.warna, margin: '0 10px' }}>
          {x.teks}
          {x.coret && <span style={{ position: 'absolute', left: -6, right: -6, top: '50%', height: 9, background: MERAH, borderRadius: 6, transform: 'rotate(-12deg)' }} />}
        </span>
      ))}
    </div>
  );
};

// ---------- poin ----------
const Poin: React.FC<{ aksi: AksiWaktu[]; t: number; fps: number }> = ({ aksi, t, fps }) => {
  const a = terakhir(aksi, ['poin', 'bersihkan', 'timbangan'], t);
  if (!a || a.jenis !== 'poin' || !Array.isArray(a.isi)) return null;
  return (
    <div style={{ position: 'absolute', top: 560, left: 90, right: 90, display: 'grid', gap: 26 }}>
      {(a.isi as string[]).slice(0, 5).map((teks, i) => {
        const s = spring({ frame: Math.round((t - a.t - i * 0.45) * fps), fps, config: { damping: 14, stiffness: 160 } });
        return (
          <div key={i} style={{ display: 'flex', gap: 22, alignItems: 'flex-start', fontFamily, fontWeight: 800, fontSize: 50, lineHeight: 1.25, color: TINTA,
            opacity: s, transform: `translateX(${interpolate(s, [0, 1], [-60, 0])}px)` }}>
            <span style={{ flex: 'none', width: 56, height: 56, borderRadius: 14, background: [OREN, BIRU, HIJAU, MERAH][i % 4], color: '#fff',
              display: 'grid', placeItems: 'center', fontSize: 34, border: `5px solid ${TINTA}` }}>{i + 1}</span>
            <span>{teks}</span>
          </div>
        );
      })}
    </div>
  );
};

// ---------- timbangan ----------
const PUSAT = { x: 600, y: 680 };
const LENGAN = 320, GANTUNG = 180, BALOK = 56;
const posItem = (i: number) => ({ dx: ((i % 4) - 1.5) * (BALOK + 8), dy: -BALOK / 2 - 10 - Math.floor(i / 4) * (BALOK + 8) });

const Timbangan: React.FC<{ aksi: AksiWaktu[]; t: number; fps: number }> = ({ aksi, t, fps }) => {
  const a = terakhir(aksi, ['timbangan', 'bersihkan', 'poin'], t);
  if (!a || a.jenis !== 'timbangan') return null;
  const pertama = aksi.find((x) => x.jenis === 'timbangan')!;
  const muncul = spring({ frame: Math.round((t - pertama.t) * fps), fps, config: { damping: 13, stiffness: 120 } });
  const kiri = ((a.kiri as string[]) || []).slice(0, 12), kanan = ((a.kanan as string[]) || []).slice(0, 12);
  const lalu = sebelum(aksi, ['timbangan'], a);
  const lKiri = ((lalu?.kiri as string[]) || []), lKanan = ((lalu?.kanan as string[]) || []);
  // miring sesuai selisih isi (angka dijumlah; huruf dianggap "?"=0 kalau tidak diketahui), lalu bergoyang saat berubah
  const nilai = (xs: string[]) => xs.reduce((n, v) => n + (Number(v) || 1), 0);
  const selisih = Math.max(-1, Math.min(1, (nilai(kanan) - nilai(kiri)) / 6));
  const d = t - a.t;
  const goyang = lalu ? 8 * Math.exp(-d * 2.2) * Math.sin(d * 9) : 0;
  const deg = (a.seimbang === false ? selisih * 12 : 0) + goyang;
  const r = (deg * Math.PI) / 180;
  const uk = { x: PUSAT.x - Math.cos(r) * LENGAN, y: PUSAT.y - Math.sin(r) * LENGAN };
  const un = { x: PUSAT.x + Math.cos(r) * LENGAN, y: PUSAT.y + Math.sin(r) * LENGAN };
  const pk = { x: uk.x, y: uk.y + GANTUNG }, pn = { x: un.x, y: un.y + GANTUNG };
  const kotak = (x: number, y: number, label: string, key: string, putar = 0) => {
    const huruf = /^[a-zA-Z]$/.test(label);
    const uk2 = huruf ? BALOK + 14 : BALOK;
    return (
      <g key={key} transform={`rotate(${putar} ${x} ${y})`}>
        <rect x={x - uk2 / 2} y={y - uk2 / 2} width={uk2} height={uk2} rx={10} fill={huruf ? OREN : BIRU} stroke={TINTA} strokeWidth={6} />
        <text x={x} y={y + uk2 * 0.2} textAnchor="middle" fontFamily={fontFamily} fontWeight={900} fontSize={uk2 * (label.length > 1 ? 0.42 : 0.6)} fill="#fff">{label}</text>
      </g>
    );
  };
  const terlempar = (sebelumnya: string[], sekarang: string[], piring: { x: number; y: number }, arah: number) => {
    if (!lalu || sebelumnya.length <= sekarang.length || d > 1.6) return null;
    return sebelumnya.slice(sekarang.length).map((lbl, j) => {
      const i = sekarang.length + j;
      const p = posItem(i);
      const vx = arah * (480 + random(`v${a.t}${i}`) * 380), vy = -(880 + random(`w${a.t}${i}`) * 380);
      const x = piring.x + p.dx + vx * d, y = piring.y + p.dy + vy * d + 1300 * d * d;
      return kotak(x, y, lbl, `f${i}`, arah * 520 * d);
    });
  };
  return (
    <svg width={1080} height={1920} style={{ position: 'absolute', transform: `scale(${muncul})`, transformOrigin: `${PUSAT.x}px ${TANAH}px` }}>
      <path d={`M ${PUSAT.x - 120} ${TANAH} L ${PUSAT.x + 120} ${TANAH} M ${PUSAT.x} ${TANAH} L ${PUSAT.x} ${PUSAT.y}`} stroke={TINTA} strokeWidth={14} strokeLinecap="round" />
      <path d={`M ${PUSAT.x - 40} ${PUSAT.y + 40} L ${PUSAT.x} ${PUSAT.y - 6} L ${PUSAT.x + 40} ${PUSAT.y + 40} Z`} fill={OREN} stroke={TINTA} strokeWidth={6} />
      <line x1={uk.x} y1={uk.y} x2={un.x} y2={un.y} stroke={TINTA} strokeWidth={12} strokeLinecap="round" />
      {[[uk, pk], [un, pn]].map(([u, p], i) => (
        <g key={i}>
          <path d={`M ${u.x} ${u.y} L ${p.x - 120} ${p.y} M ${u.x} ${u.y} L ${p.x + 120} ${p.y}`} stroke={TINTA} strokeWidth={4} />
          <path d={`M ${p.x - 140} ${p.y} Q ${p.x} ${p.y + 46} ${p.x + 140} ${p.y} Z`} fill="#FFFDF7" stroke={TINTA} strokeWidth={7} strokeLinejoin="round" />
        </g>
      ))}
      {kiri.map((lbl, i) => kotak(pk.x + posItem(i).dx, pk.y + posItem(i).dy, lbl, `k${i}`))}
      {kanan.map((lbl, i) => kotak(pn.x + posItem(i).dx, pn.y + posItem(i).dy, lbl, `n${i}`))}
      {terlempar(lKiri, kiri, pk, -1)}
      {terlempar(lKanan, kanan, pn, 1)}
    </svg>
  );
};

// ---------- efek & teks ----------
const Gelembung: React.FC<{ aksi: AksiWaktu[]; t: number; fps: number; x: number; y: number }> = ({ aksi, t, fps, x, y }) => {
  const a = terakhir(aksi, ['gelembung'], t);
  if (!a || t - a.t > 2.5) return null;
  const s = spring({ frame: Math.round((t - a.t) * fps), fps, config: { damping: 11, stiffness: 200 } });
  const kiri = Math.max(40, Math.min(1080 - 440, x - 40));
  return (
    <div style={{ position: 'absolute', left: kiri, top: y - 430, width: 400, padding: '20px 26px', background: '#fff', border: `6px solid ${TINTA}`, borderRadius: 30,
      fontFamily, fontWeight: 800, fontSize: 42, color: TINTA, textAlign: 'center', transform: `scale(${s})`, transformOrigin: '20% 100%' }}>
      {String(a.teks)}
    </div>
  );
};

const Rayakan: React.FC<{ aksi: AksiWaktu[]; t: number }> = ({ aksi, t }) => {
  const a = terakhir(aksi, ['rayakan'], t);
  if (!a) return null;
  const d = t - a.t;
  const kilat = interpolate(d, [0, 0.06, 0.35], [0, 0.85, 0], klem);
  const warna = [OREN, BIRU, MERAH, HIJAU, '#F5C518'];
  return (
    <>
      {d < 3 && (
        <svg width={1080} height={1920} style={{ position: 'absolute' }}>
          {[...Array(70)].map((_, i) => {
            const x0 = 540 + (random(`cx${a.t}${i}`) - 0.5) * 300, vx = (random(`vx${a.t}${i}`) - 0.5) * 1500, vy = -600 - random(`vy${a.t}${i}`) * 900;
            const x = x0 + vx * d, y = 380 + vy * d + 750 * d * d;
            return y > 1950 ? null : <rect key={i} x={x} y={y} width={18} height={30} rx={4} fill={warna[i % 5]} transform={`rotate(${(random(`r${i}`) - 0.5) * 900 * d + i * 20} ${x + 9} ${y + 15})`} />;
          })}
        </svg>
      )}
      {kilat > 0 && <AbsoluteFill style={{ background: '#fff', opacity: kilat }} />}
    </>
  );
};

// caption per 1-3 kata di bawah, kata aktif disorot (gaya TikTok, versi papan tulis)
export function kelompokKata(kata: Kata[]) {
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

export const Caption: React.FC<{ kata: Kata[]; t: number; fps: number }> = ({ kata, t, fps }) => {
  const kelompok = React.useMemo(() => kelompokKata(kata), [kata]);
  const g = kelompok.find((x) => t >= x.mulai - 0.05 && t < x.akhir);
  if (!g) return null;
  const s = spring({ frame: Math.round((t - g.mulai) * fps), fps, config: { damping: 14, stiffness: 220, mass: 0.6 } });
  return (
    <div style={{ position: 'absolute', top: 1640, left: 30, right: 30, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 46px',
      transform: `scale(${interpolate(s, [0, 1], [0.8, 1])})`, opacity: s }}>
      {g.kata.map((k, i) => {
        const aktif = t >= k.mulai - 0.03 && t < (g.kata[i + 1]?.mulai ?? g.akhir);
        return (
          <span key={i} style={{ fontFamily, fontWeight: 900, fontSize: 84, textTransform: 'uppercase', color: aktif ? OREN : '#fff',
            WebkitTextStroke: `13px ${TINTA}`, paintOrder: 'stroke fill', display: 'inline-block', transform: `scale(${aktif ? 1.06 : 1})` }}>
            {k.teks.replace(/[.,;:]+$/, '')}
          </span>
        );
      })}
    </div>
  );
};

const Papan: React.FC<{ judul: string }> = ({ judul }) => (
  <AbsoluteFill style={{ background: '#F6F2E8' }}>
    <svg width={1080} height={1920}>
      <defs>
        <pattern id="kisi" width={60} height={60} patternUnits="userSpaceOnUse"><path d="M 60 0 L 0 0 0 60" fill="none" stroke="#E4DCCB" strokeWidth={2} /></pattern>
      </defs>
      <rect width={1080} height={1920} fill="url(#kisi)" />
      <line x1={0} y1={TANAH} x2={1080} y2={TANAH} stroke={TINTA} strokeWidth={8} strokeLinecap="round" />
    </svg>
    <div style={{ position: 'absolute', top: 70, width: '100%', textAlign: 'center', fontFamily, fontWeight: 800, fontSize: 40, color: '#8a7e6c', letterSpacing: 2, textTransform: 'uppercase' }}>{judul}</div>
  </AbsoluteFill>
);

export const Pelajaran: React.FC<PropsPelajaran> = ({ judul, audio, adegan, kata, akun }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const aksi = React.useMemo(() => ratakan(adegan), [adegan]);
  const tk = tokoh(aksi, t);
  const r = terakhir(aksi, ['rayakan'], t);
  const getar = r && t - r.t < 0.4 ? (random(`g${frame}`) - 0.5) * 22 : 0;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      {audio ? <Audio src={staticFile(audio)} /> : null}
      <AbsoluteFill style={{ transform: `translate(${getar}px, ${getar * 0.6}px)` }}>
        <Papan judul={judul} />
        <Timbangan aksi={aksi} t={t} fps={fps} />
        <Poin aksi={aksi} t={t} fps={fps} />
        <Rumus aksi={aksi} t={t} fps={fps} />
        <svg width={1080} height={1920} style={{ position: 'absolute' }}>
          <ellipse cx={tk.x} cy={TANAH + 4} rx={70 - tk.naik / 4} ry={12} fill="#000" opacity={0.12} />
          <Stickman x={tk.x} y={tk.y} pose={tk.pose} hadap={tk.hadap} wajah={tk.wajah} aksen={OREN} />
        </svg>
        <Gelembung aksi={aksi} t={t} fps={fps} x={tk.x} y={tk.y} />
        <Rayakan aksi={aksi} t={t} />
      </AbsoluteFill>
      <Caption kata={kata} t={t} fps={fps} />
      {akun ? <div style={{ position: 'absolute', bottom: 40, width: '100%', textAlign: 'center', fontFamily, fontWeight: 800, fontSize: 34, color: '#8a7e6c' }}>{akun}</div> : null}
    </AbsoluteFill>
  );
};
