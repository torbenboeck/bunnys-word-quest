# Concept-image prompt (for ChatGPT image generation)

Generate the **object sprites** for Bunny's Word Quest — **one image per concept** in
`catalog.json` (80 concepts). Paste the **Style brief** once at the top of a fresh chat,
then request the **batch list** a few at a time (ChatGPT makes ~1 image per turn). Keep it
all in one chat so the style stays consistent; if it drifts, re-paste the brief.

Save each result as `art/concepts/<id>.png`. `scripts/validate-assets.mjs` checks 1:1
coverage (every catalog id present, transparent, correctly sized) — a missing sprite fails.

---

## STYLE BRIEF (paste this first, once)

```
You are generating a consistent set of cute pixel-art object sprites for a calm
children's word game called "Bunny's Word Quest" (ages 5–9). They must match the game's
existing mascot art: a soft white bunny with clean dark-brown outlines, rounded friendly
shapes, gentle cel shading, small warm highlights, and a cheerful storybook mood (the
bunny wears a red polka-dot bandana — that red is the signature accent colour).

STYLE — follow for EVERY image:
- Crisp pixel art, low-resolution feel, clean HARD edges, NO anti-aliasing, no blur, no gradients.
- Consistent dark-brown 1–2px outline around the whole object; single soft light source, top-left.
- Warm, friendly, slightly desaturated storybook palette; the bunny's red (#d23) as a recurring accent.
  No neon, no pure black, no harsh contrast. Cheerful and calm, never scary.
- Chunky, rounded, simplified shapes. Readable instantly at small sizes (think 64–128px tile).

SUBJECT:
- Exactly ONE clearly recognisable everyday object, centered, filling most of the frame.
- Iconic / prototypical version — the most ordinary form a young child names instantly.
- The object must read the same in Danish, English and German (one shared concept).
- For body-part concepts (nose, ear, arm, hand, foot): draw a single friendly cartoon
  body part on its own, clearly the named part — not a whole character.

HARD CONSTRAINTS:
- NO text, letters, numbers, logos or watermarks anywhere.
- Transparent background (PNG with alpha). No scene, no baked ground shadow, no frame/border.
- Nothing scary, violent, sad or otherwise inappropriate for young children.
- Square canvas, 512×512, identical framing and margins across the whole set.

OUTPUT: one PNG per item, named exactly "<id>.png" (lowercase id from the list). Hold the
style identical across the batch — do not let palette or line weight drift between images.
```

## BATCH LIST (request a few at a time, e.g. "Now make: hat, bus, arm, owl")

### Easy tier (24)
```
hat     -> a simple round sun hat
bus     -> a friendly city bus, side view
arm     -> a single cartoon arm with an open hand, waving
owl     -> a small round owl, facing forward
ball    -> a colourful beach ball
bed     -> a cosy little bed with a pillow and blanket
boat    -> a small sailboat on a gentle wave
moon    -> a smiling crescent moon
nose    -> a single friendly cartoon nose
gold    -> a small pile / bar of shiny gold
door    -> a simple wooden door with a round knob
ring    -> a golden ring with one gem
sand    -> a small sandcastle on a patch of sand
wolf    -> a friendly grey wolf, sitting
salt    -> a little salt shaker
rose    -> a single red rose with a stem
dog     -> a happy little dog, sitting
tree    -> a round leafy tree
hand    -> a single open cartoon hand
foot    -> a single cartoon bare foot
car     -> a cute little car, side view
book    -> a closed book standing up
ear     -> a single friendly cartoon ear
duck    -> a small yellow duck
```

### Core tier (40)
```
apple   -> a round red apple with a leaf
bread   -> a warm loaf of bread
fish    -> a single small fish, side view
milk    -> a glass / carton of milk
lamp    -> a table lamp, switched on
tiger   -> a friendly orange tiger, sitting
horse   -> a gentle brown horse, standing
lion    -> a friendly lion with a soft mane
radio   -> a small retro radio with an antenna
sofa    -> a cosy two-seat sofa
bird    -> a small cheerful bird on a twig
zebra   -> a friendly zebra, standing
koala   -> a koala hugging a branch
panda   -> a sitting panda
camel   -> a friendly camel with one hump
pizza   -> a slice of pizza
taxi    -> a yellow taxi car, side view
chair   -> a simple wooden chair
table   -> a small wooden table
glass   -> a clear drinking glass with water
crown   -> a golden crown with gems
king    -> a friendly little king with crown and robe
dress   -> a pretty dress on a hanger
leaf    -> a single green leaf
grass   -> a small tuft of green grass
stone   -> a smooth grey stone
river   -> a winding blue river between green banks
mango   -> a ripe mango
kiwi    -> a kiwi fruit cut in half
pear    -> a green pear
corn    -> a cob of corn with husk leaves
soup    -> a steaming bowl of soup with a spoon
doll    -> a cute rag doll
teddy   -> a soft teddy bear
tower   -> a tall round stone tower
tent    -> a little camping tent
flag    -> a flag on a pole (plain, no markings)
coin    -> a single shiny gold coin
baby    -> a happy baby in a onesie
vase    -> a rounded vase
```

### Long tier (16)
```
banana  -> a single ripe banana
tomato  -> a round red tomato with a green top
guitar  -> an acoustic guitar
lemon   -> a bright yellow lemon
violin  -> a wooden violin with bow
school  -> a friendly little school building
flower  -> a single cheerful flower with petals
melon   -> a watermelon slice
robot   -> a cute boxy robot
dolphin -> a smiling dolphin leaping
penguin -> a small standing penguin
giraffe -> a friendly tall giraffe
balloon -> a single round party balloon on a string
rocket  -> a small cartoon rocket
planet  -> a planet with a ring
hammer  -> a simple claw hammer
```

## Coverage check (binding)

Before the art set is done, `node scripts/validate-assets.mjs` must pass: every catalog
`id` has a matching `art/concepts/<id>.png`, transparent and correctly sized. A missing or
mismatched sprite is a FAIL — no concept ships without its image.
