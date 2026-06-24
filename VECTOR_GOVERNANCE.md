# [協議] VECTOR-FIRST 向量優先渲染治理規範 (V4.1)

本規範旨在優化 PPT-Maker 渲染引擎的產出品質，透過「顯式標記」技術，最大化 PowerPoint 原生向量物件的比例，減少不必要的截圖位元圖。

---

## 1. 渲染路徑宣告 (Explicit Tagging)

在撰寫 `slides/*.js` 時，開發者與 AI 助手應優先決定每個元素的渲染路徑：

### A. 使用 `data-native="true"` (建議優先)
- **含義**：宣告此元素具備 OOXML 原生支援能力，應轉為向量形狀。
- **適用場景**：
    - **所有網格與背景線條** (8pt Grids, Patterns)。
    - **簡單圓角矩形** (即使帶有虛線或低透明度)。
    - **基礎幾何圖形** (圓形、三角形、基礎多邊形)。
    - **單純文字區塊**。
- **後果**：跳過 Playwright 截圖，體積大幅縮小，PPT 內完全可編輯顏色與粗細。

### B. 使用 `data-complex="true"` (必要時使用)
- **含義**：宣告此元素包含 PPT 無法原生渲染之複雜美學，必須進行截圖收割。
- **適用場景**：
    - **Mesh Gradients (網格漸變)**：包含複雜色彩交織的背景。
    - **3RACHA Blobs (流體有機形狀)**：具備動態變形感且邊緣模糊的物件。
    - **Glassmorphism (玻璃擬態)**：包含 `backdrop-filter` 磨砂效果。
    - **混合模式**：使用 `mix-blend-mode` (如 Overlay, Multiply) 的圖層。

---

## 2. 安全守護機制 (Safety Override Protocol)

為確保簡報檔案不損毀，渲染大腦 (Capacitor) 握有最終裁決權：

- **層級 1：物理黑名單校驗**
    - 若 CSS 包含以下「必死屬性」，系統將**無視 `native` 標記**，強制執行截圖：
        - `conic-gradient` (角錐漸層 - PPT 不支援)
        - `repeating-gradient` (重複漸層 - 容易出錯)
        - `mix-blend-mode` (混色模式 - PPT 不支援)
- **層級 2：人工/AI 意圖尊重**
    - 若通過黑名單校驗，系統 **100% 聽從標記**。您說 `native` 它就是 `vector`。
- **層級 3：智能Fallback**
    - 若無標記，則由大腦執行自動正則判定。

---

## 3. AI 證據驅動查驗協議 (Evidence-Driven Verification)

AI 代理人必須嚴格遵循以下「先查再標」三部曲，嚴禁憑直覺或訓練數據進行標記：

### 第一步：屬性檢索 (The Search)
當 AI 決定某個元素之渲染路徑前，**必須**依照以下優先級檢索：
1. **最優先查**：`references/ooxml_db/AI_QUICK_LOOKUP.md` ➡️ STEP -1 速查表（30 秒可完成的決策過濾網）。
2. **次之查**：對應配方 `references/ooxml_db/recipes/r1~r10` 的決策樹。
3. **最後才**：執行 `grep -r "[CSS屬性]" references/ooxml_db/` 或閱讀全庫詳細搜尋。

### 第二步：證據比對 (The Matching)
AI 必須在資料庫或配方中找到對應的 PresentationML/DrawingML 標籤定義或原生屬性映射：
- **範例**：若要標記 `filter: blur()`, 必須先找到 `<a:softEdge>` 或 `shadow.blur` 之定義證據 (r2)。
- **原則**：**「無證據即不實 (No Evidence = No Native)」**。若查不到實體標籤對位或配方，一律強制標記為 `complex` / 走截圖路徑。

### 第三步：宣告與標記 (The Declaration)
AI 在產生代碼或 manifest 時，必須**顯式呈現查驗證據與配方路徑**。
特別是當 AI 宣告某元素「無法原生轉換，必須截圖/生圖」時，manifest 中的 `evidence` 欄位與代碼註解**必須強制包含以下佐證**：
1. 查詢了哪個配方 (如 r3/r10 等)。
2. 配方中的哪一個條件/屬性不符合 (如：conic-gradient 確實不支援)。
3. 截圖是不得不採用的具體原因。

**⚠️ 嚴禁只寫「radial-gradient ➡️ 截圖」等不含具體比對依據的模糊宣告。**

代碼註解範例：
```javascript
// [O1] 證據查驗：已於 references/ooxml_db/recipes/r4_accent_shape.md 找到 OVAL + dashType='dash'
// [O2] 決策：安全校驗通過，宣告為 native
renderer.circle({
    ...,
    dataset: { native: 'true' }
});
```

---

## 4. AI 生圖治理原則 (AI Image Governance)

### 渲染路徑三層優先順序

在決定任何視覺元素的渲染方式時，必須依序評估：

| 層級 | 方式 | 適用場景 | PPTX 物件 |
|---|---|---|---|
| 第一層 | OOXML 原生 | 文字、形狀、簡單漸層、線條 | `<p:sp>` 完全可編輯 |
| 第 1.5 層 | 程式化向量轉換 | 具複雜漸層與幾何的 SVG 圖示與插圖 | `<p:grpSp>` / `<p:sp>` 完全可編輯原生幾何與漸層 |
| 第二層 | 程式碼截圖 PNG | 複雜裝飾、不規則模糊發光特效 | `<p:pic>` 獨立去背物件 |
| 第三層 | AI 生圖 | 照片級場景、複雜光影 | `<p:pic>` 背景物件 |

**決策原則**：優先考慮第一層與第 1.5 層以保持原生可編輯性與高還原度；若具備極度複雜的特效則採用第二層；若為具象實景則使用第三層。

### 圖像使用決策矩陣（四象限 V2.0）

在選擇渲染路徑之前，先對「視覺複雜度」與「功能語義強度」兩個維度做判斷：

```
高視覺複雜度（照片質感、多主體、真實光影）
         ↑
┌────────────────────┬────────────────────┐
│ 🅱 程式碼截圖       │ 🅰 AI 生圖           │
│ code_asset /       │ ai_image            │
│ svg_decoration     │                     │
│ 例：氛圍光暈、      │ 例：封面全幅場景、   │
│ 節奏感裝飾元素      │ 歷史場景還原         │
├────────────────────┼────────────────────┤
│ 🅳 OOXML 原生       │ 🅲 SVG Icon Engine   │
│ ooxml_shape        │ icon_asset          │
│ 例：色塊、分隔線、  │ 例：貿易漏斗、       │
│ 幾何點綴            │ 工業齒輪、城堡圖示   │
└────────────────────┴────────────────────┘
低視覺複雜度（幾何、符號、抽象概念）
         ↓
←──高功能語義（需傳達具體含義）──────────────────────→
```

**四象限強制規則**：

| 象限 | 渲染路徑 | 每頁上限 | 強制條件 |
|---|---|---|---|
| 🅰 AI 生圖 | `ai_image` | **1 次** | **圖示類元素嚴禁使用此路徑**。僅限用於封面全幅場景背景或章節頁氛圍背景，且必須通過前審核三問 + 後審核三問。 |
| 🅱 程式碼截圖 | `code_asset` | 無限制 | **限背景氛圍層使用**（全版 Mesh Gradient、毛玻璃等）。圖示類、幾何裝飾類禁止走此路徑。必須透明去背、不含文字。 |
| 🅲 SVG Icon | `programmatic_vector` / `icon_asset` | 建議 ≤ 3 | **一律走 Icon Engine 自繪幾何 SVG**。**預設使用 `programmatic_vector`（優先，由轉譯器變更為 OOXML 原生向量物件）**。若轉換失敗，才允許作為 fallback 降級至 `icon_asset`，且 evidence 中必須記錄失敗原因。**禁止直接使用 PNG 截圖作為圖示**。 |
| 🅳 OOXML 原生 | `ooxml_*` | 無限制 | 永遠第一優先。 |

### SVG 打包禁令 (SVG Packaging Prohibition)
任何 SVG 檔案中，根層級的子元素若為可被 `ooxml_shape` 表達的基礎幾何，必須拆出改為獨立的 OOXML 元素，禁止將基礎幾何包入 SVG 中整體渲染：
- ❌ **違規範例**：`<svg><circle fill="#1D5FA6"/><path d="..."/></svg>`（其中的圓形 `<circle>` 應拆出為獨立 OOXML 元素）
- ✅ **合規範例**：`ooxml_shape (ellipse)` + `programmatic_vector（僅包含複雜 <path> 的 SVG）`


### AI 生圖決策三問

使用 `generate_image` 前，必須回答以下三個問題，三個都是 YES 才能生圖：

1. 無法用 OOXML 形狀 + 漸層 + 線條組合出來？
2. 無法用 SVG 程式碼 + SVG Filter 達成接近效果？
3. 此元素對整頁視覺衝擊是必要的（非單純裝飾性）？

### PPTX 物件化原則

- ✅ 每個視覺元素必須是 PPTX 中的獨立物件（可個別點選、移動、刪除）
- ✅ 程式碼資產：每個資產各自獨立截成一張透明 PNG，以 `<p:pic>` 插入（參考 `references/svg_drawing_guide.md`）
- ❌ 禁止把多個裝飾元素合併截成一張圖
- ❌ AI 生圖禁止包含文字（文字另外用 OOXML 疊加）

---

## 5. 知識持久化：查驗回寫協議 (Knowledge Persistence)

為了避免「重複查驗」造成的體力浪費，AI 必須將查驗成果轉化為系統資產：

### 凡查過必留下痕跡 (The Learning Loop)
當 AI 在資料庫查到新的 CSS 映射邏輯後：
1. **更新中心庫**：必須主動更新 `references/ooxml_db/05_Data_Mapping_Nodes/css_capability_db.json`，將新屬性加入「支援名單」。
2. **存首專案備忘**：在該簡報專案目錄下，同步建立或更新 `slides/vector_mapping.md`。
3. **記錄配方**：格式要求：`[CSS屬性] -> [PPT實作方法] -> [資料庫證據路徑]`。

---

## 6. 座標守恆：全鏈路同步協議 (Coordinate Sync)

為了確保 Skill (設計) 與 Engine (執行) 的配合完美無間，必須遵守：

### 1:1 物理鎖定 (Genetic Scaling)
- **唯一常數**：系統唯一對位常數為 **192 DPI** (1920px = 10 inches)。
- **零偏移 (Zero-Offset)**：向量化物件應強制禁用所有「智慧修正」與「截圖補邊」，直接透傳瀏覽器原始座標。
- **邊界同步**：統一以 `border-box` 為物理邊界計算基準，確保向量與截圖模式的物件邊緣完全重合。


---

## 7. 知識修剪與模組化 (Knowledge Pruning & Modularity)

為了防止管理文件過於臃腫造成 AI 上下文過載，必須執行「衛星知識」架構：

### 1. 外部化原則 (Externalization)
- **核心輕量化**：`SKILL.md` 僅保留靈魂（核心原則），不准寫入具體 CSS 屬性的 XML 映射細節。
- **資料庫驅動**：所有「怎麼做」的技術細節，一律存放在 `/references/ooxml_db/` 的 JSON 檔案中。AI 應使用 `grep` 進行目標檢索，禁止直接在指令集中背誦。

### 2. 局部鎖定原則 (Project Scoping)
- **個案不入庫**：針對特定專案的「特殊補丁」或「專屬配方」，僅能存放在該專案的 `slides/vector_mapping.md`。
- **嚴禁污染**：禁止將非通用的技術細節寫入全域的 `SKILL.md` 或 `VECTOR_GOVERNANCE.md`。

---
 *Created: 2026-06-05 | Governance: TAG-FIRST-V4.1 | Registry: MODULAR-SCALING*
