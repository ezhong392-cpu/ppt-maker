# [L5] Data Mapping Nodes - 冷熱分離資料

本層級定義了高階 API 屬性與低階 OOXML 標籤之間的轉換矩陣。

## 核心文檔
- **[static_mapping.json](static_mapping.json)**: 
  - 靜態屬性對照表。
- **[dynamic_mapping.json](dynamic_mapping.json)**: 
  - 動態動畫與轉場對照表。
- **[mapping_logic_guide.md](mapping_logic_guide.md)**: 
  - 單元換算與分層執行導引。

> [!IMPORTANT]
> **熱數據與冷數據建議**：
> 在生成每一頁內容時，AI 必須參見 `static_mapping.json` 以確保 XML 標籤名稱的正當性。
