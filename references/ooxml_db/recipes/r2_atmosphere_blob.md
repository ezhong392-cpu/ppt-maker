# 配方 R2：大氣模糊球 / 光暈 (Atmosphere Blob)

## 辨識條件（全部符合才算）
- `border-radius: 50%` 或有機不規則形狀（多段 border-radius）
- `filter: blur(Xpx)`，X ≥ 40px
- `opacity < 0.6`（半透明裝飾性）
- Layer 0–49（大氣裝飾層）
- 通常 ID 含 `atm_`、`blob`、`glow` 等關鍵字

---

## 決策樹

```
大氣模糊球
  ├─ blur <= 120px
  │    → OOXML_SHAPE（ellipse + shadow 模擬）✅ 90% 視覺還原
  │
  └─ blur > 120px 或形狀極度不規則
       → SCREENSHOT_ATMOSPHERE
```

---

## 情況 A：blur ≤ 120px → OOXML 原生模擬

**核心技術：用 `shadow.blur` 模擬 CSS `filter:blur`**

```javascript
// 從 CSS 取值：
// background: rgba(26, 115, 232, 1)  → color: '1A73E8'
// opacity: 0.3                        → transparency: 70, shadow.opacity: 0.3
// filter: blur(80px)                  → shadow.blur: Math.min(100, 80 * 0.75) = 60

slide.addShape(pres.ShapeType.ellipse, {
    x: toInX(opt.x_px),
    y: toInY(opt.y_px),
    w: toInX(opt.w_px),
    h: toInY(opt.h_px),
    fill: {
        color: '1A73E8',
        transparency: Math.round((1 - opacity) * 100)  // opacity=0.3 → transparency=70
    },
    shadow: {
        type: 'outer',
        blur: Math.min(100, blurPx * 0.75),  // CSS px → PPT pt，上限 100
        offset: 0,
        angle: 0,
        color: '1A73E8',    // 同填色，製造發光效果
        opacity: opacity    // 同元素透明度
    }
});
```

**manifest 模板：**
```json
{
  "id": "atm_blob_0",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r2_atmosphere_blob.md → blur(80px) ≤ 120px → ellipse+shadow simulation",
  "ooxml": {
    "shapeType": "ellipse",
    "x_px": 200, "y_px": 100,
    "w_px": 600, "h_px": 600,
    "fill": { "color": "1A73E8", "transparency": 70 },
    "shadow": { "type": "outer", "blur": 60, "offset": 0, "angle": 0, "color": "1A73E8", "opacity": 0.3 }
  }
}
```

---

## 情況 B：blur > 120px 或不規則形狀 → 截圖

**manifest 模板：**
```json
{
  "id": "atm_blob_0",
  "renderAs": "SCREENSHOT_ATMOSPHERE",
  "evidence": "recipes/r2_atmosphere_blob.md → blur(150px) > 120px → 截圖",
  "reason": "blur 過大，shadow 近似效果差距明顯",
  "screenshotGroup": "atmosphere_slide_0",
  "atmosphereIds": ["atm_blob_0", "atm_blob_1"]
}
```

---

## CSS → OOXML 換算速查

| CSS | pptxgenjs | 換算公式 |
|---|---|---|
| `background: rgba(R,G,B,A)` | `fill.color` + `fill.transparency` | hex = RGB→hex，transparency = (1-A)*100 |
| `opacity: 0.X` | `fill.transparency` | (1-0.X)*100 |
| `filter: blur(Xpx)` | `shadow.blur` | pt = Math.min(100, X * 0.75) |
| `border-radius: 50%` | `ShapeType.ellipse` | 直接用 oval 形狀 |

---

## 視覺還原度評估

| blur 範圍 | OOXML 還原度 | 建議 |
|---|---|---|
| 40–80px | ✅ 85–90% | OOXML_SHAPE |
| 80–120px | ⚠️ 75–85% | OOXML_SHAPE（可接受） |
| 120px+ | ❌ < 70% | SCREENSHOT_ATMOSPHERE |

---

## 證據路徑
- `pptxgenjs/types/index.d.ts: ShadowProps` → blur, offset, color, opacity
- `geometry_and_props.md` → `a:prstGeom prst="ellipse"`（即 oval）
- `css_capability_db.json` → filter:blur → advanced_mapping_rules
