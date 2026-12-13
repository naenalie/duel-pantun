// Mesin menulis pantun balasan:
// 1. menebak tema pantun lawan (Naive Bayes),
// 2. memilih kata rima untuk isi yang dekat dengan topik lawan,
// 3. mencari kata rima sampiran yang bunyinya sama (a-b-a-b),
// 4. menulis tiap baris MUNDUR dari kata rima dengan trigram terbalik,
// 5. menyaring kandidat (8-12 suku kata), lalu memberi skor dan memilih.

import { words, syllabify, rhymeKey, contentWords } from './lang.js';
import { BOS, EOS, seeded } from './lm.js';
import { MIN_SYL as MIN, MAX_SYL as MAX } from './judge.js';

function pickWeighted(items, temperature, rand) {
  if (!items.length) return null;
  const q = items.map(([w, x]) => [w, Math.pow(Math.max(x, 1e-9), 1 / temperature)]);
  const sum = q.reduce((a, [, x]) => a + x, 0);
  let r = rand() * sum;
  for (const [w, x] of q) { r -= x; if (r <= 0) return w; }
  return q[q.length - 1][0];
}

const sylCache = new Map();
const syl = w => {
  if (w === EOS || w === BOS) return 0;
  let n = sylCache.get(w);
  if (n === undefined) { n = syllabify(w).length; sylCache.set(w, n); }
  return n;
};

// Satu baris, ditulis dari kanan ke kiri mulai dari kata rima.
function growBackward(brain, end, temperature, rand) {
  const out = [end];
  let n = syl(end);
  let p2 = BOS, p1 = end;
  for (let step = 0; step < 14; step++) {
    const w = brain.rev.sample(p2, p1, temperature, rand, x => {
      if (x === EOS) return n >= MIN;
      if (x === BOS) return false;
      return n + syl(x) <= MAX && !out.includes(x);
    });
    if (!w) return { words: null, why: 'buntu' };
    if (w === EOS) return { words: out.slice().reverse(), why: null };
    out.push(w);
    n += syl(w);
    p2 = p1; p1 = w;
  }
  return { words: null, why: 'terlalu panjang' };
}

function lineCandidates(brain, end, { role, theme, related, avoid, temperature, rand, tries = 90 }) {
  const seen = new Map();
  const rejected = { 'terlalu panjang': 0, buntu: 0, 'mengulang isi': 0 };
  for (let t = 0; t < tries; t++) {
    const g = growBackward(brain, end, temperature, rand);
    if (!g.words) { rejected[g.why]++; continue; }
    const text = g.words.join(' ');
    if (seen.has(text)) continue;
    const cw = g.words.filter(w => avoid.has(w));
    if (cw.length) { rejected['mengulang isi']++; continue; }
    const fluency = brain.fwd.logProbLine(g.words) / (g.words.length + 1); // rata-rata log2 per kata
    const roleP = brain.classifyRole(text).probs.find(x => x.label === role).p;
    const themeP = role === 'isi' && theme ? brain.theme.predict(contentWords(text)).probs.find(x => x.label === theme).p : 0.5;
    const rel = g.words.reduce((a, w) => a + (related.get(w) ? 1 : 0), 0);
    const copy = brain.corpusLines.has(text);
    const cover = brain.fwd.trigramCoverage(g.words);
    const score = fluency + 3 * cover + 2 * Math.log(roleP + 1e-6) + (role === 'isi' ? 1.5 * Math.log(themeP + 1e-6) : 0)
      + 0.4 * rel - (copy ? 2.5 : 0);
    seen.set(text, { text, words: g.words, score, fluency, roleP, themeP, copy, cover, count: g.words.reduce((a, w) => a + syl(w), 0) });
  }
  return { list: [...seen.values()].sort((a, b) => b.score - a.score), rejected };
}

function chooseLine(cands, temperature, rand) {
  const top = cands.slice(0, 8);
  if (!top.length) return null;
  const best = top[0].score;
  const items = top.map(c => [c, Math.exp((c.score - best) / 1.5)]);
  const pick = pickWeighted(items.map(([c, x], i) => [i, x]), temperature, rand);
  return top[pick];
}

export function compose(brain, { userLines = [], temperature = 1, seed = Date.now() } = {}) {
  const rand = seeded(seed);
  const log = [];
  const userIsi = userLines.slice(2);
  const themeGuess = brain.classifyTheme(userIsi.some(l => words(l).length) ? userIsi : userLines);
  const theme = themeGuess.best;
  const seedWords = userLines.flatMap(contentWords);
  const related = brain.related(seedWords);
  log.push({ kind: 'tema', theme, probs: themeGuess.probs, evidence: themeGuess.evidence });

  // Kata rima isi yang punya pasangan bunyi untuk sampiran.
  const hasPartner = (w) => brain.endWords('sampiran', { rime: rhymeKey(w).rime }).some(([x]) => x !== w);
  const weightIsi = list => list
    .filter(([w]) => hasPartner(w))
    .map(([w, x]) => [w, x * (1 + 1.5 * (related.get(w) || 0))]);

  for (let attempt = 0; attempt < 6; attempt++) {
    const endA = pickWeighted(weightIsi(brain.endWords('isi', { theme })), temperature, rand);
    if (!endA) break;
    const rA = rhymeKey(endA).rime;
    const endB = pickWeighted(weightIsi(brain.endWords('isi', { theme, notRime: rA })), temperature, rand);
    if (!endB) continue;
    const rB = rhymeKey(endB).rime;
    const sA = pickWeighted(brain.endWords('sampiran', { rime: rA }).filter(([w]) => w !== endA), temperature, rand);
    const sB = pickWeighted(brain.endWords('sampiran', { rime: rB }).filter(([w]) => w !== endB && w !== sA), temperature, rand);
    if (!sA || !sB) continue;

    const opts = { theme, related, temperature, rand };
    const i3 = lineCandidates(brain, endA, { ...opts, role: 'isi', avoid: new Set() });
    const i4 = lineCandidates(brain, endB, { ...opts, role: 'isi', avoid: new Set() });
    const L3 = chooseLine(i3.list, temperature, rand);
    const L4 = chooseLine(i4.list.filter(c => !L3 || c.text !== L3.text), temperature, rand);
    if (!L3 || !L4) continue;
    const isiWords = new Set([...contentWords(L3.text), ...contentWords(L4.text)]);
    const s1 = lineCandidates(brain, sA, { ...opts, role: 'sampiran', avoid: isiWords });
    const s2 = lineCandidates(brain, sB, { ...opts, role: 'sampiran', avoid: isiWords });
    const L1 = chooseLine(s1.list, temperature, rand);
    const L2 = chooseLine(s2.list.filter(c => !L1 || c.text !== L1.text), temperature, rand);
    if (!L1 || !L2) continue;

    log.push({ kind: 'rima', ends: [sA, sB, endA, endB], rimes: [rA, rB] });
    const rows = [[L1, s1, sA, 'sampiran'], [L2, s2, sB, 'sampiran'], [L3, i3, endA, 'isi'], [L4, i4, endB, 'isi']];
    rows.forEach(([chosen, c, end, role], i) => log.push({
      kind: 'baris', index: i, role, end, chosen,
      considered: c.list.length, others: c.list.filter(x => x !== chosen).slice(0, 3), rejected: c.rejected,
    }));
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    return { lines: [L1, L2, L3, L4].map(l => cap(l.text)), theme, log, attempts: attempt + 1 };
  }
  return { lines: null, theme, log, attempts: 6 };
}
