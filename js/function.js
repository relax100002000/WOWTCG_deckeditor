/*
	World of Warcraft TCG Deck Builder
	based on WIXOSS_deckeditor

	加卡時只擋張數上限，其他構築規則只提示、不阻擋：
	- 英雄 1 張（要先移出才能放入另一張）
	- 主牌組最少 60 張（無上限）、備牌 (Side) 10 張
	- 同名卡主牌組＋備牌合計 4 張（Unlimited 除外）
	規則依據：Comprehensive Rules v7.4 section 100
*/

const PAGE_SIZE = 10;

const DECK_LIST_KEY = "WOWDeckNameList";
const DECK_KEY_PREFIX = "WOW_deck_";
const COMMENT_SUFFIX = "_WOWcomment";
const DARK_KEY = "wow_dark_mode";

var rdeckArr = [];
var page = 0;

var heroArr = [];
var mainArr = [];
var sideArr = [];

var deckNamelist = [];

var costobj = null, typeobj = null, dtypeobj = null;

/* ========================================================= */
/*  Init                                                      */
/* ========================================================= */

// function.js is loaded before jQuery, so wait for DOMContentLoaded instead of $(document).ready
window.addEventListener('DOMContentLoaded', function() {
	buildFilterControls();
	buildDeckSlots();
	buildResultSlots();
	buildCharts();
	showInfotable(null);

	document.getElementById('fileinput').addEventListener('change', readSingleFile, false);
	document.getElementById('commentFileinput').addEventListener('change', readSingleCommentFile, false);

	$("#textsearch").keydown(function(event) {
		if(event.keyCode == 13) search();
	});
	$(".filter-select, #onlyHero, #onlyLegal").change(search);

	onloaddeck();
	showAlldeck();
	search();
	updateDarkModeButton();
	applyDarkModeImages();
});

function hideInfo()
{
	$('#cardinformation').css('visibility', 'hidden');
}

function fillSelect(sel, all, list, labelFn)
{
	var str = "<option value=\"0\">" + all + "</option>";
	for(var i = 0; i < list.length; i++) str += "<option value=\"" + escapeHtml(list[i]) + "\">" + escapeHtml(labelFn ? labelFn(list[i]) : list[i]) + "</option>";
	$(sel).html(str);
}

function buildFilterControls()
{
	var i, k;
	fillSelect("#selectClass", "--全部職業--", CLASS_LIST.concat(["-"]), function(x) { return x == "-" ? "無職業" : zhLabel(x); });
	fillSelect("#selectRace", "--全部種族--", RACE_LIST, zhLabel);
	fillSelect("#selectDtype", "--全部傷害類型--", DTYPE_LIST, zhLabel);
	fillSelect("#selectRarity", "--全部稀有度--", RARITY_LIST, zhLabel);

	var talents = {}, limits = {}, prefixes = {};
	for(i = 0; i < cardData.length; i++)
	{
		var c = cardData[i];
		csvList(c[TALENT]).forEach(function(t) { talents[t] = 1; });
		if(c[PREFIX]) prefixes[c[PREFIX]] = 1;
		if(hasType(c, "Equipment")) csvList(c[SUBTYPE]).forEach(function(t) { limits[t] = (limits[t] || 0) + 1; });
		limitNames(c).forEach(function(t) { limits[t] = (limits[t] || 0) + 1; });
	}
	fillSelect("#selectTalent", "--全部天賦--", Object.keys(talents).sort());
	// 只出現在個別角色名上的 (Thrall (1) 等) 不列
	fillSelect("#selectLimit", "--全部部位／標記--", Object.keys(limits).filter(function(t) { return limits[t] >= 4; }).sort());
	fillSelect("#selectPrefix", "--全部陣營標記--", Object.keys(prefixes).sort());

	// 系列 (分類 optgroup)
	var str = "<option value=\"0\">--全部系列--</option>", g = "";
	for(i = 0; i < SET_LIST.length; i++)
	{
		if(SET_LIST[i][4] != g)
		{
			if(g) str += "</optgroup>";
			g = SET_LIST[i][4];
			str += "<optgroup label=\"" + g + "\">";
		}
		str += "<option value=\"" + SET_LIST[i][0] + "\">" + escapeHtml(setLabel(SET_LIST[i][0])) + "</option>";
	}
	$("#selectProduct").html(str + "</optgroup>");
}

/* ========================================================= */
/*  Slots                                                     */
/* ========================================================= */

function slotImg(zone, idx, w, h)
{
	return "<img id=\"" + zone + "_" + idx + "\" class=\"deck-slot\" width=\"" + w + "px\" height=\"" + h + "px\" src=\"img/empty.jpg\" alt=\"\"" +
		" onmouseover=\"onmouseShow(this, 'deck');\"" +
		" onclick=\"delDeck('" + zone + "', " + idx + ");\"" +
		" oncontextmenu=\"addCopy('" + zone + "', this); return false;\">";
}

function buildDeckSlots()
{
	$("#heroZone").html(slotImg("hero", 0, 147, 205));
	buildSlots("main", MAIN_MIN);
	buildSlots("side", SIDE_MAX);
}

// 主牌組沒有張數上限：超過 60 張時以 10 張為單位增加欄位
function buildSlots(zone, n)
{
	var str = "";
	for(var i = 0; i < n; i++)
	{
		str += slotImg(zone, i, 86, 120);
		if(i % 10 == 9 && i != n - 1) str += "<br>";
	}
	$("#" + zone + "Zone").html(str);
}

function buildResultSlots()
{
	var i, s0 = "", s1 = "";
	for(i = 0; i < PAGE_SIZE; i++)
	{
		var tag = "<img id=\"rdeck_" + i + "\" class=\"deck-slot\" onmouseover=\"onmouseShow(this, 'search');\" onclick=\"addDeck(this)\" oncontextmenu=\"addDeck(this); return false;\" alt=\"\" height=\"172px\" width=\"123px\" src=\"img/empty.jpg\"> ";
		if(i < PAGE_SIZE / 2) s0 += tag; else s1 += tag;
	}
	$("#resultRow0").html(s0);
	$("#resultRow1").html(s1);
}

/* ========================================================= */
/*  Search                                                    */
/* ========================================================= */

function costBucket(c)
{
	if(c[COST] === "") return "";
	if(/X/.test(c[COST])) return "x";
	return String(Math.min(parseInt(c[COST], 10), 8));
}

var hayCache = {};
function haystack(c)
{
	if(hayCache[c[ID]]) return hayCache[c[ID]];
	var words = [mainType(c), c[FACTION], c[RACE], c[DTYPE]].concat(csvList(c[CLASS]));
	var h = [c[ID], c[NAME], c[TYPE], c[PREFIX], c[SUBTYPE], c[FACTION], c[RACE], c[CLASS], c[TALENT], c[PROF], c[LIMIT], c[INSTANT] ? "Instant" : "",
		(c[TEXT] + " " + c[BACK]).replace(/<br>/g, " ").replace(/[{}]/g, ""),
		words.map(function(w) { return ZH[w] || ""; }).join(" "),
		ALT_ART[c[ID]].map(function(a) { return a[0] + " " + (ART_NAME[a[0]] || ""); }).join(" ")].join(" ");
	return hayCache[c[ID]] = nameKey(h);
}

function search(keepPage)
{
	var i;
	// "..." 內的空白視為同一個關鍵字
	var keywords = (nameKey($("#textsearch").val().replace(/　/g, " ")).match(/"[^"]+"|[^\s"]+/g) || []).map(function(s) { return s.replace(/"/g, ""); });
	var val = {};
	$(".filter-select").each(function() { val[this.id] = $(this).val(); });
	var types = TYPE_LIST.filter(function(t) { return $("#t_" + t.replace(" ", "")).prop("checked"); });
	var fac = { "Alliance": $("#f_alliance").prop("checked"), "Horde": $("#f_horde").prop("checked"), "": $("#f_neutral").prop("checked") };
	var costs = {};
	$(".cost-check").each(function() { costs[this.id.slice(5)] = this.checked; });
	var ctx = deckContext(heroArr[0], mainArr, sideArr);
	var onlyHero = $("#onlyHero").prop("checked"), onlyLegal = $("#onlyLegal").prop("checked");

	rdeckArr = [];

	for(i = 0; i < cardData.length; i++)
	{
		var c = cardData[i];
		if(!intersects(types, c[TYPE].split("/"))) continue;
		if(!fac[c[FACTION]]) continue;
		var cb = costBucket(c);
		if(cb !== "" && !costs[cb]) continue;

		if(val.selectClass == "-") { if(c[CLASS]) continue; }
		else if(val.selectClass != "0" && csvList(c[CLASS]).indexOf(val.selectClass) == -1) continue;
		if(val.selectRace != "0" && c[RACE] != val.selectRace) continue;
		if(val.selectTalent != "0" && csvList(c[TALENT]).indexOf(val.selectTalent) == -1) continue;
		if(val.selectDtype != "0" && c[DTYPE] != val.selectDtype) continue;
		if(val.selectPrefix != "0" && c[PREFIX] != val.selectPrefix) continue;
		if(val.selectLimit != "0" && limitNames(c).indexOf(val.selectLimit) == -1 && csvList(c[SUBTYPE]).indexOf(val.selectLimit) == -1) continue;
		var arts = ALT_ART[c[ID]];
		// 系列與稀有度：任一版本符合即可 (兩者都選時須為同一版本)
		if((val.selectProduct != "0" || val.selectRarity != "0") && !arts.some(function(a) {
			return (val.selectProduct == "0" || setOf(a[0]) == val.selectProduct) && (val.selectRarity == "0" || a[1] == val.selectRarity);
		})) continue;

		if(onlyLegal && isBanned(c)) continue;
		if(onlyHero && ctx.hero && !isHero(c) && !usableInDeck(c, ctx)) continue;

		if(keywords.length > 0)
		{
			var hay = haystack(c);
			if(!keywords.every(function(k) { return hay.indexOf(k) != -1; })) continue;
		}
		rdeckArr.push(c);
	}

	// cardData 已照發售順；Array.sort 為穩定排序，同值時維持原順序
	var sorters = {
		"1": function(a, b) { return cmpText(a[NAME], b[NAME]); },
		"2": function(a, b) { return costNum(a) - costNum(b) || typeIdx(a) - typeIdx(b); },
		"3": function(a, b) { return typeIdx(a) - typeIdx(b) || costNum(a) - costNum(b); },
		"4": function(a, b) { return numOf(b, ATK) - numOf(a, ATK); },
		"5": function(a, b) { return numOf(b, HP) - numOf(a, HP); }
	};
	var sorter = sorters[$("#selectSort").val()];
	if(sorter) rdeckArr.sort(sorter);

	if(keepPage !== true) page = 0;
	page = Math.min(page, Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1));
	showrdeck();
}

function checkall()
{
	$("#filterBox input[type=checkbox]").not("#onlyHero, #onlyLegal").prop("checked", true);
}

function uncheckall()
{
	$("#filterBox input[type=checkbox]").prop("checked", false);
	$("#textsearch").val("");
	$(".filter-select").each(function() { this.selectedIndex = 0; });
}

function clickSpan(x)
{
	var cb = $(x).prev("input");
	cb.prop("checked", cb.attr("type") == "radio" ? true : !cb.prop("checked")).change();
}

function showrdeck()
{
	for(var i = 0; i < PAGE_SIZE; i++)
	{
		var c = rdeckArr[page * PAGE_SIZE + i];
		$("#rdeck_" + i).attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "").toggleClass("banned", !!c && isBanned(c));
	}
	applyDarkModeImages();
	$("#totalCard").html(rdeckArr.length);
	$("#pageInput").val(rdeckArr.length ? page + 1 : 0);
	$("#pageMax").text(Math.ceil(rdeckArr.length / PAGE_SIZE));
}

function changePage(x)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	if(x == "back") page = (page > 0) ? page - 1 : maxPage;
	else page = (page < maxPage) ? page + 1 : 0;
	showrdeck();
}

function gotoPage(v)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	page = Math.max(0, Math.min(maxPage, (parseInt(v, 10) || 1) - 1));
	showrdeck();
}

/* ========================================================= */
/*  Add / Delete                                              */
/* ========================================================= */

var toastTimer = null;
function toast(msg)
{
	var el = document.getElementById("wowToast");
	if(!el)
	{
		el = document.createElement("div");
		el.id = "wowToast";
		el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(40,40,40,0.92);color:#fff;padding:8px 16px;border-radius:8px;z-index:10001;font-size:14px;pointer-events:none;transition:opacity .2s;max-width:80vw;";
		document.body.appendChild(el);
	}
	el.textContent = msg;
	el.style.opacity = "1";
	clearTimeout(toastTimer);
	toastTimer = setTimeout(function(){ el.style.opacity = "0"; }, 2600);
}

function targetZone() { return $("#toSide").prop("checked") ? "side" : "main"; }

function addDeck(x, zone)
{
	var c = cardById[x.alt];
	if(!c) return;
	addRow(withArt(c, pendingArtKey), isHero(c) ? "hero" : (zone || targetZone()));
}

function addCopy(zone, x)
{
	var row = zoneArr(zone)[+x.id.split("_")[1]];
	if(row && zone != "hero") addRow(row, zone);
}

function addRow(row, zone)
{
	var why = limitReason(row, zone, heroArr[0], mainArr, sideArr);
	if(why) { toast(why); return; }
	zoneArr(zone).push(row);
	zoneArr(zone).sort(cmpDeck);
	deckChanged();
	var bad = illegalReason(row, heroArr[0]);
	if(bad) toast("⚠ " + row[NAME] + "：" + bad);
	else if(isBanned(row)) toast("⚠ " + row[NAME] + "：Classic 禁止卡");
}

function delDeck(zone, idx)
{
	var arr = zoneArr(zone);
	if(idx >= arr.length) return;
	// ALT＋點牌組的卡：替換這一張的卡圖（不刪除）
	if(window.event && window.event.altKey)
	{
		openArtPicker(cardById[arr[idx][ID]], {zone: zone, index: idx});
		return;
	}
	arr.splice(idx, 1);
	deckChanged();

	// keep preview in sync with what is now under the cursor
	var img = document.getElementById(zone + "_" + idx);
	if(img) onmouseShow(img, 'deck');
}

function deckChanged()
{
	showAlldeck();
	if($("#onlyHero").prop("checked")) search(true);
}

function cleardeck()
{
	if(!confirm("It will clear current deck. Are you sure?")) return;
	dataInit();
}

function dataInit()
{
	heroArr = [];
	mainArr = [];
	sideArr = [];
	deckChanged();
}

/* ========================================================= */
/*  Render deck                                               */
/* ========================================================= */

function renderZone(zone)
{
	var arr = zoneArr(zone), h = heroArr[0];
	var slots = document.querySelectorAll("#" + zone + "Zone img");
	if(zone == "main")
	{
		var need = Math.max(MAIN_MIN, Math.ceil(arr.length / 10) * 10);
		if(slots.length != need) { buildSlots("main", need); slots = document.querySelectorAll("#mainZone img"); }
	}
	for(var i = 0; i < slots.length; i++)
	{
		var c = arr[i], img = $(slots[i]);
		var bad = c ? illegalReason(c, h) : "";
		img.attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "");
		img.toggleClass("banned", !!c && isBanned(c)).toggleClass("illegal", !!bad);
	}
}

function typeBreakdown(arr)
{
	return DECK_TYPE_ORDER.map(function(t) {
		var n = arr.filter(function(c) { return mainType(c) == t; }).length;
		return n ? ZH[t] + " " + n : "";
	}).filter(function(s) { return s; }).join("　");
}

function showAlldeck()
{
	renderZone("hero");
	renderZone("main");
	renderZone("side");

	$("#mainCount").text(mainArr.length + " / " + MAIN_MIN).toggleClass("ok", mainArr.length >= MAIN_MIN);
	$("#sideCount").text(sideArr.length + " / " + SIDE_MAX).toggleClass("ok", sideArr.length == SIDE_MAX);
	$("#mainDetail").text(typeBreakdown(mainArr));

	var h = heroArr[0];
	$("#heroInfo").html(h ? "<b>" + escapeHtml(h[NAME]) + "</b><br>" +
		[h[PREFIX], h[FACTION] ? zhLabel(h[FACTION]) : "", h[RACE] ? zhLabel(h[RACE]) : "", csvList(h[CLASS]).map(zhLabel).join("／"), h[TALENT] ? "天賦 " + h[TALENT].replace(/,/g, "／") : "", h[PROF].replace(/,/g, "／"), "HP " + h[HP]]
			.filter(function(s) { return s; }).map(escapeHtml).join("<br>") : "點搜尋結果的英雄卡來選擇");

	$("#deckWarn").html(deckWarnings(h, mainArr, sideArr).map(function(s) { return "⚠ " + escapeHtml(s); }).join("<br>"));

	applyDarkModeImages();
	updatechart();
}

/* ========================================================= */
/*  Charts                                                    */
/* ========================================================= */

function getLegendColor()
{
	return document.body.classList.contains('dark-mode') ? '#e6e6e6' : 'rgb(0, 0, 0)';
}

function makeDoughnut(id, labels, colors)
{
	if(typeof Chart === 'undefined') return null;	// 離線時圖表省略
	return new Chart(document.getElementById(id), {
		type: 'doughnut',
		data: {
			labels: labels,
			datasets: [{ data: labels.map(function(){ return 0; }), backgroundColor: colors, hoverOffset: 4 }]
		},
		options: {
			plugins: {
				legend: { display: true, labels: { color: getLegendColor(), font: { size: 11 }, boxWidth: 12 } }
			}
		}
	});
}

const CHART_TYPES = ["Ally", "Ability", "Equipment", "Quest", "Location"];

function buildCharts()
{
	costobj = makeDoughnut('costChart', ['0-1', '2', '3', '4', '5', '6', '7+'],
		['#d6eaf8', '#aed6f1', '#85c1e9', '#5dade2', '#2e86c1', '#21618c', '#154360']);
	typeobj = makeDoughnut('typeChart', CHART_TYPES.map(function(t) { return ZH[t]; }),
		CHART_TYPES.map(function(t) { return TYPE_HEX[t]; }));
	dtypeobj = makeDoughnut('dtypeChart', DTYPE_LIST.map(function(t) { return ZH[t]; }),
		DTYPE_LIST.map(function(t) { return DTYPE_HEX[t]; }));
}

function updatechart()
{
	if(!costobj) return;
	var cost = [0, 0, 0, 0, 0, 0, 0], type = CHART_TYPES.map(function() { return 0; }), dt = DTYPE_LIST.map(function() { return 0; });
	mainArr.forEach(function(c) {
		if(c[COST] !== "") cost[Math.max(0, Math.min(costNum(c), 7) - 1)]++;
		var t = CHART_TYPES.indexOf(mainType(c));
		if(t >= 0) type[t]++;
		if(c[TYPE] == "Ally" && c[DTYPE]) dt[DTYPE_LIST.indexOf(c[DTYPE])]++;
	});
	costobj.data.datasets[0].data = cost; costobj.update();
	typeobj.data.datasets[0].data = type; typeobj.update();
	dtypeobj.data.datasets[0].data = dt; dtypeobj.update();
}

function updateChartsTheme()
{
	var color = getLegendColor();
	[costobj, typeobj, dtypeobj].forEach(function(obj) {
		if(obj) { obj.options.plugins.legend.labels.color = color; obj.update(); }
	});
}

/* ========================================================= */
/*  Card preview                                              */
/* ========================================================= */

var bigPicLocked = false;
(function setupBigPicAltLock(){
	function setLocked(v) {
		if(v === bigPicLocked) return;
		bigPicLocked = v;
		window.bigPicLocked = v;
		document.body.classList.toggle('bigpic-locked', v);
	}
	function sync(e) { setLocked(!!e.altKey); }
	window.addEventListener('keydown', function(e) {
		if((e.key === 'Alt' || e.keyCode === 18) && !e.ctrlKey && !e.shiftKey && !e.metaKey) e.preventDefault();
		sync(e);
	}, true);
	window.addEventListener('keyup', sync, true);
	window.addEventListener('mousemove', sync, true);
	window.addEventListener('mouseover', sync, true);
	window.addEventListener('mousedown', sync, true);
	window.addEventListener('blur', function() { setLocked(false); });
})();

var bigPicSeq = 0;
// 先放縮圖，高解析度圖載入後再換上
function setBigPic(card, kind)
{
	var seq = ++bigPicSeq, full = cardImgSrc(card, kind);
	$("#big_pic").attr("src", cardImgSrc(card, kind + "-thumb")).attr("alt", card[ID]);
	if(!isCardImg(full)) return;
	var pre = new Image();
	pre.onload = function() { if(seq == bigPicSeq) $("#big_pic").attr("src", full); };
	pre.src = full;
}

function onmouseShow(x, source)
{
	if(bigPicLocked) return;
	// 空白欄位：不影響目前預覽
	if(!x.alt) return;

	if(source == 'search') $('#cardinformation').css('margin', '150px 0px 0px 40px');
	else $('#cardinformation').css('margin', '150px 0px 0px 960px');

	var c = cardById[x.alt];
	// 記住預覽來源；牌組的卡顯示該張的卡圖與資料
	bigPicSource = source; bigPicZone = ""; bigPicIdx = -1;
	var m = source == 'deck' ? x.id.match(/^(hero|main|side)_(\d+)$/) : null;
	if(m && zoneArr(m[1])[+m[2]])
	{
		bigPicZone = m[1]; bigPicIdx = +m[2];
		c = zoneArr(m[1])[+m[2]];
	}

	$("#cardinformation").css("visibility", "visible");
	setBigPic(c, "");
	showInfotable(c);
}

function infoRow(label, value)
{
	return "<tr><td class='label'>" + label + "</td><td>" + value + "</td></tr>";
}

function chip(color, text)
{
	return "<i class='color-chip' style='background:" + color + "'></i>" + escapeHtml(text);
}

function showInfotable(c)
{
	var str = "";
	if(!c)
	{
		$("#infoTable").html(infoRow("卡號", "") + infoRow("卡名", "") + infoRow("種類", ""));
		return;
	}

	var art = artRow(c), arts = ALT_ART[c[ID]];
	str += infoRow("卡號", escapeHtml(art[0]) + (arts.length > 1 ? "　<span class='sub-note'>（點卡圖：共 " + arts.length + " 個版本）</span>" : ""));
	str += infoRow("卡名", "<b>" + escapeHtml(artName(c)) + "</b>" + (artName(c) != c[NAME] ? "<br><span class='sub-note'>（＝ " + escapeHtml(c[NAME]) + "）</span>" : ""));
	str += infoRow("種類", escapeHtml([c[PREFIX], c[INSTANT] ? "Instant" : "", c[TYPE]].filter(function(s) { return s; }).join(" ")) + "（" + c[TYPE].split("/").map(function(t) { return ZH[t]; }).join("／") + "）" +
		(c[SUBTYPE] ? "<br>" + escapeHtml(c[SUBTYPE].replace(/,/g, " ")) : "") + (c[LIMIT] ? "<br>" + escapeHtml(c[LIMIT]) : ""));
	if(c[FACTION]) str += infoRow("陣營", chip(c[FACTION] == "Horde" ? "#a31515" : "#1f4fa3", zhLabel(c[FACTION])));
	if(c[RACE]) str += infoRow("種族", escapeHtml(zhLabel(c[RACE])));
	if(c[CLASS]) str += infoRow("職業", csvList(c[CLASS]).length == CLASS_LIST.length ? "全職業" : csvList(c[CLASS]).map(function(k) { return chip(CLASS_HEX[k], zhLabel(k)); }).join("<br>"));
	if(c[TALENT]) str += infoRow("天賦", escapeHtml(c[TALENT].replace(/,/g, "／")));
	if(c[PROF]) str += infoRow("專業", escapeHtml(c[PROF].replace(/,/g, "／")));
	if(c[COST] !== "") str += infoRow("費用", escapeHtml(c[COST]));
	var st = [];
	if(c[ATK] !== "") st.push("ATK " + c[ATK] + (c[DTYPE] ? "（" + zhLabel(c[DTYPE]) + "）" : ""));
	if(c[HP] !== "") st.push("HP " + c[HP]);
	if(c[DEF] !== "") st.push("DEF " + c[DEF]);
	if(c[STRIKE] !== "") st.push("Strike " + c[STRIKE]);
	if(c[CAPTURE] !== "") st.push("Capture " + c[CAPTURE]);
	if(st.length) str += infoRow("數值", escapeHtml(st.join(" / ")));

	var note = [];
	if(isBanned(c)) note.push("Classic 禁止卡");
	if(BAN_CONTEMPORARY.indexOf(c[ID]) != -1) note.push("Contemporary 禁止卡");
	var bad = illegalReason(c, heroArr[0]);
	if(bad) note.push(bad);
	if(note.length) str += infoRow("<span style='color:#c62828;margin-top:0px;'>限制</span>", escapeHtml(note.join(" / ")));

	if(c[TEXT]) str += "<tr><td colspan='2'>" + formatText(c[TEXT]) + "</td></tr>";
	if(c[BACK] || art[3])
	{
		str += "<tr><td colspan='2'>" + (art[3] ? "<button class='small-btn' style='float:right;' onclick='flipBigPic(this)'>看背面</button>" : "") +
			(c[BACK] ? "<b>【背面】</b><br>" + formatText(c[BACK]) : "<b>【背面】</b>") + "</td></tr>";
	}

	var comment = "";
	try { comment = localStorage.getItem(c[ID] + COMMENT_SUFFIX) || ""; } catch(e) {}
	str += "<tr><td colspan='2'><textarea id='comment' placeholder='Comment' style='width: 270px; height: 40px; resize: vertical; vertical-align: middle;'>" + escapeHtml(comment) + "</textarea>" +
		"<button style='vertical-align: middle; margin-left: 6px;' onclick=\"setComment('" + c[ID] + "')\">更新</button>" +
		"<span id='commentMsg' style='font-size: 12px; color: #2e7d32; margin: 0 0 0 6px;'></span></td></tr>";

	$("#infoTable").html(str);
}

function flipBigPic(btn)
{
	var c = bigPicZone ? zoneArr(bigPicZone)[bigPicIdx] : cardById[$("#big_pic").attr("alt")];
	if(!c) return;
	var back = btn.textContent == "看背面";
	setBigPic(c, back ? "-flip" : "");
	btn.textContent = back ? "看正面" : "看背面";
}

function setComment(id)
{
	try {
		var v = $("#comment").val();
		if(v != "") localStorage.setItem(id + COMMENT_SUFFIX, v);
		else localStorage.removeItem(id + COMMENT_SUFFIX);
		$("#commentMsg").text(v != "" ? "已儲存" : "已刪除");
	} catch(e) {
		$("#commentMsg").text("Failed");
	}
}

/* ========================================================= */
/*  Popup windows                                             */
/* ========================================================= */

function showPopup(containerId)
{
	var el = document.getElementById(containerId);
	el.style.display = "block";
	window.onmousedown = function(e) {
		if(e.target == el) el.style.display = "none";
	};
}

function openWindow(x)
{
	if(x == "view")
	{
		showDeckView();
		showPopup("window-container");
	}
	else
	{
		showList();
		showPopup("window-container-list");
	}
}

function viewRow(title, arr, w, h)
{
	var s = "<div class='view-row'><span class='view-title'>" + title + " (" + arr.length + ")</span>";
	for(var i = 0; i < arr.length; i++)
	{
		s += "<img width='" + w + "px' height='" + h + "px' src='" + cardImgSrc(arr[i]) + "' alt='' title='" + escapeHtml(deckCardId(arr[i]) + " " + arr[i][NAME]) + "'>";
	}
	return s + "</div>";
}

function showDeckView()
{
	var str = "";
	var title = $("#selectDeck").val() || "";
	if(title) str += "<div style='font-size:20px;font-weight:bold;margin-bottom:8px;'>" + escapeHtml(title) + "</div>";
	str += viewRow("英雄 Hero", heroArr, 172, 240);
	str += viewRow("主牌組 Main", mainArr, 115, 160);
	if(sideArr.length) str += viewRow("備牌 Side", sideArr, 115, 160);
	$("#deckView").html(str);
}

function groupList(arr)
{
	var list = [], idx = {};
	for(var i = 0; i < arr.length; i++)
	{
		var id = arr[i][ID];
		if(idx[id] === undefined) { idx[id] = list.length; list.push([arr[i], 0]); }
		list[idx[id]][1]++;
	}
	return list;
}

function listTable(title, arr)
{
	var s = "<br><b>" + title + " (" + arr.length + ")</b><br><br><table>";
	groupList(arr).forEach(function(g) {
		var c = g[0];
		s += "<tr><td style='width: 30px;'>" + g[1] + "</td><td style='width: 100px;'>" + escapeHtml(c[ID]) + "</td><td style='width: 40px;'>" + escapeHtml(c[COST]) + "</td><td>" + escapeHtml(c[NAME]) + "</td></tr>";
	});
	return s + "</table>";
}

function showList()
{
	var str = "<button class='small-btn' onclick='copyTextList(this);'>複製文字牌表</button><table><tr><td style='vertical-align: top;'>";
	str += listTable("英雄 Hero", heroArr);
	DECK_TYPE_ORDER.slice(1, 3).forEach(function(t) { str += typeTable(t); });
	str += "</td><td style='vertical-align: top; padding-left: 60px;'>";
	DECK_TYPE_ORDER.slice(3).forEach(function(t) { str += typeTable(t); });
	if(sideArr.length) str += listTable("備牌 Side", sideArr);
	str += "</td></tr></table>";
	$("#decklist").html(str);
}

function typeTable(t)
{
	var arr = mainArr.filter(function(c) { return mainType(c) == t; });
	return arr.length ? listTable(ZH[t] + " " + t, arr) : "";
}

// 「張數 卡名」的純文字牌表 (Load code 也讀得回來)
function buildTextList()
{
	var part = function(t, arr) { return arr.length ? [t + ":"].concat(groupList(arr).map(function(g) { return g[1] + " " + g[0][NAME]; })).join("\n") : ""; };
	return [part("Hero", heroArr), part("Main", mainArr), part("Side", sideArr)].filter(function(s) { return s; }).join("\n\n");
}

function copyTextList(btn)
{
	var ta = document.createElement("textarea");
	ta.value = buildTextList();
	btn.parentNode.appendChild(ta);
	ta.select();
	document.execCommand("copy");
	ta.parentNode.removeChild(ta);
	btn.textContent = "已複製";
}

/* ========================================================= */
/*  Deck code / save / load                                   */
/* ========================================================= */

function buildCode()
{
	return [["hero", heroArr], ["main", mainArr], ["side", sideArr]].map(function(z) {
		return [z[0]].concat(z[1].map(deckCardId)).join(",");
	}).join("\n");
}

function applyCode(text)
{
	var r = parseCode(text);
	heroArr = r.hero.slice(0, 1);
	mainArr = r.main.sort(cmpDeck);
	sideArr = r.side.slice(0, SIDE_MAX).sort(cmpDeck);
	deckChanged();
	if(r.unknown.length) toast("找不到的卡: " + r.unknown.slice(0, 8).join(", ") + (r.unknown.length > 8 ? " …等 " + r.unknown.length + " 筆" : ""));
	return r;
}

function openCodeWindow()
{
	$("#textCode").val(buildCode());
	$("#deckTitle").val($("#selectDeck").val() || $("#deckTitle").val() || "Simple Deck");
	$("#deckStr").html("&emsp;");
	showPopup("window-container-code");
}

function loadFromCode()
{
	var r = applyCode($("#textCode").val());
	$("#deckStr").html(r.unknown.length ? "Deck code loaded（" + r.unknown.length + " not found）" : "Deck code loaded.");
}

function downloadDeck()
{
	var content = buildCode();
	$("#textCode").val(content);
	var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', ($("#deckTitle").val() || "deck") + ".csv");
	a.click();
}

function readSingleFile(evt)
{
	var f = evt.target.files[0];
	if(!f) { alert("Failed to load file"); return; }
	$("#deckTitle").val(f.name.replace(/\.(csv|txt)$/i, ""));
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCode").val(e.target.result);
		applyCode(e.target.result);
		$("#deckStr").html("Deck file loaded.");
	};
	r.readAsText(f);
	$("#fileinput").val("");
}

function copyClipboard()
{
	var t = document.querySelector('#textCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#deckStr").html("Deck code copied!");
}

function saveDeckNameList()
{
	try { localStorage.setItem(DECK_LIST_KEY, JSON.stringify(deckNamelist)); } catch(e) {}
}

function onloaddeck()
{
	try {
		deckNamelist = JSON.parse(localStorage.getItem(DECK_LIST_KEY)) || [];
	} catch(e) {
		deckNamelist = [];
	}
	updateDecklist("");
}

function updateDecklist(select)
{
	var str = "<option value=''>--Select Deck--</option>";
	for(var i = 0; i < deckNamelist.length; i++)
	{
		var n = escapeHtml(deckNamelist[i]);
		str += "<option value='" + n + "'" + (select == deckNamelist[i] ? " selected" : "") + ">" + n + "</option>";
	}
	$("#selectDeck").html(str);
}

function selectDeck()
{
	var deck = $("#selectDeck").val();
	if(!deck) { dataInit(); return; }
	var code = "";
	try { code = localStorage.getItem(DECK_KEY_PREFIX + deck) || ""; } catch(e) {}
	applyCode(code);
}

function addDecklist()
{
	var title = $.trim($("#deckTitle").val());
	if(title == "") { alert("Do not set empty string as title."); return; }

	var exists = deckNamelist.indexOf(title) != -1;
	if(exists && !confirm("Deck exist. Do you want to overwrite it?")) return;

	applyCode($("#textCode").val());
	try { localStorage.setItem(DECK_KEY_PREFIX + title, buildCode()); } catch(e) { alert("Failed to save deck."); return; }
	if(!exists) deckNamelist.push(title);
	saveDeckNameList();
	updateDecklist(title);
	$("#deckStr").html("Deck has been added.");
}

function deletedecklist()
{
	var deck = $("#selectDeck").val();
	if(!deck) return;
	if(!confirm("It will delete this deck. Are you sure?")) return;
	try { localStorage.removeItem(DECK_KEY_PREFIX + deck); } catch(e) {}
	var idx = deckNamelist.indexOf(deck);
	if(idx != -1) deckNamelist.splice(idx, 1);
	saveDeckNameList();
	updateDecklist("");
	dataInit();
}

function resetAllDecks()
{
	if(!confirm("Delete ALL saved decks? This cannot be undone.")) return;
	for(var i = 0; i < deckNamelist.length; i++)
	{
		try { localStorage.removeItem(DECK_KEY_PREFIX + deckNamelist[i]); } catch(e) {}
	}
	deckNamelist = [];
	saveDeckNameList();
	updateDecklist("");
	$("#deckStr").html("All saved decks were deleted.");
}

/* ========================================================= */
/*  Comment manager                                           */
/* ========================================================= */

function collectCurrentComments()
{
	var obj = {};
	try {
		for(var i = 0; i < localStorage.length; i++)
		{
			var k = localStorage.key(i);
			if(k && k.length > COMMENT_SUFFIX.length && k.slice(-COMMENT_SUFFIX.length) == COMMENT_SUFFIX)
			{
				obj[k.slice(0, -COMMENT_SUFFIX.length)] = localStorage.getItem(k);
			}
		}
	} catch(e) {}
	return obj;
}

function openCommentManager()
{
	$("#textCommentCode").val(JSON.stringify(collectCurrentComments(), null, 2));
	$("#commentStr").html("&emsp;");
	showPopup("window-container-comment");
}

function applyCommentText()
{
	var obj;
	try { obj = JSON.parse($("#textCommentCode").val()); } catch(e) { $("#commentStr").html("Invalid JSON."); return; }
	var n = 0;
	for(var k in obj)
	{
		if(!cardById[k]) continue;
		try {
			if(obj[k]) localStorage.setItem(k + COMMENT_SUFFIX, String(obj[k]));
			else localStorage.removeItem(k + COMMENT_SUFFIX);
			n++;
		} catch(e) {}
	}
	$("#commentStr").html(n + " comment(s) applied.");
}

function downloadCommentBlob()
{
	var content = JSON.stringify(collectCurrentComments(), null, 2);
	var blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', "wow_comment.json");
	a.click();
}

function copyCommentClipboard()
{
	var t = document.querySelector('#textCommentCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#commentStr").html("Comment copied!");
}

function readSingleCommentFile(evt)
{
	var f = evt.target.files[0];
	if(!f) return;
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCommentCode").val(e.target.result);
		applyCommentText();
	};
	r.readAsText(f);
	$("#commentFileinput").val("");
}

function resetAllComments()
{
	if(!confirm("Delete ALL comments? This cannot be undone.")) return;
	var obj = collectCurrentComments();
	for(var k in obj)
	{
		try { localStorage.removeItem(k + COMMENT_SUFFIX); } catch(e) {}
	}
	$("#textCommentCode").val("{}");
	$("#commentStr").html("All comments were deleted.");
}

/* ========================================================= */
/*  Dark mode                                                 */
/* ========================================================= */

function updateDarkModeButton()
{
	var btn = document.getElementById('darkModeToggle');
	if(btn) btn.textContent = document.body.classList.contains('dark-mode') ? '☀ Light' : '🌙 Dark';
}

function swapImageForDarkMode(img, isDark)
{
	var src = img.getAttribute('src');
	if(!src || src.indexOf("img/") != 0) return;
	var pairs = [["empty.jpg", "empty_black.jpg"], ["cancel_icon.png", "cancel_icon_black.png"], ["larrow.png", "larrow_black.png"], ["rarrow.png", "rarrow_black.png"]];
	for(var i = 0; i < pairs.length; i++)
	{
		if(isDark && src == "img/" + pairs[i][0]) { img.setAttribute('src', "img/" + pairs[i][1]); return; }
		if(!isDark && src == "img/" + pairs[i][1]) { img.setAttribute('src', "img/" + pairs[i][0]); return; }
	}
}

function applyDarkModeImages()
{
	var isDark = document.body.classList.contains('dark-mode');
	var imgs = document.getElementsByTagName('img');
	for(var i = 0; i < imgs.length; i++) swapImageForDarkMode(imgs[i], isDark);
}

function toggleDarkMode()
{
	document.body.classList.toggle('dark-mode');
	var isDark = document.body.classList.contains('dark-mode');
	try { localStorage.setItem(DARK_KEY, isDark ? '1' : '0'); } catch(e) {}
	updateDarkModeButton();
	updateChartsTheme();
	applyDarkModeImages();
}

/* ========================================================= */
/*  About                                                     */
/* ========================================================= */

function showVersion()
{
	var str = "";
	str += "World of Warcraft TCG Deck Builder\n";
	str += "(based on WIXOSS_deckeditor by ZZZ)\n";
	str += "\n";
	str += "20261224 v1.04\n";
	str += "1.補上 BEP10-001、WOE-189 的卡圖 (改用 Warcraft Wiki)\n";
	str += "2.BEP10-001 顯示卡面卡名 Lord of Icecrown，也可用此名搜尋\n";
	str += "3.選英雄後卡池不再自動改變：「只顯示可用的卡」預設不勾選，勾選時也照樣列出英雄\n";
	str += "4.search/ 新增稀有度篩選\n";
	str += "\n";
	str += "20261222 v1.02\n";
	str += "1.搜尋結果按右鍵改為依「加入到」的選擇加入 (原本固定加入備牌)\n";
	str += "2.牌組已有英雄時不再直接取代，要先移出才能放入另一張\n";
	str += "\n";
	str += "20261222 v1.01\n";
	str += "1.新增 search/index.html：手機版卡片搜尋＋組牌 (可安裝成 App)，牌組與本頁共用\n";
	str += "2.卡片資料與版本選擇不再標示收錄系列、稀有度\n";
	str += "\n";
	str += "20261222 v1.00\n";
	str += "1.First release.\n";
	str += "2.收錄 " + cardData.length + " 種卡片、" + SET_LIST.length + " 個系列 (2006～2013；不含 Token 與 Raid boss 用卡)\n";
	str += "3.張數上限：英雄1／同名卡4 (Unlimited 除外)／備牌10；其他構築規則只提示不阻擋\n";
	str += "\n";
	str += "卡片資料: cardcarp-wow (MIT-0)\n卡圖: cardcarp.com\n";
	str += "World of Warcraft TCG © Blizzard Entertainment / Upper Deck / Cryptozoic\n";

	alert(str);
}

/* ========================================================= */
/*  版本切換（同一張卡的不同系列／再錄／異圖）: ALT_ART          */
/* ========================================================= */
/* 牌組列是 cardData 的複本：ART 欄記版本卡號 (例: CS10-079)。
 * 張數限制以卡名計算；存檔／Deck Code 寫版本卡號，註解以原卡號存取。 */
function cardArts(card)
{
	return ALT_ART[card[ID]].map(function(a) {
		srcCard[artUrl(a, "-thumb")] = card;
		return {key: a[0], src: artUrl(a, "-thumb")};
	});
}

// 預覽大圖：記住預覽來自哪裡（牌組的話點大圖＝替換那一張）
var bigPicSource = "", bigPicZone = "", bigPicIdx = -1;

function onBigPicClick(x)
{
	if(!x || !x.alt) return;
	var c = cardById[x.alt];
	if(!c) return;
	if(bigPicSource == "deck" && bigPicZone)
	{
		var arr = zoneArr(bigPicZone);
		if(arr[bigPicIdx] && arr[bigPicIdx][ID] == c[ID]) { openArtPicker(c, {zone: bigPicZone, index: bigPicIdx}); return; }
	}
	if(cardArts(c).length <= 1) { addDeck(x); return; }
	openArtPicker(c, null);
}

function deckCopies(card)
{
	var out = [];
	["hero", "main", "side"].forEach(function(z) {
		zoneArr(z).forEach(function(r, i) { if(r[ID] == card[ID]) out.push({zone: z, index: i}); });
	});
	return out;
}

function zoneArr(z) { return z == "hero" ? heroArr : (z == "side" ? sideArr : mainArr); }

function artPickerTouch() { return !!(window.matchMedia && window.matchMedia('(hover: none)').matches); }

function openArtPicker(card, replace)
{
	closeArtPicker();
	var arts = cardArts(card);
	var copies = replace ? [] : deckCopies(card);
	var pmode = "add", target = 0;
	var current = replace ? deckCardId(zoneArr(replace.zone)[replace.index]) : card[ID];
	var touch = artPickerTouch();
	var ov = document.createElement("div");
	ov.id = "artPicker";
	ov.setAttribute("style", "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;padding:16px;box-sizing:border-box;");
	var html = '<div style="width:100%;max-width:1100px;display:flex;align-items:center;gap:12px;color:#fff;margin-bottom:10px;">' +
		'<b style="font-size:18px;flex:1;">' + escapeHtml(card[ID] + "　" + card[NAME]) + '　共 ' + arts.length + ' 個版本' + (replace ? '　<span style="color:#f0c040;">［替換卡圖］</span>' : '') + '</b>' +
		'<span id="artPickerMsg" style="color:#9f9;font-size:14px;"></span>' +
		'<button type="button" id="artPickerClose" style="font-size:16px;padding:4px 14px;cursor:pointer;">✕</button></div>' +
		'<div style="color:#ddd;font-size:13px;width:100%;max-width:1100px;margin-bottom:8px;">' +
		(replace ? '點選卡圖即替換牌組裡的這一張（只換這一張）。' : '點選卡圖即以該卡圖加入牌組（存檔記錄該版本的卡號）。' + (copies.length ? '牌組已有這張卡，可切換成「替換」。' : '')) +
		'點背景或按 Esc 關閉。</div>' +
		(copies.length ? '<div id="artPickerMode" style="width:100%;max-width:1100px;color:#fff;font-size:14px;margin-bottom:8px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;"></div>' : '') +
		'<div id="artPickerGrid" style="width:100%;max-width:1100px;flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(' + (touch ? 110 : 160) + 'px,1fr));gap:10px;align-content:start;">';
	arts.forEach(function(a) {
		html += '<div class="artPickerItem" data-art="' + escapeHtml(a.key) + '" style="cursor:pointer;background:#222;border-radius:8px;padding:6px;text-align:center;' + (a.key == current ? 'outline:3px solid #f0c040;' : '') + '">' +
			'<img loading="lazy" src="' + escapeHtml(a.src) + '" alt="" style="width:100%;border-radius:6px;display:block;" onerror="this.style.opacity=.3">' +
			'<div style="color:#fff;font-size:13px;margin-top:4px;">' + escapeHtml(a.key) + (a.key == current ? '（目前）' : '') + '</div></div>';
	});
	html += '</div><img id="artPickerZoom" alt="" style="position:fixed;display:none;pointer-events:none;z-index:10000;width:400px;max-width:45vw;max-height:90vh;object-fit:contain;border-radius:14px;box-shadow:0 6px 30px rgba(0,0,0,.8);background:#111;">';
	ov.innerHTML = html;
	document.body.appendChild(ov);

	var modeBar = document.getElementById("artPickerMode");
	function renderMode()
	{
		if(!modeBar) return;
		var btn = function(m, label) { return '<button type="button" data-pmode="' + m + '" style="padding:5px 12px;border-radius:999px;cursor:pointer;border:1px solid #f0c040;' + (pmode == m ? 'background:#f0c040;color:#000;font-weight:bold;' : 'background:transparent;color:#f0c040;') + '">' + label + '</button>'; };
		var h = btn("add", "加入一張") + btn("rep", "替換牌組裡的一張（" + copies.length + " 張）");
		if(pmode == "rep")
		{
			h += '<span style="margin-left:6px;color:#ddd;">要換哪一張：</span>';
			copies.forEach(function(cp, n) {
				var row = zoneArr(cp.zone)[cp.index];
				h += '<span data-copy="' + n + '" style="cursor:pointer;display:inline-flex;flex-direction:column;align-items:center;font-size:11px;color:#fff;padding:2px;border-radius:6px;' + (n == target ? 'outline:3px solid #f0c040;' : 'outline:1px solid #555;') + '">' +
					'<img src="' + escapeHtml(cardImgSrc(row)) + '" alt="" style="height:64px;border-radius:4px;">' + escapeHtml(deckCardId(row)) + '</span>';
			});
		}
		modeBar.innerHTML = h;
	}
	renderMode();

	var zoom = document.getElementById("artPickerZoom");
	function placeZoom(e)
	{
		var w = zoom.offsetWidth || 400, h = zoom.offsetHeight || 560, gap = 24;
		var x = e.clientX + gap, y = e.clientY - h / 2;
		if(x + w > window.innerWidth - 8) x = e.clientX - gap - w;
		if(x < 8) x = 8;
		y = Math.max(8, Math.min(y, window.innerHeight - h - 8));
		zoom.style.left = x + "px"; zoom.style.top = y + "px";
	}
	ov.addEventListener("mouseover", function(e) {
		if(touch) return;
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) { zoom.style.display = "none"; return; }
		var src = item.querySelector("img").getAttribute("src");
		if(zoom.getAttribute("src") != src) zoom.setAttribute("src", src);
		zoom.style.display = "block";
		placeZoom(e);
	});
	ov.addEventListener("mousemove", function(e) { if(zoom.style.display == "block") placeZoom(e); });
	ov.addEventListener("mouseleave", function() { zoom.style.display = "none"; });

	ov.addEventListener("click", function(e) {
		if(e.target === ov || e.target.id == "artPickerClose") { closeArtPicker(); return; }
		var pm = e.target.closest ? e.target.closest("[data-pmode]") : null;
		if(pm) { pmode = pm.getAttribute("data-pmode"); renderMode(); return; }
		var cpEl = e.target.closest ? e.target.closest("[data-copy]") : null;
		if(cpEl) { target = +cpEl.getAttribute("data-copy"); renderMode(); return; }
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) return;
		var key = item.getAttribute("data-art");
		var msg = document.getElementById("artPickerMsg");
		if(replace)
		{
			zoneArr(replace.zone)[replace.index] = withArt(card, key);
			showAlldeck();
			closeArtPicker();
			return;
		}
		if(pmode == "rep" && copies[target])
		{
			zoneArr(copies[target].zone)[copies[target].index] = withArt(card, key);
			showAlldeck();
			copies = deckCopies(card);
			if(target >= copies.length) target = 0;
			renderMode();
			if(msg) msg.textContent = "已替換成：" + key;
			return;
		}
		var before = heroArr.length + mainArr.length + sideArr.length;
		pendingArtKey = key;
		try { addDeck({alt: card[ID]}); } finally { pendingArtKey = null; }
		if(heroArr.length + mainArr.length + sideArr.length > before)
		{
			if(msg) msg.textContent = "已加入：" + key;
			if(!modeBar) { closeArtPicker(); openArtPicker(card, null); var m2 = document.getElementById("artPickerMsg"); if(m2) m2.textContent = "已加入：" + key; }
			else { copies = deckCopies(card); renderMode(); }
		}
		else if(copies.length)
		{
			pmode = "rep"; renderMode();
			if(msg) msg.textContent = "無法再加入，已切換成「替換」：選要換的那張，再點卡圖";
		}
	});
	document.addEventListener("keydown", artPickerKey);
}

var pendingArtKey = null;

function artPickerKey(e) { if(e.key == "Escape") closeArtPicker(); }

function closeArtPicker()
{
	var ov = document.getElementById("artPicker");
	if(ov) ov.parentNode.removeChild(ov);
	document.removeEventListener("keydown", artPickerKey);
}
