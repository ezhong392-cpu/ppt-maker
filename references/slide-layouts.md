# [佈局規範] Slide Layouts, Typography & Grid System

本文件定義了 PPT Master 生成投影片時的核心空間座標與字體層級，以「絕對數字控制」確保任何情況下在 16:9 (10" x 5.625") 畫布上皆無溢出與重疊。

---

## 🆎 1. 字體層級系統 (Typography Hierarchy)

嚴格遵守以下字體大小極限，拒絕任意漂浮：
*   **H1 主標題 (COVER / SECTION_DIVIDER)**: `72pt`, Bold
*   **H2 頁面大標 (CONTENT)**: `28pt`, Bold
*   **H3 方塊/區塊標題 (Box Title)**: `18pt`, Bold
*   **內文 (Body Text)**: `14pt`, Regular
*   🚨 **防禦底線 (Auto-Fit Constraint)**:
    當使用 `autoFit: true` 時，字體縮小極限 **不得低於 12pt**。一旦內容無法以 12pt 塞進指定方框 `w` 寬度與 `h` 高度內，**必須截斷文字並自動拆分至下一張新投影片** (例如：Slide X-A, Slide X-B)，絕不犧牲可讀性！

---

## 📐 2. 頁面網格基準 (Absolute Grid Basis)

*   **畫布極限**: `W: 10.0` 吋, `H: 5.625` 吋
*   **全局安全邊距 (Margin)**: 0.5 吋
*   **引擎底線禁區 (Footer Bound)**: 引擎會在 `y: 5.3` 強制渲染全局綠線與頁碼。
*   **有效安全高度 (Safe Height)**: 最大 `h: 4.5`。任何元素的 `(y + h)` **絕對不得超過 `5.0`**，保留底部 0.3 吋給引擎綠線。
*   **區塊最小間距 (Gap)**: 至少 `0.3` 吋。

---

## 🏗️ 3. 核心分頁佈局實踐 (Layout Formulas)

### 1. 標題與內文區塊公式 (CONTENT)
最頻繁使用的頁面，必須嚴格切割 Y 軸高低：
*   **頁面標題區 (H2)**: 永遠位於 `x: 0.5, y: 0.5, w: 9.0, h: 0.6`，大小 `28pt`。
*   **主體起始點 (Content Y)**: 內容方框一律從 `y: 1.3` 開始。
*   **最大容器高度**: 單一表格或方框高度最高來到 `h: 3.8` (以避免破底)。

### 2. 雙欄位/多區塊絕對座標 (Column Math)
如果一頁有左右兩個框的佈局：
*   **左欄 X 軸**: `0.5`，寬度 `w: 4.3` 
*   **中央溝槽 (Gutter)**: `0.4`
*   **右欄 X 軸**: `0.5 + 4.3 + 0.4 = 5.2`，寬度 `w: 4.3`

### 3. 中心引力算法 (Center Gravity)
適用於 `COVER` 與 `SECTION_DIVIDER`。
*   計算此頁的全部元素總高度 (如：H1 + Gap + H2)。
*   **置中公式**: `y = (5.625 - 總高) / 2`。
*   例如總高約 1.7 的大標加上副標，其 H1 標題就應該精準落在 `y: 2.0`。

---

## ⚠️ 4. 防禦性排版鐵律 (Absolute Safety Rules)

除了字體不得小於 12pt 之外，AI 生成器必須強迫執行：
1.  **全面封殺 非安全英文字體 (Safe Fonts Only)**: 嚴禁使用 `"Outfit"` 等特殊/雲端字體，會導致 Windows 系統產生符號亂碼 (`Ė Ĩ Ĩ Ĝ Í G Ĥ`)。粗體大字(H1/H2)強制改用 `"Arial Black"`，一般英文使用 `"Arial"`，中文強制使用 `"Microsoft JhengHei"` (微軟正黑體)。
2.  **全面封殺 lineSpacing**: 禁止使用 `lineSpacing: 1.5`（因它代表的是超小像素點數，會導致多行文字重疊成一條線）。只能依賴系統預設行距，或小心使用 `lineSpacingMultiple: 1.2`。
3.  **強制頂部對齊 (Top Alignment)**: 所有超過兩行的文字方塊，必須強制寫上 `valign: 'top'`，絕對不允許文字從中心向外溢出並蓋住鄰近的元素。
4.  **🔴 全域合規掃描觸發條件 (Global Compliance Scan Trigger)**:
    本文件 (`slide-layouts.md`) **任何規則有異動時**，AI 必須執行以下強制掃描，**不得跳過或延後**：
    - 開啟並核查所有 `slides/slide-XX.js`
    - 確認每個 `addShape` 和 `addText` 的 `(y + h)` 嚴格 `<= 5.0`
    - 確認無任何字體使用禁忌清單中的非安全字型
    - 對任何違規項目立即修正並回報使用者

