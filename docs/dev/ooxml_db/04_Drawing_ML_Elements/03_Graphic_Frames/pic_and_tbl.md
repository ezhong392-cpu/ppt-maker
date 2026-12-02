# [04] 圖片與表格框架 (Picture & Table Frames) - p:pic / a:tbl

Graphic Frame 是一個容器節點，用於封裝非純文字或幾何形狀的複雜媒體內容。

## 1. 圖片部件 (Picture - `<p:pic>`)

所有嵌入的圖像都透過 `blipFill` 屬性與 `rId` 關聯。
- **`<p:blipFill>`**：圖片填充核心。
  - `<a:blip r:embed="rId..."/>`: 指向媒體檔案的顯式關聯。
- **`<a:stretch>` / `<a:tile>`**：定義圖片在容器中的填充模式。
- **屬性**：
  - `srcRect`: 定義圖片裁剪 (Cropping) 區域（L, T, R, B 偏移百分比）。

---

## 2. 表格部件 (Table - `<a:tbl>`)

表格結構必須嚴格遵循列、列、儲存格的巢狀關係。
- **`<a:tr>` (Table Row)**：列，包含一個或多個儲存格。
- **`<a:tc>` (Table Cell)**：儲存格。
  - `<a:txBody>`: 儲存格內的文字內容。
  - `<a:tcPr>`: 儲存格屬性（如邊框、填充、垂直對齊）。
- **屬性**：
  - `a:tr/@h` 指定列高，`a:tblGrid/a:gridCol/@w` 指定欄寬。
- 原生表格的資料放在投影片 XML 的 `a:tbl` 中，直接修改儲存格就會改動該表格。圖表另有自己的內嵌工作簿，詳見 [圖表框架](../Advanced_Frames/advanced_frames.md)。

---

## 3. 圖形框架 (Graphic Frame - `<p:graphicFrame>`)

這是一個最頂層的容器。
- **`<a:graphicData uri="...">`**：
  - 表格：`http://schemas.openxmlformats.org/drawingml/2006/table`
- 投影片的原生圖片通常是同一繪圖樹內獨立的 `p:pic`。

> [!CAUTION]
> **AI 安全守則**：
> 1. 表格數據必須為完整的 `n x m` 結構，若儲存格數量不匹配（例如某一行少了 `<a:tc>`），PPT 可能會無法開啟或內容位移。
> 2. 合併儲存格 (`vMerge` / `hMerge`) 必須與 `PptxGenJS` 的 `merge` 參數嚴格對應。
