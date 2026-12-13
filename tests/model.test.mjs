import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Brain } from '../js/brain.js';
import { judge } from '../js/judge.js';
import { compose } from '../js/composer.js';
import { EOS } from '../js/lm.js';
import { words } from '../js/lang.js';

const brain = new Brain();

test('korpus terbaca', () => {
  assert.ok(brain.pantun.length >= 70);
  for (const p of brain.pantun) assert.equal(p.lines.length, 4);
});

test('peluang trigram berjumlah 1', () => {
  for (const ctx of [['<s>', '<s>'], ['<s>', 'jalan-jalan'], ['pergi', 'ke'], ['aneh', 'sekali']]) {
    let sum = brain.fwd.prob(EOS, ...ctx);
    for (const w of brain.fwd.uni.keys()) if (w !== EOS) sum += brain.fwd.prob(w, ...ctx);
    // sisa massa untuk kata yang belum dikenal
    assert.ok(sum > 0.97 && sum <= 1.0001, `${ctx}: ${sum}`);
  }
});

test('pantun korpus lolos bentuk', () => {
  let good = 0;
  for (const p of brain.pantun) if (judge(p.lines, brain).points.bentuk >= 36) good++;
  assert.ok(good / brain.pantun.length > 0.95, `${good}/${brain.pantun.length}`);
});

test('baris diacak kehilangan rima', () => {
  const a = brain.pantun[0].lines, b = brain.pantun[30].lines;
  const mixed = [a[0], b[1], b[2], a[3]];
  assert.ok(judge(mixed, brain).points.bentuk < judge(a, brain).points.bentuk);
});

test('mesin membalas dengan pantun yang sah', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const r = compose(brain, { userLines: brain.pantun[seed * 7].lines, seed, temperature: 1 });
    assert.ok(r.lines, 'seed ' + seed);
    const j = judge(r.lines, brain);
    assert.ok(j.lines.every(l => l.okCount), r.lines.join(' / '));
    assert.ok(j.rhyme.ac.score >= 0.6 && j.rhyme.bd.score >= 0.6, r.lines.join(' / '));
  }
});

test('mesin belajar: pantun yang diulang jadi mudah ditebak', () => {
  const b = new Brain();
  const p = ['Kipas angin berputar pelan', 'Di atas meja ada kalkulator', 'Rajin menabung setiap bulan', 'Biar liburan tidak tekor'];
  const before = judge(p, b).meanBits;
  b.learn(p, 'nasihat');
  const after = judge(p, b).meanBits;
  assert.ok(after < before - 2, `${before} -> ${after}`);
  assert.ok(b.learnedWords.has('kalkulator'));
});
