# [05] 資料映射引擎 (Data Mapping Engines) - 核心運作邏輯

本層級是 `ppt-maker` 的「熱數據」核心，負責將高階設計參數轉換為低階的 OOXML 標籤。

## 1. 靜態映射 (Static Mapping)
- **檔案**：`static_mapping.json`
- **職責**：處理基本形狀、顏色、文字樣式與位置。
- **計算公式**：
  - **EMU 轉換**：`px * 9525` (預設 96 DPI)。
  - **文字大小**：`pt * 100`。
  - **色彩**：移除 Hex 井字號 (`#`)，封裝於 `<a:srgbClr>`。

## 2. 動態映射 (Dynamic Mapping)
- **檔案**：`dynamic_mapping.json`
- **職責**：處理動畫 (`p:timing`)、轉場 (`p:transition`) 與時間軸控制。
- 在投影片零件中，`p:cSld` 與可選的 `p:clrMapOvr` 後依序放 `p:transition`、`p:timing`。轉場如 `<p:transition advClick="0" advTm="3500"><p:push dir="l"/></p:transition>`。
- 時間樹以 tmRoot 包住 mainSeq。每次點擊開一組 p:par，開始條件為 delay="indefinite"。同時開始的效果放在同一階段；接續效果另開階段，延遲為前面階段的總毫秒數。mainSeq 使用 onNext 與 onPrev 接收放映操作。
- 每個效果的 p:cTn/@nodeType 指定 clickEffect、withEffect 或 afterEffect。時間節點 ID 在頁內唯一。p:spTgt/@spid 使用目標在最終投影片裡的 p:cNvPr/@id。
- 出現與消失用 p:set 設定 style.visibility。淡入先設 visible 再執行 p:animEffect（transition="in"、filter="fade"）；淡出使用 out，並在結束時設 hidden。presetClass 使用 entr 或 exit，presetID 使用 1（瞬間）或 10（淡化）。
- 以 PowerPoint TimeLine.MainSequence 核對目標、效果、開始方式與持續時間，放映時用 GetClickIndex 核對點擊步驟，並觀察定時換頁落點。

---

## 3. 冷熱分層開發模式 (Hot/Cold Layering)

| 類型 | 層級 | 特性 | 讀取時機 |
| :--- | :--- | :--- | :--- |
| **冷數據 (Cold)** | Layer 01-04 | 靜態 XML 結構、繼承規則 | 僅在初始化或除錯時讀取 |
| **熱數據 (Hot)** | Layer 05 | 屬性映射、數值計算、動畫預設 | **生成每一頁 PPT 時即時調用** |

> [!IMPORTANT]
> **AI 執行提示**：
> 當你調用 `PptxGenJS` 生成 PPT 時，必須優先參照 `static_mapping.json` 以確保 XML 標籤的 `attr` 名稱與結構 100% 正確，特別是 `sz` (Size) 與 `off` (Offset) 的單位換算。

## 進階動畫與 Morph 的封裝

| 功能 | 原生結構與對應方式 |
|---|---|
| 旋轉強調 | 效果節點設 `presetClass="emph" presetID="8"`。子節點 `p:animRot/@by` 為角度乘以 60000。行為屬性名稱為 `r`。 |
| 飛入／飛出 | `presetID="2"` 搭配 `entr`／`exit`。`presetSubtype` 使用上、右、下、左的位元值 1、2、4、8，對角取兩者之和。兩個 `p:anim` 使用 `additive="base"` 和線性 `p:tavLst` 作用於 `ppt_x`、`ppt_y`。飛入先設為可見，使用 `#ppt_*` 取原始尺寸及位置，並保留移動結果。飛出使用 `ppt_*` 取目前尺寸及位置，並於結束時設為隱藏。頁外端點為 0 減半寬／半高，或 1 加半寬／半高。 |
| 放大／縮小 | `presetClass="emph" presetID="6" presetSubtype="0"`。子節點為 `p:animScale`，`p:by/@x`、`@y` 同為百分比乘以 1000。行為節點設 `fill="hold"`。 |
| 自訂移動路徑 | `presetClass="path" presetID="0"`，以 `p:animMotion origin="layout" pathEditMode="relative"` 寫入 `M 0 0`、一至多段 `L` 或 `C`，最後接 `E`。 `C` 接兩個控制點與一個終點。行為屬性為 `ppt_x` 與 `ppt_y`。 |
| 逐段播放 | 每段以同一個 spid 搭配 `p:txEl/p:pRg` 指定段落。st 與 end 都是該段從零起算的索引。可見性和淡化行為都須使用相同的段落範圍。`p:bldLst/p:bldP build="p"` 與效果節點共用 grpId。 |
| 指定物件觸發 | 在 tmRoot 下建立獨立的 interactiveSeq。開始與下一步條件都使用 `evt="onClick"` 並指向按鈕的 spid。子效果則指向動畫物件的 spid。設 `restart="whenNotActive"` 與 `evtFilter="cancelBubble"`。 |
| 原生預設目錄 (`effect: "preset"`) 與專用原生物件效果 | 模板資料存放於 `utils/pptx/animation_presets.json`（由 `utils/pptx/extract_animation_presets.js` 離線自原生樣本抽取），`presets` 收錄 198 項一般物件預設，`specialPresets` 收錄 10 項專用原生物件預設：5 項 3D（`entr.60`、`emph.37`–`39`、`exit.60`，使用 `3d.*` 屬性）、2 項墨跡（`entr.63`／`inkReplay`、`exit.63`／`inkRewind`，使用 `drawProgress` 0→1 與 1→0）、3 項媒體控制（`mediacall.1`–`3`／`mediaPlay`、`mediaPause`、`mediaStop`，使用 `p:cmd` 的 `playFrom(0.0)`、`togglePause`、`stop`）。原生物件由 `utils/pptx/special_objects.js` 透過 `data-pptx-native="model3d|ink|audio|video"` 直接生成或從本機 PPTX 單物件匯入（`fromPptx`），並以 `utils/pptx/package_parts.js` 的 `createPartCopier` 複製零件、子關聯與 Content-Types。編譯與後處理雙層驗證目標物件型別，拒絕把專用效果套用到不相容目標；含音訊／影片的頁面自動輸出 `<p:audio>`／`<p:video>` `<p:cMediaNode>` 與原生點按媒體互動序列。 |
| Morph | 在目的頁用 `mc:AlternateContent` 包兩個轉場。Choice 宣告 p159 為 `http://schemas.microsoft.com/office/powerpoint/2015/09/main`，指定 `Requires="p159"`，內容為 `p:transition/p159:morph option="byObject"`。Fallback 放 `p:transition/p:fade`。相鄰兩頁的 `p:cNvPr/@name` 可使用相同的 `!!名稱` 強制配對。 |

### 預設目錄的物件相依與待補樣本

- **文字專用（`targetKind: "text"`，8 項）**：`emph.2`（Change Font）、`emph.3`（Change Font Color）、`emph.4`（Change Font Size）、`emph.5`（Change Font Style）、`emph.10`（Bold Flash）、`emph.15`（Bold Reveal）、`emph.18`（Brush On Underline）、`emph.31`（Style Emphasis），僅作用於字型／文字屬性，須搭配含文字的物件播放。
- **填滿／描邊專用（各 1 項）**：`emph.1`（Change Fill Color，`shapeFill`）、`emph.7`（Change Line Color，`shapeStroke`）。
- **逐字迭代（`iterate: "lt"`，17 項）**：`entr/exit` 的 `27/38/40/41/56` 與 `emph` 的 `15/16/18/20/28/34/36`，對文字物件逐字播放、無文字形狀則整件播放。
- **脈衝（Pulse）**：Windows PowerPoint 動畫庫產出的 `emph.26` 與 VBA 的 `msoAnimEffectFlashBulb`（75）樣本具有相同原生行為。樣本以 `p:animEffect filter="fade"` 的時間曲線結合 105% 的雙向 `p:animScale`。
- **已接入的專用原生物件與效果（10 項，待實機播放驗收）**：
  - **3D 模型（`model3d`，5 項）**：`entr.60`（3D 進入）、`emph.37`（3D 轉台）、`emph.38`（3D 擺動）、`emph.39`（3D 跳躍旋轉）、`exit.60`（3D 離開），搭配 `mc:AlternateContent` + `am3d:model3d`（`model/gltf.binary`）與 PNG 備援圖；需 PowerPoint 2019／Microsoft 365+。
  - **墨跡（`ink`，2 項）**：`entr.63`／`inkReplay`（`drawProgress` 0→1）與 `exit.63`／`inkRewind`（`drawProgress` 1→0），搭配 `mc:AlternateContent` + `p14:contentPart`（`application/inkml+xml`）與 PNG 備援圖；需 Microsoft 365／PowerPoint 2021+。
  - **音訊／影片（`audio`/`video`，3 項）**：`mediacall.1`／`mediaPlay`（`playFrom(0.0)`）、`mediacall.2`／`mediaPause`（`togglePause`）、`mediacall.3`／`mediaStop`（`stop`），搭配 `<p:pic>`（同時含 `audio`/`video` 與 `office/2007/relationships/media` 雙關聯）與 `<p:audio>`／`<p:video>` `<p:cMediaNode>`。
- **重跑樣本抽取**：執行 `node utils/pptx/extract_animation_presets.js --pptx <inventory.pptx> --json <inventory.json> --special-pptx <special-donors.pptx> --ink-pptx <ink-donor.pptx>` 可離線重建 `utils/pptx/animation_presets.json`。

PowerPoint 驗收時，主序列可檢查各效果的 Shape、Behaviors、Paragraph；指定按鈕則查 InteractiveSequences 中的 Timing.TriggerShape。放映時比較啟動前後的答案區，以及投影片是否仍停留在原頁。

功能簡報第 32–34 頁已在 Windows PowerPoint 16.0 放映驗證。第 32 頁的色塊起初隱藏，從左側入場後停在定位區，第二次觸發往右上離場並隱藏。第 33 頁的兩個方塊同時從 200 px 變為約 300 px 與 130 px。第 34 頁的圓點先沿三次貝茲曲線跨過障礙，再沿直線到達終點。PowerPoint 的 `EffectType` 將飛入與飛出均讀為 2，靠 `Exit` 區分，放大／縮小讀為 59，自訂移動路徑讀為 0。
