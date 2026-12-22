# 開發者參考資料

本資料夾給**維護轉換器程式**的人參考，製作簡報的 AI 不需要閱讀。

- [OOXML 資料庫](ooxml_db/INDEX.md)記錄部件結構、封裝關聯、單位換算與 PowerPoint 相容性。日常製作簡報所需的 SVG／JSON 用法見 [PPTX 進階功能指南](../PPTX_ADVANCED_FEATURES.md)，動畫語法見 [動畫與轉場語法](../MOTION_SYNTAX.md)。
- `pptxgenjs-api.md`：pptxgenjs API 速查。
- `AI_FLAVOR_RESEARCH.md`：`docs/ANTI_AI_FLAVOR.md` 背後的研究來源與取捨，增修去 AI 味規則時對照。

## 維護用指令

`--compile` 已經會自動做 XML 健康檢查與修補，下面兩個指令只在除錯已產出的 PPTX 時使用：

```bash
node engine.js --xml-health-check "<專案絕對路徑>" [outputFileName]   # 報告寫到 outputs/audits/health_report.md
node engine.js --auto-patch "<專案絕對路徑>" [outputFileName]         # 修補後重新檢查
```

⚠️ 這些筆記原本是為已移除的 manifest 流程（HTML/CSS → manifest JSON → PPTX）撰寫的，其中「需要截圖」「不支援漸層」「stop-opacity 要先跟背景混色」等規則已經過時。實際支援範圍以 `docs/SVG_SAFE_SUBSET.md` 與 `utils/svg/` 的程式碼為準；OOXML 結構與單位換算的部分仍然可以參考。
