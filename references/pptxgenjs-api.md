# [API 參考] PptxGenJS 適配與操作手冊

本文件彙整了 PPT Master 在生成各類元素時最常用的 API 呼叫模式，專為 Subagent 與自動化腳本查閱設計。

---

## 基礎啟始範本 (Initialization)

```javascript
const pptxgen = require("pptxgenjs");
let pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 強制設定為 16:9
```

---

## 文字操作 (Text Handling)

針對繁體中文環境的擴展規範。

```javascript
slide.addText("您的標題內容", {
  x: 0.5, y: 0.5, w: 9.0, h: 0.7,
  fontFace: "Microsoft JhengHei", // 必填：正確繁體中文代號
  fontSize: 32,
  color: theme.primary,
  bold: true,
  align: "left",
  valign: "top",
  lineSpacing: 1.2
});
```

---

## 形狀與線條 (Shapes & Lines)

用於裝飾與視覺導航。

| 形狀名稱 | PptxGenJS 代號 | 常用場景 |
|----------|---------------|---------|
| **圓形** | `pres.shapes.OVAL` | 數值裝飾、頭像容器 |
| **矩形** | `pres.shapes.RECTANGLE` | 標題背景 |
| **圓角矩形** | `pres.shapes.ROUNDED_RECTANGLE` | 標籤、內容座墊 |
| **直線** | `pres.shapes.LINE` | 分隔線 |

範例：
```javascript
slide.addShape(pres.shapes.LINE, {
  x: 0.5, y: 1.2, w: 9.0, h: 0,
  line: { color: theme.accent, width: 2 }
});
```

---

## 圖片與媒體 (Images & Media)

```javascript
slide.addImage({
  path: "slides/imgs/placeholder.png",
  x: 1.0, y: 1.5, w: 4.0, h: 3.0,
  sizing: { type: "contain" } // 或 "cover"
});
```

---

## 數據圖表 (Charts)

PptxGenJS 支援多種商業圖表。

| 圖表類型 | PptxGenJS 代號 |
|----------|---------------|
| **直條圖** | `pres.charts.BAR` |
| **折線圖** | `pres.charts.LINE` |
| **圓餅圖** | `pres.charts.PIE` |

範例數據結構：
```javascript
let chartData = [
  { name: "第一季", values: [100, 200, 300] },
  { name: "第二季", values: [150, 250, 400] }
];
slide.addChart(pres.charts.BAR, chartData, { x: 5.1, y: 1.5, w: 4.4, h: 3.5 });
```

---

## 注意事項 (Critical Rules)

1.  **坐標一致性**：所有單位皆為英吋 (Inches)。
2.  **色彩格式**：顏色必須為 6 位 Hex 字串，且不帶井字號 `#`。
3.  **異步處理**：`writeFile()` 是 PptxGenJS 唯一的異步主要操作，通常保留在最後。
