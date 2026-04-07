# [設計系統] PPT Master 視覺核心規範 (Visual Architecture Spec)

本系統定義了 PPT Master 技能的「旗艦級」視覺架構，採用 2025 全球簡報趨勢，並透過 OOXML 母片優化與 3-Layer 疊層邏輯，確保 AI 在受限的環境（如僅限內建字體）下仍能產出具備網頁 UI 質感的專業簡報。

---

## 1. 視覺原型 (Visual Archetypes - 2025 趨勢整合)

AI 應根據簡報任務之性質，選擇或混合以下原型。

| 風格原型 | 核心概念 (Design Intent) | 適用場景 |
|----------|--------------------------|----------|
| **Modern Glass** | 玻璃擬態、深度景深、微反光邊緣。 | 科技新創、產品介紹、高階報告。 |
| **Magazine Bleed** | 滿版出血、視覺張力、文字與圖片跨界疊加。 | 創意提案、人物簡介、品牌故事。 |
| **Hyper-Realist** | 超現實幻想、AI 隱喻背景（銀河、賽車道）。 | 願景宣示、年度計畫、未來發展。 |
| **Retro-Vintage** | 仿舊手繪、類比質感、Lo-fi 紋理。 | 品味生活、文化推廣、實驗性專案。 |
| **Neo-Maximalist** | 高度對比、粗大字體、多樣材質碰撞。 | 市場活動、發布會、具侵略性的提案。 |
| **Minimalist** | 大量留白、標誌性膠囊 (Pill)、純淨感。 | 學術研討、法律條款、官方文件。 |

---

## 2. 母片架構與資產規範 (Master & Asset Architecture) 🚨

為了達到最高效能與穩定性，視覺背景必須依此路徑處理。

### 母片繼承 (Slide Master Part)
*   **Layer 0 (Background)**：所有滿版背景或氛圍底圖，必須註冊於 `ppt/slideMasters/slideMaster1.xml`。
    *   **規則**：AI 生成或尋找之底圖，應一次性載入母片，內建所有 Slide 自動繼承。
    *   **好處**：檔案大幅輕量化、Layer 0 自動鎖死不被誤動。

### 資產目錄 (Project Assets)
*   所有外部素材（圖片、SVG、影音）應統一存放於：
    *   `[Project_Root]/assets/images/`
    *   `[Project_Root]/assets/ai_gen/` (AI 生成素材專區)

---

## 3. 技術映射表 (Technical Mapping - PptxGenJS)

此表將「語意風格」轉化為「可執行的屬性對象」。

| 風格令牌 | PptxGenJS 屬性範例 (Property Object) |
|----------|------------------------------------|
| **Glass Surface** | `{ fill: { color: "FFFFFF", transparency: 85 }, line: { color: "FFFFFF", transparency: 60, width: 0.5 } }` |
| **Pill Badge** | `{ rectRadius: 0.2, shadow: { type: "outer", blur: 10, opacity: 0.3 } }` |
| **Mala Impact** | `primary: "D00000"`, `bg: "0B0E14"`, `accent: "FF1744"` |
| **Gradient Typo** | `{ color: "FFFFFF", gradient: { type: "linear", stops: [{ offset: 0, color: "FF0000" }, { offset: 1, color: "0000FF" }] } }` (註：PptxGenJS 部分版本需透過 Shape 模擬文字漸層) |

---

## 4. 疊層邏輯與物理規則 (Z-Order Order)

PPTX 無 z-index，完全取決於 **寫入順序**。AI 必須依照下表順序生成代碼。

1.  **Stage 1 - L0 (Background / Bleed)**: 滿版圖、背景色塊、多維裝飾。*（若使用母片，此步驟已鎖死於底層）*
2.  **Stage 2 - L1 (Typography Elements)**: 
    *   巨大的半透明英文字母作為裝飾（FontSize: 120+）。
    *   浮動的微小幾何圖形。
3.  **Stage 3 - L2 (Content & Cards)**: 
    *   `style: glass` 的半透明卡片。
    *   主標題、正文、數據圖組。

---

## 5. UI/UX 降級優化策略 (Font Hierarchy)

僅限使用系統與 Office 內建字體，嚴禁對外連結外部字庫。

### 內建字體選擇 (System Stacks)
*   **繁體中文 (Win)**: `"Microsoft JhengHei"` (微軟正黑體)
*   **繁體中文 (Mac)**: `"PingFang TC"`
*   **英文/數字**: `"Calibri"` 或 `"Arial"`

### 視覺對抗策略 (Constraint Compensation)
1.  **尺寸極端化**：標題使用 36pt+，副標背景裝飾使用 120pt+，正文維持 12-14pt，創造戲劇性張力。
2.  **透明度分級**：
    *   Primary Text: `transparency: 0`
    *   Secondary/Caption: `transparency: 40-60`
    *   Background Deco: `transparency: 80-90`

---

## 6. 通用佈局模式 (Layout Patterns)

| 頁碼類型 | 核心邏輯 | 佈局建議 |
|----------|----------|----------|
| **Cover (封面)** | 影視/雜誌感。 | 大出血背景 + 跨界標題。標題須與背景元素產生「物理重疊 (Overlap)」。 |
| **Content (內容)** | 網格 UI 性。 | 左右或三分位對齊，內容均乘載於 `style: glass` 容器中，並保留 30% 負空間。 |
| **Footer (頁尾)** | 導航輔助性。 | 在 x: 9.1", y: 5.15" 處恆定放置 `style: pill` 的頁碼標記。 |

---

> "The best design is the product of constraints meets creativity."
