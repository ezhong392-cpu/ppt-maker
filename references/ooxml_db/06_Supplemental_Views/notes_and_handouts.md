# [06] 輔助檢視 (Supplemental Views) - p:notes / p:handout

PowerPoint 不僅包含投影片內容，還包含用於講師提示與列印輸出的輔助部件。

## 1. 講師備忘錄 (Speaker Notes - `<p:notes>`)

備忘錄是與每一張投影片關聯的獨立 XML 檔案 (`notesSlideN.xml`)。
- **關聯機制**：
  - `slideN.xml` ➔ `notesSlideN.xml` (Relationship Type: `.../notesSlide`)
  - `notesSlideN.xml` ➔ `notesMaster.xml` (Relationship Type: `.../notesMaster`)
- **結構區塊**：
  - `<p:cSld>`: 包含繪圖樹 (`spTree`)。
  - `<p:ph type="body"/>`: 核心屬性，存放講師要看的文字內容。
  - `<p:ph type="sldImg"/>`: 存放該投影片縮圖的佔位符。

---

## 2. 講義母片 (Handout Master - `<p:handoutMaster>`)

定義了將多張投影片列印在同一張紙上的佈局規則。
- **關鍵標籤**：
  - `<p:handoutMaster>`: 根元素。
  - `<p:sldNum>`: 頁碼定義。
  - `<p:hdr>` / `<p:ftr>`: 頁首與頁尾。

---

## 3. 備忘錄母片 (Notes Master - `<p:notesMaster>`)

所有 `notesSlide` 的全域樣式定義。
- **職責**：定義字體、頁面大小以及縮圖與文字框的相對位置。

> [!IMPORTANT]
> **AI 除錯提示**：
> 在 `PptxGenJS` 中，使用 `slide.addNotes("...")` 時，引擎會自動處理 `notesSlide` 的 生成。但在手動解析 XML 時，請確保 `rId` 指向正確的媒體 ID，否則投影片縮圖將無法在備忘錄中顯示。
