# [協議] VECTOR-FIRST 向量優先渲染治理規範 (V5.0)

本規範旨在優化 PPT-Maker 渲染引擎的產出品質。在 V5.0 架構中，我們全面廢除了截圖與混合渲染路徑，統一採用 **SVG-First Design + OOXML Native Compilation**。

---

## 1. 原生可編輯性至上原則 (Native Editability First)

所有由 AI 生成的簡報內容，最終都必須在 PPTX 內是「完全可點擊、可編輯、可換色、可縮放」的原生物件。

- ❌ **絕對禁止**：將文字、幾何形狀、裝飾線條合併成一張點陣圖 (PNG/JPEG) 插入 PPT。
- ✅ **強制要求**：AI 必須使用 SVG 的基礎幾何 (`<rect>`, `<circle>`, `<path>`, `<text>`) 來構建畫面。

---

## 2. 嚴格安全子集 (Strict Safe Subset)

為確保 SVG 能 100% 被 `engine.js` 完美轉換為 OOXML，AI 在設計 SVG 時，必須且只能遵守 `SVG_SAFE_SUBSET.md` 定義的白名單。

### 零降級策略 (Zero Downgrade Policy)
- 當引擎遇到不支援的標籤（如 `<pattern>`, `<filter>`, `<mask>`, 不支援的漸層寫法）時，**引擎不會妥協、不會自動截圖、也不會忽略**。
- 引擎會直接拋出錯誤 (Error) 並中斷轉譯。
- AI 收到錯誤後，必須自行檢討並使用安全白名單內的標籤**重新繪製該元素**。

---

## 3. 座標精準對位 (Coordinate Exact Match)

- **唯一畫布**：所有投影片設計的母畫布固定為 **1920 x 1080**。
- **1:1 物理映射**：SVG 檔案中的每一個座標 (`x`, `y`) 與尺寸 (`width`, `height`)，都會被引擎等比例轉換為 PPTX 內以 EMU 為單位的精確座標。
- **無縫接合**：由於沒有截圖補邊問題，物件在 SVG 預覽圖中長怎樣，在最終的 PPTX 中就必須嚴格對齊在同一個位置。

---

## 4. 知識模組化與查詢 (Knowledge Modularity)

- 關於特定形狀、漸層、字體如何在 OOXML 中表達的底層知識，統一存放在 `references/ooxml_db/` 資料庫中。
- AI 在遇到不確定的轉換邏輯時，應主動查閱該資料庫，而非憑空捏造無效的 SVG 或 XML。

---
 *Created: 2026-06-24 | Governance: TAG-FIRST-V5.0 | Registry: MODULAR-SCALING*
