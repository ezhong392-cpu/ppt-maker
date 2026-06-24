# 配方 r11：OOXML 原生放射漸層填充 (Native Radial Gradient Fill)

## 辨識條件
- 形狀需要放射狀漸層（徑向漸層）色彩填充。
- SVG 中定義為 `<radialGradient>`。

---

## 核心原理

在 PowerPoint 中，DrawingML 原生支援放射漸層（`path="circle"` 或 `path="rect"`）。然而，標準的 `pptxgenjs` API 在設定 `fill` 屬性時只支援 `type: 'gradient'`（線性漸層）。

為了達到原生放射狀漸層，我們的處理策略如下：
1. 在 `svg_to_pptx_engine.js` 識別 `<radialGradient>` 並將其 fill 的 `type` 設為 `radial`。
2. 在輸出的 pptx xml 結構中，藉由 `svg_to_ooxml.js` 的後置替換機制（`postProcessPptx`），將該形狀的漸層填充標記替換為原生的 DrawingML 放射漸層結構。

---

## OOXML 原生放射漸層結構範本

```xml
<a:gradFill rotWithShape="1">
  <a:gsLst>
    <a:gs pos="0">
      <a:srgbClr val="FFFFFF"/>
    </a:gs>
    <a:gs pos="100000">
      <a:srgbClr val="2D5BE3"/>
    </a:gs>
  </a:gsLst>
  <a:path path="circle">
    <a:fillToRect l="50000" t="50000" r="50000" b="50000"/>
  </a:path>
</a:gradFill>
```

- `path="circle"` 表示圓形放射漸層。
- `<a:fillToRect l="50000" t="50000" r="50000" b="50000"/>` 代表焦點位於正中心。
- `gsLst` 包含漸層節點，`pos` 範圍為 `0` 到 `100000`。

---

## 後置替換標記協議

當轉換引擎遇到 `type: 'radial'` 的漸層時，會產生一個特殊的填色值或在形狀內插入一個特有的樣式識別（例如，暫時的線性漸層，並在色彩值或名稱上標註 `RADIAL_GRAD_` 前綴），之後 `svg_to_ooxml.js` 會在 XML 層面精確匹配並進行取代。
