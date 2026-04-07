# [美學憲法] PPT Master 3.5 通用適地性設計邏輯 (Universal Adaptability)

本文件定義了「意圖導向」的視覺生成規則，確保引擎能針對不同主題（醫療、金融、科技）自動推導最合適的設計參數，並維持極高的視覺對比度與相容性。

---

## 1. 意圖推導矩陣 (Vibe Mapper)

AI 在生成前需根據簡報語境映射至對應的視覺 Token：

| 意圖 (Vibe) | 推薦色系 (Palette) | 圓角 (Radius) | 陰影風格 (Shadow) | 字體對比 (Weight) |
| :--- | :--- | :--- | :--- | :--- |
| **Tech / AI** | 深底 (`0B0E14`) + 霓虹綠 (`00FF41`) | 0.1" (極簡) | Soft Glow (L1) | Semibold / Light |
| **Finance / Biz** | 淺底 (`F8F9FA`) + 經典藍 (`1A73E8`) | 0.0" (嚴肅) | Deep Tight (L2) | Bold / Regular |
| **Medical / Care** | 暖底 (`FEF7E0`) + 療癒綠 (`34A853`) | 0.4" (親和) | Diffused (L1) | Medium / Regular |
| **Creative / Fun** | 多彩 (`FF6D00`) + 活潑紫 (`AF52DE`) | 0.6" (前衛) | Floating (L3) | Bold / Light |

---

## 2. 渲染階層協議 (Rendering Hierarchy Protocol) - 固定標準

為解決物體遮蓋與易讀性問題，所有投影片必須遵循以下垂直順序：

1.  **Level 0: 底層 (Background)** - 原始底圖或填色。
2.  **Level 1: 遮罩層 (Mesh/Filter)** - 必須在內容**下方**渲染。透明度介於 20-60%。
3.  **Level 2: 裝飾層 (Decoration)** - 框線、無意義裝飾性形狀。
4.  **Level 3: 內容層 (Text/Content)** - **頂層**。標題明度必須為 100% (FFFFFF/000000)，嚴禁套用透明度。

---

## 3. 視覺對比與易讀性規範 (Accessibility Shield)

-   **白盾原則 (White Shield)**：在深色背景下，所有標題必須使用 `FFFFFF` 且不帶透明度。
-   **黑盾原則 (Black Shield)**：在淺色背景下，標題自動轉為 `0B0E14` (視覺黑)。
-   **避震間距 (Golden Ratio Gap)**：組件間距 $Gap = Height \times 0.618$。

---

## 4. 系統相容性規則 (Technical Stability)

-   **字體全相容**：優先使用 `Segoe UI` (Win), `Helvetica` (Mac), `Arial` (Universal)。避開複合字體名稱（如 Semibold），改用 `bold: true`。
-   **穩定陰影**：不使用極端偏移。標準：`blur: 12, offset: 4, opacity: 0.15`。

---

## 5. 自動化執行流程 (Workflow)

1.  **Vibe Extraction**: 識別內容類型。
2.  **Token Generation**: 產出對應主題配置。
3.  **Bottom-up Rendering**: 依據層次協議（0 -> 1 -> 2 -> 3）執行繪製。
4.  **Contrast Audit**: 檢核對比度是否過關。

> "Design is not what it looks like, it's how it works across contexts."
