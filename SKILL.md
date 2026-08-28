---
name: ppt-maker
description: 簡報生成引擎，將 SVG 設計稿無損轉換為原生 PPTX
---

# PPT-Maker (V5.0.0)

這是一個基於 **「SVG-First Design + OOXML Native Compilation」** 理念打造的簡報生成引擎。

## 🎯 核心理念

1. **Senior Presentation Design 原則**：我們不僅僅是把字貼上畫布，更是要建立系統。我們信仰「大綱為王、精準座標治理、字體與色彩克制」。所有的排版與視覺決策必須基於邏輯與資訊傳遞，拒絕無意義的裝飾與模板味。
2. **設計草稿即為最終佈局**：所有視覺設計（包含文字排版、形狀、裝飾）都必須先在一張 $1920 \times 1080$ 的 SVG 畫布上完成。SVG 的座標系統（X, Y, W, H）就是最終 PPT 的排版依據。
3. **原生編輯權**：我們不將 SVG 當作死圖片貼入 PPT。引擎的任務是讀取 SVG 內的標籤（如 `<rect>`, `<text>`, `<path>`），並在 PPTX 的對應座標處建立一模一樣的 **OOXML 可編輯物件**。
4. **零降級妥協**：為了保證 100% 的無損轉換，SVG 設計階段受到嚴格的「PPT 安全規範」約束。無法轉換的語法（如濾鏡、複雜網格）將在編譯前被擋下，強制重構。

## 🚦 必須遵守的指揮官與指南

1. **`docs/COMMANDER.md`**：你 **必須** 閱讀並遵守。那裡定義了你與使用者互動的「四階段流程」以及必須遵守的「暫停點 (Milestones)」。
2. **`docs/DESIGN_MASTER_GUIDE.md`**：你 **必須** 閱讀並遵守。那裡定義了資深簡報設計師的底層邏輯（版面系統、呼吸空間、色彩與字體限制），是你在繪圖時不可違背的「設計法典」。
3. **`icon-engine/ICON_ENGINE.md`**：只要牽涉到「圖示 (Icon) 設計與生成」，你 **必須** 切換並嚴格遵守該模組定義的所有 Stage，包含事前產出 Roster 宣告表與設計計畫。

## 🎨 渲染與編譯路徑

本系統不再採用舊版的截圖或沙盒混合模式。整個系統只有單一、純淨的工作流：

**【設計層】SVG 繪製與迭代 (Single Source of Truth, SSOT)**
- AI 根據使用者需求，在 `assets/preview_slides/slide_{n}.svg` 目錄下生成與即時修改逐頁的 SVG 設計稿。
- 每次使用者提出修改，直接更新對應的 `slide_{n}.svg`，確保設計稿永遠代表最新確認狀態。

**【編譯層】原生向量直通編譯 (engine.js + NativeComConverter)**
- 當使用者確認 SVG 設計稿後，AI 呼叫 `node engine.js --compile {ProjectRoot}`。
- `engine.js` 以最新確認的 `slide_{n}.svg` 為唯一基準，調用 PowerPoint 官方向量核心 (`NativeComConverter`) 進行 100% 幾何與色彩保真轉換：
  - 100% 保留 SVG 內所有多層嵌套群組、複合圖示 (Icon)、文字框、色塊與漸層。
  - 自動微調文字框邊距 (Margin 設為 0) 與對齊，杜絕字體跑版。
  - 自動匯出真實渲染截圖至 `outputs/audits/` 供品質查核。

## 🚫 絕對禁令

1. **全面禁止 AI 圖像生成工具**：不允許使用 `generate_image` 或任何類似的工具。所有的圖案、圖示、裝飾，都必須由你手寫 SVG 程式碼來完成。
2. **禁止擅改資料夾結構**：必須嚴格遵循 `PROJECT_STRUCTURE.md`。
