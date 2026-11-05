# 開發者參考資料

本資料夾給**維護轉換器程式**的人參考，製作簡報的 AI 不需要閱讀。

- `ooxml_db/`：OOXML 結構、DrawingML 元素與單位換算筆記。
- `pptxgenjs-api.md`：pptxgenjs API 速查。

## 維護用指令

`--compile` 已經會自動做 XML 健康檢查與修補，下面兩個指令只在除錯已產出的 PPTX 時使用：

```bash
node engine.js --xml-health-check "<專案絕對路徑>" [outputFileName]   # 報告寫到 outputs/audits/health_report.md
node engine.js --auto-patch "<專案絕對路徑>" [outputFileName]         # 修補後重新檢查
```

⚠️ 這些筆記原本是為已移除的 manifest 流程（HTML/CSS → manifest JSON → PPTX）撰寫的，其中「需要截圖」「不支援漸層」「stop-opacity 要先跟背景混色」等規則已經過時。實際支援範圍以 `docs/SVG_SAFE_SUBSET.md` 與 `utils/svg/` 的程式碼為準；OOXML 結構與單位換算的部分仍然可以參考。
