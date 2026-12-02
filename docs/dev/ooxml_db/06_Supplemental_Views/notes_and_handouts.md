# [06] 輔助檢視 (Supplemental Views) - p:notes / p:handout

PowerPoint 不僅包含投影片內容，還包含用於講師提示與列印輸出的輔助部件。

## 1. 講師備忘錄 (Speaker Notes - `<p:notes>`)

備忘錄是與每一張投影片關聯的獨立 XML 檔案 (`notesSlideN.xml`)。
- **關聯機制**：
  - `slideN.xml` ➔ `notesSlideN.xml` (Relationship Type: `.../notesSlide`)
  - `notesSlideN.xml` ➔ `notesMaster.xml` (Relationship Type: `.../notesMaster`)
  - `notesSlideN.xml` 也以 `.../slide` 關聯指回原投影片。
- **結構區塊**：
  - `<p:cSld>`: 包含繪圖樹 (`spTree`)。
  - `<p:ph type="body"/>`: 核心屬性，存放講師要看的文字內容。
  - `<p:ph type="sldImg"/>`: 提供 PowerPoint 顯示關聯投影片的預留位置。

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
> 編譯器以 SVG 檔名配對文字檔，透過 `slide.addNotes()` 寫入。除錯時從投影片的 `.rels` 追到 `p:notes`，再檢查 `body` 預留位置下的文字。回歸測試涵蓋跳號、空白頁、UTF-8 與換行。
