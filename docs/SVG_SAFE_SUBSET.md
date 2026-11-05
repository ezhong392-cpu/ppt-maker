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
- `<linearGradient>`, `<radialGradient>`, `<stop>`：線性與放射漸層定義（支援多個停駐點與 `stop-opacity`）。
- `<g>`：群組容器（支援 `transform` 的 `translate()`、`scale()`、`rotate()`，可巢狀）。

### 2. 允許的樣式屬性
- **填色與描邊**：`fill`, `stroke`, `stroke-width`, `opacity`, `fill-opacity`, `stroke-opacity`。
- **線條樣式**：`stroke-dasharray`、`stroke-linecap`、`stroke-linejoin`、`stroke-miterlimit`。
- **描邊漸層**：`stroke="url(#漸層ID)"`，線性與放射漸層皆可。
- **文字樣式**：`font-family`, `font-size`, `font-weight="bold"` 或 `normal`, `text-anchor`。

---

## 🔴 絕對禁令（違者編譯器直接阻斷中斷）

1. **嚴禁使用濾鏡與模糊**：禁止 `<filter>`, `<feGaussianBlur>`, `<feDropShadow>` 等。
2. **嚴禁使用遮罩與動態裁切**：禁止 `<mask...>`, `<clipPath>`, `<foreignObject>`。
3. **嚴禁使用圖案網格填充**：禁止 `<pattern>`。
4. **特殊視覺效果強制原則**：
   - 想要立體質感 $\rightarrow$ 使用多個 `<polygon>` 繪製不同明暗的面。
   - 想要光暈效果 $\rightarrow$ 圓形填 `<radialGradient>`，外圈 `stop-opacity="0"` 淡出。
   - 其他效果（陰影、霓虹、紋理）的安全畫法見 `docs/ICON_GUIDE.md` Step D。

---

## 🟡 已知限制（不會報錯，但轉換結果與 SVG 預覽不同）

1. **線性漸層**：只取 `x1/y1/x2/y2` 的方向；`gradientUnits="userSpaceOnUse"` 會被忽略。
2. **放射漸層**：支援 `cx/cy/r/fx/fy` 與 `userSpaceOnUse`。PowerPoint 只有一個中心點，有 `fx/fy` 時以焦點（亮點）為中心；靠近亮點那一側的邊緣顏色會比 SVG 預覽淺一些。
3. **`gradientTransform`**：會被忽略，漸層不會旋轉或縮放。
4. **文字漸層**：只支援線性漸層。
5. **非等比縮放的描邊**：`scale(2, 1)` 這類 X、Y 不同倍率的縮放，描邊寬度取兩者的平均，不會像 SVG 一樣橫粗直細。
