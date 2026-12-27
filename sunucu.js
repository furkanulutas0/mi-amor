// Mi Amor anı defteri: bağımlılıksız yerel sunucu.  Çalıştır: node sunucu.js
const http = require('http');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { randomUUID, randomBytes } = require('crypto');

const PORT = Number(process.env.PORT) || 4321;
const SITE = path.resolve(process.env.SITE || path.join(__dirname, 'site'));
const VERI = path.join(SITE, 'anilar.json');
const COP = path.join(SITE, '..', 'silinenler');
const KES = path.join(__dirname, 'araclar', 'kisileri-kes.swift');
const ASIL = path.join(SITE, '..', 'orijinaller');
const WEB = path.join(SITE, '..', 'web');
const ENV = process.env.ENV_DOSYA || path.join(__dirname, '.env');
const GEMINI = process.env.GEMINI_ADRES || 'https://generativelanguage.googleapis.com/v1beta/interactions';
const SINIR = 30 * 1024 * 1024;
const TEMALAR = ['gece', 'gunduz', 'gunbatimi'];
const TUR = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};

class Hata extends Error { constructor(kod, mesaj) { super(mesaj); this.kod = kod; } }

const oku = async () => JSON.parse(await fs.readFile(VERI, 'utf8'));
async function yaz(liste) {
  await fs.writeFile(VERI + '.tmp', JSON.stringify(liste, null, 2) + '\n');
  await fs.rename(VERI + '.tmp', VERI);
}

// Yazma işlemleri sıraya girer; iki kayıt birbirini ezmez.
let kuyruk = Promise.resolve();
const sirayla = (is) => { const s = kuyruk.then(is); kuyruk = s.catch(() => {}); return s; };

function tarihGecerli(t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const d = new Date(t + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === t;
}

function alanlar(g) {
  const m = (v, n) => String(v ?? '').trim().slice(0, n);
  const a = { tarih: m(g.tarih, 10), baslik: m(g.baslik, 60), balon: m(g.balon, 60), metin: m(g.metin, 1200), tema: TEMALAR.includes(g.tema) ? g.tema : 'gunduz' };
  if (!tarihGecerli(a.tarih)) throw new Hata(400, 'Geçerli bir tarih seç.');
  if (!a.baslik) throw new Hata(400, 'Anıya bir başlık yaz.');
  return a;
}

const calistir = (k, arg, sure = 40000) => new Promise((ok) => execFile(k, arg, { timeout: sure }, (e) => ok(!e)));

function resimCoz(veri) {
  const e = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(veri || '');
  if (!e) throw new Hata(400, 'Bu fotoğraf okunamadı. JPG, PNG veya WebP dene.');
  return e;
}

/* ---------- Gemini ile çizim ---------- */
// Her istekte okunur; anahtar eklenince sunucuyu yeniden başlatmak gerekmez.
async function ayarlar() {
  const m = await fs.readFile(ENV, 'utf8').catch(() => '');
  const a = Object.fromEntries([...m.matchAll(/^\s*(\w+)\s*=\s*(.*?)\s*$/gm)].map((x) => [x[1], x[2].replace(/^(["'])(.*)\1$/, '$2')]));
  return { anahtar: a.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '', model: a.GEMINI_MODEL || 'gemini-nano-banana-3' };
}
const PROMPT = (sahne) => `Modern 2D cartoon illustration of ${sahne}, clean dark outlines, expressive slightly enlarged eyes, soft cel shading with subtle warm blush, smooth color fills, keep exact facial likeness, expressions, hairstyles, hijab/clothing patterns, accessories, and background composition from the reference photo, no photorealistic texture, crisp digital art.`;
const ORANLAR = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'];
const enYakinOran = (o) => {
  const uzak = (s) => { const [a, b] = s.split(':'); return Math.abs(Math.log(a / b / o)); };
  return ORANLAR.reduce((x, y) => (uzak(y) < uzak(x) ? y : x));
};

/* ---------- Mac'te çizim: fotoğraf bilgisayardan çıkmaz ---------- */
const CIZICI = path.join(__dirname, 'araclar', 'cizgi-roman.swift');
let derleme = null;
// Çizici ilk kullanımda (ve kaynağı değişince) bir kez derlenir.
function cizici() {
  return (derleme ??= (async () => {
    const hedef = path.join(__dirname, 'araclar', '.derleme', 'cizgi-roman');
    const [k, h] = await Promise.all([fs.stat(CIZICI), fs.stat(hedef).catch(() => null)]);
    if (!h || h.mtimeMs < k.mtimeMs) {
      await fs.mkdir(path.dirname(hedef), { recursive: true });
      if (!(await calistir('/usr/bin/swiftc', ['-O', CIZICI, '-o', hedef], 180000))) throw new Hata(500, "Çizici hazırlanamadı. Mac'te Xcode komut satırı araçları kurulu olmalı.");
    }
    return hedef;
  })().finally(() => { derleme = null; }));
}
async function macteCiz(g) {
  if (process.platform !== 'darwin') throw new Hata(501, "Bu çizim yalnızca Mac'te çalışır.");
  const [, tur, veri] = resimCoz(g.foto);
  const program = await cizici();
  const klasor = await fs.mkdtemp(path.join(os.tmpdir(), 'mi-amor-'));
  try {
    const girdi = path.join(klasor, `girdi.${tur}`), cikti = path.join(klasor, 'cikti.jpg');
    await fs.writeFile(girdi, Buffer.from(veri, 'base64'));
    if (!(await calistir(program, [girdi, cikti]))) throw new Hata(500, 'Fotoğraf çizilemedi. Tekrar dene.');
    return { foto: `data:image/jpeg;base64,${await fs.readFile(cikti, 'base64')}` };
  } finally { await fs.rm(klasor, { recursive: true, force: true }); }
}

/* ---------- web çıktısı: buraya yalnızca tarayıcıda şifrelenmiş dosyalar gelir ---------- */
const BASLIKLAR = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Strict-Transport-Security': 'max-age=31536000',
};
async function webCikti(is, g) {
  const yeni = path.join(WEB, 'kilitli.yeni'), hedef = path.join(WEB, 'kilitli');
  if (is === 'basla') { await fs.rm(yeni, { recursive: true, force: true }); await fs.mkdir(yeni, { recursive: true }); return { tamam: true }; }
  if (is === 'dosya') {
    if (!/^([0-9a-f]{32}\.kilit|defter\.json)$/.test(g.ad || '')) throw new Hata(400, 'Geçersiz dosya adı.');
    await fs.writeFile(path.join(yeni, g.ad), Buffer.from(String(g.veri), 'base64')); return { tamam: true };
  }
  if (is === 'anahtar') {
    // Davet anahtarı Mac'te kalır; böylece yeni anı ekleyince bağlantılar bozulmaz.
    const yer = path.join(SITE, '..', '.web-anahtari');
    let a = g.yenile ? '' : (await fs.readFile(yer, 'utf8').catch(() => '')).trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(a)) { a = randomBytes(32).toString('base64url'); await fs.writeFile(yer, a + '\n', { mode: 0o600 }); }
    return { anahtar: a };
  }
  if (is !== 'bitir') throw new Hata(404, 'Bulunamadı.');
  await fs.access(path.join(yeni, 'defter.json')).catch(() => { throw new Hata(400, 'Kilitleme yarım kaldı. Tekrar dene.'); });
  let sayfa = await fs.readFile(path.join(SITE, 'index.html'), 'utf8');
  const degis = (a, b) => { if (!sayfa.includes(a)) throw new Hata(500, 'Web sayfası hazırlanamadı.'); sayfa = sayfa.replace(a, () => b); };
  degis('<html lang="tr">', '<html lang="tr" data-kilitli>');
  degis('<title>Mi Amor, anı defterimiz</title>', '<title>Kilitli defter</title>');
  degis('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${BASLIKLAR['Content-Security-Policy']}">\n<meta name="referrer" content="no-referrer">`);
  await fs.writeFile(path.join(WEB, 'index.html'), sayfa);
  for (const f of ['stil.css', 'kilit.js', 'defter.js']) await fs.copyFile(path.join(SITE, f), path.join(WEB, f));
  // Netlify ile Cloudflare Pages "_headers", Vercel "vercel.json" okur.
  await fs.writeFile(path.join(WEB, '_headers'), '/*\n' + Object.entries(BASLIKLAR).map(([k, v]) => `  ${k}: ${v}\n`).join(''));
  await fs.writeFile(path.join(WEB, 'vercel.json'), JSON.stringify({ headers: [{ source: '/(.*)', headers: Object.entries(BASLIKLAR).map(([key, value]) => ({ key, value })) }] }, null, 2) + '\n');
  await fs.writeFile(path.join(WEB, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  await fs.rm(hedef, { recursive: true, force: true }); await fs.rename(yeni, hedef);
  return { tamam: true };
}

async function geminiyleCiz(g) {
  const { anahtar, model } = await ayarlar();
  if (!anahtar) throw new Hata(503, 'Çizim için Gemini anahtarı gerekli. Proje klasöründeki .env dosyasına ekle.');
  const [, tur, veri] = resimCoz(g.foto);
  const sahne = String(g.sahne ?? '').replace(/\s+/g, ' ').trim().slice(0, 300) || 'the people and the scene in the reference photo';
  const oran = Number(g.oran) > 0 ? Number(g.oran) : 0.75;
  let y, c;
  try {
    y = await fetch(GEMINI, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': anahtar },
      signal: AbortSignal.timeout(180000),
      body: JSON.stringify({
        model,
        store: false, // fotoğraf ve çizim Google'ın etkileşim geçmişinde tutulmasın
        input: [{ type: 'text', text: PROMPT(sahne) }, { type: 'image', mime_type: `image/${tur}`, data: veri }],
        response_format: { type: 'image', aspect_ratio: enYakinOran(oran), image_size: '1K' },
      }),
    });
    c = await y.json().catch(() => ({}));
  } catch (e) {
    throw new Hata(504, e.name === 'TimeoutError' ? 'Gemini çok uzun sürdü. Tekrar dene.' : "Gemini'ye ulaşılamadı. İnternet bağlantını kontrol et.");
  }
  if (!y.ok) {
    const m = String(c.error?.message || '');
    console.error('Gemini', y.status, m);
    if (y.status === 401 || y.status === 403 || /api key/i.test(m)) throw new Hata(502, 'Gemini anahtarı kabul etmedi. .env dosyasındaki anahtarı kontrol et.');
    if (y.status === 429) throw new Hata(502, 'Gemini kotan doldu ya da hesabında faturalandırma açık değil.');
    throw new Hata(502, `Gemini çizemedi (${y.status}). ${m.slice(0, 160)}`);
  }
  const resim = (c.steps || []).filter((s) => s.type === 'model_output').flatMap((s) => s.content || []).filter((b) => b.type === 'image' && b.data).pop();
  if (!resim) {
    console.error('Gemini görsel döndürmedi', c.status, JSON.stringify(c.errors || ''));
    throw new Hata(502, 'Gemini bu fotoğraf için çizim döndürmedi. Yeniden çizdirmeyi dene.');
  }
  return { foto: `data:${resim.mime_type || 'image/png'};base64,${resim.data}` };
}

async function fotoKaydet(veri, asilVeri) {
  const e = resimCoz(veri), o = asilVeri ? resimCoz(asilVeri) : null;
  const ad = randomUUID().slice(0, 8);
  const uzanti = e[1] === 'jpeg' ? 'jpg' : e[1];
  const klasor = path.join(SITE, 'fotograflar');
  const dosya = path.join(klasor, `${ad}.${uzanti}`);
  await fs.writeFile(dosya, Buffer.from(e[2], 'base64'));
  // Çizimin aslı site klasörünün dışında durur: yayınlanmaz ama yeniden çizdirilebilir.
  let asil = null;
  if (o) {
    asil = `${ad}.${o[1] === 'jpeg' ? 'jpg' : o[1]}`;
    await fs.mkdir(ASIL, { recursive: true });
    await fs.writeFile(path.join(ASIL, asil), Buffer.from(o[2], 'base64'));
  }
  // Kişileri ayırmak yalnızca süs: başarısız olursa anı yine kaydedilir.
  let onplan = null;
  if (process.platform === 'darwin') {
    const png = path.join(klasor, `${ad}-kisiler.png`);
    if (await calistir('/usr/bin/swift', [KES, dosya, png])) onplan = `fotograflar/${ad}-kisiler.png`;
  }
  return { foto: `fotograflar/${ad}.${uzanti}`, onplan, ust: 0, asil };
}

async function copeTasi(ani) {
  await fs.mkdir(COP, { recursive: true });
  for (const f of [ani.foto, ani.onplan]) if (f) await fs.rename(path.join(SITE, f), path.join(COP, path.basename(f))).catch(() => {});
  if (ani.asil) await fs.rename(path.join(ASIL, ani.asil), path.join(COP, `orijinal-${ani.asil}`)).catch(() => {});
}

async function govde(istek) {
  const p = []; let n = 0;
  for await (const c of istek) { n += c.length; if (n > SINIR) throw new Hata(413, 'Fotoğraf çok büyük.'); p.push(c); }
  try { return JSON.parse(Buffer.concat(p).toString()); } catch { throw new Hata(400, 'İstek okunamadı.'); }
}

async function api(istek, yol) {
  if (yol === '/api/durum') return { yazilabilir: true, gemini: !!(await ayarlar()).anahtar };
  const id = decodeURIComponent(yol.split('/')[3] || '');
  // Başka bir sitenin bu deftere yazmasını engelle.
  if (istek.headers.origin && istek.headers.origin !== `http://${istek.headers.host}`) throw new Hata(403, 'İzin yok.');
  if (!/^application\/json/.test(istek.headers['content-type'] || '')) throw new Hata(415, 'JSON bekleniyor.');

  if (istek.method === 'POST' && yol.startsWith('/api/web/')) return webCikti(yol.slice(9), await govde(istek));
  if (istek.method === 'POST' && yol === '/api/ciz') {
    const g = await govde(istek);
    return g.yontem === 'gemini' ? geminiyleCiz(g) : macteCiz(g);
  }
  if (istek.method === 'POST' && yol === '/api/anilar') {
    const g = await govde(istek); const a = alanlar(g);
    const ani = { id: randomUUID(), ...(await fotoKaydet(g.foto, g.asil)), ...a };
    return sirayla(async () => { await yaz([...(await oku()), ani]); return ani; });
  }
  if (istek.method === 'PUT' && id) {
    const g = await govde(istek); const a = alanlar(g);
    if (!(await oku()).some((x) => x.id === id)) throw new Hata(404, 'Bu anı bulunamadı.');
    const yeni = g.foto ? await fotoKaydet(g.foto, g.asil) : {};
    return sirayla(async () => {
      const l = await oku(); const i = l.findIndex((x) => x.id === id);
      if (i < 0) throw new Hata(404, 'Bu anı bulunamadı.');
      const eski = l[i]; l[i] = { ...eski, ...yeni, ...a };
      await yaz(l); if (g.foto) await copeTasi(eski);
      return l[i];
    });
  }
  if (istek.method === 'DELETE' && id) {
    return sirayla(async () => {
      const l = await oku(); const ani = l.find((x) => x.id === id);
      if (!ani) throw new Hata(404, 'Bu anı bulunamadı.');
      await yaz(l.filter((x) => x !== ani)); await copeTasi(ani);
      await fs.appendFile(path.join(COP, 'silinenler.jsonl'), JSON.stringify(ani) + '\n');
      return { tamam: true };
    });
  }
  throw new Hata(404, 'Bulunamadı.');
}

http.createServer(async (istek, yanit) => {
  const json = (kod, v) => { yanit.writeHead(kod, { 'Content-Type': TUR['.json'], 'Cache-Control': 'no-store' }); yanit.end(JSON.stringify(v)); };
  try {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(istek.headers.host || '')) throw new Hata(403, 'İzin yok.');
    const yol = new URL(istek.url, 'http://localhost').pathname;
    if (istek.method === 'GET' && yol.startsWith('/api/orijinal/')) {
      const ani = (await oku()).find((x) => x.id === decodeURIComponent(yol.slice(14)));
      const b = ani?.asil && await fs.readFile(path.join(ASIL, path.basename(ani.asil))).catch(() => null);
      if (!b) throw new Hata(404, 'Bulunamadı.');
      yanit.writeHead(200, { 'Content-Type': TUR[path.extname(ani.asil)], 'Cache-Control': 'no-store' });
      return yanit.end(b);
    }
    if (yol.startsWith('/api/')) return json(200, await api(istek, yol));
    const dosya = path.join(SITE, yol === '/' ? 'index.html' : decodeURIComponent(yol));
    if (!dosya.startsWith(SITE + path.sep)) throw new Hata(403, 'İzin yok.');
    const icerik = await fs.readFile(dosya).catch(() => { throw new Hata(404, 'Bulunamadı.'); });
    yanit.writeHead(200, { 'Content-Type': TUR[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    yanit.end(icerik);
  } catch (e) {
    if (!e.kod || typeof e.kod !== 'number') console.error(e);
    json(typeof e.kod === 'number' ? e.kod : 500, { hata: typeof e.kod === 'number' ? e.message : 'Kaydedilemedi, tekrar dene.' });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Defter açık: http://localhost:${PORT}`));
