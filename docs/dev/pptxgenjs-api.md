# [API 參考] PptxGenJS 結構化操作手冊 (基於 PresentationML)

本文件根據 Microsoft 官方 [PresentationML 文件架構](https://learn.microsoft.com/en-us/office/open-xml/presentation/structure-of-a-presentationml-document) 重新編排，專為 AI Subagent 產出高品質 Open XML 簡報設計。

---

## 1. 簡報層次 (Presentation Level - `<presentation/>`)

定義簡報的全局屬性、尺寸與元數據。

### 初始化與佈局
```javascript
const pptxgen = require("pptxgenjs");
let pres = new pptxgen();

// 強制設定為 16:9 (推薦)
pres.layout = "LAYOUT_16x9"; 

// 設定文件屬性 (Metadata)
pres.author = "PPT Master Agent";
pres.company = "Advanced Agentic Coding";
pres.title = "Stray Kids Presentation";
```

---

## 2. 母片與配置層次 (Master & Layout Level - `<sldMaster/>`, `<sldLayout/>`)

定義全局視覺基調與可複用的版面配置。

### 定義全局母片 (Define Slide Master)
```javascript
pres.defineSlideMaster({
  title: "MASTER_STYLE_01",
  background: { fill: "F1F1F1" },
  margin: [0.5, 0.5, 0.5, 0.5],
  objects: [
    { rect: { x: 0, y: 0, w: "100%", h: 0.1, fill: { color: "FF0000" } } },
    { image: { x: 9.0, y: 5.2, w: 0.6, h: 0.4, path: "logo.png" } },
    { text: { text: "CONFIDENTIAL", options: { x: 0.5, y: 5.3, w: 3, fontFace: "Arial", fontSize: 10, color: "999999" } } }
  ],
  slideNumber: { x: 0.5, y: 5.3, fontFace: "Arial", fontSize: 10, color: "999999" }
});
```

---

## 3. 投影片層次 (Slide Level - `<sld/>`)

個別簡報頁面的控制。

### 新增投影片與設定
```javascript
let slide = pres.addSlide({ masterName: "MASTER_STYLE_01" });

// 個別背景設定 (覆蓋母片)
slide.background = { fill: "FFFFFF" };

// 新增備忘錄 (Notes)
slide.addNotes("這是一段給報告者的備忘錄內容，將會被 XML <notes/> 元素收錄。");
```

---

## 4. 內容元素層次 (Content Elements - `<sp/>`, `<pic/>`, `<tbl/>`)

### 文字 (Text) - CJK 強化規範
> [!IMPORTANT]
> **繁體中文必要項**：為防止渲染高度錯誤，必須強制使用 `Microsoft JhengHei`。

```javascript
slide.addText("您的標題內容", {
  x: 0.5, y: 0.5, w: 9.0, h: 0.7,
  fontFace: "Microsoft JhengHei", // 必填：正確繁體中文代號
  fontSize: 32,
  color: "000000",
  bold: true,
  align: "left",    // 文字水平對齊: "left", "center", "right"
  valign: "middle", // 文字垂直對齊: "top", "middle", "bottom"
  lineSpacing: 1.2  // 必填：確保 CJK 字元高度不溢出
});
```

### 形狀 (Shape) - 官方常數對比
> [!CAUTION]
> 嚴禁使用 `pres.shapes`，必須使用官方的 `pres.ShapeType` 常數。

```javascript
slide.addShape(pres.ShapeType.rect, { 
  x: 0.5, y: 1.0, w: 4, h: 2, 
  fill: { color: "FF0000" } 
});

// 常用官方常數：
// - 矩形: pres.ShapeType.rect
// - 圓形: pres.ShapeType.oval
// - 直線: pres.ShapeType.line
```

### 表格 (Table) - 防呆範例
> [!CAUTION]
> 表格資料必須為 **二維陣列**。不正確的結構會導致 Open XML 損毀。

```javascript
let tableRows = [
  // 第一列為標題列
  [
    { text: "類別", options: { fill: "333333", color: "FFFFFF", bold: true, align: "center" } },
    { text: "數值", options: { fill: "333333", color: "FFFFFF", bold: true, align: "center" } }
  ],
  // 資料列
  ["項目 A", "100"],
  ["項目 B", "200"]
];

slide.addTable(tableRows, {
  x: 0.5, y: 1.5, w: 9.0,
  rowH: 0.4,
  border: { type: "solid", color: "CCCCCC", pt: 1 },
  valign: "middle", // 重要：控制儲存格內垂直對齊
  fontSize: 14,
  fontFace: "Microsoft JhengHei"
});
```

### 圖表 (Chart) - 穩定結構範本
```javascript
let chartData = [
  { name: "S1", values: [10, 20, 30] },
  { name: "S2", values: [15, 25, 35] }
];

slide.addChart(pres.ChartType.bar, chartData, {
  x: 5.0, y: 1.0, w: 4.5, h: 3.5,
  showLegend: true,
  legendPos: "b",
  showTitle: true,
  title: "季度數據分析",
  titleFontFace: "Microsoft JhengHei",
  chartColors: ["FF0000", "00FF00", "0000FF"]
});
```

---

## 5. 基礎規範 (Standards & Theme - `<theme/>`)

### 核心座標系與單位
1.  **單位**：所有數值皆為英吋 (Inches)。
2.  **色彩**：必須使用 6 位 Hex 字串，且 **不帶井字號 `#`**（例如：`FF0000`）。
3.  **座標原點**：左上角為 `(x:0, y:0)`。

### CJK 全局一致性
- 所有具備文字屬性的元素皆建議預設 `fontFace: "Microsoft JhengHei"`。
- 大量段落文字應鎖定 `lineSpacing: 1.2` 或更高，以防行距過窄導致視覺壓迫。
