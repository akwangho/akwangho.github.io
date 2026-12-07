---
name: shengzi-lookup
description: >-
  為國語課本生字建立「a 成語／b 四字語詞／c 語詞」對照表：查教育部《成語典》與
  《重編國語辭典修訂本》，每個生字最多 3 個選項並標一個★建議，且必須避開課本
  已出現的詞語。Use when 更新 ch/shengzi.html、查生字造詞、維護禁用詞清單，或
  需要新增「不能使用／查不到」的查找規則。
---

# 生字成語／語詞查找

這份 SKILL 用來產生與維護 [`ch/shengzi.html`](../../shengzi.html)：把課本生字整理成
**a 成語 → b 四字語詞 → c 語詞** 的三層對照表，每個選項都連回教育部辭典。

**最高原則：課本已經出現的詞，一律不查、不列。** 清單在
[`exclusions.md`](exclusions.md)，查找前先讀它。

## 一、分類規則

| 類 | 內容 | 主要來源 | 字數 |
|---|---|---|---|
| a | 成語（有典故／出處） | 《成語典》**正文**優先 | 4 字 |
| b | 四字語詞（含四字格、非成語） | 《重編國語辭典修訂本》 | 4 字 |
| c | 一般語詞 | 《重編國語辭典修訂本》 | 2–3 字 |

- 每個生字**最多 3 個**，順序固定 a → b → c，一列一個。
- 每個生字**恰好一個 ★**：以「常見、好寫、盡量四個字、適合小學生」為原則。
- 沒有合適的成語就讓 a 從缺（顯示「—」），**不要硬湊**；在表頭註明原因。
- 注音用教育部格式：輕聲 `˙` 放在音節前（例：`˙ㄋㄧㄡ`），聲調符號用 `ˇˋˊ`。
- 釋義改寫成 15–30 字白話，不要整段照抄古文書證。
- ★ 要附「建議原因」（頁面上點 ★ 顯示），說明為什麼挑它、為什麼不用課本詞。

## 二、核心禁令：不得使用課本詞

1. **課本詞的來源**：課文、語詞表、習作、生字造詞、教育百科該課「生字詞彙表」，
   以及老師／使用者提供的清單。
2. 以 [`exclusions.md`](exclusions.md) 為**唯一禁用清單**，逐字比對。
3. 比對規則（任一成立就換掉）：
   - 與清單詞**完全相同**。
   - 清單詞是選項的**子字串**（課本有「鬧彆扭」→ 不可用「彆扭」）。
   - **倒裝、同義改寫**（課本有「光明磊落」→ 不可用「磊落光明」）。
4. 例外：`exclusions.md` 的「允許的衍生詞」表格可放獨立詞條（例：AABB 重疊形
   「磊磊落落」）；放進去要寫理由，並在★原因說明課本詞已出現。
5. 允許在★原因或表頭註解提到課本詞，用來說明「課本已出現，所以改挑……」
   ——但**選項本身**不可使用。
6. 發現新的課本詞：**先**更新 `exclusions.md`，**再**重新查找，不要只改頁面。

## 三、資料來源與 URL

```text
成語典搜尋
https://dict.idioms.moe.edu.tw/idiomList.jsp?idiom=<URL編碼>&qMd=0&qTp=1&qTp=2

成語典檢視
https://dict.idioms.moe.edu.tw/idiomView.jsp?ID=<ID>&q=1

重編搜尋
https://dict.revised.moe.edu.tw/search.jsp?word=<URL編碼>

重編檢視
https://dict.revised.moe.edu.tw/dictView.jsp?ID=<ID>&q=1&word=<URL編碼>

教育百科（生字詞彙表）
https://pedia.cloud.edu.tw/Bookmark/Textword?category=%E5%9C%8B%E8%AA%9E&degree=5&year=113_1
https://pedia.cloud.edu.tw/Bookmark/TCollection?TextNameId=<TextNameId>
```

- 生字順序、該課語詞，優先用教育百科的「生字詞彙表」核對。
- 成語典條目若標 `[修訂本參考資料]` 是**附錄**，可當 b／c 的參考，但 a 盡量取 `[正文]`。
- 只採用教育部網站；不要用一般成語網站、簡體網站或內容農場。

## 四、查找流程

1. **建禁用清單**：取得該課生字與語詞，補進 `exclusions.md`。
2. **逐字搜尋**：成語典（a）→ 重編（b／c），把候選 ID、詞、注音記下來。
3. **過濾**：禁用詞、倒裝／同義改寫、過度冷僻、負面不雅、非教育部來源。
4. **選 3 個＋1 個★**：照「常見、好寫、四字」排序。
5. **抓資料**：用 `meta[name=Description]` 取得官方注音與釋義，再改寫成白話。
6. **產生頁面**：更新 `ch/shengzi.html`（表格、連結、★ 原因、從缺註記）。
7. **驗收**：
   - 跑 `python3 ch/skills/shengzi-lookup/check_exclusions.py`（0 命中）。
   - 每個連結的 `meta` 標題與詞相符、ID 正確。
   - a／b／c 字數與分類正確，每字只有一個 ★。
   - iPad 寬度可讀、★ 點擊只顯示原因、不跳頁。

## 五、教育部網站連線技巧

第一次沒有 cookie 的請求，常回 `200` 但 **0 byte**；帶 cookie jar 重試即可。

```python
import http.cookiejar, urllib.request, re, html, time

cj = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
op.addheaders = [("User-Agent", "Mozilla/5.0")]

def get(url, tries=5):
    for _ in range(tries):
        try:
            body = op.open(url, timeout=30).read().decode("utf-8", "ignore")
        except Exception:
            body = ""
        if body and len(body) > 3000:
            return body
        time.sleep(1.2)
    return body

s = get("https://dict.revised.moe.edu.tw/dictView.jsp?ID=56727&q=1")
m = re.search(r'<meta name="Description" content="([^"]*)"', s)
print(html.unescape(m.group(1)))
# 字詞:鬧彆扭,注音:ㄋㄠˋ　ㄅㄧㄝˋ　˙ㄋㄧㄡ,釋義:……
```

- 重編的 `Description` 格式是 `字詞:…,注音:…,釋義:…`。
- 成語典的 `Description` 格式是 `成語: … [正文],注音: …,釋義: …`。
- 連續查詢請加 `sleep`，避免被擋。

## 六、查找限制與禁用資料（可持續追加）

> **append-only**：有新規則直接加在最後，寫上日期；不要刪舊規則。

- **2026-12-07** 課本已出現的詞不得作為選項（含子字串、倒裝、同義改寫）。
- **2026-12-07** 成語典 `[修訂本參考資料]` 屬附錄，a 類優先選 `[正文]`。
- **2026-12-07** 沒有合適成語就從缺，不可用四字語詞硬塞進 a。
- **2026-12-07** 不可用非教育部來源（一般成語網站、簡體網站、內容農場）。
- **2026-12-07** 不可用過度冷僻或負面不雅的詞（例：潑婦罵街）當★。
- **2026-12-07** 同一個字的不同義項可以接受（例：營→軍營／露營），但不可因此重複課本詞。

## 七、如何擴充

| 要新增的東西 | 改哪裡 |
|---|---|
| 新的課本禁用詞 | `exclusions.md` 表格加一列（詞、來源、日期、備註） |
| 新的查找限制／不能用的資料 | 第六節末尾加一條，寫日期 |
| 新的分類或字數規則 | 第一節表格加一列，並同步修改頁面產生邏輯 |
| 新的資料來源 | 第三節加 URL 範本，註明是正文還是附錄 |
| 新的驗收項目 | 第四節第 7 步加一條，必要時擴充 `check_exclusions.py` |

改完後**一定重跑**：

```bash
python3 ch/skills/shengzi-lookup/check_exclusions.py
```

## 八、變更紀錄

- **2026-12-07** 建立。從 `ch2/` 整併進 `ch/`，禁用詞清單獨立成 `exclusions.md`。
