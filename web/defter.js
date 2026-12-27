(() => {
  const $ = (s, k = document) => k.querySelector(s);
  const sade = matchMedia('(prefers-reduced-motion: reduce)');
  const dar = matchMedia('(max-width:900px),(max-aspect-ratio:1/1)');
  const NS = 'http://www.w3.org/2000/svg';
  const sikistir = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  const kilitli = document.documentElement.hasAttribute('data-kilitli'); // web sürümü
  let anilar = [], yazilabilir = false, yapraklar = [], duraklar = [];
  let adim = 1, konum = 0, aktif = -1, yolBoy = 0;
  const BEKLE = 0.42; // her adımın sayfa sabit duran kısmı

  /* ---------- tarih ---------- */
  const gun = (t) => new Date(t + 'T12:00:00');
  const uzun = (t) => (t ? gun(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Tarihi eklenmedi');
  // Tarihsiz anılar yolun sonunda durur; aynı günün anıları eklenme sırasını korur.
  const sirala = () => anilar.sort((a, b) => (a.tarih || '9999').localeCompare(b.tarih || '9999'));

  /* ---------- yapraklar ---------- */
  function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  const ortak = '<div class="golge"></div><div class="sirt"></div>';
  const harfler = (s, n) => [...s].map((h, i) => `<b style="--n:${n + i}">${h}</b>`).join('');

  const KARALAMA = {
    gece: '<path pathLength="1" d="M128 26c-36 6-54 42-36 72 16 26 50 30 72 10-40 4-62-40-36-82Z"/><path pathLength="1" style="--n:1" d="m40 40 5 13 14 1-11 9 4 14-12-8-12 8 4-14-11-9 14-1Z"/><path pathLength="1" style="--n:2" d="M190 30v18m-9-9h18M30 120v14m-7-7h14"/><path pathLength="1" style="--n:3" d="M20 220v-52h36v52m0-30h40v-44h42v74m0-46h38v46M8 221h196M68 206h12m30-40h12m-12 20h12"/>',
    gunduz: '<path pathLength="1" d="M52 116h100c0 46-14 78-50 78s-50-32-50-78Z"/><path pathLength="1" style="--n:1" d="M151 128c34-8 36 36-7 38"/><path pathLength="1" style="--n:2" d="M34 208c40 14 98 14 138 0"/><path class="buhar" pathLength="1" d="M82 96c-14-18 14-26 0-46"/><path class="buhar" pathLength="1" d="M112 96c-14-20 16-32 0-60"/><path pathLength="1" style="--n:3" d="M102 162c-16-11-18-24-8-26 5 0 8 5 8 5s3-5 8-5c10 2 8 15-8 26Z"/>',
    gunbatimi: '<path pathLength="1" d="M50 150a55 55 0 0 1 110 0"/><path pathLength="1" style="--n:1" d="M14 151h182M34 172h142M60 193h90"/><path pathLength="1" style="--n:2" d="M105 72V46M160 95l18-20M50 95 32 75"/><path pathLength="1" style="--n:3" d="M44 34q10-11 18 0 10-11 18 0"/>',
  };

  // Web sürümünde resim bir adres değil, gerektiğinde indirip çözen bir işlevdir.
  // decode() sekme arka plandayken bekleyebildiği için yükleme olayı kullanılır.
  const yuklendi = (im, src) => new Promise((tamam, hata) => { im.onload = () => tamam(im); im.onerror = () => hata(new Error('Resim açılamadı.')); im.src = src; });
  const kaynak = async (r) => (typeof r === 'function' ? r() : r);

  function kapak() {
    const k = el(`<section class="yaprak kapak" data-tema="kapak" aria-label="Kapak"><div class="zemin"></div>
      <div class="kapak-ic"><div><h1 aria-label="Mi Amor"><span aria-hidden="true">${harfler('Mi', 0)}</span><span aria-hidden="true">${harfler('Amor', 2)}</span></h1><p>Anı defterimiz</p></div></div>
      <button class="kaydir" type="button">Kaydır, sayfa çevrilsin <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v17M4 13l8 8 8-8"/></svg></button>${ortak}</section>`);
    const kisi = anilar.filter((a) => a.onplan).pop();
    if (kisi) { const im = new Image(); kaynak(kisi.onplan).then((s) => { im.src = s; }).catch(() => im.remove()); im.alt = ''; im.className = 'cikartma'; $('.kapak-ic', k).append(im); }
    $('.kaydir', k).onclick = () => git(1);
    return k;
  }

  function aniYapragi(a, i) {
    const y = el(`<section class="yaprak ani"><div class="zemin"></div>
      <div class="basliklar"><p class="tarih"></p><h2></h2></div>
      <div class="kare">
        <button class="foto" type="button" aria-expanded="false"><span class="foto-3b">
          <span class="cek">Kartı çek</span><span class="cerceve"></span>
          <span class="pencere"><span class="resim eskiz"><img alt=""><img alt=""></span><span class="resim renkli"><img class="asil"></span></span>
          <span class="onplan"><img alt=""></span>
          <svg class="kalem" viewBox="0 0 60 60" aria-hidden="true"><path d="m4 56 6-18L42 6l12 12-32 32Z" fill="#f2ae49" stroke="#140e0d" stroke-width="4" stroke-linejoin="round"/><path d="m4 56 3-9 6 6Z" fill="#140e0d"/></svg>
        </span></button>
        <article class="kart" inert><h3></h3><div class="yazi" tabindex="0"></div><div class="kart-alt"><button class="k-kapat" type="button">Kartı kapat</button></div></article>
      </div>
      <p class="balon"><svg viewBox="0 0 240 130" preserveAspectRatio="none" aria-hidden="true"><path d="M176 33 236 4 210 47C230 57 237 68 237 78 237 106 184 127 120 127S3 106 3 78 56 29 120 29C140 29 160 30 176 33Z"/></svg><span></span></p>
      <svg class="karalama" viewBox="0 0 210 230" aria-hidden="true">${KARALAMA[a.tema] || KARALAMA.gunduz}</svg>
      <p class="ipucu">Fotoğrafa dokun, kartı çıksın</p><p class="sayfa-no">${i + 1}</p>${ortak}</section>`);
    y.dataset.tema = a.tema; y.dataset.id = a.id;
    y.setAttribute('aria-label', a.baslik);
    y.style.setProperty('--ust', a.ust || 0);
    y.style.setProperty('--egim', i % 2 ? '1.6deg' : '-1.6deg');
    $('.tarih', y).textContent = uzun(a.tarih);
    $('h2', y).textContent = a.baslik;
    let istendi = false;
    y.yukle = async () => {
      if (istendi) return; istendi = true;
      try {
        const [f, o] = await Promise.all([kaynak(a.foto), a.onplan && kaynak(a.onplan)]);
        await Promise.all([...y.querySelectorAll('.resim img')].map((im) => yuklendi(im, f)).concat(o ? yuklendi($('.onplan img', y), o) : []));
        y.hazir = true; ciz();
      } catch { setTimeout(() => { istendi = false; ciz(); }, 3000); }
    };
    $('.asil', y).alt = `${a.baslik} fotoğrafı, anı kartını aç`;
    if (!a.onplan) $('.onplan', y).remove();
    if (a.balon) $('.balon span', y).textContent = a.balon; else $('.balon', y).remove();
    $('.kart h3', y).textContent = a.tarih ? uzun(a.tarih) : a.baslik;
    $('.yazi', y).textContent = a.metin || 'Bu kart henüz boş.';
    if (yazilabilir) {
      const d = el('<button type="button">Düzenle</button>');
      d.onclick = () => formAc(a); $('.kart-alt', y).append(d);
    }
    const foto = $('.foto', y);
    foto.onclick = () => kart(y);
    $('.k-kapat', y).onclick = () => { kart(y, false); foto.focus({ preventScroll: true }); };
    foto.onpointermove = (e) => {
      if (e.pointerType !== 'mouse' || sade.matches) return;
      const r = foto.getBoundingClientRect();
      foto.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(2));
      foto.style.setProperty('--my', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(2));
    };
    foto.onpointerleave = () => { foto.style.setProperty('--mx', 0); foto.style.setProperty('--my', 0); };
    return y;
  }

  function sonYaprak() {
    const ic = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 8v44M8 30h44"/></svg>';
    const s = el(`<section class="yaprak son" data-tema="gunbatimi" aria-label="Son sayfa"><div class="zemin"></div><div class="son-ic"><h2>Devamını birlikte çizeceğiz</h2>
      ${yazilabilir ? `<button type="button" class="bos-kare">${ic}Yeni anı ekle</button><button type="button" class="web-dugme">Web için kilitle</button>` : '<div class="bos-kare">Sıradaki anı</div>'}</div>${ortak}</section>`);
    if (yazilabilir) { $('.bos-kare', s).onclick = () => formAc(); $('.web-dugme', s).onclick = webAc; }
    return s;
  }

  /* ---------- anı kartı ---------- */
  function kart(y, ac = !$('.kare', y).classList.contains('acik')) {
    const k = $('.kare', y); if (!k || k.classList.contains('acik') === ac) return;
    k.classList.toggle('acik', ac);
    $('.foto', y).setAttribute('aria-expanded', ac);
    $('.kart', y).inert = !ac;
    if (ac && !sade.matches) kalpSac(k);
  }
  function kalpSac(k) {
    for (let i = 0; i < 12; i++) {
      const s = document.createElementNS(NS, 'svg');
      s.setAttribute('viewBox', '0 0 32 30'); s.setAttribute('class', 'patla');
      s.innerHTML = '<path d="M16 27C6 19 2 14 3 9c1-6 9-7 13-1 4-6 12-5 13 1 1 5-3 10-13 18Z"/>';
      k.append(s);
      const a = i / 12 * Math.PI * 2 + Math.random() * .4, r = k.offsetWidth * (.55 + Math.random() * .3), d = Math.random() * 60 - 30;
      const x = Math.cos(a) * r, yy = Math.sin(a) * r;
      s.animate([
        { transform: 'translate(-50%,-50%) scale(0)' },
        { transform: `translate(${x}px,${yy}px) scale(${.7 + Math.random() * .8}) rotate(${d}deg)`, offset: .45, easing: 'ease-in' },
        { transform: `translate(${x * 1.1}px,${yy + 130}px) scale(.3) rotate(${d * 3}deg)`, opacity: 0 },
      ], { duration: 1100 + Math.random() * 400, easing: 'cubic-bezier(.1,.8,.3,1)', delay: 120, fill: 'backwards' }).onfinish = () => s.remove();
    }
  }

  /* ---------- anı tüneli ---------- */
  function yolCiz() {
    const t = $('.tunel'), W = t.clientWidth, H = t.clientHeight, n = yapraklar.length;
    const yatay = dar.matches;
    const bas = yatay ? 26 : 46, son = yatay ? W - (yazilabilir || kilitli ? 132 : 26) : H - (yazilabilir || kilitli ? 118 : 46);
    const nokta = (u) => {
      const dal = Math.sin(u * Math.PI * (n - 1) + .6) * (yatay ? 7 : 11), boy = bas + (son - bas) * u;
      return yatay ? [boy, 25 + dal] : [29 + dal, boy];
    };
    const parca = Math.max(60, n * 14);
    const d = Array.from({ length: parca + 1 }, (_, i) => (i ? 'L' : 'M') + nokta(i / parca).map((v) => v.toFixed(1)).join(' ')).join('');
    $('.yol-iz').setAttribute('d', d);
    const dolu = $('.yol-dolu'); dolu.setAttribute('d', d);
    yolBoy = dolu.getTotalLength(); dolu.style.strokeDasharray = yolBoy;
    t.classList.toggle('sik', !yatay && (son - bas) / (n - 1) < 42);
    duraklar.forEach((b, i) => {
      const u = i / (n - 1), [x, y] = nokta(u);
      b.style.translate = `${x}px ${y}px`;
      // Telefonda uçtaki etiketler ekrandan taşmasın.
      const s = $('span', b), yari = s.offsetWidth / 2 + 8;
      s.style.marginLeft = yatay ? `${sikistir(x, yari, Math.max(yari, son + 14 - yari)) - x}px` : '';
    });
    yolCiz.nokta = nokta;
  }

  function durakKur() {
    const k = $('.duraklar'), eski = new Map([...k.children].map((b) => [b.dataset.k, b]));
    duraklar = yapraklar.map((y, i) => {
      const a = anilar[i - 1], anahtar = i === 0 ? 'kapak' : a ? a.id : 'son';
      // Var olan duraklar korunur, böylece yeni anı araya girince yerlerine kayarlar.
      const b = eski.get(anahtar) || el('<button class="durak" type="button"><span></span></button>');
      eski.delete(anahtar); b.dataset.k = anahtar;
      const s = $('span', b); s.textContent = '';
      if (a && a.tarih) {
        s.append(gun(a.tarih).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }), ' ');
        const yil = document.createElement('small'); yil.textContent = a.tarih.slice(0, 4); s.append(yil);
      } else s.append(i === 0 ? 'Kapak' : a ? 'Tarihsiz' : 'Devamı');
      b.setAttribute('aria-label', a ? `${a.baslik}, ${uzun(a.tarih)}` : i ? 'Son sayfa' : 'Kapak');
      b.onclick = () => git(i);
      k.append(b); return b;
    });
    eski.forEach((b) => b.remove());
  }

  /* ---------- kurulum ve kaydırma ---------- */
  function kur(hedefId) {
    sirala();
    yapraklar = [kapak(), ...anilar.map(aniYapragi), sonYaprak()];
    yapraklar.forEach((y) => y.style.setProperty('visibility', 'hidden'));
    $('.yapraklar').replaceChildren(...yapraklar);
    aktif = -1; durakKur(); olc();
    if (hedefId) {
      const i = yapraklar.findIndex((y) => y.dataset.id === hedefId);
      if (i > 0) { git(i, true); }
    }
    ciz();
  }
  function olc() {
    const oran = scrollY / adim;
    adim = innerHeight * 1.15;
    $('.kaydirma').style.height = `${(yapraklar.length - 1) * adim + innerHeight}px`;
    yolCiz();
    return oran;
  }
  function git(i, hemen) {
    i = sikistir(i, 0, yapraklar.length - 1);
    scrollTo({ top: Math.ceil(i * adim), behavior: hemen || sade.matches ? 'instant' : 'smooth' });
    if (hemen) konum = scrollY;
  }

  function ciz() {
    const p = konum / adim, n = yapraklar.length;
    let yeni = 0, yolda = 0;
    yapraklar.forEach((y, i) => {
      if (y.yukle && Math.abs(p - i) < 2.2) y.yukle();
      let f = i === n - 1 ? 0 : sikistir((p - i - BEKLE) / (1 - BEKLE));
      f = f * f * (3 - 2 * f);
      if (f > .5) yeni = i + 1;
      yolda += f;
      const onceki = i ? sikistir((p - i + 1 - BEKLE) / (1 - BEKLE)) : 1;
      // Yalnızca duran sayfa, altındaki ve çevrilmekte olan çizilir.
      const gorunur = f < .995 && (onceki > 0 || i === 0);
      y.style.visibility = gorunur ? 'visible' : 'hidden';
      if (!gorunur) return;
      if (onceki > .4 && (!y.yukle || y.hazir)) y.classList.add('cizildi');
      if (sade.matches) { y.style.transform = `translateZ(${-i}px)`; y.style.opacity = f > .5 ? 0 : 1; return; }
      const egri = Math.sin(f * Math.PI);
      y.style.transform = `translateZ(${-(i % 3)}px) rotateX(${f * 178}deg) skewX(${egri * -3}deg)`;
      y.style.opacity = f > .85 ? (1 - f) / .15 : 1;
      y.style.setProperty('--golge', (egri * .45).toFixed(3));
      y.classList.toggle('arka', f > .5);
      y.style.zIndex = n - i;
    });
    if (yeni !== aktif) {
      aktif = yeni;
      document.body.dataset.tema = yapraklar[aktif].dataset.tema;
      yapraklar.forEach((y, i) => { y.inert = i !== aktif; if (i !== aktif && y.classList.contains('ani')) kart(y, false); });
      duraklar.forEach((b, i) => {
        b.classList.toggle('gecti', i <= aktif);
        if (i === aktif) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
    }
    const u = yolda / (n - 1), [x, y] = yolCiz.nokta(u);
    $('.yolcu').style.transform = `translate(${x}px,${y}px)`;
    $('.yol-dolu').style.strokeDashoffset = yolBoy * (1 - u);
  }

  let dokunuyor = false, sonKayma = 0;
  function dongu(z) {
    const fark = scrollY - konum;
    if (Math.abs(fark) > .4) { konum += fark * (sade.matches ? 1 : .16); ciz(); }
    else if (konum !== scrollY) { konum = scrollY; ciz(); }
    // Yarım kalmış sayfayı en yakın tarafa yatır.
    if (!dokunuyor && sonKayma && z - sonKayma > 260 && yapraklar.length) {
      sonKayma = 0;
      const p = scrollY / adim, i = Math.floor(p), k = p - i;
      if (k > BEKLE + .02 && k < .995) git(k > (1 + BEKLE) / 2 ? i + 1 : i);
    }
    requestAnimationFrame(dongu);
  }
  addEventListener('scroll', () => { sonKayma = performance.now(); }, { passive: true });
  addEventListener('touchstart', () => { dokunuyor = true; }, { passive: true });
  for (const o of ['touchend', 'touchcancel']) addEventListener(o, () => { dokunuyor = false; sonKayma = performance.now(); }, { passive: true });
  addEventListener('resize', () => { if (!yapraklar.length) return; const o = olc(); scrollTo({ top: o * adim, behavior: 'instant' }); konum = scrollY; ciz(); });
  addEventListener('keydown', (e) => {
    if (!yapraklar.length || kutu.open || webKutu.open || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape' && yapraklar[aktif]?.classList.contains('ani')) {
      const acikti = $('.acik', yapraklar[aktif]); kart(yapraklar[aktif], false);
      if (acikti) $('.foto', yapraklar[aktif]).focus({ preventScroll: true });
      return;
    }
    if (e.target.closest('.yazi') || (e.key === ' ' && e.target.closest('button'))) return;
    const yon = { ArrowDown: 1, PageDown: 1, ArrowRight: 1, ' ': 1, ArrowUp: -1, PageUp: -1, ArrowLeft: -1 }[e.key];
    if (yon) { e.preventDefault(); git(aktif + yon); }
  });

  /* ---------- ekleme ve düzenleme ---------- */
  const kutu = $('.form-kutu'), form = $('form', kutu), hata = $('.hata', kutu);
  const alan = $('.foto-sec'), onAsil = $('.on-asil'), onCizim = $('.on-cizim'), durum = $('.ciz-durum'), dCiz = $('.d-ciz'), dDegis = $('.d-degis'), dGemini = $('.d-gemini');
  // asil: seçilen fotoğraf, cizim: çizilmiş hâli, secili: deftere hangisi girecek, is: süren iş
  let duzenlenen = null, asil = null, cizim = null, secili = 'asil', degisti = false, is = null, iptal = null, mesgul = false, silOnay = false;

  function goster(el, src) { el.hidden = !src; if (src) el.src = src; else el.removeAttribute('src'); }
  function fotoCiz() {
    const kaynak = asil?.veri || duzenlenen?.foto;
    goster(onAsil, kaynak);
    goster(onCizim, cizim && secili === 'cizim' ? cizim.veri : null);
    $('.foto-yazi').hidden = !!kaynak; $('.ciz-alt').hidden = !kaynak;
    alan.classList.toggle('isliyor', !!iptal);
    dCiz.disabled = dGemini.disabled = !!iptal; dCiz.textContent = cizim || duzenlenen?.asil ? 'Yeniden çizdir' : 'Çizdir';
    dDegis.hidden = !cizim || !!iptal; dDegis.textContent = secili === 'cizim' ? 'Orijinali kullan' : 'Çizimi kullan';
  }
  function cizimiBirak() { iptal?.abort(); iptal = null; is = null; durum.textContent = ''; }
  function formAc(a = null) {
    cizimiBirak(); duzenlenen = a; asil = cizim = null; secili = 'asil'; degisti = false; silOnay = false; form.reset(); hata.textContent = '';
    $('#form-baslik').textContent = a ? 'Anıyı düzenle' : 'Yeni anı';
    $('.d-kaydet').textContent = a ? 'Kaydet' : 'Deftere ekle';
    $('.d-sil').hidden = !a; $('.d-sil').textContent = 'Anıyı sil';
    fotoCiz();
    if (a) for (const k of ['tarih', 'baslik', 'metin', 'balon', 'tema']) form.elements[k].value = a[k] || '';
    kutu.showModal(); kutu.scrollTop = 0;
  }
  async function fotoOku(dosya) {
    hata.textContent = '';
    const url = URL.createObjectURL(dosya);
    try {
      const im = await yuklendi(new Image(), url);
      const o = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * o); c.height = Math.round(im.naturalHeight * o);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      const veri = c.toDataURL('image/jpeg', .92);
      // Karanlık fotoğrafa gece, aydınlığa gündüz sayfası öner.
      const k = document.createElement('canvas'); k.width = k.height = 16;
      const kx = k.getContext('2d'); kx.drawImage(c, 0, 0, 16, 16);
      const v = kx.getImageData(0, 0, 16, 16).data; let isik = 0;
      for (let i = 0; i < v.length; i += 4) isik += v[i] * .3 + v[i + 1] * .59 + v[i + 2] * .11;
      return { veri, oran: c.width / c.height, tema: isik / 256 < 85 ? 'gece' : 'gunduz' };
    } catch { throw new Error('Bu fotoğraf açılamadı. JPG, PNG veya WebP olarak dene.'); }
    finally { URL.revokeObjectURL(url); }
  }
  // Fotoğraf seçilir seçilmez çizim başlar; hata olursa orijinal yerinde kalır.
  function fotoSec(dosya) {
    if (!dosya) return;
    cizimiBirak();
    const bu = is = (async () => {
      try {
        const s = await fotoOku(dosya); if (is !== bu) return;
        asil = s; cizim = null; secili = 'asil'; degisti = true;
        form.elements.tema.value = s.tema;
      } catch (e) { if (is === bu) { is = null; hata.textContent = e.message; } return; }
      await cizdir();
    })();
  }
  async function cizdir(yontem = 'mac') {
    const d = iptal = new AbortController();
    hata.textContent = ''; durum.textContent = yontem === 'gemini' ? 'Gemini çiziyor, bu biraz sürebilir.' : "Mac'inde çiziliyor…"; fotoCiz();
    try {
      if (!asil) {
        // Kayıtlı anı: varsa saklanan orijinalinden, yoksa sayfadaki fotoğraftan çiz.
        const a = duzenlenen;
        const y = await fetch(a.asil ? `/api/orijinal/${a.id}` : a.foto, { signal: d.signal });
        if (!y.ok) throw new Error('Bu anının fotoğrafı okunamadı.');
        const s = await fotoOku(await y.blob()); if (iptal !== d) return;
        asil = s;
      }
      const c = await istek('POST', '/api/ciz', { yontem, foto: asil.veri, oran: asil.oran, sahne: form.elements.sahne.value }, d.signal);
      const s = await fotoOku(await (await fetch(c.foto)).blob());
      if (iptal !== d) return;
      cizim = s; secili = 'cizim'; degisti = true; durum.textContent = 'Çizim hazır.';
      onCizim.classList.remove('gel'); void onCizim.offsetWidth; onCizim.classList.add('gel');
    } catch (e) {
      if (iptal !== d) return;
      durum.textContent = ''; hata.textContent = e.message;
    } finally { if (iptal === d) { iptal = null; is = null; fotoCiz(); } }
  }
  dCiz.onclick = () => { if (!iptal) is = cizdir(); };
  dGemini.onclick = () => { if (!iptal) is = cizdir('gemini'); };
  dDegis.onclick = () => { secili = secili === 'cizim' ? 'asil' : 'cizim'; degisti = true; onCizim.classList.remove('gel'); fotoCiz(); };
  form.elements.foto.onchange = (e) => fotoSec(e.target.files[0]);
  alan.ondragover = (e) => { e.preventDefault(); alan.classList.add('ustunde'); };
  alan.ondragleave = () => alan.classList.remove('ustunde');
  alan.ondrop = (e) => { e.preventDefault(); alan.classList.remove('ustunde'); fotoSec(e.dataTransfer.files[0]); };

  async function istek(yontem, yol, veri, signal) {
    let y;
    try { y = await fetch(yol, { method: yontem, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(veri || {}), signal }); }
    catch { throw new Error('Sunucuya ulaşılamadı. "node sunucu.js" çalışıyor mu?'); }
    const c = await y.json(); if (!y.ok) throw new Error(c.hata); return c;
  }
  async function calis(yazi, dugme, is) {
    if (mesgul) return;
    const eski = dugme.textContent; mesgul = true; dugme.textContent = yazi; hata.textContent = '';
    const hepsi = form.querySelectorAll('.form-alt button'); hepsi.forEach((b) => { b.disabled = true; });
    try { await is(); } catch (e) { hata.textContent = e.message; dugme.textContent = eski; }
    finally { mesgul = false; hepsi.forEach((b) => { b.disabled = false; }); }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const g = Object.fromEntries(['tarih', 'baslik', 'metin', 'balon', 'tema'].map((k) => [k, form.elements[k].value.trim()]));
    calis('Çiziliyor…', $('.d-kaydet'), async () => {
      if (is) {
        await is;
        // Çizim beklerken hata çıktıysa sormadan orijinali kaydetme.
        if (hata.textContent) throw new Error(`${hata.textContent} Orijinal fotoğrafla kaydetmek için tekrar bas.`);
      }
      if (!duzenlenen && !asil) throw new Error('Önce bir fotoğraf seç.');
      if (!g.tarih) { form.elements.tarih.focus(); throw new Error('Geçerli bir tarih seç.'); }
      if (!g.baslik) { form.elements.baslik.focus(); throw new Error('Anıya bir başlık yaz.'); }
      if (degisti && asil) {
        g.foto = secili === 'cizim' ? cizim.veri : asil.veri;
        if (secili === 'cizim') g.asil = asil.veri;
      }
      const a = duzenlenen ? await istek('PUT', `/api/anilar/${duzenlenen.id}`, g) : await istek('POST', '/api/anilar', g);
      anilar = anilar.filter((x) => x.id !== a.id).concat(a);
      kutu.close(); kur(a.id);
      $('[role=status]').textContent = `${a.baslik}, ${uzun(a.tarih)} tarihine yerleşti.`;
    });
  };
  $('.d-sil').onclick = () => {
    if (!silOnay) { silOnay = true; $('.d-sil').textContent = 'Emin misin? Sil'; return; }
    calis('Siliniyor…', $('.d-sil'), async () => {
      await istek('DELETE', `/api/anilar/${duzenlenen.id}`);
      const i = anilar.indexOf(duzenlenen); anilar.splice(i, 1);
      kutu.close(); kur(); git(i, true); ciz();
    });
  };
  $('.d-vazgec').onclick = () => kutu.close();
  kutu.addEventListener('close', cizimiBirak);
  kutu.addEventListener('cancel', (e) => { if (mesgul) e.preventDefault(); });
  $('.ekle-dugme').onclick = () => formAc();

  /* ---------- web için kilitleme (yalnızca Mac'te) ---------- */
  const webKutu = $('.web-kutu'), wf = $('form', webKutu), wHata = $('.hata', webKutu), wDurum = $('.w-durum');
  let kilitleniyor = false;
  let anahtarMetni = null;
  function davetYaz() {
    let kok = '';
    try { const u = new URL(wf.elements.adres.value.trim()); if (u.protocol === 'https:' || u.hostname === 'localhost') kok = u.origin + u.pathname; } catch { /* adres henüz yok */ }
    if (kok) localStorage.setItem('web-adres', kok);
    wf.elements.davet.value = anahtarMetni ? (kok ? `${kok}#anahtar=${anahtarMetni}` : 'Yukarıya sitenin adresini yaz') : '';
    $('.w-kopyala').disabled = !kok;
  }
  function webAc() {
    wf.reset(); wHata.textContent = wDurum.textContent = ''; anahtarMetni = null; $('.w-davet').hidden = true;
    wf.elements.adres.value = localStorage.getItem('web-adres') || ''; webKutu.showModal();
  }
  wf.elements.adres.oninput = davetYaz;
  $('.w-kopyala').onclick = async () => { await navigator.clipboard.writeText(wf.elements.davet.value); wDurum.textContent = 'Bağlantı kopyalandı.'; };
  $('.w-vazgec').onclick = () => webKutu.close();
  webKutu.addEventListener('cancel', (e) => { if (kilitleniyor) e.preventDefault(); });
  webKutu.addEventListener('close', () => { wf.reset(); anahtarMetni = null; });
  // Yeniden kodlamak konum ve cihaz bilgisi gibi gizli etiketleri de siler.
  async function webResmi(yol) {
    const im = await yuklendi(new Image(), yol);
    const o = Math.min(1, 1536 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * o); c.height = Math.round(im.naturalHeight * o);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise((r) => c.toBlob(r, 'image/webp', .88));
    return { veri: new Uint8Array(await b.arrayBuffer()), tur: b.type };
  }
  wf.onsubmit = async (e) => {
    e.preventDefault(); if (kilitleniyor) return;
    const pin = wf.elements.pin.value; wHata.textContent = '';
    if (!/^\d{6}$/.test(pin)) { wHata.textContent = 'PIN 6 rakamdan oluşmalı.'; return; }
    if (/^(\d)\1+$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin)) { wHata.textContent = 'Bu PIN çok kolay. Başka bir tane seç.'; return; }
    if (pin !== wf.elements.tekrar.value) { wHata.textContent = "İki PIN aynı değil."; return; }
    const hepsi = wf.querySelectorAll('button'); kilitleniyor = true; hepsi.forEach((b) => { b.disabled = true; });
    try {
      wDurum.textContent = 'Kilitleniyor…';
      await istek('POST', '/api/web/basla');
      const { anahtar } = await istek('POST', '/api/web/anahtar', { yenile: wf.elements.yenile.checked });
      await Kilit.kilitle(pin, anahtar, anilar, webResmi, (ad, veri) => istek('POST', '/api/web/dosya', { ad, veri: Kilit.b64(veri) }), (i, n) => { wDurum.textContent = `Kilitleniyor… ${i + 1} / ${n}`; });
      await istek('POST', '/api/web/bitir');
      wf.elements.pin.value = wf.elements.tekrar.value = ''; wf.elements.yenile.checked = false;
      anahtarMetni = anahtar; $('.w-davet').hidden = false; davetYaz();
      wDurum.textContent = 'Hazır. Projedeki "web" klasörünü yayınlayabilirsin. Yeni anı ekleyince bunu tekrar yap.';
    } catch (h) { wDurum.textContent = ''; wHata.textContent = h.message; }
    finally { kilitleniyor = false; hepsi.forEach((b) => { b.disabled = false; }); if (anahtarMetni) davetYaz(); }
  };

  /* ---------- kilit ekranı (web sürümü) ---------- */
  async function kilitEkrani() {
    document.body.classList.add('kilitte');
    const k = el(`<section class="yaprak kapak kilit"><div class="zemin"></div><div class="kilit-ic">
      <svg viewBox="0 0 120 140" aria-hidden="true"><path class="halka" d="M32 66V42a28 28 0 0 1 56 0v24"/><rect x="14" y="62" width="92" height="70" rx="12"/><path class="kalp" d="M60 116C44 103 40 96 42 89c2-9 13-9 18-1 5-8 16-8 18 1 2 7-2 14-18 27Z"/></svg>
      <h1>Bu defter kilitli</h1>
      <form class="f-pin" hidden><label for="pin">6 haneli PIN</label><div class="pin"><input id="pin" type="text" inputmode="numeric" maxlength="6" autocomplete="off" aria-describedby="mesaj">${'<i aria-hidden="true"></i>'.repeat(6)}</div></form>
      <form class="f-davet" hidden><label>Davet bağlantısı<input type="text" name="davet" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="submit">Bu cihazı tanıt</button></form>
      <p id="mesaj" role="alert"></p></div></section>`);
    $('.yapraklar').replaceChildren(k);
    const fPin = $('.f-pin', k), fDavet = $('.f-davet', k), mesaj = $('#mesaj', k), giris = $('#pin', k), kutular = [...k.querySelectorAll('.pin i')];
    if (!window.isSecureContext || !crypto.subtle) { mesaj.textContent = 'Defter yalnızca güvenli (https) bağlantıda açılır.'; return new Promise(() => {}); }
    // Davet anahtarı adresin # kısmında gelir: sunucuya hiç gönderilmez, adres çubuğundan da hemen silinir.
    const gelen = location.hash; if (gelen) history.replaceState(null, '', location.pathname);
    addEventListener('hashchange', () => { if (location.hash.startsWith('#anahtar=')) location.reload(); });
    let kunye = null, cihaz = null;
    const sor = () => {
      fPin.hidden = !cihaz; fDavet.hidden = !!cihaz;
      if (!cihaz && !mesaj.textContent) mesaj.textContent = 'Bu cihaz henüz tanınmıyor. Davet bağlantısını aç ya da buraya yapıştır.';
      if (cihaz) giris.focus();
    };
    async function tanit(metin) {
      const d = await Kilit.davet(metin);
      if (!d) { mesaj.textContent = 'Davet bağlantısı eksik görünüyor. Tamamını kopyala.'; return; }
      if (d.iz !== kunye.davet) { mesaj.textContent = 'Bu davet bağlantısı artık geçerli değil. Yenisini iste.'; return; }
      cihaz = d; mesaj.textContent = '';
      await Kilit.cihazYaz(d).catch(() => { mesaj.textContent = 'Bu tarayıcı cihazı hatırlayamıyor, bağlantıyı her seferinde açman gerekecek.'; });
      navigator.storage?.persist?.();
    }
    while (!kunye) {
      try { kunye = await Kilit.kunye(); } catch { mesaj.textContent = 'Defter indirilemedi. Yeniden deneniyor…'; await new Promise((t) => setTimeout(t, 3000)); }
    }
    mesaj.textContent = '';
    const kayit = await Kilit.cihazOku().catch(() => null);
    if (kayit?.iz === kunye.davet) cihaz = kayit;
    if (gelen.startsWith('#anahtar=') && !cihaz) await tanit(gelen);
    sor();
    fDavet.onsubmit = async (e) => { e.preventDefault(); mesaj.textContent = ''; await tanit(fDavet.elements.davet.value); fDavet.reset(); sor(); };
    return new Promise((tamam) => {
      let suruyor = false;
      const yaz = () => kutular.forEach((b, i) => { b.classList.toggle('dolu', i < giris.value.length); b.classList.toggle('sira', i === giris.value.length); });
      yaz();
      giris.oninput = async () => {
        giris.value = giris.value.replace(/\D/g, '').slice(0, 6); yaz();
        if (giris.value.length < 6 || suruyor) return;
        suruyor = true; giris.readOnly = true; mesaj.textContent = 'Açılıyor…'; k.classList.remove('yanlis');
        let liste = null;
        try { liste = await Kilit.ac(giris.value, cihaz.sir, kunye); mesaj.textContent = liste ? '' : 'PIN yanlış. Tekrar dene.'; }
        catch { mesaj.textContent = 'Defter indirilemedi. Bağlantını kontrol edip tekrar dene.'; }
        giris.value = ''; suruyor = false; giris.readOnly = false;
        if (!liste) { yaz(); k.classList.add('yanlis'); giris.focus(); return; }
        k.classList.add('acildi');
        setTimeout(() => { document.body.classList.remove('kilitte'); tamam(liste); }, sade.matches ? 0 : 900);
      };
    });
  }
  function kilitleyiciKur() {
    // Sayfayı yenilemek anahtarı ve çözülmüş resimleri bellekten atar.
    const d = $('.ekle-dugme'); d.textContent = 'Kilitle'; d.onclick = () => location.reload();
    let gizlendi = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) gizlendi = Date.now();
      else if (gizlendi && Date.now() - gizlendi > 10 * 60 * 1000) location.reload();
    });
  }

  /* ---------- masa süsleri ---------- */
  for (const [tur, adet] of [['gece', 26], ['gunduz', 12], ['kalp', 12]]) for (let i = 0; i < adet; i++) {
    const s = document.createElement('i'); s.className = `m-${tur}`;
    const b = 12 + Math.random() * 16;
    s.style.cssText = `--x:${tur === 'gece' ? Math.random() * 100 : (tur === 'kalp' ? 14 : 36) + Math.random() * 84}%;--y:${Math.random() * 100}%;--b:${b}px;--s:${2 + Math.random() * 2.5}s;--g:-${Math.random() * 16}s`;
    $('.masa').append(s);
  }

  (async () => {
    history.scrollRestoration = 'manual';
    if (kilitli) { anilar = await kilitEkrani(); kilitleyiciKur(); document.title = 'Mi Amor, anı defterimiz'; }
    else try {
      const d = await fetch('/api/durum').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      yazilabilir = !!d.yazilabilir; $('.gemini').hidden = !d.gemini;
      anilar = await fetch('anilar.json', { cache: 'no-store' }).then((r) => r.json());
    } catch {
      $('.yapraklar').append(el('<section class="yaprak"><div class="son-ic"><h2 style="font-size:1.6rem">Defter açılamadı</h2><p>Klasörde "node sunucu.js" çalıştırıp localhost:4321 adresini aç.</p></div></section>'));
      return;
    }
    $('.ekle-dugme').hidden = !yazilabilir && !kilitli;
    kur(); requestAnimationFrame(dongu);
    document.fonts?.ready.then(yolCiz);
    dar.addEventListener('change', yolCiz);
  })();
})();
