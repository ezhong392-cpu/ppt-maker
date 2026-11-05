# 配方 r9: SVG 屬性至 OOXML Mapping 對照表 (SVG to DrawingML Attribute Map)

> **使用時機**：在對 SVG 進行元素拆解（`r8_svg_decomposition.md`）或將複雜向量轉譯為 DrawingML 屬性時。

---

## 🎨 填色與透明度 (Fill & Transparency)

| SVG 屬性 | DrawingML 屬性 / 實作方式 | 換算公式 / 說明 |
|---|---|---|
| `fill="none"` | `fill: { type: "none" }` | 移除形狀填滿 |
| `fill="#HEX"` | `fill: { color: "HEX" }` | 標準單色填充 |
| `opacity="val"` | `fill: { color: "HEX", transparency: T }` | $T = (1 - val) \times 100$ (全域透明度) |
| `fill-opacity="val"` | `fill: { color: "HEX", transparency: T }` | $T = (1 - val) \times 100$ (僅影響填滿色) |

> [!WARNING]
> 若同時設定了 `opacity` 與 `fill-opacity`，其等效透明度計算為：
> $T_{combined} = (1 - (opacity \times fill\_opacity)) \times 100$

---

## ✏️ 線條與描邊 (Line & Stroke)

| SVG 屬性 | DrawingML 屬性 / 實作方式 | 換算公式 / 說明 |
|---|---|---|
| `stroke="#HEX"` | `line: { color: "HEX" }` | 線條顏色 |
| `stroke-width="val"` | `line: { width: pt }` | 預設以點 (pt) 為單位。若為 px 可依比例換算 |
| `stroke-opacity="val"` | `line: { color: "HEX", transparency: T }` | $T = (1 - val) \times 100$ |
| `stroke-dasharray="val"` | `line: { dashType: "dashType" }` | 映射至 `solid` / `dash` / `dashDot` / `dot` / `sysDash` |
| `stroke-linecap="round"` | `line: { cap: "round" }` | 端點類型，PowerPoint 支援 `round` / `sq` / `flat` |
| `stroke-linejoin="round"` | `line: { join: "round" }` | 轉角類型，PowerPoint 支援 `round` / `miter` / `bevel` |

---

## 📐 漸層轉換 (Gradient Mapping)

PowerPoint DrawingML 不支援漸層 stop 的單獨透明度控制（`stop-opacity`）。

### 預混背景色公式
當漸層包含 `stop-opacity` 時，必須將該節點與「底色」（例如投影片背景色或卡片背景色，設為 $C_{bg}$）進行色彩預混：

$$C_{mixed} = C_{bg} + (C_{fg} - C_{bg}) \times stop\_opacity$$

針對 RGB 三色通道分別計算：
* $R_{mixed} = \text{round}(R_{bg} + (R_{fg} - R_{bg}) \times val)$
* $G_{mixed} = \text{round}(G_{bg} + (G_{fg} - G_{bg}) \times val)$
* $B_{mixed} = \text{round}(B_{bg} + (B_{fg} - B_{bg}) \times val)$

---

## 🔤 文字與排版 (Text & Typography)

SVG 中的 `<text>` 若有 `<tspan>` 子節點且各有不同的樣式（如顏色、字型），必須映射為 `textRuns` 陣列。

```json
{
  "textRuns": [
    { "text": "第一段文字", "color": "HEX", "fontFace": "Microsoft JhengHei" },
    { "text": "第二段文字", "color": "HEX", "fontFace": "Consolas" }
  ]
}
```

---
*版本: V1.0 | 更新: 2026-06-01*
