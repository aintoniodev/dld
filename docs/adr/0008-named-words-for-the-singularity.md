# The dictionary is called Words for the Singularity

It began as the Deep Learning Dictionary, but since ADR 0007 most of its Terms are not deep learning: they are terms of art from evaluation, statistics, decision-making, imaging and interaction. The new name says what they are for. With it goes a line in each language: "La singularidad empieza por saber nombrarla" / "The singularity starts with naming it". The idea is that you cannot ask for what you cannot imagine, and it is hard to imagine what you have no word for.

The name stays in English on the Spanish site, as Term and Section names do (ADR 0004). The line is translated.

## Considered Options

- **Terms of Art**: accurate, and the phrase ADR 0007 already used, but rejected by the Editor.
- **Palabras para la Singularidad on the Spanish site**: understood at once, but two names for one site.
- **Singularity**: impossible to search for.

## Consequences

The site moves from `/deeplearningdictionary` to `/singularity`. `aintonio.dev` forwards both paths, and this Worker redirects the former one for good, so old links keep working. `aintonio.dev` has to forward the new path before this Worker starts redirecting to it. The Worker keeps its name, which `aintonio.dev`'s service binding points at. The repo, first called `dld`, is now `aintoniodev/singularity`; GitHub redirects the former name, so never create another repo called `dld`. The browser storage keys (`dld-*`) stay for good: renaming them would lose every reader's theme and language.
