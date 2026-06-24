# 配方 R6：截圖觸發清單 (Screenshot Triggers)

> **使用時機**：STEP 1 黑名單命中，或其他配方決定需要截圖時。

---

## 🚫 絕對黑名單（看到就截圖，無例外）

| CSS 屬性 | 為什麼截圖 | 截圖策略 |
|---|---|---|
| `backdrop-filter: blur()` | PPT 無玻璃模糊效果 | `SCREENSHOT_SINGLE`（或降級用 r3） |
| `mix-blend-mode: overlay` | PPT 不支援混色模式 | `SCREENSHOT_ATMOSPHERE` |
| `mix-blend-mode: multiply` | PPT 不支援混色模式 | `SCREENSHOT_ATMOSPHERE` |
| `conic-gradient(...)` | PPT 無角錐漸層 | `SCREENSHOT_ATMOSPHERE` |
| `repeating-linear-gradient(...)` | 精度損失嚴重 | `SCREENSHOT_ATMOSPHERE` |
| `repeating-radial-gradient(...)` | 精度損失嚴重 | `SCREENSHOT_ATMOSPHERE` |
| `mask-image: ...` | PPT 不支援 CSS 遮罩 | `SCREENSHOT_SINGLE` |

---

## ⚠️ 條件性截圖（視情況決定）

| 情況 | 條件 | 截圖策略 |
|---|---|---|
| `filter: blur(Xpx)` | X > 120px | `SCREENSHOT_ATMOSPHERE` |
| `filter: blur(Xpx)` | X ≤ 120px | → 回 r2，用 shadow 模擬 |
| `linear-gradient(...)` | 複雜多色（3色以上）| `SCREENSHOT_ATMOSPHERE` |
| `radial-gradient(...)` | 與 blur 疊加 (且 blur > 120px) | `SCREENSHOT_ATMOSPHERE` (否則使用 r11 搭配 DrawingML) |
| `border-radius` 不規則 | 如 `60% 40% 30% 70% / ...` | 去 r2 判斷 blur 大小 |
| `box-shadow` | 極大擴散（spread > 100px）| `SCREENSHOT_SINGLE` |

---

## 截圖策略選擇

### SCREENSHOT_ATMOSPHERE（氛圍層群組截圖）

**適用**：
- 大氣層元素（layer < 50）
- 多個元素視覺上有 blend/疊加關係
- blur 擴散超出元素邊界

**特點**：
- 截整頁 1920×1080
- 多個 atmosphereIds 共用一次截圖
- 保留背景色（omitBackground: false）

**manifest 模板**：
```json
{
  "id": "atm_mesh",
  "renderAs": "SCREENSHOT_ATMOSPHERE",
  "evidence": "r6_screenshot_triggers.md → mesh gradient + blur → 全頁氛圍截圖",
  "reason": "radial-gradient 疊加 filter:blur(60px)，PPT 無對應能力",
  "screenshotGroup": "atmosphere_slide_0",
  "atmosphereIds": ["atm_mesh", "atm_blob_0", "atm_blob_1"]
}
```

> [!NOTE]
> 同一 screenshotGroup 的元素共用一張截圖，engine 只截一次。
> 所有 atmosphereIds 的元素都設為同一 screenshotGroup，
> 只有第一個元素列出完整 atmosphereIds，其餘只需 screenshotGroup。

```json
{
  "id": "atm_blob_0",
  "renderAs": "SCREENSHOT_ATMOSPHERE",
  "screenshotGroup": "atmosphere_slide_0"
},
{
  "id": "atm_blob_1",
  "renderAs": "SCREENSHOT_ATMOSPHERE",
  "screenshotGroup": "atmosphere_slide_0"
}
```

---

### SCREENSHOT_SINGLE（單元素精確截圖）

**適用**：
- 有 backdrop-filter 的內容元素（layer ≥ 50）
- 複雜遮罩或混色的獨立物件
- 不與其他元素 blend 關係的複雜圖形

**特點**：
- 只截目標元素的邊界區域
- 其他元素隱藏，背景透明（omitBackground: true）
- 放置在 PPT 的精確座標

**manifest 模板**：
```json
{
  "id": "complex-badge",
  "renderAs": "SCREENSHOT_SINGLE",
  "evidence": "r6_screenshot_triggers.md → mask-image → 單元素截圖",
  "reason": "CSS mask-image，PPT 無對應，需單獨截圖保持透明背景",
  "ooxml": {
    "x_px": 300, "y_px": 400,
    "w_px": 200, "h_px": 200
  }
}
```

---

## 截圖後的 SKIP 標記

同一 screenshotGroup 中，除了第一個元素（負責觸發截圖），
其餘元素均應標記為 SKIP（避免重複處理）：

```json
{
  "id": "atm_blob_1",
  "renderAs": "SKIP",
  "reason": "已由 atmosphere_slide_0 群組截圖涵蓋"
}
```

---

## 決策流程圖

```
遇到 shape 元素
    │
    ├─ 有黑名單屬性？
    │   ├─ backdrop-filter → 考慮 r3 降級 或 SCREENSHOT_SINGLE
    │   └─ 其他黑名單 → SCREENSHOT_ATMOSPHERE
    │
    ├─ filter:blur > 120px？ → SCREENSHOT_ATMOSPHERE
    ├─ filter:blur ≤ 120px？ → 回 r2 用 shadow 模擬
    │
    └─ 其他複雜狀況？ → SCREENSHOT_SINGLE
```

---

## 證據路徑
- `css_capability_db.json` → `strict_blacklist`
- `css_capability_db.json` → `advanced_mapping_rules.filter`
