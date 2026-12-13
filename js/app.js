import { Brain } from './brain.js';
import { judge } from './judge.js';
import { compose } from './composer.js';
import { words, syllabify, rhymeKey, looksLikeWord } from './lang.js';

const ROUNDS = 3;
const brain = new Brain();
const $ = id => document.getElementById(id);
const inputs = [0, 1, 2, 3].map(i => $('l' + i));
const fmt = (n, d = 1) => n.toFixed(d).replace('.', ',');
const pct = p => (p >= 0.1 ? Math.round(p * 100) + '%' : fmt(p * 100, 1) + '%');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const state = { round: 1, you: 0, bot: 0, last: null, phase: 'write' };

const EXAMPLES = [
  ['Beli pulsa di konter depan', 'Pulang lewat jalan yang sepi', 'Tugas kuliah jangan ditinggalkan', 'Nanti begadang sampai pagi'],
  ['Kapal selam lewat Selat Lombok', 'Membawa jagung dan kelapa muda', 'Kalau rindu jangan mengamuk', 'Simpan dulu di dalam dada'],
  ['Kipas angin berputar pelan', 'Di atas meja ada kalkulator', 'Rajin menabung setiap bulan', 'Biar liburan tidak tekor'],
];

// ---------- tampilan baris
function bitsClass(b, known) {
  if (!known) return 'b3';
  if (b < 4) return 'b0';
  if (b < 8) return 'b1';
  return 'b2';
}

function renderLine(i) {
  const line = document.querySelector(`.line[data-i="${i}"]`);
  const w = words(inputs[i].value);
  const syl = line.querySelector('.syl');
  const chips = line.querySelector('.chips');
  if (!w.length) { syl.textContent = ''; chips.innerHTML = ''; syl.classList.remove('bad'); return; }
  const parts = w.map(x => syllabify(x).join('·'));
  const n = w.reduce((a, x) => a + syllabify(x).length, 0);
  syl.innerHTML = `${esc(parts.join(' '))} <span class="n">${n}</span>`;
  syl.classList.toggle('bad', n < 8 || n > 12);
  // Kejutan hanya untuk kata yang sudah selesai diketik.
  const done = /\s$/.test(inputs[i].value) || document.activeElement !== inputs[i] ? w : w.slice(0, -1);
  const s = brain.fwd.surprisals(done);
  chips.innerHTML = s.map(x => {
    if (!looksLikeWord(x.word)) return `<span class="w fake" title="tidak terbaca sebagai kata">${esc(x.word)}</span>`;
    const b = Math.min(x.bits, 12);
    return `<span class="w ${bitsClass(b, x.known)}" title="peluang menurut mesin ${pct(x.p)}">${esc(x.word)}<sub>${fmt(b)}</sub></span>`;
  }).join('');
}

function barList(el, items) {
  const max = Math.max(...items.map(x => x[1]), 1e-9);
  el.innerHTML = items.map(([w, p]) =>
    `<li><span class="word">${esc(w)}</span><span class="bar"><i style="width:${Math.max(2, (p / max) * 100)}%"></i></span><span class="pct">${pct(p)}</span></li>`
  ).join('');
}

// ---------- tebakan mesin saat mengetik
function renderGuess(i) {
  const raw = inputs[i].value.slice(0, inputs[i].selectionStart ?? inputs[i].value.length);
  const w = words(raw);
  const ends = /(\s|^)$/.test(raw);
  const partial = ends ? '' : (w.pop() || '');
  const ctx = w;
  const filter = partial ? (x => x.startsWith(partial)) : null;
  let top = brain.fwd.top(ctx, 6, filter);
  const label = ctx.length ? `Setelah "${ctx.slice(-2).join(' ')}"` : 'Di awal baris';
  $('guess-ctx').textContent = `${label}${partial ? `, kata yang diawali "${partial}"` : ''}, mesin mengira:`;
  if (!top.length) { $('guess-list').innerHTML = '<li class="muted">Mesin tidak punya tebakan. Kata ini baru baginya.</li>'; }
  else barList($('guess-list'), top);

  // Taruhan rima untuk baris isi.
  const bet = $('bet');
  const partner = i >= 2 ? words(inputs[i - 2].value).pop() : null;
  const sylSoFar = ctx.reduce((a, x) => a + syllabify(x).length, 0);
  if (partner && sylSoFar >= 4) {
    const r = rhymeKey(partner).rime;
    const cand = brain.fwd.top(ctx, 5, x => rhymeKey(x).rime === r && x !== partner && (!partial || x.startsWith(partial)));
    bet.hidden = false;
    $('bet-ctx').textContent = `Baris ini harus berbunyi -${r} seperti "${partner}". Mesin bertaruh kamu akan menutup dengan:`;
    if (cand.length) barList($('bet-list'), cand);
    else $('bet-list').innerHTML = '<li class="muted">Mesin kehabisan kata -' + esc(r) + '. Apa pun yang sah akan mengejutkannya.</li>';
  } else bet.hidden = true;
}

function renderTheme() {
  const lines = inputs.map(x => x.value);
  if (!lines.some(l => words(l).length)) { $('theme-list').innerHTML = '<li class="muted">Belum ada kata.</li>'; return; }
  const t = brain.classifyTheme(lines);
  barList($('theme-list'), t.probs.slice(0, 4).map(x => [x.label, x.p]));
}

function onInput(i) {
  renderLine(i);
  renderGuess(i);
  renderTheme();
}

inputs.forEach((el, i) => {
  el.addEventListener('input', () => onInput(i));
  el.addEventListener('focus', () => onInput(i));
  el.addEventListener('click', () => renderGuess(i));
  el.addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) renderGuess(i); });
  el.addEventListener('blur', () => renderLine(i));
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); if (i < 3) inputs[i + 1].focus(); else $('form').requestSubmit(); }
  });
});

// ---------- penilaian
const PART_NAMES = [['bentuk', 'Bentuk', 40], ['sampiran', 'Sampiran dan isi', 20], ['kejutan', 'Kejutan', 40]];
function renderVerdict(prefix, j) {
  $(prefix + '-total').textContent = j.total;
  $(prefix + '-parts').innerHTML = PART_NAMES.map(([k, n, max]) => `<dt>${n}</dt><dd>${j.points[k]} / ${max}</dd>`).join('')
    + (j.theme ? `<dt>Tema</dt><dd>${esc(j.theme.best)} (${pct(j.theme.probs[0].p)})</dd>` : '');
  $(prefix + '-reasons').innerHTML = j.reasons.map(r =>
    `<li class="${r.ok === true ? 'ok' : r.ok === 'warn' ? 'warn' : 'no'}">${esc(r.text)}</li>`).join('');
}

function renderBotLog(res) {
  const out = [];
  for (const e of res.log) {
    if (e.kind === 'tema') out.push(`<div class="logrow">Tema pantunmu menurut Naive Bayes: <b>${esc(e.theme)}</b> (${pct(e.probs[0].p)})${e.evidence.length ? `, terutama karena ${e.evidence.map(x => `"${esc(x.word)}"`).join(', ')}` : ''}. Mesin menjawab dengan tema yang sama.</div>`);
    if (e.kind === 'rima') out.push(`<div class="logrow">Kata rima dipilih dulu: <b>${e.ends.map(esc).join(', ')}</b> (pola -${esc(e.rimes[0])} / -${esc(e.rimes[1])} / -${esc(e.rimes[0])} / -${esc(e.rimes[1])}).</div>`);
    if (e.kind === 'baris') {
      const rej = Object.entries(e.rejected).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ');
      out.push(`<div class="logrow">Baris ${e.index + 1} ditulis mundur dari "<b>${esc(e.end)}</b>": ${e.considered} kandidat lolos${rej ? `, ditolak: ${esc(rej)}` : ''}. Terpilih dengan skor ${fmt(e.chosen.score, 2)} (kelancaran ${fmt(e.chosen.fluency, 2)} bit/kata, ${Math.round(e.chosen.cover * 100)}% trigram dikenal, ${e.chosen.count} suku kata${e.chosen.copy ? ', sama dengan baris korpus' : ''}).`
        + (e.others.length ? `<br><span class="alt">Kalah tipis: ${e.others.map(o => `"${esc(o.text)}" <code>${fmt(o.score, 2)}</code>`).join(' · ')}</span>` : '') + '</div>');
    }
  }
  $('bot-log').innerHTML = out.join('');
}

function botTurn(userLines) {
  const temperature = parseFloat($('temp').value);
  const res = compose(brain, { userLines, temperature, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
  if (!res.lines) {
    $('bot-pantun').innerHTML = '<p class="muted">Mesin buntu: tidak menemukan pasangan rima. Coba naikkan keberaniannya.</p>';
    return { total: 0 };
  }
  $('bot-pantun').innerHTML = res.lines.map(l => `<p>${esc(l)}</p>`).join('');
  const j = judge(res.lines, brain);
  renderVerdict('bot', j);
  renderBotLog(res);
  return j;
}

function updateBoard() {
  $('round').textContent = `Ronde ${state.round} dari ${ROUNDS}`;
  $('score-you').textContent = state.you;
  $('score-bot').textContent = state.bot;
  const nw = brain.learnedWords.size;
  $('learned').textContent = brain.learnedLines
    ? `Mesin sudah belajar ${brain.learnedLines} baris${nw ? ` dan ${nw} kata baru` : ''} darimu`
    : 'Mesin belum belajar darimu';
}

// Tombol tidak mengambil fokus dari kolom isian. Kalau kolom kehilangan fokus,
// barisnya digambar ulang dan tombol bisa bergeser di antara tekan dan lepas,
// sehingga ketukan pertama di ponsel meleset.
['submit', 'example'].forEach(id => $(id).addEventListener('mousedown', e => e.preventDefault()));

$('form').addEventListener('submit', e => {
  e.preventDefault();
  if (state.phase !== 'write') return;
  const lines = inputs.map(x => x.value.trim());
  const j = judge(lines, brain);
  if (!j.complete) {
    const empty = lines.findIndex(l => !words(l).length);
    inputs[empty].focus();
    inputs[empty].placeholder = 'Baris ini masih kosong';
    return;
  }
  state.phase = 'verdict';
  renderVerdict('you', j);
  // Mesin belajar dari pantunmu SETELAH menilai, jadi ronde berikutnya
  // kata-katamu yang sama akan lebih mudah ditebak.
  brain.learn(lines, j.theme.best);
  const bj = botTurn(lines);
  state.last = { you: j.total, bot: bj.total, lines };
  state.you += j.total;
  state.bot += bj.total;
  updateBoard();
  inputs.forEach(x => (x.disabled = true));
  $('submit').disabled = true;
  $('example').disabled = true;
  $('next').textContent = state.round >= ROUNDS ? 'Lihat hasil akhir' : 'Ronde berikutnya';
  $('verdict').hidden = false;
  $('verdict').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('again').addEventListener('click', () => {
  if (!state.last || state.phase !== 'verdict') return;
  state.bot -= state.last.bot;
  const bj = botTurn(state.last.lines);
  state.last.bot = bj.total;
  state.bot += bj.total;
  updateBoard();
});

$('temp').addEventListener('input', () => { $('temp-out').textContent = fmt(parseFloat($('temp').value)); });

$('next').addEventListener('click', () => {
  if (state.phase !== 'verdict') return;
  if (state.round >= ROUNDS) return finish();
  state.round++;
  state.phase = 'write';
  state.last = null;
  inputs.forEach(x => { x.disabled = false; x.value = ''; });
  [0, 1, 2, 3].forEach(renderLine);
  renderTheme();
  $('submit').disabled = false;
  $('example').disabled = false;
  $('verdict').hidden = true;
  updateBoard();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  inputs[0].focus();
});

function finish() {
  state.phase = 'done';
  $('verdict').hidden = true;
  const diff = state.you - state.bot;
  $('final-title').textContent = diff > 0 ? `Kamu menang, ${state.you} lawan ${state.bot}` : diff < 0 ? `Mesin menang, ${state.bot} lawan ${state.you}` : `Seri, ${state.you} sama ${state.bot}`;
  $('final-text').textContent = diff > 0
    ? 'Mesin rapi soal bentuk, tapi kata-katanya mudah ditebak karena ia hanya menyambung potongan yang pernah ia baca. Kejutanmu yang membuatnya kalah.'
    : 'Mesin menang karena bentuknya rapi. Coba pilih kata rima yang jarang dipakai orang, dan jangan ulangi kata dari ronde sebelumnya: mesin sudah mempelajarinya.';
  $('final').hidden = false;
  $('final').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('restart').addEventListener('click', () => location.reload());

let exampleIndex = 0;
$('example').addEventListener('click', () => {
  const ex = EXAMPLES[exampleIndex++ % EXAMPLES.length];
  inputs.forEach((x, i) => { x.value = ex[i]; renderLine(i); });
  renderTheme();
  inputs[3].focus();
  renderGuess(3);
});

renderTheme();
updateBoard();
