// Uçtan uca şifreleme. Tarayıcının kendi WebCrypto'su kullanılır, dış kütüphane yok.
// 6 haneli PIN tek başına zayıftır (1 milyon olasılık). Bu yüzden iki parça birden gerekir:
//   davet anahtarı (256 bit rastgele, her cihaza bir kez davet bağlantısıyla verilir) + PIN
// İkisi → sarma anahtarı → rastgele defter anahtarı → AES-256-GCM ile her dosya.
window.Kilit = (() => {
  const TUR = 1_000_000, BLOK = 64 * 1024, kod = new TextEncoder();
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const cozB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const rastgele = (n) => crypto.getRandomValues(new Uint8Array(n));
  const ad = () => [...rastgele(16)].map((b) => b.toString(16).padStart(2, '0')).join('') + '.kilit';

  const url64 = (s) => cozB64(s.replace(/-/g, '+').replace(/_/g, '/'));
  // Davet anahtarı tarayıcıda "dışarı verilemez" olarak tutulur.
  async function davet(metin) {
    const m = /(?:#anahtar=|^)([A-Za-z0-9_-]{43})$/.exec(String(metin).trim());
    if (!m) return null;
    const ham = url64(m[1]);
    const iz = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', ham)).subarray(0, 12));
    return { iz, sir: await crypto.subtle.importKey('raw', ham, 'HKDF', false, ['deriveKey']) };
  }
  async function sarma(pin, sir, tuz, tur) {
    const ham = await crypto.subtle.importKey('raw', kod.encode(pin), 'PBKDF2', false, ['deriveBits']);
    const p = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: tur }, ham, 256);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: p, info: kod.encode('mi-amor sarma v1') }, sir, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  }
  // Tanınan cihazın kaydı
  const depo = (kip, is) => new Promise((tamam, hata) => {
    const a = indexedDB.open('mi-amor', 1);
    a.onupgradeneeded = () => a.result.createObjectStore('cihaz');
    a.onerror = () => hata(a.error);
    a.onsuccess = () => { const t = a.result.transaction('cihaz', kip), i = is(t.objectStore('cihaz')); t.oncomplete = () => { a.result.close(); tamam(i.result); }; t.onerror = () => hata(t.error); };
  });
  const cihazYaz = (v) => depo('readwrite', (s) => s.put(v, 'davet'));
  const cihazOku = () => depo('readonly', (s) => s.get('davet'));
  // Boyut, içeriği ele vermesin diye 64 KB'lık bloklara tamamlanır. Dosya adı da imzaya girer: dosyalar yer değiştiremez.
  async function sifrele(anahtar, veri, isim) {
    const dolu = new Uint8Array(Math.ceil((veri.length + 4) / BLOK) * BLOK);
    new DataView(dolu.buffer).setUint32(0, veri.length); dolu.set(veri, 4);
    const iv = rastgele(12);
    const s = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: kod.encode(isim) }, anahtar, dolu));
    const c = new Uint8Array(12 + s.length); c.set(iv); c.set(s, 12); return c;
  }
  async function coz(anahtar, veri, isim) {
    const d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: veri.subarray(0, 12), additionalData: kod.encode(isim) }, anahtar, veri.subarray(12));
    return new Uint8Array(d, 4, new DataView(d).getUint32(0));
  }

  // Yazma tarafı (yalnızca Mac'te): kaydet(isim, bayt) her şifreli dosya için çağrılır.
  async function kilitle(pin, davetMetni, anilar, resimOku, kaydet, ilerle) {
    const dv = await davet(davetMetni);
    const anahtar = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const koy = async (veri) => { const i = ad(); await kaydet(i, await sifrele(anahtar, veri, i)); return i; };
    const liste = [];
    for (const [i, a] of anilar.entries()) {
      ilerle(i, anilar.length);
      const { id, ust, tema, tarih, baslik, balon, metin } = a, y = { id, ust, tema, tarih, baslik, balon, metin };
      for (const k of ['foto', 'onplan']) if (a[k]) { const r = await resimOku(a[k]); y[k] = { dosya: await koy(r.veri), tur: r.tur }; }
      liste.push(y);
    }
    const icerik = await koy(kod.encode(JSON.stringify(liste)));
    const tuz = rastgele(16), iv = rastgele(12);
    const sarili = await crypto.subtle.wrapKey('raw', anahtar, await sarma(pin, dv.sir, tuz, TUR), { name: 'AES-GCM', iv });
    await kaydet('defter.json', kod.encode(JSON.stringify({ surum: 1, davet: dv.iz, tur: TUR, tuz: b64(tuz), iv: b64(iv), anahtar: b64(new Uint8Array(sarili)), icerik })));
  }

  // Okuma tarafı: yanlış PIN'de null döner. Resimler gerektikçe indirilip çözülür.
  const al = async (isim, ayar) => { const y = await fetch(`kilitli/${isim}`, ayar); if (!y.ok) throw new Error('indirilemedi'); return y; };
  const kunye = async () => (await al('defter.json', { cache: 'no-store' })).json();
  async function ac(pin, sir, k) {
    const sarici = await sarma(pin, sir, cozB64(k.tuz), k.tur);
    let anahtar;
    try { anahtar = await crypto.subtle.unwrapKey('raw', cozB64(k.anahtar), sarici, { name: 'AES-GCM', iv: cozB64(k.iv) }, 'AES-GCM', false, ['decrypt']); } catch { return null; }
    const oku = async (isim) => coz(anahtar, new Uint8Array(await (await al(isim)).arrayBuffer()), isim);
    const resim = (r) => { let s; return () => (s ??= oku(r.dosya).then((v) => URL.createObjectURL(new Blob([v], { type: r.tur }))).catch((e) => { s = null; throw e; })); };
    const liste = JSON.parse(new TextDecoder().decode(await oku(k.icerik)));
    return liste.map((a) => ({ ...a, foto: resim(a.foto), onplan: a.onplan ? resim(a.onplan) : null }));
  }

  return { kilitle, ac, kunye, davet, cihazYaz, cihazOku, b64 };
})();
