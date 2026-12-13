// Alat bahasa: memecah kata, memenggal suku kata, mencari rima.

const VOWELS = new Set(['a', 'i', 'u', 'e', 'o']);
const DIGRAPHS = ['ng', 'ny', 'kh', 'sy'];
const DIPHTHONGS = new Set(['ai', 'au', 'oi', 'ei']);
const CLITICS = ['nya', 'lah', 'kah', 'pun', 'ku', 'mu'];

export function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’`]/g, "'");
}

// Kata dalam satu baris, huruf kecil, tanda baca dibuang.
export function words(line) {
  return normalize(line)
    .replace(/[^a-z\-\s']/g, ' ')
    .split(/\s+/)
    .map(w => w.replace(/^[-']+|[-']+$/g, ''))
    .filter(Boolean);
}

function isDiphthong(w, i) {
  if (!DIPHTHONGS.has(w.slice(i, i + 2))) return false;
  const rest = w.slice(i + 2);
  return rest === '' || CLITICS.includes(rest);
}

// Memecah satu potongan (tanpa tanda hubung) menjadi suku kata.
function syllabifyPart(w) {
  if (!w) return [];
  // Cari inti (vokal / diftong).
  const nuclei = [];
  for (let i = 0; i < w.length; i++) {
    if (!VOWELS.has(w[i])) continue;
    if (isDiphthong(w, i)) { nuclei.push([i, i + 2]); i++; }
    else nuclei.push([i, i + 1]);
  }
  if (!nuclei.length) return [w];
  // Konsonan di antara inti: kelompokkan digraf sebagai satu bunyi.
  const units = s => {
    const u = [];
    for (let i = 0; i < s.length;) {
      const two = s.slice(i, i + 2);
      if (DIGRAPHS.includes(two)) { u.push(two); i += 2; } else { u.push(s[i]); i++; }
    }
    return u;
  };
  const sylls = [];
  let start = 0;
  for (let n = 0; n < nuclei.length; n++) {
    const [, end] = nuclei[n];
    if (n === nuclei.length - 1) { sylls.push(w.slice(start)); break; }
    const nextStart = nuclei[n + 1][0];
    const cons = units(w.slice(end, nextStart));
    let keep; // berapa konsonan tinggal di suku ini
    if (cons.length <= 1) keep = 0;
    else if (cons.length === 2) keep = 1;
    else keep = cons.length - 2;
    const cut = end + cons.slice(0, keep).join('').length;
    sylls.push(w.slice(start, cut));
    start = cut;
  }
  return sylls;
}

export function syllabify(word) {
  return normalize(word).split('-').filter(Boolean).flatMap(p => syllabifyPart(p.replace(/'/g, '')));
}

export function syllableCount(line) {
  return words(line).reduce((n, w) => n + syllabify(w).length, 0);
}

// Kata yang tidak bisa diucapkan (tanpa vokal, deret konsonan panjang).
export function looksLikeWord(w) {
  const s = normalize(w).replace(/[-']/g, '');
  if (!/[aiueo]/.test(s)) return false;
  if (/[^aiueo]{5,}/.test(s)) return false;
  if (/(.)\1\1/.test(s)) return false;
  return true;
}

// Bunyi akhir: inti + koda suku kata terakhir.
export function rhymeKey(word) {
  const s = syllabify(word);
  const last = s[s.length - 1] || '';
  const m = last.match(/([aiueo]+)([^aiueo]*)$/);
  if (!m) return { rime: last, nucleus: '', coda: last, last, word: normalize(word) };
  return { rime: m[1] + m[2], nucleus: m[1], coda: m[2], last, word: normalize(word) };
}

const NASAL = new Set(['n', 'ng', 'm']);
const STOP = new Set(['k', 't', 'p', 'h']);

// 1 = rima sempurna, 0.6 = kata yang sama, 0.5 = mirip, 0.3 = lemah, 0 = tidak berima.
export function rhymeScore(a, b) {
  const A = rhymeKey(a), B = rhymeKey(b);
  if (!A.rime || !B.rime) return { score: 0, kind: 'tidak', A, B };
  if (A.word === B.word) return { score: 0.6, kind: 'sama', A, B };
  if (A.rime === B.rime) return { score: 1, kind: 'sempurna', A, B };
  const nucleusSame = A.nucleus.slice(-1) === B.nucleus.slice(-1);
  if (nucleusSame && ((NASAL.has(A.coda) && NASAL.has(B.coda)) || (STOP.has(A.coda) && STOP.has(B.coda)))) {
    return { score: 0.5, kind: 'mirip', A, B };
  }
  if (A.coda && A.coda === B.coda) return { score: 0.3, kind: 'lemah', A, B };
  if (nucleusSame && (!A.coda || !B.coda)) return { score: 0.3, kind: 'lemah', A, B };
  return { score: 0, kind: 'tidak', A, B };
}

export const STOPWORDS = new Set(`yang dan di ke dari itu ini pada untuk dengan tak tidak juga saja pun lagi
sudah akan ada jangan kalau jika supaya agar biar walau sampai setiap tiap kita aku kamu engkau kau
dia mereka saya sangat makin memang bisa mau tapi karena seperti bagai dalam atas bawah oleh sambil
nanti dulu dahulu baru boleh hendak harus sedang belum telah lebih paling begitu sini sana mana apa
siapa kapan selalu`.split(/\s+/));

export function contentWords(line) {
  return words(line).filter(w => !STOPWORDS.has(w) && w.length > 2);
}
