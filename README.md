# Credence checker

The dependency-free rules used to draft, check and rank GitHub projects in Credence. MIT licensed.

Run `node --test` with Node.js 22 or newer. No API keys or network are required.

- `rules.js` generates candidates from file names and declared dependencies.
- `evidence.js` counts literal declarations in a bounded sample of source files.
- `ai.js` contains the deterministic checker. Its historical filename does not indicate an external AI call.
- `ranking.js` contains the role keywords and both scoring stages.
- `examples.js` accepts { name, sha, files } with file paths mapped to source text.

An evidence match cannot establish authorship, performance or runtime correctness. The pattern matcher can miss dynamic or multiline code and can misinterpret text. Review the cited lines before using a result.
