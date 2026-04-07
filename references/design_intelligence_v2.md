# PPT Master 核心智慧庫 (Design Intelligence v2.0)

本文件整合了來自 17 套專業範本的「物理數據」與「設計心理學規則」，為 VLM 視覺審計提供 Ground Truth。

---

## 1. 物理版面特徵 (Physical Mining Summary)
根據 `template_coordinates_db.json` 的大數據解析：

### A. 標題與導航區 (Header & Navigation)
- **典型標題座標**: `Left: 0.05 ~ 0.27`, `Top: 0.05 ~ 0.14`。
- **佔幅寬度**: 通常佔寬度的 `40% ~ 90%`。
- **對齊慣性**: 標題物件通常與左邊界保持 `0.05` (5%) 的安全距離。

### B. 核心內容區 (Main Content Area)
- **單一重點型 (Hero)**: 中心座標約為 `(0.5, 0.45)`，物件寬度約 `0.6`。
- **對比型 (Split)**: 左右分割線約落在 `0.48 ~ 0.52`。
- **矩陣型 (Bento/Matrix)**: 物件間距 (Gutter) 穩定在 `0.02 ~ 0.04`。

### C. 視覺邊界 (Safety Margins)
- **物理邊界**: 絕大多數內容物不超過 `Left: 0.03` 與 `Right: 0.97`。

---

## 2. 視覺規則映射 (Rules-to-Data Mapping)
將 `design_principles.md` 轉化為可回饋引擎的邏輯：

- **RULE-01 (6x6 定律)**: 
    - `IF TextBox.Lines > 6 OR WordsPerLine > 6 THEN TRIGGER: Split_To_Next_Slide`
- **RULE-02 (圖左文右)**:
    - 基準範式：`Image.Left: 0.05 ~ 0.45`, `Text.Left: 0.5 ~ 0.95`。
- **RULE-03 (文字對比度)**:
    - 視覺標準：`Font_Weight: Bold` 應用於 `Title` 與 `Key_Metrics`。

---

## 3. VLM 審計協議 (Audit Protocol for Gemini 3.1 Flash-Lite)

當 VLM 掃描簡報截圖時，必須檢查以下偏差值：

### [CRITICAL] 物理碰撞與溢位 (Physical Collision)
- **檢查點**: 檢查是否有文字物件 `Top + Height > 0.85` (底線過低) 或 `Left < 0.03` (過於靠左)。
- **錯誤代碼**: `BOUNDARY_VIOLATION`。

### [HIGH] 視覺動線與重心 (Visual Balance)
- **檢查點**: 檢查畫面的視覺重心是否落在 `Center` 或符合 `Z型動線`。若右下角過重而左上角全空，標示為 `BALANCE_ISSUE`。

### [MEDIUM] 層級辨識度 (Hierarchy Review)
- **檢查點**: 標題與內文的視覺重量比 (Weight Ratio)。若標題不夠顯眼，建議加粗。

---

## 4. Token 成本控制參數
- **Audit Sampling**: 僅對 `INDEX=0` (封面) 與內容密度最高的 3 個頁面進行 Full Vision Audit。
- **Correction Cache**: 當 VLM 提出座標修正建議 (例如：`Left 0.05 -> 0.08`)，將此偏移量快取到 `corrections_cache.json`，應用於後續同類型的 Slide。
