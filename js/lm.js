// Model bahasa n-gram (trigram) dengan pemulusan Witten-Bell.
// reverse = true melatih dari kanan ke kiri, dipakai untuk menulis baris
// mundur dari kata rima.

import { words } from './lang.js';

export const BOS = '<s>';
export const EOS = '</s>';

export class NGram {
  constructor({ reverse = false } = {}) {
    this.reverse = reverse;
    this.uni = new Map();     // kata -> jumlah
    this.total = 0;
    this.ctx = [new Map(), new Map()]; // [bigram, trigram]: konteks -> Map(kata -> jumlah)
    this.ctxTotal = [new Map(), new Map()];
  }

  seq(line) {
    const w = Array.isArray(line) ? line.slice() : words(line);
    if (this.reverse) w.reverse();
    return [BOS, BOS, ...w, EOS];
  }

  addLine(line) {
    const s = this.seq(line);
    for (let i = 2; i < s.length; i++) {
      const w = s[i];
      this.uni.set(w, (this.uni.get(w) || 0) + 1);
      this.total++;
      this._bump(0, s[i - 1], w);
      this._bump(1, s[i - 2] + ' ' + s[i - 1], w);
    }
  }

  _bump(k, h, w) {
    let m = this.ctx[k].get(h);
    if (!m) { m = new Map(); this.ctx[k].set(h, m); }
    m.set(w, (m.get(w) || 0) + 1);
    this.ctxTotal[k].set(h, (this.ctxTotal[k].get(h) || 0) + 1);
  }

  get vocabSize() { return this.uni.size; }

  // Peluang unigram, dengan sisa massa untuk kata yang belum pernah dilihat.
  p1(w) {
    const V = this.uni.size + 1;
    return ((this.uni.get(w) || 0) + 1) / (this.total + V);
  }

  _wb(k, h, w, lower) {
    const m = this.ctx[k].get(h);
    if (!m) return lower;
    const c = this.ctxTotal[k].get(h);
    const T = m.size;
    return ((m.get(w) || 0) + T * lower) / (c + T);
  }

  // P(w | dua kata sebelumnya). prev dalam urutan model (sudah dibalik bila reverse).
  prob(w, prev2, prev1) {
    const p1 = this.p1(w);
    const p2 = this._wb(0, prev1, w, p1);
    return this._wb(1, prev2 + ' ' + prev1, w, p2);
  }

  // Konteks dari kata-kata sebelumnya (urutan baca biasa untuk model maju).
  context(prevWords) {
    const s = [BOS, BOS, ...prevWords];
    return [s[s.length - 2], s[s.length - 1]];
  }

  // Sebaran kata berikutnya, k teratas. filter(w) opsional.
  top(prevWords, k = 6, filter = null) {
    const [a, b] = this.context(prevWords);
    const out = [];
    for (const w of this.uni.keys()) {
      if (w === EOS) continue;
      if (filter && !filter(w)) continue;
      out.push([w, this.prob(w, a, b)]);
    }
    out.sort((x, y) => y[1] - x[1]);
    return out.slice(0, k);
  }

  // Kejutan (bit) setiap kata pada satu baris.
  surprisals(lineWords) {
    const s = [BOS, BOS, ...lineWords];
    const res = [];
    for (let i = 2; i < s.length; i++) {
      const w = s[i];
      const p = this.prob(w, s[i - 2], s[i - 1]);
      res.push({ word: w, p, bits: -Math.log2(p), known: this.uni.has(w) });
    }
    return res;
  }

  // Bagian trigram baris yang pernah terlihat utuh di korpus.
  trigramCoverage(lineWords) {
    const s = [BOS, BOS, ...lineWords, EOS];
    let seen = 0;
    for (let i = 2; i < s.length; i++) {
      const m = this.ctx[1].get(s[i - 2] + ' ' + s[i - 1]);
      if (m && m.has(s[i])) seen++;
    }
    return seen / (s.length - 2);
  }

  logProbLine(lineWords) {
    const s = [BOS, BOS, ...lineWords, EOS];
    let lp = 0;
    for (let i = 2; i < s.length; i++) lp += Math.log2(this.prob(s[i], s[i - 2], s[i - 1]));
    return lp;
  }

  // Ambil satu kata dari sebaran konteks dengan suhu tertentu.
  sample(prev2, prev1, temperature, rand, filter = null) {
    // Kandidat: hanya kata yang pernah muncul setelah kata sebelumnya, supaya
    // setiap pasangan kata pernah terlihat di korpus. Kebaruan datang dari
    // menyambung potongan baris yang berbagi kata.
    const cand = new Set();
    const tri = this.ctx[1].get(prev2 + ' ' + prev1);
    if (tri) for (const w of tri.keys()) cand.add(w);
    const bi = this.ctx[0].get(prev1);
    if (bi) for (const w of bi.keys()) cand.add(w);
    const items = [];
    let sum = 0;
    for (const w of cand) {
      if (filter && !filter(w)) continue;
      const q = Math.pow(this.prob(w, prev2, prev1), 1 / temperature);
      items.push([w, q]);
      sum += q;
    }
    if (!items.length) return null;
    let r = rand() * sum;
    for (const [w, q] of items) { r -= q; if (r <= 0) return w; }
    return items[items.length - 1][0];
  }
}

// Generator acak berbiji supaya hasil bisa diulang dalam tes.
export function seeded(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
