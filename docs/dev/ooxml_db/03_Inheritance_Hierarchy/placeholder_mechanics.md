# [03] 佔位符繼承機制 (Placeholder Mechanics) - p:ph

佔位符 (`<p:ph>`) 是 PresentationML 的核心特性，它讓簡報能透過母片統一控制所有頁面的視覺，而非手動調整每張投影片。

## 1. 繼承鏈條 (The Inheritance Chain)

屬性的搜尋順序如下（由左至右）：
**投影片實例 (Slide) ➔ 版面配置 (Slide Layout) ➔ 投影片母片 (Slide Master)**

如果投影片實例沒有明確定義某個屬性（如字體大小），它會自動向上追溯，直到找到為止。

---

## 2. 匹配規則 (Matching Logic)

AI 在建立內容時，必須透過以下兩個屬性來連結繼承對象：

### A. 依類型匹配 (By Type)
適用於標準預定義區域：
- `title`：主標題
- `subTitle`：次標題
- `body`：本文內文
- `dt`：日期與時間 (Date/Time)
- `ftr`：頁尾 (Footer)
- `sldNum`：投影片編號 (Slide Number)
- `ctrTitle`：置中標題 (Centered Title)

### B. 依索引匹配 (By Index - `idx`)
當同一頁面有多個相同類型的佔位符（例如：兩個本文框）時，使用 `idx` 字串作為唯一標記，確保子投影片對應到正確的母片區域。

---

## 3. 實戰建議 (Best Practices)

編譯器可產生 `pic`、`tbl`、`chart` 與通用 `obj` 預留位置。版面用 `p:sp` 宣告 `p:nvSpPr/p:nvPr/p:ph` 及位置，空白投影片實例以同一 `idx` 繼承。桌面 PowerPoint 已驗證從版面新增頁面，以及在一般檢視由圖示插入圖片、表格和帶內嵌工作表的圖表，儲存重開後三者仍可編輯。

- **減少硬編碼**：AI 在產生 `PptxGenJS` 時，應優先使用佈局定義中的 `placeholder` 參數，而非在每頁手動設定 `x, y, w, h`。
- **一致性**：當你需要變更全公司的簡報風格時，只需修改 `slide_master.md` 對應的 `<p:ph type="title">` 樣式，整份簡報即會自動連動。

> [!CAUTION]
> **AI 安全守則**：
> 1. 如果你在 Slide 層級「手動刪除」了繼承來的樣式並重新設定，這會產生一個強制的屬性覆蓋，導致母片更新時該元素無法同步。
> 2. 無效的 `idx` 參照會導致投影片渲染時跳回預設的 Arial 18pt 黑字，這是最常見的版面跑版原因。
