# [04] 形狀幾何與變換 (Shape Geometry & Transforms) - a:xfrm / a:prstGeom

DrawingML 的形狀定義由三個核心組件組成：空間變換、預設幾何、以及基礎屬性。

## 1. 2D 空間變換 (2D Transform - `<a:xfrm>`)

定義物件在投影片上的物理位置與大小。
- **`<a:off x="..." y="..."/>`**：偏移量。
  - `x`: 距離左邊緣的 EMU 數值。
  - `y`: 距離頂部邊緣的 EMU 數值。
- **`<a:ext cx="..." cy="..."/>`**：尺寸 (Extents)。
  - `cx`: 物件寬度的 EMU 數值。
  - `cy`: 物件高度的 EMU 數值。
- **屬性**：
  - `rot`: 旋轉角度（60,000 為 1 度）。
  - `flipH / flipV`: 水平或垂直翻轉。

---

## 2. 預設幾何形狀 (Preset Geometry - `<a:prstGeom>`)

OOXML 定義了多種預設形狀，AI 應使用 `prst` 屬性來指定。
- **常見類型**：
  - `rect`: 矩形 (最常用)
  - `oval`: 圓形/橢圓
  - `roundRect`: 圓角矩形
  - `line`: 直線
- **`<a:avLst>` (Adjustment Value List)**：用於調整形狀的特定參數（如圓角矩形的圓角率）。

---

## 原生連接線與物件識別

編譯器把可編譯 SVG 物件的 `id` 寫成 PowerPoint 的 `p:cNvPr/@name`。各物件另有同頁唯一的數字 `p:cNvPr/@id`。原生直線為 `p:cxnSp`，兩端以 `p:cNvCxnSpPr` 下的 `a:stCxn`／`a:endCxn` 參照目標的數字 ID，`idx` 指定目標幾何上的連接點。自訂幾何的連接點由 `a:cxnLst` 定義。PowerPoint 已驗證拖動節點時連接線仍附著。

## 3. 形狀屬性 (Shape Properties - `<a:spPr>`)

這是控制視覺效果的核心節點。
- **`<a:solidFill>`**：單色填充。內含 `<a:srgbClr val="FFFFFF"/>`。
- **`<a:ln>` (Line Style)**：
  - `w`: 線條寬度（Emu）。1 pt = 12,700 EMUs。
  - `<a:solidFill>`: 線條顏色。
- **`<a:effectLst>` (Effects)**：
  - `<a:outerShdw>`: 外陰影。

> [!IMPORTANT]
> **AI 除錯提示**：
> 在 `PptxGenJS` 中，如果你設定 `rect`，引擎會自動產生對應的 `prst="rect"`。若你需要自定義形狀，則需改用 `<a:custGeom>`，這通常需要更複雜的路徑指令 (`<a:pathLst>`)。
