# City of Data

A Mumbai-set game that teaches AI concepts through missions (route planning, bias auditing, forecasting, ...).

**Status: pre-production.** There is no playable game yet. What exists and is tested:

- Data-driven mission schema, validator, loader and runtime progress tracker
- A real route solver (nearest-neighbour, 2-opt, exact) that grades the player's dabbawala route against the computed optimum
- Mission 2 logic: seeded synthetic shopper data, a from-scratch logistic regression, per-group audit (with too-small-group handling) and reweighting
- Two mission definitions (`content/missions/`)
- **Playable web prototype of Mission 2** in `docs/` (GitHub Pages: `https://glowstonesq1.github.io/City-of-Data/` once Pages is enabled for branch `claude/wizardly-franklin-vvawbc`, folder `/docs`)

```bash
dotnet test -c Release            # C# core
node --test tests/web/*.test.js   # JS port parity vs C# golden numbers
```

See `docs/DECISIONS.md` for what was deliberately changed from the original plan and why, and `docs/ROADMAP.md` for the next steps.
