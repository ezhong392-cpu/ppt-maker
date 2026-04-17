# 配方 R1：全頁背景 (Slide Background)

## 辨識條件
- `w >= 1600px` 且 `h >= 900px`（佔整頁 80% 以上）
- 或 layer === 0（最底層）
- 通常是 `background-color`、漸層、或 mesh gradient

---

## 決策樹

```
全頁背景
  ├─ 純色（background-color: #HEX 或 rgba）
  │    → SLIDE_BG_COLOR ✅ 最輕量
  │
  ├─ 簡單線性漸層（linear-gradient，2色以內）
  │    → SCREENSHOT_ATMOSPHERE（pptxgenjs 不支援漸層填色）
  │
  └─ 複雜漸層 / mesh / radial-gradient + blur
       → SCREENSHOT_ATMOSPHERE
```

---

## 情況 A：純色背景

**pptxgenjs 寫法：**
```javascript
slide.background = { color: 'HEX6' };  // 不含 #
// 例：slide.background = { color: '0D1117' };
```

**manifest 模板：**
```json
{
  "id": "bg-base",
  "renderAs": "SLIDE_BG_COLOR",
  "evidence": "recipes/r1_slide_background.md → 純色背景 → slide.background",
  "color": "0D1117"
}
```

---

## 情況 B：複雜漸層/Mesh 背景

**pptxgenjs 不支援 CSS gradient 填色，必須截圖。**

**截圖策略：`SCREENSHOT_ATMOSPHERE`（與大氣層合併截圖）**

**manifest 模板：**
```json
{
  "id": "bg-mesh",
  "renderAs": "SCREENSHOT_ATMOSPHERE",
  "evidence": "recipes/r1_slide_background.md → gradient/mesh → 截圖",
  "reason": "linear/radial gradient，pptxgenjs 不支援",
  "screenshotGroup": "atmosphere_slide_{{slideIdx}}",
  "atmosphereIds": ["bg-mesh"]
}
```

> [!NOTE]
> 若同一頁還有大氣 blob，將它們的 ID 都加入同一個 `atmosphereIds` 陣列，
> engine 只會截圖一次，效率更高。

---

## 證據路徑
- pptxgenjs API：`slide.background = { color }` → 對應 OOXML `<p:bg>`
- `geometry_and_props.md` 第 1 節：2D 空間變換
- `static_mapping.json` → `color.template`
