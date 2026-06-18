# T-006 one-off authoring helper: builds catalog.json (the binding 80-concept catalog,
# spec/02) after validating every curation rule locally, and prints the matching inline
# JS block for src/index.src.html so the two cannot start out of sync. Kept in scripts/
# for reproducibility; the runtime never uses it (tests/catalog.test.mjs owns the sync).
import json, re, sys, io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

# (id, da, en, de, difficulty, tag) — difficulty = tier entry point (1 easy / 4 core / 9 long)
C = [
    # ---- Easy tier: 3-4 letters in ALL locales, d >= 1 (24) ----
    ("hat",    "HAT",    "HAT",    "HUT",    1, "clothing"),
    ("bus",    "BUS",    "BUS",    "BUS",    1, "vehicle"),
    ("arm",    "ARM",    "ARM",    "ARM",    1, "body"),
    ("owl",    "UGLE",   "OWL",    "EULE",   1, "animal"),
    ("ball",   "BOLD",   "BALL",   "BALL",   1, "toy"),
    ("bed",    "SENG",   "BED",    "BETT",   1, "household"),
    ("boat",   "BÅD",    "BOAT",   "BOOT",   1, "vehicle"),
    ("moon",   "MÅNE",   "MOON",   "MOND",   1, "nature"),
    ("nose",   "NÆSE",   "NOSE",   "NASE",   1, "body"),
    ("gold",   "GULD",   "GOLD",   "GOLD",   1, "object"),
    ("door",   "DØR",    "DOOR",   "TÜR",    1, "household"),
    ("ring",   "RING",   "RING",   "RING",   1, "object"),
    ("sand",   "SAND",   "SAND",   "SAND",   1, "nature"),
    ("wolf",   "ULV",    "WOLF",   "WOLF",   1, "animal"),
    ("salt",   "SALT",   "SALT",   "SALZ",   1, "food"),
    ("rose",   "ROSE",   "ROSE",   "ROSE",   1, "nature"),
    ("dog",    "HUND",   "DOG",    "HUND",   1, "animal"),
    ("tree",   "TRÆ",    "TREE",   "BAUM",   1, "nature"),
    ("hand",   "HÅND",   "HAND",   "HAND",   1, "body"),
    ("foot",   "FOD",    "FOOT",   "FUSS",   1, "body"),      # de Fuß -> FUSS ([DECISION-D])
    ("car",    "BIL",    "CAR",    "AUTO",   1, "vehicle"),
    ("book",   "BOG",    "BOOK",   "BUCH",   1, "object"),
    ("ear",    "ØRE",    "EAR",    "OHR",    1, "body"),
    ("duck",   "AND",    "DUCK",   "ENTE",   1, "animal"),
    # ---- Core tier: 4-5 letters in ALL locales, d >= 4 (40) ----
    ("apple",  "ÆBLE",   "APPLE",  "APFEL",  4, "food"),
    ("bread",  "BRØD",   "BREAD",  "BROT",   4, "food"),
    ("fish",   "FISK",   "FISH",   "FISCH",  4, "animal"),
    ("milk",   "MÆLK",   "MILK",   "MILCH",  4, "food"),
    ("lamp",   "LAMPE",  "LAMP",   "LAMPE",  4, "household"),
    ("tiger",  "TIGER",  "TIGER",  "TIGER",  4, "animal"),
    ("horse",  "HEST",   "HORSE",  "PFERD",  4, "animal"),
    ("lion",   "LØVE",   "LION",   "LÖWE",   4, "animal"),
    ("radio",  "RADIO",  "RADIO",  "RADIO",  4, "household"),
    ("sofa",   "SOFA",   "SOFA",   "SOFA",   4, "household"),
    ("bird",   "FUGL",   "BIRD",   "VOGEL",  4, "animal"),
    ("zebra",  "ZEBRA",  "ZEBRA",  "ZEBRA",  4, "animal"),
    ("koala",  "KOALA",  "KOALA",  "KOALA",  4, "animal"),
    ("panda",  "PANDA",  "PANDA",  "PANDA",  4, "animal"),
    ("camel",  "KAMEL",  "CAMEL",  "KAMEL",  4, "animal"),
    ("pizza",  "PIZZA",  "PIZZA",  "PIZZA",  4, "food"),
    ("taxi",   "TAXA",   "TAXI",   "TAXI",   4, "vehicle"),
    ("chair",  "STOL",   "CHAIR",  "STUHL",  4, "household"),
    ("table",  "BORD",   "TABLE",  "TISCH",  4, "household"),
    ("glass",  "GLAS",   "GLASS",  "GLAS",   4, "household"),
    ("crown",  "KRONE",  "CROWN",  "KRONE",  4, "object"),
    ("king",   "KONGE",  "KING",   "KÖNIG",  4, "person"),
    ("dress",  "KJOLE",  "DRESS",  "KLEID",  4, "clothing"),
    ("leaf",   "BLAD",   "LEAF",   "BLATT",  4, "nature"),
    ("grass",  "GRÆS",   "GRASS",  "GRAS",   4, "nature"),
    ("stone",  "STEN",   "STONE",  "STEIN",  4, "nature"),
    ("river",  "FLOD",   "RIVER",  "FLUSS",  4, "nature"),
    ("mango",  "MANGO",  "MANGO",  "MANGO",  4, "food"),
    ("kiwi",   "KIWI",   "KIWI",   "KIWI",   4, "food"),
    ("pear",   "PÆRE",   "PEAR",   "BIRNE",  4, "food"),
    ("corn",   "MAJS",   "CORN",   "MAIS",   4, "food"),
    ("soup",   "SUPPE",  "SOUP",   "SUPPE",  4, "food"),
    ("doll",   "DUKKE",  "DOLL",   "PUPPE",  4, "toy"),
    ("teddy",  "BAMSE",  "TEDDY",  "TEDDY",  4, "toy"),
    ("tower",  "TÅRN",   "TOWER",  "TURM",   4, "place"),
    ("tent",   "TELT",   "TENT",   "ZELT",   4, "object"),
    ("flag",   "FLAG",   "FLAG",   "FAHNE",  4, "object"),
    ("coin",   "MØNT",   "COIN",   "MÜNZE",  4, "object"),
    ("baby",   "BABY",   "BABY",   "BABY",   4, "person"),
    ("vase",   "VASE",   "VASE",   "VASE",   4, "household"),
    # ---- Long tier: 5-7 letters in ALL locales, d >= 9 (16) ----
    ("banana", "BANAN",  "BANANA", "BANANE", 9, "food"),
    ("tomato", "TOMAT",  "TOMATO", "TOMATE", 9, "food"),
    ("guitar", "GUITAR", "GUITAR", "GITARRE",9, "music"),
    ("lemon",  "CITRON", "LEMON",  "ZITRONE",9, "food"),
    ("violin", "VIOLIN", "VIOLIN", "GEIGE",  9, "music"),
    ("school", "SKOLE",  "SCHOOL", "SCHULE", 9, "place"),
    ("flower", "BLOMST", "FLOWER", "BLUME",  9, "nature"),
    ("melon",  "MELON",  "MELON",  "MELONE", 9, "food"),
    ("robot",  "ROBOT",  "ROBOT",  "ROBOTER",9, "toy"),
    ("dolphin","DELFIN", "DOLPHIN","DELFIN", 9, "animal"),
    ("penguin","PINGVIN","PENGUIN","PINGUIN",9, "animal"),
    ("giraffe","GIRAF",  "GIRAFFE","GIRAFFE",9, "animal"),
    ("balloon","BALLON", "BALLOON","BALLON", 9, "toy"),
    ("rocket", "RAKET",  "ROCKET", "RAKETE", 9, "vehicle"),
    ("planet", "PLANET", "PLANET", "PLANET", 9, "space"),
    ("hammer", "HAMMER", "HAMMER", "HAMMER", 9, "tool"),
]

ALPHA = {"da": r"^[A-ZÆØÅ]+$", "en": r"^[A-Z]+$", "de": r"^[A-ZÄÖÜ]+$"}
TIER = {1: (3, 4), 4: (4, 5), 9: (5, 7)}
errors = []
ids = [c[0] for c in C]
if len(set(ids)) != len(ids):
    errors.append("duplicate ids")
for cid, da, en, de, diff, tag in C:
    if not re.match(r"^[a-z][a-z0-9-]*$", cid):
        errors.append(f"{cid}: bad id")
    lo, hi = TIER[diff]
    for loc, w in (("da", da), ("en", en), ("de", de)):
        if not re.match(ALPHA[loc], w):
            errors.append(f"{cid}/{loc}: '{w}' fails alphabet (single token, uppercase, no ß)")
        if "ß" in w or "ẞ" in w:
            errors.append(f"{cid}/{loc}: contains ß")
        if not (lo <= len(w) <= hi):
            errors.append(f"{cid}/{loc}: '{w}' len {len(w)} outside tier {lo}-{hi}")
counts = {1: 0, 4: 0, 9: 0}
for c in C:
    counts[c[4]] += 1
if (counts[1], counts[4], counts[9]) != (24, 40, 16):
    errors.append(f"tier counts {counts} != 24/40/16")
if errors:
    print("\n".join(errors))
    sys.exit(1)

concepts = [
    {
        "id": cid,
        "image": f"assets/concepts/{cid}.png",
        "words": {"da-DK": da, "en-US": en, "de-DE": de},
        "difficulty": diff,
        "tags": [tag],
    }
    for cid, da, en, de, diff, tag in C
]
doc = {
    "$comment": "SOURCE OF TRUTH for the binding concept catalog (spec/02-content-catalog.md, T-006): 80 concepts, tiered 24 easy (3-4 letters, difficulty 1) / 40 core (4-5, difficulty 4) / 16 long (5-7, difficulty 9); lengths hold in ALL three locales. Must stay content-identical with the inline CATALOG in src/index.src.html — tests/catalog.test.mjs enforces the sync and every curation rule (single token per locale, uppercase locale alphabet, no ß, one image per concept). Images land in T-012 via assets/_src/CONCEPT-IMAGE-PROMPT.md; scripts/validate-assets.mjs checks the 1:1 coverage then.",
    "concepts": concepts,
}
with open("catalog.json", "w", encoding="utf-8", newline="\n") as f:
    json.dump(doc, f, ensure_ascii=False, indent=2)
    f.write("\n")

def js(c):
    w = c["words"]
    pad = lambda s, n: ("'" + s + "',").ljust(n)
    return ("  { id: " + pad(c["id"], 11) + "image: " + pad(c["image"], 28)
            + "difficulty: " + str(c["difficulty"]) + ", tags: ['" + c["tags"][0] + "'],"
            + " words: { 'da-DK': " + pad(w["da-DK"], 10) + "'en-US': " + pad(w["en-US"], 10)
            + "'de-DE': " + pad(w["de-DE"], 10).rstrip().rstrip(",") + " } },")

print("const CATALOG = [")
for c in concepts:
    print(js(c))
print("];")
print(f"// counts: easy={counts[1]} core={counts[4]} long={counts[9]} total={len(concepts)}", file=sys.stderr)
