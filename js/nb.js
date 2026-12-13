// Naive Bayes multinomial dengan pemulusan Laplace.

export class NaiveBayes {
  constructor(labels) {
    this.labels = labels;
    this.docs = new Map(labels.map(l => [l, 0]));
    this.counts = new Map(labels.map(l => [l, new Map()]));
    this.totals = new Map(labels.map(l => [l, 0]));
    this.vocab = new Set();
    this.nDocs = 0;
  }

  add(tokens, label, weight = 1) {
    this.docs.set(label, this.docs.get(label) + weight);
    this.nDocs += weight;
    const c = this.counts.get(label);
    for (const t of tokens) {
      c.set(t, (c.get(t) || 0) + weight);
      this.totals.set(label, this.totals.get(label) + weight);
      this.vocab.add(t);
    }
  }

  // Peluang tiap label, plus kata yang paling mendorong label pemenang.
  predict(tokens) {
    const V = this.vocab.size + 1;
    const known = tokens.filter(t => this.vocab.has(t));
    const scores = this.labels.map(l => {
      let s = Math.log((this.docs.get(l) + 1) / (this.nDocs + this.labels.length));
      const c = this.counts.get(l), tot = this.totals.get(l);
      for (const t of known) s += Math.log(((c.get(t) || 0) + 1) / (tot + V));
      return s;
    });
    const max = Math.max(...scores);
    const ex = scores.map(s => Math.exp(s - max));
    const z = ex.reduce((a, b) => a + b, 0);
    const probs = this.labels.map((l, i) => ({ label: l, p: ex[i] / z }))
      .sort((a, b) => b.p - a.p);
    const best = probs[0].label;
    const evidence = this.evidence(known, best);
    return { probs, best, evidence, known: known.length };
  }

  // Kata dengan rasio peluang tertinggi untuk label tertentu.
  evidence(tokens, label, k = 3) {
    const V = this.vocab.size + 1;
    const pl = t => ((this.counts.get(label).get(t) || 0) + 1) / (this.totals.get(label) + V);
    const pOther = t => {
      let n = 0, d = 0;
      for (const l of this.labels) if (l !== label) { n += this.counts.get(l).get(t) || 0; d += this.totals.get(l); }
      return (n + 1) / (d + V);
    };
    return [...new Set(tokens)]
      .map(t => ({ word: t, ratio: pl(t) / pOther(t) }))
      .filter(x => x.ratio > 1.2)
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, k);
  }
}
