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
   - 動畫與轉場是完稿確認後的選用步驟（Step 2.5）：在停頓點 2 先問使用者要不要，同意才讀 `docs/MOTION_GUIDE.md` 規劃。
2. **`docs/DESIGN_GUIDE.md`（視覺法典）**：
   - 分兩層：**技術規範**（必守：線框稿標準、`wireframe_0.svg` 規格、最小字級、不超框不重疊、轉換陷阱）與**預設風格**（留白、行距、配色、裝飾，使用者或範本沒指定時才用）。
3. **`docs/ANTI_AI_FLAVOR.md`（去 AI 味）**：
   - 沒人指定時 AI 會自動填上的預設值，以及每一項的替代做法：標題寫結論、不編數字、避開流行語與對岸用語、不要每頁同一種版型、結尾放結論與下一步。Step 1 寫大綱前與 Step 2 畫完稿前都要讀。
4. **`docs/PAGE_PATTERNS.md`（參考版面，選用）**：
   - 封面、概覽、介紹、重點、對比、流程、結尾 7 種常見頁面的參考版面，每種都有 `layouts/` 骨架可直接複製。沒有方向時參考，不是每頁都要套用。
5. **`docs/SVG_SAFE_SUBSET.md`（語法沙盒）**：
   - 定義編譯器標籤白名單、絕對禁令（嚴禁 mask、模糊濾鏡）與已知轉換限制。
6. **`docs/ICON_GUIDE.md`（圖示指南）**：
   - 頁面需要圖示時使用。圖示一律直接畫在 slide SVG 內，不另存檔案。
7. **`docs/TEMPLATE_DNA.md`（範本 DNA，選用）**：
   - 使用者提供 PPTX 範本時使用，由範本自動產生 `wireframe_0.svg` 的色票與字型。
8. **[PPTX 高階功能指南](docs/PPTX_ADVANCED_FEATURES.md)（選用）**：
   - 需求涉及講稿、原生表格、可編輯數據圖表、母片、跳頁、媒體或無障礙時查閱。先核對 `--compile` 的支援狀態，並在確認大綱時說明使用者能在 PowerPoint 裡編輯或操作什麼。
   - 使用者需要講稿時，將每頁講稿存為 UTF-8 的 `notes/slide_n.txt`，檔名與 `slides/slide_n.svg` 配對。`--compile` 會寫入該頁的原生備忘稿。詳見[講者備忘稿用法與範例](docs/PPTX_ADVANCED_FEATURES.md#講者備忘稿)。
   - 製作流程圖時，替可編輯節點加上 SVG `id`，在 `<line>` 標明 `data-pptx-from="物件ID:方位"` 和 `data-pptx-to="物件ID:方位"`。`--compile` 會建立移動圖形時能跟隨的原生直線。詳見[物件識別與原生連接線](docs/PPTX_ADVANCED_FEATURES.md#物件識別與原生連接線)。
   - 使用者需要在 PowerPoint 更新儲存格或圖表數值，或嵌入原生 3D 模型、墨跡、音訊與影片時，使用頂層 `<g data-pptx-native="table|column|line|model3d|ink|audio|video">`，在 `<metadata>` 放入結構化資料，在同一群組內繪製 SVG 預覽。詳見[原生表格與可編輯資料的圖表](docs/PPTX_ADVANCED_FEATURES.md#原生表格與可編輯資料的圖表)與[原生 3D 模型、墨跡、音訊與影片物件](docs/PPTX_ADVANCED_FEATURES.md#原生-3d-模型墨跡音訊與影片物件data-pptx-native)。
   - 需要共用 Logo、具名版面、標題與內文預留位置或頁尾時，在專案根目錄設定 `master.json`。以 `data-pptx-placeholder` 標記各頁的標題與內文，母片圖元的可見預覽則標記 `data-pptx-master-preview`。詳見[投影片母片與具名版面](docs/PPTX_ADVANCED_FEATURES.md#投影片母片與具名版面)。
   - 需要在 PowerPoint 一次換整套配色時，在 `master.json` 定義 `theme.colors`，並讓 SVG、母片和版面使用同樣的初始色碼。詳見[主題色綁定](docs/PPTX_ADVANCED_FEATURES.md#主題色綁定)。
   - 需要母片換字型或統一段落規則時，在 `master.json` 定義 `theme.fonts` 與 `paragraphStyles`。用原生標題與內文預留位置繼承設定。詳見[中英主題字型與段落樣式](docs/PPTX_ADVANCED_FEATURES.md#中英主題字型與段落樣式)。
   - 需要原生背景與主題效果、圖片／表格／圖表預留位置、個別版面覆寫、同檔多套母片，或保留既有公司範本的母片時，使用 [進階母片設定](docs/PPTX_ADVANCED_FEATURES.md#進階母片設定)。測試專案與驗收 PPTX 放在使用者指定的資料夾。
   - 動畫與轉場的使用時機與份量見 `docs/MOTION_GUIDE.md`（使用者同意加動畫後才讀）。飛入、飛出、指定方向的擦去與浮現、延遲、錯開與緩動、旋轉、放大／縮小、自訂直線或曲線路徑、198 種一般原生預設動畫（`effect: "preset"`）、10 種 3D／墨跡／媒體專用效果、逐段播放、指定物件觸發、Morph 或定時換頁的設定語法見[動畫與轉場語法](docs/MOTION_SYNTAX.md)，不用讀整份高階功能指南。
   - 需要可點擊的互動目錄、超連結、放映按鈕、章節、隱藏頁或自訂放映時，在專案根目錄使用 `show.json`，以投影片 SVG 檔名和物件 `id` 指定目標。詳見[放映導覽與自訂放映](docs/PPTX_ADVANCED_FEATURES.md#放映導覽與自訂放映)。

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
├── master.json              ← （選用）原生母片、具名版面與各頁對應
├── show.json                ← （選用）放映導覽、章節、隱藏頁與自訂放映
├── notes/                   ← （選用）逐頁講稿，例如 slide_1.txt
├── user_images/            ← （選用）使用者提供的實際照片
└── outputs/
    ├── previews/           ← [Step 1、2] 設計稿預覽圖
    ├── presentation.pptx   ← [Step 3] 100% 原生可編輯 PPTX
    └── audits/
        ├── slide_1.png        ← [Step 3] PPTX 成品截圖（PowerPoint，沒有時用 LibreOffice），與 previews/ 對照找轉換走樣
        └── motion_slide_1.png ← （有動畫才有）動畫的連續畫面，照 docs/MOTION_GUIDE.md「檢查動畫」逐張看
```

- **範本分析指令**（選用，使用者有提供範本時）：
  ```bash
  node engine.js --analyze-template "<專案絕對路徑>"
  ```
- **照片清單指令**（選用，`user_images/` 有照片時）：列出檔名、像素寬高與長寬比，`<image>` 的框照比例畫，用法見 `docs/SVG_SAFE_SUBSET.md`：
  ```bash
  node engine.js --list-user-images "<專案絕對路徑>"
  ```
- **新增投影片指令**（選用，某頁版面剛好符合某種參考版面時，從 `layouts/` 複製骨架；代號見 `docs/PAGE_PATTERNS.md`）：
  ```bash
  node engine.js --add-slide "<專案絕對路徑>" <類型代號> [頁碼]
  ```
- **預覽指令**（停頓點前，把 wireframes/ 與 slides/ 的 SVG 渲染成圖片，並執行設計檢查）：
  ```bash
  node engine.js --preview "<專案絕對路徑>"
  ```
  出現 ❌ 錯誤（文字超框、重疊、字級過小）必須修正後重新預覽；⚠️ 警告代表顏色或字級不在 `wireframe_0.svg` 規格內、方塊太多，或文字有 AI 味（流行語、對岸用語、半形標點、emoji、只有致謝的結尾頁，見 `docs/ANTI_AI_FLAVOR.md`）。
- **編譯指令**：
  ```bash
  node engine.js --compile "<專案絕對路徑>"
  ```
- **動畫檢查指令**（簡報有動畫時，編譯後執行；需要 Windows 與 PowerPoint）：
  ```bash
  node engine.js --motion-preview "<專案絕對路徑>"
  ```

---

## 🚫 核心禁令

1. **禁止使用 AI 圖像生成工具**：所有圖示與幾何一律手寫向量 SVG，不使用任何點陣圖生成功能。
2. **禁止使用未支援的 SVG 語法**：嚴禁 `<mask>`、`<pattern>`、`<foreignObject>` 與模糊、光暈等濾鏡，確保 100% 原生可編輯轉換。`<clipPath>` 用來把照片裁成圓形頭像、圓角相片，或把實色圖形裁進單一個矩形、圓角矩形、圓；`<filter>` 只能放一個 `<feDropShadow>` 做陰影（CSS 的 `filter: drop-shadow()` 也可以）。按鈕要點了開網址，用 `<a href>` 包起來即可（見 `docs/SVG_SAFE_SUBSET.md`）。
3. **禁止修改使用者素材**：`user_images/`、`templates/` 內的檔案只讀不寫。
4. **預設不要方塊病**：不要把每段內容都包進圓角底色卡片。分組靠留白、對齊、序號、分隔線；預設風格下每頁有底色的方塊最多 1~2 個，線框稿的方框也不等於正式稿的卡片。使用者明確要卡片風格時以使用者為準。細節見 `docs/DESIGN_GUIDE.md`「不要方塊病」。
5. **預設不要 AI 味**：標題寫這頁的結論，不寫主題；沒有來源的數字不要編，標〔待補〕請使用者提供；不要每頁都是「標題 + 三欄圖示卡」；最後一頁放結論與下一步，不要只放「謝謝聆聽」。細節見 `docs/ANTI_AI_FLAVOR.md`。
