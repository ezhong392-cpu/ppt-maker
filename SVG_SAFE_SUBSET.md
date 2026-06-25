# PPT-Maker SVG 安全設計規範 (SVG Safe Subset)

為了保證「做簡報的靈魂」得以實現（亦即 SVG 能 100% 完美轉換為 PPTX 內的原生可編輯物件），AI 在繪製任何 SVG 時，**必須且只能**使用以下定義的「安全子集」。

如果你使用了不安全的語法，轉譯引擎 (`engine.js`) 將會**直接拋出錯誤並中斷執行**，你將被迫重新繪製。

---

## ✅ 允許的安全白名單 (Safe to Use)

### 1. 幾何形狀與路徑
- **【畫布白底規定】**：SVG 預設為透明背景，為避免轉出 PPT 後背景變黑或跑版，**每張 Slide 的最底層（第一個元素）必須強制繪製一個全螢幕的白色矩形**：`<rect width="1920" height="1080" fill="#FFFFFF"/>`。除非設計系統明確要求其他底色。
- `<rect>`, `<circle>`, `<ellipse>`, `<line>`, `<polygon>`, `<polyline>`
- `<path>`（支援 `M`, `L`, `C`, `S`, `Q`, `A`, `Z` 指令）
- `<g>` 群組容器（支援 `transform="translate() scale() rotate()"`）

### 2. 文字與字體
- `<text>`
- 屬性：`x`, `y`, `font-size`, `font-family`, `font-weight`, `text-anchor`, `fill`
- **【設計與語法雙重限制】**：
  1. **戒除 Enter 排版**：文字在轉換後會變成獨立的 PPT 文字框。嚴禁用換行符號處理大段落。請**手動計算文字換行**，使用多個**獨立的 `<text>` 標籤**來處理段落，確保能利用絕對座標 (`x`, `y`) 精準對齊，並強烈建議行距間隔設定為字級的 1.5 倍（呼吸空間）。
  2. **字體克制**：整份簡報的 `font-family` 種類不得超過 3 種。
  3. **靠左對齊為主**：除非特殊設計，否則預設使用 `text-anchor="start"` 順應 Z 字型視覺動線。

### 3. 顏色與填充 (Fill & Stroke)
- **實色填充**：`fill="#RRGGBB"` 或 rgb()。
- **透明度**：`opacity`, `fill-opacity`, `stroke-opacity`。
- **基礎線條**：`stroke`, `stroke-width`。
- **【色彩克制限制】**：整份簡報的色彩總數（不含黑白灰中性色）不得超過 4 種。必須明確區分出「基色」與「重點色」，避免刺眼的隨機色碼。
- **基礎漸層**：
  - `<linearGradient>` 與 `<radialGradient>`。
  - 支援多個 `<stop>`（必須包含 `offset` 與 `stop-color`）。
  - **強烈建議**：漸層盡量保持簡單，避免超過 3 個 stop，以免 PPT 渲染差異。

### 4. 圖片嵌入
- `<image href="..." x="..." y="..." width="..." height="...">`
- 僅限連結至 `user_images/` 內的真實圖片檔。

---

## ❌ 嚴格禁止的語法 (Strictly Forbidden)

一旦被引擎掃描到以下標籤，將直接判定編譯失敗！

1. **圖案網格填充 (Patterns)**
   - 🚫 禁止使用 `<pattern>` 標籤。
   - 🚫 禁止 `fill="url(#pattern_id)"`。
   - **對策**：如果需要背景網格，請老老實實用 `<line>` 或 `<path>` 畫出實體的線條陣列。

2. **所有濾鏡效果 (Filters)**
   - 🚫 禁止使用 `<filter>` 及其所有子標籤（如 `<feGaussianBlur>`, `<feDropShadow>`, `<feBlend>` 等）。
   - **對策**：PPT 不支援 SVG 濾鏡。如果需要陰影，請畫一個半透明的深色形狀疊在底下；如果需要發光，請畫多層透明度漸增的形狀。

3. **遮罩與裁切 (Masks & Clip Paths)**
   - 🚫 禁止使用 `<mask...>` 與 `mask="url(#...)"`。
   - 🚫 禁止使用 `<clipPath...>` 與 `clip-path="url(#...)"`。
   - **對策**：請在數學層面直接計算並截斷路徑，而不是依賴遮罩遮擋。

4. **高階 CSS 特效**
   - 🚫 禁止使用 `mix-blend-mode`（如 multiply, overlay 等）。
   - 🚫 禁止使用 `backdrop-filter`（如毛玻璃效果）。
   - **對策**：請自行計算疊加後的實體 HEX 顏色碼。

5. **複雜文字與 HTML 嵌入**
   - 🚫 禁止使用 `<foreignObject>` 來包裝 HTML/CSS。
   - 🚫 禁止使用 `<tspan>` 的相對位移（在轉換時容易飄移），請直接用多個 `<text>` 或使用絕對座標排版。

6. **虛線 (Stroke Dasharray)**
   - 🚫 避免使用 `stroke-dasharray`。
   - **對策**：雖然引擎內部有嘗試將其轉為實線段，但計算極耗資源且容易出錯。請盡量在設計上避免，或自行繪製多個小線段。
