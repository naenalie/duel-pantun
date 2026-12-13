import { Brain } from '../js/brain.js';
import { judge } from '../js/judge.js';
import { syllabify } from '../js/lang.js';
const b = new Brain();
console.log('pantun', b.pantun.length, 'vocab', b.fwd.vocabSize);
let bad = 0;
for (const p of b.pantun) {
  const j = judge(p.lines, b);
  const issues = j.reasons.filter(r => r.ok !== true && r.part === 'bentuk');
  if (issues.length) { bad++; console.log('---', p.lines.join(' / ')); issues.forEach(r => console.log('  ', r.ok, r.text)); console.log('   syl:', j.lines.map(l=>l.sylls.map(s=>s.join('·')).join(' ')).join(' | ')); }
}
console.log('bad', bad);
