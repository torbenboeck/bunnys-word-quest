# Concept-image prompt (for ChatGPT image generation)

Use this to generate the object sprites for Bunny's Word Quest — **one image per concept** in
the catalog. Paste the **System brief** once, then paste the **Batch list** (auto-generated
from the catalog). The brief locks the style so the whole set is consistent; the batch list
guarantees 1:1 coverage (every catalog `id` gets exactly one sprite).

> Note: these are the **object** sprites (lamp, hat, cat…), independent of the bunny avatar.
> When the bunny's pixel-art style is frozen (T-012), reconcile the palette below with it so
> objects and bunny share one look.

---

## System brief (paste first)

```
You are generating a consistent set of pixel-art object sprites for a calm children's word
game (ages 5–9). Hard rules — follow for EVERY image:

STYLE
- Crisp pixel art, low resolution feel, clean hard edges, NO anti-aliasing, no gradients.
- A single, restricted, warm and friendly palette across the WHOLE set (same palette every
  image): bright but soft, high readability, no neon, no pure black, no harsh contrast.
- Consistent outline weight (a 1–2px darker outline) and a single top-left light source.
- Chunky, rounded, friendly shapes. Cheerful, gentle mood.

SUBJECT
- Exactly ONE clearly recognisable everyday object, centered, filling most of the frame.
- The object must be UNAMBIGUOUS: a child instantly names it, and it reads the same in
  Danish, English and German (it represents one shared concept).
- Iconic/prototypical depiction — the most ordinary version of the object.

HARD CONSTRAINTS
- NO text, letters, numbers, logos, or watermarks anywhere in the image.
- Transparent background (PNG with alpha). No scene, no ground shadow baked in, no border.
- Nothing scary, violent, sexual, or otherwise inappropriate for young children.
- Square canvas, 512x512. Same framing/margins for every sprite so the set feels uniform.

OUTPUT
- One PNG per requested item. Name each file exactly "<id>.png" (lowercase id given below).
- Keep style identical across the batch; do not drift palette or line weight between images.
```

## Batch list (paste after the brief — generated from the catalog)

For each catalog concept, one line: `id` → what to draw. (T-012 generates this list from the
authored catalog so it always matches 1:1. Example rows shown — replace with the full set.)

```
hat   -> a simple everyday hat
cat   -> a friendly sitting cat
sun   -> a smiling round sun
fish  -> a single small fish, side view
star  -> a classic five-point star
house -> a simple little house
lamp  -> a table lamp, switched on
ball  -> a round play ball
moon  -> a calm crescent moon
key   -> a single old-fashioned key
...   -> (one line per remaining concept id)
```

## Coverage check (binding)

Before this art set is considered done, `node scripts/validate-assets.mjs` must pass: every
catalog `id` has a matching `art/concepts/<id>.png`, correctly sized and transparent. A missing
or mismatched sprite is a FAIL — there are no concepts without images.
