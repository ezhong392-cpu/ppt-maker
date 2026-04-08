---
name: ppt-master
description: "極致簡報藝術 V13.7 (LTS)：敘事畫卷與物理座標代管引擎。實作「簡報即畫作」美學，確保 PPTX 與網頁預覽在 192 DPI 下具備 1:1 的藝術完整性。"
license: MIT (Derived)
metadata:
  version: "13.7.0"
  category: productivity
  engine: "Narrative Architecture: V13.7 Bridge (Dynamic Harvest) + PptxGenJS"
  visual_standard: "K-PUNK EDITORIAL V3 / Dynamic Flow Alignment"
  aesthetic_parity: "WCAG 4.5:1 / 8pt Grid Artistry"
  l10n: "Traditional Chinese (Mandarin)"

---

# PPT Master (簡報大師 V13.7 LTS)

## 核心概述

PPT Master V13.7 採用「192 DPI 物理絕對對位」邏輯。系統透過 1:1 的座標收割，確保設計在網頁預覽與 PowerPoint 實體檔案中完全一致。

## DNA-Scanner 掃描規範 (規律掃描)

在生成任何投影片之前，AI 必須自發執行以下「規律掃描」，以確保設計邏輯的客觀性：

### 1. 層級完整性 (Layer Integrity)
- **Layer 0 (Background)**: 必須存在且為所有其他物件的底座。
- **Layer 1-49 (Decorations)**: 裝飾層、網格、輔助線。
- **Layer 50-99 (Content)**: 所有的「內容文字」與主要圖片。
- **Layer 100+ (Topmost)**: 狀態標註、浮水印、極端強調。

### 2. 空間規律 (Spatial Logic)
- **8pt Grid Artistry**: 所有座標、寬高、間距必須對齊 8 點網格。
- **邊界保護**: 安全邊距為 100px。標題區 (y: 100-250)，內容區 (y: 300-800)。
- **文字渲染**: 標題 (Hero) 80pt，副標 (Sub) 32pt，內文 (Body) 24pt。

### 3. 視覺敘事與藝術守衛 (Aesthetic & Narrative Guard)
- **物理對位完整性 (Content Physical Integrity)**: 
    - **192 DPI 映射**：`Inch = PX / 192`。這對應到 10" x 5.625" 的 PPT 佈局。
    - **對比度門檻**：文字與背景對比度必須符合 WCAG AA (>= 4.5:1)。
- **設計風格**:
    - **Dark Mode First**: 強烈建議使用深色背景 (#000000 或 #0D1117)。
    - **Monospace Accent**: 技術數據使用 Courier New 字體。

## 物理代位協議 (Physical Mapping Protocol)

- **座標常量**: 基準 DPI 為 192。
- **編譯模式**: 支援 `fillSlide(renderer)` 動態擷取與靜態 `items` 讀取雙軌制。

## 內容優先流程 (Content-First Workflow)

1. **文本草案 (`presentation_content.md`)**: 定義每頁故事點與內容。
2. **設計系統 (`design_system.md`)**: 定義配色與字級。
3. **實作 (`slides/*.js`)**: 使用 `Renderer` 寫作。
4. **編譯 (`engine.js`)**: 生成 `.pptx`。
