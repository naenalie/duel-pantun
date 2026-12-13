import { Brain } from '../js/brain.js';
import { judge } from '../js/judge.js';
import { compose } from '../js/composer.js';
const b = new Brain();
const user = ['Beli pulsa di konter depan','Konternya tutup karena hujan','Tugas kuliah menumpuk berdepan','Dosenku galak tanpa ampun'];
const j = judge(user, b);
console.log(j.points, j.total, j.theme.best, j.meanBits.toFixed(2));
j.reasons.forEach(r=>console.log(r.ok, r.text));
for (const T of [0.6, 1, 1.4]) for (const seed of [1,2,3]) {
  const t0=Date.now(); const r = compose(b, { userLines: user, temperature: T, seed });
  const jr = r.lines ? judge(r.lines, b) : null;
  console.log(`T=${T} seed=${seed} ${Date.now()-t0}ms tries=${r.attempts}`, r.lines ? r.lines.join(' / ') : 'GAGAL', jr && jr.total, jr && jr.points, r.log.filter(x=>x.kind==='baris').map(x=>x.chosen.copy?'C':'n').join(''));
}
