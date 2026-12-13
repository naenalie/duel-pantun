// Evaluasi untuk bagian riset di README. Jalankan: node scripts/evaluate.mjs
import { Brain, THEME_SEEDS } from '../js/brain.js';
import { judge } from '../js/judge.js';
import { compose } from '../js/composer.js';
import { parseCorpus, THEMES } from '../js/corpus.js';
import { NaiveBayes } from '../js/nb.js';
import { syllabify, contentWords, words } from '../js/lang.js';

const out = [];
const log = s => { out.push(s); console.log(s); };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const f = (n, d = 2) => n.toFixed(d);

// 1. Pemenggal suku kata vs hitungan manual (KBBI).
const GOLD = {
  pagi: 2, matahari: 4, pantai: 2, kerbau: 2, harimau: 3, pulau: 2, kain: 2, main: 2, bermain: 3,
  baik: 2, laut: 2, saudara: 3, haus: 2, mau: 2, sungai: 2, santai: 2, ilmu: 2, ekstra: 2,
  instruksi: 3, struktur: 2, proklamasi: 4, pramuka: 3, menyanyi: 3, nyanyian: 3, bangun: 2,
  mengapa: 3, syukur: 2, khusus: 2, akhir: 2, makhluk: 2, sekolah: 3, belajar: 3, perpustakaan: 5,
  kemudian: 4, dia: 2, siang: 2, uang: 2, duit: 2, buah: 2, koala: 3, air: 2, aula: 2, daun: 2,
  pauh: 2, 'berakit-rakit': 5, 'kupu-kupu': 4, 'sedikit-sedikit': 6, pantainya: 3, bajunya: 3,
  kalau: 2, walau: 2, pisau: 2, hijau: 2, amboi: 2, survei: 2, bioskop: 3, piano: 3, radio: 3,
  televisi: 4, komputer: 3, kalkulator: 4, tekor: 2, gorengan: 3, ngantuk: 2, nyamuk: 2, dunia: 3,
  bahagia: 4, ia: 2, mengikuti: 4, memperhatikan: 5, ditinggalkan: 4, transportasi: 4, april: 2,
  kompleks: 2,
};
const wrong = Object.entries(GOLD).filter(([w, n]) => syllabify(w).length !== n);
log(`## Pemenggal suku kata\n${Object.keys(GOLD).length - wrong.length}/${Object.keys(GOLD).length} kata benar (${f(100 * (1 - wrong.length / Object.keys(GOLD).length), 1)}%). Salah: ${wrong.map(([w, n]) => `${w} (${syllabify(w).join('·')}, seharusnya ${n})`).join(', ')}`);

const corpus = parseCorpus();
// Bentuk korpus
const shapeOk = corpus.filter(p => p.lines.every(l => { const n = words(l).reduce((a, w) => a + syllabify(w).length, 0); return n >= 8 && n <= 12; })).length;
log(`\n## Korpus\n${corpus.length} pantun, ${corpus.length * 4} baris, ${new Brain().fwd.vocabSize} kata unik. ${shapeOk}/${corpus.length} pantun semua barisnya 8-12 suku kata.`);

// 2. Naive Bayes tema, leave-one-out.
let themeHit = 0, roleHit = 0, roleN = 0;
const majority = Math.max(...THEMES.map(t => corpus.filter(p => p.theme === t).length));
for (let i = 0; i < corpus.length; i++) {
  const nb = new NaiveBayes(THEMES);
  const role = new NaiveBayes(['sampiran', 'isi']);
  for (const [t, ws] of Object.entries(THEME_SEEDS)) nb.add(ws.split(/\s+/), t, 1);
  corpus.forEach((p, k) => {
    if (k === i) return;
    nb.add(p.lines.slice(2).flatMap(contentWords), p.theme);
    p.lines.forEach((l, j) => role.add(contentWords(l), j < 2 ? 'sampiran' : 'isi'));
  });
  if (nb.predict(corpus[i].lines.slice(2).flatMap(contentWords)).best === corpus[i].theme) themeHit++;
  corpus[i].lines.forEach((l, j) => { roleN++; if (role.predict(contentWords(l)).best === (j < 2 ? 'sampiran' : 'isi')) roleHit++; });
}
log(`\n## Naive Bayes (leave-one-out)\nTema: ${themeHit}/${corpus.length} = ${f(100 * themeHit / corpus.length, 1)}% (tebak kelas terbanyak: ${f(100 * majority / corpus.length, 1)}%).\nPeran baris sampiran/isi: ${roleHit}/${roleN} = ${f(100 * roleHit / roleN, 1)}% (acak: 50%).`);

// 3. Kejutan: pantun korpus yang belum pernah dilihat model vs pantun buatan mesin.
const heldOut = [];
for (let i = 0; i < corpus.length; i++) {
  const b = new Brain({ pantun: corpus.filter((_, k) => k !== i) });
  heldOut.push(judge(corpus[i].lines, b).meanBits);
}
const brain = new Brain();
const NEW = [
  ['Beli pulsa di konter depan', 'Konternya tutup karena hujan', 'Tugas kuliah datang berdepan', 'Semangat jangan sampai luntur di jalan'],
  ['Kapal selam lewat Selat Lombok', 'Membawa jagung dan kelapa muda', 'Kalau rindu jangan mengamuk', 'Simpan dulu di dalam dada'],
  ['Kipas angin berputar pelan', 'Di atas meja ada kalkulator', 'Rajin menabung setiap bulan', 'Biar liburan tidak tekor'],
];
const newBits = NEW.map(p => judge(p, brain).meanBits);
log(`\n## Kejutan (bit per kata, kata rima dihitung dua kali)\nPantun korpus, model dilatih tanpa pantun itu: rata-rata ${f(mean(heldOut))} bit.\nPantun baru dengan kata di luar korpus (3 contoh di halaman): ${newBits.map(x => f(x)).join(', ')} bit.`);

// 4. Balasan mesin.
for (const T of [0.6, 1.0, 1.4]) {
  const res = [];
  let fail = 0;
  for (let s = 1; s <= 40; s++) {
    const user = corpus[(s * 11) % corpus.length].lines;
    const r = compose(brain, { userLines: user, temperature: T, seed: s * 97 });
    if (!r.lines) { fail++; continue; }
    const j = judge(r.lines, brain);
    const valid = j.lines.every(l => l.okCount) && j.rhyme.ac.score >= 0.6 && j.rhyme.bd.score >= 0.6 && j.rhyme.ac.A.rime !== j.rhyme.bd.A.rime;
    const lines = r.lines.map(l => words(l).join(' '));
    const novel = lines.filter(l => !brain.corpusLines.has(l)).length / 4;
    const themeSame = r.theme === brain.classifyTheme(user.slice(2)).best;
    res.push({ valid, novel, bits: j.meanBits, total: j.total, si: j.points.sampiran, themeSame });
  }
  log(`\n## Balasan mesin, suhu ${T} (40 percobaan)\nGagal menyusun: ${fail}. Sah a-b-a-b + 8-12 suku kata: ${res.filter(r => r.valid).length}/${res.length}. Baris baru (tidak ada di korpus): ${f(100 * mean(res.map(r => r.novel)), 1)}%. Kejutan rata-rata: ${f(mean(res.map(r => r.bits)))} bit. Nilai rata-rata: ${f(mean(res.map(r => r.total)), 1)}/100 (sampiran-isi ${f(mean(res.map(r => r.si)), 1)}/20).`);
}

// 5. Lawan yang belajar.
const b2 = new Brain();
const rows = NEW.map(p => { const before = judge(p, b2).meanBits; b2.learn(p, 'nasihat'); const after = judge(p, b2).meanBits; return [before, after]; });
log(`\n## Mesin belajar dari pemain\nPantun yang sama ditulis ulang setelah mesin belajar: ${rows.map(([a, b]) => `${f(a)} → ${f(b)}`).join(', ')} bit.`);
