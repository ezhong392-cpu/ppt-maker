# CSS → pptxgenjs 完整映射表

> **使用時機**：配方頁面找到方向後，查詢精確的屬性換算方法。

---

## 一、填色 (Fill)

| CSS | pptxgenjs | 換算公式 | 備注 |
|---|---|---|---|
| `background-color: #RRGGBB` | `fill: { color: 'RRGGBB' }` | 去掉 `#` | |
| `background-color: white` | `fill: { color: 'FFFFFF' }` | | |
| `background-color: rgba(R,G,B,A)` | `fill: { color: hex(R,G,B), transparency: (1-A)*100 }` | A=0完全透明,A=1不透明 | |
| `background-color: rgb(R,G,B)` | `fill: { color: hex(R,G,B) }` | R,G,B 各轉 2位 hex | |
| `opacity: 0.X` | `fill: { transparency: (1-0.X)*100 }` | opacity=0.3 → transparency=70 | |
| `background: linear-gradient(...)` | ❌ 不支援 | → 截圖 | |
| `background: radial-gradient(...)` | ✅ 支援 (經後置替換) | 查 r11 轉換 | 透過 postProcessPptx 替換成 DrawingML |
| `background: none` / transparent | `fill: { type: 'none' }` | 無填色 | |

---

## 二、邊框 (Border / Line)

| CSS | pptxgenjs | 換算公式 | 備注 |
|---|---|---|---|
| `border: Xpx solid #HEX` | `line: { color: 'HEX', width: X }` | width 單位為 pt | |
| `border: Xpx solid rgba(R,G,B,A)` | `line: { color: hex(R,G,B), width: X, transparency: (1-A)*100 }` | | |
| `border: none` | 不填 line | | |
| `border-style: dashed` | `line: { dashType: 'dash' }` | | |
| `border-style: dotted` | `line: { dashType: 'sysDot' }` | | |
| `border-style: solid` | `line: { dashType: 'solid' }` | 預設 | |
| `outline: ...` | 同 border | ppt 無 outline 概念 | |

---

## 三、圓角 (Border Radius)

| CSS | pptxgenjs | 換算公式 | 備注 |
|---|---|---|---|
| `border-radius: 50%` | `ShapeType.ellipse`（改用橢圓） | 直接換形狀 | |
| `border-radius: Xpx` | `rectRadius: X / Math.min(w, h)` | 範圍 0.0–0.5 | |
| `border-radius: X%` | `rectRadius: X / 100 * 0.5` | 上限 0.5 | |
| 不規則 `border-radius`（多值） | → 視為大氣 blob，查 r2 | | |

---

## 四、陰影 (Shadow)

| CSS | pptxgenjs | 換算公式 | 備注 |
|---|---|---|---|
| `box-shadow: 0 Ypx Xpx #HEX` | `shadow: { type:'outer', offset:Y*0.75, blur:X*0.75, color:'HEX' }` | px→pt ×0.75 | |
| `box-shadow: 0 0 Xpx #HEX` | `shadow: { type:'outer', offset:0, blur:X*0.75, color:'HEX' }` | 發光效果 | |
| `box-shadow: inset ...` | `shadow: { type:'inner', ... }` | | |
| `filter: blur(Xpx)` | `shadow: { type:'outer', blur:min(100,X*0.75), offset:0, color:填色同色 }` | 模擬 blur 效果 | |
| `filter: drop-shadow(...)` | `shadow: { type:'outer', ... }` | 同 box-shadow 換算 | |

---

## 五、尺寸與位置 (Position / Size)

| CSS | pptxgenjs | 換算公式 | 備注 |
|---|---|---|---|
| `left: Xpx` / `top: Ypx` | `x: toInX(X)`, `y: toInY(Y)` | `toInX = px × 13.33/1920` | 基準 1920×1080 |
| `width: Wpx` | `w: toInX(W)` | 同上 | |
| `height: Hpx` | `h: toInY(H)` | `toInY = px × 7.5/1080` | |
| `z-index` / `layer` | 由 elements 順序決定 | 後放的在上 | |

```javascript
// 換算函式：
const toInX = px => Math.round(px * 13.33 / 1920 * 10000) / 10000;
const toInY = px => Math.round(px * 7.5  / 1080 * 10000) / 10000;
const toPt  = px => Math.max(8, Math.round(px * 7.5 * 72 / 1080));
```

---

## 六、文字樣式 (Typography)

| CSS | pptxgenjs | 換算公式 | 備注 |
|---|---|---|---|
| `font-size: Xpx` | `fontSize: toPt(X)` | toPt = X × 0.5 (近似) | 精確: X×7.5×72/1080 |
| `font-weight: bold` | `bold: true` | | |
| `font-weight: normal` | `bold: false` | | |
| `font-style: italic` | `italic: true` | | |
| `text-align: left` | `align: 'left'` | | |
| `text-align: center` | `align: 'center'` | | |
| `text-align: right` | `align: 'right'` | | |
| `line-height: 1.4` | `lineSpacingMultiple: 1.4` | | |
| `color: #HEX` | `color: 'HEX'` | 去掉 `#` | |
| `color: rgba(R,G,B,A)` | `color: hex(R,G,B)` + `transparency: (1-A)*100` | | |
| `letter-spacing: Xpx` | `charSpacing: X * 100` | 單位為 hundredths of pt | |
| `text-decoration: underline` | `underline: { style: 'sng' }` | | |

---

## 七、透明度總覽（易混淆）

| 想要的效果 | pptxgenjs 屬性 | 值範圍 | 範例 |
|---|---|---|---|
| 形狀填色半透明 | `fill.transparency` | 0-100（0=不透明，100=全透明）| `transparency: 70` = 30% 不透明 |
| 文字半透明 | `transparency` (TextBaseProps) | 0-100 | 同上 |
| 陰影透明度 | `shadow.opacity` | 0.0-1.0 | `opacity: 0.5` |
| 線條透明度 | `line.transparency` | 0-100 | `transparency: 80` |

---

## 八、不支援屬性彙整（需截圖or忽略）

| CSS 屬性 | 處理方式 |
|---|---|
| `backdrop-filter` | 截圖 或 降級為 `fill.transparency` |
| `mix-blend-mode` | 截圖（必須） |
| `filter: blur` > 120px | 截圖 |
| `filter: blur` ≤ 120px | shadow 近似（r2） |
| `background: gradient` | 截圖（必須） |
| `conic-gradient` | 截圖（必須） |
| `mask-image` | 截圖（必須） |
| `transform: rotate` | 近似：`rotate: deg` |
| `clip-path` | 截圖 或 找對應形狀 |
| `animation` | 忽略（PPT 動畫另外設定）|
| `transition` | 忽略 |
| `text-shadow` | `shadow` 屬性近似（TextPropsOptions.shadow）|

---

*版本: V3.0 | 2026-04-15*
