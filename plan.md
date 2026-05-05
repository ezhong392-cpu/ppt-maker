# 🛠️ ppt-maker 資產生成技術手冊 (V4.0 - 絕對渲染架構)

> [!IMPORTANT]
> **V4.0 核心升級：從「心法指導」到「數學規範」**
> 本版本徹底廢除所有 `[N]px`、`[opacity]`、`[M]%` 等抽象佔位符。
> 所有光影、材質參數現在均以「視覺常數 (Design Token)」形式固化，確保每次生成完全一致。

---

## 0. 簡報生成工作流程 (E2E Workflow)

> 這是 Skill 執行時的完整流程。每個 GATE 都標示清楚「觸碰哪些檔案」與「產出什麼」。

```
GATE 0  → AI 自己：草稿 + 資產分類
GATE 1  → 等使用者：確認文稿 + 設計方向  ← 唯一人工關卡
GATE 1.5→ AI 技術：X 光幾何分析
GATE 2  → AI 執行：資產生成
GATE 2.5→ AI 自查：視覺審核
```

---

### [GATE 0] 視覺藍圖啟動 (Blueprint Genesis)

#### Step 0-A：佈局草稿（Layout Sketch）
> 只畫「東西放哪」的文字線框，不產生任何圖片。供 AI 自己決策用，不給使用者看。

```
# 線框格式範例
+─────────────────────────────────────+
│  [裝飾圖示 160x160]   [標題文字]    │
│  右下角               左上 1/3      │
│                       [內文段落]    │
│  [背景漸層]                         │
+─────────────────────────────────────+
裝飾圖示：齒輪風格 → 判斷：SVG 程式碼可產
背景漸層：深藍到黑 → 判斷：CSS 可產
```

📁 **產出檔案：**
```
scratch/blueprints/slide_{n}_sketch.txt   ← 佈局草稿（純文字）
```

#### Step 0-B：資產分類判斷（Asset Classification）
> 在動用任何 generate_image 之前，對每個元素做一次判斷。

**判斷標準速查表：**

| 元素描述 | 做法 |
|---|---|
| 純色 / 漸層背景 | ✅ CSS `linear-gradient` |
| 幾何圖示（星星、齒輪、盾牌） | ✅ `asset_dna.py` + SVG |
| 扁平 Emoji 風格改色 | ✅ `asset_dna.py` 幾何 DNA |
| 幾何抽象裝飾（網格、圓環） | ✅ SVG `<path>` |
| 3D 場景 / 照片寫實材質 | ❌ `generate_image` |
| 水彩 / 複雜光影融合 | ❌ `generate_image` |

📁 **讀取檔案：**
```
core/asset_dna.py                         ← 幾何 DNA 函式庫（呼叫）
```

#### Step 0-C：資產生成
> 每個資產**各自獨立成一個檔案**，不合並生成，方便使用者個別移除。

📁 **產出檔案：**
```
scratch/assets/slide_{n}/
  ├─ bg.png              ← 背景圖（AI 生圖 or CSS 截圖）
  ├─ icon_{name}.svg     ← 幾何圖示（程式碼產出，去背）
  ├─ deco_{name}.svg     ← 裝飾元素（程式碼產出）
  └─ hero_{name}.png     ← 主圖示（AI 去背圖，需加 "isolated on white background"）
```

**生圖資源管理原則：**
- 每頁最多消耗 **1 次** generate_image（主視覺用）
- 同一圖若需多尺寸，只生一次，CSS `transform` 縮放複用

---

### [GATE 1] 使用者確認關卡：文稿 × 設計稿（Human Confirmation）

> [!IMPORTANT]
> **這是整個流程唯一需要使用者親自介入的關卡。**
> 未通過此關卡，不得進入 GATE 2 的任何資產生成工序。

#### Step 1-A：確認文稿（Content Sign-off）

AI 根據 GATE 0 草稿，產出每一頁的**文字內容初稿**，以結構化格式呈現：

```
【Slide 1 - 封面】
  主標題：AI 驅動的智慧調度平台
  副標題：讓派單變得更快、更準、更省力
  備註：右下角加公司 Logo 佔位符

【Slide 2 - 問題陳述】
  標題：現行痛點
  重點：
    • 人工派單效率低，平均等待 15 分鐘
    • 路線規劃依賴經驗，難以量化
    • 異常處理被動，無法即時響應
```

**使用者確認項目：**
- [ ] 每頁標題、副標、重點列表是否正確？
- [ ] 頁面數量與順序是否符合需求？
- [ ] 有無需要新增或刪除的頁面？

📁 **產出檔案：**
```
scratch/content/slide_content.md          ← 已確認文稿（使用者簽核後鎖定）
```

#### Step 1-B：確認設計稿（Design Sign-off）

AI 根據使用者的主題需求，產出**設計方向說明**：

```
【設計方向說明】
整體風格：深色科技感（Dark Tech）
主色調：  深藍 #0a1628 + 電藍 #00b4d8
裝飾風格：幾何線條 + 低透明度格紋
圖示風格：扁平化 SVG，無陰影，使用 asset_dna.py
背景處理：右側主視覺 + 左側文字（左重右空型）
字型規劃：Inter Bold 標題 / Inter Regular 內文
```

**使用者確認項目：**
- [ ] 色調是否符合品牌或場合？
- [ ] 裝飾風格是否合適？
- [ ] 圖示複雜度是否符合預期（程式碼 icon vs AI 生圖）？

📁 **產出檔案：**
```
scratch/content/design_spec.json          ← 已確認設計規格（使用者簽核後鎖定）
```

**`design_spec.json` 格式範例：**
```json
{
  "theme": "dark_tech",
  "primary_color": "#0a1628",
  "accent_color": "#00b4d8",
  "style_tags": ["geometric", "neon"],
  "icon_style": "flat_svg",
  "layout_type": "left_heavy",
  "font_title": "Inter Bold",
  "font_body": "Inter Regular"
}
```

#### Step 1-C：確認後的鎖定原則

使用者確認後，以下內容**鎖定，不得再修改**：

| 鎖定項目 | 對應檔案 |
|---|---|
| 每頁文字內容 | `scratch/content/slide_content.md` |
| 主色調與風格標籤 | `scratch/content/design_spec.json` → `style_tags` |
| SVG Filter 套用方式 | 由 `style_tags` 決定（gothic / neon / glass...） |
| 頁面數量與順序 | `scratch/content/slide_content.md` → 頁面列表 |

---

### [GATE 1.5] X 光幾何分析（Geometry X-Ray）
> 僅當 GATE 0 中有「AI 生圖」資產時才需執行此步驟。
> 目的是從圖片中提取排版元數據（安全區、主色調），而非重建圖片。

📁 **讀取檔案：**
```
scratch/assets/slide_{n}/bg.png           ← 已生成的背景圖
```

📁 **產出檔案：**
```
scratch/assets/slide_{n}/layout_meta.json ← 排版元數據（SafeZone、Palette）
```

**`layout_meta.json` 格式：**
```json
{
  "palette": ["#0a1628", "#00b4d8", "#ffffff"],
  "safe_zone": { "x": 80, "y": 200, "w": 700, "h": 500 },
  "needs_text_overlay": false
}
```

---

### [GATE 2] 資產生成與重構（Asset Generation）

> 根據 `design_spec.json` 與 `slide_content.md`，逐頁生成 HTML 投影片。

📁 **讀取檔案：**
```
scratch/content/slide_content.md          ← 文稿
scratch/content/design_spec.json          ← 設計規格
scratch/assets/slide_{n}/layout_meta.json ← 排版元數據（若有）
scratch/assets/slide_{n}/*.png / *.svg    ← 各資產圖檔
core/asset_dna.py                         ← 幾何 DNA 函式庫
```

📁 **產出檔案：**
```
outputs/slide_{n}.html                    ← 各頁投影片 HTML
outputs/preview.html                      ← 所有頁面預覽入口
```

**生成原則：**
- 每頁 HTML 使用絕對座標（見第 2 章四大法則）
- 資產以 `<img src="../scratch/assets/...">` 或內嵌 SVG 方式引用
- 文字排版依 `safe_zone` 座標定位

---

### [GATE 2.5] 視覺審核與對齊（Visual Audit）

📁 **讀取檔案：**
```
outputs/slide_{n}.html                    ← 待審核的投影片
scratch/assets/slide_{n}/bg.png           ← 原始背景圖（作為比對基準）
```

**審核邏輯：**
- 若座標偏離 > 50px 或色差 > 30，自動修正 CSS 常數並重新截圖
- 確認每頁均通過第 6 章「輸出審核門檻」Checklist

---

## 1. 核心技術目標 (Engineering Goal)

本規範為 AI 產出「網頁截圖用靜態資產」的最高準則。所有產出必須排除一切相對排版與不確定變數，完全基於「絕對座標」與「視覺常數」進行 HTML/CSS/SVG 代碼生成，確保後端無頭瀏覽器能 100% 精準截圖。

---

## 2. 四大硬核法則 (The V4.0 Absolute Laws)

這四條法則來自實戰驗證（護盾、雲端、閃電、齒輪、水墨懸崖均成功產出），是「一步到位」的最低保證條件：

### 法則一：封閉環境，拒絕變數 (Closed Environment)
- 代碼開頭必須釘死環境宣告：**「純 HTML/CSS/SVG」、「靜態資產」、「禁止動畫」、「禁止外部資源」**。
- 這能切斷 AI 想要呼叫生圖工具、寫 JS 腳本或加 CSS 動畫的衝動。
- **強制 body 規格**：
  ```css
  body {
    background: transparent !important;
    margin: 0;
    overflow: hidden;
    display: flex;
    justify-content: center;
    align-items: center;
  }
  ```

### 法則二：絕對座標取代相對描述 (Absolute Geometry)
- **禁止**說「畫三個圓形」、「左側放一個圖示」。
- **必須**直接輸出 SVG 絕對座標：
  ```
  <rect x="10" y="10" width="180" height="100" rx="50" ry="50" fill="white" />
  <path d="M30 30 L170 30 L170 110 C170 155 100 190 100 190 C100 190 30 155 30 110 Z" />
  ```
- 所有主視覺依賴 `<mask id="...">` 進行精準布林運算（白色=保留，黑色=打洞）。
- 容器使用**固定像素尺寸**，嚴禁 `%` 或 `vh/vw`。

### 法則三：視覺常數字典 (Design Tokens as Constants)
嚴禁 AI 自行發明特效數值。光影與材質必須從以下固化常數中選用：

| 材質名稱 | 固定數值 |
|---------|---------|
| **毛玻璃材質** | `backdrop-filter: blur(25px) saturate(180%)` |
| **3D 高光邊 (亮)** | `inset 3px 4px 10px rgba(255, 255, 255, 0.4)` |
| **3D 深影邊 (暗)** | `inset -3px -4px 15px rgba(0, 0, 0, 0.6)` |
| **懸浮陰影** | `filter: drop-shadow(0 20px 40px rgba(0, 0, 0, 0.5))` |
| **霓虹光暈 (黃)** | `drop-shadow(0 0 10px rgba(255,200,0,0.8)) drop-shadow(0 0 30px rgba(255,100,0,0.4))` |
| **雲端體積感 (高光)** | `inset 5px 8px 15px rgba(255, 255, 255, 0.45)` |
| **雲端體積感 (深影)** | `inset -5px -8px 20px rgba(0, 0, 0, 0.4)` |

### 法則四：強制視覺補償與安全區 (Safe Zone & Offset)
- **安全 Padding**：所有容器必須預留 `padding: 50px+`，防止 `drop-shadow` 超出邊界被截切。
- **視覺重心補償**：有機圖形（雲朵、火焰、不對稱形狀）的內部符號，必須依據視覺中心補償，而非幾何中心。範例：雲朵箭頭需 `transform: translateY(15px)` 向下偏移對齊。
- **座標緩衝**：所有 `viewBox` 邊緣必須留 10-20px 緩衝，防止路徑端點被裁切。

---

## 3. 幾何建模規範：布林運算架構 (Boolean Architecture)

所有複雜圖示必須透過 SVG Mask 執行布林運算：

1. **定義遮罩容器**：`<svg width="0" height="0" style="position:absolute;"><defs><mask id="asset-mask">`
2. **聯集 (Union)**：使用 `fill="white"` 定義保留區域。
3. **差集 (Subtraction)**：使用 `fill="black"` 在白色區域上打洞。
4. **套用遮罩**：目標 `div` 套用 `mask: url(#asset-mask); -webkit-mask: url(#asset-mask);`

**標準 DOM 層級**：
```
Container (padding:50px+)
  └── SVG (隱藏，含 Mask 定義)
  └── Glow Layer (blur 底層光源)
  └── Main Body (套用 mask 的主物件)
      └── border-overlay (0.5-1.5px 邊框)
```

---

## 4. 成功資產之精確路徑座標 (Proven Path Library)

以下是已驗證能產出正確結果的幾何路徑，可直接複用：

### 🛡️ 護盾 (Shield)
```
M30 30 L170 30 L170 110 C170 155 100 190 100 190 C100 190 30 155 30 110 Z
```
- viewBox: `0 0 200 200`，容器: `200x200px`

### ☁️ 雲端 (Cloud - 三圓頂有機路徑)
```
M50 120 C50 80 90 70 105 90 C125 50 190 60 195 105 C220 105 225 150 195 150 L55 150 C30 150 25 120 50 120 Z
```
- viewBox: `0 0 250 160`，容器: `250x160px`

### ⚡ 閃電 (Lightning - 7 點寬體閉合多邊形)
```
M110 20 L50 110 L90 110 L70 190 L150 90 L110 90 L150 20 Z
```
- viewBox: `0 0 200 210`，容器: `200x210px`

### 💓 心跳 (ECG Waveform)
```xml
<polyline points="30,60 60,60 70,30 85,90 100,60 120,60 130,20 145,100 160,60 180,60"
  fill="none" stroke="#FF4B4B" stroke-width="3" />
```
- 基準線: `y=60`，viewBox: `0 0 200 120`，膠囊容器: `<rect x="10" y="10" width="180" height="100" rx="50" />`

### 🌅 水墨懸崖 (Ink Cliff - 圖二律封面)
完整規律見下方「第五章：水墨四律」。

---

## 5. 水墨藝術場景四律 (The Ink Painting Laws)

> 此為「圖二律」的正式文件化，專用於大型封面場景生成。

### 律一：空間留白律 (Negative Space)
- 必須使用不對稱佈局（如右 60% 山體、左 40% 留白），絕不填滿畫面。

### 律二：墨分五色律 (Monochrome Hierarchy)
- 僅使用焦（#000）、濃（#222）、重（#555）、淡（#999）、清（#E0E0E0）五階。
- 禁止使用任何彩色（唯一例外：朱紅落款 `#CC0000`）。
- 透過至少三層山體疊加（前景/中景/遠景）製造景深：前景不透明，中景 `opacity:0.5 + blur(15px)`，遠景 `opacity:0.2 + blur(40px)`。

### 律三：質感偽裝律 (Texture Simulation)
- **宣紙底色**：`#F9F7F2`，套用 `feTurbulence baseFrequency="0.8" numOctaves="3"` + `feFuncA slope="0.05"`。
- **水墨滲透**：山體邊緣套用 `feTurbulence baseFrequency="0.05"` + `feDisplacementMap scale="8"`，模擬墨水在宣紙上的不規則擴散。
- **嶙峋邊緣**：路徑使用短直線段（`L` 指令），不使用平滑曲線（`C` 指令）。相鄰頂點 X 座標隨機偏移 ±10~30px，Y 座標固定間距約 50px。

### 律四：點睛平衡律 (The Focal Seal)
- 在極簡黑白灰的畫面中，**左下角或右下角**必須加入一個 `30x30px` 的朱紅正方形（`#CC0000`），內含白色文字。
- 這個微小的暖色「秤砣」為整幅大圖提供視覺重量，防止畫面輕飄。

---

## 6. 輸出審核門檻 (Audit Checklist)

在提交任何資產前，必須通過以下全部檢查：

- [ ] **封閉環境**：是否宣告「純 HTML/CSS/SVG」並禁止動畫與外部資源？
- [ ] **絕對座標**：所有路徑是否使用固定的 `x, y, cx, cy` 數值？
- [ ] **視覺常數**：`inset shadow` 是否從常數字典取用，且成對出現（亮邊 + 暗邊）？
- [ ] **安全區**：容器是否有 `50px+` 的 padding 防止特效被截斷？
- [ ] **布林運算**：複雜形狀是否使用 `<mask>` 定義而非 `clip-path` 隨意裁切？
- [ ] **水墨場景**：若為場景資產，是否具備三層景深 + 朱紅落款？

---

*版本: V4.0 | 更新: 2026-04-28 | 升級項目：廢除抽象變數，全面常數化；整合水墨四律；新增成功路徑座標庫。*
