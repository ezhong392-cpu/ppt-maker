---
name: ppt-maker
description: 簡報生成引擎，將大綱確認後的 SVG 設計稿無損編譯為原生可編輯的 PPTX 物件
---

# PPT-Maker

基於 **「確認大綱與風格 → SVG 設計稿 → OOXML 原生編譯」** 的簡報生成技能。

---

## 🚦 必須遵守的核心指南（各司其職）

1. **`docs/COMMANDER.md`（流程法典）**：
   - 定義 3 步工作流：確認大綱與風格 $\to$ `slides/` 設計稿 $\to$ 一鍵編譯。
   - Step 1 預設走**快速路線**（用文字確認大綱，不畫逐頁線框稿）；使用者想先看版面時才走**詳細路線**。
   - 嚴格遵守 2 個強制停頓點（Milestones），未經使用者確認嚴禁擅自跳步或自行編譯！
2. **`docs/DESIGN_GUIDE.md`（視覺法典）**：
   - 分兩層：**技術規範**（必守：線框稿標準、`wireframe_0.svg` 規格、最小字級、不超框不重疊、轉換陷阱）與**預設風格**（留白、行距、配色、裝飾，使用者或範本沒指定時才用）。
3. **`docs/PAGE_PATTERNS.md`（參考版面，選用）**：
   - 封面、概覽、介紹、重點、對比、流程、結尾 7 種常見頁面的參考版面，每種都有 `layouts/` 骨架可直接複製。沒有方向時參考，不是每頁都要套用。
4. **`docs/SVG_SAFE_SUBSET.md`（語法沙盒）**：
   - 定義編譯器標籤白名單、絕對禁令（嚴禁 filter/mask）與已知轉換限制。
5. **`docs/ICON_GUIDE.md`（圖示指南）**：
   - 頁面需要圖示時使用。圖示一律直接畫在 slide SVG 內，不另存檔案。
6. **`docs/TEMPLATE_DNA.md`（範本 DNA，選用）**：
   - 使用者提供 PPTX 範本時使用，由範本自動產生 `wireframe_0.svg` 的色票與字型。

---

## 🎨 標準工作流與目錄規範

```text
{專案根目錄}/
├── templates/              ← [Step 0，選用] 使用者提供的 PPTX 範本
├── template_dna/           ← [Step 0，選用] 範本分析結果
├── wireframes/
│   ├── wireframe_0.svg     ← [Step 1] 全域規格：色票、字體階層、元件樣式、整份大綱
│   ├── wireframe_1.svg     ← [Step 1，僅詳細路線] 第 1 頁佈局線框
│   └── wireframe_2.svg
├── slides/
│   ├── slide_1.svg         ← [Step 2] 第 1 頁正式設計稿 (SSOT)
│   └── slide_2.svg
├── user_images/            ← （選用）使用者提供的實際照片
└── outputs/
    ├── previews/           ← [Step 1、2] 設計稿預覽圖
    ├── presentation.pptx   ← [Step 3] 100% 原生可編輯 PPTX
    └── audits/slide_1.png  ← [Step 3] PPTX 成品截圖，與 previews/ 對照找轉換走樣
```

- **範本分析指令**（選用，使用者有提供範本時）：
  ```bash
  node engine.js --analyze-template "<專案絕對路徑>"
  ```
- **新增投影片指令**（選用，某頁版面剛好符合某種參考版面時，從 `layouts/` 複製骨架；代號見 `docs/PAGE_PATTERNS.md`）：
  ```bash
  node engine.js --add-slide "<專案絕對路徑>" <類型代號> [頁碼]
  ```
- **預覽指令**（停頓點前，把 wireframes/ 與 slides/ 的 SVG 渲染成圖片，並執行設計檢查）：
  ```bash
  node engine.js --preview "<專案絕對路徑>"
  ```
  出現 ❌ 錯誤（文字超框、重疊、字級過小）必須修正後重新預覽；⚠️ 警告代表顏色或字級不在 `wireframe_0.svg` 規格內。
- **編譯指令**：
  ```bash
  node engine.js --compile "<專案絕對路徑>"
  ```

---

## 🚫 核心禁令

1. **禁止使用 AI 圖像生成工具**：所有圖示與幾何一律手寫向量 SVG，不使用任何點陣圖生成功能。
2. **禁止使用未支援的 SVG 語法**：嚴禁 `<filter>`、`<mask>`、`<clipPath>`、`<pattern>`、`<foreignObject>`，確保 100% 原生可編輯轉換。
3. **禁止修改使用者素材**：`user_images/`、`templates/` 內的檔案只讀不寫。
4. **預設不要方塊病**：不要把每段內容都包進圓角底色卡片。分組靠留白、對齊、序號、分隔線；預設風格下每頁有底色的方塊最多 1~2 個，線框稿的方框也不等於正式稿的卡片。使用者明確要卡片風格時以使用者為準。細節見 `docs/DESIGN_GUIDE.md`「不要方塊病」。
