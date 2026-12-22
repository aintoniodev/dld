# Words for the Singularity

A personal dictionary of terms of art, which began as deep learning vocabulary gathered while reading papers. Its terms give the Editor's coding agents a precise word for what used to be vague. It was called the Deep Learning Dictionary until ADR 0008. It is modelled on the AI Coding Dictionary.

## Language

### Dictionary content

**Term**:
One entry in the dictionary, such as *attention* or *dropout*. A Term's name is always in English, in every language of the site; its definition is written in both Spanish and English.
_Avoid_: Topic, entry, concept, Spanish rendering (e.g. *autoatención*)

**Section**:
A themed group of Terms, such as *Transformers* or *Optimization*. Every Term belongs to exactly one Section. Like a Term, a Section's name is always in English.
_Avoid_: Topic, area, category

**Gloss**:
A short Spanish description, in parentheses, given the first time an English Term or piece of jargon appears in Spanish text. It describes the concept; it is never a coined translation.
_Avoid_: Translation, rendering

**Connection**:
A relationship between two Terms that exists because one Term's English text links to the other. Connections are what the dictionary's graph draws.
_Avoid_: Link, edge, relation

**Vague word**:
A word or phrase a user says when they cannot name a concept, such as *más visual* or *the model doesn't learn*. A Term lists the vague words it replaces, in each language, so an agent can search by them.
_Avoid_: Synonym, keyword, alias

**Check**:
The test, measurement or observable that turns a Term into an acceptance criterion: how to tell that the Term was applied and worked. Required for every Term a Spell lists.
_Avoid_: Test, criterion, example

**Spell**:
A named problem, the vague words used for it and the Terms cast together to solve it. It comes from one `/op-spells` run, is reviewed like any Candidate, and does not create Connections.
_Avoid_: Recipe, playbook, bundle, Connection

### Adding content

**Editor**:
The single person who decides what enters the dictionary. Agents draft content, but only the Editor accepts it.
_Avoid_: Admin, author, user

**Paper**:
A research publication that the Editor gives to an agent so it can extract Candidates.
_Avoid_: Source, article, document

**Candidate**:
A proposed new Term, Section, Paper or Spell, or a change to an existing Term, that is waiting for Review. Every addition starts as a Candidate, whether the Editor asked for it directly or an agent extracted it from a Paper.
_Avoid_: Draft, suggestion, proposal

**Review**:
The Editor's decision on a Candidate: accept it (possibly after editing it) or reject it.
_Avoid_: Approval, moderation, triage
