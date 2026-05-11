# SVG 幾何繪圖指南 (SVG Drawing Guide)

本指南教導 AI 助手如何將任意圖示需求（Emoji 或文字描述）轉化為高品質、可編輯的 SVG 代碼。

## 1. 幾何分析思考流程

當你收到一個圖示需求（例如：畫一個齒輪）時，請按以下步驟思考：

### A. 形狀拆解 (Shape Decomposition)
將圖示分解為基礎幾何圖形：
- **齒輪** = 圓形 + 複數矩形（放射狀排列）+ 中心鏤空圓。
- **盾牌** = 矩形 + 下方弧線路徑。
- **閃電** = 兩個折線多邊形。

### B. 建立座標系 (Coordinate System)
- 統一使用 `viewBox="0 0 200 200"`。
- 中心點座標為 `(100, 100)`。

### C. 選擇 SVG 元素
- **基礎形狀**：`<circle>`, `<rect>`, `<polygon>`。
- **複雜曲線**：`<path>` (M: 起點, L: 直線, C: 貝茲曲線, A: 圓弧)。
- **重複物件**：使用 `<g>` 搭配 `transform="rotate(...)"` 進行旋轉複製。
- **挖空效果**：使用 `fill-rule="evenodd"` 或 `<mask>`。

---

## 2. 常見圖示的幾何分解範例

| 圖示描述 | 幾何本質分解 | 建議 SVG 元素 |
| :--- | :--- | :--- |
| **齒輪 (Gear)** | 大圓 + N 個放射狀小矩形 + 中心小圓（鏤空） | `<circle>` + `<rect>` (rotate) |
| **星形 (Star)** | 計算 N 個外頂點與內頂點的連線 | `<polygon>` |
| **盾牌 (Shield)** | 頂部平直，兩側垂直，底部收尖的貝茲曲線 | `<path>` |
| **閃電 (Bolt)** | 鋸齒狀的閉合路徑 | `<polygon>` |
| **雲朵 (Cloud)** | 多個不同大小的圓形疊加 | 多個 `<circle>` |
| **信號塔 (Tower)** | 一個三角形基座 + 多個同心圓弧 | `<polygon>` + `<path>` (A) |

---

## 3. 質感濾鏡套用規則

請根據 `design_spec.json` 中的 `style_tags` 或 `style` 參數，從 `lib/svg_helpers.js` 引用對應的濾鏡定義：

- **"neon"**：多層高斯模糊 (`feGaussianBlur`) 營造霓虹發光感。
- **"stone"**：利用 `feTurbulence` 產生噪點，配合 `feDiffuseLighting` 營造粗糙石材感。
- **"glass"**：微量模糊配合色調調整 (`feColorMatrix`) 營造半透明玻璃感。
- **"glow"**：大幅度邊緣擴散效果。

## 4. PPT 相容替代繪法（Critical Rules for icon_asset）

當資產的 `ppt_mode` 為 `embed_svg` 時，**所有 filter 技術必須以以下方式替代**：

| 效果 | filter 做法（禁止用於 embed_svg） | PPT 安全替代做法 |
|---|---|---|
| 陰影 | `feDropShadow` | 偏移複製形狀，深色 + `opacity=0.4` |
| 光暈 | `feGaussianBlur` + feMerge | `radialGradient`，透明端點改為背景同色 |
| 霓虹 | 多層 feGaussianBlur | 多層同色形狀 + 遞減 opacity 模擬光圈 |
| 磨砂/紋理 | `feTurbulence` | 幾何點陣/短線段手動模擬 |

### radialGradient 光暈修正範例（核心修法）
背景色為 `#1a0a2a` 時：
```svg
<!-- ❌ 錯誤：PPT 會把透明端點渲染成白色 -->
<radialGradient id="glow">
  <stop offset="0%" stop-color="#FFF" stop-opacity="0.8"/>
  <stop offset="100%" stop-color="#FFF" stop-opacity="0"/>  
</radialGradient>

<!-- ✅ 正確：透明端點改為背景同色 -->
<radialGradient id="glow">
  <stop offset="0%" stop-color="#FFF" stop-opacity="0.8"/>
  <stop offset="100%" stop-color="#1a0a2a" stop-opacity="1"/>  
</radialGradient>
```

---

## 5. 輸出規範 (Strict Rules)

1. **透明背景**：禁止在 SVG 中設定 `background-color`，確保資產可疊加。
2. **參數驅動**：顏色、尺寸應透過變數定義，不要 hardcode。
3. **物件獨立**：每個圖示必須輸出為獨立的 `.svg` 檔案。
4. **零文字污染**：圖示內部不應包含文字。
