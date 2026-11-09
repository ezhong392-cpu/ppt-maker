# TEMPLATE DNA 範本 DNA 使用指南

使用者提供公司或品牌的 PPTX 範本時，先抽出範本的配色、字型與版面，再開始規劃大綱。
**沒有範本就跳過本步驟**，直接從 `docs/COMMANDER.md` 的 Step 1 開始。

---

## Step 0：分析範本（選用）

1. 請使用者把範本放在 `{專案根目錄}/templates/`（例如 `templates/company.pptx`）。
2. 執行：
   ```bash
   node engine.js --analyze-template "<專案絕對路徑>"
   ```
3. 引擎會：
   - 把範本 DNA 寫到 `template_dna/`（見下方檔案說明）。
   - 用範本的主題色票與字型，自動產生 `wireframes/wireframe_0.svg` 全域規格頁。
   - 若 `wireframe_0.svg` 已存在，**不會覆蓋**，改存成 `template_dna/wireframe_0_from_template.svg`，由使用者決定要不要換掉。
   - `templates/` 有多份範本時，以最近修改的那一份為準。
4. 接著照 COMMANDER Step 1 繼續：
   - 在 `wireframe_0.svg` 右下角的「大綱」區補上整份簡報大綱。
   - 色票與字型**直接沿用**，不要另外定義；需要新顏色或字級時，先補進 `wireframe_0.svg`。
   - 之後 `--preview` / `--lint` 會以這份規格檢查每一頁。

（選用）想先看範本長什麼樣子，可執行 `node engine.js --screenshot-template "<專案絕對路徑>"`，截圖會存到 `template_dna/screenshots/`（需要 PowerPoint）。

---

## `template_dna/` 檔案說明

| 檔案 | 內容 | 用途 |
|---|---|---|
| `aesthetic_archetypes.json` | 主題色票（`dk1`、`lt1`、`accent1`~`6`…）與字型（`major` 標題、`minor` 內文、`majorEa`/`minorEa` 中文） | 已自動畫進 `wireframe_0.svg`，通常不需要再讀 |
| `layout_db.json` | 每頁每個形狀的位置、大小與填色，以及頁面類型判斷（封面、結尾…） | 規劃每頁版面時參考範本的版面配置 |
| `image_dna.json`、`extracted_images/` | 範本內的圖片 | 需要沿用範本圖片時參考 |

### 使用 `layout_db.json` 的座標

形狀的 `left`、`top`、`width`、`height` 是相對比例（0~1），換算成 1920x1080 畫布的 px：

- `x = left × 1920`、`y = top × 1080`
- `寬 = width × 1920`、`高 = height × 1080`
- 四捨五入到整數。

例：`{ "left": 0.0833, "top": 0.0926, "width": 0.5401, "height": 0.1204 }` → `x=160, y=100, 寬=1037, 高=130`。

範本若是 4:3 等非 16:9 比例，照比例換算後版面會被拉寬；本引擎一律輸出 16:9 簡報。
