// Otak mesin: semua model yang dilatih dari korpus, dan bisa terus belajar
// dari pantun yang ditulis pemain selama duel.

import { parseCorpus, THEMES } from './corpus.js';
import { NGram } from './lm.js';
import { NaiveBayes } from './nb.js';
import { words, contentWords, rhymeKey } from './lang.js';

// Kata benda/gambaran yang lazim di sampiran, dan kata pesan yang lazim di isi.
// Dipakai sebagai "contoh tambahan" untuk pengenal peran baris.
const IMAGERY = `pohon buah bunga daun burung ikan kucing ayam kambing kodok laut sungai kali danau kolam
pantai pulau kapal perahu sampan layar sawah ladang kebun padi jagung hujan angin bulan bintang
matahari langit gunung bukit hutan pasar kota jalan rumah meja batu kayu kain baju sepeda kereta
lampu air tanah pasir ombak dahan ranting pagar atap jendela pisang mangga kelapa durian jeruk tomat
kopi teh roti nasi sate bakso pergi membeli beli naik makan dipetik ditanam terbang hinggap berlayar
merah kuning hijau biru putih hitam pagi sore warung kebun`;
const MESSAGE = `hati rindu cinta sayang kasih ilmu belajar budi sabar jangan harus supaya agar kalau jika
janji teman sahabat jujur hormat ibu ayah guru doa hidup mimpi pikiran rajin malas marah maaf setia
bahagia sedih senang susah ingat lupa jauh tunggu menunggu kamu aku kita hormati sayangi`;

// Kata kunci awal tiap tema (pengetahuan awal untuk pengenal tema).
export const THEME_SEEDS = {
  nasihat: 'jangan harus hormat sopan jujur sabar budi baik buruk nasihat hidup orang tua pesan rajin malas hemat',
  ilmu: 'ilmu belajar sekolah guru buku membaca menulis pintar pandai rajin tahu ujian pelajaran pengetahuan',
  cinta: 'cinta sayang kasih hati adinda kekasih setia janji memandang senyum manis jatuh',
  rindu: 'rindu jauh pulang kampung menunggu tunggu kenangan teringat ingat pisah sepi kabar lama',
  jenaka: 'lucu tertawa geli kucing ompong gigi tidur ngorok lapar makan nenek kakek kambing ketawa',
  sahabat: 'sahabat teman kawan bersama tolong bantu setia kawan saudara gotong royong susah senang',
};

export class Brain {
  constructor({ pantun = null } = {}) {
    this.fwd = new NGram();
    this.rev = new NGram({ reverse: true });
    this.theme = new NaiveBayes(THEMES);
    this.role = new NaiveBayes(['sampiran', 'isi']);
    this.corpusLines = new Set();
    this.ends = { sampiran: new Map(), isi: new Map() }; // kata akhir -> {n, themes}
    this.cooc = new Map(); // kata isi -> Map(kata -> jumlah) dalam satu pantun
    this.learnedWords = new Set();
    this.learnedLines = 0;
    this.pantun = pantun || parseCorpus();
    for (const p of this.pantun) this._ingest(p.lines, p.theme);
    for (const [t, ws] of Object.entries(THEME_SEEDS)) this.theme.add(ws.split(/\s+/), t, 1);
    this.role.add(IMAGERY.split(/\s+/), 'sampiran', 1);
    this.role.add(MESSAGE.split(/\s+/), 'isi', 1);
    this.baseVocab = new Set(this.fwd.uni.keys());
  }

  _ingest(lines, theme, { learning = false } = {}) {
    lines.forEach((line, i) => {
      const w = words(line);
      if (!w.length) return;
      this.fwd.addLine(w);
      this.rev.addLine(w);
      this.corpusLines.add(w.join(' '));
      const role = i < 2 ? 'sampiran' : 'isi';
      this.role.add(contentWords(line), role);
      const end = w[w.length - 1];
      const m = this.ends[role];
      const e = m.get(end) || { n: 0, themes: new Map() };
      e.n++;
      if (theme) e.themes.set(theme, (e.themes.get(theme) || 0) + 1);
      m.set(end, e);
      if (learning) for (const x of w) if (!this.baseVocab.has(x)) this.learnedWords.add(x);
    });
    // Tema pantun dibawa oleh isi; sampiran hanya gambaran, jadi tidak dipakai.
    if (theme) this.theme.add(lines.slice(2).flatMap(contentWords), theme);
    const isiWords = lines.slice(2).flatMap(contentWords);
    const all = lines.flatMap(contentWords);
    for (const a of isiWords) {
      let m = this.cooc.get(a);
      if (!m) { m = new Map(); this.cooc.set(a, m); }
      for (const b of all) if (b !== a) m.set(b, (m.get(b) || 0) + 1);
    }
  }

  // Belajar dari pantun pemain di tengah permainan.
  learn(lines, theme) {
    this._ingest(lines, theme, { learning: true });
    this.learnedLines += lines.filter(l => words(l).length).length;
  }

  classifyTheme(lines) {
    const isi = lines.slice(2).flatMap(contentWords);
    return this.theme.predict(isi.length ? isi : lines.flatMap(contentWords));
  }

  classifyRole(line) {
    return this.role.predict(contentWords(line));
  }

  // Kata yang sering muncul bersama kata-kata ini (untuk menjawab sesuai topik).
  related(seed) {
    const score = new Map();
    for (const s of seed) {
      const m = this.cooc.get(s);
      if (m) for (const [w, n] of m) score.set(w, (score.get(w) || 0) + n);
    }
    return score;
  }

  // Kata akhir kandidat untuk satu peran, disaring rimanya.
  endWords(role, { theme = null, rime = null, notRime = null } = {}) {
    const out = [];
    const pool = new Map(this.ends[role]);
    // Untuk sampiran, kata akhir isi juga boleh dipakai (dan sebaliknya) dengan bobot kecil.
    const other = this.ends[role === 'isi' ? 'sampiran' : 'isi'];
    for (const [w, e] of other) if (!pool.has(w)) pool.set(w, { n: e.n * 0.25, themes: e.themes });
    for (const [w, e] of pool) {
      const k = rhymeKey(w);
      if (rime && k.rime !== rime) continue;
      if (notRime && k.rime === notRime) continue;
      let weight = e.n;
      if (theme) weight *= 1 + 2 * (e.themes.get(theme) || 0);
      out.push([w, weight]);
    }
    return out;
  }
}
