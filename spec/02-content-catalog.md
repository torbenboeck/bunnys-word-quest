# 02 — Content catalog & i18n (normative)

The content is the language. This is the biggest difference from the math game (where numbers
are language-neutral). Here, the **picture is shared** but the **word is per-locale**, so the
generated puzzle differs by locale.

## The concept catalog
A single curated list. Each concept:

```jsonc
{
  "id": "hat",                 // stable, locale-neutral key
  "image": "assets/concepts/hat.png",   // shared pixel-art sprite
  "words": { "da-DK": "HAT", "en-US": "HAT", "de-DE": "HUT" },
  "difficulty": 1,             // 1..N, drives when it can appear
  "tags": ["clothing"]         // optional, for themed levels later
}
```

## Catalog size for v1 (binding)
`[DECISION]` **Launch target: 80 concepts** — `[DECISION — T-030]` **expanded to 180.** A
child-facing word game's content is its words; procedural levels + concept **reuse** means even
~80 distinct picturable nouns yield hundreds of distinct level layouts (and repetition aids
early learning, exactly as numbers recur in the math game). T-030 grew the curated set to **180**
(adding 100 machine-verified concepts) for more variety per band; the tier *proportions* hold.
Tiered by word length so every difficulty band has variety:

| Tier | Word length (per locale) | Count (launch → T-030) | Used at difficulty |
|------|--------------------------|------:|--------------------|
| Easy | 3–4 letters | 24 → 52 | d = 1–3 |
| Core | 4–5 letters | 40 → 76 | d = 4–8 |
| Long | 5–7 letters | 16 → 52 | d = 9+ |

**MVP floor: 40 concepts** (≈16 easy / 20 core / 4 long) — the minimum for the game to be
genuinely playable from the start; the loop may ship at the floor and grow toward 80 and beyond.
Length is measured **per locale** (a concept only counts for a tier if it fits in *all three*).

## Curation rules (binding)
- **Single word in every locale.** Each locale's word must be **one token** — no spaces, no
  hyphen. **Closed compounds are fine** (da *bjergtop*, en *mountaintop*, de *Apfelbaum*);
  **open compounds are not** (en *mountain top* ✗). If a concept is only natural as two words
  in *any* locale, drop the concept.
- **Common spelling only.** Use the everyday spelling a child would learn; no archaic, dialectal,
  or unusual variants. If the only single-word form is unusual, drop the concept.
- **No offensive or sensitive content.** Nothing scary, violent, sexual, discriminatory, or
  otherwise inappropriate for ages ~5–9.
- **Every concept has an image (1:1).** No concept ships without its sprite; the asset prompt
  (`assets/_src/CONCEPT-IMAGE-PROMPT.md`) must produce exactly one image per catalog id, and
  `validate-assets.mjs` fails if any is missing. `[DECISION — T-030]` Exception for catalog
  growth wired ahead of art: a manifest entry marked `"pending": true` (the concept is in the
  catalog but its Codex-generated sprite has not landed yet) downgrades a *missing* sprite to a
  **warning** so the data can ship before the art. The release gate `--strict` turns pending
  back into a **failure**, so a shipped build never has gaps; the `<img>` onerror fallback
  (T-012) keeps a pending concept playable in the meantime.
- **Image must be unambiguous in all three languages.** Avoid concepts where the picture
  reads as different objects across cultures, or where the obvious word varies (synonyms).
- **Word length is bounded by difficulty/board size** (see `04-difficulty.md`). A word can
  only be chosen for a level whose grid can hold its path plus the other words.
- **Letters only**, uppercase, from each locale's alphabet — including **æ ø å** (da) and
  **ä ö ü** (de). `[DECISION-D]`:
  - German **ß** is **normalised to SS** (no ß tile) — simpler for young spellers and avoids a
    tile with no uppercase tradition. Words containing ß are stored/spelled with SS.
  - Diacritic letters (**æ ø å ä ö ü**) are **their own distinct tiles** — they are real letters
    of those alphabets that children learn as such, so the grid treats them as first-class.
- Each locale's word must actually be spellable on the grid with that locale's alphabet.

## i18n / dict-sync
- UI strings live in `INLINE_DICTS` ⇄ `dict-da-dk.md` / `dict-en-us.md` / `dict-de-de.md`,
  structurally identical, enforced by the dict-sync unit test (inherited from the math game).
- The **concept catalog** is its own data file (not the UI dict). Its sync test checks: every
  concept has an `image`, a word for **all three** locales, and a `difficulty`. A concept
  missing any locale word is a failure (no partial concepts).
- `[DECISION]` There is **no `numberToWord`** equivalent; words are data, not generated.

## Sourcing & licensing
`[DECISION-E]` **Self-authored.** The concept list is **written by hand** (curated common
nouns), and the pixel-art images are **generated via the asset pipeline** (`gen-image.mjs` +
the ChatGPT prompt file in T-012). No third-party word corpus or stock art is used, so there is
no licensing entanglement and the content ships with the repo.

## Authoring the set (T-006)
Author **80 concepts** (or at least the **40-concept MVP floor**) under the curation rules
above, distributed across the three tiers. Each must pass: single-token in da/en/de, common
spelling, picturable + unambiguous image, age-appropriate, and length fits its tier in all
three locales. Good starting candidates (concrete nouns that tend to be one short word across
da/en/de): sun, hat, cat, dog, fish, star, tree, ball, moon, key, house, bus, boat, ship,
hand, foot, milk, bread, lamp, door, ring, snow, rain, bird, lion, bear, apple. Verify each
against the rules before adding — drop any that go open-compound in one language.
