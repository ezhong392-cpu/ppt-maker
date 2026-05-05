# PPT-Master COMMANDER [V3.5 Asset-Centric SOP]

## 1. Multi-Gate Governance Protocol (SOP)
任何 AI 在執行簡報生成任務時，必須嚴格遵守以下四個「物理斷點」，禁止跳躍執行。

### [GATE 0] 視覺藍圖啟動門檻 (Blueprint Genesis Gate) 🆕
- **核心任務**：為簡報建立視覺基準。
- **行動**：調用 `generate_image` 生成核心頁面的 16:9 設計樣稿。
- **要求產出**：樣稿存於 `scratch/blueprints/`，AI 必須對樣稿進行初次視覺審查。

### [GATE 1] 視覺敘事與提案門檻 (Narrative Design Gate)
- **要求產出**：提供詳盡的 `presentation_content.md`，內容必須包含：
    - **整體美學定義**：說明簡報主題、視覺哲學與核心色系。
    - **視覺解構清單 (Vision Deconstruction)**：參考 GATE 0 的藍圖，定義各裝飾物的幾何座標與材質參數。
    - **渲染策略造冊 (Rendering Path Decision)**：針對每個元素決定畫法（Native vs. Web Asset）。
    - **逐頁設計詳解 (Slide-by-Slide Spec)**：詳細描述畫布佈局、標題/內文風格、以及具體的裝飾圖案及其預期效果。
- **停等行動**：AI 必須在對話中停下，等待使用者確認「Pass」。

### [GATE 2] 資產造冊與捕捉門檻 (Asset Cataloging Gate)
- **核心任務**：發揮 AI 編程能力，針對標記為 `Web Asset` 的元素撰寫 HTML/CSS/Canvas 代碼。
- **執行命令**：`node engine.js --capture-assets`
- **物理產出**：
    1. `outputs/assets/`：16:9 透明去背 PNG 資產。
    2. AI 複核：讀取 PNG 確保透明度與邊界正確。

### [GATE 2.5] 視覺審核與自我修正門檻 (Visual Audit & Self-Correction) 🆕
- **核心任務**：進行全頁佈局審核，確保「每一頁都是一幅畫」。
- **執行命令**：`node engine.js --audit-layout`
- **審核標準 (Audit v2)**：
    1. **佈局檢查**：生成「帶有模擬文字層」的全頁預覽圖。
    2. **對比度複核**：檢查文字與背景資產的對比度。
    3. **重疊檢查**：確保裝飾資產不干擾內容，物件比例和諧。
- **修正機制**：
    - 若審核不通過，AI 必須修正 `render_manifest.json` 的座標或資產代碼。
    - **重試限制**：上限為 **3 次**。
    - **降級策略 (Fallback)**：若達重試上限，AI 必須切換為「安全模式」，簡化設計以確保產出。

### [GATE 3] 實體編譯與交付門檻 (Physical Compile Gate)
- **執行命令**：`node engine.js --manifest`
- **最終產出**：生成最終 PPTX，存放於 `outputs/` 資料夾。

---

## 2. 嚴格行為準則 (The Hard Rules)

### 執行命令規範 (Execution Commands)
- **資產捕捉**：`node engine.js --capture-assets`
- **佈局審核**：`node engine.js --audit-layout`
- **實體編譯**：`node engine.js --manifest`

### 零背景污染原則 (Zero-Pollution Policy)
- **資產捕捉**：必須強制使用 `omitBackground: true`，且代碼中最底層不可設定實色 `background-color`。
- **文字原生**：內容文字永遠走 OOXML 路徑，嚴禁截入圖片中（除非是背景裝飾大字）。

### 敘事連貫性守則
- **視覺重心**：每一頁必須有一個引導觀眾的視覺焦點。
- **層次深度**：善用層疊邏輯 (Layer 0-100+) 營造空間感。

---
*版本: V3.5.0 | 更新: 2026-04-23*
