# [03] 版面配置 (Slide Layout) - p:sldLayout

`p:sldLayout` 是特定類型的投影片模板（如：標題頁、雙欄比較頁），它繼承自母片，並定義了佔位符的空間佈局。

## 1. 根元素與命名空間 (Root Element)

*   **根元素**：`<p:sldLayout>`
*   **命名空間**：`xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`

---

## 2. 核心架構元件

### 佔位符定義 (Placeholder Definition - `<p:ph/>`)
這是 Layout 的關鍵。它指明了對應到母片中哪個 `type` 與 `idx`。
- **冷熱分離提示**：常見的版面名稱與其佔位符編號，建議儲存在 `template_coordinates_db.json` 以便快速讀取。

### 版面名稱與覆寫

- 具名版面使用 `p:cSld/@name`，供 PowerPoint 的版面選單顯示。
- `p:sldLayout/@showMasterSp="0"` 隱藏共用母片圖稿，版面自己的圖稿仍可顯示。
- 版面可提供自己的 `p:cSld/p:bg`，也可用 `p:clrMapOvr/a:overrideClrMapping` 重對應主題色槽。編譯器同步寫入套用此版面的頁面，讓版面圖稿與頁面物件都採用同一對應。驗收已確認版面色彩及背景覆寫的範圍。

---

## 3. 繼承模型 (Inheritance)

- **顯式覆蓋**：若 Layout 中定義了標題位置為置中，這會覆蓋母片原本的靠左對齊。
- **物件共用**：Layout 不需要重新繪製 Logo，它會自動讀取母片的 `<p:cSld/>` 背景。

> [!CAUTION]
> **AI 安全守則**：
> 1. 版面由自己的 `.rels` 指回 `slideMaster`，母片則用 `p:sldLayoutId/@r:id` 明確列出版面。
> 2. 當 AI 需要新增投影片時，必須先確認目地版面 (Layout) 是否已在 `[Content_Types].xml` 註冊。
