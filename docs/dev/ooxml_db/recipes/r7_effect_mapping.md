# r7：高階視覺效果映射 (Advanced Visual Effects)

> **學習來源**：`D:\project\ppt\簡報範本訓練集\元素效果.pptx`
> **目標**：將 CSS 複雜濾鏡轉化為 PPT 原生效果，提升編輯權並減少截圖需求。

---

## 1. 光暈效果 (Glow)
在 PPT 中，光暈本質上是 `offset: 0` 且具備較大 `blur` 的外陰影。

| CSS | pptxgenjs | 邏輯說明 |
|---|---|---|
| `box-shadow: 0 0 Xpx #HEX` | `shadow: { type:'outer', offset:0, blur:X*0.75, color:'HEX' }` | 將陰影偏移設為 0 即產生四周擴散的光暈。 |
| `filter: drop-shadow(0 0 Xpx #HEX)` | 同上 | |

## 2. 柔邊效果 (Soft Edges)
在 PPT 中，柔邊通常用於將形狀邊緣模糊化。

| CSS | pptxgenjs | 邏輯說明 |
|---|---|---|
| `filter: blur(Xpx)` | `shadow: { type:'outer', blur:X*0.75, offset:0, color: 'SHAPE_COLOR' }` | **技巧**：使用與形狀填充色相同的陰影色，模擬邊緣擴散效果。 |

## 3. 內陰影 (Inner Shadow)
用於營造凹陷感或深度感。

| CSS | pptxgenjs | 邏輯說明 |
|---|---|---|
| `box-shadow: inset Xpx Ypx Zpx #HEX` | `shadow: { type:'inner', offset:Math.sqrt(X^2+Y^2), blur:Z, color:'HEX' }` | 使用 `type: 'inner'`。 |

## 4. 基礎 3D 效果 (Bevel / 3D Rotate)
*目前 pptxgenjs 支援度較低，若遇到此類需求，建議評估決策：*
- **簡單 3D 旋轉**：可利用 `rotate: deg` 模擬平面旋轉。
- **複雜 3D/浮凸**：優先使用 **Web Asset 渲染路徑** (GATE 2)。

---

## 🎨 渲染路徑決策建議 (Decision Logic)

1. **優先 Native (OOXML)**：
   - 當裝飾元素為基礎形狀（矩形、圓形）。
   - 效果僅為簡單陰影、透明度或基礎光暈。
   - 優點：檔案極小、文字邊界清晰。

2. **優先 Web Asset (Screenshot)**：
   - 涉及 `backdrop-filter` (毛玻璃)。
   - 涉及 `linear-gradient` / `radial-gradient`。
   - 涉及 3D 浮凸或極大範圍的模糊濾鏡 (> 100px)。
   - 優點：視覺還原度 100%。

---

*版本: V3.5 (Training Updated) | 2026-04-23*
