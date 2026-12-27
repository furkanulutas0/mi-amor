// Şifresiz fotoğraf, anı metni ya da anahtarın depoya girmesini engeller.
// node araclar/guvenlik-tara.js          → kaydedilecek dosyalar (commit öncesi kendiliğinden çalışır)
// node araclar/guvenlik-tara.js --gecmis → deponun bütün geçmişi
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const git = (...a) => execFileSync('git', a, { maxBuffer: 1 << 30 });
process.chdir(git('rev-parse', '--show-toplevel').toString().trim());
const oku = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

const YASAK = /(^|\/)(\.env[^/]*|\.web-anahtari|anilar\.json|silinenler\.jsonl)$|^(site\/fotograflar|orijinaller|silinenler|cizimler)\//;
const UZANTI = /\.(jpe?g|png|webp|heic|heif|gif|tiff?|avif|mov|mp4)$/i;
const IMZA = [[0, 'ffd8ff'], [0, '89504e47'], [0, '47494638'], [0, '52494646'], [4, '66747970']];
const gizli = [oku('.web-anahtari').trim(), ...[...oku('.env').matchAll(/^\s*\w*(?:KEY|TOKEN|SECRET)\w*\s*=\s*["']?([^"'\s]+)/gm)].map((m) => m[1])].filter((s) => s.length > 9);
let anilar = []; try { anilar = JSON.parse(oku('site/anilar.json') || '[]'); } catch { console.error('site/anilar.json okunamadı, güvenlik için duruldu.'); process.exit(1); }
const kisisel = anilar.flatMap((a) => [a.id, a.baslik, a.metin, a.balon, a.foto && path.basename(a.foto), a.asil]).filter((s) => s && s.length > 5);

const sorun = [];
function bak(yol, b) {
  if (YASAK.test(yol) || UZANTI.test(yol)) sorun.push(`${yol}: özel dosya`);
  else if (IMZA.some(([i, h]) => b.subarray(i, i + h.length / 2).toString('hex') === h)) sorun.push(`${yol}: şifresiz resim`);
  if (gizli.some((s) => b.includes(s))) sorun.push(`${yol}: gizli anahtar içeriyor`);
  if (kisisel.some((s) => b.includes(s))) sorun.push(`${yol}: anı bilgisi içeriyor`);
}
let n = 0;
if (process.argv[2] === '--gecmis') {
  for (const s of git('rev-list', '--objects', '--all').toString().trim().split('\n')) {
    const [h, ...p] = s.split(' '); if (!p.length || git('cat-file', '-t', h).toString().trim() !== 'blob') continue;
    bak(p.join(' '), git('cat-file', 'blob', h)); n++;
  }
} else {
  for (const f of git('diff', '--cached', '--name-only', '--diff-filter=d', '-z').toString().split('\0').filter(Boolean)) { bak(f, git('show', `:${f}`)); n++; }
}
if (sorun.length) { console.error(`\nDURDURULDU: herkese açık depoya gitmemesi gereken içerik var.\n${sorun.map((s) => `  - ${s}`).join('\n')}\n`); process.exit(1); }
console.log(`Güvenlik taraması temiz (${n} dosya).`);
