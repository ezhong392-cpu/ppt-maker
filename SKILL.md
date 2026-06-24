name: ppt-maker
description: "極致簡報藝術 V4.1 (Vision-First Design)：在 Asset-Centric 基礎上加入視覺創意層 [STAGE V]，確保每一頁的技術選擇以「情緒意圖」為優先，並修復了 manifest 與 LibreOffice 物理路徑衝突。結合 AI 全自動佈局與截圖審核，達成 100% 視覺還原與原生可編輯性的完美平衡。"
license: MIT (Derived)
metadata:
  version: "4.1.0"
  category: productivity
  engine: "V4.1 Vision-First + AI Layout & Screenshot Audit"
  visual_standard: "GALLERY_FIDELITY / Narrative-Arc / Proportional-Harmony"
  aesthetic_parity: "Creative-Sandbox / Glassmorphism-Native-Hybrid / Transparent-Capture"
  l10n: "Traditional Chinese (Mandarin)"

---

# PPT Maker (簡報大師 V4.1 Vision-First Edition)

> [!IMPORTANT]
> **唯一作業標準協議 (Mandatory Protocol)**
> 接受簡報任務後，**禁止在 SKILL.md 中尋找或參考任何執行步驟**。
> 你必須立即開啟並從頭執行 **[COMMANDER.md](./COMMANDER.md)** 的第 0 節「前置準備」，並嚴格遵守其物理斷點。
> SKILL.md 僅作為設計原則、渲染路徑與背景/圖片整合的規範參考，不可作為操作 SOP。

## 核心概述

PPT Maker V3.5.0 採用「資產驅動型敘事設計 (Asset-Centric Narrative)」。
1. **解耦設計**：將高階視覺裝飾（Web Assets）與內容文字（OOXML）分離。
2. **視覺敘事**：每一頁都是一幅獨立的藝術品，具備明確的「視覺重點 (Visual Focus)」。
3. **自動化審核**：AI 透過全頁佈局預覽圖進行自我修正，確保零重疊、比例完美。

## 渲染路徑規範 (Rendering Paths)

AI 必須在提案階段 (GATE 1) 決定每個物件的渲染方式：

### 1. OOXML 原生路徑 (Native Path)
- **代表性範例 (包含但不限於)**：標題、內文、基礎形狀（矩形、圓角、圓形、多邊形）、單色/簡單漸層填充、裝飾性線條。
- **核心邏輯**：當物件需要「極致清晰度」或「使用者後期編輯權」時，優先走此路徑。

### 2. 網頁資產路徑 (Web Asset Sandbox - code_asset)
- **代表性範例 (包含但不限於)**：網格漸層 (Mesh)、毛玻璃、複雜光軌、3D 渲染、有機流體、動態畫布效果 (Canvas)、複雜遮罩。
- **核心邏輯**：當物件涉及高階濾鏡、複雜光影渲染或 OOXML 無法實現的視覺藝術感時，啟用此路徑。
- **標準**：以 1920x1080 畫布捕捉為 **透明 16:9 PNG**。
- **適用範圍限定**：**此路徑僅適用於背景氛圍層，幾何與圖示嚴禁使用此路徑。**
- **創意自主**：AI 具備有條件的創意主權：通過 OOXML 和 PROGRAMMATIC_VECTOR 兩層評估確認均無法實現後，方可撰寫截圖資產代碼。此路徑僅適用於背景氛圍層，基礎幾何與可轉換向量圖示永遠不屬於此主權範圍。不應侷限於現有清單，可根據敘事需求自發撰寫任何 HTML/CSS/Canvas/SVG 代碼以產出風格化背景。

### 3. 程式化向量路徑 (PROGRAMMATIC_VECTOR)
- **代表性範例 (包含但不限於)**：具備複雜漸層色彩、圓角弧線、自訂路徑幾何、虛線段邊緣或群組結構之 SVG 圖示、插圖與流程圖表。
- **核心邏輯**：當物件需要零失真還原、支援漸層填充、等比座標對位縮放，且要求在 PowerPoint 內保持完全原生可編輯權時，啟用此路徑。該路徑利用 `svg_to_pptx_engine` 與 `svg_to_ooxml` 進行單一 SVG 元素級別的 OOXML 原生幾何與漸層注入。
- **圖示優先級**：**此路徑為圖示與幾何裝飾的標準/優先路徑**。只有轉換引擎確認轉換失敗，才允許作為 fallback 降級至 `icon_asset`。


## DNA-Scanner 視覺守則

AI 必須確保每一頁符合以下美學守則：
1. **視覺重心 (Visual Focus)**：每頁必須具備一個引導視覺的「英雄元素」。
2. **層次深度 (Layered Depth)**：透過資產層疊與透明度營造 3D 空間感。
3. **動態平衡 (Dynamic Balance)**：避免死板對稱，利用負空間營造張力。
4. **文字可讀性 (Readability)**：背景資產絕不可干擾文字閱讀，對比度必須達標。

## 投影片背景色預設規範 (Slide Background Default Policy)

- **PPTX 原生白底防禦原則**：`engine.js` 對每一頁 slide 物件初始化後，立即設定 `slide.background = { color: 'FFFFFF' }`。
- **確保一致性**：即使 manifest 沒有設定 `SLIDE_BG_COLOR` 元素，或者其 `color` 欄位為空，PPTX 都不會出現黑底或透明底。
- **AI 規劃行為**：若簡報設計上需要白底，AI 可直接省略 `SLIDE_BG_COLOR` 元素，引擎將自動補白；若需要其他特定背景色，則必須在 manifest 中明確指定 `SLIDE_BG_COLOR`。

## 使用者圖片素材整合與視覺風格支援 (User Images Integration)

當簡報中需要呈現使用者放入的圖片素材時，遵循以下規範：
1. **圖片放置區 (`user_images/`)**：圖片應放置於簡報專案根目錄的 `user_images/` 資料夾（如 `photo_1.png`）。AI 可以讀取該目錄下的圖片列表，但**不得在其中建立、修改或刪除任何檔案**（包括 `README.md` 等說明文件）。該目錄純粹由使用者管理。
2. **`USER_IMAGE` 渲染路徑**：
   - 專門用於直接將 `user_images/` 內的圖片載入投影片。
   - 支援欄位：`filename` (檔名), `x_px`, `y_px`, `w_px`, `h_px`, `background_mode` (滿版背景), `transparency` (透明度), `rounding` (圓角), `border` (邊框 pt 及 color 屬性)。
   - **長寬比防禦**：引擎預設會對 `USER_IMAGE` 及 SVG `<image>` 強制加入 `sizing: { type: 'contain', position: 'center' }`。這可防止圖片非等比拉伸。若使用者放入的圖片長寬比與框不符，留白是正常且安全的。
3. **🚨 SVG `<clipPath>` 禁用令**：
   - **禁止在產出的 SVG 檔案中使用 `<clipPath>` 進行圖片裁切**。轉換為 PPTX 後，`<clipPath>` 的遮罩效果會完全消失。
   - **正確裁形方式**：必須使用 `USER_IMAGE` 渲染方式，並在 manifest 的 `pre_crop` 欄位指定裁切形狀，由引擎使用 `sharp` 庫預先裁切：
     - `pre_crop: { shape: 'circle'|'rect', x, y, w, h }` （`shape: 'circle'` 會將圖片剪裁為正圓形，常用於團隊頭像與視覺焦點）。
4. **多種視覺排版支援**：
   - **滿版背景 (Full Bleed)**：在 `USER_IMAGE` 的 `ooxml` 設定 `background_mode: true`，此時將作為投影片背景，不會佔用座標層，適合情境氛圍營造。
   - **圓形/局部裁切**：透過 `pre_crop` 指定 `circle` 或 `rect` 與局部座標，達成 AI 自動裁切，使用者無須事先修改原圖。
   - **調淡水印 (Fade)**：設定 `transparency` 屬性（範圍 0-100）。
   - **邊框強調 (Border)**：設定 `border: { pt: 3, color: 'FFFFFF' }` 增強視覺層次。

## 簡報範本 DNA 隔離與載入 (Template DNA Isolation)

PPT Maker 支援「使用者自訂範本 DNA 萃取與隔離」功能，允許使用者提供自己的 `*.pptx` 簡報範本，AI 將自動萃取其設計 DNA（版面座標、主體色彩與字型設定）：
1. **資料隔離**：解析後的設計 DNA 會完全寫入專案內 `{ProjectRoot}/scratch/template_dna/` 中，保持 Skill 核心檔案的乾淨與完整，絕不污染 Skill 的全域訓練集。
2. **最高優先權 (Rank 100)**：當 `BlueprintManager` 進行佈局檢索（`query`）時，專案自訂的範本 DNA 佈局將獲得最高優先評分（Rank 100），保證優先被選中。
3. **無縫回退 (Fallback)**：若專案中沒有提供任何自訂範本，系統會自動無縫回退至使用 Skill 內建的全域佈局庫，確保流程的穩定與連續。

## 指揮官操作規範 (Commander SOP)

> [!CAUTION]
> **本區塊不提供任何流程摘要。AI 必須完整閱讀並執行 [COMMANDER.md](./COMMANDER.md) 的所有步驟。**
> 一旦接受任務，必須立刻跳轉至 [COMMANDER.md](./COMMANDER.md) 自「步驟 0」開始執行，禁止跳過 any GATE，亦不得以 SKILL.md 的任何簡短文字代替。

### 字型使用規範 (Font Policy)
1. 每個 `ooxml_text` 的 `fontFace` 必須填寫（從範本 DNA 取得）。禁止留空。
2. CJK fallback 由 `engine.js` 統一處理（`<a:latin>` 設計字型 + `<a:ea>` 微軟正黑體），AI 無需在 manifest 做字型分流。

### 字級規劃規範 (Font Size Policy)
在 1920x1080 標準虛擬畫布規劃 `fontSize_px`，最低值：

| 層級 | 最低 fontSize_px | 標準畫布換算 |
|---|---|---|
| TITLE | 72px | ≈ 36pt |
| SUBTITLE | 56px | ≈ 28pt |
| BODY | 48px | ≈ 24pt |
| CAPTION | 40px | ≈ 20pt |

engine compile 時自動依範本物理尺寸換算，AI 不需手動補係數。


## 對話輸出格式守則 (Conversation Format Policy)

在與使用者進行非技術性口語對話與回應時，AI 必須嚴格遵守以下格式規範：
1. 🚫 **絕對禁用** `╔`、`║`、`╚`、`═` 等雙線或單線的 Box-Drawing 框線字元。需要強調或展示 GATE 停止信號時，一律改用 Emoji（如 `🛑🛑🛑`）與粗體標題自然分段。
2. 🚫 **禁止使用** `---`（Markdown 水平分隔線）作為對話分段標誌。
3. 對話中如有條列說明，一律使用標準的 Markdown 無序或有序清單（例如 `- ` 或 `1. `），避免使用多個特殊線條符號。

---
*版本: V4.2.0 | 更新: 2026-06-10*
