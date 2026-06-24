# 配方 R3：卡片 / 面板 / 方塊 (Card Panel)

## 辨識條件
- 矩形或圓角矩形
- 有明確填色（solid color 或 rgba）
- Layer ≥ 50（內容層，不是大氣層）
- 通常 ID 含 `card`、`panel`、`rect`、`box`、`glass` 等

---

## 決策樹

```
卡片/面板
  ├─ 純色填充（background: #HEX 或 rgb()）
  │    → OOXML_SHAPE (RECTANGLE / ROUNDED_RECTANGLE) ✅
  │
  ├─ 半透明填充（rgba(R,G,B,A)，A < 1）+ 無 backdrop-filter
  │    → OOXML_SHAPE + fill.transparency ✅
  │
  ├─ 帶 box-shadow（陰影效果）
  │    → OOXML_SHAPE + shadow ✅
  │
  ├─ 有 backdrop-filter（玻璃磨砂）
  │    → ⚠️ 降級：忽略 backdrop-filter，用 rgba fill 近似
  │       → OOXML_SHAPE（視覺降級，但可編輯）
  │
  └─ 有 linear-gradient 填色
       → OOXML_SHAPE + fill: { type:'gradient', stops:[...] } ✅ (參考 r10)
```

> [!IMPORTANT]
> **backdrop-filter 降級策略**：PPT 不支援玻璃模糊效果。
> 改用 `fill: { color: 'FFFFFF', transparency: 85 }` + `line: { color: 'FFFFFF', transparency: 70 }`
> 在 PPT 裡能達到 70% 視覺近似，且保持完全可編輯。

---

## 情況 A：純色矩形

```javascript
slide.addShape(pres.ShapeType.rect, {
    x: toInX(x_px), y: toInY(y_px),
    w: toInX(w_px), h: toInY(h_px),
    fill: { color: 'FF6B6B' }
});
```

**manifest 模板：**
```json
{
  "id": "rect-accent-bar",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r3_card_panel.md → 純色矩形 → rect+solidFill",
  "ooxml": {
    "shapeType": "RECTANGLE",
    "x_px": 0, "y_px": 540, "w_px": 8, "h_px": 400,
    "fill": { "color": "7F00FF" }
  }
}
```

---

## 情況 B：圓角矩形（帶透明度）

```javascript
slide.addShape(pres.ShapeType.roundRect, {
    x: toInX(x_px), y: toInY(y_px),
    w: toInX(w_px), h: toInY(h_px),
    fill: { color: 'FFFFFF', transparency: 10 },
    line: { color: 'FFFFFF', width: 1, transparency: 80 },
    rectRadius: 0.08   // border-radius:16px / min(w,h)
});
```

**manifest 模板：**
```json
{
  "id": "rect-card-1",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r3_card_panel.md → rgba fill + border-radius → roundRect+transparency",
  "ooxml": {
    "shapeType": "ROUNDED_RECTANGLE",
    "x_px": 160, "y_px": 300, "w_px": 800, "h_px": 400,
    "fill": { "color": "FFFFFF", "transparency": 10 },
    "rectRadius": 0.08,
    "line": { "color": "FFFFFF", "width": 1, "transparency": 80 }
  }
}
```

---

## 情況 C：玻璃擬態（backdrop-filter 降級）

```javascript
// backdrop-filter: blur → 忽略，改用低透明度白色
slide.addShape(pres.ShapeType.roundRect, {
    x: toInX(x_px), y: toInY(y_px),
    w: toInX(w_px), h: toInY(h_px),
    fill: { color: 'FFFFFF', transparency: 85 },  // 極低不透明度
    line: { color: 'FFFFFF', width: 1, transparency: 70 },
    rectRadius: 0.1
});
```

**manifest 模板：**
```json
{
  "id": "glass-card-hero",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r3_card_panel.md → backdrop-filter 降級 → rgba white fill（70% 近似）",
  "degraded": true,
  "ooxml": {
    "shapeType": "ROUNDED_RECTANGLE",
    "x_px": 200, "y_px": 200, "w_px": 600, "h_px": 350,
    "fill": { "color": "FFFFFF", "transparency": 85 },
    "rectRadius": 0.1,
    "line": { "color": "FFFFFF", "width": 1, "transparency": 70 }
  }
}
```

---

## 情況 D：帶 box-shadow 的卡片

```javascript
slide.addShape(pres.ShapeType.roundRect, {
    // ...
    shadow: {
        type: 'outer',
        blur: Math.min(100, shadowBlurPx * 0.75),
        offset: Math.min(200, shadowOffsetPx * 0.75),
        angle: shadowAngleDeg,
        color: '000000',
        opacity: shadowOpacity
    }
});
```

---

## 情況 E：漸層填充的卡片

```javascript
slide.addShape(pres.ShapeType.roundRect, {
    x: toInX(x_px), y: toInY(y_px),
    w: toInX(w_px), h: toInY(h_px),
    fill: {
        type: 'gradient',
        angle: 90, // 漸層角度 (0=水平, 90=垂直)
        stops: [
            { color: 'FF8A00', offset: 0 },
            { color: 'DA1B60', offset: 100 }
        ]
    },
    rectRadius: 0.1
});
```

**manifest 模板：**
```json
{
  "id": "gradient-card",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r3_card_panel.md → linear-gradient → roundRect + gradient fill",
  "ooxml": {
    "shapeType": "ROUNDED_RECTANGLE",
    "x_px": 100, "y_px": 100, "w_px": 400, "h_px": 300,
    "fill": {
      "type": "gradient",
      "angle": 90,
      "stops": [
        { "color": "FF8A00", "offset": 0 },
        { "color": "DA1B60", "offset": 100 }
      ]
    },
    "rectRadius": 0.1
  }
}
```

---

## CSS → OOXML 換算速查

| CSS | pptxgenjs | 換算 |
|---|---|---|
| `background: #HEX` | `fill.color: 'HEX'` | 去掉 `#` |
| `background: rgba(R,G,B,A)` | `fill.color` + `fill.transparency` | hex(R,G,B), t=(1-A)*100 |
| `background: linear-gradient(...)` | `fill: { type: 'gradient', stops: [...] }` | 參考 r10_gradient_fill.md |
| `opacity: 0.X` | `fill.transparency` | (1-0.X)*100 |
| `border-radius: Xpx` | `rectRadius` | X / Math.min(w,h) |
| `border: Xpx solid #HEX` | `line.color + line.width` | width = X（pt） |
| `box-shadow: 0 Ypx Xpx #HEX` | `shadow(outer, offset=Y, blur=X)` | pt = px * 0.75 |
| `backdrop-filter: blur()` | ❌ 降級為 `fill.transparency: 85` | 視覺近似 |

---

## 證據路徑
- `pptxgenjs/types/index.d.ts: ShapeProps` → fill, line, rectRadius, shadow
- `geometry_and_props.md` → `rect` / `roundRect` / `a:solidFill` / `a:ln`
- `static_mapping.json` → `shapes.roundRect`
