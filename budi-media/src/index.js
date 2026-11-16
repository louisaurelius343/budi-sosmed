// budi-media: penampung media SEMENTARA agar Instagram bisa mengambilnya lewat URL publik.
//   PUT    /upload            (Authorization: Bearer <UPLOAD_TOKEN>, body = JPEG atau MP4)  -> { url, key }
//   GET    /m/<key>.jpg|.mp4  publik, dipakai server Meta untuk mengambil media
//   DELETE /m/<key>.jpg|.mp4  (Authorization) hapus setelah terposting
// Media otomatis hilang setelah TTL_SEC (KV expirationTtl).
const TTL_SEC = 3600;
const KEY_RE = /^[A-Za-z0-9_-]{32}$/;
const TYPES = {
  jpg: { mime: 'image/jpeg', max: 8 * 1024 * 1024, label: 'foto maks 8 MB' },    // batas Instagram untuk foto
  mp4: { mime: 'video/mp4', max: 24 * 1024 * 1024, label: 'video maks 24 MB' },  // batas nilai KV 25 MiB
};

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff' },
});

function authorized(req, env) {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!env.UPLOAD_TOKEN || token.length !== env.UPLOAD_TOKEN.length) return false;
  let diff = 0; // perbandingan waktu-konstan
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ env.UPLOAD_TOKEN.charCodeAt(i);
  return diff === 0;
}

function randomKey() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32);
}

/** Kenali jenis file dari isinya (bukan dari header yang bisa dipalsukan). */
function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return 'mp4'; // "ftyp"
  return null;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    if (url.pathname === '/upload' && req.method === 'PUT') {
      if (!authorized(req, env)) return json({ error: 'tidak diizinkan' }, 401);
      if (Number(req.headers.get('content-length') || 0) > TYPES.mp4.max) return json({ error: 'file terlalu besar' }, 413);
      const buf = new Uint8Array(await req.arrayBuffer());
      const ext = sniff(buf);
      if (!ext) return json({ error: 'hanya JPEG atau MP4' }, 415);
      if (buf.length > TYPES[ext].max) return json({ error: `file terlalu besar (${TYPES[ext].label})` }, 413);
      const key = randomKey();
      await env.MEDIA.put(key, buf, { expirationTtl: TTL_SEC, metadata: { ext } });
      return json({ key, ext, url: `${url.origin}/m/${key}.${ext}`, expires_in: TTL_SEC });
    }

    const m = url.pathname.match(/^\/m\/([^/.]+)\.(jpg|mp4)$/);
    if (m && KEY_RE.test(m[1])) {
      if (req.method === 'DELETE') {
        if (!authorized(req, env)) return json({ error: 'tidak diizinkan' }, 401);
        await env.MEDIA.delete(m[1]);
        return new Response(null, { status: 204 });
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        const { value, metadata } = await env.MEDIA.getWithMetadata(m[1], 'arrayBuffer');
        // ekstensi di URL harus cocok dengan jenis file yang tersimpan (unggahan lama tanpa metadata = jpg)
        if (!value || (metadata?.ext ?? 'jpg') !== m[2]) return new Response('tidak ada / sudah kedaluwarsa', { status: 404 });
        return new Response(req.method === 'HEAD' ? null : value, {
          headers: {
            'content-type': TYPES[m[2]].mime, 'content-length': String(value.byteLength), 'accept-ranges': 'none',
            'cache-control': 'private, max-age=600', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff',
          },
        });
      }
    }
    return new Response('budi-media', { status: 404, headers: { 'x-robots-tag': 'noindex' } });
  },
};
