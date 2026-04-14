name: ppt-master
description: "極致簡報藝術 V2.1.8 (Enterprise)：視覺貴族升級。正式具備「網頁繪圖收割 (Web-to-Asset Harvesting)」能力，支援 Retina 級流體圖形與網格漸變自動資產化。"
license: MIT (Derived)
metadata:
  version: "2.1.8"
  category: productivity
  engine: "V2.1.8 Visual-Aesthetic + Concurrent-Harvesting"
  visual_standard: "SLIDESGO-FIDELITY / Retina 2x Rendering"
  aesthetic_parity: "WCAG 4.5:1 / 8pt Grid / Organic Blobs"
  l10n: "Traditional Chinese (Mandarin)"

---

# PPT Master (簡報大師 V2.1.8 Enterprise)








> [!IMPORTANT]
> **唯一作業標準協議 (Mandatory Protocol)**
> 在執行任何簡報生成任務之前，你 **必須首先讀取並嚴格遵循 [COMMANDER.md](./COMMANDER.md) 中規定的 V17.8+ SOP 門檻**。禁止跳過確認步驟，禁止產出本手冊規定以外的自創網頁或混亂流程。

## 核心概述

PPT Master V2.1.5 採用「192 DPI 物理絕對對位」邏輯。系統透過 1:1 的座標收割，確保設計在網頁預覽與 PowerPoint 實體檔案中完全一致。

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
    - **自適應美學 (Adaptive Theme)**：色彩與字體應嚴格遵循 GATE 1 所定義的主題規範，預設優先尊重 PowerPoint 原始的白底物理性。

## 物理代位協議 (Physical Mapping Protocol)


- **座標常量**: 基準 DPI 為 192。
- **編譯模式**: 支援 `fillSlide(renderer)` 動態擷取與靜態 `items` 讀取雙軌制。

## 指揮官操作規範與互動 SOP (Commander SOP)

本技能的執行權力完全由 **[COMMANDER.md](./COMMANDER.md)** 代管。AI 助理必須嚴格執行三階段門檻：

1. **GATE 1 (素材與文本確認)**：提供分頁內容、Layout 構想與 Emoji 素材建議，並等待確認。
2. **GATE 2 (網頁視覺與調整)**：生成 `outputs/preview.html` 供使用者開啟，並進行視覺微調循環。
3. **GATE 3 (實體編譯)**：嚴禁在前兩項通過前產出 PPTX。
