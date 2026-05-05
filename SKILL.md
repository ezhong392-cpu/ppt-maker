name: ppt-master
description: "極致簡報藝術 V3.5.0 (Asset-Centric Narrative)：從「模板套用」轉向「動態資產驅動」。將視覺與內容解耦，每一頁都是獨立藝術品，結合 AI 全自動佈局審核，達成 100% 視覺還原與原生可編輯性的完美平衡。"
license: MIT (Derived)
metadata:
  version: "3.5.0"
  category: productivity
  engine: "V3.5.0 Asset-Centric + AI Layout Audit"
  visual_standard: "GALLERY_FIDELITY / Narrative-Arc / Proportional-Harmony"
  aesthetic_parity: "Creative-Sandbox / Glassmorphism-Native-Hybrid / Transparent-Capture"
  l10n: "Traditional Chinese (Mandarin)"

---

# PPT Master (簡報大師 V3.5.0 Asset-Centric Edition)

> [!IMPORTANT]
> **唯一作業標準協議 (Mandatory Protocol)**
> 在執行任何簡報生成任務之前，你 **必須按順序閱讀以下文件**：
> 1. **[COMMANDER.md](./COMMANDER.md)** — V3.5 雙重審核 SOP，禁止跳過。
> 2. **[references/ooxml_db/AI_QUICK_LOOKUP.md](./references/ooxml_db/AI_QUICK_LOOKUP.md)** — 渲染路徑決策路由。
> 3. **[VECTOR_GOVERNANCE.md](./VECTOR_GOVERNANCE.md)** — 向量優先與資產解耦規範。

## 核心概述

PPT Master V3.5.0 採用「資產驅動型敘事設計 (Asset-Centric Narrative)」。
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

## DNA-Scanner 視覺守則

AI 必須確保每一頁符合以下美學守則：
1. **視覺重心 (Visual Focus)**：每頁必須具備一個引導視覺的「英雄元素」。
2. **層次深度 (Layered Depth)**：透過資產層疊與透明度營造 3D 空間感。
3. **動態平衡 (Dynamic Balance)**：避免死板對稱，利用負空間營造張力。
4. **文字可讀性 (Readability)**：背景資產絕不可干擾文字閱讀，對比度必須達標。

## 指揮官操作規範 (Commander SOP)

本技能執行由 **[COMMANDER.md](./COMMANDER.md)** 代管，核心三閘門：
1. **GATE 1 (詳盡提案)**：風格定義、逐頁詳解與渲染路徑造冊。
2. **GATE 2 (資產生成與審核)**：Web 資產截圖、全頁佈局 Audit、自我修正。
3. **GATE 3 (實體編譯)**：原生內容合成與 PPTX 交付。

---
*版本: V3.5.0 | 更新: 2026-04-23*
