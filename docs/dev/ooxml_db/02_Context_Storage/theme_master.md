# [02] 主題母片 (Theme Master) - theme.xml

主題部件位於 `ppt/theme/`，由使用它的母片透過 `.rels` 參照。同一份簡報可有多套獨立主題。

## 1. 根元素與命名空間 (Root Element)

*   **根元素**：`<a:theme>` (在 SDK 中常為 `officeStyleSheet`)
*   **命名空間**：`xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"`

---

## 2. 核心主題元素 (Theme Elements - `<a:themeElements/>`)

AI 必須理解此標籤內部的三個核心方案：

### 01 色彩方案 (Color Scheme - `<a:clrScheme/>`)
定義全域調色盤，包括 12 種基本顏色（背景、文字、強調色 1-6、超連結、點擊後超連結）。每個顏色對應到 SDK 的 `ColorSchemeIndex`。

### 02 字體方案 (Font Scheme - `<a:fontScheme/>`)
定義標題 (Major Font) 與本文 (Minor Font) 採用的字體。
- **CJK 強化建議**：針對繁體中文，強烈建議在 `minorFont` 與 `majorFont` 同時配置 `Microsoft JhengHei` 以防止渲染損毀。

### 03 格式方案 (Format Scheme - `<a:fmtScheme/>`)
定義圖形的預設填滿、線條樣式與效果。

---

## 3. PptxGenJS 關聯與自動化

- 換主題色時，PowerPoint 重新解析 `a:schemeClr`。編譯器只把明確綁定且 RGB 相符的 `a:srgbClr` 改為色槽參照，保留透明度等子元素。綁定範圍依所屬母片，涵蓋版面、投影片和該頁關聯的圖表。
- 標題和內文分別以 `+mj-lt`／`+mj-ea` 與 `+mn-lt`／`+mn-ea` 參照主題字型。主題同時填入 `a:ea` 及 `Hant`、`Hans` 的字型對應。
- `a:fmtScheme/a:effectStyleLst` 提供效果槽。原生母片或版面矩形用 `p:style/a:effectRef/@idx` 參照第 1–3 槽。目前效果使用 `a:outerShdw`，空槽為空的 `a:effectLst`。長度由 pt 轉為 EMU，角度為每度 60,000 單位。

桌面 PowerPoint 已驗證更換色票後母片、版面、頁面、表格與圖表的綁定色會更新，更換中英主題字型後標題和內文仍保有段落層級。
