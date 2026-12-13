// Juri mesin: menilai bentuk, sampiran-isi, dan seberapa mengejutkan pantun
// bagi model bahasa. Semua alasan ditulis supaya bisa dibaca pemain.

import { words, syllabify, rhymeScore, contentWords, looksLikeWord } from './lang.js';

export const MIN_SYL = 8, MAX_SYL = 12;
const BITS_CAP = 12;

const fmt = n => n.toFixed(1).replace('.', ',');

export function judge(rawLines, brain) {
  const lines = rawLines.map(t => (t || '').trim());
  const reasons = [];
  const filled = lines.filter(l => words(l).length).length;

  // --- suku kata
  const info = lines.map((text, i) => {
    const w = words(text);
    const sylls = w.map(x => syllabify(x));
    const count = sylls.reduce((n, s) => n + s.length, 0);
    return { text, words: w, sylls, count, okCount: count >= MIN_SYL && count <= MAX_SYL, index: i };
  });

  let structure = 0;
  info.forEach((l, i) => {
    if (!l.words.length) { reasons.push({ ok: false, part: 'bentuk', text: `Baris ${i + 1} kosong.` }); return; }
    if (l.okCount) { structure += 5; reasons.push({ ok: true, part: 'bentuk', text: `Baris ${i + 1}: ${l.count} suku kata.` }); }
    else {
      const off = l.count < MIN_SYL ? MIN_SYL - l.count : l.count - MAX_SYL;
      if (off <= 1) structure += 2;
      reasons.push({ ok: false, part: 'bentuk', text: `Baris ${i + 1}: ${l.count} suku kata, pantun biasanya ${MIN_SYL} sampai ${MAX_SYL}.` });
    }
  });

  // --- rima a-b-a-b
  const end = i => info[i].words[info[i].words.length - 1] || '';
  const rhyme = { ac: null, bd: null };
  if (filled === 4) {
    rhyme.ac = rhymeScore(end(0), end(2));
    rhyme.bd = rhymeScore(end(1), end(3));
    for (const [key, a, b] of [['ac', 1, 3], ['bd', 2, 4]]) {
      const r = rhyme[key];
      const pts = r.score >= 1 ? 10 : r.score >= 0.6 ? 7 : r.score >= 0.5 ? 6 : r.score >= 0.3 ? 3 : 0;
      structure += pts;
      const pair = `"${r.A.word}" dan "${r.B.word}"`;
      const sound = `-${r.A.rime} / -${r.B.rime}`;
      const msg = {
        sempurna: `Rima baris ${a} dan ${b}: ${pair} sama-sama berbunyi -${r.A.rime}.`,
        sama: `Rima baris ${a} dan ${b} memakai kata yang sama (${r.A.word}). Sah, tapi kurang berani.`,
        mirip: `Rima baris ${a} dan ${b} hampir: ${pair} (${sound}).`,
        lemah: `Rima baris ${a} dan ${b} lemah: ${pair} (${sound}).`,
        tidak: `Baris ${a} dan ${b} tidak berima: ${pair} (${sound}).`,
      }[r.kind];
      reasons.push({ ok: r.score >= 0.6 ? true : r.score >= 0.5 ? 'warn' : false, part: 'bentuk', text: msg });
    }
    if (rhyme.ac.A.rime && rhyme.ac.A.rime === rhyme.bd.A.rime) {
      reasons.push({ ok: 'warn', part: 'bentuk', text: `Semua baris berakhir -${rhyme.ac.A.rime} (a-a-a-a). Masih pantun, tapi a-b-a-b lebih kuat.` });
    }
  }

  // --- sampiran dan isi
  let si = 0;
  const roles = info.map(l => (l.words.length ? brain.classifyRole(l.text) : null));
  const pS = i => (roles[i] ? roles[i].probs.find(x => x.label === 'sampiran').p : 0);
  if (filled === 4) {
    const samp = (pS(0) + pS(1)) / 2;
    const isi = ((1 - pS(2)) + (1 - pS(3))) / 2;
    si += Math.round(8 * samp) + Math.round(6 * isi);
    const sampEv = [...(roles[0].evidence || []), ...(roles[1].evidence || [])]
      .filter(e => roles[0].best === 'sampiran' || roles[1].best === 'sampiran').map(e => e.word);
    reasons.push({
      ok: samp >= 0.55 ? true : samp >= 0.4 ? 'warn' : false, part: 'sampiran',
      text: samp >= 0.55
        ? `Baris 1 dan 2 terdengar seperti sampiran (${Math.round(samp * 100)}% menurut mesin)${sampEv.length ? `, karena kata seperti ${sampEv.slice(0, 3).map(w => `"${w}"`).join(', ')}` : ''}.`
        : `Baris 1 dan 2 kurang terasa seperti sampiran (${Math.round(samp * 100)}%). Sampiran biasanya gambaran alam atau keseharian.`,
    });
    reasons.push({
      ok: isi >= 0.55 ? true : isi >= 0.4 ? 'warn' : false, part: 'sampiran',
      text: isi >= 0.55
        ? `Baris 3 dan 4 membawa pesan (${Math.round(isi * 100)}% isi).`
        : `Baris 3 dan 4 masih terdengar seperti sampiran (${Math.round(isi * 100)}% isi). Taruh maksudmu di sini.`,
    });
    const sw = new Set([...contentWords(lines[0]), ...contentWords(lines[1])]);
    const echo = [...new Set([...contentWords(lines[2]), ...contentWords(lines[3])])].filter(w => sw.has(w));
    if (!echo.length) { si += 6; reasons.push({ ok: true, part: 'sampiran', text: 'Isi tidak mengulang kata sampiran. Sampiran cukup mengantar bunyi.' }); }
    else { si += Math.max(0, 6 - 3 * echo.length); reasons.push({ ok: 'warn', part: 'sampiran', text: `Isi mengulang kata sampiran: ${echo.map(w => `"${w}"`).join(', ')}.` }); }
  }

  // --- kejutan
  const scored = [];
  info.forEach((l, li) => {
    if (!l.words.length) return;
    const s = brain.fwd.surprisals(l.words);
    s.forEach((x, wi) => {
      const ctx = l.words.slice(0, wi);
      const top = brain.fwd.top(ctx, 5).map(t => t[0]);
      const real = looksLikeWord(x.word);
      const bits = real ? Math.min(x.bits, BITS_CAP) : 0;
      scored.push({
        line: li, word: x.word, bits, p: x.p, known: x.known, real,
        guessed: top.includes(x.word), rhyme: wi === l.words.length - 1,
      });
    });
  });
  let wsum = 0, bsum = 0;
  for (const s of scored) { const w = s.rhyme ? 2 : 1; wsum += w; bsum += w * s.bits; }
  const meanBits = wsum ? bsum / wsum : 0;
  let surprise = Math.round(40 * Math.min(1, Math.max(0, (meanBits - 2) / 8)));
  const guessed = scored.filter(s => s.guessed).length;
  const fake = scored.filter(s => !s.real);
  const best = scored.filter(s => s.real).sort((a, b) => b.bits - a.bits)[0];
  if (scored.length) {
    reasons.push({ ok: meanBits >= 6 ? true : meanBits >= 4 ? 'warn' : false, part: 'kejutan',
      text: `Rata-rata kejutan ${fmt(meanBits)} bit per kata. Mesin menebak tepat ${guessed} dari ${scored.length} kata (5 tebakan teratas).` });
    if (best) reasons.push({ ok: true, part: 'kejutan', text: `Kata paling mengejutkan: "${best.word}" (${fmt(best.bits)} bit${best.known ? '' : ', belum pernah dilihat mesin'}).` });
    if (fake.length) reasons.push({ ok: false, part: 'kejutan', text: `Tidak dihitung karena tidak terbaca sebagai kata: ${fake.map(f => `"${f.word}"`).join(', ')}.` });
  }
  if (structure < 25 && surprise > 0) {
    surprise = Math.round(surprise / 2);
    reasons.push({ ok: false, part: 'kejutan', text: 'Bentuknya belum jadi pantun, jadi poin kejutan dipotong separuh.' });
  }

  const theme = filled ? brain.classifyTheme(lines) : null;
  return {
    lines: info, rhyme, roles, words: scored, meanBits, theme, reasons,
    points: { bentuk: structure, sampiran: si, kejutan: surprise },
    total: structure + si + surprise,
    complete: filled === 4,
  };
}
