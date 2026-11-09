# PPT-Maker Skill

## 核心理念：SVG-First Design + OOXML Native Compilation

所有投影片先在 SVG 畫布（$1920 \times 1080$）上設計，再直接編譯為 PPTX 原生物件。產出的不是圖片，而是能在 PowerPoint 中直接編輯的形狀、文字與圖片。

給 AI 讀的執行規範在 [SKILL.md](SKILL.md) 與 [docs/](docs/)；本文件說明人要怎麼使用。維護轉換器程式的參考資料在 [docs/dev/](docs/dev/)。

## 如何使用此 Skill

### 前置準備
1. 確認已安裝 Node.js 執行環境。
2. 在此 Skill 目錄下安裝相依套件：
   ```bash
   npm install
   ```
3. （選用）Windows 且安裝 PowerPoint 時，編譯完成會自動產出每頁的審查截圖。

### 製作流程
啟動對話時，告訴 AI 您的簡報專案根目錄路徑（`{ProjectRoot}`，例如：`D:/my-slides/`）。AI 會依照以下三個步驟進行，並在兩個停頓點等您確認：

1. **大綱與風格**：AI 在對話中用文字列出每頁的標題、重點、版面，以及整體風格。色票與字級另存在 `wireframes/wireframe_0.svg`，供自動檢查使用。
   > **停頓點 1**：確認大綱與風格。想先看每頁的版面草稿，跟 AI 說「我想先看版面」即可（詳細路線）。
2. **正式設計稿**：依確認後的大綱，在 `slides/` 畫出每頁完稿 SVG。
   > **停頓點 2**：檢視完稿，可多輪微調（換色、改位置、調大小）直到滿意。
3. **編譯輸出**：執行 `node engine.js --compile "<專案路徑>"`，產出 `outputs/presentation.pptx` 與 `outputs/audits/` 審查截圖。

### 專案目錄結構

```text
{ProjectRoot}/
├── templates/      ← （選用）公司或品牌的 PPTX 範本，AI 會沿用它的配色與字型
├── wireframes/     ← 規格表（詳細路線另有逐頁線框稿）
├── slides/         ← 正式設計稿
├── user_images/    ← （選用）您要放進簡報的照片
└── outputs/        ← 編譯結果與審查截圖
```

---

## 圖片素材與系統限制

- **使用者圖片素材 (user_images/)**：若要插入實際照片，請自行放在 `{ProjectRoot}/user_images/`。引擎編譯時會以 `<p:pic>` 嵌入 PPTX，不會修改原檔。
- **純向量手繪原則**：不使用 AI 圖像生成工具，所有圖示與裝飾都由 SVG 程式碼繪製。
- **SVG 語法限制**：不支援濾鏡、遮罩、裁切路徑等效果，詳見 [docs/SVG_SAFE_SUBSET.md](docs/SVG_SAFE_SUBSET.md)。

## 版本紀錄

版本號只記錄在 `package.json`，變更內容以 git commit 為準。
