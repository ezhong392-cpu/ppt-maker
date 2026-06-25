# SVG 幾何繪圖指南 (SVG Drawing Guide & Design Specification)

> [!IMPORTANT]
> **The Golden Rule (核心設計哲學)**
> 圖示的首要任務是傳達意義，而非展現美感。任何需要作者解釋才能成立的圖示，都不應作為主要視覺元素。
> *(An icon succeeds only when its primary meaning is understood without explanation. Decorative beauty is secondary to semantic clarity.)*

本指南教導 AI 助手如何將任意圖示需求（Emoji 或文字描述）轉化為符合資訊設計規格、高品質且可編輯的 SVG 代碼。

## 1. 幾何分析思考流程

當你收到一個圖示需求（例如：畫一個齒輪，或「未來」等抽象詞彙）時，請按以下步驟思考：

### A. 語意具象化 (Semantic Concretization)
當收到抽象情境（如：「開啟美學之旅」），絕對**禁止**直接畫出抽象流體或星芒。必須先進行「具象物件映射」：
- 思考：這個概念在現實世界或人類通用認知中對應什麼實體或結構？
- 範例：「旅程」 $\rightarrow$ 映射為「道路 (Road)」、「地平線 (Horizon)」、「足跡 (Footprints)」。

### B. 形狀拆解 (Shape Decomposition)
**以步驟 A 選出的具象物件為主體**，將其拆解為基礎幾何圖形：
- **齒輪** = 圓形 + 複數矩形（放射狀排列）+ 中心鏤空圓。
- **盾牌** = 矩形 + 下方弧線路徑。
- **閃電** = 兩個折線多邊形。

### C. 建立座標系 (Coordinate System)
- 統一使用 `viewBox="0 0 200 200"`。
- 中心點座標為 `(100, 100)`。

### D. 選擇 SVG 元素
- **基礎形狀**：`<circle>`, `<rect>`, `<polygon>`。
- **複雜曲線**：`<path>` (M: 起點, L: 直線, C: 貝茲曲線, A: 圓弧)。
- **重複物件**：使用 `<g>` 搭配 `transform="rotate(...)"` 進行旋轉複製。
- **挖空效果**：使用 `fill-rule="evenodd"` 或 `<mask>`。

---

## 2. 常見圖示的幾何分解範例

| 具體圖示描述 | 幾何本質分解 | 建議 SVG 元素 |
| :--- | :--- | :--- |
| **齒輪 (Gear)** | 大圓 + N 個放射狀小矩形 + 中心小圓（鏤空） | `<circle>` + `<rect>` (rotate) |
| **盾牌 (Shield)** | 頂部平直，兩側垂直，底部收尖的貝茲曲線 | `<path>` |
| **信號塔 (Tower)** | 一個三角形基座 + 多個同心圓弧 | `<polygon>` + `<path>` (A) |

### 抽象情境轉化範例 (類比思維訓練)

| 抽象情境描述 | 具象映射與結構 | 幾何本質與 SVG 建議 |
| :--- | :--- | :--- |
| **未來/旅程 (Future/Journey)** | **道路 (Road)**：透視路面向遠方延伸 | `<polygon>` (梯形路面) + `<line stroke-dasharray>` (虛線) |
| **合作/同步 (Sync/Collaborate)** | **循環箭頭 (Cycle Arrows)**：兩個互相咬合的動態方向 | 兩組 `<path>` 畫出半圓弧加箭頭 |
| **網路/生態系 (Network/Ecosystem)** | **節點連線 (Nodes)**：多個圓點透過線段相連 | `<circle>` (節點) + `<line>` (連線) |
| **成長/突破 (Growth/Breakthrough)** | **階梯與箭頭 (Stairs/Arrow)**：向上攀登的結構 | `<polyline>` (階梯折線) + `<polygon>` (箭頭) |
| **安全/穩定 (Security/Stability)** | **鎖頭/基石 (Lock/Base)**：堅固的方形與拱門形 | `<rect>` (鎖體) + `<path>` (U型鎖扣) |
| **創新/靈感 (Innovation/Idea)** | **發光燈泡 (Lightbulb)**：核心光源加發散射線 | `<path>` (燈泡輪廓) + `<line>` (光芒) |

---

## 3. 質感濾鏡套用規則

> [!WARNING]
> **特效使用禁令 (Decorative Discipline Warning)**
> 在套用以下任何 `neon`、`glass` 或 `glow` 特效前，你必須確保畫面上已經有一個**「即使拿掉特效也完全看得懂的語意元素（如道路、齒輪、箭頭）」**。
> **判定標準**：特效是為了強化語意元素，不是取代它。如果在你的腦海中**移除特效後，畫面只剩孤立、無結構關係的純幾何**（例：一個單獨的橢圓、一個無方向感的流體輪廓），且這些形狀無法構成任何可辨識的「物件組合」，則本次設計為無效設計，必須重繪，**不得**進入特效步驟。
> **注意**：有結構脈絡的幾何組合仍然合格。例如：圓形 + 放射線 = 太陽 ✅；梯形 + 虛線 = 道路 ✅；單獨無脈絡的橢圓 ❌。

請根據 `blueprints/design_system_and_brief.md` 中的色彩與風格參數，從 `lib/svg_helpers.js` 引用對應的定義：

- **"neon"**：多層高斯模糊 (`feGaussianBlur`) 營造霓虹發光感。
- **"stone"**：利用 `feTurbulence` 產生噪點，配合 `feDiffuseLighting` 營造粗糙石材感。
- **"glass"**：微量模糊配合色調調整 (`feColorMatrix`) 營造半透明玻璃感。
- **"glow"**：大幅度邊緣擴散效果。

## 4. PPT 相容替代繪法（Critical Rules for icon_asset）

當資產的 `ppt_mode` 為 `embed_svg` 時，**所有 filter 技術必須以以下方式替代**：

| 效果 | filter 做法（禁止用於 embed_svg） | PPT 安全替代做法 |
|---|---|---|
| 陰影 | `feDropShadow` | 偏移複製形狀，深色 + `opacity=0.4` |
| 光暈 | `feGaussianBlur` + feMerge | `radialGradient`，透明端點改為背景同色 |
| 霓虹 | 多層 feGaussianBlur | 多層同色形狀 + 遞減 opacity 模擬光圈 |
| 磨砂/紋理 | `feTurbulence` | 幾何點陣/短線段手動模擬 |

### radialGradient 光暈修正範例（核心修法）
背景色為 `#1a0a2a` 時：
```svg
<!-- ❌ 錯誤：PPT 會把透明端點渲染成白色 -->
<radialGradient id="glow">
  <stop offset="0%" stop-color="#FFF" stop-opacity="0.8"/>
  <stop offset="100%" stop-color="#FFF" stop-opacity="0"/>  
</radialGradient>

<!-- ✅ 正確：透明端點改為背景同色 -->
<radialGradient id="glow">
  <stop offset="0%" stop-color="#FFF" stop-opacity="0.8"/>
  <stop offset="100%" stop-color="#1a0a2a" stop-opacity="1"/>  
</radialGradient>
```

---

## 5. 輸出規範 (Strict Rules)

1. **透明背景**：禁止在 SVG 中設定 `background-color`，確保資產可疊加。
2. **參數驅動**：顏色、尺寸應透過變數定義，不要 hardcode。
3. **物件獨立**：每個圖示必須輸出為獨立的 `.svg` 檔案。
4. **零文字污染**：圖示內部不應包含文字。

---

## 6. 資訊設計品質驗證框架 (Information Design Verification Framework) 🆕

此框架適用於任何圖示。在輸出 SVG 前，AI 必須強迫自己切換為「外部觀察者模擬 (External Observer Simulation)」，進行以下驗證。總分未達標者必須重繪。

---

### 維度 1：可解讀性與命名測試 (Interpretability & Caption Test)

**嚴格限制**：評估時，**絕對禁止**引用你原本的設計意圖。你必須假裝自己是一個完全不知道簡報上下文的陌生人，只看著產出的 SVG 形狀作答。

**【Caption Test (命名測試)】**
請看著你的 SVG 輪廓回答：如果移除標題與文字，第一次看到它的人會替它取什麼名字？

| 分數 | 標準 |
|------|------|
| 3 ✅ | 回答能收斂至「單一主要語意群 (Single Dominant Semantic Cluster)」。*(例：畫了一條路。命名為「Road / Path / Route」)* |
| 2 🟡 | 核心物體可辨識，但可能帶有些微歧義，需上下文輔助。 |
| 1 ❌ | (High Ambiguity) 命名發散，有三種以上彼此無關的解讀，或只能描述其物理形狀。*(例：畫了漸層流體。命名為「Purple Thing / Shape / Logo / Eye」)* → **必須重繪** |

---

### 維度 2：語意精確度 (Semantic Precision)

核心問題：「除了看得懂，圖示的單一語意群是否與該頁面的**核心主題**精確對焦？」

| 分數 | 標準 |
|------|------|
| 3 ✅ | 圖示的直覺聯想與頁面核心精神完全一致。 |
| 2 🟡 | 語意稍微寬泛（例：AI倫理主題使用放大鏡，雖可辨識但只傳達了搜尋的淺層意義）。 |
| 1 ❌ | 圖示雖然可辨認，但語意與頁面主題毫無關聯或產生誤導。 → **必須重繪** |

---

### 維度 3：裝飾紀律 (Decorative Discipline)

核心問題：「如果把這個裝飾元素刪掉，語意的傳達是否會減少？」

圖示中的所有元素分為「語意元素 (Semantic)」與「裝飾元素 (Decorative)」。
- 語意元素（如道路、門、箭頭）：刪除會流失意義，必須保留。
- 裝飾元素（如漸層、光暈、星芒、流體）：刪除不影響核心意義。

| 分數 | 標準 |
|------|------|
| 3 ✅ | 裝飾比例合理，且每一個裝飾元素都明確依附在至少一個「語意元素」之上。 |
| 2 🟡 | 裝飾略顯繁雜，但未掩蓋核心語意。 |
| 1 ❌ | 裝飾元素成為唯一的語意來源（例：純粹為了填補畫面而存在的 Abstract Blob）。 → **必須重繪** |

---

### 維度 4：幾何完整性與精準度 (Geometric Completeness & Precision)

| 分數 | 標準 |
|------|------|
| 3 ✅ | 所有結構性部件完整呈現；對稱、重複元素數量分佈合理，無比例失真。 |
| 2 🟡 | 輕微比例失真或省略次要部件，但不影響整體辨識。 |
| 1 ❌ | 核心部件缺失（例：時鐘沒有指針），或明顯比例失真與歪斜。 → **必須重繪** |

---

### 維度 5：風格系列一致性 (Style Series Coherence)

| 分數 | 標準 |
|------|------|
| 3 ✅ | stroke-width / 圓角半徑 / 主色系 / 整體繁簡度與全頁其他 Icon 完全一致。 |
| 2 🟡 | 1 個細項不一致（例：圓角稍有差異），但整體視覺上仍屬同系列。 |
| 1 ❌ | 明顯使用了不同設計語言。 → **必須修正** |

---

### 📊 評分彙整表（每個 Icon 完成後必填）

| Icon ID | Caption 命名結果（文字）| 可解讀性 | 語意精確 | 裝飾紀律 | 幾何完整/精準 | 風格一致 | 總分 | 結論 |
|---------|----------------------|---------|---------|---------|-------------|---------|------|------|
| icon_01 | Road, Path, Route    | 3       | 3       | 3       | 3           | 3       | 15   | PASS |

**判定規則**：
- 總分 ≥ 12：PASS，進入批量審查
- 總分 11：WARNING，需說明理由並取得確認才可繼續
- 總分 ≤ 10：FAIL，必須修正後重評
- **任何單項為 1 分**：無視總分，直接 FAIL，必須重繪

