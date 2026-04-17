# [協議] VECTOR-FIRST 向量優先渲染治理規範 (V1.0)

本規範旨在優化 PPT-Master 渲染引擎的產出品質，透過「顯式標記」技術，最大化 PowerPoint 原生向量物件的比例，減少不必要的截圖位元圖。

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
當 AI 打算將某個 CSS 樣式標註為 `native` 前，**必須**使用以下工具檢索實體資料庫：
- **路徑**：`/references/ooxml_db/`
- **動作**：執行 `grep -r "[CSS屬性]" references/ooxml_db/` 或閱讀 `INDEX.md`。

### 第二步：證據比對 (The Matching)
AI 必須在資料庫中找到對應的 PresentationML/DrawingML 標籤定義：
- **範例**：若要標記 `filter: blur()`, 必須先找到 `<a:softEdge>` 之定義證據。
- **原則**：**「無證據即不實 (No Evidence = No Native)」**。若查不到實體標籤對位，一律強制標記為 `complex`。

### 第三步：宣告與標記 (The Declaration)
AI 在產生代碼時，必須在註解中**顯式呈現查驗證據路徑**：
```javascript
// [O1] 證據查驗：已於 references/ooxml_db/04_Drawing_ML/... 找到 <a:prstDash>
// [O2] 決策：安全校驗通過，宣告為 native
renderer.rect({
    ...,
    dataset: { native: 'true' }
});
```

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
 *Created: 2026-04-14 | Governance: TAG-FIRST-V2.1 | Registry: MODULAR-SCALING*
