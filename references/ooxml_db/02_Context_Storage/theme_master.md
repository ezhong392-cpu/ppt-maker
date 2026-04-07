# [02] 主題母片 (Theme Master) - theme.xml

`theme.xml` 位於 `/ppt/theme/` 目錄，是簡報所有視覺風格、色盤、字體體系及圖形格式的單一真理來源 (SSOT)。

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

在 `PptxGenJS` 中，雖然沒有直接編輯 `theme.xml` 的 API，但你能透過定義母片時的色彩物件與 `theme` 屬性來間接生成。若要進行深度的企業識別 (CI) 定對，建議建立自定義的 `THEME_CONTEXT.json` 並映射至上述 scheme。

> [!CAUTION]
> **AI 安全守則**：
> 1. 當你更新投影片物件的 `color: "Acc1"` 時，這是在參照主題中的 `Accent 1` 色彩。若 `theme.xml` 損毀，所有引用該顏色標籤的物件都會變成灰色。
> 2. `theme.xml` 必須與 `presentation.xml` 建立正確的關係，否則整個簡報的顏色與字體會恢復為預設的 Calibri 與黑白色。
