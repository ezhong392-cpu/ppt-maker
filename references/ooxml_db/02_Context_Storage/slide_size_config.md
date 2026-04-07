# [02] 簡報尺寸規格 (Slide Size) - p:sldSz

`p:sldSz` 定義了投影片的物理尺寸，這是所有元素座標換算的基準。

## 1. 座標單位 (EMU: English Metric Units)

在 Open XML 中，座標並非像素 (px) 或公分 (cm)，而是使用 **EMU**。

*   **1 inch = 914,400 EMUs**
*   **1 cm = 360,000 EMUs**

---

## 2. 標準寬高 (Dimensions)

AI 應始終使用以下預定義數值：

### 16:9 (預期標準)
用於高解析度寬螢幕顯示器。
- **寬度 (cx)**：`12192000` (13.333 inches)
- **高度 (cy)**：`6858000`  (7.500 inches)

### 4:3 (Legacy)
傳統商務與學術簡報。
- **寬度 (cx)**：`9144000`  (10.000 inches)
- **高度 (cy)**：`6858000`  (7.500 inches)

---

## 3. 實戰建議 (Best Practices)

- **座標映射**：當 `PptxGenJS` 使用 `x: 1, y: 1` 這種英吋數值時，其引擎內部會自動將 1 乘以 914,400 以產生底層 XML。
- **絕對定位**：PPT 不需要響應式佈局 (Responsive Layout)，座標是絕對的。如果你需要將物件放在最右下角，座標應精確設為 `x = cx - width, y = cy - height`。

> [!IMPORTANT]
> **AI 除錯提示**：
> 若簡報輸出後，物件比例發生嚴重變形，請檢查 `presentation.xml` 中的 `<p:sldSz type="screen16x9"/>` 標籤下的 `cx` 與 `cy` 是否有被人為修改。
