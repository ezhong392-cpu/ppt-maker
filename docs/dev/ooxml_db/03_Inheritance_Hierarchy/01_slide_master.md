# [03] 投影片母片 (Slide Master) - p:sldMaster

`p:sldMaster` 是簡報視覺規範的最頂層。它定義了所有繼承版面 (Layouts) 的預設外觀、文字樣式樹與共有物件（如 Logo 浮水印）。

## 1. 根元素與命名空間 (Root Element)

*   **根元素**：`<p:sldMaster>`
*   **命名空間**：`xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`

---

## 2. 核心架構元件

AI 必須特別注意母片內的以下兩個結構：

### 共通投影片資料 (Common Slide Data - `<p:cSld/>`)
包含母片上的靜態背景、裝飾圖案、以及**全域定位的佔位符樣式**（Title, Date, Footer）。

### 文字樣式樹 (Text Styles - `<p:txStyles/>`)
定義了所有 9 層本文清單 (Body Levels) 的字體、縮排與符號預設。
- **冷熱分離提示**：此類數據通常靜態儲存在 `static_mapping.json` 中。

---

## 3. 繼承影響

- **全域性**：當你在 `p:sldMaster` 更改標題顏色為紅色，除非下層 Layout 有明確覆蓋，否則所有投影片標題都會變成紅色。
- 共用 Logo 存在母片的 `p:cSld/p:spTree`，以 `p:pic/p:blipFill/a:blip/@r:embed` 解析母片的圖片關聯。母片、版面和頁面由各自的 `.rels` 串接，詳見 [多套母片與匯入](master_package.md)。
- 母片、版面或投影片的原生背景是 `p:cSld` 內、`p:spTree` 前的 `p:bg/p:bgPr`，可使用 `a:solidFill` 或 `a:gradFill`。使用母片或版面背景時，編譯器會移除頁面原有的背景節點，讓下層繼承。
- 母片與版面以 `p:hf` 設定日期、頁尾與投影片編號，對應的預留位置類型為 `dt`、`ftr`、`sldNum`。投影片編號的文字使用 `a:fld type="slidenum"`。
- 段落預設由 `p:txStyles/p:titleStyle` 和 `p:bodyStyle` 的 `a:lvl1pPr` 至 `a:lvl9pPr` 提供，頁內 `a:pPr/@lvl` 從 0 起算。頁內字型或段落屬性若有直接設定，會影響繼承結果。
