import React from 'react';
import { Composition } from 'remotion';
import { Reel, PropsReel } from './Reel';
import { Aljabar, DURASI_ALJABAR } from './stickman/Aljabar';
import { Pelajaran, PropsPelajaran } from './pelajaran/Pelajaran';
import { Fotosintesis, PropsMotion } from './motion/Fotosintesis';
import { Explainer, PropsExplainer } from './motion/Explainer';

const contohExplainer: PropsExplainer = {
  judul: 'Contoh', tema: 'ungu', audio: '', durasi: 30, kata: [],
  shots: [
    { tipe: 'judul', narasi: '', mulai: 0, durasi: 3, judul: 'Dunning-Kruger', sub: 'kenapa yang sok tahu paling yakin?', emoji: '🧠' },
    { tipe: 'mitos', narasi: '', mulai: 3, durasi: 3, pernyataan: 'Petir tidak menyambar dua kali di tempat yang sama', vonis: 'mitos', emoji: '⚡', efek: 'kilat' },
    { tipe: 'angka', narasi: '', mulai: 6, durasi: 3, angka: 25, akhiran: 'x', label: 'disambar per tahun', emoji: '🏙️' },
    { tipe: 'daftar', narasi: '', mulai: 9, durasi: 3, judul: 'Tanda-tandanya', isi: [{ emoji: '😎', teks: 'Merasa paling paham' }, { emoji: '🙉', teks: 'Menolak masukan' }, { emoji: '📉', teks: 'Jarang belajar lagi' }] },
    { tipe: 'banding', narasi: '', mulai: 12, durasi: 3, kiri: { emoji: '🤡', judul: 'Pemula', teks: 'Yakin banget' }, kanan: { emoji: '🧑‍🏫', judul: 'Ahli', teks: 'Banyak ragu' } },
    { tipe: 'kurva', narasi: '', mulai: 15, durasi: 3, judul: 'Kurvanya', label_x: 'pengetahuan', label_y: 'percaya diri',
      titik: [{ x: 0, y: 0.1 }, { x: 0.15, y: 0.92, label: 'Puncak sok tahu' }, { x: 0.42, y: 0.15, label: 'Lembah sadar' }, { x: 1, y: 0.72, label: 'Ahli' }] },
    { tipe: 'alur', narasi: '', mulai: 18, durasi: 3, judul: 'Cara keluar', langkah: [{ emoji: '❓', teks: 'Tanya: aku yakin dari mana?' }, { emoji: '📚', teks: 'Belajar dari sumber' }, { emoji: '🗣️', teks: 'Minta masukan' }] },
    { tipe: 'dialog', narasi: '', mulai: 21, durasi: 3, judul: 'Ad hominem', a: 'Pendapatmu salah, kamu kan belum lulus!', b: 'Lho, yang salah argumenku atau aku?', reaksi: 'kaget', stempel: 'serang orang' },
    { tipe: 'fokus', narasi: '', mulai: 24, durasi: 3, emoji: '🧐', teks: 'Ragu itu tanda pintar', efek: 'goyang' },
    { tipe: 'penutup', narasi: '', mulai: 27, durasi: 3, teks: 'Makin banyak tahu, makin sadar belum tahu', cta: 'Follow buat fakta lain!', emoji: '✨', efek: 'konfeti' },
  ],
};

const contohMotion: PropsMotion = {
  audio: '', durasi: 27, kata: [],
  beats: [...Array(9)].map((_, i) => ({ mulai: i * 3, durasi: 3, narasi: '' })),
};

// Contoh naskah adegan (tanpa suara) untuk Remotion Studio; pelajaran.py menggantinya lewat --props.
const contohPelajaran: PropsPelajaran = {
  judul: 'Aljabar dasar', audio: '', durasi: 12, kata: [],
  adegan: [
    { narasi: 'Hai!', mulai: 0, durasi: 3, aksi: [{ jenis: 'pose', pose: 'lambai' }, { jenis: 'rumus', teks: 'x + 3 = 7', pada: 0.4 }] },
    { narasi: 'Timbangan', mulai: 3, durasi: 4, aksi: [{ jenis: 'pose', pose: 'jelaskan' }, { jenis: 'timbangan', kiri: ['x', '1', '1', '1'], kanan: ['1', '1', '1', '1', '1', '1', '1'] }] },
    { narasi: 'Ambil', mulai: 7, durasi: 3, aksi: [{ jenis: 'jalan', ke: 0.8 }, { jenis: 'timbangan', kiri: ['x'], kanan: ['1', '1', '1', '1'], pada: 0.5 }, { jenis: 'rumus', teks: 'x + 3 {merah:− 3} = 7 {merah:− 3}', pada: 0.5 }] },
    { narasi: 'Jadi', mulai: 10, durasi: 2, aksi: [{ jenis: 'rumus', teks: 'x = 4' }, { jenis: 'rayakan' }, { jenis: 'gelembung', teks: 'Gampang!', pada: 0.3 }] },
  ],
};

const FPS = 30;

// Contoh props untuk Remotion Studio (npm run studio). Saat dirender dari reel.py, props diganti lewat --props.
const contoh: PropsReel = {
  latar: '',
  durasi: 6,
  judul: 'Kopi keliling masih cuan?',
  akun: '@akunmu',
  warna: '#FFD400',
  kata: [
    { teks: 'Modal', mulai: 0.0, akhir: 0.37 },
    { teks: '50', mulai: 0.44, akhir: 1.0 },
    { teks: 'ribu,', mulai: 1.05, akhir: 1.4 },
    { teks: 'untung', mulai: 1.5, akhir: 1.9 },
    { teks: 'dua', mulai: 2.0, akhir: 2.3 },
    { teks: 'kali', mulai: 2.35, akhir: 2.6 },
    { teks: 'lipat?', mulai: 2.65, akhir: 3.2 },
  ],
};

export const Root: React.FC = () => (
  <>
  <Composition
    id="Explainer"
    component={Explainer}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={contohExplainer.durasi * FPS}
    defaultProps={contohExplainer}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round(props.durasi * FPS)) })}
  />
  <Composition
    id="Fotosintesis"
    component={Fotosintesis}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={contohMotion.durasi * FPS}
    defaultProps={contohMotion}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round(props.durasi * FPS)) })}
  />
  <Composition
    id="Pelajaran"
    component={Pelajaran}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={contohPelajaran.durasi * FPS}
    defaultProps={contohPelajaran}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round(props.durasi * FPS)) })}
  />
  <Composition
    id="Aljabar"
    component={Aljabar}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={DURASI_ALJABAR * FPS}
  />
  <Composition
    id="Reel"
    component={Reel}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={Math.round(contoh.durasi * FPS)}
    defaultProps={contoh}
    // panjang video mengikuti props.durasi dari reel.py
    calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round(props.durasi * FPS)) })}
  />
  </>
);
