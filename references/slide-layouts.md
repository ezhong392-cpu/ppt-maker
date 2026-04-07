# [佈局規範 4.3] PPT Master Component Grid System (Premium Edition)

本文件將 PPT 16:9 畫布定義為「動態幾何容器」，實施基於幾何約束與空間預算的自動排版系統。

---

## 1. 佈局核心演算法 (Layout Physics Engine)

### 物理邊界與衝突防禦 (Physics Boundary & Defense)
- **安全緩衝區 (Safety Buffer)**: `0.25"`
- **底部極限 (Content Bottom Limit)**: `4.75"` (即 `Slide Height - Footer Height - Buffer`)
- **Footer 衝突防禦演算法**: 
    - 渲染時必須檢查 `Object_Y + Object_Height <= 4.75"`。
    - 若檢測到溢出，優先執行「容器壓縮」而非「物件下移」。

### 文字密度與空間預算 (Text Density & Spatial Budgeting) [NEW]
為了防止 AI 在狹小空間強塞字體导致廉價感，實施空間預算制：
- **密度門檻 (Density Threshold)**: $H_{req} / H_{box} \le 0.85$。
- **觸發規則**: 
    - 若密度 > 0.85: 系統強制「刪減 20% 字數」或「將單一卡片拆分為二」。
    - 禁止行為: 嚴禁將字體縮小至 12pt 以下。

---

## 2. 幾何多邊形與佈局模型 (Geometric Layout Models)

### A. 幾何切割佈局 (Polygonal Slash) [NEW]
- **對角線斜切 (The Diagonal Slash)**: 
    - 頂點座標：`[(0,0), (6,0), (4, 5.625), (0, 5.625)]`。
    - 用途：建立強大的視覺動能，左側放標題，右側放 Hero 影像。
- **三角形破格 (The Triangle Break)**: 
    - 頂點座標：`[(10,0), (10, 5.625), (7, 5.625)]`。

### B. 沈浸式 Hero 組件 (Impactful Headers)
- **5/5 Editorial Split**:
    - **影像區**: `x: 0, y: 0, w: 5.0, h: 5.625` (適用於真實人物照片)。
    - **內容區**: `x: 5.0, y: 0, w: 5.0, h: 5.625` (文字背景與排版)。

### C. Bento Grid 內容組件 (Informational Clusters)
- **3-Module Bento**: 
    - 模組 1: `x: 0.5, y: 1.3, w: 5.8, h: 3.5`
    - 模組 2: `x: 6.6, y: 1.3, w: 2.9, h: 1.6`
    - 模組 3: `x: 6.6, y: 3.2, w: 2.9, h: 1.6`

---

## 3. 裝飾靈魂與穩定性協議 (Design Soul & Stability)

- **規範化形狀載體 (Containers)**: 避免文字直貼底圖。使用具備漸變或微透明 (80-85%) 的玻璃擬態圓角矩形。
- **顏色標教化 (Color Sanitization)**: 
    - 所有 Hex 必須通過 `getHexColor()` 過濾，嚴格禁止帶 `#` 寫入 XML（解決修復錯誤）。
- **裝飾線 (Accent Lines)**: 
    - 使用 `weight: 1.5pt` 的實心線條。SKZ Red (#E91E63) 或 Silver (#B0B0B0)。

---

## 4. 影像與 IP 尊嚴政策 (Image Integrity & IP Policy)

1.  **等比例縮放 (No Stretch)**:
    - 嚴禁 `sizing: stretch`。必須使用 `sizing: { type: 'cover', anchor: 'center' }`。
2.  **真實人物原則 (Celebrity Protocol)**:
    - **禁止 AI 二創/生成**: 絕對禁止對真實公眾人物使用 `generate_image`。
    - **排版**: 強制套用 `5/5 Editorial Split` 或 `Diagonal Slash`，保護人物臉部。
3.  **本地緩存政策**: 影像資產優先使用 **絕對路徑** (`path: 'd:/...'`) 載入以保證 100% 渲染成功率。
