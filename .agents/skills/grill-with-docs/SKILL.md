---
name: grill-with-docs
description: A relentless interview to sharpen a plan or design, which also creates docs (ADR's and glossary) as we go.
disable-model-invocation: true
---

Call the Skill tool twice, for "grilling" and "domain-modeling".

Ask each round's questions with the AskUserQuestion tool instead of plain text, when it is available. Put up to 4 frontier questions in one call; if the frontier is larger, ask the rest in a follow-up call before recomputing it. For each question, give 2-4 options with your recommended answer first, its label ending in "(Recommended)". Keep each question self-contained, since the user may see only the question dialog. If AskUserQuestion is not available, use the text format from "grilling".
