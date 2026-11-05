# 配方 r8: SVG 元素拆解與手動 OOXML 映射 (SVG Decomposition)

> **適用情境**：在 `render_manifest.json` 中配置為 `PROGRAMMATIC_VECTOR` 的 SVG，如果包含了 PPT 引擎無法直接完美轉換的複雜 SVG 屬性（如半透明 `opacity`、漸層透明 `stop-opacity`、或多色 `tspan` 文字），且不適合直接截圖時。

---

## 🛠️ Step 1: SVG 元素分析與分類

在開始拆解前，**必須強制執行** `node utils/svg_scanner.js` 對原始 SVG 進行掃描。
根據生成的掃描報告，建立一份 SVG 元素分類清單，分析每個元素是走原生 OOXML，還是保留為局部 `PROGRAMMATIC_VECTOR`。此分析清單必須存放在專案目錄下的 `scratch/content/svg_decompose_slide_{n}.md`。

### 分析清單範本
```markdown
## [SVG 分析清單] {svg_filename}.svg

viewBox: {vx} {vy} {vw} {vh}
佈局位置: x_px:{x}, y_px:{y}, w_px:{w}, h_px:{h}
換算係數: x → (svg_x - vx) * (w / vw) + x, y → (svg_y - vy) * (h / vh) + y

| # | 元素 ID / 描述  | SVG 屬性 | 難度評分 | 決策 | 說明 / 依據 |
|---|---|---|---|---|---|
| 1 | 背景裝飾線 | path, stroke-width: 1 | Easy | ✅ PRGM_VEC | 幾何複雜但屬性單純 |
| 2 | 卡片背板 | rect, fill: #1A2540, opacity: 0.4 | Hard | ✅ OOXML_SHP | r8 §4A (透明度) |
| 3 | 漸層光暈 | linearGradient with stop-opacity | Hard | ✅ OOXML_SHP | r8 §4B (漸層預混) |
| 4 | 多色程式碼 | text with multi-color tspans | Medium | ✅ OOXML_TXT | r8 §4D (多色 textRuns) |
```

---

## 📐 Step 2: 座標換算公式

將 SVG 內的座標與大小，映射到 PowerPoint 投影片的實體像素（960x540 或指定的 Layout 區塊）。

### 通用換算公式
設 SVG 原始的 `viewBox` 為 `vx vy vw vh`，在投影片上的佈局目標為 `x_px`, `y_px`, `w_px`, `h_px`：

$$slide\_x = \frac{svg\_x - vx}{vw} \times w\_px + x\_px$$
$$slide\_y = \frac{svg\_y - vy}{vh} \times h\_px + y\_px$$
$$slide\_w = \frac{svg\_w}{vw} \times w\_px$$
$$slide\_h = \frac{svg\_h}{vh} \times h\_px$$

---

## 📝 Step 3: 四種轉換模式的 Manifest 寫法

### 4A. opacity 元素 → `OOXML_SHAPE` + transparency

當 SVG 元素設有全域 `opacity` 時，將其轉為 OOXML Shape，並將透明度換算為 `transparency`（注意：PowerPoint 的 `transparency` 是透明百分比，`0` 表示不透明，`100` 表示完全透明）。

* 換算公式：`transparency = (1 - opacity) * 100`

```json
{
  "renderAs": "OOXML_SHAPE",
  "id": "card_bg",
  "zIndex": 100,
  "evidence": "r8_svg_decomposition.md §4A -> opacity 0.4 映射為 transparency 60",
  "ooxml": {
    "shapeType": "ROUNDED_RECTANGLE",
    "x_px": 100, "y_px": 80, "w_px": 300, "h_px": 200,
    "fill": { "color": "1A2540", "transparency": 60 },
    "line": { "color": "1E293B", "width": 1 }
  }
}
```

### 4B. stop-opacity 漸層 → 預混純色 stops

PowerPoint (pptxgenjs) 的漸層填充不支援單獨 stops 的透明度。如果漸層包含了 `stop-opacity`，必須手動計算將其與背景色（或卡片背景色）預混為純色。

* 預混公式：`混色 = round(bg_color + (fg_color - bg_color) * stop_opacity)`

```json
{
  "renderAs": "OOXML_SHAPE",
  "id": "glow_panel",
  "evidence": "r8_svg_decomposition.md §4B -> stop-opacity 漸層與背景 #0B0F19 預混為純色",
  "ooxml": {
    "shapeType": "RECTANGLE",
    "x_px": 150, "y_px": 100, "w_px": 200, "h_px": 150,
    "fill": {
      "type": "gradient",
      "angle": 90,
      "stops": [
        { "color": "1F2E54", "offset": 0 }, 
        { "color": "0B0F19", "offset": 1 }
      ]
    }
  }
}
```

### 4C. stroke-dasharray → `OOXML_SHAPE` line + dashType

當 SVG 邊框或線段設定了 `stroke-dasharray` 時，應映射為具備 `dashType` 屬性的 OOXML Shape。

* `dashType` 可選值：`solid` | `dash` | `dashDot` | `dot` | `sysDash` | `sysDot`

```json
{
  "renderAs": "OOXML_SHAPE",
  "id": "dashed_border",
  "evidence": "r8_svg_decomposition.md §4C -> stroke-dasharray 映射為 sysDash",
  "ooxml": {
    "shapeType": "RECTANGLE",
    "x_px": 120, "y_px": 90, "w_px": 260, "h_px": 180,
    "fill": { "type": "none" },
    "line": { "color": "00FFD1", "width": 1.5, "dashType": "sysDash" }
  }
}
```

### 4D. 多色 tspan → `OOXML_TEXT` + textRuns

當 SVG 的 `<text>` 元素中含有多個不同顏色的 `<tspan>` 時，應該轉換為單一 `OOXML_TEXT` 節點，並利用 `textRuns` 陣列來分段渲染不同顏色的文字段落。

```json
{
  "renderAs": "OOXML_TEXT",
  "id": "code_snippet_line1",
  "evidence": "r8_svg_decomposition.md §4D -> 多色 tspan 轉為 textRuns",
  "ooxml": {
    "x_px": 110, "y_px": 120, "w_px": 280, "h_px": 25,
    "fontSize_px": 12,
    "fontFace": "Consolas",
    "textRuns": [
      { "text": "const ", "color": "F87171" },
      { "text": "data = ", "color": "FFFFFF" },
      { "text": "useFetch", "color": "60A5FA" },
      { "text": "();", "color": "9CA3AF" }
    ]
  }
}
```

---

## 🛡️ Step 4: 局部 PROGRAMMATIC_VECTOR 萃取

如果 SVG 中某些子元素幾何形狀極為複雜（例如複雜的貝氏曲線、經過旋轉/傾斜變換的複合圖案），計算與手動還原成本過高，應將該子元素單獨萃取出來，另存成一個小型 SVG 檔案，在 manifest 中保留為 `PROGRAMMATIC_VECTOR` 渲染，而其他簡單的背板或文字則拆出為原生 OOXML。

```json
{
  "renderAs": "PROGRAMMATIC_VECTOR",
  "id": "gear_icon_vector",
  "evidence": "r8_svg_decomposition.md §Step 4 -> 複雜旋轉路徑保留為局部向量",
  "ooxml": {
    "path": "outputs/assets/sub_gear.svg",
    "x_px": 300, "y_px": 150, "w_px": 50, "h_px": 50
  }
}
```

---

## 📸 §5: 降級截圖策略 (Fallback to Screenshot)

當遇到以下情況之一時，為確保轉換效率與時效，AI 可決定不進行精細拆解，而是將整個 SVG 或該複雜局部直接降級為截圖資產 (`code_asset` 或 `icon_asset`)：
1. **超過 50 個獨立元素**：且大多數為 **Hard** 級別的複雜幾何圖案。
2. **多層巢狀 transform 疊加**：包含傾斜 (skew)、非等比縮放、或複雜矩陣 (matrix)，手動逆向座標轉換成本極高。
3. **大量的濾鏡與混合模式**：如 `<feGaussianBlur>`、`mix-blend-mode: overlay` 等，這些在 DrawingML 中無原生對應。

### 降級 Manifest 寫法範例
```json
{
  "renderAs": "CODE_ASSET",
  "id": "complex_dashboard_preview",
  "evidence": "r8_svg_decomposition.md §5 -> 元素 >50 且包含複雜矩陣變換，降級為截圖處理",
  "ooxml": {
    "path": "outputs/assets/complex_dashboard.png",
    "x_px": 50, "y_px": 50, "w_px": 860, "h_px": 440
  }
}
```

