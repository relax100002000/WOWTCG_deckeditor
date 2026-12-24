/*
	index.html 與 search/index.html 共用：常數、卡片索引、卡圖、構築規則、Deck Code 解析
	(先載入 card_info.js 再載入本檔)
*/

const MAIN_MIN = 60;
const SIDE_MAX = 10;
const SAME_NAME_MAX = 4;
const TYPE_LIST = ["Hero", "Master Hero", "Ally", "Ability", "Equipment", "Quest", "Location"];
const ZH = {
	"Hero": "英雄", "Master Hero": "大師英雄", "Ally": "盟友", "Ability": "技能", "Equipment": "裝備", "Quest": "任務", "Location": "地點",
	"Alliance": "聯盟", "Horde": "部落",
	"Death Knight": "死亡騎士", "Druid": "德魯伊", "Hunter": "獵人", "Mage": "法師", "Paladin": "聖騎士",
	"Priest": "牧師", "Rogue": "盜賊", "Shaman": "薩滿", "Warlock": "術士", "Warrior": "戰士",
	"Human": "人類", "Dwarf": "矮人", "Night Elf": "夜精靈", "Gnome": "地精", "Draenei": "德萊尼", "Worgen": "狼人",
	"Orc": "獸人", "Undead": "不死族", "Tauren": "牛頭人", "Troll": "食人妖", "Blood Elf": "血精靈", "Goblin": "哥布林", "High Elf": "高等精靈",
	"Common": "普通", "Uncommon": "非普通", "Rare": "稀有", "Epic": "史詩",
	"Melee": "近戰", "Ranged": "遠程", "Arcane": "秘法", "Fire": "火焰", "Frost": "冰霜", "Holy": "神聖", "Nature": "自然", "Shadow": "暗影"
};
const CLASS_LIST = ["Death Knight", "Druid", "Hunter", "Mage", "Paladin", "Priest", "Rogue", "Shaman", "Warlock", "Warrior"];
const CLASS_HEX = {
	"Death Knight": "#c41e3a", "Druid": "#ff7c0a", "Hunter": "#8bbf5a", "Mage": "#3fc7eb", "Paladin": "#f48cba",
	"Priest": "#c8c8c8", "Rogue": "#e6d850", "Shaman": "#0070dd", "Warlock": "#8788ee", "Warrior": "#c69b6d"
};
const RACE_LIST = ["Human", "Dwarf", "Night Elf", "Gnome", "Draenei", "Worgen", "Orc", "Undead", "Tauren", "Troll", "Blood Elf", "Goblin"];
const DTYPE_LIST = ["Melee", "Ranged", "Arcane", "Fire", "Frost", "Holy", "Nature", "Shadow"];
const DTYPE_HEX = { "Melee": "#8d6e63", "Ranged": "#6d8b3a", "Arcane": "#7b5fd0", "Fire": "#d9482b", "Frost": "#3a8fd0", "Holy": "#c9a227", "Nature": "#3d9a4a", "Shadow": "#5e3a7d" };
const RARITY_LIST = ["Common", "Uncommon", "Rare", "Epic"];
const TYPE_HEX = { "Hero": "#b8860b", "Master Hero": "#c77400", "Ally": "#5b7a3a", "Ability": "#3a5f9a", "Equipment": "#7a5a3a", "Quest": "#9a7f2a", "Location": "#3a7f7a" };

var cardById = {};		// 卡號 → cardData 列
var cardByName = {};	// 小寫卡名 → [列]
var artToId = {};		// 版本卡號 → 卡號
var artByUpper = {};	// 大寫版本卡號 → 版本卡號 (TW-030a 這類帶小寫字尾)
var setByCode = {};
const ART = 24;	// 牌組列才有：所選版本的卡號

(function() {
	SET_LIST.forEach(function(x) { setByCode[x[0]] = x; });
	cardData.forEach(function(c) {
		cardById[c[ID]] = c;
		var n = nameKey(c[NAME]);
		(cardByName[n] = cardByName[n] || []).push(c);
		ALT_ART[c[ID]].forEach(function(v) { artToId[v[0]] = c[ID]; artByUpper[v[0].toUpperCase()] = v[0]; });
	});
	for(var p in ART_NAME) { var k = nameKey(ART_NAME[p]); if(!cardByName[k]) cardByName[k] = [cardById[artToId[p]]]; }
})();

function escapeHtml(s)
{
	return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function nameKey(s) { return String(s).toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, "\"").replace(/\s+/g, " ").trim(); }
function csvList(s) { return s ? s.split(",") : []; }
function zhLabel(s) { return ZH[s] ? ZH[s] + " " + s : s; }
function isHero(c) { return c[TYPE] == "Hero"; }
function hasType(c, t) { return c[TYPE].split("/").indexOf(t) != -1; }
function mainType(c) { return c[TYPE].split("/")[0]; }
function isUnlimited(c) { return csvList(c[LIMIT]).indexOf("Unlimited") != -1; }
function limitNames(c) { return csvList(c[LIMIT]).map(function(x) { return x.trim().replace(/ \(\d+\)$/, ""); }); }

function setLabel(code)
{
	var s = setByCode[code];
	return s ? "[" + code + "] " + s[1] : code;
}
function setOf(pid) { return pid.slice(0, pid.lastIndexOf("-")); }

/* ========================================================= */
/*  Card image (text placeholder when the image cannot load)  */
/* ========================================================= */

var placeholderCache = {};
var failedSrc = {};
var srcCard = {};	// 圖片網址 → 卡 (讀取失敗時做文字卡用)

function artRow(card)
{
	var pid = deckCardId(card), v = ALT_ART[card[ID]];
	for(var i = 0; i < v.length; i++) if(v[i][0] == pid) return v[i];
	return v[0];
}

// kind: "-thumb" (480x670) / "" (745x1040) / "-flip" (背面)
function artUrl(art, kind)
{
	var fix = IMG_FIX[art[0]];
	if(fix && kind != "-flip") return IMG_FIX_BASE + (kind == "-thumb" ? "thumb/" + fix + "/344px-" + fix : fix);
	return IMG_BASE + setByCode[setOf(art[0])][2] + "/" + art[2] + kind + ".avif";
}

// 是卡圖網址 (不是文字卡或本機圖)
function isCardImg(src) { return src.indexOf(IMG_BASE) == 0 || src.indexOf(IMG_FIX_BASE) == 0; }

function artName(card, pid) { return ART_NAME[pid || artRow(card)[0]] || card[NAME]; }

function cardImgSrc(card, kind)
{
	if(!card) return "img/empty.jpg";
	var src = artUrl(artRow(card), kind === undefined ? "-thumb" : kind);
	srcCard[src] = card;
	return failedSrc[src] ? makePlaceholder(card) : src;
}

document.addEventListener('error', function(e) {
	var img = e.target;
	if(!img || img.tagName !== 'IMG') return;
	var src = img.getAttribute('src') || "";
	if(!isCardImg(src)) return;
	failedSrc[src] = true;
	if(srcCard[src]) img.setAttribute('src', makePlaceholder(srcCard[src]));
}, true);

function wrapText(s, max)
{
	var lines = [""];
	String(s).split(" ").forEach(function(w) {
		var l = lines[lines.length - 1];
		if(l && (l + " " + w).length > max) lines.push(w);
		else lines[lines.length - 1] = l ? l + " " + w : w;
	});
	return lines;
}

function makePlaceholder(card)
{
	if(placeholderCache[card[ID]]) return placeholderCache[card[ID]];
	var bg = TYPE_HEX[mainType(card)] || "#666";
	var stat = [card[FACTION], card[RACE], card[CLASS].split(",").length > 2 ? "" : card[CLASS].replace(/,/g, "/")].filter(function(s) { return s; }).join(" ");
	var stat2 = [card[COST] !== "" ? "COST " + card[COST] : "", card[ATK] !== "" ? "ATK " + card[ATK] : "", card[HP] !== "" ? "HP " + card[HP] : "", card[DEF] !== "" ? "DEF " + card[DEF] : ""].filter(function(s) { return s; }).join(" / ");
	var t = function(y, fs, fill, s) { return "<text x='286' y='" + y + "' font-size='" + fs + "' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='" + fill + "'>" + escapeHtml(s) + "</text>"; };
	var name = wrapText(card[NAME], 16);
	var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='573' height='800' viewBox='0 0 573 800'>" +
		"<rect width='573' height='800' rx='30' fill='#111'/>" +
		"<rect x='18' y='18' width='537' height='764' rx='22' fill='" + bg + "'/>" +
		"<rect x='40' y='130' width='493' height='420' rx='14' fill='#fff' opacity='0.88'/>" +
		t(90, 40, "#fff", card[ID]);
	name.forEach(function(l, i) { svg += t(340 + (i - (name.length - 1) / 2) * 60, 50, "#222", l); });
	svg += t(630, 38, "#fff", card[TYPE]) + t(685, 32, "#fff", stat) + t(740, 34, "#fff", stat2) + "</svg>";
	return placeholderCache[card[ID]] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/* ========================================================= */
/*  構築規則 (CR 100.2)                                        */
/* ========================================================= */

function reqOf(c, kind)
{
	var p = c[REQ] ? c[REQ].split("|") : [];
	for(var i = 0; i < p.length; i++) if(p[i].charAt(0) == kind) return p[i].slice(2);
	return "";
}

function intersects(a, b)
{
	for(var i = 0; i < a.length; i++) if(b.indexOf(a[i]) != -1) return true;
	return false;
}

function isTraitor(h) { return csvList(h[SUBTYPE]).indexOf("Traitor") != -1; }

function heroTraits(h)
{
	return [h[FACTION], h[RACE], h[PREFIX], isTraitor(h) ? "Traitor" : "Loyal"]
		.concat(csvList(h[CLASS]), csvList(h[TALENT]), csvList(h[PROF])).filter(function(x) { return x; });
}

/* 有「Deckbuilding:」的英雄。回傳 null = 照一般規則；
 * {ban:[...]} = 一般規則再加排除；{allow: fn} = 只能放 fn 為 true 的卡 */
var deckbuildCache = {};
function deckbuildRule(h)
{
	if(deckbuildCache[h[ID]] !== undefined) return deckbuildCache[h[ID]];
	var m = (h[TEXT] + "<br>" + h[BACK]).match(/Deckbuilding: ([^<]*)/);
	return deckbuildCache[h[ID]] = m ? parseDeckbuild(h, m[1]) : null;
}

function titleCase(s) { return s.replace(/\b[a-z]/g, function(x) { return x.toUpperCase(); }); }

function parseDeckbuild(h, t)
{
	var m;
	var neutral = function(c) { return !c[FACTION] && !c[ICON]; };
	var scourge = function(c) { return c[PREFIX] == "Scourge"; };
	var plain = function(c) { return !c[REQ]; };

	if(/^You can't put/.test(t))
	{
		var ban = [];
		if(/\{horde\}/.test(t)) ban.push("faction");
		if(/class cards/.test(t)) ban.push("class");
		if(/Talent cards/.test(t)) ban.push("talent");
		return {ban: ban};
	}
	// either {alliance} or {horde} cards, {class} cards, {class} X Talents, neutral cards, and Scourge / Argent Crusade cards
	if((m = t.match(/either \{alliance\} or \{horde\} cards, \{([a-z ]+)\} cards, \{[a-z ]+\} ([A-Za-z ]+) Talents, neutral cards, and (Scourge|Argent Crusade) cards/)))
	{
		var cls = titleCase(m[1]), spec = m[2], extra = m[3];
		return {allow: function(c) {
			if(extra == "Scourge" && scourge(c)) return true;
			if(c[ICON] && csvList(c[ICON]).indexOf(cls) == -1) return false;
			return c[REQ].split("|").every(function(r) { return !r || r == "T:" + spec || (extra == "Argent Crusade" && r == "R:Argent Crusade"); });
		}};
	}
	// {class} abilities (and Pets), {class} equipment, allies with ally type Death Knight, neutral quests and locations, and Scourge cards
	if((m = t.match(/only include \{([a-z ]+)\} abilities( and Pets)?, \{([a-z ]+)\} equipment, allies with ally type Death Knight/)))
	{
		var ab = titleCase(m[1]), pets = !!m[2], eq = titleCase(m[3]);
		return {allow: function(c) {
			if(scourge(c)) return true;
			if(!plain(c)) return false;
			if(hasType(c, "Ability") && csvList(c[ICON]).indexOf(ab) != -1) return true;
			if(hasType(c, "Equipment") && csvList(c[ICON]).indexOf(eq) != -1) return true;
			if(pets && limitNames(c).indexOf("Pet") != -1 && csvList(c[ICON]).indexOf(ab) != -1) return true;
			if(c[TYPE] == "Ally" && !c[ICON] && csvList(c[CLASS]).indexOf("Death Knight") != -1) return true;
			return (hasType(c, "Quest") || hasType(c, "Location")) && neutral(c);
		}};
	}
	var quest = function(c) { return hasType(c, "Quest") && neutral(c) && plain(c); };
	if(/any Melee weapons/.test(t)) return {allow: function(c) { return quest(c) || (plain(c) && csvList(c[SUBTYPE]).indexOf("Weapon") != -1 && c[DTYPE] == "Melee"); }};
	if(/any Traitor cards/.test(t)) return {allow: function(c) {
		return quest(c) || reqOf(c, "N") == "Traitor" || csvList(c[SUBTYPE]).indexOf("Traitor") != -1 ||
			(plain(c) && c[TYPE] == "Ally" && csvList(c[SUBTYPE]).indexOf("Demon") != -1);
	}};
	if(/deal fire damage/.test(t)) return {allow: function(c) {
		return quest(c) || (plain(c) && ((hasType(c, "Ability") && /(fire|\{fire\}) damage/i.test(c[TEXT])) || (c[TYPE] == "Ally" && c[DTYPE] == "Fire")));
	}};
	if(/ally type Warlock/.test(t)) return {allow: function(c) {
		return quest(c) || (plain(c) && ((hasType(c, "Ability") && csvList(c[ICON]).indexOf("Warlock") != -1) || (c[TYPE] == "Ally" && csvList(c[CLASS]).indexOf("Warlock") != -1)));
	}};
	return null;
}

// 不能放進該英雄牌組的理由；可以放回傳 ""
function illegalReason(c, h)
{
	if(!h || isHero(c)) return "";
	var rule = deckbuildRule(h);
	if(rule && rule.allow) return rule.allow(c) ? "" : "不符合 " + h[NAME] + " 的 Deckbuilding 限制";
	if(rule)
	{
		if(rule.ban.indexOf("faction") != -1 && c[FACTION]) return "此英雄不能放陣營卡";
		if(rule.ban.indexOf("class") != -1 && c[ICON]) return "此英雄不能放職業卡";
		if(rule.ban.indexOf("talent") != -1 && reqOf(c, "T")) return "此英雄不能放 Talent 卡";
	}
	if(c[FACTION] && c[FACTION] != h[FACTION]) return "陣營不符（" + c[FACTION] + "）";
	if(c[ICON] && !intersects(csvList(c[ICON]), csvList(h[CLASS]))) return "職業不符（" + c[ICON].replace(/,/g, "／") + "）";
	var need = reqOf(c, "N");
	if(need && !intersects(csvList(need), heroTraits(h))) return "需要 " + need.replace(/,/g, "／") + " Hero";
	var spec = reqOf(c, "T");
	if(spec)
	{
		if(isTraitor(h)) return "Traitor 英雄不能放 Talent 卡";
		if(h[TALENT] && csvList(h[TALENT]).indexOf(spec) == -1) return "天賦不符（" + spec + "）";
	}
	return "";
}

function valuesOf(cards, kind)
{
	var res = [];
	cards.forEach(function(c) { var v = reqOf(c, kind); if(v && res.indexOf(v) == -1) res.push(v); });
	return res;
}

function factionsOf(cards)
{
	var res = [];
	cards.forEach(function(c) { if(c[FACTION] && res.indexOf(c[FACTION]) == -1) res.push(c[FACTION]); });
	return res;
}

function deckContext(hero, main, side)
{
	var all = main.concat(side);
	return { hero: hero || null, specs: valuesOf(all, "T"), reps: valuesOf(all, "R"), factions: factionsOf(all) };
}

// 「只顯示目前牌組可用的卡」: 英雄限制＋牌組已選的天賦／聲望
function usableInDeck(c, ctx)
{
	if(illegalReason(c, ctx.hero)) return false;
	var spec = reqOf(c, "T"), rep = reqOf(c, "R");
	if(spec && ctx.specs.length && ctx.specs.indexOf(spec) == -1) return false;
	if(rep && ctx.reps.length && ctx.reps.indexOf(rep) == -1) return false;
	// 可選任一陣營的英雄：牌組已放其中一方時只留同一方
	if(c[FACTION] && ctx.hero && !ctx.hero[FACTION] && ctx.factions.length && ctx.factions.indexOf(c[FACTION]) == -1) return false;
	return true;
}

function isBanned(c) { return BAN_CLASSIC.indexOf(c[ID]) != -1; }

/* ========================================================= */
/*  Sort helpers                                              */
/* ========================================================= */

const DECK_TYPE_ORDER = ["Hero", "Master Hero", "Ally", "Ability", "Equipment", "Location", "Quest"];
function typeIdx(c) { return DECK_TYPE_ORDER.indexOf(mainType(c)); }
function costNum(c) { return c[COST] === "" ? 99 : (parseInt(c[COST], 10) || 0); }
function numOf(c, col) { return c[col] === "" ? -1 : (parseInt(c[col], 10) || 0); }
function cmpText(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }
function cmpDeck(a, b)
{
	return typeIdx(a) - typeIdx(b) || costNum(a) - costNum(b) || cmpText(a[NAME], b[NAME]) || cmpText(a[ID], b[ID]) || cmpText(deckCardId(a), deckCardId(b));
}

function countByName(name, main, side)
{
	return main.concat(side).filter(function(c) { return c[NAME] == name; }).length;
}

// 加不進去的理由 (只擋張數)；可以加回傳 ""
function limitReason(c, zone, hero, main, side)
{
	if(isHero(c)) return hero ? "英雄只能 1 張，請先移出目前的英雄（" + hero[NAME] + "）" : "";
	if(zone == "side" && side.length >= SIDE_MAX) return "備牌最多 " + SIDE_MAX + " 張";
	if(!isUnlimited(c) && countByName(c[NAME], main, side) >= SAME_NAME_MAX) return "同名卡最多 " + SAME_NAME_MAX + " 張（主牌組＋備牌）";
	return "";
}

function deckWarnings(h, main, side)
{
	var w = [], all = main.concat(side);
	var bad = h ? all.filter(function(c) { return illegalReason(c, h); }).length : 0;
	if(all.length && !h) w.push("尚未選擇英雄");
	if(bad) w.push("英雄不能使用的卡 " + bad + " 張（橘色虛線框）");
	var ban = (h ? [h] : []).concat(all).filter(isBanned).length;
	if(ban) w.push("Classic 禁止卡 " + ban + " 張（紅色實線框）");
	var specs = valuesOf(all, "T");
	if(specs.length > 1) w.push("Talent 只能選一系：" + specs.join("、"));
	var reps = valuesOf(all, "R");
	if(reps.length > 1) w.push("Reputation 只能選一種：" + reps.join("、"));
	if(h && !h[FACTION] && factionsOf(all).length > 1) w.push("聯盟與部落的卡不能混用");
	if(side.length && side.length != SIDE_MAX) w.push("備牌須剛好 " + SIDE_MAX + " 張（或不使用）");
	return w;
}

const TOKEN_HEX = {
	"alliance": "#1f4fa3", "horde": "#a31515", "health": "#b71c1c", "def": "#546e7a", "strike": "#6d4c41", "basic": "#757575", "instant": "#b8860b"
};

function tokenHtml(t)
{
	if(/^(\d+|x)$/i.test(t)) return "<i class='tk tk-cost'>" + t.toUpperCase() + "</i>";
	if(t == "activate") return "<i class='tk' style='background:#444' title='activate'>⤵</i>";
	var name = titleCase(t);
	var hex = TOKEN_HEX[t] || CLASS_HEX[name] || DTYPE_HEX[name] || "#666";
	var label = { "health": "HP", "def": "DEF", "strike": "Strike" }[t] || (ZH[name] || name);
	return "<i class='tk' style='background:" + hex + "' title='" + escapeHtml(name) + "'>" + escapeHtml(label) + "</i>";
}

function formatText(t)
{
	// t uses <br>; escape everything else
	return t.split("<br>").map(function(line) {
		var s = escapeHtml(line);
		s = s.replace(/^((?:\{[a-z ]+\}|[A-Za-z ,]|&#39;)+? (?:Talent|Reputation|Hero Required))(?=$|[ .,])/, "<b style='color:#c2185b'>$1</b>");
		s = s.replace(/^(Deckbuilding|Ongoing|Once per game|On your turn|Reward):/, "<b>$1</b>:");
		return s.replace(/\{([^}]+)\}/g, function(m, k) { return tokenHtml(k); });
	}).join("<br>");
}

/* ========================================================= */
/*  Deck Code                                                 */
/* ========================================================= */

/* 支援兩種格式:
 *   main,HOA-185,HOA-185,...          (本站 Deck Code)
 *   Main: / 4 Galway Steamwhistle     (文字牌表) */
function parseCode(text)
{
	var r = { hero: [], main: [], side: [], unknown: [] }, zone = "main";
	var put = function(c, n) {
		for(; n > 0; n--) r[isHero(c) ? "hero" : zone].push(c);
	};
	String(text || "").replace(/\r/g, "").split("\n").forEach(function(line) {
		line = line.trim();
		if(!line) return;
		var m = line.match(/^(hero|main|side)\b[^,:]*(?:[,:]|$)/i);
		if(m)
		{
			zone = m[1].toLowerCase() == "side" ? "side" : "main";
			var heroLine = m[1].toLowerCase() == "hero";
			line = line.slice(m[0].length).trim();
			if(!line) { if(heroLine) zone = "hero"; return; }
			// "Hero: Hogger"
			if(heroLine && !cardFromCode(line.split(",")[0].trim()))
			{
				var hc = cardFromName(line.replace(/^\d+\s*x?\s+/i, ""), true);
				if(hc) r.hero.push(hc); else r.unknown.push(line);
				return;
			}
		}
		m = line.match(/^(\d+)\s*x?\s+(.+)$/i);
		var single = m ? null : cardFromName(line, zone == "hero");
		if(m || single)
		{
			var c = single || cardFromCode(m[2].trim()) || cardFromName(m[2], zone == "hero");
			if(c) put(c, single ? 1 : Math.min(+m[1], 99)); else r.unknown.push(m[2]);
			return;
		}
		line.split(",").forEach(function(p) {
			p = p.trim();
			if(!p) return;
			var c2 = cardFromCode(p);
			if(c2) put(c2, 1); else r.unknown.push(p);
		});
	});
	return r;
}

function cardFromName(name, preferHero)
{
	var list = cardByName[nameKey(name)];
	if(!list) return null;
	return list.filter(function(c) { return isHero(c) == !!preferHero; })[0] || list[0];
}

function withArt(card, key)
{
	if(!card || !key || artToId[key] != card[ID]) return card;
	var c = cardById[card[ID]];
	if(key == c[ID]) return c;
	c = c.slice();
	c[ART] = key;
	return c;
}

function deckCardId(row) { return row[ART] || row[ID]; }

// Deck Code の 1 項目 (版本卡號) → 牌組列
function cardFromCode(code)
{
	var k = artByUpper[String(code).toUpperCase()];
	return k ? withArt(cardById[artToId[k]], k) : null;
}

