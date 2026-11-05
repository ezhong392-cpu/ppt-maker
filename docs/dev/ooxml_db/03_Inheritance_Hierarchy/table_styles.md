# [03] 全域表格樣式庫 (Table Styles) - a:tblStyleLst

`a:tblStyleLst` 位於 `/ppt/tableStyles.xml`，定義了整份簡報中所有預設表格的視覺格式。

## 1. 根元素與命名空間 (Root Element)

*   **根元素**：`<a:tblStyleLst>`
*   **命名空間**：`xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"`

---

## 2. 核心架構元件

### 表格樣式節點 (Table Style - `<a:tblStyle/>`)
每個節點包含：
- **`styleId`**：唯一的 GUID 字串，用於表格物件引用。
- **`wholeTbl`**：整個表格的預設屬性。
- **`band1H`, `band2H`, `band1V`, `band2V`**：橫向與縱向斑馬紋樣式。
- **`firstRow`, `lastRow`, `firstCol`, `lastCol`**：首列、末列、首欄、末欄的特化樣式。

---

## 3. PptxGenJS 關聯與限制

在 `PptxGenJS` 中，目前大部分表格樣式是由程式碼動態生成的。如果你需要使用 PowerPoint 原生的「表格樣式」功能，必須在 `tableStyles.xml` 中手動定義一個特定的 GUID，並在 `slide.xml` 的表格物件中進行參照。

> [!CAUTION]
> **AI 安全守則**：
> 1. 表格樣式 ID (GUID) 必須與投影片中的表格物件引用 (`<a:tableStyleId>`) 絕對一致。
> 2. `tableStyles.xml` 的命名空間必須使用 `xmlns:a`，這屬於 DrawingML 的範疇。
