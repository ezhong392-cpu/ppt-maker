# [總指揮官規範] PPT Master Commander Logic (V9.3: Constraint-Driven Sandbox)

本文件定義了 PPT Master 技能的「最高渲染指揮邏輯」。AI 在執行簡報任務時，必須進入 V9.3 的「兩階段工作流」，確保複雜 CSS 特效在 PPT 中不崩潰。

---

## 核心哲學：混合渲染與物理收割 (Hybrid Rendering & Harvesting)
不論網頁版佈局多麼華麗，最終產出的 PPT 必須具備 **100% 視覺保真度** 與 **核心編輯性**。
- **規則 1 (物理收割)**：嚴禁對座標進行主觀猜測。必須通過 `Harvester.js` 在無頭瀏覽器中實測座標。
- **規則 2 (局部點陣)**：凡是包含 `backdrop-filter`、`blur`、`canvas-gradient` 或「非標準字體」的元件，必須強制標記為 `export: "image"`。
- **規則 3 (字體防線)**：為了可編輯性，標準文本必須使用 `Microsoft JhengHei` 或 `Arial`。如有特殊視覺需求，請標記為圖片。
- **規則 4 (著作權絕對合規)**：**嚴禁使用 AI 生成真實人物（如偶像、名人）的人像素材**。必須尋求 CC 授權或官網合法素材。

---

## PPT Master Commander (指揮家 V13.7 LTS)

## 任務指令：物理真相 (Physical Truth)

職責：指揮 AI 集群進行 1:1 的簡報開發，消除「網頁預覽」與「實體 PPTX」之間的任何肉眼可見偏差。

---

## 階段 01：物理 DNA 定義 (DNA Setup) 🧬
- **目標**：確立 192 DPI 物理規範。
- **產出**：`core/constants.js` (1920x1080 -> 10" x 5.625")。

## 階段 02：文本與敘事收割 (Harvesting) 📝
- **目標**：產出具備「標題感」的內容。
- **產出**：`presentation_content.md` (敘事三段式)。

## 階段 03：器官開發 (Organ Implementation) 🛠️
- **目標**：開發 `slides/*.js` 原子組件。
- **規範**：
    - 嚴格對齊 8pt 網格。
    - 使用 `Renderer` 進行 `isComplex` 偵測。
    - 文字層級必須 >= 50。

## 階段 04：物理收割與編譯 (Compile) 🚀
- **目標**：透過 `engine.js` 進行 1:1 座標映射輸出。
- **路徑**：輸出至 `outputs/` 目錄。

---

## 失敗判定標準 (Critical Failure List)
1. **座標偏移**：網頁預覽位置與 PPTX 位置偏差超過 1px。
2. **文字遮擋**：文字被裝飾元素覆蓋。
3. **對比度失敗**：文字顏色與背景對比度 < 4.5:1。
4. **解析度縮水**：投影片尺寸非 10" x 5.625" (16:9)。

---

## 指揮官工作流 (V13.7 Two-Stage Pipeline)

### 階段 1：沙盒開發與預覽 (Sandbox Preview)
1.  **資料對齊**：彙整資訊至 `presentation_content.md` 單一事實來源 (SSOT)。
2.  **模組開發**：撰寫 `slides/*.js`。
    - **智慧標籤**：為每個元素加上 `data-export="image|text|vector"`。
    - **層級管理**：明確定義 `layer` 數值（數值越大越上層）。
3.  **預覽生成**：執行 `node engine.js <PROJECT_PATH>`。
4.  **視覺校閱**：開啟 `Preview.html`。
    - 檢查 Hover Labels：滑鼠懸停於元件，確認「導出類型」與「圖層編號」符合預期。

### 階段 2：物理編譯與收割 (Harvest & Compile)
1.  **使用者批准**：待使用者發出「執行」或 `approve` 指令後啟動。
2.  **啟動 Harvester**：
    - `engine.js` 會自動呼叫 Playwright 渲染沙盒。
    - 透過 `dom-to-image-more` 將標記為 `image` 的區域進行高清點陣化 (2.0 DPI)。
    - 完成點陣後將座標與圖片路徑寫回 `blueprint.json`。
3.  **PPTX 組裝**：
    - 依據物理座標進行 Z-Order 排序。
    - 將 `image` 與 `text` 混合編譯至 OpenXML 結構中。

---

## 視覺規範補丁 (Aesthetic Patches - V9.3 Premium)
為了徹底解決「簡報空洞、沒設計感」的問題，渲染時必須遵守以下物理約束：
1.  **畫布填充審計 (Spatial Audit)**：單一頁面之「視覺重量」佈局必須超過 60%。禁止所有文字縮在角落。
2.  **層次化排版 (Hierarchy)**：
    *   **飾底背景文字 (Hero Label)**：應大於 120pt，透明度 0.05~0.1，用於填充負空間 (Negative Space)。
    *   **主標題 (Editorial Headline)**：應大於 70pt，必須搭配 `NeonBar` 或 `Underline` 裝飾。
    *   **本文本文 (Body Text)**：應大於 32pt。
3.  **渲染組件化 (Component-First)**：背景嚴禁使用純色塊。必須優先從 `MeshGradient`、`GlassCard` 或 `EditorialHeadline` 中選擇。
4.  **16:9 全屏網格**：座標基準為 `1920x1080`。數值 < 11 時自動視為「網格比例單位」(Grid Units)，數值 > 20 時視為「絕對像素」(Pixels)。
5.  **玻璃擬態 (Glassmorphism)**：使用 `Components.drawGlassCard` 時，父容器必須帶有 `export: "image"`。

---

## 異常處理 (Exception Handling)
- **字體缺失**：渲染過程中發現字體未載入，Harvester 會等待 `fonts.ready`。
- **網路延遲**：Harvester 內建 `networkidle` 等候機制，確保圖片載入完整。
- **路徑衝突**：開發環境中優先使用絕對物理路徑繞過 CORS。
