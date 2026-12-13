import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syllabify, syllableCount, rhymeScore, looksLikeWord, words } from '../js/lang.js';

test('memenggal suku kata', () => {
  const cases = {
    pagi: 'pa·gi', pantai: 'pan·tai', kain: 'ka·in', bermain: 'ber·ma·in',
    menyanyi: 'me·nya·nyi', pantainya: 'pan·tai·nya', bangun: 'ba·ngun',
    ekstra: 'eks·tra', kerbau: 'ker·bau', 'berakit-rakit': 'be·ra·kit·ra·kit',
    syukuri: 'syu·ku·ri', pelabuhan: 'pe·la·bu·han',
  };
  for (const [w, want] of Object.entries(cases)) assert.equal(syllabify(w).join('·'), want, w);
});

test('menghitung suku kata satu baris', () => {
  assert.equal(syllableCount('Berakit-rakit ke hulu'), 8);
  assert.equal(syllableCount('Kalau ada sumur di ladang'), 9);
});

test('rima', () => {
  assert.equal(rhymeScore('ladang', 'sayang').kind, 'sempurna');
  assert.equal(rhymeScore('mandi', 'lagi').kind, 'sempurna');
  assert.equal(rhymeScore('malam', 'malam').kind, 'sama');
  assert.equal(rhymeScore('jalan', 'pulang').kind, 'mirip');
  assert.equal(rhymeScore('hujan', 'ampun').kind, 'lemah');
  assert.equal(rhymeScore('buku', 'pintar').kind, 'tidak');
});

test('kata dan bukan kata', () => {
  assert.ok(looksLikeWord('kalkulator'));
  assert.ok(!looksLikeWord('xzqwrt'));
  assert.ok(!looksLikeWord('aaaa'));
  assert.deepEqual(words('Jalan-jalan, ke KOTA!'), ['jalan-jalan', 'ke', 'kota']);
});
