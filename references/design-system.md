# [設計系統] PPT Master 視覺規範 (Design System)

本系統旨在提升簡報的網頁 UI 質感，並確保在繁體中文環境下的排版優雅性。

---

## 視覺風格 (Visual Styles)

風格決定了投影片的氣質，AI 可根據內容動態選擇或混合下列基準風格。

| 風格名稱 | 核心代碼 | 視覺特點 |
|----------|----------|----------|
| **Sharp (冷峻)** | `style: sharp` | 無圓角、高對比、極簡佈局。適合法律、嚴肅學術報告。 |
| **Soft (柔和)** | `style: soft` | 4px 圓角、莫蘭迪色系。適合生活品味、內部分享。 |
| **Rounded (親和)** | `style: rounded` | 12px 圓角、豐富色彩層次。適合產品介紹、教育推廣。 |
| **Pill (膠囊)** | `style: pill` | 100% 圓角標籤、浮動陰影。適合科技網路、新創提案。 |

---

## 動態色盤 (Dynamic Color Palettes)

色碼對應 PptxGenJS 規範（6 位 Hex，不含 #）。

### 1. Antigravity Blue (專業商務)
*   `primary`: `003566` (標題、對比背景)
*   `secondary`: `000814` (主體文字)
*   `accent`: `FFC300` (導航標誌、強調點)
*   `light`: `001D3D` (淺層背景、副標題)
*   `bg`: `FFFFFF` (主體背景)

### 2. Deep Night (科技暗幕)
*   `primary`: `E0E1DD` (亮色標題)
*   `secondary`: `778DA9` (引文文字)
*   `accent`: `415A77` (區隔線、重慶色)
*   `light`: `1B263B` (區塊背景)
*   `bg`: `0D1B2A` (深色場域背景)

### 3. Sunset Vibrant (活潑活力)
*   `primary`: `D00000` (動態標題)
*   `secondary`: `370617` (沉著文字)
*   `accent`: `FAA307` (高亮亮點)
*   `light`: `FFBA08` (副標題)
*   `bg`: `FFF3E0` (溫暖背景)

---

## 字體與排版 (Typography)

針對繁體中文環境的優化設定。

| 環境 | 字體代碼 (fontFace) | 權重 (Bold) |
|------|---------------------|-------------|
| **繁體中文 (Win)** | `"Microsoft JhengHei"` | 標題: true |
| **繁體中文 (Mac)** | `"PingFang TC"` | 內容: false |
| **英文/數字** | `"Arial"` 或 `"Roboto"` | 數據: true |

---

## 頁面標誌與頁碼 (Badge & Pagination)

所有的頁面（封面除外）皆應包含以下 Badge。

### 膠囊標記 (Pill Badge)
*   **位置**: x: 9.1", y: 5.15", w: 0.6", h: 0.35"
*   **填充**: `{ color: theme.accent, rectRadius: 0.15 }`
*   **文字**: `"XX"`, fontSize 11, color `"FFFFFF"`, align: `"center"`
