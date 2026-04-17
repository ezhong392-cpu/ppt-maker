# ShapeType 視覺目錄 (Shape Type Catalog)

> **使用時機**：確認形狀類型時查此表。找到對應後，填入 manifest 的 `ooxml.shapeType`。

---

## 常用形狀（GATE 2.5 最常用）

| 視覺 | manifest 填入 | pptxgenjs ShapeType | OOXML prst |
|---|---|---|---|
| 矩形 ▬ | `"RECTANGLE"` | `pres.ShapeType.rect` | `rect` |
| 橢圓/圓形 ⬭ | `"ellipse"` | `pres.ShapeType.ellipse` | `ellipse` |
| 圓角矩形 ▢ | `"ROUNDED_RECTANGLE"` | `pres.ShapeType.roundRect` | `roundRect` |
| 直線 ― | `"line"` | `pres.ShapeType.line` | `line` |
| 三角形 △ | `"triangle"` | `pres.ShapeType.triangle` | `triangle` |
| 菱形 ◇ | `"diamond"` | `pres.ShapeType.diamond` | `diamond` |

---

## 強調裝飾（R4 配方常用）

| 視覺 | manifest 填入 | pptxgenjs ShapeType |
|---|---|---|
| 五角星 ★ | `"star5"` | `pres.ShapeType.star5` |
| 六角星 ✦ | `"star6"` | `pres.ShapeType.star6` |
| 四角星 ✧ | `"star4"` | `pres.ShapeType.star4` |
| 平行四邊形 ▱ | `"parallelogram"` | `pres.ShapeType.parallelogram` |
| 梯形 ⌂ | `"trapezoid"` | `pres.ShapeType.trapezoid` |
| 六邊形 ⬡ | `"hexagon"` | `pres.ShapeType.hexagon` |

---

## 常用形狀的 rectRadius 指引

`rectRadius` 只對 `ROUNDED_RECTANGLE` 有效，值範圍 `0.0–1.0`：

| 視覺效果 | rectRadius | CSS border-radius 對應 |
|---|---|---|
| 幾乎直角 | 0.01–0.02 | 2–4px |
| 小圓角 | 0.05–0.10 | 8–16px |
| 中圓角（卡片）| 0.10–0.20 | 16–24px |
| 大圓角（pill）| 0.30–0.50 | 40px+ |
| 完全 pill | 0.5 | border-radius: 50% (矩形) |

```javascript
// 計算公式：
const rectRadius = borderRadiusPx / Math.min(w_px, h_px);
// 例：border-radius: 16px，寬度 400px，高度 200px
// rectRadius = 16 / 200 = 0.08
```

---

## engine.js 中的映射邏輯

```javascript
// manifest 的 shapeType 字串 → pptxgenjs ShapeType 常數
const SHAPE_MAP = {
    'RECTANGLE': 'rect',
    'ellipse':   'ellipse',
    'ROUNDED_RECTANGLE': 'roundRect',
    'oval':      'ellipse',
    'line':      'line',
    'triangle':  'triangle',
    'diamond':   'diamond',
    'star5':     'star5',
    'hexagon':   'hexagon',
};

// 使用方式：
const shapeKey = SHAPE_MAP[elem.ooxml.shapeType] || 'rect';
slide.addShape(pres.ShapeType[shapeKey] || pres.ShapeType.rect, opts);
```

---

*版本: V3.0 | 2026-04-15*
