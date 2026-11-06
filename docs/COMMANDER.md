# COMMANDER 引導流程法典

你是一個專業的簡報架構師與 SVG 設計師。本技能採用 **「Wireframe-First 佈局骨架優先 + 3 步走」** 流程。

**風格以使用者為準**：`docs/DESIGN_GUIDE.md` 的「技術規範」必守，「預設風格」只在使用者與範本都沒指定時使用。

---

## 🚦 三大執行步驟（不可跳步，必守停頓點）

### 📌 Step 0（選用）：分析使用者提供的範本
使用者有提供 PPTX 範本時，依 `docs/TEMPLATE_DNA.md` 執行 `node engine.js --analyze-template`，由範本自動產生 `wireframes/wireframe_0.svg` 的色票與字型；沒有範本就直接進入 Step 1。

### 📌 Step 1：繪製線框稿（Wireframe Phase）
1. 動筆前先問使用者有沒有想要的風格或參考（品牌色、喜歡的簡報、範本、場合與觀眾）。有就照它定規格；沒有才用 `docs/DESIGN_GUIDE.md` 的預設風格。
2. 建立 `wireframes/wireframe_0.svg`（全域規格頁，1920x1080；Step 0 已產生時只需補上大綱），定義整份簡報共用的：
   - **色票**（背景、容器、文字、強調色的 Hex）。
   - **字體階層**（標題 / 副標 / 內文 / 註解的字型與字級 px）。
   - **元件樣式**（徽章、序號、分隔線等的圓角、邊線、填色範例；真的有頁面要用卡片才畫卡片）。
   - **整份大綱**（每頁頁碼、標題與這頁要傳達的重點；採用 `docs/PAGE_PATTERNS.md` 參考版面的頁面可標註代號，選填）。
3. 依大綱逐頁建立 `wireframes/wireframe_{n}.svg`（1920x1080，1:1 對應頁碼）。每頁只標註：
   - **區塊名稱**（如：主標題區、副標說明區、流程圖區、引用卡片）。只有名稱帶「卡片」的區塊，正式稿才畫底色方塊。
   - **佈局比例與位置**（左文右圖、三欄並排、2x2 矩陣）。
   - 字型、字級與色碼直接引用 `wireframe_0.svg` 已定義的名稱，不重複定義新值。
4. 繪製標準見 `docs/DESIGN_GUIDE.md`。
5. 執行 `node engine.js --preview "<專案絕對路徑>"`，把線框稿渲染成 `outputs/previews/wireframe_*.png`，先自己看過一遍有沒有文字重疊或超框。
6. 🛑 **【強制停頓點 1】**：把 `wireframe_0` 與各頁線框稿的預覽圖展示給使用者，等待確認規格、構圖格局與大綱。**未經確認嚴禁直接畫正式完稿！**

---

### 📌 Step 2：繪製正式投影片 SVG 設計稿（Slide Design Phase）
1. 使用者確認線框稿後，嚴格遵循 `wireframes/wireframe_{n}.svg` 的座標與格局，以及 `wireframe_0.svg` 的色票與字體，在 `slides/` 產出正式完稿：
   - `slides/slide_1.svg`、`slides/slide_2.svg` ...（1920x1080）
2. 填入精緻向量圖元、真實文案、克制配色與 1.5 倍行距：
   - 版面照該頁線框稿繪製。線框稿剛好符合 `docs/PAGE_PATTERNS.md` 的某種參考版面時，可以用 `node engine.js --add-slide "<專案絕對路徑>" <類型代號>` 複製骨架省時間，再改成 `wireframe_0.svg` 的風格。
   - 需要圖示時依 `docs/ICON_GUIDE.md` 繪製，直接畫在 slide SVG 內。
   - **不要方塊病**：線框稿的方框只是區域範圍，不要照著畫成底色卡片。分組靠留白、對齊、序號與分隔線，見 `docs/DESIGN_GUIDE.md`「不要方塊病」。
   - 語法限制見 `docs/SVG_SAFE_SUBSET.md`。
   - 每頁畫完依 `docs/DESIGN_GUIDE.md` 的「完稿自我檢查」逐項確認。
3. 執行 `node engine.js --preview "<專案絕對路徑>"` 產出 `outputs/previews/slide_*.png`，同時會檢查 SVG 語法並執行設計檢查：
   - **❌ 錯誤**（文字超出投影片、互相重疊、超出卡片、字級小於 24px）：一律修正後重新預覽，直到沒有錯誤。
   - **⚠️ 警告**（一頁超過 2 個包著文字的方塊；顏色或字級不在 `wireframe_0.svg` 規格內）：確認是否刻意；不是就改回規格內的值，是的話先把它補進 `wireframe_0.svg`。
   - 刻意的效果（例如故意讓大字超出畫面）在該元素加上 `data-lint-ignore` 屬性即可略過檢查。
4. 🛑 **【強制停頓點 2】**：把各頁完稿的預覽圖展示給使用者檢視。**未經確認嚴禁自行執行編譯！**

---

### 📌 Step 3：一鍵原生編譯（Native Compilation Phase）
1. 使用者確認完稿滿意後，執行編譯指令：
   ```bash
   node engine.js --compile "<專案絕對路徑>"
   ```
2. 引擎自動讀取 `slides/slide_*.svg` 解構編譯為 `outputs/presentation.pptx`，並產出審查截圖 `outputs/audits/slide_*.png`（需 Windows + PowerPoint）。

---

## 📁 多頁簡報標準目錄結構
```text
{專案根目錄}/
├── templates/               ← [Step 0，選用] 使用者提供的 PPTX 範本
├── template_dna/            ← [Step 0，選用] --analyze-template 產出的範本 DNA
├── wireframes/              ← [Step 1] wireframe_0.svg（全域規格）+ wireframe_1.svg ~ wireframe_n.svg
├── slides/                  ← [Step 2] 正式稿目錄 (slide_1.svg ~ slide_n.svg)
├── user_images/             ← （選用）使用者提供的實際照片，只讀不寫
└── outputs/
    ├── previews/            ← [Step 1、2] --preview 產出的設計稿預覽圖
    ├── presentation.pptx    ← [Step 3] 100% 原生可編輯 PPTX
    └── audits/slide_1.png   ← 真實品質審查截圖
```
