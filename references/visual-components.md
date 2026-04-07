# [組件規範] PPT Master 3.0 前端級視覺單元 (Visual Components)

本文件定義了各類「高階 UI 佈局組件」的座標系統，確保在 16:9 畫布上的精準排版與視覺平衡。

## 1. Bento Grid 系統 (資訊方框佈局)

適用於資訊密集型頁面（如：產品特點、技術指標）。

### A. 四宮格佈局 (4-Box Grid)
- **整體區域**: x: 0.5, y: 1.3, w: 9.0, h: 3.5
- **左上 (Large)**: x: 0.5, y: 1.3, w: 5.8, h: 2.2
- **右上 (Small)**: x: 6.5, y: 1.3, w: 3.0, h: 1.0
- **左下 (Small)**: x: 0.5, y: 3.7, w: 2.8, h: 1.1
- **右下 (Medium)**: x: 3.5, y: 3.7, w: 6.0, h: 1.1

---

## 2. Hero Split 系統 (沉浸式大圖)

適用於封面或章節過場。

### 50/50 垂直分割 (Vertical Split)
- **視覺側 (Image)**: x: 0.0, y: 0.0, w: 5.0, h: 5.625 (全高度)
- **文字側 (Content)**: x: 5.5, y: 1.5, w: 4.0, h: 3.0
  - H1 標題位於 y: 1.5
  - 描述位於 y: 3.0

---

## 3. Editorial Layout (雜誌風佈局)

適用於品牌故事、願景介紹。

- **引文區塊 (Quote)**: x: 1.0, y: 1.8, w: 8.0, h: 2.0
- **裝飾裝飾線**: x: 1.0, y: 1.6, w: 2.0, h: 0.05
- **左對齊大字**: x: 1.0, y: 2.0, w: 8.0, fontsize: 48, fontFace: "Arial Black"

---

## 4. 深度與效果組件 (Depth Effects)

### 玻璃擬態背景 (Glass Layer)
- **填充**: `{ color: 'FFFFFF', transparency: 85 }`
- **邊框**: `{ color: 'FFFFFF', transparency: 50, width: 1 }`
- **座標依據**: 隨內容容器大小變動，但在每個 `addShape` 後緊接著加一個 `addText`。

---

## 5. 通用 Gutter 與 間距 (Rhythm)

- **組件內部內距 (Padding)**: 0.2 英吋。
- **組件間距 (Spacing)**: 0.3 英吋。
- **視覺氣口 (Breathing Room)**: 確保每一頁至少有 15% 的區域是完全留白的背景。
