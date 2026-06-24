# PPT-Maker COMMANDER [V4.1 Multi-Gate Governance SOP]

## 1. Multi-Gate Governance Protocol (SOP)
任何 AI 在執行簡報生成任務時，必須嚴格遵守以下流程順序，且必須在指定的「物理停等點」停下等待使用者確認，禁止跳躍執行。

正確執行順序（不得改變）：
```
GATE 0.5（範本分析 + 截圖視覺審閱）→ STAGE V（視覺意圖）→ GATE 0（佈局草稿）
→ GATE 1（敘事提案，🛑 停等點一：大綱與佈局審查）
→ GATE 2（資產造冊）
→ GATE 2.5（視覺審核，🛑 停等點二：網頁預覽畫面確認，使用者說可以才可以編譯）
→ GATE 3（實體編譯）→ GATE 3.5（PPTX 截圖審核）
```

---

### [GATE 0.5] 圖片策略與風格決策門檻 (Template Analysis & Image Strategy Gate)
- **觸發條件**：`analyze_template.js` 執行完畢（每次有範本分析結果時必執行）。
- **觸發頻率**：每次執行即觸發，無「第一次/重複」的區別。已有 `image_dna.json` 的資料即使先前分析過，只要 AI 重新開始任務就必須重新展示。
- **AI 行動**：
  0. （必做，優先執行）：執行 `node engine.js --screenshot-template {專案目錄}` 或查閱 `scratch/template_dna/screenshots/`，取得範本每一頁截圖。AI 必須逐頁閱讀並在對話中一次性輸出視覺觀察筆記（不停等使用者），包含：版面結構、主色調、字型風格、幾何裝飾特徵。觀察完成後繼續執行，不需停等確認。
  1. 讀取 `{專案目錄}/scratch/template_dna/image_dna.json`。
  2. 在對話中展示「版面結構摘要」（每頁角色、有無 UNKNOWN 及其最佳推測角色）。
  3. 若 `image_dna.json` 中的 `summary.user_action_required` 大於 0，主動展示需要決策的圖片清單與處理選項。
  4. 撰寫 `{專案目錄}/scratch/content/design_style.md` 色彩與風格意圖。
  5. 查閱 `scratch/template_dna/scale_params.json`，確認換算基準。後續 GATE 1 規劃 `fontSize_px` 時，基準：TITLE ≥ 72px、SUBTITLE ≥ 56px、BODY ≥ 48px、CAPTION ≥ 40px。
- **未知 (UNKNOWN) 頁面處理原則**：
  - `UNKNOWN` 頁面直接顯示在版面摘要表中並附上 AI 的最佳推測。在後續設計中以最佳推測角色繼續執行，使用者若需修正可在對話中直接指出。
- **無停等行動**：AI 完成所有行動（含截圖視覺審閱與 image_strategy.json）後，不等待使用者確認，直接進入 STAGE V。使用者若需修正圖片決策，可在 GATE 1 停等點提出。

---

### [STAGE V] 視覺創意層 — 純設計思考，禁止談實現（Visual Ideation Stage）
- **前置條件**：STAGE V 必須在 GATE 0.5（含截圖視覺審閱）完成後才開始。視覺意圖宣言必須呼應範本的設計語言（色調、版面風格、幾何元素），不得憑空發想與範本 DNA 無關的意圖。
- **核心任務**：在決定任何技術路徑之前，先為每一頁建立「視覺意圖宣言」。
- **強制禁令**：此 Stage 完全禁止出現任何技術標籤（`ai_image`、`icon_asset`、`ooxml_shape`、`svg_decoration` 等），違者視為跳過此 Stage，必須重做。
- **產出**：在 `{專案目錄}/scratch/blueprints/slide_{n}_vision.txt` 中，為每頁寫下「視覺意圖宣言」。
- **每頁視覺意圖宣言必須包含四要素**：
  1. **情緒/氛圍**：這頁要傳達什麼感覺？（例：壓迫感、豐收喜悅、工業冷峻）
  2. **主視覺焦點**：觀眾眼睛第一秒落在哪裡？用具體視覺描述，不用技術詞彙。
  3. **版面張力來源**：畫面的動態感從哪裡來？（例：左重右輕、光從右上打入、對角線切割）
  4. **觀眾感受句**：「看到這頁，觀眾應該感受到____」（一句話，不超過 30 字）
- **[STAGE V] 完成後，才允許進入 GATE 0。**

---

### [GATE 0] 佈局決策草稿門檻 (Blueprint Sketch Gate)
- **核心任務**：AI 自行規劃每頁版面邏輯與渲染路徑，不產生任何圖片。
- **行動**：
    1. 對每一頁畫出純文字線框草稿（ASCII 格式）。
    2. 套用 **OOXML 預設原則**，所有元素預設對應：
       - 文字 $\rightarrow$ `ooxml_text`
       - 矩形/圓/橢圓/三角形/多邊形 $\rightarrow$ `ooxml_shape`
       - 直線/虛線/分隔線 $\rightarrow$ `ooxml_line`
       - 圖示/插圖/複雜向量 $\rightarrow$ `programmatic_vector`（SVG $\rightarrow$ OOXML）
       - 背景氛圍層（Mesh、毛玻璃、3D 光影） $\rightarrow$ `code_asset`（允許，需 evidence）
       - 真實照片場景 $\rightarrow$ `ai_image`（每頁上限 1 次）
    3. **例外申報**（非 OOXML/programmatic_vector 必須標注技術理由）：
       - 可接受理由：Mesh Gradient、backdrop-filter、mix-blend-mode、3 色以上複雜放射光影。
       - 不可接受理由：「方便」、「容易對齊」、「一起畫比較快」。
    4. ⛔ 絕對禁止：圖示/裝飾截 PNG、多物件打包成一張圖、把 OOXML 形狀包進 SVG。
- **參考文件**：`references/svg_drawing_guide.md` (AI 繪圖指引)
- **要求產出**：草稿存於 `{專案目錄}/scratch/blueprints/slide_{n}_sketch.txt`（純文字）。
- **[V3.6] 強制規範**：
    1. **頁面類型宣告**：每頁草稿必標明 Type A（文字主導）或 Type B（圖像主導，圖片面積 ≥ 40%）。
    2. **三層視覺規範 (Three-Layer Visual Contract)**：每頁線框必須標明三層：
       - Layer 1 (svg_decoration)：背景氛圍裝飾，全版/半版 SVG，禁止純白底。
       - Layer 2 (icon_asset)：主題圖示，Type B 頁面可豁免。
       - Layer 3 (ooxml_shape/svg_decoration)：細節點綴，至少 1 個幾何元素。
    3. 若缺少任一層（Type B Layer 2 除外）→ 禁止進入 GATE 1。

---

### [GATE 1] 視覺敘事與提案門檻 (Narrative Design Gate)
- **AI 自行產出責任宣告**：以下所有文件由 **AI 主動撰寫**，不得等待使用者提供草稿，不得留空。
- **三條設計強制規定**：
  - ⛔ **Emoji 嚴禁令**：所有 content、textRuns[].text 禁止任何 Unicode Emoji。視覺點綴一律使用 ooxml_shape 或 programmatic_vector。
  - 🚨 **evidence 強制欄位**：每個 renderAs 不以 ooxml_ 開頭、且不是 programmatic_vector 的元素，必須包含 evidence 欄位（缺少或無效視為違規，禁止進入 GATE 2）：
    ```json
    {
      "ooxml_attempted": true,
      "programmatic_vector_attempted": true,
      "verdict": "不可行",
      "reason": "具體技術原因",
      "ref": "VECTOR_GOVERNANCE.md 對應章節"
    }
    ```
  - 📝 **fontFace 必填**：每個 ooxml_text 的 fontFace 不得留空。必須從範本 DNA 取得設計字型填入。CJK fallback 由 engine.js 處理。
- **渲染路徑決策依據**：每個元素的渲染路徑選擇，**必須依據 `VECTOR_GOVERNANCE.md` 的「四象限決策矩陣 V2.0」**，不得憑直覺或訓練偏好自行判斷。
- **要求產出**：以下四個檔案，均存於 `{專案目錄}/scratch/content/`：
    1. `slide_content.md`：每頁 Page Spec，包含版面配置、渲染路徑標記、文字內容。
       格式：每頁用【Slide N - 名稱】分段，列出版面類型、每個元素的渲染路徑與來源、文稿。
    2. `design_spec.json`：整體設計規格（主色調、style_tags、字型、哪幾頁需 AI 生圖）。
    3. `render_manifest.json`：engine.js 驅動主檔，以元素陣列描述每頁的完整物件清單。
       元素類型：ooxml_text | ooxml_shape | ooxml_line | code_asset | ai_image | icon_asset | svg_decoration | programmatic_vector (引擎內部統一轉大寫並去連字號如 PROGRAMMATIC_VECTOR，大小寫與連字號格式皆相容)
       **[SVG 尺寸規範]**：所有以 `programmatic_vector` 或 `icon_asset` 引入的 SVG 檔案，根元素 `<svg>` 必須明確宣告 `width` 與 `height` 屬性（以與 `viewBox` 對應），避免引擎在無尺寸環境下渲染導致視口計算偏離與 CTM 雙重縮放問題。
    4. `icon_design_plan.md`（**強制**）：凡 `render_manifest.json` 含 any `icon_asset` 或 `programmatic_vector` 元素，
       AI 必須為每個圖示產出一條 Drawing Plan 記錄。
       格式範例：
       ```
       ## [ICON-01] id: feudal_manor
       - 物件性質：三維 → 執行 Stage 0B 迭代查詢
       - 可見面：正面 / 左側面 / 屋頂
       - Volumetric Color Plan：正面 #8B6914、側面 #5C4309、屋頂 #2D1A02
       - 標誌細節：石牆水平紋、尖塔、拱形窗
       - 參考來源：[見 svg_sources.md]
       ```
       若無任何 `icon_asset`，此檔可省略。
- **[V3.6] 圖示比例合約 (Icon Scale Contract)**：
    - 強制以「版面短邊比例」規劃，禁止使用絕對 px 值。
    - Bullet ≤ 2：圖示 w/h ≥ 短邊 40%。
    - Bullet 3–4：圖示 w/h 介於短邊 25%–35%。
    - Bullet ≥ 5：圖示 w/h ≥ 短邊 15%，或改用裝飾層。
    - 圖示中心點 x, y 必須在版面 [20%, 80%] 範圍內（不貼邊原則）。
    - **Type B 頁面可豁免**上述比例合約，但仍須維持視覺平衡。
- **停等行動（🛑 停等點一）**：AI 必須在對話中停下，等待使用者確認並輸入「Pass」以進入下一階段。在此停等點，AI 必須在對話中一次性完整呈現以下內容供使用者確認：
  1. **設計風格與大綱**：整體設計風格意圖與各頁投影片文字大綱（包含字型配置）。
  2. **圖片處理決策**：呈現來自 GATE 0.5 的圖片決策表（需要使用者提供、改用風格背景、或保留空位之清單）。
  3. **字型與字級規劃表**：以表格形式列出每一頁各文字區塊（標題、內文等）的預計字型 (Font Face) 與字體大小 (pt)，且 fontSize_px 必須符合標準基準（TITLE ≥ 72px、BODY ≥ 48px），由 engine 在編譯時自動換算。
  4. **版面草稿與渲染決策**：每頁의 ASCII 線框草稿與對應的渲染路徑。

---

### [GATE 2] 資產造冊與捕捉門檻 (Asset Cataloging Gate)
- **渲染路徑執行順序**：
    1. 第一層（OOXML 原生）：根據 `render_manifest.json` 中的 `ooxml_*` 元素準備語法片段，不需截圖，直接在 GATE 3 寫入 PPTX。
    2. 第二層（程式碼截圖）：針對 `render_manifest.json` 中的 `code_asset` 元素，參考 `references/svg_drawing_guide.md` 並使用 `lib/svg_helpers.js` 產出 SVG，每個資產獨立截成透明 PNG。
    3. 第三層（AI 生圖，必要時）：針對 `render_manifest.json` 中的 `ai_image` 元素，調用 `generate_image`，每頁最多 1 次。
       **【前審核】生圖前三問**（三個都 YES 才能呼叫 `generate_image`）：
         - 無法用 OOXML 形狀 + 漸層組合？
         - 無法用 SVG 程式碼 + Filter 達成？
         - 此元素對視覺衝擊是必要的（非裝飾性）？
       **【後審核】生圖後三問**（`generate_image` 完成後，AI 必須 `view_file` 讀取圖片並逐一回答）：
         - ❶ 圖片內是否含有任何**可辨識文字**（浮水印、版權聲明、英文字母）？→ YES = 禁止使用，重新生圖或改走第二層
         - ❷ 主體構圖是否符合 render_manifest.json 指定的**留空區域**？→ NO = 重新生圖，Prompt 明確加入構圖指引
         - ❸ 文字預計疊放區域的背景是否**足夠單純**（無高頻紋路，對比度可達 4.5:1 以上）？→ NO = 在 render_manifest.json 補一個半透明 `ooxml_shape` 保護層
       **Prompt 強制規範**：呼叫 `generate_image` 時，Prompt 結尾必須附加：`no text, no watermark, no letters, no copyright symbols`
       **【提示詞進化守則】（必須執行）**：
          ① 禁止只傳遞主題名稱（如「城堡」、「工廠」）作為 Prompt。
          ② 必須從 `{專案目錄}/scratch/blueprints/slide_{n}_vision.txt` 讀取「情緒/氛圍」和「主視覺焦點」，顯式包含在 Prompt 中。
          ③ 必須包含「構圖保護語句」：說明哪個區域要留空給文字疊加。
          ④ 完整 Prompt 格式：
             `{主視覺描述}, {情緒氛圍關鍵字}, {構圖保護：right side/left side clean for text}, cinematic lighting, 8k, no text, no watermark, no letters, no symbols.`
- **物件化原則**：每個資產各自獨立一張 PNG，禁止合併截圖。
- **執行命令**：`node engine.js --capture-assets`
- **物理產出**：
    1. `outputs/assets/`：16:9 透明去背 PNG 資產 或 PPT 相容 SVG 資產。
    2. AI 複核：讀取資產確保透明度與邊界正確。

#### 2a. 向量圖示路徑（修訂版）
針對 `render_manifest.json` 中的 `icon_asset` 或 `svg_decoration` 元素，執行 Icon Engine 三階段流程：
1. 讀取 `icon-engine/ICON_ENGINE.md`，執行 Stage 0（概念拆解）→ Stage 1（約束生成）→ Stage 2（幾何重構）。
2. Icon Engine 產出 SVG 後，manifest 的 `renderAs` 必須設為 **programmatic_vector**（非 `icon_asset`），讓 engine 透過 `svg_to_pptx_engine` 轉為 OOXML 原生幾何物件。
3. 路徑定義：
   - `programmatic_vector`（預設）：SVG $\rightarrow$ OOXML 轉換。
   - `icon_asset`（fallback）：僅在 `svg_to_pptx_engine` 轉換失敗時使用，evidence 中記錄失敗原因。
4. **PPT 相容性強制規定**：
   - 禁止任何 `<filter>` 元素。
   - 光暈替代：`radialGradient` 的透明端點改用**背景同色**（非 `stop-opacity: 0`）。
   - 陰影替代：偏移 `(dx=1, dy=2)` 深色 `opacity=0.4` 的重複形狀。
5. **法律合規 (GREP)**：執行幾何逆向工程協定，嚴禁複製原始路徑數據，僅學習幾何邏輯後由 AI 獨立重構。
6. **素材記錄**：將參考來源 URL 記錄至 `{專案目錄}/scratch/content/svg_sources.md`。
7. ❌ 嚴禁：圖示截 PNG、p:pic 嵌入 SVG，或是 SVG 中包含基礎幾何（基礎幾何應直接用 `ooxml_shape` 繪製）。
8. **第二層（code_asset）適用範圍限定**：僅適用於背景氛圍層（Mesh Gradient、毛玻璃等全版效果）。圖示類、裝飾元素類禁止使用此路徑，一律走 `programmatic_vector`。

---

### [GATE 2.5] 視覺審核與自我修正門檻 (Visual Audit & Self-Correction) 🆕
- **核心任務**：進行全頁佈局審核，確保「每一頁都是一幅畫」。
- **執行命令**：`node engine.js --audit-layout`
- **審核標準 (Audit v2)**：
    1. **佈局檢查**：生成「帶有模擬文字層」的全頁預覽圖。
    2. **對比度複核**：檢查文字與背景資產的對比度。
    3. **三層視覺複核 (V3.6)**：確認 Layer 1 (背景) / Layer 2 (主圖) / Layer 3 (點綴) 是否皆存在。
    4. **字級硬地板複核 (V3.6)**：
       - Type A：TITLE ≥ 72px, BODY ≥ 48px。
       - Type B：TITLE ≥ 56px, BODY ≥ 40px。
    5. **重疊檢查**：確保裝飾資產不干擾內容，物件比例和諧。
- **修正機制**：
    - 若審核不通過，AI 必須修正 `render_manifest.json` 的座標或資產代碼。
    - **重試限制**：上限為 **3 次**。
    - **降級策略 (Fallback)**：若達重試上限，AI 必須切換為「安全模式」，簡化設計以確保產出。
- **停等行動（🛑 停等點二）**：AI 必須在對話中停下，等待使用者確認並輸入「Pass」以進行實體編譯。在此停等點，AI 必須：
    1. 在對話中以 Markdown 圖片語法嵌入並展示每一頁的整頁合成預覽圖（`outputs/temp/audit_slide_{n}.png`）。
    2. 提供每一頁對應的高解析度 SVG 審核檔連結（[audit_slide_{n}.svg](file:///outputs/temp/.sandbox/audit_slide_{n}.svg)）。
    3. **停下對話，等待使用者審查畫面佈局、重疊情況與文字清晰度。使用者確認並回覆 `Pass` 後，才可進入 GATE 3。**

---

### [GATE 3] 實體編譯與交付門檻 (Physical Compile Gate)
- **執行命令**：`node engine.js --manifest`
- **最終產出**：生成最終 PPTX，存放於 `outputs/` 資料夾。
- **物件類型對應**（`render_manifest.json` → PPTX）：
    - `ooxml_text`  → `<p:sp>` + `<a:txBody>`（完全可編輯文字）
    - `ooxml_shape` → `<p:sp>` + `<a:prstGeom>`（完全可編輯形狀）
    - `ooxml_line`  → `<p:sp>` + `<a:ln>`（完全可編輯線條）
    - `code_asset`  → `<p:pic>` 獨立圖片物件（可移動，不可編輯內容）
    - `ai_image`    → `<p:pic>` 背景圖片物件（可移動，不可編輯內容）
    - `icon_asset`  → `<p:pic>` 向量圖片物件（可移動，不可編輯內容）
    - `svg_decoration` → `<p:pic>` 全版向量裝飾物件（可移動，不可編輯內容）
    - `programmatic_vector` → `<p:grpSp>` / `<p:sp>` 原生向量物件（可移動且完全可編輯幾何、漸層與樣式）
- **文字原生原則**：文字永遠走 OOXML 路徑，禁止截入圖片（零背景污染原則延伸），確保使用者在 PowerPoint 中仍可直接修改內容。

---

### [GATE 3.5] PPTX 最終截圖審核（Final Screenshot Audit）🆕
- **觸發條件**：GATE 3 編譯完成後強制執行，不得跳過。
- **核心原因**：GATE 2.5 審核的是 Web 預覽，PPTX 字型替換、圖層順序、PNG 透明度可能造成實際渲染與預覽不符。
- **執行方式（自動版）**：`node engine.js --screenshot-audit`
- **AI 逐頁審核表（每頁必填）**：

  | 頁碼 | 主標題可見？ | 背景有浮水印/雜訊文字？ | 視覺密度足夠？ | 所有文字對比度達標？ | 結論 |
  |---|---|---|---|---|---|
  | 1 | ✅/❌ | ✅/❌ | ✅/❌ | ✅/❌ | PASS/FAIL |
  | 2 | … | | | | |

- **封面（Slide 1）專項檢查**（每次必做）：
    - [ ] 主標題（中文）是否清晰可讀，無被背景圖吞沒？
    - [ ] 背景圖是否含有任何不明文字？
    - [ ] AI 生圖的右側（或預留文字區）是否足夠留白/素淨？
- **修正機制**：
    - 任何頁出現 FAIL $\rightarrow$ AI 定位根因，修正後重新執行 GATE 3。
    - **重試限制**：上限 2 次；達限後強制套用「文字保護層 Fallback」。
- **產出**：審核報告存於 `{專案目錄}/scratch/audit/gate35_report.md`。

---

## 2. 嚴格行為準則 (The Hard Rules)

### 執行命令規範 (Execution Commands)
- **範本截圖**：`node engine.js --screenshot-template {專案目錄}`
- **換算參數**：`node engine.js --print-scale {專案目錄}`
- **資產捕捉**：`node engine.js --capture-assets`
- **佈局審核**：`node engine.js --audit-layout`
- **實體編譯**：`node engine.js --manifest`
- **PPTX 截圖審核**：`node engine.js --screenshot-audit`

### 零背景污染原則 (Zero-Pollution Policy)
- **資產捕捉**：必須強制使用 `omitBackground: true`，且代碼中最底層不可設定實色 `background-color`。
- **文字原生**：內容文字永遠走 OOXML 路徑，嚴禁截入圖片中。

### 敘事連貫性守則
- **視覺重心**：每一頁必須有一個引導觀眾的視覺焦點。
- **層次深度**：善用層疊邏輯營造空間感。

---
*版本: V4.1.0 | 更新: 2026-06-22*
