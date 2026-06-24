# 配方 r10：OOXML 原生漸層填充 (Native Gradient Fill)

## 辨識條件
- 形狀（如卡片、圓角矩形、圓形）需要漸層色彩填充。
- SVG/CSS 中定義為 `linear-gradient`。

---

## 核心能力速查

| 漸層類型 | OOXML/pptxgenjs 支援度 | 處理策略 |
|---|---|---|
| **linear-gradient** (線性漸層) | ✅ **完全支援** | 映射至 `fill: { type: 'gradient', angle: X, stops: [...] }` |
| **多色漸層** (2-4 個 stops) | ✅ **完全支援** | 逐一加入 `stops` 陣列中即可 |
| **漸層角度** (angle) | ✅ **完全支援** | `angle` 屬性（0=左至右, 90=上至下, 45=對角線） |
| **radial-gradient** (放射漸層) | ✅ **支援 (後置替換)** | ❌ 禁止截圖。映射至 `radial` 類型，由後置處理轉換為 DrawingML (參照 r11) |
| **stop-opacity** (漸層透明度) | ❌ **不支援** | ❌ 禁止直接截圖。必須先與背景色預混，轉換為純色 stops (見下方說明) |
| **conic-gradient** (角漸層) | ❌ **不支援** | 允許走 `SCREENSHOT_SINGLE`，或以多個圓弧/扇形 path 疊加 |

---

## 標準漸層 Manifest 模板

### 範例：從 0 度（左到右）藍綠漸層卡片

```json
{
  "id": "gradient-card-hero",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r10_gradient_fill.md → linear-gradient → gradFill stops",
  "ooxml": {
    "shapeType": "ROUNDED_RECTANGLE",
    "x_px": 100, "y_px": 100, "w_px": 400, "h_px": 250,
    "fill": {
      "type": "gradient",
      "angle": 0,
      "stops": [
        { "color": "2DC8C8", "offset": 0 },
        { "color": "1A8080", "offset": 100 }
      ]
    },
    "rectRadius": 0.12
  }
}
```

---

## 關鍵換算說明

### 1. 漸層角度 (angle) 對應關係

- CSS `to right` 或 `90deg`（由左向右） ➡️ pptxgenjs `angle: 0` (或 270，視原生方向，通常使用 `0` 即可)
- CSS `to bottom` 或 `180deg`（由上至下） ➡️ pptxgenjs `angle: 90`
- CSS `45deg`（左下到右上對角線） ➡️ pptxgenjs `angle: 45`

### 2. stop-opacity 透明漸層的「背景預混」演算法

PPT 漸層的 stops 不支援獨立的 opacity 屬性。當 SVG 包含 `stop-opacity` 時，必須用以下公式計算出預混後的純色：

$$\text{ResultColor} = \text{StopColor} \times \text{opacity} + \text{BackgroundColor} \times (1 - \text{opacity})$$

#### 實操範例：
- 原始漸層：`linear-gradient(#FF6B6B 0%, rgba(255, 107, 107, 0) 100%)`
- 底色（簡報背景）：`#F5F0EC` (RGB: 245, 240, 236)
- Stop 0 (offset 0): `#FF6B6B` (Opacity = 1.0) ➡️ 保持 `#FF6B6B`
- Stop 1 (offset 100): `rgba(255,107,107,0)` (Opacity = 0.0)
  - 計算：$255 \times 0 + 245 \times 1 = 245$ ($F5$)
  - 計算：$107 \times 0 + 240 \times 1 = 240$ ($F0$)
  - 計算：$107 \times 0 + 236 \times 1 = 236$ ($EC$)
  - 混色結果：`#F5F0EC` (與背景完全融合)
- 最終 OOXML 漸層 `stops`:
  ```json
  "stops": [
    { "color": "FF6B6B", "offset": 0 },
    { "color": "F5F0EC", "offset": 100 }
  ]
  ```
  這能在簡報中原生呈現出完美的「漸隱至背景」視覺效果，且**完全可編輯、免截圖**！

---

## 證據路徑
- `pptxgenjs/types/index.d.ts: ShapeProps` ➡️ `fill` (type: 'gradient')
- `r3_card_panel.md` ➡️ 情況 E
