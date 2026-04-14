# PPT-Master COMMANDER [V2.1.3 Governance Edition]

## 1. Multi-Gate Governance Protocol (SOP)
任何 AI 在執行簡報生成任務時，必須嚴格遵守以下三個「物理斷點」，禁止跳躍執行。

### [GATE 1] 視覺意圖與提案門檻 (Design Intent Gate)
- **要求產出**：提供 `presentation_content.md`，內容需包含：
    - **視覺風格規範**：標示主題、配色、系統字體。
    - **美學裝飾層 (Decoration Layer)**：AI 必須提案包含「流體圖形 (Blobs)」、「網格漸變 (Mesh)」或「玻璃擬態」等高質感裝飾資產。
    - **文本與物理預檢**：確認佈局可通過物理座標庫檢核。
- **門檻後續 (Mandatory)**：當使用者「Pass」後，AI 必須立即生成帶有 `renderer.addComplexDecor` 的實體 JS。
- **停等行動**：AI 必須在對話中停下，等待使用者確認「Pass」。


### [GATE 2] 網頁預覽與狀態鎖定門檻 (Web Preview & State Lock Gate)
- **要求產出**：執行 `node engine.js --preview [path]` 生成網頁預覽。
- **物理路徑限制**：預覽文件應僅生成於 `[project_path]/outputs/preview.html`。
- **狀態鎖定 (State Lock)**：使用者在瀏覽器完成視覺校閱後，必須點擊「LOCK SNAPSHOT」以鎖定當前的物理座標，AI 始得進入 GATE 3。

### [GATE 3] 物理映射與編譯門檻 (Physical Mapping & Compile Gate)
- **要求產出**：執行 `node engine.js --compile [path]`。
- **收割邏輯 (Headless Harvesting)**：引擎會啟動 Playwright (Headless Chromium) 進行 1:1 佈局收割，將網頁上的每一個像素精準映射至 PPTX 實體座標。
- **最終產出**：最終 PPTX 應存放於 `[project_path]/outputs/` 資料夾內。

---

## 2. 嚴格行為準則 (The Hard Rules)

### 執行命令規範 (Execution Commands)
- **預覽發布**：`node engine.js --preview [project_path]`
- **最終編譯**：`node engine.js --compile [project_path]`

### 零核心複製原則 (Zero-Core Policy)
- **嚴禁行為**：禁止在專案目錄下複製 `core/`, `lib/`, `node_modules/`, `engine.js`。
- **正確做法**：專案目錄僅允許存放：`slides/`, `assets/`, `presentation_content.md`, `outputs/`。

### 範本強制化
- **規範**：預覽網頁必須套用 `ppt-master/lib/canvas.template.html`，嚴禁 AI 自創 HTML 結構。

---
*Updated: 2026-04-13 | Registry: V2.1.3 DESIGN-INTENT & PATH-LOCK*
