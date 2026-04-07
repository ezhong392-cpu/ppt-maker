---
name: ppt-master
description: "進階簡報大師 V11.3.0：物理座標代管引擎 (Objective Physical Mapping)。實作 DNA-Scanner 掃描清單與 192 DPI 物理對立，確保 PPTX 與網頁預覽 1:1 等效。"
license: MIT (Derived)
metadata:
  version: "11.3.0"
  category: productivity
  engine: "Organic Architecture: Playwright (Harvester) + PptxGenJS (Compiler)"
  visual_standard: "K-PUNK EDITORIAL / Physical Parity"
  l10n: "Traditional Chinese (Mandarin)"

---

# PPT Master (簡報大師 V11.3)

## 核心概述

PPT Master V11.3 採用「物理客觀對位」邏輯。系統不再依賴視覺寬容度，而是透過無頭瀏覽器 (Playwright) 進行 1:1 的座標收割。

## DNA-Scanner 掃描規範 (規律掃描)

在生成任何投影片之前，AI 必須自發執行以下「規律掃描」，以確保設計邏輯的客觀性：

### 1. 層級完整性 (Layer Integrity)
- **Layer 0 (Background)**: 必須存在且為所有其他物件的底座。
- **Layer 10-40 (Decorations)**: 裝飾層不得完全覆蓋文字區塊。
- **Layer 50+ (Text-Topmost)**: 所有的「內容文字」必須處於 50 層以上。

### 2. 空間規律 (Spatial Logic)
- **垂直間距**: 同類文字物件 (Paragraphs) 之間的垂直間距必須 >= 50px。
- **邊界保護**: 物件中心點必須位於 (0,0) 至 (1920, 1080) 的畫布緩衝區內。
- **文字渲染**: 標題字級必須 >= 40pt (53px)，副標題 >= 24pt (32px)。

### 3. 本地化守衛 (L10n Guard)
- **繁體中文指令**: 除非使用者明確要求，否則所有文字生成必須經過繁體中文校對流程。

## 物理代位協議 (Physical Mapping Protocol)

- **座標常量**: 
    - 基準 DPI: 192。
    - 換算公式: `PPT_Inch = Web_PX / 192`。
- **局部點陣化 (Snapshotting)**:
    - 凡包含 `filter: blur()`, `backdrop-filter`, `opacity < 1` 或 `mix-blend-mode` 的物件，Harvester 必須強制執行 **局部截圖** 並存至 `outputs/assets/snapshots/`。
- **客觀證明**: 
    - 每一次編譯必須產出 `mapping_report.json`，對齊每一個實體物件在 Web(px) 與 PPTX(Inch) 的精確位置。

## 內容優先流程 (Content-First Workflow)

為確保設計與內容精確對位，AI 必須嚴格執行以下階段：

### 1. 文本草案階段 (Text Draft Phase)
- **強制產出**: 在編寫任何 JS 投影片邏輯或 HTML 預覽之前，必須先產出 `presentation_content.md`。
- **內容要求**: 每一頁投影片必須標註：
    - 頁數與標題。
    - 核心文字內容 (Core Content)。
    - 視覺設計建議 (Visual Cues)。
- **審核機制**: 必須明確徵求使用者確認或修改。

### 2. 進度鎖定 (Approval Lock)
- 只有在使用者確認「文本 OK」後，方可進入「網頁生成」與「渲染器邏輯」開發。

### 3. 生成投影片 (Implementation)
- 根據經核准的 `presentation_content.md` 進行 `slides/*.js` 的代碼撰寫。

---

## 投影片開發模式 (V11.2 Organ System)

投影片應模組化為「器官」，使用 `Renderer` 提供的原子化組件：

```javascript
// 使用 V11.2 原子化 PRIMITIVES
renderer.rect({ x: 0, y: 0, w: 1920, h: 1080, color: "#121212", layer: 0 }); // 背景
renderer.text({ content: "標題內容", x: 100, y: 150, fontSize: 48, layer: 50 }); // 文字
```
