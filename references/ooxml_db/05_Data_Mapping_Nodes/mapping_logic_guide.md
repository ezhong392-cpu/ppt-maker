# [05] 資料映射引擎 (Data Mapping Engines) - 核心運作邏輯

本層級是 `ppt-master` 的「熱數據」核心，負責將高階設計參數轉換為低階的 OOXML 標籤。

## 1. 靜態映射 (Static Mapping)
- **檔案**：`static_mapping.json`
- **職責**：處理基本形狀、顏色、文字樣式與位置。
- **計算公式**：
  - **EMU 轉換**：`px * 9525` (預設 96 DPI)。
  - **文字大小**：`pt * 100`。
  - **色彩**：移除 Hex 井字號 (`#`)，封裝於 `<a:srgbClr>`。

## 2. 動態映射 (Dynamic Mapping)
- **檔案**：`dynamic_mapping.json`
- **職責**：處理動畫 (`p:timing`)、轉場 (`p:transition`) 與時間軸控制。
- **觸發邏輯**：
  - `click` ➔ `onBegin` 觸發
  - `afterPrevious` ➔ `onAfter` 觸發
  - `withPrevious` ➔ `onWith` 觸發

---

## 3. 冷熱分層開發模式 (Hot/Cold Layering)

| 類型 | 層級 | 特性 | 讀取時機 |
| :--- | :--- | :--- | :--- |
| **冷數據 (Cold)** | Layer 01-04 | 靜態 XML 結構、繼承規則 | 僅在初始化或除錯時讀取 |
| **熱數據 (Hot)** | Layer 05 | 屬性映射、數值計算、動畫預設 | **生成每一頁 PPT 時即時調用** |

> [!IMPORTANT]
> **AI 執行提示**：
> 當你調用 `PptxGenJS` 生成 PPT 時，必須優先參照 `static_mapping.json` 以確保 XML 標籤的 `attr` 名稱與結構 100% 正確，特別是 `sz` (Size) 與 `off` (Offset) 的單位換算。
