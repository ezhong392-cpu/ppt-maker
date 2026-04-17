name: ppt-master
description: "極致簡報藝術 V2.3.0 (Narrative Poster Edition)：全面導入「視覺敘事海報化」架構。每頁均以海報張力為標準，結合 Sovereign Design API 與 AI 場景判斷力，產出兼具故事連貫性與視覺爆發力的簡報。"
license: MIT (Derived)
metadata:
  version: "2.3.0"
  category: productivity
  engine: "V2.3.0 Narrative-Poster + Sovereign-Design"
  visual_standard: "POSTER_FIDELITY / Scene-Palette / Extreme-Hierarchy"
  aesthetic_parity: "Hero-Intensity / Backdrop-Blob / Offset-Grid"
  l10n: "Traditional Chinese (Mandarin)"

---

# PPT Master (簡報大師 V2.3.0 Narrative Poster Edition)

> [!IMPORTANT]
> **唯一作業標準協議 (Mandatory Protocol)**
> 在執行任何簡報生成任務之前，你 **必須按順序閱讀以下三個文件**：
> 1. **[COMMANDER.md](./COMMANDER.md)** — 三閘門 SOP，禁止跳過
> 2. **[references/AESTHETIC_CORE.md](./references/AESTHETIC_CORE.md)** — 物理規範、比例規律、場景色調
> 3. **[references/NARRATIVE_DESIGN.md](./references/NARRATIVE_DESIGN.md)** — 每種頁面類型的敘事設計策略

## 核心概述

PPT Master V2.3.0 採用「海報導向敘事設計」。每一頁都有明確的**英雄元素 (Hero Element)**，文字層級採**極端對比**，確保在投影機輸出下依然清晰有力。最終透過 1:1 的物理座標換算，確保網頁預覽與 PPTX 實體視覺完全一致。

## DNA-Scanner 掃描規範 (強制執行)

在生成任何投影片之前，AI 必須自發執行「規律掃描」：

### 1. 層級完整性 (Layer Integrity)
- **Layer 0 (Background)**: Mesh Gradient 底座，必須存在。
- **Layer 10-20 (Atmosphere)**: Backdrop Blobs、大氣光暈。
- **Layer 30-40 (Background Anchor)**: 背景裝飾大字/圖形，opacity 4-8%。
- **Layer 50-99 (Content)**: 所有標題、內文、Glass Cards。
- **Layer 100+ (Topmost)**: Marker 標籤、浮水印。

### 2. 空間與字體規範 (Spatial & Typography)
- **安全邊距**: 左右各 160px，上 100px，下 160px。
- **禁止水平居中**：主標題 x 固定於 160-240px 範圍。
- **字體層級**（必須遵守）：

  | 層級 | 字級 | 說明 |
  |---|---|---|
  | Hero Title | **160-200px** | 頁面主標題 |
  | Section Label | 80-100px | 工具名/章節小標 |
  | Body | **48-56px** | 一般內文 |
  | Caption/Marker | 28-36px | 說明文字 |
  | Background Anchor | 400-600px | 裝飾背景大字 |

### 3. 設計思考強制協議 (Design Thinking Protocol)
AI 完成每個 slide JS **後**，必須自問：
```
☐ 這頁的「英雄元素」是什麼？觀眾第一眼會看向哪裡？
☐ 主標題 ≥ 160px？內文 ≥ 48px？
☐ 是否有 Background Anchor（背景大字/錨點）？
☐ 主標題是否偏位設計（非置中）？
☐ [Harvested] 元素是否與標題產生景深重疊？
☐ 文字下是否有 Backdrop Blob 確保投影可辨識？
☐ 場景色調是否與 AESTHETIC_CORE §4 的段落匹配？
☐ 頁面類型是否與 NARRATIVE_DESIGN 中的策略吻合？
```
若有任何一條未通過，**必須修正後再提交**。

## 物理代位協議 (Physical Mapping Protocol)

- **設計單位**: HTML px（基準 1920x1080）。
- **PPTX 換算**:
  - 座標/尺寸：`emu = Math.round(px / 192 * 914400)`
  - 字體：`halfPt = Math.round(px * 72 / 192 * 200)`
- **向量優先治理**: 參閱 [VECTOR_GOVERNANCE.md](./VECTOR_GOVERNANCE.md)。

## 指揮官操作規範 (Commander SOP)
本技能執行由 **[COMMANDER.md](./COMMANDER.md)** 代管。三階段門檻：
1. **GATE 1**: 提案 `presentation_content.md` → 等待確認
2. **GATE 2**: 生成 `outputs/preview.html` → 視覺微調
3. **GATE 3**: 確認 px→EMU 換算 → 實體編譯

license: MIT (Derived)
metadata:
  version: "2.2.0"
  category: productivity
  engine: "V2.2.0 Hybrid-Aesthetic + Alpha-Transparent Harvesting"
  visual_standard: "NOTEBOOK_LM_FIDELITY / Canvas-Driven Balancing"
  aesthetic_parity: "Alpha-Channel Integrity / Glass-morphism V2 / Sibling Consensus"
  l10n: "Traditional Chinese (Mandarin)"

---

# PPT Master (簡報大師 V2.2.0 Computational Aristocracy)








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
- **向量優先治理**: **必須參閱並遵循 [VECTOR_GOVERNANCE.md](./VECTOR_GOVERNANCE.md)** 進行「顯式標記 (Explicit Tagging)」，以極大化原生可編輯性。

## 指揮官操作規範與互動 SOP (Commander SOP)

本技能的執行權力完全由 **[COMMANDER.md](./COMMANDER.md)** 代管。AI 助理必須嚴格執行三階段門檻：

1. **GATE 1 (素材與文本確認)**：提供分頁內容、Layout 構想與 Emoji 素材建議，並等待確認。
2. **GATE 2 (網頁視覺與調整)**：生成 `outputs/preview.html` 供使用者開啟，並進行視覺微調循環。
3. **GATE 3 (實體編譯)**：嚴禁在前兩項通過前產出 PPTX。
