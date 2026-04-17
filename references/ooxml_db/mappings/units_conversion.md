# 單位換算表 (Units Conversion)

> **使用時機**：設計稿用 px，pptxgenjs 用 inch，OOXML 底層用 EMU。

---

## 基準常數

```javascript
// 投影片尺寸（LAYOUT_WIDE）
const SLIDE_W_IN  = 13.33;   // inches
const SLIDE_H_IN  = 7.5;     // inches
const SLIDE_W_PX  = 1920;    // pixels（設計稿基準）
const SLIDE_H_PX  = 1080;    // pixels（設計稿基準）
```

---

## 一、px → inch（座標/尺寸換算）

```javascript
// 水平（X 軸）
const toInX = px => Math.round(px * 13.33 / 1920 * 10000) / 10000;

// 垂直（Y 軸）
const toInY = px => Math.round(px * 7.5 / 1080 * 10000) / 10000;
```

**常見值對照：**

| px (X軸) | inch | px (Y軸) | inch |
|---|---|---|---|
| 0 | 0 | 0 | 0 |
| 160 | 1.1107 | 100 | 0.6944 |
| 960 | 6.665 | 540 | 3.75 |
| 1920 | 13.33 | 1080 | 7.5 |

---

## 二、px → pt（字體換算）

```javascript
// 精確公式：
const toPt = px => Math.max(8, Math.round(px * 7.5 * 72 / 1080));
// 等同於: px * 0.5（近似，只差 rounding）
```

**常見字體大小對照：**

| 設計稿 px | pptxgenjs pt | 說明 |
|---|---|---|
| 24px | 12pt | 最小內文 |
| 36px | 18pt | 說明文字 |
| 48px | 24pt | 一般內文 |
| 64px | 32pt | 副標 |
| 80px | 40pt | 小標題 |
| 100px | 50pt | 段落標題 |
| 120px | 60pt | 章節標題 |
| 160px | 80pt | Hero 標題 |
| 200px | 100pt | 超大標題 |

---

## 三、inch → EMU（OOXML 底層）

```javascript
const EMU_PER_INCH = 914400;
const toEMU = inch => Math.round(inch * 914400);

// 直接從 px 轉 EMU（X軸）：
const toEMUx = px => Math.round(px * 914400 * 13.33 / 1920);

// 直接從 px 轉 EMU（Y軸）：
const toEMUy = px => Math.round(px * 914400 * 7.5 / 1080);
```

> [!NOTE]
> pptxgenjs 內部自動處理 inch → EMU，你只需要傳 inch 值。
> 只有在直接操作 XML 時才需要用 EMU。

---

## 四、Shadow / Border 換算（px → pt）

```javascript
// CSS px → pptxgenjs pt（適用 shadow.blur, shadow.offset, line.width）
const toPtEffect = px => Math.min(100, Math.round(px * 0.75));
```

| CSS px | pt |
|---|---|
| 1px | 0.75pt (≈1pt) |
| 4px | 3pt |
| 8px | 6pt |
| 20px | 15pt |
| 40px | 30pt |
| 80px | 60pt |
| 120px | 90pt |
| 200px+ | 100pt（上限）|

---

## 五、透明度換算

```javascript
// CSS opacity → pptxgenjs transparency（fill / line）
const toTransparency = opacity => Math.round((1 - opacity) * 100);

// CSS rgba alpha → pptxgenjs transparency
const alphaToTransparency = a => Math.round((1 - a) * 100);
```

| CSS opacity / alpha | transparency |
|---|---|
| 1.0（不透明）| 0 |
| 0.9 | 10 |
| 0.7 | 30 |
| 0.5 | 50 |
| 0.3 | 70 |
| 0.1 | 90 |
| 0.0（全透明）| 100 |

---

## 六、hex 顏色工具函式

```javascript
// rgba(R,G,B,A) → hex (不含 #)
const rgbaToHex = (r, g, b) =>
    [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

// rgb string 解析：'rgba(26, 115, 232, 0.3)'
const parseRgba = (str) => {
    const m = str.match(/rgba?\s*\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
};
```

---

*版本: V3.0 | 2026-04-15*
