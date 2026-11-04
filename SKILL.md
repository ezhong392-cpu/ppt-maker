---
name: ppt-maker
description: 簡報生成引擎，將線框稿確認後的 SVG 設計稿無損編譯為原生可編輯的 PPTX 物件
---

# PPT-Maker

基於 **「線框稿 (Wireframe) → SVG 設計稿 → OOXML 原生編譯」** 的簡報生成技能。

---

## 🚦 必須遵守的 3 份核心指南（各司其職）

1. **`docs/COMMANDER.md`（流程法典）**：
   - 定義 3 步工作流：`wireframes/` 線框稿 $\to$ `slides/` 設計稿 $\to$ 一鍵編譯。
   - 嚴格遵守 2 個強制停頓點（Milestones），未經使用者確認嚴禁擅自跳步或自行編譯！
2. **`docs/DESIGN_GUIDE.md`（視覺法典）**：
   - 定義線框稿繪製標準（含 `wireframe_0.svg` 全域規格頁）、安全留白率（30%+）、1.5 倍行距與 60-30-10 配色。
3. **`docs/SVG_SAFE_SUBSET.md`（語法沙盒）**：
   - 定義編譯器標籤白名單與絕對禁令（嚴禁 filter/mask，立體與光暈效果一律採多層物件疊加）。

---

## 🎨 標準工作流與目錄規範

```text
{專案根目錄}/
├── wireframes/
│   ├── wireframe_0.svg     ← [Step 1] 全域規格：色票、字體階層、元件樣式、整份大綱
│   ├── wireframe_1.svg     ← [Step 1] 第 1 頁佈局線框
│   └── wireframe_2.svg
├── slides/
│   ├── slide_1.svg         ← [Step 2] 第 1 頁正式設計稿 (SSOT)
│   └── slide_2.svg
├── user_images/            ← （選用）使用者提供的實際照片
└── outputs/
    ├── presentation.pptx   ← [Step 3] 100% 原生可編輯 PPTX
    └── audits/slide_1.png  ← 真實渲染品質審查截圖
```

- **編譯指令**：
  ```bash
  node engine.js --compile "<專案絕對路徑>"
  ```

---

## 🚫 核心禁令

1. **禁止使用 AI 點陣圖生成工具**：嚴禁使用 `generate_image`，所有圖示與幾何一律手寫向量 SVG。
2. **禁止使用未支援的 SVG 語法**：嚴禁 `<filter>`、`<mask>`、`<clipPath>`、`<pattern>`、`<foreignObject>`，確保 100% 原生可編輯轉換。
3. **禁止修改使用者素材**：`user_images/` 內的檔案只讀不寫。
