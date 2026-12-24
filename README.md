# WOWTCG_deckeditor

World of Warcraft TCG（魔獸世界卡牌遊戲，2006～2013）的組牌器，以 WIXOSS_deckeditor 為基礎改寫。

## 使用方式
直接用瀏覽器開啟 `index.html`。

- 搜尋結果點一下 → 加入牌組（已有英雄時要先移出，才能放入另一張）；加到主牌組或備牌依「加入到」的選擇，左右鍵相同
- 牌組中點一下 → 移除；右鍵 → 再加一張
- 滑鼠移到卡片上顯示大圖與效果；按住 ALT 可鎖定預覽；英雄可按「看背面」
- 點預覽大圖（或 ALT＋點牌組的卡）→ 選擇該卡的其他版本（再錄／異圖）
- 「只顯示目前英雄／牌組可用的卡」：依英雄的陣營、職業、天賦、種族、專業，以及牌組已放的 Talent／Reputation 過濾（預設不勾選；英雄卡一律列出）
- 關鍵字：空白 = AND，`"片語"` 用引號；職業／種族／種類可用中文（例：`戰士 protector`）
- Deck Code：匯出／匯入、下載 CSV、存到 Deck List (localStorage)；也能貼上「`4 卡名`」格式的文字牌表
- Card List 可複製文字牌表；Comment：每張卡可寫備註，可匯出／匯入 JSON

## 卡片搜尋頁（search/index.html）
手機友善，可安裝成 App；牌組與註解和 `index.html` 共用（localStorage）。

- 搜尋語法：`t:`種類 `f:`陣營 `c:`職業 `r:`種族 `ta:`天賦 `d:`傷害類型 `p:`專業 `s:`系列代碼 `is:`標記；`cost` `atk` `hp` `def` `strike` 可用 `= > >= < <= !=`。例：`t:ally c:戰士 cost<=3`、`r:"night elf"`、`is:unlimited`
- 底部牌組列：展開時點卡＝加入（主牌組／備牌可切換），長按＝看詳細；長按牌組裡的卡＝換版本
- 匯入可貼 Deck Code 或「`4 卡名`」文字牌表
- 更新檔案後要把 `search/sw.js` 的 `CACHE` 版本往上加

## 構築規則
依 Comprehensive Rules v7.4 第 100 節。

- 加卡時只擋張數：英雄 1、同名卡 4（主牌組＋備牌合計，Unlimited 除外）、備牌 10；主牌組最少 60、無上限
- 其他只提示不阻擋：英雄不能用的卡（橘色虛線框）、Classic 禁止卡（紅色實線框）、Talent 只能一系、Reputation 只能一種、陣營混用、備牌不足 10 張
- 有「Deckbuilding:」文字的英雄（Monster／Scourge／Raid 英雄等）依各自的限制判斷
- 禁止卡取自 cardcarp-wow 的 `data/format`；該資料集註明賽制資料尚未完整

## 檔案
- `js/card_info.js`：卡片資料（由 `tools/build_card_info.py` 產生）
- `js/common.js`：兩個頁面共用的卡圖、構築規則、Deck Code 解析
- `js/function.js`：`index.html` 專用；`search/app.js`：搜尋頁專用

## 資料
- 卡片資料：[cardcarp-wow](https://github.com/yeahben/cardcarp-wow)（MIT-0，2026-12-12 版）。收構築用的 5798 種卡（7086 個版本、106 個系列），不含 Token 與 Raid boss 用卡
- 卡圖：外連 CardCarp（`storage.cardcarp.com`，縮圖 480×670／大圖 745×1040）；讀不到時改用文字卡
- 卡號 = 系列代碼＋收集編號（例：`HOA-185`），系列代碼為本站自訂

更新資料：

```
git clone --depth 1 https://github.com/yeahben/cardcarp-wow.git
pip install pyyaml
python tools/build_card_info.py <cardcarp-wow 路徑>
```

## Release note
20261224 v1.05
1. search/：卡圖讀取失敗時自動重試（隔 1.5／4／8 秒，仍失敗則捲回畫面時再試），修正手機快速滑動時部分卡圖讀不出來

20261224 v1.04
1. 補上 BEP10-001、WOE-189 的卡圖（CardCarp 沒有圖，改用 Warcraft Wiki 掃描圖；`IMG_FIX`）。
2. BEP10-001 是 The Lich King 的改名異圖版，顯示卡面卡名 Lord of Icecrown，也可用此名搜尋（`ART_NAME`）。
3. 選英雄後卡池不再自動改變：「只顯示目前英雄／牌組可用的卡」預設不勾選，勾選時也照樣列出英雄。
4. search/ 新增稀有度篩選：勾選後列出該稀有度的各個版本。

20261223 v1.03
1. search/ 卡片搜尋頁：卡片詳細頁可左右滑切換上一張／下一張(往左滑＝下一張、往右滑＝上一張；短距離、上下或斜向滑動不會切換)

20261222 v1.02
1. 搜尋結果按右鍵改為依「加入到」的選擇加入（原本固定加入備牌）。
2. 牌組已有英雄時不再直接取代，要先移出才能放入另一張。

20261222 v1.01
1. 新增 `search/index.html`：手機版卡片搜尋＋組牌。
2. 卡片資料與版本選擇不再標示收錄系列、稀有度（篩選功能保留）。

20261222 v1.00
1. First release.
