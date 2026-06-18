import json, pathlib
from collections import Counter
REPO = pathlib.Path("/sessions/gallant-upbeat-cray/mnt/bunnys-word-quest")
existing = json.loads((REPO/"catalog.json").read_text(encoding="utf-8"))
EX_IDS = {c["id"] for c in existing["concepts"]}
EX_WORDS = {loc:{c["words"][loc] for c in existing["concepts"]} for loc in ("da-DK","en-US","de-DE")}
DA=set("ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ"); EN=set("ABCDEFGHIJKLMNOPQRSTUVWXYZ"); DE=set("ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ")
ALPHA={"da-DK":DA,"en-US":EN,"de-DE":DE}
C=[
 ("elk","ELG","ELK","ELCH","animal","a friendly elk standing side-on, broad flat antlers, long legs, brown coat"),
 ("crow","KRAGE","CROW","KRÄHE","animal","a glossy black crow perched, side view, a sturdy beak"),
 ("worm","ORM","WORM","WURM","animal","a cute pink earthworm curving on the ground, friendly"),
 ("wasp","HVEPS","WASP","WESPE","animal","a small wasp with yellow-and-black stripes and clear wings, friendly"),
 ("otter","ODDER","OTTER","OTTER","animal","a cute brown otter sitting up holding its paws, whiskers"),
 ("bison","BISON","BISON","BISON","animal","a big brown bison with a shaggy mane and small horns, side view"),
 ("llama","LAMA","LLAMA","LAMA","animal","a fluffy llama standing, long neck, gentle face, side view"),
 ("puma","PUMA","PUMA","PUMA","animal","a sleek tan puma sitting, side view, calm"),
 ("lamb","LAM","LAMB","LAMM","animal","a small fluffy white lamb standing, gentle face"),
 ("calf","KALV","CALF","KALB","animal","a small brown-and-white calf standing, big eyes"),
 ("pony","PONY","PONY","PONY","animal","a small cute pony with a flowing mane, side view"),
 ("dragon","DRAGE","DRAGON","DRACHE","animal","a friendly green cartoon dragon with little wings, smiling, not scary"),
 ("leopard","LEOPARD","LEOPARD","LEOPARD","animal","a leopard sitting, golden coat with black rosette spots, side view"),
 ("stork","STORK","STORK","STORCH","animal","a white stork on long red legs, long beak"),
 ("eye","ØJE","EYE","AUGE","body","a single friendly cartoon eye, round with a blue iris and lashes"),
 ("hair","HÅR","HAIR","HAAR","body","a lock of wavy brown hair on its own"),
 ("knee","KNÆ","KNEE","KNIE","body","a single bent human leg showing the knee, skin-coloured, side view"),
 ("mouth","MUND","MOUTH","MUND","body","a single smiling mouth with lips and white teeth"),
 ("belly","MAVE","BELLY","BAUCH","body","a rounded cartoon tummy on its own, skin-coloured"),
 ("finger","FINGER","FINGER","FINGER","body","a single pointing index finger, skin-coloured"),
 ("thumb","TOMMEL","THUMB","DAUMEN","body","a single hand giving a thumbs-up, skin-coloured"),
 ("bean","BØNNE","BEAN","BOHNE","food","a few green bean pods together"),
 ("nut","NØD","NUT","NUSS","food","a single brown hazelnut with a shiny shell"),
 ("rice","RIS","RICE","REIS","food","a small white bowl piled with white rice"),
 ("donut","DONUT","DONUT","DONUT","food","a pink-glazed ring donut with colourful sprinkles"),
 ("salad","SALAT","SALAD","SALAT","food","a bowl of fresh green salad with leaves and a tomato"),
 ("olive","OLIVEN","OLIVE","OLIVE","food","a few green olives, one with a little stem"),
 ("sugar","SUKKER","SUGAR","ZUCKER","food","a small bowl of white sugar with a couple of sugar cubes"),
 ("waffle","VAFFEL","WAFFLE","WAFFEL","food","a golden square waffle with a pat of butter"),
 ("pasta","PASTA","PASTA","NUDELN","food","a small plate of spaghetti pasta, neatly twirled"),
 ("pumpkin","GRÆSKAR","PUMPKIN","KÜRBIS","food","a round orange pumpkin with a curly green stem"),
 ("rain","REGN","RAIN","REGEN","nature","a blue raincloud with several falling raindrops"),
 ("hill","BAKKE","HILL","HÜGEL","nature","a single rounded green grassy hill"),
 ("sea","HAV","SEA","MEER","nature","gentle blue sea waves with a little white foam"),
 ("moss","MOS","MOSS","MOOS","nature","a soft green clump of moss on a small stone"),
 ("bush","BUSK","BUSH","BUSCH","nature","a round leafy green bush"),
 ("palm","PALME","PALM","PALME","nature","a single tall palm tree with green fronds"),
 ("cactus","KAKTUS","CACTUS","KAKTUS","nature","a cute green cactus with two arms in a small pot, one tiny flower"),
 ("tulip","TULIPAN","TULIP","TULPE","nature","a single red tulip flower on a green stem with a leaf"),
 ("dune","KLIT","DUNE","DÜNE","nature","a smooth sand dune with a tuft of beach grass on top"),
 ("beach","STRAND","BEACH","STRAND","nature","a sandy beach with a little wave and a beach ball"),
 ("comet","KOMET","COMET","KOMET","space","a bright comet with a glowing tail"),
 ("storm","STORM","STORM","STURM","nature","a dark grey storm cloud with a yellow lightning bolt"),
 ("shop","BUTIK","SHOP","LADEN","place","a small cute shop front with an awning and a window"),
 ("igloo","IGLO","IGLOO","IGLU","place","a white dome igloo of snow blocks with an arched entrance"),
 ("cave","HULE","CAVE","HÖHLE","place","a dark rounded cave entrance in a grey rock"),
 ("church","KIRKE","CHURCH","KIRCHE","place","a small church building with a steeple and a cross on top"),
 ("window","VINDUE","WINDOW","FENSTER","place","a single house window with a frame and four panes"),
 ("broom","KOST","BROOM","BESEN","household","an upright broom with a wooden handle and straw bristles"),
 ("soap","SÆBE","SOAP","SEIFE","household","a bar of soap with a few bubbles"),
 ("shelf","HYLDE","SHELF","REGAL","household","a small wooden wall shelf with a couple of books on it"),
 ("chain","KÆDE","CHAIN","KETTE","object","a few linked metal chain links"),
 ("card","KORT","CARD","KARTE","object","a single playing card showing a red heart"),
 ("comb","KAM","COMB","KAMM","household","a simple blue hair comb with teeth"),
 ("can","DÅSE","CAN","DOSE","object","a shiny metal tin can with a plain label"),
 ("glue","LIM","GLUE","LEIM","object","a bottle of white glue with a cap"),
 ("rope","REB","ROPE","SEIL","object","a coiled brown rope"),
 ("saw","SAV","SAW","SÄGE","tool","a hand saw with a wooden handle and a toothed blade"),
 ("axe","ØKSE","AXE","AXT","tool","an axe with a wooden handle and a steel head"),
 ("mirror","SPEJL","MIRROR","SPIEGEL","household","an oval hand mirror with a handle and a reflective surface"),
 ("ladder","STIGE","LADDER","LEITER","tool","a simple wooden ladder leaning, several rungs"),
 ("bucket","SPAND","BUCKET","EIMER","object","a metal bucket with a handle"),
 ("spade","SPADE","SPADE","SPATEN","tool","a garden spade with a wooden handle and a metal blade"),
 ("chalk","KRIDT","CHALK","KREIDE","object","a single stick of white chalk"),
 ("torch","FAKKEL","TORCH","FACKEL","object","a flaming wooden torch held upright"),
 ("anchor","ANKER","ANCHOR","ANKER","object","a classic metal ship anchor"),
 ("globe","GLOBUS","GLOBE","GLOBUS","object","a small desk globe of the Earth on a stand"),
 ("camera","KAMERA","CAMERA","KAMERA","object","a cute retro camera with a big lens"),
 ("brush","BØRSTE","BRUSH","BÜRSTE","household","a scrubbing brush with bristles and a wooden back"),
 ("paper","PAPIR","PAPER","PAPIER","object","a single sheet of white paper with a folded corner"),
 ("block","KLODS","BLOCK","KLOTZ","toy","a single colourful wooden toy building block"),
 ("yarn","GARN","YARN","GARN","object","a soft ball of red yarn with a loose end"),
 ("pearl","PERLE","PEARL","PERLE","object","a single shiny white pearl with a soft highlight"),
 ("diamond","DIAMANT","DIAMOND","DIAMANT","object","a sparkling blue cut diamond gem"),
 ("tooth","TAND","TOOTH","ZAHN","body","a single white tooth with a soft shine, friendly"),
 ("bench","BÆNK","BENCH","BANK","object","a wooden park bench, side view"),
 ("fence","HEGN","FENCE","ZAUN","object","a short white picket fence section"),
 ("jet","JET","JET","JET","vehicle","a small sleek jet plane flying, side view"),
 ("canoe","KANO","CANOE","KANU","vehicle","a wooden canoe with a paddle resting across it"),
 ("sail","SEJL","SAIL","SEGEL","vehicle","a single white triangular sail on a small mast"),
 ("tractor","TRAKTOR","TRACTOR","TRAKTOR","vehicle","a friendly red farm tractor, side view, big rear wheels"),
 ("piano","KLAVER","PIANO","KLAVIER","music","a small upright piano, side-front view, black and white keys"),
 ("flute","FLØJTE","FLUTE","FLÖTE","music","a silver flute lying horizontal"),
 ("man","MAND","MAN","MANN","person","a friendly cartoon man standing, simple clothes, waving"),
 ("clown","KLOVN","CLOWN","CLOWN","person","a cheerful clown with a red nose and a colourful hat, friendly"),
 ("witch","HEKS","WITCH","HEXE","person","a friendly cartoon witch with a pointy hat and a broom, smiling, not scary"),
 ("giant","KÆMPE","GIANT","RIESE","person","a big friendly cartoon giant standing, gentle smile"),
 ("angel","ENGEL","ANGEL","ENGEL","person","a cute little angel with white wings and a golden halo"),
 ("gnome","NISSE","GNOME","GNOM","person","a cute garden gnome with a red pointy hat and a white beard"),
 ("elf","ALF","ELF","ELF","person","a cheerful little elf with pointy ears and a green hat"),
 ("prince","PRINS","PRINCE","PRINZ","person","a friendly young prince with a small crown and a cape"),
 ("knight","RIDDER","KNIGHT","RITTER","person","a friendly knight in shiny armour with a small shield, smiling"),
 ("pirate","PIRAT","PIRATE","PIRAT","person","a friendly cartoon pirate with a hat and an eye patch, smiling"),
 ("baker","BAGER","BAKER","BÄCKER","person","a smiling baker in a white hat holding a loaf of bread"),
 ("monster","MONSTER","MONSTER","MONSTER","person","a cute friendly fuzzy monster with big eyes, colourful, not scary"),
 ("nest","REDE","NEST","NEST","nature","a round twig bird nest with two small eggs"),
 ("gate","PORT","GATE","TOR","place","a simple garden gate, closed, side-on"),
 ("roof","TAG","ROOF","DACH","place","a single red-tiled house roof shape on its own"),
 ("bath","BAD","BATH","BAD","household","a white bathtub with a few bubbles"),
 ("drone","DRONE","DRONE","DROHNE","vehicle","a small quadcopter drone with four rotors, top-front view"),
 ("drum","TROMME","DRUM","TROMMEL","music","a small drum with a red rim, two drumsticks resting on top"),
 ("tower","TÅRN","TOWER","TURM","place","dup-guard should drop"),
]
def check(w,loc):
    if not w or w!=w.upper(): return "not-upper"
    if " " in w or "-" in w: return "multi-token"
    if "ß" in w: return "has-ß"
    bad=set(w)-ALPHA[loc]
    if bad: return "bad-letters:"+''.join(sorted(bad))
    return None
def tier(L):
    mn,mx=min(L),max(L)
    if 3<=mn and mx<=4: return ("easy",1)
    if 4<=mn and mx<=5: return ("core",4)
    if 5<=mn and mx<=7: return ("long",9)
    return (None,None)
EXCLUDE={"paint"}
ok=[]; dropped=[]; seen=set()
for cid,da,en,de,tags,prompt in C:
    words={"da-DK":da,"en-US":en,"de-DE":de}; r=[]
    if cid in EXCLUDE: r.append("excluded")
    if cid in EX_IDS: r.append("dup-id-existing")
    if cid in seen: r.append("dup-id-internal")
    for loc,w in words.items():
        e=check(w,loc)
        if e: r.append(loc+":"+e)
        if w in EX_WORDS[loc]: r.append(loc+":word-collides-existing("+w+")")
    t,diff=tier([len(da),len(en),len(de)])
    if t is None: r.append("no-tier(da%d en%d de%d)"%(len(da),len(en),len(de)))
    seen.add(cid)
    if r: dropped.append((cid,r))
    else: ok.append({"id":cid,"image":"assets/concepts/%s.png"%cid,"words":words,"difficulty":diff,"tags":[tags],"_p":prompt,"_t":t})
print("candidates",len(C),"passing",len(ok),"dropped",len(dropped))
print("tiers",dict(Counter(c["_t"] for c in ok)))
for cid,r in dropped: print("  DROP",cid,r)
assert len(ok)==100, "expected 100 got %d"%len(ok)
TO={"easy":0,"core":1,"long":2}; ok.sort(key=lambda c:(TO[c["_t"]],c["id"]))
cat=[{"id":c["id"],"image":c["image"],"words":c["words"],"difficulty":c["difficulty"],"tags":c["tags"]} for c in ok]
(REPO/"assets"/"_src"/"new-concepts-100.json").write_text(json.dumps({"$comment":"100 NEW concepts for T-030 (catalog expansion 80->180). Authored + length/tier/dup-verified. Merge into catalog.json concepts[] AND the inline CATALOG in src/index.src.html (keep catalog-sync green). Tiers by length in ALL three locales: easy 3-4 (difficulty 1), core 4-5 (difficulty 4), long 5-7 (difficulty 9).","concepts":cat},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
man=[{"id":c["id"],"file":c["image"],"type":"icon","size":"1024x1024","background":"transparent","prompt":c["_p"]} for c in ok]
(REPO/"assets"/"_src"/"new-concepts-100.manifest.json").write_text(json.dumps({"$comment":"Append into assets/_src/assets.json 'assets' when T-030 lands; generate via Codex per assets/_src/GENERATE-WITH-CODEX.md.","assets":man},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
bt={"easy":[],"core":[],"long":[]}
for c in ok: bt[c["_t"]].append(c)
L=["# 100 new concepts (T-030 catalog expansion 80 -> 180)","",
"Authored and **machine-verified** (`scripts/author-new-words.py`): each word is a single uppercase token in its locale alphabet, no ß, and all three locale lengths fall inside one tier. Companion machine files:","",
"- `assets/_src/new-concepts-100.json` — catalog entries to merge into `catalog.json` **and** the inline `CATALOG` (keep catalog-sync green).",
"- `assets/_src/new-concepts-100.manifest.json` — `assets/_src/assets.json` entries (image prompts) for the art track.","",
"Tiers: **easy** 3-4 letters (difficulty 1), **core** 4-5 (difficulty 4), **long** 5-7 (difficulty 9) — length holds in da-DK / en-US / de-DE.",""]
for t in ("easy","core","long"):
    L+=["## %s (%d)"%(t.capitalize(),len(bt[t])),"","| id | da-DK | en-US | de-DE |","|----|-------|-------|-------|"]
    for c in bt[t]:
        w=c["words"]; L.append("| %s | %s | %s | %s |"%(c["id"],w["da-DK"],w["en-US"],w["de-DE"]))
    L.append("")
(REPO/"docs"/"new-words-100.md").write_text("\n".join(L)+"\n",encoding="utf-8")
print("WROTE assets/_src/new-concepts-100.json, assets/_src/new-concepts-100.manifest.json, docs/new-words-100.md")
print("final tiers", {t:len(bt[t]) for t in bt})
