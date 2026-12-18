# Style guide

This is the single brief for writing a Term in both languages, and a Spell. `/add-term`, `/read-paper` and `/add-spell` follow it, and so does anyone who writes or edits a Term by hand. The reference entry is `docs/examples/gradient-descent/`, kept outside `content/` so it is a model to copy and never part of the dictionary. When a rule leaves room for choice, match that entry.

## The reader

The reader can code and knows school maths, and is starting to read deep learning papers. They met the Term in a paper and want to understand it well enough to explain it to a colleague. Write for that person:

- Use short declarative sentences in the present tense and the active voice.
- Explain every piece of jargon the first time it appears. Either link it to its Term (see [Links](#links)) or explain it in a few plain words.
- Prefer the concrete: what goes in, what comes out, what changes, what goes wrong.
- Keep the tone neutral and factual. Hype ("revolutionary", "powerful") and words that call things easy ("simply", "just", "obviously") read as noise to someone who is still learning.
- Add history only when it explains the name or the idea.

## Files

```
content/terms/<slug>/
  meta.yaml
  en.mdx
  es.mdx
```

`meta.yaml`:

```yaml
name: Gradient descent
section: training-optimization
papers: [attention-is-all-you-need] # optional: slugs of files in content/papers/
sources: # optional: sources that are not research publications
  - title: Softmax function
    url: https://en.wikipedia.org/wiki/Softmax_function
formula: '\theta \leftarrow \theta - \eta \, \nabla_\theta \mathcal{L}(\theta)' # optional
```

- **Papers and sources:** `papers:` is for research publications, each a file in `content/papers/`. `sources:` is for everything else: standards, documentation, design systems, encyclopedia pages, books. Each source is a `title` (non-empty) and a `url` (http or https, not repeated in the Term), and the site lists them under "Sources" after the Papers. Every Term should have at least one of the two. A source must use the Term in exactly this sense: if it defines a neighbouring or broader idea under the same word, leave it out.

`en.mdx` and `es.mdx` have the same shape:

```mdx
---
short: <short definition>
replaces: # optional: the vague words this Term replaces
  - <vague word or phrase>
---

<full definition>

## Intuition

<analogy>

## Heard in the wild

— A: <line>
— B: <line>

## Check

<optional (required for a Term in a Spell): the test that shows it worked>

## Avoid

<optional note>
```

The headings are exactly `## Intuition`, `## Heard in the wild`, `## Check` and `## Avoid`, in that order. They are in English in both files. Write plain Markdown prose only: no other headings, no images, no HTML or JSX, and no LaTeX. If a `short:` value contains `: ` or `#`, or starts with a quote mark, wrap the whole value in double quotes.

### Name and slug

A Term has one name, in English, shown unchanged on the Spanish and the English site (ADR 0004). Never write a Spanish name for a Term, in `meta.yaml` or anywhere else.

- **name**: the English name, in the form papers use most, in sentence case: `Gradient descent`, `Layer normalization`. Acronyms keep their capitals: `ReLU`, `KL divergence`. Use the acronym as the name when papers mostly use the acronym (`LSTM`), and the long form otherwise.
- **slug**: the name in lowercase with hyphens: `gradient-descent`, `kl-divergence`, `relu`. Use American spelling (`normalization`), as most papers do.

### Section

Every Term goes in one of the 12 Sections in `content/sections.yaml`. Pick the Section where a reader would look first:

| Section slug | What belongs there | Examples |
|---|---|---|
| `fundamentals` | Building blocks every model uses | neuron, activation function, softmax, loss function, tensor |
| `training-optimization` | How parameters get learned | gradient descent, backpropagation, learning rate, Adam, batch |
| `regularization` | Techniques against overfitting | dropout, weight decay, early stopping, data augmentation |
| `architectures` | Model families and their parts, except attention | CNN, RNN, LSTM, residual connection, autoencoder |
| `attention-transformers` | Attention and the Transformer family | attention, self-attention, positional encoding, Transformer |
| `generative-models` | Models that produce new data | VAE, GAN, diffusion model, autoregressive model |
| `representations-embeddings` | What models learn internally | embedding, latent space, tokenization, contrastive learning |
| `evaluation` | Measuring and comparing models | accuracy, perplexity, cross-validation, benchmark |
| `statistics-inference` | Reasoning from data to conclusions: estimating, pooling, what the data can and cannot tell apart | partial pooling, non-identifiability, k-medoids, controlled variable |
| `decision-search` | Choosing what to try, spend or query next, under a budget | successive halving, value of information, minimum Bayes risk decoding |
| `vision-imaging` | How images are formed, edited and recovered | inverse rendering, image-adaptive 3D LUT |
| `visualization-interaction` | How information is drawn and how an interface responds to people | glyph, dumbbell plot, pop-out, juice |

If none of the 12 fits honestly, propose a new Section as its own Candidate. Add it to `content/sections.yaml` with its English `name` (a Section has one name, in English on both sites), place it where it fits in dictionary order, and explain why in the PR. Changing the Sections is the Editor's decision, so use this only as a last resort.

## Short definition

- Write one sentence of at most 140 characters, spaces included, in each language. Aim for 80–130. The validator counts characters and fails anything over 140.
- Leave the Term's name out. The name is the implied subject:
  - a verb phrase for a process or operation: "Repeatedly nudges a model's parameters…"
  - a noun phrase for a thing: "A vector of numbers that…"
- Say what it does or what it is. Leave the reason it matters for the full definition.
- Write plain text with no links or formatting, and end with a full stop.

## Full definition

- **Length:** 150–250 words in English. The Spanish version says the same thing, which usually takes 10–20% more words. Keep it under 300.
- **Shape:** 2–3 paragraphs, in this order:
  1. Open with the Term's name as the subject of the first sentence and say what it is or does. Then give the mechanism: what goes in, what happens, what comes out.
  2. Say where it sits: which part of the model or of training, which neighbouring Terms it works with, and which setting or variant matters.
  3. Say why it matters to someone reading papers: the problem it solves, what goes wrong without it, or how papers usually use or vary it.
- **Formula:** the formula lives only in `meta.yaml`. The definition may say in words what the formula computes ("each parameter moves by its gradient times the learning rate"), but it contains no symbols, LaTeX or code.
- **Papers and sources:** a Paper or source may be named in passing, without a URL or citation. The link between a Term and a Paper is the `papers` list in `meta.yaml`; for anything that is not a research publication it is the `sources` list.

## Links

- **Syntax:** always write `[[slug|visible text]]`. The visible text is the words exactly as the sentence needs them: `[[learning-rate|learning rate]]`, `[[transformer|transformers]]`.
- **Link text in Spanish:** the visible text must contain the linked Term's English name, in any case and with any ending: `[[transformer|transformers]]` and `[[attention|Attention]]` are fine, `[[attention|atención]]` is not. A bare `[[slug]]` always passes and shows the name. The validator fails a Spanish link whose text lacks the name. English links may use any text.
- **Where:** link only in the full definition. The short definition, Intuition, Heard in the wild and Avoid have no links.
- **Which:** link every existing Term the definition mentions, at its first mention only. A mention is the text talking about that concept, not a word that happens to match. Leave out a link from a Term to itself.
- **Targets:** link only Terms that exist in `content/terms/` or are drafted in the same PR. The validator fails on any other slug. A concept that has no Term stays plain text, explained in a few words.
- **Both languages:** the English links create the dictionary's Connections (ADR 0003). The Spanish links are navigation only. Link the same set of Terms in both files. If the Spanish wording drops a mention, rewrite the sentence so it keeps it.
- **No Gloss on a linked Term:** a linked Term gets no Gloss (see [Spanish](#spanish)), because its own page explains it.

## Intuition

- Use one analogy from everyday life, in 1–3 sentences and at most 60 words.
- Open with the image itself, as a noun or "-ing" phrase: "Walking down a foggy hill…", "Bajar una colina con niebla…".
- Use words only: no formula, symbols, jargon or links. The analogy must make sense to someone who skipped the definition.
- Choose an image whose moving parts map onto the Term's moving parts. In the reference entry the slope maps to the gradient, the step to the update, and the fog to seeing only the local slope.

## Heard in the wild

- Write 2–4 lines, one turn per line, in the form `— A: …` / `— B: …`: an em dash (—), a space, the speaker letter and a colon. Use only speakers A and B. A raises a problem or a question, and B answers.
- Set it where practitioners actually talk: debugging a training run, a paper reading group, a code review, a design discussion. Vary the setting across Terms.
- Use the Term, or its usual nickname, at least once, the way practitioners use it. Show a consequence, a trade-off or a gotcha rather than restating the definition.
- Keep each line under 25 words. The tone is casual and terse, like a chat message or a corridor conversation.

## Avoid

- This section is optional. Include it only for a real confusion: a misnomer, two Terms people mix up, or a claim people commonly get wrong. When there is none, leave out the heading too.
- Write 1–2 sentences: first the wrong usage, quoted, then the correct version. Quote with "…" in English and «…» in Spanish.

## Formula

- Add `formula` to `meta.yaml` only when the Term has one standard equation that papers write. Ideas, architectures and families of methods usually have none.
- Write one equation in KaTeX-compatible LaTeX, as a single-quoted YAML string with no `$` delimiters. Inside single quotes, a literal `'` is written `''`.
- Keep the formula out of the Intuition. The definition explains it in words.
- Use this shared notation so formulas agree across Terms:

| Symbol | Meaning |
|---|---|
| `\theta` | model parameters |
| `\eta` | learning rate |
| `\mathcal{L}` | loss over a batch or dataset |
| `\ell` | loss for one example |
| `x`, `y`, `\hat{y}` | input, target, prediction |
| `f_\theta` | the model as a function |
| `W`, `b` | weight matrix, bias |
| `\sigma` | activation function (sigmoid when it means sigmoid) |
| `N` | number of examples |
| `d` | vector dimension |
| `Q`, `K`, `V` | queries, keys, values |
| `\mathbb{E}` | expectation |

## Vague words

A Term can list the vague words it replaces. They are what someone says before they know the name, and coding agents search by them.

- Put them in the front matter of each language file, as `replaces:`, a YAML list of at least 2 items. The validator only rejects empty items: there is no length or count limit, because the words are kept literal. The list is optional, but write it whenever people reach for the Term without knowing its name.
- Keep each item literal. When it comes from a user (an `/op-spells` run, a Spell), copy it verbatim: never shorten, tidy or merge it. Otherwise write it in that file's language as a user would actually say it: "más visual", "robust", "the model doesn't learn". The Spanish list is not a translation of the English one. Write what a Spanish speaker would say.
- Choose phrases that point at this Term and no other. "Better" replaces nothing; "the chart is hard to read at a glance" does.
- Write plain words: no Term names, no links, no quotes.

## Check

A Check is the test, measurement or observable that turns the Term into an acceptance criterion. Naming a Term to an agent does not show it worked; the Check says how to tell.

- Use a `## Check` heading, after `## Heard in the wild` and before `## Avoid`, in both files.
- Write 1–3 sentences and at most 60 words in English (the Spanish version may run about 30% longer). The validator counts words.
- Name something you can run or look at: a plot, a number, a comparison, a behaviour. "Plot risk against coverage; the curve must fall as coverage drops."
- Use words only: no links, no formula, no code. The validator fails a Check that links a Term.
- Write it as an instruction or a condition ("must", "should drop"), not as a description of the Term.
- It is optional in general and required, in both languages, for every Term listed in a Spell. The validator fails a Term in a Spell that lacks one.

## Spells

A Spell is a named problem, the vague words the user had for it and the Terms cast together to solve it. `/add-spell` writes one from an `/op-spells` run, and it is reviewed like any Candidate. The file is `content/spells/<slug>.yaml`:

```yaml
name: Make a stats screen feel alive
problem:
  en: A screen of numbers feels flat and needs to read at a glance.
  es: Una pantalla de cifras se siente plana y tiene que leerse de un vistazo.
vague: # the user's own words, verbatim, in any language
  - más visual pero no slop
terms: [glyph, juice]
alsoConsidered: [pop-out] # optional
cast: 2026-12-17
```

- **slug:** the file name, built from the name like a Term's slug. Names are unique.
- **name:** English, in sentence case, as the problem a person would state: "Make a stats screen feel alive".
- **problem:** one sentence per language, stating the problem in general terms.
- **vague:** the words the user actually used, copied verbatim. Do not clean them up or translate them.
- **terms:** at least 2 existing Terms, cast together. **alsoConsidered:** Terms weighed and not cast. A Term is in one list or the other, never both. Every Term in either list needs a Check in both languages.
- **cast:** the date of the run, as `YYYY-MM-DD`.
- **Generalise.** The dictionary is public: no project, client or person names, and no thread ids, in a Spell or in any Term written for one. Write "a photographer's edits" or "a game's league table".
- A Spell is not a Connection. It does not change the graph, and a Term needs no link to the other Terms in its Spell.

## Spanish

The Spanish file is written in Spain's Spanish (castellano peninsular). Write it after the English file, from the concept, in your own Spanish. It must read as if it had been written in Spanish first. Read it aloud, and rewrite any sentence that follows English word order or English phrasing.

Term names are English in both languages (ADR 0004), and so is any jargon that could become a Term. The rest of the sentence is ordinary Spanish.

- **Terms stay in English.** Write the Term's English name in the Spanish text, in roman type, never a Spanish rendering: "la self-attention", "la residual connection", "los embeddings". Do not coin a Spanish term: never *autoatención*, *atención multicabeza* and the like.
- **Would-be Terms stay in English too.** A piece of deep learning jargon that has no Term yet (queries, keys, logits, warmup) stays in English and gets a Gloss. When it deserves an entry of its own, say so in the PR so the Editor can ask for it with `/add-term`.
- **Gloss on first use.** The first time an English Term or would-be Term appears in a Spanish text, follow it with a short Spanish description in parentheses. The Gloss describes the concept in plain Spanish words; it is never a translation of the name.
  - Form: the English word, a space, then the Gloss in parentheses, in lowercase and without a full stop: "la self-attention (atención dentro de la misma secuencia)", "las queries (consultas)", "el warmup (primeros pasos del entrenamiento, con pasos más cortos)".
  - Give it once per file, at the first mention, which is the short definition if the word appears there first. Later mentions use the bare English word.
  - A linked Term gets no Gloss. A `[[slug|text]]` link points to a page that explains the Term, so the Gloss would repeat it. The Gloss goes on unlinked Terms and on would-be Terms.
  - An everyday Spanish word is fine as a Gloss ("queries (consultas)"). Keep it short, at most about ten words.
- **Ordinary words are Spanish.** Only Terms and would-be Terms stay in English. Everyday technical words keep their normal Spanish: pesos, capa, secuencia, entrenamiento, conjunto de datos, ejemplo. Do not write Spanglish (weights, layer, sequence) for them.
- **Loss and lowercase.** The Term is "la loss function"; the number it measures is "la pérdida" ("la pérdida de validación baja"). Terms that are common nouns go in lowercase mid-sentence, link text included: "el transformer", "la attention", `[[transformer|transformer]]`.
- **Link text.** A Spanish link's visible text contains the Term's English name, as the [Links](#links) section says: `[[softmax|softmax]]`, `[[transformer|transformers]]`, or a bare `[[softmax]]`.
- **Vague words and Check in Spanish:** the `replaces:` list holds what a Spanish speaker would actually say, in Spanish (jargon they say in English stays English: "robust"). The Check follows the Terms rules: Terms in English, Gloss on first use unless the word is the Term's own name, no links.
- **Heard in the wild in Spanish:** write a real conversation between colleagues in Spain. Use tú. Use the jargon Spanish engineers say aloud, even in English ("el learning rate", "hacer fine-tuning", "la loss"). This is the one section where anglicisms beyond Terms are welcome, and it has no Gloss. Make the same point as the English exchange in your own words, not a translation of it.
- **Intuition in Spanish:** choose an image that works in Spain. Adapt it when the literal one would sound foreign. Swap baseball for football, for example.
- **Vocabulary:** use peninsular words (ordenador, móvil, vale) over Latin American ones (computadora, celular).
- **Typography:** use «» for quotes, opening ¿ and ¡, a decimal comma (0,1), and the em dash (—) in dialogue. After a colon, use lowercase unless a proper noun follows.
- **Calques:** prefer the Spanish phrasing:

| Write | Instead of |
|---|---|
| desempeñar un papel | jugar un rol |
| se usa | es usado |
| suponer | asumir (to assume) |
| al final | eventualmente |
| quitar | remover |
| para | en orden a |

## Originality

- Write every sentence yourself, from your own understanding of the concept. Use primary sources (the Paper, textbooks, documentation) to check facts, not as a source of wording.
- Copy no sentence from a Paper or any other source. Copy no run of more than about six words, except names, titles and fixed technical phrases ("scaled dot-product attention").
- The AI Coding Dictionary (aicodingdictionary.com, repo `mattpocock/dictionary-of-ai-coding`) has no licence. Take nothing from its text, including reworded versions of its entries for Terms the two dictionaries share. Draft with only this guide and primary sources open.
- The analogies and dialogues are original too.

## Self-check

Before running `pnpm validate`, check every Term you wrote or changed:

- [ ] The short definition is one sentence of 140 characters or fewer, without the Term's name, in each language.
- [ ] The English definition has 150–250 words. Count them with `awk '/^---$/{f++; next} f>=2 && /^## /{exit} f>=2' content/terms/<slug>/en.mdx | wc -w`.
- [ ] Every existing Term mentioned in the definition is linked as `[[slug|text]]` at its first mention, and both languages link the same set.
- [ ] The Intuition is one analogy, without jargon, symbols or links.
- [ ] Heard in the wild has 2–4 `— A:` / `— B:` lines that show a consequence.
- [ ] If the Term has `replaces:`, it lists at least 2 vague words in each file's own language, literal, with the user's own phrases copied verbatim and never shortened.
- [ ] If the Term has a Check, it follows Heard in the wild, runs 1–3 sentences and at most 60 English words, names something to run or look at, and has no links or formula. A Term in a Spell has one in both languages.
- [ ] Avoid is present only for a real confusion.
- [ ] The Spanish reads as written in Spain. Every Term and would-be Term is in English, with a Gloss at its first use unless it is linked, and ordinary words are Spanish.
- [ ] Every Spanish link's text contains the linked Term's English name.
- [ ] The Term has at least one Paper in `papers:` or entry in `sources:`; research publications are Papers, everything else is a source with a `title` and an http(s) `url`, and each uses the Term in exactly this sense.
- [ ] Nothing is copied.
- [ ] For a Spell: the name is English in sentence case, `vague` is the user's words verbatim, `terms` has at least 2 Terms that exist, no Term is in both lists, `cast` is a real date, and no file names a project, client or person.
- [ ] After changing a Term, run `pnpm embed`, so `content/embeddings.json` matches the text (`pnpm validate` fails otherwise).
