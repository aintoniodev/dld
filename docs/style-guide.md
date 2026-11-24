# Style guide

This is the single brief for writing a Term in both languages. `/add-term` and `/read-paper` follow it, and so does anyone who writes or edits a Term by hand. The reference entry is `content/terms/gradient-descent/`. When a rule leaves room for choice, match that entry.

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
formula: '\theta \leftarrow \theta - \eta \, \nabla_\theta \mathcal{L}(\theta)' # optional
```

`en.mdx` and `es.mdx` have the same shape:

```mdx
---
short: <short definition>
---

<full definition>

## Intuition

<analogy>

## Heard in the wild

— A: <line>
— B: <line>

## Avoid

<optional note>
```

The headings are exactly `## Intuition`, `## Heard in the wild` and `## Avoid`, in that order. They are in English in both files. Write plain Markdown prose only: no other headings, no images, no HTML or JSX, and no LaTeX. If a `short:` value contains `: ` or `#`, or starts with a quote mark, wrap the whole value in double quotes.

### Name and slug

- **name**: the English name in both languages, in the form papers use most, in sentence case: `Gradient descent`, `Layer normalization`. Acronyms keep their capitals: `ReLU`, `KL divergence`. Use the acronym as the name when papers mostly use the acronym (`LSTM`), and the long form otherwise.
- **slug**: the name in lowercase with hyphens: `gradient-descent`, `kl-divergence`, `relu`. Use American spelling (`normalization`), as most papers do.

### Section

Every Term goes in one of the 8 Sections in `content/sections.yaml`. Pick the Section where a reader would look first:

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

If none of the 8 fits honestly, propose a new Section as its own Candidate. Add it to `content/sections.yaml` with Spanish and English titles, place it where it fits in dictionary order, and explain why in the PR. Changing the Sections is the Editor's decision, so use this only as a last resort.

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
- **Papers:** a Paper may be named in passing, without a URL or citation. The link between a Term and a Paper is the `papers` list in `meta.yaml`.

## Links

- **Syntax:** always write `[[slug|visible text]]`. The visible text is the words exactly as the sentence needs them: `[[learning-rate|learning rate]]`, `[[loss-function|función de pérdida]]`.
- **Where:** link only in the full definition. The short definition, Intuition, Heard in the wild and Avoid have no links.
- **Which:** link every existing Term the definition mentions, at its first mention only. A mention is the text talking about that concept, not a word that happens to match. Leave out a link from a Term to itself.
- **Targets:** link only Terms that exist in `content/terms/` or are drafted in the same PR. The validator fails on any other slug. A concept that has no Term stays plain text, explained in a few words.
- **Both languages:** the English links create the dictionary's Connections (ADR 0003). The Spanish links are navigation only. Link the same set of Terms in both files. If the Spanish wording drops a mention, rewrite the sentence so it keeps it.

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

## Spanish

The Spanish file is written in Spain's Spanish (castellano peninsular). Write it after the English file, from the concept, in your own Spanish. It must read as if it had been written in Spanish first. Read it aloud, and rewrite any sentence that follows English word order or English phrasing.

- **Naming the Term:** the first sentence of the definition gives the Spanish name and, when it differs, the English name in italics in brackets: "El descenso de gradiente (*gradient descent*)…". When Spanish practitioners use the English word (embedding, dropout, softmax), use it as is, in roman type.
- **Terminology:** use these renderings so that every Term agrees:

| English | Spanish |
|---|---|
| loss / loss function | pérdida / función de pérdida |
| learning rate | tasa de aprendizaje |
| gradient | gradiente |
| weights / parameters | pesos / parámetros |
| layer | capa |
| neural network | red neuronal |
| training / inference | entrenamiento / inferencia |
| batch / epoch | lote / época |
| overfitting | sobreajuste |
| backpropagation | retropropagación |
| dataset / training set | conjunto de datos / conjunto de entrenamiento |
| feature | característica |
| fine-tuning | ajuste fino |
| activation function | función de activación |
| accuracy | exactitud |
| encoder / decoder | codificador / decodificador |
| hidden state | estado oculto |
| latent space | espacio latente |
| attention | atención |
| paper (in prose) | artículo |
| deep learning, embedding, token, Transformer, dropout, softmax, benchmark | unchanged |

  For a word that isn't in the table, use the Spanish term that Spanish textbooks and university courses use. If there isn't an established one, keep the English word. List each new rendering in the PR description so that the Editor can add it here.

- **Heard in the wild in Spanish:** write a real conversation between colleagues in Spain. Use tú. Use the jargon Spanish engineers say aloud, even in English ("el learning rate", "hacer fine-tuning", "la loss"). This is the one section where anglicisms are welcome. Make the same point as the English exchange in your own words, not a translation of it.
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
- [ ] Avoid is present only for a real confusion.
- [ ] The Spanish reads as written in Spain, and it follows the terminology table.
- [ ] Nothing is copied.
