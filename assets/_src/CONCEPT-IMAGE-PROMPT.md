> **FALLBACK ROUTE.** The primary art track is now Codex's own (native) image generation
> with the bunny as a style reference — see `assets/_src/GENERATE-WITH-CODEX.md`. Use this manual
> ChatGPT route only for hand-generating a few sprites.

# Concept-image prompt (ChatGPT / GPT-4o) — INDIVIDUAL transparent images

This replaces the old contact-sheet approach. Generate **one object per image, each on its own
transparent background** — no grids, no labels, no cutting/keying afterward. Paste the **Style
brief** once into a fresh chat (with the bunny mascot uploaded as the style reference), then ask
for a handful of objects at a time; ChatGPT returns one transparent PNG per object that you save
straight to `assets/concepts/<id>.png`.

---

## STYLE BRIEF (paste once, with the bunny mascot image attached)

```
I'm attaching my game's mascot — a soft white bunny with a red polka-dot bandana. I need a set
of OBJECT sprites for a children's word game (ages 5–9) that match this art exactly.

Output rules — follow for EVERY image, no exceptions:
- Generate each object as its OWN SEPARATE image. One object per image. NOT a grid, NOT a
  contact sheet, NOT multiple objects in one picture.
- TRANSPARENT background (PNG with alpha). You handle the background yourself — deliver it
  already transparent. No background colour, no scene, no ground, NO cast shadow / drop shadow
  under or around the object, no frame, no border.
- Absolutely NO text, letters, numbers, labels, captions or watermarks anywhere in the image.
- The object is FULLY and NATURALLY COLOURED. Do NOT leave black or empty fill inside the
  object. The only dark allowed is a thin outline (and genuinely-black details like a pupil).
  Every surface gets its natural colour with soft shading — never a flat black hole.
- Exactly ONE clearly recognisable everyday object, centred, filling most of the frame, in its
  most iconic everyday form. A child must name it instantly, and it must read the same in
  Danish, English and German.
- For body-part concepts (nose, ear, arm, hand, foot): draw the single named body part on its
  own, clearly the named part.

Quality bar — match the mascot: detailed, soft-shaded pixel art with real volume (3–4 tones per
colour), glossy highlights on eyes/rounded surfaces, gentle clean anti-aliasing, deep warm-brown
outlines (not pure black), cozy warm palette with the bunny's red (#dd2233) as a recurring
accent. Polished, cute, premium — NOT flat, NOT a plain vector icon.

Square 1024×1024. Keep style, palette, shading and light direction (top-left) identical across
every object so they read as one set.

I'll give you objects a few at a time. For each, reply with that single transparent image and
tell me its id so I can name the file. Ready? Here's the first batch:
```

## How you feed it
Send objects a handful at a time as `id — short description`, e.g.:
```
apple — a single round red apple with a stem and one leaf
bread — a warm loaf of bread
dog  — a friendly sitting dog with floppy ears and a collar (a dog, NOT a bear)
```
Save each returned PNG as `assets/concepts/<id>.png` (exact lowercase id). Because each is already
one transparent object, there's nothing to split or key — just drop them in.

## Re-do list (the artifact-laden ones, from the play-test)
Black-fill / too dark (recolour the object naturally): **apple, bread, dog, door, foot, gold,
hand, milk, nose** (nose was unguessable — try a clear side-profile nose).
Background remnants / stray bits / weird shadows: **arm, baby, ball, balloon, banana, bed, bird,
book, bus, camel, car, coin, corn** (had a stray car bit), **crown, doll, dress, duck** (+ text),
**ear** (+ text), **flag, horse** (+ text).
(You can also just regenerate the whole set this way — individual transparent images sidestep
every artifact we hit with the contact-sheet route.)

## Coverage
`node scripts/validate-assets.mjs` stays the gate: every catalog `id` needs
`assets/concepts/<id>.png`, transparent and correctly sized. Same flow for the **100 new words**
once their catalog entries exist (T-030) — feed their ids/descriptions the same way.
