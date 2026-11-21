// Efek berbasis GSAP (lewat @remotion/gsap: timeline dihentikan lalu digeser mengikuti frame, jadi render tetap deterministik).
// Komponen di sini HARUS dibungkus <Sequence from=...> oleh pemanggil supaya waktu timeline = waktu lokal shot.
import React from 'react';
import { gsap } from 'gsap';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { useGsapTimeline } from '@remotion/gsap';
import { random } from 'remotion';
import { fontFamily } from '../font';

gsap.registerPlugin(ScrambleTextPlugin, DrawSVGPlugin, MotionPathPlugin);

const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const PUTIH = '#F7FBFF';

function pecahBaris(teks: string, maks: number) {
  const baris: string[] = [];
  let cur = '';
  for (const k of String(teks || '').split(/\s+/)) {
    if (cur && (cur + ' ' + k).length > maks) { baris.push(cur); cur = k; } else cur = cur ? `${cur} ${k}` : k;
  }
  if (cur) baris.push(cur);
  return baris;
}

export const GAYA_TEKS = ['pecah', 'ketik', 'acak', 'gelombang', 'zoom'] as const;

/** Teks kinetik GSAP. gaya: pecah | ketik | acak | gelombang | zoom. mulai = detik lokal (di dalam Sequence). */
export const TeksGsap: React.FC<{ teks: string; gaya: string; y: number; ukuran: number; warna?: string; aksen?: string; maks?: number; mulai?: number }> =
  ({ teks, gaya, y, ukuran, warna = PUTIH, aksen = '#FFD23F', maks = 14, mulai = 0 }) => {
    const baris = pecahBaris(teks, maks);
    const terpanjang = Math.max(1, ...baris.map((b) => b.length));
    const u = Math.min(ukuran, Math.floor(1000 / (terpanjang * 0.66)));
    const ref = useGsapTimeline<HTMLDivElement>(({ timeline: tl, selector: q, scope }) => {
      const huruf = q('.h');
      if (gaya === 'pecah') {
        gsap.set(huruf, { opacity: 0 });
        // acak berbenih (random() Remotion): sama di setiap frame & setiap proses render
        const r = (k: string, i: number, a: number, b: number) => a + (b - a) * random(`${k}${i}${teks}`);
        tl.fromTo(huruf,
          { opacity: 0, x: (i: number) => r('x', i, -700, 700), y: (i: number) => r('y', i, -900, 500), rotation: (i: number) => r('r', i, -260, 260), scale: (i: number) => r('s', i, 0.2, 2.6) },
          { opacity: 1, x: 0, y: 0, rotation: 0, scale: 1, duration: 0.9, ease: 'back.out(1.6)', stagger: (i: number) => r('t', i, 0, 0.5) }, mulai);
      } else if (gaya === 'ketik') {
        gsap.set(huruf, { opacity: 0 });
        tl.to(huruf, { opacity: 1, duration: 0.01, stagger: 0.055 }, mulai);
        tl.fromTo(q('.kursor'), { opacity: 1 }, { opacity: 0, duration: 0.3, repeat: 30, yoyo: true, ease: 'steps(1)' }, mulai);
      } else if (gaya === 'acak') {
        q('.baris').forEach((el: Element, i: number) => {
          tl.to(el, { duration: 1.1, scrambleText: { text: baris[i], chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&?!', speed: 0.6, revealDelay: 0.2 }, ease: 'none' }, mulai + i * 0.25);
        });
      } else if (gaya === 'gelombang') {
        tl.from(huruf, { opacity: 0, y: 120, duration: 0.5, ease: 'back.out(2)', stagger: 0.03 }, mulai);
        tl.to(huruf, { y: -26, duration: 0.45, ease: 'sine.inOut', stagger: { each: 0.06, repeat: 13, yoyo: true } }, mulai + 0.6);
      } else { // zoom
        tl.fromTo(scope, { scale: 4, opacity: 0, filter: 'blur(30px)' }, { scale: 1, opacity: 1, filter: 'blur(0px)', duration: 0.6, ease: 'expo.out' }, mulai);
        tl.to(scope, { scale: 1.06, duration: 2.5, ease: 'sine.inOut' }, mulai + 0.6);
      }
    }, { dependencies: [teks, gaya, mulai] });
    return (
      <div ref={ref} style={{ position: 'absolute', top: y, left: 40, right: 40, textAlign: 'center', fontFamily, fontWeight: 900, fontSize: u, lineHeight: 1.12,
        color: warna, textShadow: '0 12px 40px rgba(0,0,0,.45)' }}>
        {baris.map((b, bi) => (
          <div key={bi} className="baris" style={{ whiteSpace: 'pre' }}>
            {gaya === 'acak' ? '' : [...b].map((h, i) => <span key={i} className="h" style={{ display: 'inline-block' }}>{h === ' ' ? ' ' : h}</span>)}
            {gaya === 'ketik' && bi === baris.length - 1 && <span className="kursor" style={{ display: 'inline-block', width: u * 0.08, height: u * 0.9, background: aksen, marginLeft: 8, verticalAlign: 'middle' }} />}
          </div>
        ))}
      </div>
    );
  };

/** Garis waktu: jalur tergambar (DrawSVG), titik bercahaya mengikuti jalur (MotionPath), kartu peristiwa muncul bergantian. */
export const GarisWaktu: React.FC<{ peristiwa: { tahun?: string; teks: string; emoji?: string }[]; d: number; aksen: string; aksen2: string }> =
  ({ peristiwa, d, aksen, aksen2 }) => {
    const n = Math.max(2, Math.min(5, peristiwa.length));
    // jalur zigzag lembut dari atas ke bawah
    const titik = [...Array(n)].map((_, i) => ({ x: i % 2 ? 760 : 320, y: 560 + i * (820 / (n - 1)) }));
    let jalur = `M ${titik[0].x} ${titik[0].y}`;
    for (let i = 1; i < n; i++) {
      const a = titik[i - 1], b = titik[i];
      jalur += ` C ${a.x} ${(a.y + b.y) / 2}, ${b.x} ${(a.y + b.y) / 2}, ${b.x} ${b.y}`;
    }
    const lama = Math.max(1.2, d * 0.8);
    const ref = useGsapTimeline<HTMLDivElement>(({ timeline: tl, selector: q }) => {
      gsap.set(q('.kartu'), { opacity: 0, scale: 0.4 });
      tl.fromTo(q('.jalur'), { drawSVG: '0%' }, { drawSVG: '100%', duration: lama, ease: 'none' }, 0.15);
      tl.to(q('.bola'), { duration: lama, ease: 'none', motionPath: { path: q('.jalur')[0], align: q('.jalur')[0], alignOrigin: [0.5, 0.5] } }, 0.15);
      q('.kartu').forEach((el: Element, i: number) => {
        tl.to(el, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(2)' }, 0.15 + (lama * i) / (n - 1) - 0.1);
      });
      q('.simpul').forEach((el: Element, i: number) => {
        tl.fromTo(el, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.35, ease: 'back.out(3)' }, 0.15 + (lama * i) / (n - 1));
      });
    }, { dependencies: [JSON.stringify(peristiwa), d] });
    return (
      <div ref={ref} style={{ position: 'absolute', inset: 0 }}>
        <svg width={1080} height={1920} style={{ position: 'absolute' }}>
          <path d={jalur} stroke="rgba(255,255,255,.12)" strokeWidth={16} fill="none" strokeLinecap="round" />
          <path className="jalur" d={jalur} stroke={aksen} strokeWidth={16} fill="none" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 16px ${aksen})` }} />
          {titik.map((t, i) => <circle key={i} className="simpul" cx={t.x} cy={t.y} r={30} fill={i % 2 ? aksen2 : aksen} stroke={PUTIH} strokeWidth={8} />)}
          <circle className="bola" cx={0} cy={0} r={22} fill={PUTIH} style={{ filter: `drop-shadow(0 0 22px ${PUTIH})` }} />
        </svg>
        {peristiwa.slice(0, n).map((p, i) => {
          const t = titik[i];
          const kanan = t.x < 540; // kartu di sisi yang berlawanan dari simpul
          return (
            <div key={i} className="kartu" style={{ position: 'absolute', top: t.y - 85, left: kanan ? t.x + 60 : undefined, right: kanan ? undefined : 1080 - t.x + 60,
              width: 400, padding: '18px 24px', borderRadius: 26, background: 'rgba(255,255,255,.1)', border: '2px solid rgba(255,255,255,.18)',
              boxShadow: '0 18px 40px rgba(0,0,0,.35)', fontFamily, color: PUTIH, transformOrigin: kanan ? '0% 50%' : '100% 50%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                {p.emoji && <span style={{ fontFamily: EMOJI, fontSize: 58 }}>{p.emoji}</span>}
                {p.tahun && <span style={{ fontWeight: 900, fontSize: 52, color: i % 2 ? aksen2 : aksen }}>{p.tahun}</span>}
              </div>
              <div style={{ fontWeight: 800, fontSize: 38, lineHeight: 1.18, marginTop: 6 }}>{p.teks}</div>
            </div>
          );
        })}
      </div>
    );
  };

