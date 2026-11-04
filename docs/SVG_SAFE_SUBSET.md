# SVG Safe Subset 語法沙盒規範

為確保 SVG 能 100% 被編譯器解構轉換為原生 PowerPoint (`<a:custGeom>` / `<a:txBody>`)，繪製時**嚴格限制只能使用以下白名單語法**。

---

## 🟢 標籤與屬性白名單 (Allowed Whitelist)

### 1. 允許的形狀與路徑標籤
- `<rect>`：矩形、圓角矩形 (`rx`, `ry`)。
- `<circle>`, `<ellipse>`：圓形、橢圓形。
- `<line>`：直線段。
- `<polygon>`, `<polyline>`：多邊形、折線（`points="x1,y1 x2,y2 ..."`）。
- `<path>`：任意貝茲曲線與不規則向量路徑（`d="..."`）。
- `<text>`, `<tspan>`：文字節點。
- `<linearGradient>`, `<stop>`：線性漸層定義。
- `<g>`：群組容器（支援 `transform="translate(x, y)"`）。

### 2. 允許的樣式屬性
- **填色與描邊**：`fill`, `stroke`, `stroke-width`, `opacity`, `fill-opacity`, `stroke-opacity`。
- **線條端點與虛線**：`stroke-dasharray`, `stroke-linecap`, `stroke-linejoin`。
- **文字樣式**：`font-family`, `font-size`, `font-weight="bold"` 或 `normal`, `text-anchor`。

---

## 🔴 絕對禁令（違者編譯器直接阻斷中斷）

1. **嚴禁使用濾鏡與模糊**：禁止 `<filter>`, `<feGaussianBlur>`, `<feDropShadow>` 等。
2. **嚴禁使用遮罩與動態裁切**：禁止 `<mask...>`, `<clipPath>`, `<foreignObject>`。
3. **嚴禁使用圖案網格填充**：禁止 `<pattern>`。
4. **特殊視覺效果強制原則**：
   - 想要立體質感 $\rightarrow$ 使用多個 `<polygon>` 繪製不同明暗的面。
   - 想要光暈效果 $\rightarrow$ 使用 2~3 層半透明度 `<circle fill-opacity="0.1">` 堆疊 (Layer Stacking)。
