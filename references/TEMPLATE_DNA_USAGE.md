# 範本 DNA 使用手冊 (Template DNA Usage Guide)

## 何時與如何讀取 DNA 資料

AI 在偵測到簡報專案中存在範本後，應於以下時機自動讀取 DNA 檔案（絕對禁止修改）：
- **情境 A/B 專案初始化後**：在執行 GATE 0 繪製 ASCII 線框草稿前。
- **GATE 0.5 設計風格規劃前**：在撰寫 `blueprints/design_system_and_brief.md` 色彩與字型計畫前。

讀取方法：AI 直接使用 `view_file` 工具讀取以下兩份 JSON 檔案：
- 座標資料：`{ProjectRoot}/scratch/template_dna/layout_db.json`
- 視覺主題：`{ProjectRoot}/scratch/template_dna/aesthetic_archetypes.json`

---

## 📐 座標換算公式 (Relative to Absolute px)

在 `layout_db.json` 中，範本形狀的 `left`、`top`、`width`、`height` 均為相對比例值（介於 `0` 與 `1` 之間）。AI 必須直接使用以下公式將其換算為 1920x1080 畫布上的絕對像素值：

- **水平座標**：`x_px = shape.left × 1920` (四捨五入至整數)
- **垂直座標**：`y_px = shape.top × 1080` (四捨五入至整數)
- **元素寬度**：`w_px = shape.width × 1920` (四捨五入至整數)
- **元素高度**：`h_px = shape.height × 1080` (四捨五入至整數)

### 範例：
若 `layout_db.json` 中某一文字框形狀為：
```json
{
  "left": 0.0833,
  "top": 0.0926,
  "width": 0.5401,
  "height": 0.1204
}
```
換算為 px：
- `x_px = Math.round(0.0833 * 1920) = 160px`
- `y_px = Math.round(0.0926 * 1080) = 100px`
- `w_px = Math.round(0.5401 * 1920) = 1037px`
- `h_px = Math.round(0.1204 * 1080) = 130px`

AI 在繪製 GATE 0 草稿與撰寫 GATE 1 `render_manifest.json` 時，對應的文字元素必須完全引用此座標數值。

---

## 🧬 色彩與字型主題繼承 (Aesthetic Parity)

若 `aesthetic_archetypes.json` 存在，AI 必須在 `render_manifest.json` 與各元素渲染中直接套用其中的視覺屬性，禁止自行定義無關顏色：

### 1. 色彩映射 (Colors)
- **主色 (Accent 1)**：套用至標題、關鍵字強調、主按鈕。取自 `archetypes.colors.accent1`。
- **輔色 (Accent 2)**：套用至輔助圖示、邊框線條、次要點綴。取自 `archetypes.colors.accent2`。
- **背景色 (Light 1)**：明色主題的預設背景。取自 `archetypes.colors.lt1`。
- **文字色 (Dark 1)**：預設內文文字顏色。取自 `archetypes.colors.dk1`。

### 2. 字型設定 (Fonts)
- **標題字型 (Major Font)**：套用至 Hero Title 及 Section Label。取自 `archetypes.fonts.major`。
- **內文字型 (Minor Font)**：套用至 Body 及 Caption。取自 `archetypes.fonts.minor`。

---
*版本: V1.0.0 | 更新: 2026-06-10*
