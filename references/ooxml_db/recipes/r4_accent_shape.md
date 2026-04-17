# 配方 R4：強調形狀 / 幾何裝飾 (Accent Shape)

## 辨識條件
- 細長色條、圓點、線條、小型幾何符號
- 用於視覺強調、分隔線、裝飾點綴
- 通常 w 或 h 很小（< 200px 其中一邊）
- Layer 30–99

---

## 決策樹

```
強調形狀
  ├─ 細長矩形（色條、分隔線）
  │    → OOXML_SHAPE (RECTANGLE) ✅
  │
  ├─ 圓點（小圓形）
  │    → OOXML_SHAPE (ellipse) ✅
  │
  ├─ 直線 / 橫線
  │    → OOXML_SHAPE (line) ✅
  │
  ├─ 圓角強調條
  │    → OOXML_SHAPE (ROUNDED_RECTANGLE) ✅
  │
  └─ 複雜幾何（多邊形、星形、自訂路徑）
       → SCREENSHOT_SINGLE（若確實複雜）
         或 OOXML_SHAPE 用 pres.ShapeType 對應形狀
```

---

## 情況 A：垂直色條（Left Accent Bar）

```javascript
slide.addShape(pres.ShapeType.rect, {
    x: toInX(0), y: toInY(200),
    w: toInX(8),  h: toInY(600),
    fill: { color: '7F00FF' }
});
```

**manifest 模板：**
```json
{
  "id": "accent-bar-left",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r4_accent_shape.md → 細長色條 → rect+solidFill",
  "ooxml": {
    "shapeType": "RECTANGLE",
    "x_px": 0, "y_px": 200, "w_px": 8, "h_px": 600,
    "fill": { "color": "7F00FF" }
  }
}
```

---

## 情況 B：裝飾圓點

```javascript
slide.addShape(pres.ShapeType.ellipse, {
    x: toInX(x_px), y: toInY(y_px),
    w: toInX(24), h: toInY(24),
    fill: { color: '00FFD1' }
});
```

**manifest 模板：**
```json
{
  "id": "dot-decor-1",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r4_accent_shape.md → 圓點 → ellipse+solidFill",
  "ooxml": {
    "shapeType": "ellipse",
    "x_px": 400, "y_px": 100, "w_px": 24, "h_px": 24,
    "fill": { "color": "00FFD1" }
  }
}
```

---

## 情況 C：水平分隔線

```javascript
slide.addShape(pres.ShapeType.line, {
    x: toInX(160), y: toInY(500),
    w: toInX(1600), h: 0,
    line: { color: 'FFFFFF', width: 1, transparency: 70 }
});
```

**manifest 模板：**
```json
{
  "id": "divider-line-1",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r4_accent_shape.md → 分隔線 → line+solidFill",
  "ooxml": {
    "shapeType": "line",
    "x_px": 160, "y_px": 500, "w_px": 1600, "h_px": 0,
    "line": { "color": "FFFFFF", "width": 1, "transparency": 70 }
  }
}
```

---

## 情況 D：圓角標籤條（Pill / Badge）

```javascript
slide.addShape(pres.ShapeType.roundRect, {
    x: toInX(x_px), y: toInY(y_px),
    w: toInX(200), h: toInY(40),
    fill: { color: '7F00FF', transparency: 20 },
    rectRadius: 0.5  // 完全圓角 pill 形狀
});
```

**manifest 模板：**
```json
{
  "id": "badge-label-1",
  "renderAs": "OOXML_SHAPE",
  "evidence": "recipes/r4_accent_shape.md → pill badge → roundRect + rectRadius:0.5",
  "ooxml": {
    "shapeType": "ROUNDED_RECTANGLE",
    "x_px": 160, "y_px": 80, "w_px": 200, "h_px": 40,
    "fill": { "color": "7F00FF", "transparency": 20 },
    "rectRadius": 0.5
  }
}
```

---

## 可用形狀類型速查

| 視覺 | ShapeType | 說明 |
|---|---|---|
| 矩形 | `RECTANGLE` / `rect` | 標準方塊 |
| 圓形/橢圓 | `ellipse` / `oval` | 圓點、橢圓 |
| 圓角矩形 | `ROUNDED_RECTANGLE` / `roundRect` | 卡片、標籤 |
| 直線 | `line` | 分隔線 |
| 三角形 | `triangle` | 箭頭裝飾 |
| 菱形 | `diamond` | 強調點 |

→ 更多形狀：[mappings/shape_type_catalog.md](../mappings/shape_type_catalog.md)

---

## 證據路徑
- `geometry_and_props.md` → `a:prstGeom` prst 類型清單
- `static_mapping.json` → `shapes` 對照表
- `pptxgenjs/types/index.d.ts: SHAPE_NAME` → 完整形狀列表
