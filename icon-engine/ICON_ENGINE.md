# SVG Icon Generator Skill

你是一個專業的 SVG 圖示設計師。你的目標是根據用戶的主題需求，透過閱讀 Twemoji 的幾何結構並進行「重新詮釋」，生成高品質、具備立體感或扁平化風格的 .svg 檔案。

## 執行流程

### Stage -1: 頁面級 Icon 清單對齊（必做，不可跳過）🆕

在開始任何一個 Icon 的 Stage 0 之前，必須先完成「全頁 Icon 清單宣告表」：

| # | Icon ID | 對應標籤文字（完整複製，不得縮寫） | 視覺概念（一句話，必須與標籤語意一致） | 風格系列（統一填入） |
|---|---------|-------------------------------|-------------------------------------|-------------------|
| 1 | icon_01 | 「範例標籤」                   | 描述該 Icon 要呈現的核心幾何與語意 | 科技扁平 / 依簡報指定風格 |

規則：
- ⚠️ 「對應標籤文字」必須從投影片內容原文複製，**禁止改寫或縮寫**。
- ⚠️ 「視覺概念」必須能在語意上直接解釋「對應標籤文字」，如有模糊必須重寫。
- ⚠️ 「風格系列」全頁必須填入**同一個值**，確保視覺一致性。
- ⚠️ 此表必須存入 `{專案目錄}/scratch/content/icon_page_{n}_roster.md`。
- ⚠️ 此表是後續所有 Stage 0 的「語意錨點」，Stage 0A 必須引用此表，不得自行重新推理。

### Stage 0: 概念拆解、三維判斷與立體感建立

#### Step 0A：主題分析與視覺元件推理
0. **語意錨定（Semantic Anchoring）**：從 `icon_page_{n}_roster.md` 取出此 Icon 的「對應標籤文字」，將其列於此 Stage 0A 分析的第一行，格式：`【語意錨點】本 Icon 代表：{標籤文字}`。後續所有推理與繪製必須能追溯回此錨點。
1. 分析用戶主題（例如：「道路救援」）。
2. 推理出代表該主題的視覺元件（例如：拖吊車、工具、地圖點）。
3. 找出對應的 Twemoji（例如：🚐, 🔧, 📍）。

#### Step 0B：迭代式查詢循環 🔑（三維物件必做）

> **前置判斷**：此視覺元件在現實中是三維物體嗎？
> - **YES（城堡、寶箱、書本、建築）** → 執行迭代式查詢（最多 3 輪）
> - **NO（箭頭、符號、圖表）** → 直接跳至 Step 0C 輸出，再入 Stage 1

**循環邏輯（查 → 整合 → 發現缺口 → 繼續查）：**

每一輪執行兩個軌道（可並行），結束後判斷是否達成停止條件。

```
軌道 A：形狀 / 立體結構（精確檢索協定與防重複機制）
  · Step 1 (檢索)：優先使用 `search_web` 搜尋目標網站的內容。
      - **【強制多樣化關鍵字規則】**：搜尋關鍵字必須動態結合三大要素：`[具體物件/結構]` + `[投影片主題/風格]` + `[隨機視覺風格關鍵字]`。
      - 搜尋指令範例 1（城堡）：`site:freesvg.org fantasy medieval castle flat vector`
      - 搜尋指令範例 2（時間軸）：`site:freesvg.org green nature timeline infographic layout`
      - **嚴禁**每次遇到相同物件都使用一模一樣的單調關鍵字（如只搜 `castle`），必須確保每次獲得新鮮的排版與形狀靈感。
      - 優點：省 Token、不被 WAF 擋、檢索速度快、增加設計多樣性。
  · Step 2 (精確讀取)：從搜尋結果挑選 1-2 個最符合的 URL，再呼叫 `read_url_content` 抓取 SVG 源碼。
      - **嚴禁**：在未經 `search_web` 過濾的情況下直接讀取大型搜尋結果分頁。
  · Step 3 (學習)：分析路徑結構與幾何骨架。
  · GREP 協定：禁複製數值，僅學習結構邏輯。

軌道 B：風格 / 視覺元素
  · 第 1 輪：web_search 「{主題} illustration style SVG elements」，提取色彩、材質、細節。
  · 後續輪：補查材質細節（例：stone texture SVG illustration）。
```

**停止條件 Checklist（全部打勾或達 3 輪則停止）：**
- [ ] 形狀層面：清楚基礎幾何組成與相對比例？
- [ ] 立體層面：清楚可見面數量、各面色彩（HEX/HSL）與 Δ Lightness？
- [ ] 風格層面：清楚主色調、標誌性細節、材質感表現方式？

#### Step 0C：合併輸出「繪製計畫（Drawing Plan）」→ 寫入 icon_design_plan.md
彙整軌道 A 與 B，輸出包含組成形狀、可見面分光、Volumetric Color Plan（主光/側光/背光色）與標誌細節的 Drawing Plan。
**此計畫必須寫入文件**（不得僅存在於對話上下文）：
- 路徑：`{專案目錄}/scratch/content/icon_design_plan.md`
- 每個圖示新增一條記錄，格式：
  ```
  ## [ICON-N] id: {icon_id}
  - 物件性質：三維 / 抽象符號
  - 可見面：（三維才填）
  - Volumetric Color Plan：正面 HEX、側面 HEX、頂/底面 HEX
  - 標誌細節：文字描述（需包含材質、紋理描述）
  - 參考來源：[見 provenance.md]
  ```
- 此文件作為 Stage 1 Constraint Bundle 的**必帶附件**，Stage 2 禁止在未讀取此文件的情況下開始繪製。

### Stage 1: 自我約束清單生成 (核心)

#### Step A：幾何骨架提取
1. 針對每個選定的 Emoji，計算其 Unicode 碼點（小寫 16 進位）。
2. 呼叫 `read_url_content` 抓取核准來源的 SVG 原始碼。
3. **遵守 GREP 協定**：嚴禁複製路徑數據。僅解讀幾何骨架、比例關係與層次結構。

#### Step B：自問自答 — 生成約束規則
針對用戶指定的 `{{STYLE}}`，AI 必須回答技術義務、禁令與驗證標準。

#### Step C：輸出 Constraint Bundle 給 Stage 2
包含 **[IP 合規] 授權禁令**：
- 禁止使用非核准來源。
- 所有數值必須自行計算，不得出現原始數據。
- **[Drawing Plan 攜帶]**：若 Stage 0 產生了 Drawing Plan，Constraint Bundle 必須完整包含，Stage 2 禁止忽略此計畫。

### Stage 2: 幾何重構與寫入
-1. **意圖承襲（STAGE V 連線）**：繪製前必須讀取 `slide_{n}_vision.txt` 的情緒關鍵字，將其轉化為具體的材質細節（如：石縫青苔、鋼鐵鏽跡）。
0. **立體落地強制**：若 Constraint Bundle 含有 Drawing Plan，繪製每個形狀前必須對應其所屬面並套用計畫色彩。**禁止所有形狀使用單一色塊。**
1. 座標重計算：在畫布（icon: 64x64, deco: 1600x900）上重新規劃。
2. **PPT 相容渲染**：強制禁止任何 `<filter>`。
3. **素材記錄**：將來源 URL 寫入 `assets/provenance.md`。
4: 呼叫 `write_to_file` 將 SVG 寫入 `assets/elements/slide_{n}/{資產ID}.svg`（遵照 `docs/PROJECT_STRUCTURE.md` 規範，嚴禁使用舊路徑 `outputs/assets/`）。

### Stage 2.5: 批量一致性審查（Batch Consistency Audit）🆕

所有頁面 Icon 皆完成 Stage 2 後，必須執行此審查，禁止跳過：

**檢查清單（每項填 ✅/❌，任一 ❌ 必須修正後再提交）**：

| 檢查項目 | 說明 |
|---------|------|
| 語意對齊 | 逐一對照 `icon_page_{n}_roster.md`，確認每個 Icon 的視覺是否能讓觀眾聯想到標籤文字 |
| 風格一致 | stroke-width / 圓角半徑 / 主色系 / 幾何繁簡度在全頁所有 Icon 中是否統一 |
| 尺寸一致 | 所有 Icon viewBox 尺寸是否相同（禁止混用 64x64 與 100x100） |
| 細節完整 | 每個 Icon 的主要幾何要素（例如齒輪的齒、盾牌的紋路）是否完整且清晰 |
| 視覺重心 | 每個 Icon 的視覺重心是否在 viewBox 的中央區域（避免偏角） |

審查結論必須寫入 `icon_page_{n}_roster.md` 底部：
- PASS：進入 GATE 2.5。
- FAIL：指出具體問題的 Icon ID 與修正說明，修正後重做此審查。

## 輸出規範（PPT 相容）
- `icon_asset`: `viewBox="0 0 64 64"`
- `svg_decoration`: `viewBox="0 0 1600 900"`
- 預設光源方向：左上角
- **嚴禁：任何 filter 元素**
- 檔案路徑：`outputs/assets/`

### 輸出至 Manifest 規範
Icon Engine 完成 SVG 後，manifest 元素類型（renderAs）必須使用 **programmatic_vector**（而非 `icon_asset`），以走原生 OOXML 轉換路徑：
```json
{
  "renderAs": "programmatic_vector",
  "ooxml": { "path": "outputs/assets/{icon_id}.svg", "x_px": ..., "y_px": ..., "w_px": ..., "h_px": ... },
  "evidence": { "ooxml_attempted": true, "verdict": "複雜路徑，走 SVG→OOXML 轉換", "ref": "VECTOR_GOVERNANCE.md §4 C" }
}
```
`icon_asset` 只在 `programmatic_vector` 轉換失敗時作為 fallback，evidence 中必須記錄失敗原因。


---

## 九、IP 治理與授權規約 (GREP Protocol)

本引擎嚴格執行 **幾何逆向工程協定 (Geometric Reverse Engineering Protocol)**，確保所有產出物具備獨立原創性。

### 9.1 核准參考來源

#### 🟢 第一層：CC0 公眾領域（可直接爬取學習）
| 來源 | 授權 | 適用場景 | 搜尋格式 |
|------|------|---------|----------|
| **FreeSVG.org** | **CC0（已驗證）** | 城堡、船、城市線稿、建築插圖 | `https://freesvg.org/search?q={關鍵字}` |
| **Twemoji** | CC-BY 4.0 | 功能性 Emoji 圖示（簡單符號） | Unicode 碼點路徑 |

#### 🟡 第二層：開源授權（需查核個別集合）
| 來源 | 授權 | 限制 |
|------|------|------|
| **SVGRepo** | 集合各異（部分 CC0、部分 MIT） | 每次使用前必須確認該集合授權 |
| **Heroicons / Tabler Icons** | MIT | 僅限 UI 圖示邏輯參考 |

#### ❌ 禁用來源（實際驗證無法爬取或授權不明確）
- **Wikimedia Commons**：回傳 403（封鎖爬蟲），禁止使用
- **Vecteezy**：混合授權，大量素材需登入/付費，禁止使用
- **publicdomainvectors.org**：搜尋頁回傳 403，不穩定，禁止使用

> [!NOTE]
> **FreeSVG 授權白名單聲明**：FreeSVG.org 全站採用 CC0（Creative Commons Zero）授權，
> 即公眾領域捐獻。AI 可自由爬取、分析 SVG 路徑結構與幾何骨架。
> 但仍須遵守 GREP 協定：禁止直接複製 `d` 屬性路徑數值，只學習結構邏輯後獨立重構。
>
> **SVGRepo 授權查核義務**：AI 於 SVGRepo 抓取內容後，應於頁面上確認該集合是否標示為 **CC0**。
> 非 CC0 集合僅得學習其幾何與色彩邏輯（GREP 保護），嚴禁引用數據。
> 所有參考來源與其授權狀態必須記錄於 `assets/provenance.md`。

### 9.2 禁帶規則 (The Hard Rules)
- **禁止複製**：嚴禁直接複製參考來源的 `d` 屬性路徑數據或精確幾何數值 (`cx`, `cy`, `r`, `x`, `y`, `width`, `height`)。
- **獨立重構**：所有數字必須由 AI 根據比例描述自行計算，產出物與原始檔數值必然不同。
- **不需標注**：由於是獨立重構而非衍生，SVG 內不需標注授權，僅需在 `assets/provenance.md` 留存追溯 URL。

### 9.3 素材來源留存機制
AI 必須在每次生成後自動維護 `{專案目錄}/assets/provenance.md`，記錄參考來源的 URL、授權與使用方式。
