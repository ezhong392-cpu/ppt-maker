# [03] 投影片母片 (Slide Master) - p:sldMaster

`p:sldMaster` 是簡報視覺規範的最頂層。它定義了所有繼承版面 (Layouts) 的預設外觀、文字樣式樹與共有物件（如 Logo 浮水印）。

## 1. 根元素與命名空間 (Root Element)

*   **根元素**：`<p:sldMaster>`
*   **命名空間**：`xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`

---

## 2. 核心架構元件

AI 必須特別注意母片內的以下兩個結構：

### 共通投影片資料 (Common Slide Data - `<p:cSld/>`)
包含母片上的靜態背景、裝飾圖案、以及**全域定位的佔位符樣式**（Title, Date, Footer）。

### 文字樣式樹 (Text Styles - `<p:txStyles/>`)
定義了所有 9 層本文清單 (Body Levels) 的字體、縮排與符號預設。
- **冷熱分離提示**：此類數據通常靜態儲存在 `static_mapping.json` 中。

---

## 3. 繼承影響

- **全域性**：當你在 `p:sldMaster` 更改標題顏色為紅色，除非下層 Layout 有明確覆蓋，否則所有投影片標題都會變成紅色。
- **PptxGenJS 關聯**：透過 `pres.defineSlideMaster()` 函式直接對應此 XML 結構。

> [!CAUTION]
> **AI 安全守則**：
> 1. 母片必須與一個或多個 `sldLayout` 建立顯式關聯 (`r:id`)。
> 2. `p:sldMaster` 中引用的主題編號 (`r:theme1`) 必須與 `theme.xml` 精確匹配，否則母片渲染會完全損毀。
