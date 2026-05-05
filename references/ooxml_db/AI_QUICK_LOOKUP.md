# 🚀 AI 渲染決策路由表 (AI Quick Lookup — GATE 2.5 必讀)

> **使用時機**：收到 LOCK SNAPSHOT 後，對每一個 item 逐一查本表。
> **目標**：2 分鐘內決定每個元素的 `renderAs`，寫入 `render_manifest.json`。

---

## 🔍 STEP 0：Class CSS 展開（必須最優先執行）[V3.1 新增]

> **[V3.1 Fix]** `options.style` 可能是空字串，真正的危險 CSS 藏在 `options.class`。
> 先掃 `item.options.class`，命中下表直接截圖，不需繼續往下查：

| class 名稱 | 對應危險屬性 | 結論 |
|---|---|---|
| `mesh-gradient-1` | `radial-gradient` + `filter:blur(60px)` | ✅ 直接截圖，前往 r6 |
| `canvas-blob` | `filter:blur(80px)` | ✅ 直接截圖，前往 r2 |
| `glass-morphism` | `backdrop-filter:blur(20px)` | ✅ 直接截圖，前往 r6 |
| `canvas-complex` | 不確定，繼續往下掃 `style` | ⚠️ 繼續 STEP 1 |

命中表格中的 class → **直接設為截圖，不需繼續 STEP 1~2**。

---

## ⚡ STEP 1：黑名單快速排查（優先）

**先掃 item.options.style，看到以下任一個 → 直接截圖，不用繼續往下查：**

| 危險屬性 | 原因 |
|---|---|
| `backdrop-filter` | PPT 無玻璃模糊效果 |
| `mix-blend-mode` | PPT 不支援混色模式 |
| `conic-gradient` | PPT 無角錐漸層 |
| `repeating-linear-gradient` | 精度損失，截圖更可靠 |
| `repeating-radial-gradient` | 精度損失，截圖更可靠 |
| `mask-image` | PPT 不支援 CSS 遮罩 |
| `radial-gradient` | PPT 不支援放射漸層 |
| `filter: blur` | PPT 無 CSS blur 支援 |

→ 命中黑名單：前往 **[recipes/r6_screenshot_triggers.md](recipes/r6_screenshot_triggers.md)**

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

## 📚 細節查詢（需要時才翻）

| 需要查什麼 | 前往 |
|---|---|
| CSS 屬性 → pptxgenjs 精確對照 | [mappings/css_to_pptx_full.md](mappings/css_to_pptx_full.md) |
| 所有可用的 ShapeType 清單 | [mappings/shape_type_catalog.md](mappings/shape_type_catalog.md) |
| px / pt / emu / inch 換算 | [mappings/units_conversion.md](mappings/units_conversion.md) |
| OOXML 底層 XML 結構驗證 | [../04_Drawing_ML_Elements/](../04_Drawing_ML_Elements/) |

---

*版本: V3.0 | 更新: 2026-04-15*
