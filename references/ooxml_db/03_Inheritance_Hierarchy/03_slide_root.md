# [03] 投影片實例 (Slide Root) - p:sld

`p:sld` 是投影片體系的終端節點。它包含了一張投影片所有的特定物件、覆蓋樣式與與內容。

## 1. 根元素與命名空間 (Root Element)

*   **根元素**：`<p:sld>`
*   **命名空間**：`xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`

---

## 2. 核心架構元件

### 共通投影片資料 (Common Slide Data - `<p:cSld/>`)
包含所有形狀 (`sp`)、圖片 (`pic`)、表格及佔位符實例。
- **冷熱分離提示**：具體的物件標籤規範，請參考 `04_Drawing_ML_Elements/`。

### 備註關聯 (Notes Relationship - `<p:notes/>`)
投影片通常隱含地關聯到一個 `<notesSlide/>`。

### 顏色對應覆蓋 (Color Map Overrides - `<p:clrMapOvr/>`)
如果該投影片需要不同於主題的色盤，可以在此處覆蓋。

---

## 3. 繼承機制 (The Terminal Node)

- **絕對權優先**：如果在 `p:sld` 中明確設定了文字為藍色，則母片與版面配置中的紅色設定將被忽略。
- **輕量化建議**：如果物件在 Layout 中已經存在，投影片本身僅需提供過渡數據或變更內容，而不需要重新定義座標。

> [!CAUTION]
> **AI 安全守則**：
> 1. 投影片必須與一個 `sldLayout` 建立隱式關聯 (`rels`)。
> 2. `p:sld` 的檔名 (如 `slide1.xml`) 必須與 `presentation.xml` 中的 `rId` 順序嚴格一致。
