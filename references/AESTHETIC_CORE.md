# PPT-MAKER AESTHETIC CORE (V2.3 Narrative Poster Edition)
> [!IMPORTANT]
> **本文件為 PPT-Maker 渲染引擎之美學靈魂。**
> AI 在設計 slides/*.js 時，**每一頁都必須查閱並遵守**此處的黃金比例、安全邊界、佈局模型與場景色調。

---

## 1. 核心物理規範 (Physical Constitution)
- **畫布規格**: 16:9 寬螢幕 `1920 x 1080 px`（設計與預覽單位均為 px）。
- **安全留白 (Safe Zones)**:
    - `Margin_Left/Right`: 160px（畫布寬度 8%）
    - `Margin_Top`: 100px
    - `Margin_Bottom`: 160px（避開頁碼與 Logo 區）
- **最大內容佔比**: 畫布面積 **85%**。超過時強制拆頁或壓縮。

### 編譯換算對照表（HTML px → PPTX OOXML EMU）
| 設計單位 | 換算公式 | 說明 |
|---|---|---|
| 位置/尺寸(px) | `emu = Math.round(px / 192 * 914400)` | 基於 192 DPI 基準 |
| 字體(px) | `pt = px * 72 / 192`；`halfPt = pt * 200` | OOXML 用 halfPt 儲存字號 |
| 範例：x=160px | `emu = 762000` | 對應 PPT 中的 0.833 英吋 |

> [!IMPORTANT]
> GATE 3 編譯時，`engine.js` 必須對所有 slide buffer 中的 x/y/w/h 套用上述換算，**禁止直接傳入 px 值給 PptxGenJS**。

---

## 2. 視覺比例規範 (Hierarchy & Typography)

### 字體層級與天花板限制 (Typographic Ceiling)
| 層級 | 建議字級範圍 | 天花板上限 (Ceiling) | 建議用途 |
|---|---|---|---|
| **Hero Title** | 80 - 112px | **112px** | 頁面主標題 |
| **Section Label** | 40 - 48px | **48px** | 工具名稱/章節小標/大重點卡片標題 |
| **Body** | 32 - 40px | **48px** | 一般內文 |
| **Caption / Marker** | 20 - 24px | **24px** | 說明文字/標籤 |
| **Background Anchor** | 200 - 300px | **400px** | 裝飾性背景大字，opacity 4-8% |

> **字級防暴衝原則**（嚴格執行）：在動態填補版面空白時，內文絕對禁止放大超過 48px。
> **最大垂直間距 (Max Gap)**：元素之間的垂直間距最大不得超過 60px。若達到上限仍有空白，請改用背景色塊或裝飾線填補。
> **6x6 原則**：每頁最多 6 行文字，每行最多 12 個中文字。

---

## 3. 主視覺強度量表 (Hero Intensity Scale)

AI 在設計每頁前，必須計算該頁的「內容密度分數」並套用對應策略：

| 密度分數 | 內容量 | 策略 |
|---|---|---|
| **1（極稀疏）** | ≤ 2 個元素 | 強制放大主元素至 200px+，大量留白，背景錨點必須出現 |
| **2（稀疏）** | 3-5 個元素 | 主標 160px+，加入 Backdrop Blob 支撐 |
| **3（適中）** | 6-9 個元素 | 主標 120px+，使用 Glass Card 分組 |
| **4（密集）** | 10+ 個元素 | **強制執行拆頁或重組**，不得妥協字級 |

---

## 4. 場景化色調指令 (Scene-based Color Palette)

簡報按場景分段，AI 應根據當前頁面所屬情境選擇對應色調組合：

| 場景類型 | 頁面 | 主色調 | Blob 色 | 心理感受 |
|---|---|---|---|---|
| **知識探索** | s04-s07 | 深藍 `#0D1B3E` + 冰藍 `#4FC3F7` | 深藍 | 嚴謹、深度、信任 |
| **視覺創造** | s08-s09 | 深紫 `#1A0533` + 橙金 `#FF9800` | 橙紅漸層 | 活力、創意、魔法感 |
| **邏輯與開發** | s10-s13 | 炭黑 `#0A0F1A` + 青綠 `#00FFD1` | 青綠電光 | 精密、科技、代碼感 |
| **代理人革命** | s14-s15 | 深黑 `#000000` + 亮紫 `#7F00FF` | 紫光 | 未來感、自動化 |
| **總結與結語** | s16-s19 | 極深灰 `#05070A` + 米白 `#E6E6E6` | 幾不可見 | 寧靜、沉澱、回憶 |
| **封面/章節** | s01-s03 | 純黑 `#000000` + 主題色爆炸 | 強烈 | 第一印象衝擊 |

---

## 5. 偏位與重疊規則 (Offset & Overlap Rules)

> [!IMPORTANT]
> **禁止完全水平居中對齊**。所有設計必須遵守以下偏位規則：

1. **標題偏位**：主標題 x 座標固定於 `160px ≤ x ≤ 240px`（不可置中）。
2. **圖示重疊**：當 `[Harvested]` 圖示寬度 ≥ 400px 時，圖示與標題文字必須產生 **10-20%** 的視覺重疊（創造景深）。
3. **背景錨點偏位**：Background Anchor 的視覺中心應與主標題反向（左標題 → 右錨點）。
4. **呼吸空間與最大間距保護（強制自查）**：
   > [!WARNING]
   > 任何兩個內容元素的邊界距離不得小於 `32px`，且**不得大於 `60px`**（最大間距上限 Max Gap）。AI 必須在 GATE 1 階段建立座標碰撞自查表來驗證此規則。

5. **Z-Layer 分層碰撞規則**：
   在規劃版面與寫 manifest 時，所有元素依據以下 Z-Layer 分類進行碰撞檢查，以避免重疊與排版混亂：
   - **Layer 0：背景層** (`SLIDE_BG_COLOR`、`ai_image`背景模式) ➡️ 佔滿全頁，完全不參與碰撞檢查。
   - **Layer 10：裝飾層** (`svg_decoration`、`ooxml_shape`裝飾用途) ➡️ 僅供裝飾，絕對不可覆蓋或壓住 Layer 50 的文字框。
   - **Layer 30：圖示/資產層** (`icon_asset`、`code_asset`、`SCREENSHOT_SINGLE`) ➡️ 允許與 Layer 10 裝飾層重疊（若有設計意圖），但絕對不可覆蓋 Layer 50 的文字核心區。
   - **Layer 50：文字層** (`ooxml_text`) ➡️ 內容文字為最高優先，其四周外擴 60px 的安全緩衝區內，Layer 30 以下元素絕對不得覆蓋文字核心區。

---

## 6. 佈局幾何模型 (Geometric Archetypes)

AI 應根據內容數量選擇佈局模型：

### A. Bento Grid（多項目卡片）
- 適用：3-5 個工具特點
- 座標：`x: 160, y: 280, w: 1600, h: 680`，內部均勻或非均勻分格

### B. Editorial Split（深度敘事）
- 適用：對比、痛點/解法、Before/After
- 左欄：`x: 0, w: 880`；右欄：`x: 960, w: 960`

### C. Luxury Minimal（標題/引言/Q&A）
- 適用：內容極少，需要衝擊感
- 主標居上偏左，佔畫面 60% 空間
- 0.618 黃金分割定位輔助元素

### D. Flow Diagram（流程/步驟）
- 適用：Agent Steps、Action Plan
- 水平步驟：y 居中 `480-600px`，步驟間距均等

---

## 7. 大氣層與裝飾政策 (Atmospheric Policy)

- **Mesh Gradient**：至少 3 個漸變停點，重心與內容主體相反（對角補位）。
- **Backdrop Blob**：每頁重點文字下方「必須」有至少一個 Blur Blob 支撐，`opacity: 0.2-0.3, filter: blur(80px)`。
- **Grain Texture**：已停用（用戶反饋視覺不舒適）。
- **投影機友善**：深色背景 + 白色/亮色文字，確保 WCAG AA 對比度 ≥ 4.5:1。

---

## 8. AI 設計強制自問清單 (Design Thinking Checklist)

AI 在完成每個 slide JS 後，必須自我核查：

```
☐ 這一頁的「英雄元素 (Hero Element)」是什麼？觀眾視線第一眼會停在哪裡？
☐ 主標題字級是否介於 80px ~ 112px 之間（符合最低可視度，且未超過天花板）？
☐ 內文字級是否介於 32px ~ 48px 之間（符合最低可視度，且未超過天花板）？
☐ 是否有 Background Anchor（背景大字/錨點圖形）？
☐ 主標題是否採用偏位設計（非水平居中）？
☐ [Harvested] 圖示是否與標題產生重疊景深？
☐ 文字下方是否有 Backdrop Blob 確保投影機可辨識？
☐ 場景色調是否與對應段落匹配？
☐ 整頁亮度比例：深色 60% + 亮色 30% + 純白/純黑點綴 10%？
```

---
*Last Updated: 2026-04-15 (V2.3 Narrative Poster Edition — Hero Intensity + Scene Palette + Offset Rules)*
