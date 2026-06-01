name: ppt-maker
description: "極致簡報藝術 V4.0 (Vision-First Design)：在 Asset-Centric 基礎上加入視覺創意層 [STAGE V]，確保每一頁的技術選擇以「情緒意圖」為優先，而非技術框架。結合 AI 全自動佈局與截圖審核，達成 100% 視覺還原與原生可編輯性的完美平衡。"
license: MIT (Derived)
metadata:
  version: "4.0.0"
  category: productivity
  engine: "V4.0 Vision-First + AI Layout & Screenshot Audit"
  visual_standard: "GALLERY_FIDELITY / Narrative-Arc / Proportional-Harmony"
  aesthetic_parity: "Creative-Sandbox / Glassmorphism-Native-Hybrid / Transparent-Capture"
  l10n: "Traditional Chinese (Mandarin)"

---

# PPT Maker (簡報大師 V4.0 Vision-First Edition)

> [!IMPORTANT]
> **唯一作業標準協議 (Mandatory Protocol)**
> 在執行任何簡報生成任務之前，你 **必須按順序閱讀以下文件**：
> 0. **[COMMANDER.md](./COMMANDER.md) - [STAGE V]** — 必須先產出視覺意圖宣言，禁止跳過。
> 1. **[COMMANDER.md](./COMMANDER.md)** — 雙重審核 SOP 與五個物理斷點。
> 2. **[VECTOR_GOVERNANCE.md](./VECTOR_GOVERNANCE.md)** — 四象限決策矩陣與資產解耦規範。

## 核心概述

PPT Maker V3.5.0 採用「資產驅動型敘事設計 (Asset-Centric Narrative)」。
1. **解耦設計**：將高階視覺裝飾（Web Assets）與內容文字（OOXML）分離。
2. **視覺敘事**：每一頁都是一幅獨立的藝術品，具備明確的「視覺重點 (Visual Focus)」。
3. **自動化審核**：AI 透過全頁佈局預覽圖進行自我修正，確保零重疊、比例完美。

## 渲染路徑規範 (Rendering Paths)

AI 必須在提案階段 (GATE 1) 決定每個物件的渲染方式：

### 1. OOXML 原生路徑 (Native Path)
- **代表性範例 (包含但不限於)**：標題、內文、基礎形狀（矩形、圓角、圓形、多邊形）、單色/簡單漸層填充、裝飾性線條。
- **核心邏輯**：當物件需要「極致清晰度」或「使用者後期編輯權」時，優先走此路徑。

### 2. 網頁資產路徑 (Web Asset Sandbox)
- **代表性範例 (包含但不限於)**：網格漸層 (Mesh)、毛玻璃、複雜光軌、3D 渲染、有機流體、動態畫布效果 (Canvas)、複雜遮罩。
- **核心邏輯**：當物件涉及高階濾鏡、複雜光影渲染或 OOXML 無法實現的視覺藝術感時，啟用此路徑。
- **標準**：以 1920x1080 畫布捕捉為 **透明 16:9 PNG**。
- **創意自主**：**AI 具備完整創意主權**，不應侷限於現有清單，可根據敘事需求自發撰寫任何 HTML/CSS/Canvas/SVG 代碼，以產出「哇！」等級的視覺資產。

### 3. 程式化向量路徑 (PROGRAMMATIC_VECTOR)
- **代表性範例 (包含但不限於)**：具備複雜漸層色彩、圓角弧線、自訂路徑幾何、虛線段邊緣或群組結構之 SVG 圖示、插圖與流程圖表。
- **核心邏輯**：當物件需要零失真還原、支援漸層填充、等比座標對位縮放，且要求在 PowerPoint 內保持完全原生可編輯權時，啟用此路徑。該路徑利用 `svg_to_pptx_engine` 與 `svg_to_ooxml` 進行單一 SVG 元素級別的 OOXML 原生幾何與漸層注入。

## DNA-Scanner 視覺守則

AI 必須確保每一頁符合以下美學守則：
1. **視覺重心 (Visual Focus)**：每頁必須具備一個引導視覺的「英雄元素」。
2. **層次深度 (Layered Depth)**：透過資產層疊與透明度營造 3D 空間感。
3. **動態平衡 (Dynamic Balance)**：避免死板對稱，利用負空間營造張力。
4. **文字可讀性 (Readability)**：背景資產絕不可干擾文字閱讀，對比度必須達標。

## 投影片背景色預設規範 (Slide Background Default Policy)

- **PPTX 原生白底防禦原則**：`engine.js` 對每一頁 slide 物件初始化後，立即設定 `slide.background = { color: 'FFFFFF' }`。
- **確保一致性**：即使 manifest 沒有設定 `SLIDE_BG_COLOR` 元素，或者其 `color` 欄位為空，PPTX 都不會出現黑底或透明底。
- **AI 規劃行為**：若簡報設計上需要白底，AI 可直接省略 `SLIDE_BG_COLOR` 元素，引擎將自動補白；若需要其他特定背景色，則必須在 manifest 中明確指定 `SLIDE_BG_COLOR`。

## 指揮官操作規範 (Commander SOP)

本技能執行由 **[COMMANDER.md](./COMMANDER.md)** 代管，核心流程：
1. **[STAGE V]**：視覺意圖宣言（情緒、氛圍、焦點）。
2. **GATE 0 & 1**：佈局草稿與提案造冊。
3. **GATE 2 & 2.5**：資產捕捉與全頁佈局 Audit。
4. **GATE 3 & 3.5**：實體編譯與 PPTX 截圖審核。

---
*版本: V4.0.0 | 更新: 2026-05-11*
