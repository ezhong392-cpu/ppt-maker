# PPT-Master COMMANDER [V3.0 Sovereign Render Decision]

## 1. Multi-Gate Governance Protocol (SOP)
任何 AI 在執行簡報生成任務時，必須嚴格遵守以下三個「物理斷點」，禁止跳躍執行。

### [GATE 1] 視覺意圖與提案門檻 (Design Intent Gate)
- **要求產出**：提供 `presentation_content.md`，內容需包含：
    - **視覺風格規範**：標示主題、配色、系統字體。
    - **畫布平衡計畫 (Canvas Balancing)**：AI 必須根據內容分佈，提案裝飾層（氛圍、格線）的互補對位位置，營造平衡感。
    - **美學裝飾層 (Decoration Layer)**：明確標註哪些物件將採「收割路徑 (Harvested)」以獲得高階視覺效果，哪些採「原生路徑 (Native)」以保留編輯權。
- **門檻後續 (Mandatory)**：當使用者「Pass」後，AI 必須立即生成帶有 `renderer.renderAtmosphere` 的實體 JS。
- **停等行動**：AI 必須在對話中停下，等待使用者確認「Pass」。


### [GATE 2] 網頁預覽與狀態鎖定門檻 (Web Preview & State Lock Gate)
- **要求產出**：執行 `node engine.js --preview [path]` 生成網頁預覽。
- **物理路徑限制**：預覽文件應僅生成於 `[project_path]/outputs/preview.html`。
- **Alpha 完整性複核 (Alpha Audit)**：AI 助理在請求進入下一階段前，必須確認：
    1. **透明度宣告**：是否已確認複雜裝飾物件在 Web 預覽中背景為真透明？
    2. **編輯權宣告**：是否已確認所有 text 物件接帶有 `data-native="true"` 標記？
    3. **座標查驗**：確認所有物件是否完整對齊系統預設之 8pt Grid 與 192 DPI 常數？
- **狀態鎖定 (State Lock)**：使用者在瀏覽器完成視覺校閱後，點擊「LOCK SNAPSHOT」以鎖定佈局，AI 始得進入 GATE 3。

### [GATE 2.5] AI 渲染決策閘門 (Render Decision Gate) 🆕
> **位置**：LOCK SNAPSHOT 後，COMPILE 前（必須執行，禁止跳過）

**AI 必須執行以下步驟：**

1. **逐元素審閱**：讀取 `outputs/preview.html` 的 `window.DATA.slides`，對每一個 item：
   - 讀取 `item.type`、`item.options.style`、`item.layer`、`item.id`
   - 開啟 `references/ooxml_db/AI_QUICK_LOOKUP.md` 執行路由
   - 根據對應配方（r1–r6）決定 `renderAs` 與 OOXML 參數
   - 找到 `evidence` 引用路徑（必填，代表有查過記錄）

2. **寫入決策**：將所有元素決策寫入 `outputs/render_manifest.json`
   - 格式見 `references/ooxml_db/recipes/` 各頁的 manifest 模板

3. **產出摘要表**：向使用者展示如下格式的決策摘要：
   ```
   📋 GATE 2.5 渲染決策摘要
   頁碼  ID                 renderAs              evidence
   S1    atm_blob_0         OOXML_SHAPE           r2 → ellipse+shadow(blur:60)
   S1    rect-card-1        OOXML_SHAPE           r3 → roundRect+fill
   S1    txt-hero-title     OOXML_TEXT            r5 → always native
   S1    bg-mesh            SCREENSHOT_ATMOSPHERE  r6 → radial-gradient 黑名單

   OOXML 原生：3 個 ✅   截圖：1 個 📷   截圖率：25%
   ```

4. **等待確認**：使用者確認後才執行 GATE 3。

### [GATE 3] 物理映射與編譯門檻 (Physical Mapping & Compile Gate)
- **要求產出**：執行 `node engine.js --manifest [path]`（V3.0 新命令）。
- **執行模式**：engine 讀取 `outputs/render_manifest.json`，照單執行，不做任何判斷。
- **最終產出**：最終 PPTX 應存放於 `[project_path]/outputs/` 資料夾內。

---

## 2. 嚴格行為準則 (The Hard Rules)

### 執行命令規範 (Execution Commands)
- **預覽發布**：`node engine.js --preview [project_path]`
- **AI 決策**：GATE 2.5（AI 查表 + 寫 manifest，不是 node 命令）
- **最終編譯**：`node engine.js --manifest [project_path]`（V3.0 新）
- **舊版編譯**：`node engine.js --compile [project_path]`（向下相容，不建議）

### 零核心複製原則 (Zero-Core Policy)
- **嚴禁行為**：禁止在專案目錄下複製 `core/`, `lib/`, `node_modules/`, `engine.js`。
- **正確做法**：專案目錄僅允許存放：`slides/`, `assets/`, `presentation_content.md`, `outputs/`。

### 範本強制化
- **規範**：預覽網頁必須套用 `ppt-master/lib/canvas.template.html`，嚴禁 AI 自創 HTML 結構。

---
*Updated: 2026-04-15 | Registry: V3.0 SOVEREIGN-RENDER-DECISION*

> **版本說明**：V3.0 將渲染決策主權從 JS（OOXML_Capacitor）交還給 AI（GATE 2.5），
> 徹底解決方塊被截入背景、截圖比例過高、決策不可追溯等問題。
