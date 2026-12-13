# Duel Pantun

**Live:** https://naenalie.github.io/duel-pantun/

A pantun duel against a small machine that tries to read your mind. While you type, it guesses your next word and the rhyme you are going for. You win points by writing a pantun that keeps the form (a-b-a-b rhyme, 8 to 12 syllables per line, sampiran then isi) **and** keeps surprising the machine. After every round the machine learns from what you wrote, so the trick that fooled it once will not fool it twice. Then it answers with a pantun of its own, built in your browser.

Everything runs in the browser: no server, no API key, no paid model. The site is in Bahasa Indonesia.

Made by naenalie for the Kecerdasan Buatan (Artificial Intelligence) course.

## How to play

1. Write four lines: two lines of sampiran (an image), two lines of isi (the message).
2. Watch the panel on the right. It shows the machine's top guesses for your next word, its bet on your rhyme in the isi lines, and which theme it thinks you are writing about.
3. Press **Kirim pantun**. You get up to 100 points:
   - **Bentuk** (40): rhyme a-b-a-b and 8 to 12 syllables per line.
   - **Sampiran dan isi** (20): the first two lines read like imagery, the last two like a message.
   - **Kejutan** (40): how surprising your words were to the machine, in bits. Rhyme words count double. Random letters score zero, and a pantun that breaks the form badly has its surprise halved, so you cannot win with nonsense.
4. The machine replies with its own pantun and is scored by the same judge. Three rounds.

---

## Research notes

### 1. Background (latar belakang)

Pantun is a Malay and Indonesian oral poetry form with strict rules: four lines, a-b-a-b end rhyme, 8 to 12 syllables per line, two lines of imagery (sampiran) followed by two lines of meaning (isi). Existing computational work on pantun treats the machine as a **generator** (it writes pantun) or a **checker** (it says whether a pantun is valid). In both cases the human is a passive reader.

At the same time, language models are, at heart, next-word predictors. Surprisal, the number of bits a model needs to encode a word, is a standard measure of how predictable text is. A good pantun is formulaic by design (fixed rhyme and rhythm), yet a memorable one still says something unexpected. That tension between rule and surprise is what this project turns into a game.

### 2. Related work and how this differs

I looked for anything that matches the core idea: *a human writes a form-constrained poem, and is scored by how much it surprises a live next-word predictor that adapts to the player during the game.* Where I looked:

- **GitHub** (searches for pantun generator, pantun battle, pantun checker, pantun markov, surprisal game, predictability game).
- **The open web and app stores** (English, Indonesian, Japanese and Chinese queries), itch.io, Product Hunt, CodePen-style demo sites.
- **Papers and theses**: arXiv, ACL Anthology, ICCC, Indonesian journals (UNNES, Sisfokom, UNRAM, UMS), university repositories (UNSRI, ITB papers), Japanese ANLP and IPSJ proceedings, Chinese developer communities (CSDN, WeChat).

What exists, and why it is different:

| Work | What it does | Difference |
|---|---|---|
| Pantun generators (GPT-2 fine-tunes such as ilhamfp/puisi-pantun-generator, the UNNES GPT pantun paper, Pangtun.io, KarsaAI, rimarasa) | The machine writes pantun | The human only reads; no scoring of human writing, no prediction game |
| Pantun validators (junanda24/daily-pantun, PantunSense) | Check rhyme, syllables, quality | Static rules or quality scores; nothing predicts the writer |
| XentGame, CodeSignal "LLM prediction game", predict-pal-play | The player tries to **match** what the model will say | Opposite objective; English prose; no poetry form |
| Throwing Bottles at God (Kreminski) | Players mix predictive-text suggestions with typed words | Score is the share of suggested words, not surprisal; no poetry form |
| Blabrecs (Kreminski) | Invent English-looking words a classifier accepts | Single invented words, not verse; no predictor of the next word |
| Perplexatron | Colours your text by GPT-2 surprisal | A visualiser, not a game; no form, no opponent, no learning |
| Surprisal as a creativity metric (e.g. *Pun Generation with Surprise*, arXiv 1904.06828; *Thinking Outside the (Gray) Box*, arXiv 2502.13207) | Use surprise to make or rate machine text | Research on machine output, not a game that scores a human against a live predictor |
| Japanese haiku generation (ANLP 2024 P11-10 and others), Chinese 诗词接龙 apps | Generate or chain classical verse | Generation or turn-taking, no surprisal scoring of the player |

I did not find a work that combines these pieces.

### 3. Contribution (kontribusi)

1. **Surprise under constraint as a score for human poetry.** The player is rewarded for being unpredictable *only while keeping the pantun form*. The form gate and the surprise score pull against each other, which is what makes it a game.
2. **A visible opponent mind.** The predictor's guesses, its rhyme bet and its theme guess are shown live while the player types, so the player can see the AI and play against it on purpose.
3. **An opponent that learns the player during the duel.** After each round the n-gram models and classifiers are updated online with the player's pantun. Repeating yourself becomes predictable (measured below: about 10 bits per word drops to about 2).
4. **Fully in-browser Indonesian pipeline**: syllabifier, rhyme analyser, trigram language models in both directions, two Naive Bayes classifiers and a rhyme-constrained backward generator, in plain JavaScript with no model download.

### 4. Method (metode)

- **Syllables and rhyme** (`js/lang.js`): a rule-based Indonesian syllabifier (vowel nuclei, digraphs ng/ny/kh/sy, diphthongs ai/au/oi at word end, consonant-cluster splitting). The rhyme key is the nucleus and coda of the last syllable. Rhyme strength is graded: perfect, same rime, near (same vowel, both nasal or both stop codas), weak, none.
- **Predictor** (`js/lm.js`): word trigram model with Witten-Bell interpolation, trained on a 77-pantun corpus. Surprisal per word is `-log2 p(w | w-2, w-1)`. The top-k list is what the player sees as the machine's guesses.
- **Judge** (`js/judge.js`): form points from rhyme and syllable counts; sampiran/isi points from a Naive Bayes line-role classifier; surprise points from the mean surprisal (rhyme words weighted twice, capped at 12 bits, zero for non-words, halved when the form is broken).
- **Theme and role classifiers** (`js/nb.js`, `js/brain.js`): multinomial Naive Bayes with Laplace smoothing, seeded with small hand-written keyword lists. Theme is read from the isi lines only, since sampiran carries imagery rather than meaning.
- **Online learning** (`Brain.learn`): after each round the player's pantun is added to both language models, the classifiers, the rhyme-word lists and the word co-occurrence table.
- **Reply generator** (`js/composer.js`): guess the player's theme, choose an isi rhyme pair related to the player's words, choose sampiran words that rhyme with them, then grow each line **backwards** from its rhyme word with the reversed trigram model inside an 8 to 12 syllable budget. Candidates are ranked by fluency, trigram coverage, role and theme fit and relatedness, with a penalty for copying a corpus line, then sampled with a temperature the player controls ("Keberanian mesin").
- **Corpus** (`js/corpus.js`): 77 pantun in six themes. A few are anonymous traditional pantun (folklore, marked `(t)`); the rest were written for this project.

### 5. Evaluation (cara evaluasi dan hasil)

Run `node scripts/evaluate.mjs` (full output in [`docs/evaluation.txt`](docs/evaluation.txt)).

| What | Result |
|---|---|
| Syllabifier on 74 test words | 71/74 correct (95.9%). Misses: saudara, mau, aula (vowel sequences that are not diphthongs) |
| Corpus form | 77/77 pantun have every line at 8 to 12 syllables |
| Theme classifier, leave-one-out | 41/77 = 53.2% (majority-class baseline 26.0%) |
| Line role classifier, leave-one-out | 254/308 = 82.5% (chance 50%) |
| Surprisal of held-out corpus pantun | 9.67 bits per word on average |
| Machine replies, 40 runs at each temperature 0.6 / 1.0 / 1.4 | 0 failures, 40/40 valid a-b-a-b with 8 to 12 syllables; 80.0 / 87.5 / 87.5% of lines are new (not copied from the corpus); mean judge score about 62/100 |
| Online learning | The same pantun written again after the machine learned it: 10.11 → 1.98, 10.14 → 2.29, 10.01 → 2.25 bits per word |

Limits: the corpus is small, so the predictor knows a narrow slice of Indonesian, and fluent but uncommon words also count as surprising. The theme classifier is right about half the time. Machine replies are grammatical more often than not, but not always. A user study with real players (does the score match what people find surprising?) is the natural next step and has not been done yet.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node --test tests/*.test.mjs  # unit tests
node scripts/evaluate.mjs     # evaluation numbers
```

## License

MIT, see [LICENSE](LICENSE).
