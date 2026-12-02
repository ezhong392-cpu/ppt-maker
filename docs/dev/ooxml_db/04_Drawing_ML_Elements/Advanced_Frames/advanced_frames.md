# [04] 進階框架 (Advanced Frames) - c:chartSpace / d:dataModel

這些是高度專業化且結構複雜的 OOXML 區塊，通常涉及多個 XML 檔案的交互。

## 1. 統計圖表 (Statistics Chart - `<c:chartSpace>`)

圖表是透過 `p:graphicFrame` 嵌入的，其核心內容位於獨立的 `chartN.xml` 中。
- **`<c:plotArea>`**：繪圖區域核心。
  - `<c:lineChart>` / `<c:barChart>`: 圖表類型。
- **`<c:ser>` (Series)**：單個數據數列。
  - `<c:tx>`: 數列名稱。
  - `<c:val>` / `<c:cat>`: 數值與類別軸標籤。
- **屬性**：
  - `idx`: 數列索引。
  - `order`: 繪圖順序。

目前編譯的柱狀圖與折線圖以 `a:graphicData/c:chart/@r:id` 解析投影片 `.rels` 的 `chart` 關聯。`c:chartSpace/c:externalData/@r:id` 則解析 **圖表自己的 `.rels`**，透過內部 `package` 關聯指向 `ppt/embeddings/` 內的 XLSX。繪圖保留類別與數值快取，PowerPoint 的「編輯資料」則開啟內嵌工作簿。已驗證修改工作簿後圖表更新，以及儲存重開後仍可編輯。

---

## 2. 關係圖形 (SmartArt - `<d:dataModel>`)

SmartArt 在 OOXML 中分為 `data`, `layout`, `style`, `color` 四個部件。
- **`<d:pt>` (Point)**：定義節點資料。
  - `<d:prstGeom>`: 指向 01 圖層的幾何定義。
- **`<d:cxn>` (Connection)**：定義節點之間的父子/同級關係。
- **`<d:layoutDef>` (Layout Definition)**：決定點與連線如何排列（如階層式、循環式、流程圖）。

---

## 3. 嵌入對象 (Embedded Objects - `<p:oleObj>`)

- 用於嵌入 Excel 工作表、PDF 或其他的外部檔案。
- **`<v:shape>`**：通常是 OLE 對象的圖示 (Icon) 或預覽視窗。
- **`TargetMode="External"`**：與 01 層級的 OPC 規則一致，所有指向實體檔案以外的參照需標註為 External。

> [!CAUTION]
> **AI 安全守則**：
> 1. 請依 `r:id` 的來源 XML 檢查該部件自己的 `.rels`。
> 2. SmartArt 的結構非常容易出錯，AI 應優先考慮使用 `pptxgenjs` 的內建 API 封裝，而非手動拼貼 XML。
