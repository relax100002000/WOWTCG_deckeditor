#!/usr/bin/env python3
"""
WoW TCG card data builder: cardcarp-wow (YAML) -> js/card_info.js

  git clone --depth 1 https://github.com/yeahben/cardcarp-wow.git
  pip install pyyaml
  python tools/build_card_info.py <path to cardcarp-wow>
"""
import sys, os, re, glob, json, datetime
import yaml

SRC = sys.argv[1] if len(sys.argv) > 1 else "cardcarp-wow"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "js", "card_info.js")
Loader = getattr(yaml, "CSafeLoader", yaml.SafeLoader)


def load(pattern):
    res = {}
    for f in glob.glob(os.path.join(SRC, "data", pattern), recursive=True):
        with open(f, encoding="utf-8") as fp:
            res[os.path.relpath(f, os.path.join(SRC, "data")).replace("\\", "/")] = yaml.load(fp, Loader)
    return res


# 主要系列代碼 (其餘系列自動取字首)
CODES = {
    "Heroes of Azeroth": "HOA", "Through the Dark Portal": "TDP", "Fires of Outland": "FOO",
    "March of the Legion": "MOL", "Servants of the Betrayer": "SOB", "The Hunt for Illidan": "HFI",
    "Drums of War": "DOW", "Blood of Gladiators": "BOG", "Fields of Honor": "FOH",
    "Scourgewar": "SW", "Wrathgate": "WG", "Icecrown": "ICE",
    "Worldbreaker": "WB", "War of the Elements": "WOE", "Twilight of the Dragons": "TOD",
    "Throne of the Tides": "TOT", "Crown of the Heavens": "COH", "Tomb of the Forgotten": "TOF",
    "Timewalkers": "TW", "War of the Ancients": "WOA", "Betrayal of the Guardian": "BTG", "Reign of Fire": "ROF",
    "Onyxia's Lair Treasure": "ONYT", "Molten Core Treasure": "MCT", "Magtheridon's Lair Treasure": "MAGT",
    "Black Temple Treasure": "BTT", "Black Temple Raid": "BTR", "Naxxramas Treasure": "NAXT",
    "Assault on Icecrown Citadel Treasure": "ICCT", "Dungeon Treasure": "DGNT",
    "Battle of the Aspects Treasure": "BOAT", "Caverns of Time Treasure": "COTT",
    "Class Starter (2010)": "CS10", "Death Knight Starter": "DKS", "Class Starter Promo (2011)": "CSP11",
    "Champion Promotional": "CHP", "Jaina": "CJAI", "Hogger": "CHOG", "Sylvanas": "CSYL",
    "Murkdeep": "CMUR", "Elderlimb": "CELD",
}


CLASS_CODE = {"Death Knight": "DK", "Druid": "DRU", "Hunter": "HUN", "Mage": "MAG", "Paladin": "PAL",
              "Priest": "PRI", "Rogue": "ROG", "Shaman": "SHA", "Warlock": "WLK", "Warrior": "WAR"}


def auto_code(name):
    m = re.match(r"(.+?) (Badges of Justice|Crafting|Holiday Promotional|Promotional|Starter)$", name)
    if m:
        base = {"Azeroth": "AZ", "Aftermath": "AF"}.get(m.group(1)) or CODES.get(m.group(1))
        if base:
            return base + {"B": "BJ", "C": "CR", "H": "HP", "P": "PR", "S": "ST"}[m.group(2)[0]]
    y = re.search(r"\((\d{4})\)", name)
    base = re.sub(r"\(.*?\)", "", name).replace("'", "")
    words = [w for w in re.split(r"[^A-Za-z]+", base) if w and w.lower() not in ("of", "the", "and")]
    m = re.match(r"(Alliance|Horde) (.+?) *$", base)
    if m:
        return m.group(1)[0] + CLASS_CODE[m.group(2)] + y.group(1)[2:]
    return "".join(w[0] for w in words).upper() + (y.group(1)[2:] if y else "")


SET_GROUP = {"Standard": "擴充系列", "Raid": "Raid／Dungeon Treasure", "Dungeon": "Raid／Dungeon Treasure",
             "Starter": "起始牌組", "Craft": "Crafting／Badge", "Badge": "Crafting／Badge", "Promo": "Promo"}
GROUP_ORDER = ["擴充系列", "Raid／Dungeon Treasure", "起始牌組", "Crafting／Badge", "Promo"]
RACES = ["Night Elf", "Blood Elf", "Human", "Dwarf", "Gnome", "Draenei", "Worgen", "Orc", "Undead", "Tauren", "Troll", "Goblin"]

bps = {os.path.basename(f)[:-4]: v for f, v in load("blueprint/**/*.yml").items()}
cards = load("card/**/*.yml")
sets = {v["name"]: v for v in load("set/**/*.yml").values()}
formats = {os.path.basename(f)[:-4]: v for f, v in load("format/*.yml").items()}


def scope(c):
    return bps[c["blueprint"]].get("scope") or sets[c["set"]]["scope"]


# 版本 (printing): 只收構築用系列、不收 Token
prints = {}
used_sets = {}
for f, c in cards.items():
    b = bps[c["blueprint"]]
    if scope(c) != "Constructed" or "Token" in (b["category"] or ["Token"]):
        continue
    d = f[len("card/"):-len(".yml")]
    folder, slug = d.rsplit("/", 1)
    used_sets.setdefault(c["set"], folder)
    assert used_sets[c["set"]] == folder, c["set"]
    prints.setdefault(c["blueprint"], []).append((sets[c["set"]]["date"], sets[c["set"]]["type"] != "Standard", c["set"], c["index"], slug, c))

codes = {}
for s in sorted(used_sets, key=lambda s: (sets[s]["date"], sets[s]["type"] != "Standard", s)):
    code = CODES.get(s) or auto_code(s)
    assert code[0].isalpha() and code not in codes.values(), (s, code)
    codes[s] = code

flip_dirs = 0


def csv(x):
    return ",".join(x or [])


def need_of(text):
    """'X or Y Hero Required' -> 'X,Y' """
    m = re.match(r"^(.+?) Hero Required", text)
    if not m:
        return None
    t = m.group(1).replace("{", "").replace("}", "")
    return ",".join(p.strip().title() for p in re.split(r",\s*or |,\s*| or ", t) if p.strip())


def requirement(b):
    req = []
    talent_card = "Talent" in (b.get("subtype") or [])
    spec = None
    for r in b["rule"] or []:
        t = r["text"]
        if t.startswith("Deckbuilding"):
            continue
        m = re.match(r"^([A-Z][A-Za-z ]+?) Talent\b", t)
        if m and "Hero" not in b["category"]:
            spec = m.group(1)
        m = re.match(r"^([A-Z][A-Za-z ]+?) Reputation\b", t)
        if m:
            req.append("R:" + m.group(1))
        n = need_of(t)
        if n and "Hero" not in b["category"]:
            req.append("N:" + n)
    if talent_card and not spec:
        spec = (b.get("talent") or [""])[0]
    if spec:
        req.append("T:" + spec)
    return "|".join(req)


def icon_class(b):
    """職業「圖示」(構築限制)；盟友與 Master Hero 類別列上的職業不算"""
    cat, lim = b["category"], [l["name"] for l in (b.get("limit") or [])]
    sub = b.get("subtype") or []
    if not b.get("class"):
        return ""
    if cat == ["Hero"]:
        return ""
    if cat == ["Master Hero"]:
        return csv(b["class"]) if "Talent" in sub else ""
    if cat == ["Ally"]:
        ok = "Pet" in lim or "Mount" in lim or "Apparition" in sub or "Shadowfiend" in sub
        return csv(b["class"]) if ok else ""
    return csv(b["class"])


def text_of(b, pos):
    out = []
    for r in b["rule"] or []:
        p = r.get("position") or "Front"
        if p == pos:
            out.append(re.sub(r"\s*\n\s*", " ", str(r["text"]).strip()))
    return "<br>".join(out)


rows, alt, bp_id = [], {}, {}
for bid, plist in prints.items():
    plist.sort(key=lambda p: p[:4])
    b = bps[bid]
    first = plist[0]
    cid = codes[first[2]] + "-" + first[3]
    assert cid not in alt, cid
    bp_id[bid] = cid
    alt[cid] = [[codes[p[2]] + "-" + p[3], p[5]["rarity"] or "", p[4], 1 if "Flip" in (p[5]["variation"] or []) else 0] for p in plist]
    cost = b.get("cost")
    num = lambda k: "" if b.get(k) is None else str(b[k])
    lim = ", ".join(l["name"] + (" (%d)" % l["count"] if l.get("count") else "") for l in (b.get("limit") or []))
    rows.append([
        cid, b["name"], "/".join(b["category"]), b.get("type") or "", csv(b.get("subtype")),
        b.get("faction") or "", b.get("race") or "", csv(b.get("class")), icon_class(b), csv(b.get("talent")), csv(b.get("profession")),
        "" if cost is None else str(cost), num("damage"), b.get("combat") or "", num("health"), num("defense"), num("strike"), num("capture"),
        1 if b.get("instant") else 0, lim, first[5]["rarity"] or "", requirement(b), text_of(b, "Front"), text_of(b, "Reverse"),
    ])

order = {c: i for i, c in enumerate(codes.values())}
key = lambda r: (order[r[0].rsplit("-", 1)[0]], r[0])
rows.sort(key=key)

set_rows = [[codes[s], s, used_sets[s], sets[s]["date"], SET_GROUP[sets[s]["type"]]] for s in codes]
set_rows.sort(key=lambda r: (GROUP_ORDER.index(r[4]), r[3], r[0]))


def bans(fmt):
    res = []
    for x in formats[fmt]["blueprint_ban"] or []:
        assert x in bp_id, (fmt, x)
        res.append(bp_id[x])
    return sorted(res)


EXTRA = """
// CardCarp 沒有圖的版本改用 Warcraft Wiki 的掃描圖: 版本卡號 → 檔名
const IMG_FIX_BASE = "https://warcraft.wiki.gg/images/";
const IMG_FIX = {"BEP10-001":"Lord_of_Icecrown_TCG_Card.png","WOE-189":"War_Party_Hitching_Post_TCG_Loot_Card.png"};
// 卡面印的卡名與原卡不同的版本
const ART_NAME = {"BEP10-001":"Lord of Icecrown"};
"""

J = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
cols = "ID NAME TYPE PREFIX SUBTYPE FACTION RACE CLASS ICON TALENT PROF COST ATK DTYPE HP DEF STRIKE CAPTURE INSTANT LIMIT RARITY REQ TEXT BACK".split()
assert len(cols) == len(rows[0])
note = {
    "ID": "卡號 (系列代碼-編號，最早的版本)", "PREFIX": "Monster / Scourge / Arena ...", "CLASS": "職業 (含盟友類別列的職業)",
    "ICON": "職業圖示 = 構築限制", "REQ": "T:天賦 R:聲望 N:X Hero Required", "BACK": "背面效果 (英雄)",
}
with open(OUT, "w", encoding="utf-8", newline="\n") as fp:
    fp.write("/*\n\tWorld of Warcraft TCG card data\n\tsource: https://github.com/yeahben/cardcarp-wow (MIT-0)\n")
    fp.write("\tbuilt: %s (%d cards / %d printings; 構築用卡片，不含 Token 與 Raid boss 用卡)\n" % (datetime.date.today(), len(rows), sum(map(len, alt.values()))))
    fp.write("\tregenerate: python tools/build_card_info.py <cardcarp-wow>\n*/\n\n")
    for i, c in enumerate(cols):
        fp.write("const %s = %d;%s\n" % (c, i, "\t// " + note[c] if c in note else ""))
    fp.write('\nconst IMG_BASE = "https://storage.cardcarp.com/game/wow/card/";\n\n')
    fp.write("// [代碼, 系列名, 圖片資料夾, 發售年月, 分類]\nconst SET_LIST = [\n" + ",\n".join("\t" + J(r) for r in set_rows) + "\n];\n\n")
    fp.write("// 禁卡 (cardcarp-wow data/format)\nconst BAN_CLASSIC = " + J(bans("classic")) + ";\nconst BAN_CONTEMPORARY = " + J(bans("contemporary")) + ";\n\n")
    fp.write("const cardData = [\n" + ",\n".join("\t" + J(r) for r in rows) + "\n];\n\n")
    fp.write("// 各版本: ALT_ART[卡號] = [[版本卡號, 稀有度, 圖檔名, 有背面圖], ...] 依發售順\nconst ALT_ART = {\n" + ",\n".join(J(r[0]) + ":" + J(alt[r[0]]) for r in rows) + "\n};\n")
    fp.write(EXTRA)
print(len(rows), "cards", sum(map(len, alt.values())), "printings", len(set_rows), "sets")
if "--decks" in sys.argv:   # 測試用: 官方預組
    pid = {}
    for bid, pl in prints.items():
        for p in pl:
            pid[re.sub(r"[^a-z0-9]+", "-", re.sub(r"['’]", "", p[2]).lower()).strip("-") + "-" + p[3]] = codes[p[2]] + "-" + p[3]
    out = {}
    for f, d in load("deck/**/*.yml").items():
        if d["category"] in ("Starter", "Champion"):
            out[f] = {z: [[pid.get(k, "?" + k), n] for k, n in v.items()] for z, v in d["list"].items() if v}
    json.dump(out, open("/home/claude/decks.json", "w"))
