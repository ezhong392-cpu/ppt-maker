# 🚀 AI 渲染決策路由表 (AI Quick Lookup — GATE 2.5 必讀)

> **使用時機**：收到 LOCK SNAPSHOT 後，對每一個 item 逐一查本表。
> **目標**：2 分鐘內決定每個元素的 `renderAs`，寫入 `render_manifest.json`。

---

## ⚡ STEP -1：OOXML 原生能力速查（決策前必讀，30 秒完成）[V3.3 新增]

看到以下視覺效果，**優先使用原生 OOXML 繪製**，禁止直接宣告截圖：

| 你想做什麼 | OOXML 能原生做嗎？ | 對應配方 |
|---|---|---|
| 柔邊/模糊橢圓光暈 | ✅ **可以**，用 ellipse + `shadow.blur` (blur ≤ 120px) 模擬 | [r2_atmosphere_blob.md](recipes/r2_atmosphere_blob.md) |
| 線性漸層填充形狀 | ✅ **可以**，用 `fill: { type: 'gradient', stops: [...] }` | [r10_gradient_fill.md](recipes/r10_gradient_fill.md) |
| 虛線/點線邊框 | ✅ **可以**，用 `line: { dashType: 'dash'/'dot' }` | [r4_accent_shape.md](recipes/r4_accent_shape.md) |
| 圓角矩形卡片 | ✅ **可以**，用 `shapeType: 'ROUNDED_RECTANGLE'` + `rectRadius` | [r3_card_panel.md](recipes/r3_card_panel.md) |
| 發光/光暈效果 | ✅ **可以**，用 `shadow: { offset: 0, blur: X, color: 同色 }` | [recipes/r7_effect_mapping.md](recipes/r7_effect_mapping.md) |
| 低不透明度半透明疊色 | ✅ **可以**，用 `fill.transparency = (1 - opacity) * 100` | [r3_card_panel.md](recipes/r3_card_panel.md) |
| 細線/對角斜線裝飾 | ✅ **可以**，用 `shapeType: 'line'` 並設定 `x/y/w/h` | [r4_accent_shape.md](recipes/r4_accent_shape.md) |
| 小圓點裝飾/點陣 | ✅ **可以**，用多個獨立 `ellipse` 物件，逐一設座標 | [r4_accent_shape.md](recipes/r4_accent_shape.md) |
| 半透明白色磨砂卡 | ✅ **可以**，降級為 `fill.color='FFF', transparency=85` 處理 | [r3_card_panel.md](recipes/r3_card_panel.md) 情況C |
| 陰影效果 | ✅ **可以**，用 `shadow: { type: 'outer', blur, offset, angle }` | [recipes/r7_effect_mapping.md](recipes/r7_effect_mapping.md) |
| 純色填充形狀 | ✅ **可以**，用 `fill.color` + 任意 `shapeType` | [r3_card_panel.md](recipes/r3_card_panel.md) 或 [r4_accent_shape.md](recipes/r4_accent_shape.md) |

> [!CAUTION]
> **若上述速查表確認能原生做到 ➡️ 禁止宣告截圖。**
> 只有在此表無對應項目、有明確 ❌ 標示，或超出範圍時，才允許走截圖路徑。

---

## 🔍 STEP 0：Class CSS 展開（必須最優先執行）[V3.1 新增]

> **[V3.1 Fix]** `options.style` 可能是空字串，真正的危險 CSS 藏在 `options.class`。
> 先掃 `item.options.class`，命中下表直接截圖，不需繼續往下查：

| class 名稱 | 對應危險屬性 | 結論 |
|---|---|---|
| `mesh-gradient-1` | `radial-gradient` + `filter:blur(60px)` | ✅ 直接截圖，前往 r6 |
| `canvas-blob` | `filter:blur(80px)` | ⚠️ 排除例外：若屬背景大氣光暈且 blur ≤ 120px ➡️ 前往 r2 原生繪製！ |
| `glass-morphism` | `backdrop-filter:blur(20px)` | ✅ 直接截圖，前往 r6 |
| `canvas-complex` | 不確定，繼續往下掃 `style` | ⚠️ 繼續 STEP 1 |

命中表格中的 class 且非 r2 例外 → **直接設為截圖，不需繼續 STEP 1~2**。

---

## ⚡ STEP 1：黑名單快速排查（優先）

**先掃 item.options.style，看到以下任一個 → 直接截圖，不用繼續往下查（請注意例外條款）：**

| 危險屬性 | 原因 | 例外 / 替代方案 |
|---|---|---|
| `backdrop-filter` | PPT 無玻璃模糊效果 | ⚠️ 玻璃擬態卡片可降級為半透明純色 (r3 情況C) |
| `mix-blend-mode` | PPT 不支援混色模式 | 無 |
| `conic-gradient` | PPT 無角錐漸層 | 無 |
| `repeating-linear-gradient` | 精度損失，截圖更可靠 | 無 |
| `repeating-radial-gradient` | 精度損失，截圖更可靠 | 無 |
| `mask-image` | PPT 不支援 CSS 遮罩 | 無 |
| `radial-gradient` | ✅ 支援 (經後置替換) | ⚠️ 映射為 radial 類型並透過後置替換轉換為 OOXML (r11) |
| `filter: blur` | PPT 無 CSS blur 支援 | ⚠️ 若 blur ≤ 120px，改用 `shadow.blur` 模擬 (r2) |

→ 命中黑名單且無例外：前往 **[recipes/r6_screenshot_triggers.md](recipes/r6_screenshot_triggers.md)**

---

## 🗂️ STEP 2：元素類型路由

### A. 文字類（type === 'text'）
**→ 永遠原生，直接前往 [recipes/r5_text.md](recipes/r5_text.md)**

### B. 圖片類（type === 'image'）
**→ 直接 `addImage()`，不需查表**

### C. 形狀類（type === 'shape'）
按以下條件依序比對，找到第一個符合的就跳過去：

| 條件 | 前往配方 |
|---|---|
| `w >= 1600` 且 `h >= 900`（接近全頁） | [r1_slide_background.md](recipes/r1_slide_background.md) |
| `border-radius: 50%` 或有機形狀 + `blur` + `layer < 50` | [r2_atmosphere_blob.md](recipes/r2_atmosphere_blob.md) |
| 矩形/圓角矩形 + 有填色 + 有明確定位 + `layer >= 50` | [r3_card_panel.md](recipes/r3_card_panel.md) |
| 細長條、小型圓點、幾何線條裝飾 | [r4_accent_shape.md](recipes/r4_accent_shape.md) |
| **具有陰影、光暈、柔邊等 PPT 基礎效果** | [**r7_effect_mapping.md**](recipes/r7_effect_mapping.md) |
| 以上都不符合 | [r6_screenshot_triggers.md](recipes/r6_screenshot_triggers.md) |


---

## ✍️ STEP 3：填寫 manifest

每個配方頁面底部都有現成的 **manifest 模板**，填入數值後貼入 `outputs/render_manifest.json`。

**必填欄位：**
```json
{
  "id": "元素的 item.id",
  "renderAs": "見配方頁",
  "evidence": "recipes/rN_xxx.md → 決策理由",
  "ooxml": { ... }
}
```

---

## 📋 STEP 4：決策摘要表（給使用者確認）

完成所有元素後，輸出以下格式的摘要表：

```
📋 GATE 2.5 渲染決策摘要

頁碼  ID                  類型   renderAs              evidence
────  ──────────────────  ─────  ────────────────────  ─────────────────────────
S1    atm_blob_0          shape  SCREENSHOT_ATMOSPHERE  r6 → backgrop-filter 黑名單
S1    rect-card-1         shape  OOXML_SHAPE           r3 → roundRect+solidFill
S1    txt-hero-title      text   OOXML_TEXT            r5 → always native
S1    atm_mesh            shape  SCREENSHOT_ATMOSPHERE  r6 → radial-gradient+blur

OOXML 原生：X 個 ✅   截圖：Y 個 📷   截圖率：Z%（目標 ≤ 20%）
```

---

## 🔧 STEP 5：SVG 拆解路由（遇到 PROGRAMMATIC_VECTOR 且需要拆解時）

當 `render_manifest.json` 中有 `programmatic_vector` 元素，且其對應的原始 SVG 檔案含有以下屬性時，觸發拆解：
- 全域半透明屬性 `opacity`（非單純的 `fill-opacity` / `stroke-opacity`）
- 漸層透明度 `stop-opacity` 屬性（在 `linearGradient` 或 `radialGradient` 中）
- 多色文字 `<tspan>` 屬性

👉 **前往 [recipes/r8_svg_decomposition.md](recipes/r8_svg_decomposition.md)** 執行拆解流程。

---

## 🔍 STEP 6：SVG 結構掃描與難度評估流程 (SVG Structural Scan Flow) 🆕

當進入 GATE 3-Pre 且判定觸發條件成立時，**必須強制執行**以下掃描與決策流程：

1. **執行掃描命令**：
   在命令列呼叫 SVG Scanner 以生成結構分析：
   `node -e "require('./utils/svg_scanner.js').scanSVG('{SVG檔案路徑}', '{專案目錄}/scratch/content')" `
2. **分析與造冊**：
   讀取生成之 `scratch/content/svg_scan_{id}.md` 報告。檢查所有 `Hard` 與 `Medium` 難度元素。
3. **制定拆解/降級方案**：
   根據元素難度與數量，決定是進行 r8 的 DrawingML 屬性對照拆解（參照 `recipes/r9_svg_to_ooxml_attr_map.md`），還是啟動 §5 降級截圖策略。
4. **停等使用者確認**：
   向使用者報告掃描結果（列出 Hard/Medium 物件清單）與預計採用的處理方式（拆解 vs 降級）。**必須獲得使用者 explicit 同意後，方可實施 manifest 修改。**

---

## 📚 細節查詢（需要時才翻）

| 需要查什麼 | 前往 |
|---|---|
| SVG 屬性 → DrawingML 精確對照 | [recipes/r9_svg_to_ooxml_attr_map.md](recipes/r9_svg_to_ooxml_attr_map.md) |
| CSS 屬性 → pptxgenjs 精確對照 | [mappings/css_to_pptx_full.md](mappings/css_to_pptx_full.md) |
| 所有可用的 ShapeType 清單 | [mappings/shape_type_catalog.md](mappings/shape_type_catalog.md) |
| px / pt / emu / inch 換算 | [mappings/units_conversion.md](mappings/units_conversion.md) |
| OOXML 底層 XML 結構驗證 | [../04_Drawing_ML_Elements/](../04_Drawing_ML_Elements/) |

---

*版本: V3.2 | 更新: 2026-06-01*

