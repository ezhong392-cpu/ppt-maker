---
name: ppt-master
description: "進階簡報大師：從零開始構建、編輯與分析專業級 PowerPoint。具備動態視覺分析、模組化開發流程與繁體中文排版優化。支援 PptxGenJS 與 MarkItDown 技術棧。"
license: MIT (Derived)
metadata:
  version: "2.0"
  category: productivity
  engine: PptxGenJS
---

# PPT Master (簡報大師)

## 核心概述

本技能專門用於處理企業級 PowerPoint 任務：從內容深度分析、範本自動化編輯，到透過 `PptxGenJS` 完全從零建構高質感的動態簡報。透過「一頁一模組」的架構，確保大型專案的可維護性與並行開發效率。

## 快速指南

| 任務類型 | 推薦工具 | 操作手冊 |
|----------|----------|----------|
| 內容分析與提取 | MarkItDown | 使用 `python -m markitdown input.pptx` |
| 範本編輯/XML 渲染 | Python/JS | 參考 [編輯規範](references/slide-layouts.md) |
| 高質感從零建構 | PptxGenJS | 參考 [建構流程](#建構簡報工作流) |

## 設計基準線

| 項目 | 規範 | 備註 |
|------|------|------|
| **預設尺寸** | 10" x 5.625" (16:9) | 現代寬螢幕標準 |
| **色彩格式** | 6 位 Hex 色碼 (不含 #) | 例如 `"1A1A1A"` |
| **繁體中文字體** | `"Microsoft JhengHei"` | 微軟正黑體 (優選) |
| **英文字體** | `"Arial"` 或 `"Roboto"` | 無襯線字體 |
| **技術架構** | 模組化 JS (One File Per Slide) | 專為並行開發優化 |

## 建構簡報工作流

> [!IMPORTANT]
> **第 0 步（強制前置，不可跳過）：讀取全域設計規範**
> 在新增或修改任何一張投影片之前，AI **必須先完整閱讀** `references/slide-layouts.md`。
> - 若 `slide-layouts.md` **自身有任何規則異動**，則必須觸發**全域合規掃描 (Global Compliance Scan)**：逐一核查所有 `slides/slide-XX.js` 中每個 `addShape / addText` 的 `(y + h) <= 5.0`，發現違規立即修正。
> - 違反此步驟直接修改投影片，屬於**高風險工程操作**，後果是舊頁面存在隱性衝突。

### 第 1 步：內容與受眾分析
分析簡報主題、目標對象與情境調性。

### 第 2 步：動態風格選定
AI 根據主題動態生成或從 [設計系統](references/design-system.md) 挑選基準色盤。

### 第 3 步：頁面佈局規劃
將每張投影片分類為封面、目錄、章節、內容或總結，並對應到 [佈局手冊](references/slide-layouts.md)。

### 第 4 步：平行開發投影片模組
在 `slides/` 目錄下生成獨立的投影片檔案（如 `slide-01.js`, `slide-02.js`）。

### 第 5 步：核心引擎編譯
執行 `node templates/engine.js <輸出路徑>.pptx` 將所有模組編譯為單一 `.pptx` 檔案。

### 第 6 步（強制驗收）：合規掃描 + 產物驗證
編譯完成後，逐一確認：
- 是否所有 `(y + h) <= 5.0`（無方塊壓到引擎底線）
- 是否所有字體均為安全字體（無 `Outfit` 等雲端字體）
- 輸出的 `.pptx` 檔案是否可正常開啟

---

## 投影片模組格式

每張片子皆為一個獨立、可讀取的 JS 檔案：

```javascript
// slide-01.js
const pptxgen = require("pptxgenjs");

const config = {
  type: 'COVER',
  index: 1,
  title: '年度技術報告'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: theme.bg };

  // 標題區域
  slide.addText(config.title, {
    x: 1, y: 2, w: 8, h: 1,
    fontSize: 44, fontFace: "Microsoft JhengHei",
    color: theme.primary, bold: true, align: "center"
  });

  return slide;
}

module.exports = { createSlide, config };
```
