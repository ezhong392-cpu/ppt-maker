# PPTX 高階功能指南

SVG 仍是每頁的靜態設計稿。PPTX 可以額外保存可編輯資料、物件關係、放映行為和整份簡報的結構。確認大綱時就釐清使用情境，例如「下週要直接在 PowerPoint 更新資料」需要原生圖表，「聽眾可以自己點選章節」需要放映導覽。確認 SVG 完稿時，將這些需求連同靜態畫面一起列出。

## 規格與現況

- **ECMA-376 Part 1** 定義 PresentationML、DrawingML 等標記。**Part 2** 定義套件零件、內容類型及關聯。**Part 3** 定義標記相容與擴充，例如 `mc:Ignorable`、`mc:AlternateContent`。**Part 4** 定義 Transitional 遷移特性。檢查範例時先確認它用的命名空間和 Strict／Transitional 格式。 [ECMA-376](https://ecma-international.org/publications-and-standards/standards/ecma-376/)
- **Microsoft Office 擴充**涵蓋 Morph、Zoom、簡報章節、現代留言、ChartEx 等。查對應規格與目標客戶端版本，依功能選擇相容標記和降級行為。 [MS-PPTX](https://learn.microsoft.com/openspecs/office_standards/ms-pptx/) · [MS-ODRAWXML](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-odrawxml/)
- **目前的 `--compile`** 讀取 `slides/slide_*.svg`，透過 PptxGenJS 建立文字、圖片、形狀、表格與基本資料圖表，再補入自訂幾何、漸層與原生群組等 DrawingML。原生柱狀圖與折線圖會帶入各自的內嵌工作簿。`master.json` 可建立母片與具名版面，或從 16:9 既有範本匯入一套母片及其版面。`show.json` 可加入互動導覽、章節、隱藏頁、自訂放映、動畫與轉場。 [SVG Safe Subset](SVG_SAFE_SUBSET.md) · [OOXML 技術資料庫](dev/ooxml_db/INDEX.md)

下表以 **已接入** 標示目前可用的功能。**第一批／第二批／依需求** 是其餘功能的建議接入順序。每列可獨立規劃與驗收。同一列若同時提到 ECMA-376 和 Microsoft 擴充，可先做標準功能，再驗證擴充。

## 原生動畫與轉場

在專案根目錄的 `show.json` 加入下列欄位。若 `slide_2.svg` 含有 `id="answer"` 的文字與 `id="dot"` 的圓形，第一次點擊會讓兩者一起出現，第二次點擊會收起答案。

```json
{
  "animations": {
    "slide_2": [
      {"target":"answer", "effect":"fadeIn", "durationMs":800},
      {"target":"dot", "effect":"appear", "start":"withPrevious"},
      {"target":"answer", "effect":"fadeOut", "start":"click"}
    ]
  },
  "transitions": {
    "slide_2": {"type":"fade"},
    "slide_3": {"type":"push", "direction":"l", "speed":"slow", "advanceMs":3500, "onClick":false},
    "slide_4": {"type":"wipe", "direction":"u"}
  }
}
```

- 動畫依陣列順序播放。`target` 指向同頁具唯一 SVG ID 的可編譯物件。`appear`、`disappear` 預設 1 毫秒，`fadeIn`、`fadeOut` 預設 500 毫秒。`durationMs` 可指定正整數毫秒。
- `start` 預設為 `click`。同時播放用 `withPrevious`，等前一組全部結束用 `afterPrevious`。若首項使用後兩者，進入頁面就啟動。
- 轉場設在**即將進入的頁面**。推移與擦除支援 `l/r/u/d` 四個方向，預設向左。`speed` 可設 `slow/med/fast`，預設中速。
- `advanceMs` 決定**這一頁**多久後換出。放映時啟用「使用排練計時」。預設也可點擊換頁，設 `onClick:false` 可只依計時換頁。
- 編譯後在 PowerPoint 的「動畫窗格」調整物件效果，在「轉場」調整頁面效果與時間。[OOXML 動畫與轉場映射](dev/ooxml_db/05_Data_Mapping_Nodes/mapping_logic_guide.md)

### PowerPoint 效果接入盤點

下表涵蓋舊版具名效果、已接入的 198 個一般物件原生預設（`effect: "preset"`）與 10 個專用原生物件效果（3D、墨跡、媒體控制）。PowerPoint 的完整效果清單另見 [Microsoft 動畫效果列舉](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.msoanimeffect)。

| 類別 | 已接入 `--compile` | 物件限制／版本條件 | 實機驗收狀態 |
|---|---|---|---|
| 進入 | 舊版 `appear`、`fadeIn`、`flyIn`；一般 `preset` 52 項（`entr.1`–`entr.58`）；專用 `entr.60`（3D 進入）、`entr.63`／`inkReplay`（墨跡重播） | 5 項一般預設含逐字迭代；`entr.60` 僅限 `model3d`（PowerPoint 2019／Microsoft 365+）；`entr.63`／`inkReplay` 僅限 `ink`（Microsoft 365／PowerPoint 2021+） | 一般預設已驗收；3D 與墨跡已完成編譯與 XML／關聯檢查，待本機 PowerPoint 實機放映驗收 |
| 強調 | 舊版 `spin`、`growShrink`；一般 `preset` 30 項（`emph.1`–`emph.36`）；專用 `emph.37`–`emph.39`（3D 轉台／擺動／跳躍旋轉） | 8 項文字專用、1 項填滿專用、1 項描邊專用、7 項逐字迭代、4 項 `indefinite`；`emph.37`–`39` 僅限 `model3d`（PowerPoint 2019／Microsoft 365+） | 一般預設已驗收；3D 強調已完成編譯與 XML 檢查，待本機 PowerPoint 實機放映驗收 |
| 結束 | 舊版 `disappear`、`fadeOut`、`flyOut`；一般 `preset` 52 項（`exit.1`–`exit.58`）；專用 `exit.60`（3D 離開）、`exit.63`／`inkRewind`（墨跡倒帶） | 5 項一般預設含逐字迭代；`exit.60` 僅限 `model3d`；`exit.63`／`inkRewind` 僅限 `ink`（Microsoft 365／PowerPoint 2021+） | 一般預設已驗收；3D 與墨跡已完成編譯與 XML／關聯檢查，待本機 PowerPoint 實機放映驗收 |
| 移動路徑 | 自訂直線／折線／三次貝茲曲線 `motionPath`；`preset` 目錄 64 條具名路徑（`path.1`–`path.64`） | 一般物件皆可用 | 已於 Windows PowerPoint 放映驗收代表項目並核對全量時間軸 |
| 媒體控制 | `mediaPlay`（`mediacall.1`）、`mediaPause`（`mediacall.2`）、`mediaStop`（`mediacall.3`） | 僅限 `audio`／`video` 原生物件，須搭配 `<p:audio>`／`<p:video>` 媒體節點（PowerPoint 2010+ 支援內嵌媒體，MP4 編碼依系統轉碼器而異） | 已完成編譯、媒體零件／雙關聯與觸發檢查，待本機 PowerPoint 實機影音驗收 |

### 原生 3D 模型、墨跡、音訊與影片物件（`data-pptx-native`）

編譯器支援透過頂層 `<g id="..." data-pptx-native="model3d|ink|audio|video">` 搭配直接子元素 `<metadata>` JSON 放入真正的 PowerPoint 原生物件（不以普通 SVG 幾何仿製）。群組內的 SVG 圖元僅供瀏覽器預覽，編譯時會整塊替換為對應的原生 OOXML 結構、套件零件、備援圖與關聯。

支援兩種來源模式（擇一）：

1. **直接素材模式**：
   - `model3d`：`{"box":[x,y,w,h], "src":"assets/model.glb", "poster":"assets/preview.png"}`（`poster` 選填，省略時自動產生 PNG 備援圖）。
   - `ink`：`{"box":[x,y,w,h], "strokes":[{"color":"#004F8B","widthMm":1.4,"points":[[0.05,0.7],[0.5,0.2],[0.95,0.6]]}]}` 或 `{"box":[...], "inkml":"assets/ink1.xml"}`（自動建立 `application/inkml+xml` 零件、`p14:contentPart` 與 PNG 備援圖）。
   - `audio`：`{"box":[x,y,w,h], "src":"assets/clip.wav", "volume":80}`（支援 `.wav`／`.mp3`／`.m4a`，WAV 自動解析毫秒時長）。
   - `video`：`{"box":[x,y,w,h], "src":"assets/clip.mp4", "volume":80}`（支援 `.mp4`／`.mov`／`.wmv`，MP4 自動解析 `mvhd` 毫秒時長）。
2. **本機 PPTX 單物件匯入模式（`fromPptx`）**：
   - 適用於保留 PowerPoint 實機建立的複雜 3D 相機／燈光、手寫墨跡 InkML 或媒體封面圖：
   - `{"box":[x,y,w,h], "fromPptx":{"path":"assets/special-donors.pptx", "slide":1, "object":"donor-model"}}`（`slide` 從 1 起算預設 `1`；`object` 省略時自動選取該頁唯一符合 `data-pptx-native` 型別的物件）。
   - 編譯器會驗證來源物件型別、複製所有引用零件與子關聯、重寫 `r:id`/`r:embed`/`r:link`、配置頁內唯一 `spid`（`mc:Choice` 與 `mc:Fallback` 共用同一 ID 與名稱）並套用 SVG `box` 座標。

```json
{
  "animations": {
    "slide_65": [
      {"target":"demo-model3d", "effect":"preset", "preset":"entr.60", "durationMs":1400},
      {"target":"demo-model3d", "effect":"preset", "preset":"emph.37", "durationMs":2000},
      {"target":"demo-model3d", "effect":"preset", "preset":"emph.38", "durationMs":1800},
      {"target":"demo-model3d", "effect":"preset", "preset":"emph.39", "durationMs":1800},
      {"target":"demo-model3d", "effect":"preset", "preset":"exit.60", "durationMs":1400}
    ],
    "slide_66": [
      {"target":"demo-ink", "effect":"inkReplay", "durationMs":2000},
      {"target":"demo-ink", "effect":"inkRewind", "durationMs":2000}
    ],
    "slide_67": [
      {"target":"demo-audio", "effect":"mediaPlay", "trigger":"audio-play"},
      {"target":"demo-audio", "effect":"mediaPause", "trigger":"audio-pause"},
      {"target":"demo-audio", "effect":"mediaStop", "trigger":"audio-stop"}
    ]
  }
}
```

- **嚴格目標防呆**：3D 預設（`entr.60`、`emph.37`–`39`、`exit.60`）套用到非 `model3d`、墨跡效果（`inkReplay`/`inkRewind`/`entr.63`/`exit.63`）套用到非 `ink`、媒體控制（`mediaPlay`/`mediaPause`/`mediaStop`/`mediacall.1`–`3`）套用到非 `audio`/`video` 時，編譯器皆會明確報錯拒絕。
- **已知版本限制**：
  - 原生 3D 模型與 3D 動畫（`am3d:model3d`、`3d.*`）需 Microsoft 365 或 PowerPoint 2019 以上版本；舊版會透過 `mc:Fallback` 顯示靜態備援圖。
  - 墨跡重播／倒帶（`presetID="63"`、`drawProgress`）需 Microsoft 365 或 PowerPoint 2021 以上版本；舊版僅顯示 `mc:Fallback` 備援圖，不播放筆跡動畫。
  - 內嵌音訊／影片需桌面版 PowerPoint 2010+，且實際影音播放取決於作業系統解碼器（MP4 建議 H.264/AAC、WAV 建議 PCM）。
  - 僅通過 `--compile` 與 XML／關聯檢查不代表已驗證實機渲染或有聲播放，交付前仍須在 Windows 桌面版 PowerPoint 實機操作驗收。

### 原生預設動畫目錄（`effect: "preset"`）

若要直接套用 PowerPoint 原生動畫預設，在 `show.json` 使用 `"effect": "preset"` 搭配 `"preset": "<類別>.<presetID>"`（類別接受 `entr`、`emph`、`exit`、`path`）。所有舊版 `effect`、`start`、`durationMs`、`trigger` 與 `byParagraph` 維持完全相容。

```json
{
  "animations": {
    "slide_35": [
      {"target":"card", "effect":"preset", "preset":"entr.22", "start":"click", "durationMs":500},
      {"target":"headline", "effect":"preset", "preset":"emph.3", "start":"afterPrevious", "durationMs":800},
      {"target":"dot", "effect":"preset", "preset":"path.1", "start":"withPrevious", "durationMs":1600},
      {"target":"card", "effect":"preset", "preset":"exit.23", "start":"click", "durationMs":500}
    ]
  }
}
```

- **可用目錄**：一般物件預設共 198 項（52 進入、30 強調、52 結束、64 路徑），專用原生物件預設共 10 項（5 項 3D、2 項墨跡、3 項媒體控制），完整對照表見 `utils/pptx/animation_presets.json`。
- **時間與啟動方式**：省略 `durationMs` 時採用該預設的原生預設時間（`mediaPlay`／`mediacall.1` 會優先採用實際音訊／影片解析出的毫秒時長）；指定正整數毫秒會依比例重寫內部各階段 `dur` 與 `delay`，結束類的隱藏切換會對齊 `durationMs - 1`。4 項 `indefinite` 樣式設定（`emph.2`、`emph.5`、`emph.9`、`emph.15`）保留原生 `dur="indefinite"`，以免改為有限時間後效果還原。可搭配 `start`（`click`、`withPrevious`、`afterPrevious`）與 `trigger`。
- **物件與互斥限制**：
  - `effect: "preset"` 與專用具名效果（`inkReplay`、`inkRewind`、`mediaPlay`、`mediaPause`、`mediaStop`）不可混用舊版參數（`direction`、`degrees`、`scalePercent`、`points`、`segments`、`byParagraph`）。
  - 5 項 3D 專用預設（`entr.60`、`emph.37`、`emph.38`、`emph.39`、`exit.60`）僅可套用於 `data-pptx-native="model3d"`；墨跡重播／倒帶（`entr.63`／`exit.63`、`inkReplay`／`inkRewind`）僅可套用於 `data-pptx-native="ink"`；媒體控制（`mediacall.1`–`3`、`mediaPlay`／`mediaPause`／`mediaStop`）僅可套用於 `data-pptx-native="audio"` 或 `"video"`。套用於一般 SVG 物件時編譯器會明確拒絕。
  - 8 項文字專用效果（`emph.2`、`emph.3`、`emph.4`、`emph.5`、`emph.10`、`emph.15`、`emph.18`、`emph.31`）須指向含文字的 `<text>` 物件才有視覺變化；`emph.1` 作用於填滿、`emph.7` 作用於描邊。
  - 動畫庫的脈衝（Pulse）使用 `emph.26`，VBA 對應名稱為 `msoAnimEffectFlashBulb`。

### 飛入、飛出、放大／縮小與曲線路徑

在 SVG 為原生物件加上 `id="marker"`、`id="badge"` 或 `id="dot"`，再於 `show.json` 指定同頁目標。

```json
{
  "animations": {
    "slide_32": [
      {"target":"marker","effect":"flyIn","direction":"left","durationMs":900},
      {"target":"marker","effect":"flyOut","direction":"topRight","durationMs":900}
    ],
    "slide_33": [{"target":"badge","effect":"growShrink","scalePercent":65}],
    "slide_34": [
      {"target":"dot","effect":"motionPath","segments":[["C",0.12,-0.40,0.34,-0.40,0.46,0],["L",0.65,0]],"durationMs":2400}
    ]
  }
}
```

- **飛入／飛出**的 `direction` 分別是來源與離開的邊。可用 `top`、`right`、`bottom`、`left`、`topRight`、`bottomRight`、`topLeft`、`bottomLeft`。預設從下方飛入或往下飛出，時間為 500 毫秒。
- **放大／縮小**以物件中心為基準等比例改變大小，動畫完成後保留結果。用 `scalePercent` 指定原尺寸的百分比，接受 1 到 1000。預設為 150%，時間為 2000 毫秒。
- **自訂路徑**可擇一填寫 `points` 或 `segments`。路徑從物件原位開始。`["L",x,y]` 指定直線終點，`["C",x1,y1,x2,y2,x,y]` 依序指定兩個控制點和終點。所有座標都是相對同一原點的頁寬／頁高比例，正值向右或向下。

### 旋轉、路徑、段落與物件觸發

以下欄位沿用專案根目錄的 `show.json`。每個 `target` 和 `trigger` 都是同頁 SVG 的物件 ID。

```json
{
  "animations": {
    "slide_27": [
      {"target":"needle","effect":"spin","degrees":90,"durationMs":850},
      {"target":"dot","effect":"motionPath","points":[[0.23,0],[0.23,-0.16]],"durationMs":1100}
    ],
    "slide_28": [{"target":"steps","effect":"appear","byParagraph":true}],
    "slide_29": [{"target":"answer","effect":"fadeIn","trigger":"button"}]
  },
  "transitions": {"slide_31":{"type":"morph","speed":"slow"}}
}
```

- **旋轉強調**以物件中心為軸，正角度順時針，預設一圈。自訂折線路徑從原位開始，每個點都是相對起點的位移，單位是頁寬和頁高的比例。範例先向右走 23% 頁寬，再向上走 16% 頁高。
- **逐段播放**可用出現、消失、淡入或淡出。把同一種文字樣式的各段放在同一個 `<text data-pptx-paragraphs="">`，每段一個純文字 `<tspan>`。SVG 的座標控制預覽；PowerPoint 使用可編輯段落排版。第一段沿用 `start`，其後每按一下播放一段。
- **指定物件觸發**時，替按鈕和答案使用各自的 ID，將 `trigger` 指向按鈕。相同按鈕綁定的效果會一起啟動。放映時可點按按鈕，或用 Tab 選取後按 Enter。
- **物件 Morph**設在後一頁。在相鄰兩頁要配對的圖形上使用相同、以 `!!` 開頭的 ID，例如 `id="!!sample"`。後一頁改變位置或大小即可。相容性分支提供淡化。

```xml
<text id="steps" data-pptx-paragraphs="" font-size="64" fill="#007E75">
  <tspan x="240" y="480">觀察現況</tspan>
  <tspan x="240" y="580">提出假設</tspan>
  <tspan x="240" y="680">驗證結果</tspan>
</text>
```

## 講者備忘稿

在大綱階段確認講稿的用途與詳略。畫面定稿時，將逐頁講稿另存為 UTF-8 純文字，與投影片使用相同檔名。每頁都可以有自己的講稿。缺少講稿檔或內容只有空白時，該頁的備忘稿會是空的。若投影片檔名跳號或改名，請使用該 SVG 實際的檔名配對，例如 `slide_8.svg` 對應 `slide_8.txt`。

```text
project/
├── slides/
│   ├── slide_1.svg
│   └── slide_2.svg
└── notes/
    ├── slide_1.txt
    └── slide_2.txt
```

例如，`notes/slide_2.txt` 可以直接寫成兩段講稿。

```text
先請大家看第二頁的流程圖，從左側的收件步驟開始。

指到交接點時停一下，請聽眾說說自己遇過的例外情況。
```

每一行會保留在備忘稿中，空行可用來分段。請直接輸入講稿文字，Markdown 標記會保留為文字。

```bash
node engine.js --compile "<專案絕對路徑>"
```

開啟 `outputs/presentation.pptx`，在 PowerPoint 編輯畫面點底部的「備忘稿」，逐頁核對講稿與段落。放映時可在簡報者檢視讀取講稿。SVG 預覽和給觀眾看的投影片畫面只呈現投影片內容。若在 PowerPoint 裡改了備忘稿，下次編譯前請把修改同步回對應的文字檔。 [PresentationML 備忘稿](https://learn.microsoft.com/en-us/office/open-xml/presentation/working-with-notes-slides)

## 物件識別與原生連接線

給要在 PowerPoint 中辨識的形狀、文字、圖片或線條一個穩定的 SVG `id`。編譯器會將可編譯元素的 `id` 寫為 PowerPoint「選取窗格」中的物件名稱。每頁使用唯一的名稱，例如 `intake`、`review`。編譯時會重新解析連接線所指向的物件，調整 SVG 元素順序後仍可依 ID 配對。

需要線端跟著圖形移動時，把線畫成頂層 `<line>`，並同時指定 `data-pptx-from` 和 `data-pptx-to`。兩個值都使用 `物件ID:方位`。方位可用 `top`、`left`、`bottom`、`right`，對應圖形四邊的中央。把 SVG 的 `(x1, y1)` 和 `(x2, y2)` 畫到指定連接點，預覽就會顯示同樣的走線。

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <line id="intake-to-review" x1="540" y1="440" x2="820" y2="440"
        stroke="#42745C" stroke-width="8"
        data-pptx-from="intake:right" data-pptx-to="review:left"/>
  <rect id="intake" x="220" y="360" width="320" height="160" rx="24" fill="#214E42"/>
  <ellipse id="review" cx="980" cy="440" rx="160" ry="80" fill="#CBE9D5"/>
</svg>
```

- 目前支援原生直線，端點可連到同一頁未旋轉的頂層 `<rect>`、`<circle>`、`<ellipse>`。連接線本身使用實色描邊。未加兩個連接屬性的普通 `<line>` 沿用原本的靜態向量轉換。
- 要箭頭就在連接線加 `marker-end="url(#箭頭ID)"`（雙向再加 `marker-start`），編譯後是 PowerPoint 原生箭頭。`<marker>` 的寫法見 `docs/SVG_SAFE_SUBSET.md`。
- 若節點有文字標籤，標籤是可獨立編輯的物件。要一起移動就同時選取圖形與文字。
- 執行 `node engine.js --compile "<專案絕對路徑>"`。在 PowerPoint 開啟選取窗格，選取 `intake` 或 `review` 後拖動，確認兩端仍貼在各自圖形上。編譯器遇到找不到物件、重複的端點 ID 或線端未對齊時，會指出要修正的連接線。

規格與操作參考 [PresentationML 連接線](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.presentation.connectionshape?view=openxml-3.0.1) · [DrawingML 自訂幾何與連接點](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.drawing.customgeometry?view=openxml-3.0.1) · [PowerPoint ConnectorFormat](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.connectorformat)

## 原生表格與可編輯資料的圖表

在可見版面放一個具有唯一 `id` 的頂層 `<g>`，以 `data-pptx-native` 指定類型，並加入一個直接子元素 `<metadata>`，其內容為 JSON。群組在 SVG 瀏覽器中顯示其中的預覽圖元。編譯時會在同一圖層位置放入一個 PowerPoint 原生物件，預覽圖元只用於設計稿。依同一組資料更新預覽圖元與 JSON，並在成品確認版面。

共同欄位 `box` 使用 SVG 座標 `[x, y, width, height]`，須位於投影片內。`fontSize` 可省略，單位是 PowerPoint 的 pt。使用未套用 `transform` 的群組，並以 XML 實體寫入 JSON 字串中的 `&` 和 `<`，例如 `A &amp; B`。

### 表格範例

使用 `data-pptx-native="table"`。`rows` 的每列欄數相同，內容可為字串、有限數值或 `null`（空白）。第一列採標題樣式，數字靠右。`columnWidths` 選填，相對權重 `[2, 1]` 代表首欄占三分之二。內容過長時請把表格畫大或精簡內容。

```svg
<g id="intake-table" data-pptx-native="table">
  <metadata>{"box":[120,320,600,160],"fontSize":20,"columnWidths":[2,1],
    "rows":[["月份","受理件數"],["一月",32]]}</metadata>
  <rect x="120" y="320" width="600" height="80" fill="#142E2A"/>
  <rect x="120" y="400" width="600" height="80" fill="#F4F8F1"/>
  <text x="146" y="373" font-size="40" fill="#FFFFFF">月份</text>
  <text x="546" y="373" font-size="40" fill="#FFFFFF">受理件數</text>
  <text x="146" y="453" font-size="40" fill="#142E2A">一月</text>
  <text x="694" y="453" font-size="40" text-anchor="end" fill="#142E2A">32</text>
</g>
```

### 圖表範例

使用 `data-pptx-native="column"` 建立柱狀圖，或改成 `line` 建立折線圖。各 `series` 有名稱 `name` 及 `values`，且數值數量須和 `categories` 相同。多組資料會有圖例。圖表載入自己的 Excel 工作簿，PowerPoint 會依圖表設定自動配置座標軸和標籤。

```svg
<g id="intake-chart" data-pptx-native="column">
  <metadata>{"box":[800,320,700,400],"categories":["一月","二月"],
    "series":[{"name":"受理件數","values":[32,45]}]}</metadata>
  <line x1="860" y1="640" x2="1460" y2="640" stroke="#C8D9CB" stroke-width="2"/>
  <rect x="955" y="448" width="110" height="192" fill="#42745C"/>
  <rect x="1255" y="370" width="110" height="270" fill="#42745C"/>
  <text x="1010" y="682" font-size="32" text-anchor="middle" fill="#142E2A">一月</text>
  <text x="1310" y="682" font-size="32" text-anchor="middle" fill="#142E2A">二月</text>
</g>
```

表格與圖表預設用綠色系。要配合簡報色票時，在 JSON 加選填的 `colors`，每個欄位都可省略：`text`（文字與座標軸標籤）、`header`（表格標題列底色）、`headerText`（標題列文字）、`rows`（表格內容列輪替底色陣列）、`border`（框線與圖表格線）、`series`（圖表各組資料的顏色陣列）。色碼用 6 位 Hex，例如：

```json
"colors": {"text":"#1F2933", "header":"#1F2933", "headerText":"#F2EBDD", "rows":["#F2EBDD","#E9E1D1"], "border":"#C9BFAE", "series":["#B8432F"]}
```

執行 `node engine.js --compile "<專案絕對路徑>"`。在 PowerPoint 點一下表格儲存格即可修改，或從表格版面配置插入列。圖表可右鍵選「編輯資料」，修改內嵌工作簿中的數值後確認圖表同步更新。重新編譯前，將 PowerPoint 中的修改同步回 SVG 的 JSON 與預覽圖元。 [PptxGenJS 表格 API](https://gitbrent.github.io/PptxGenJS/docs/api-tables/) · [PptxGenJS 圖表 API](https://gitbrent.github.io/PptxGenJS/docs/api-charts/)

## 原生物件與資料編輯

| 功能 | OOXML 入口 | 接入順序 | PowerPoint 驗收 |
| --- | --- | --- | --- |
| 語意化物件名稱與穩定識別 | `p:cNvPr` 的 `name` 與頁內 `id` | 已接入 | 選取窗格辨識節點。調整 SVG 元素順序再編譯，連接線仍指向對應物件 |
| 自動跟隨的連接線 | `p:cxnSp`、`a:stCxn`、`a:endCxn`、`a:cxnLst`、`a:headEnd`／`a:tailEnd` | 已接入直線與箭頭 | 拖動兩端節點，線端保持連接，箭頭可在「格式化圖案」改樣式。肘形與曲線可再擴充 |
| 原生表格與表格樣式 | `p:graphicFrame`、`a:tbl`、Table Styles part | 已接入基本表格 | 編輯儲存格或插入列，儲存後重開核對。合併儲存格及主題樣式可再擴充 |
| 可更新資料的標準圖表 | `c:chartSpace`、系列與資料快取、`c:externalData` 與內嵌工作簿 | 已接入柱狀圖、折線圖 | 在「編輯資料」改一筆值，重開後核對圖表與工作簿。其他圖型及次座標軸可再擴充 |
| ChartEx 新式圖表 | Office ChartEx part、`cx:chart` | 第二批 | 分別驗證瀑布圖、直方圖、箱形圖、樹狀圖、旭日圖的資料編輯及低版本呈現 |
| SmartArt | DrawingML Diagram Data、Layout、Colors、Style parts，以及 Office 圖形快取（依範例確認） | 依需求 | 由文字窗格增刪節點，圖形重新排版，儲存重開仍可編輯 |
| 可調整的預設形狀與文字效果 | `a:prstGeom`、`a:avLst`、`a:prstTxWarp`、`a:effectLst`、`a:scene3d`、`a:sp3d` | 第二批 | 驗證形狀調整控點、WordArt、陰影、發光、反射或斜角，並逐頁比對 SVG |
| 圖片重新裁切與格式 | `p:pic`、`p:blipFill`、`a:srcRect`、圖片幾何及效果 | 第二批 | 用「裁剪」重新取景，原圖範圍仍可取回。驗證形狀裁切、邊框等外觀 |
| 匯入 SVG 向量圖片 | Office `asvg:svgBlip`、SVG media part 與備援圖 | 依需求 | 縮放後保持清晰，低版本顯示備援圖。編輯粒度為圖片物件 |
| 進階文字排版 | `a:bodyPr`、`a:pPr`、`a:rPr`、`a:fld` 等 | 第二批 | 驗證段落與多層項目符號、行距、定位點、分欄、直排、自動縮字和欄位更新 |
| 可編輯公式 | Office 公式擴充與 Office Math（OMML） | 依需求 | 選取公式後可修改分數、矩陣或上下標，另驗證相容畫面 |

結構參考 [PresentationML 文件結構](https://learn.microsoft.com/en-us/office/open-xml/presentation/structure-of-a-presentationml-document) · [連接線](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.presentation.connectionshape?view=openxml-3.0.1) · [ChartEx 資料](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-odrawxml/8a963284-245d-4c2a-935d-cc6aef448b09) · [SVG 擴充](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-odrawxml/2451f45e-5d77-4661-86d1-0a017fced779)

## 投影片母片與具名版面

在專案根目錄新增 UTF-8 的 `master.json`。使用 `layouts` 定義具名版面，`slides` 依 SVG 檔名配對（不含 `.svg`）。未指定版面的頁面沿用原編譯方式。

```json
{
  "logo": { "path": "user_images/logo.png", "box": [1668, 104, 112, 112], "alt": "品牌 Logo" },
  "footer": {
    "date": { "box": [136, 970, 440, 58], "text": "2026-12-02" },
    "text": { "box": [620, 970, 680, 58], "text": "簡報名稱", "align": "center" },
    "number": { "box": [1560, 970, 220, 58], "align": "right" }
  },
  "layouts": {
    "cover": { "name": "品牌封面", "type": "cover", "title": { "box": [136, 402, 1470, 142], "fontSize": 52 } },
    "content": {
      "name": "品牌內容頁",
      "type": "content",
      "title": { "box": [136, 126, 1460, 124], "fontSize": 40 },
      "body": { "box": [136, 260, 1520, 98], "fontSize": 22 },
      "footers": ["date", "text", "number"]
    }
  },
  "slides": { "slide_1": "cover", "slide_2": "content" }
}
```

- `box` 是 1920×1080 設計座標的 `[x, y, width, height]`。`title` 必填，`body` 可省略。文字設定可加 `fontSize`（pt）、`color`（六位十六進位）、`bold` 和 `align`（`left`、`center`、`right`）。
- `logo` 選填。使用專案內的 PNG 或 JPEG，維持原圖比例設定 `box`。同一張圖片存在投影片母片上，套用自訂版面的頁面會繼承它。
- `decorations` 選填。可在根層及個別 `layouts` 中各定義一組可編輯的矩形圖形。每項寫法為 `{"name":"共用頂線","box":[0,0,1920,8],"fill":"142E2A"}`，也可加 `"opacity":0.4`。根層圖形由所有自訂版面繼承。版面圖形只出現在套用該版面的頁面。各陣列按順序由後往前疊放，適合做區塊底色、色帶、格線等。SVG 可用 `data-pptx-master-preview` 畫出同樣的預覽。
- `footer` 選填。日期顯示輸入的固定文字，日期與頁尾文字可在 PowerPoint 修改，頁碼採簡報中的實際順序。各版面只顯示 `footers` 列出的欄位。省略或填空陣列的版面會隱藏全部三個欄位。

下面是 `slide_2.svg` 中的標記範例。每個角色用一個頂層 `<text>`。編譯時以母片版面設定位置與樣式，SVG 的座標與大小用來核對預覽。Logo、日期、頁尾及頁碼的 SVG 預覽圖元可標記 `data-pptx-master-preview=""`，PowerPoint 端會顯示原生母片與欄位。保留 Logo 所在的空間，避免整頁不透明的 SVG 矩形蓋住母片圖形。

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <image data-pptx-master-preview="" x="1668" y="104" width="112" height="112" href="../user_images/logo.png"/>
  <text data-pptx-placeholder="title" x="136" y="218" font-size="80" font-weight="bold" fill="#142E2A">本月進度</text>
  <text data-pptx-placeholder="body" x="136" y="328" font-size="44" fill="#142E2A">說明本月已完成的工作。</text>
  <g data-pptx-master-preview="" fill="#142E2A" font-size="28">
    <text x="136" y="1010">2026-12-02</text>
    <text x="960" y="1010" text-anchor="middle">簡報名稱</text>
    <text x="1780" y="1010" text-anchor="end">2</text>
  </g>
</svg>
```

用原本的 `--compile` 產出 PPTX。在 PowerPoint 的「檢視 → 投影片母片」移動或更換 Logo，回到編輯畫面核對兩種版面。從「新增投影片」選擇具名版面，並在「插入 → 頁首及頁尾」檢查三個欄位。插頁後核對自動頁碼，再移動標題或內文，按「重設」核對是否回到版面位置。 [母片與頁尾設定](https://support.microsoft.com/en-us/powerpoint/training/customize-a-slide-master) · [預留位置](https://support.microsoft.com/en-us/powerpoint/add-edit-or-remove-a-placeholder-on-a-slide-layout)

## 主題色綁定

在同一個 `master.json` 補上 `theme`。例如，以下設定把深綠正文、綠色主色及薄荷色強調色帶入 PowerPoint 的主題色票。

```json
{
  "theme": {
    "name": "品牌配色",
    "colors": {
      "dk1": "142E2A",
      "accent1": "42745C",
      "accent2": "9DDBB8"
    }
  }
}
```

- `colors` 支援 `dk1`、`lt1`、`dk2`、`lt2`、`accent1` 到 `accent6`、`hlink`、`folHlink`。可只填有用到的色槽。
- SVG 預覽和 `master.json` 的裝飾、文字等設定照常使用初始色碼，例如 `fill="#9DDBB8"`。編譯時，母片、版面及所有投影片中與色票**完全相符的色碼**，會改為參照對應色槽。範圍涵蓋向量填色、描邊、文字、表格、圖表及漸層停駐點。透明度照原設定。
- 若只想綁定部分色槽，可加 `"bind": ["accent1", "accent2"]`。同一色碼若同時設定給兩個色槽，從 `bind` 選其中一個。其餘色碼和 PNG／JPEG 圖片維持固定顏色。

編譯完成後，在 PowerPoint 的「檢視 → 投影片母片 → 色彩」換色票。驗收時選一個強調色，分別查看共用母片色帶、版面裝飾和頁面物件是否更新。也可單獨改其中一個色槽，確認只有綁定該槽的物件變色。換色結果保存在 PPTX，若要以新色票重新編譯，請同步更新 `theme.colors` 和 SVG／母片中對應的初始色碼。 [PowerPoint 自訂主題色](https://support.microsoft.com/en-us/powerpoint/create-your-own-theme-in-powerpoint)

## 中英主題字型與段落樣式

將下列欄位加到原有的 `master.json`。若已有 `theme.colors`，在同一個 `theme` 物件加入 `fonts`。

```json
{
  "theme": {
    "fonts": {
      "name": "品牌字型",
      "heading": { "latin": "Arial", "eastAsian": "Microsoft JhengHei" },
      "body": { "latin": "Calibri", "eastAsian": "Microsoft JhengHei" }
    }
  },
  "paragraphStyles": {
    "title": { "align": "left", "lineSpacing": 1.05 },
    "body": [
      { "lineSpacing": 1.1 },
      { "lineSpacing": 1.2, "spaceBefore": 10, "spaceAfter": 4, "marginLeft": 34, "indent": -18, "bullet": "•" },
      { "lineSpacing": 1.28, "spaceBefore": 6, "marginLeft": 60, "indent": -16, "bullet": "–" }
    ]
  }
}
```

- `heading` 和 `body` 各指定 `latin`（英文字型）與 `eastAsian`（中文字型，含繁體與簡體對應）。原生標題與內文預留位置會引用各自的主題字型。一般 SVG 文字與圖表標籤使用其原有字型。請在開啟簡報的電腦安裝要使用的字型。
- `paragraphStyles.title` 設定標題段落。`body` 從第一層起依序定義，最多九層。可設定 `align`、`lineSpacing`（倍數）、`spaceBefore`、`spaceAfter`、`marginLeft`、`indent`（其餘數值皆為 pt）。負 `indent` 可用於凸排。`bullet` 填一個符號，省略或填 `null` 會關閉項目符號。版面可用 `title.align` 或 `body.align` 覆寫對齊。
- 在 SVG，以一個頂層 `<text data-pptx-placeholder="body">` 包起純文字 `<tspan>`。每個 `<tspan>` 對應一個段落。`data-pptx-level` 從 1 起算，省略時使用第一層。SVG 內的座標、字型和預覽符號用來確認設計；PPTX 的排版與項目符號由原生設定繼承。

```svg
<text data-pptx-placeholder="title" x="136" y="200" font-size="78"
      font-family="Arial, Microsoft JhengHei" font-weight="bold">週報 Weekly update</text>
<text data-pptx-placeholder="body" x="160" y="410" font-size="52"
      font-family="Calibri, Microsoft JhengHei">
  <tspan x="160" y="410">第一層保留一般正文樣式。</tspan>
  <tspan x="228" y="496" data-pptx-level="2">第二層套用項目符號。</tspan>
  <tspan x="280" y="582" data-pptx-level="3">Third level uses a deeper indent.</tspan>
</text>
```

使用原本的 `--compile`。在 PowerPoint 打開「檢視 → 投影片母片 → 字型」，換一套包含中英文字型的主題，回到投影片檢查標題與內文。可在內容頁選取內文並變更清單層級，核對行距、段距與項目符號。要更新編譯時的段落預設值，調整 `master.json` 後重新編譯。 [Office 主題字型](https://learn.microsoft.com/en-us/office/dev/add-ins/powerpoint/use-document-themes-in-your-powerpoint-add-ins) · [投影片母片文字樣式](https://learn.microsoft.com/en-us/office/open-xml/presentation/working-with-slide-masters)

## 進階母片設定

維護封裝或查 PowerPoint 相容性時，見 OOXML 資料庫的 [多套母片與原生範本匯入](dev/ooxml_db/03_Inheritance_Hierarchy/master_package.md)。

在專案的 `master.json` 加入下例欄位，沿用 `node engine.js --compile <projectPath> <outputFileName>`。

```json
{
  "name": "Evergreen",
  "background": {
    "angle": 28,
    "stops": [
      { "position": 0, "color": "lt1" },
      { "position": 100, "color": "E7F0E8" }
    ]
  },
  "theme": {
    "colors": { "accent1": "42745C", "accent6": "D7CC98" },
    "effects": [
      { "blur": 8, "distance": 8, "angle": 54, "opacity": 0.35, "color": "dk1" },
      { "blur": 17, "distance": 16, "opacity": 0.4 },
      null
    ]
  },
  "layouts": {
    "review": {
      "name": "資料檢閱",
      "title": { "box": [136, 130, 1440, 116] },
      "showMasterGraphics": false,
      "background": "F7F2E6",
      "colorMap": { "accent1": "accent6" },
      "decorations": [
        { "name": "Caption Panel", "box": [136, 270, 1648, 84], "fill": "42745C", "effect": 1 }
      ],
      "content": [
        { "name": "圖片區", "type": "picture", "box": [136, 410, 500, 410] },
        { "name": "表格區", "type": "table", "box": [710, 410, 500, 410] },
        { "name": "圖表區", "type": "chart", "box": [1284, 410, 500, 410] }
      ]
    }
  },
  "masters": {
    "studio": {
      "name": "Indigo Studio",
      "background": "lt1",
      "theme": { "colors": { "lt1": "F1F2FE", "accent1": "3A42A4" } },
      "layouts": {
        "review": { "name": "Studio 檢閱", "title": { "box": [136, 130, 1440, 116] } }
      }
    }
  },
  "imports": {
    "company": {
      "path": "templates/company-review.potx",
      "masterIndex": 1,
      "layouts": { "review": "Company - Review" }
    }
  },
  "slides": {
    "slide_1": "review",
    "slide_2": "studio/review",
    "slide_3": "company/review"
  }
}
```

| 設定 | 用法 |
| --- | --- |
| `background` | 指定六位色碼、主題色槽或線性漸層。漸層停駐點的 `position` 使用 0–100，依序遞增。母片背景由套用該母片的版面繼承，也可在版面層級指定。避免在 SVG 畫上遮住原生背景的不透明整頁圖形。 |
| `theme.effects` | 依序定義三個 PowerPoint 效果槽，可用 `null` 留空。陰影的 `blur`、`distance` 使用 pt，`angle` 使用度，`opacity` 使用 0–1。母片和版面裝飾矩形的 `effect` 指向 1–3；省略或設 0 時使用無效果樣式。 |
| `layouts.*.content` | 支援 `picture`、`table`、`chart`、`content`。每個預留位置需要名稱與 `[x, y, width, height]`。從「新增投影片」選用版面，或在已編譯頁的一般檢視點圖示插入。若要在編譯時預先填入資料，使用前面的原生資料物件語法。 |
| `showMasterGraphics` 和 `colorMap` | 設 `false` 隱藏這個版面的共用 Logo 與母片裝飾，同一版面的專屬圖稿仍可使用。用 `colorMap` 將原有的主題色槽重對應；對應作用於版面本身的背景與裝飾。使用此版面的頁面上，SVG 畫的圖形和原生圖表維持 SVG 原色：若還有其他色槽名稱對應回原色槽（例如 accent1 與 accent2 互換），改用那個名稱，仍會跟著主題換色；找不到時才以固定色碼寫入，不再跟著主題換色。 |
| `masters` | 每套母片可有自己的背景、Logo、頁尾、色票、字型和段落樣式。`slides` 使用 `母片代號/版面代號`。根層原有的版面仍直接使用既有代號。 |
| `imports` | 使用專案內由 PowerPoint 儲存的 16:9 `.pptx` 或 `.potx`。根據從 1 開始的 `masterIndex` 匯入選定母片、該套所有原生版面，以及它們引用的資源。用原生版面名稱建立編譯指派代號。來源投影片是範本中的示範內容，輸出頁由專案的 SVG 決定。可用 `data-pptx-placeholder="title"` 或 `"body"` 填寫來源版面已有的對應欄位。 |

用 `data-pptx-master-preview` 標記只供 SVG 預覽的背景、Logo 和裝飾。PPTX 使用母片套用這些元素。驗收時開啟桌面版 PowerPoint，從「檢視 → 投影片母片」找出各套母片，檢查背景、圖稿與版面各自的作用範圍。回到一般檢視新增一頁，選擇內容版面並點選預留位置圖示測試。

## 放映導覽與自訂放映

查 XML 結構、關聯與 PowerPoint 相容性時，見 OOXML 資料庫的 [放映導覽技術筆記](dev/ooxml_db/02_Context_Storage/show_navigation.md)。

先設計目錄卡片、返回按鈕或超連結文字，在每個要接受點擊的可編譯 SVG 物件上指定唯一 `id`。例如，目錄卡片可以使用 `<rect id="open-detail" .../>`，超連結文字可以使用 `<text id="reference" ...>官方說明</text>`。一般 `<g>` 群組的 `id` 不能當連結目標，請指定群組內的圖形；`data-pptx-native` 的原生表格與圖表群組例外，可直接使用群組 `id`。卡片含多個圖元時，可在最上層放一個低透明度填色的矩形，讓整張卡片都能點擊。

把 `show.json` 放在專案根目錄，透過原有的 `--compile` 產出簡報。

```json
{
  "sections": [
    { "name": "目錄與重點", "start": "slide_1" },
    { "name": "補充資料", "start": "slide_3" }
  ],
  "hidden": ["slide_4"],
  "shows": {
    "brief": { "name": "精簡放映", "slides": ["slide_3", "slide_2"] }
  },
  "links": {
    "slide_1": {
      "open-detail": { "slide": "slide_3", "tooltip": "跳到補充資料" },
      "open-appendix": { "slide": "slide_4" },
      "open-brief": { "show": "brief", "return": true },
      "reference": { "url": "https://www.ecma-international.org/" }
    },
    "slide_3": {
      "return-to-menu": { "slide": "slide_1" },
      "forward": { "action": "next" }
    },
    "slide_4": {
      "back": { "action": "back" }
    }
  }
}
```

- 投影片一律使用來源 SVG 檔名去掉 `.svg`，例如 `slide_3`。插入新頁時，既有連結仍參照同一檔名。
- `sections` 列出各章起始頁。第一章從編譯後的第一頁開始，後續依順序列出。兩個起始頁之間的投影片會自動歸入同一章。
- `hidden` 指定一般順序放映會略過的頁。頁面仍可在一般檢視編輯，也可以用指定跳頁連結開啟。
- `shows` 定義 PowerPoint 原生自訂放映。每組 `slides` 可自訂順序和頁面子集。以 `show` 連到該場放映，並設 `return: true`，播完回到發動連結的投影片。
- `links` 以來源頁和 SVG 物件 `id` 決定哪裡可點。每個物件選擇 `slide`、`show`、`url` 或 `action` 其中一種。網址支援 HTTP、HTTPS 和 `mailto:`。動作值有 `next`、`previous`、`first`、`last`、`back`（上一個看過的投影片）及 `end`。所有連結都可附 `tooltip`。

在桌面 PowerPoint 從目錄開始放映，測試直接跳頁、返回按鈕、順播略過隱藏頁以及自訂放映的順序與返回。再回到編輯檢視核對章節和隱藏標記，並從「投影片放映 → 自訂放映」確認命名放映。 [PowerPoint 動作按鈕](https://support.microsoft.com/en-us/powerpoint/add-commands-to-your-presentation-with-action-buttons) · [自訂放映](https://support.microsoft.com/en-gb/powerpoint/create-and-present-a-custom-show)

## 範本、文件結構與協作

| 功能 | OOXML 入口 | 接入順序 | PowerPoint 驗收 |
| --- | --- | --- | --- |
| 母片、版面配置與預留位置 | Slide Master、Slide Layout、Theme parts、`p:ph` | 已接入共用 Logo、具名版面、標題／內文與內容預留位置、多套母片及範本匯入 | 新增投影片可用指定的版面和預留位置，匯入版面可編輯 |
| 全簡報主題與版式 | `a:theme`、`a:clrScheme`、`a:fontScheme`、`a:fmtScheme`、`p:sldSz` | 已接入主題色、中英主題字型與陰影效果槽 | 換色票後核對各層配色，換字型後核對標題和內文，檢查裝飾的效果參照 |
| 標題與內文的段落樣式 | `p:txStyles`、`a:lvl1pPr` 至 `a:lvl9pPr`、`a:pPr/@lvl` | 已接入 | 逐層核對段距、縮排和項目符號，換字型後再核對一次 |
| 頁尾、日期與投影片編號 | `p:hf`、頁尾／日期／投影片編號預留位置 | 已接入固定日期、頁尾文字、自動頁碼 | 插頁或換序後頁碼更新，封面與一般頁依規劃顯示 |
| 講者備忘稿 | Notes Slide、Notes Master parts | 已接入 | 在備忘稿與簡報者檢視逐頁核對講稿 |
| 講義版型 | Handout Master part | 依需求 | 在列印預覽檢查講義排列與頁首頁尾 |
| 章節、隱藏投影片、自訂放映 | Office `p14:sectionLst`、`p:sld/@show`、`p:custShowLst` | 已接入 | 編輯檢視能整理章節。放映時依指定順序與頁面子集播放 |
| 傳統及現代留言 | Comments／Authors parts，或 MS-PPTX 現代留言擴充 | 依需求 | 留言出現在指定頁或物件。現代模式再驗證回覆和解析狀態 |
| 無障礙 | 標題預留位置、物件替代文字（如 `p:cNvPr/@descr`）、裝飾標記與閱讀順序 | 第一批 | 用「檢查協助工具」及閱讀順序窗格核對，再以螢幕閱讀器抽測。確認順序調整後的圖層也符合設計 |
| 內嵌字型 | `p:embeddedFontLst`、字型 parts 及關聯 | 依需求 | 在未安裝該字型的目標環境驗證中英文字、粗斜體和重新編輯。依字型授權選擇嵌入方式 |
| 文件屬性與自訂資料 | Core、Extended、Custom Properties；Custom XML parts 或 tags | 依需求 | 在檔案資訊確認標題等欄位，並測試自訂資料儲存重開後可讀取 |

結構參考 [投影片母片](https://learn.microsoft.com/en-us/office/open-xml/presentation/working-with-slide-masters) · [傳統留言](https://learn.microsoft.com/en-us/office/open-xml/presentation/working-with-comments) · [協助工具](https://support.microsoft.com/en-us/accessibility/powerpoint/make-your-powerpoint-presentations-accessible-to-people-with-disabilities) · [內嵌字型](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.presentation.embeddedfont)

## 放映、互動與媒體

| 功能 | OOXML 入口 | 接入順序 | PowerPoint 驗收 |
| --- | --- | --- | --- |
| 基本轉場與自動換頁 | `p:transition`、換頁條件及時間 | 已接入淡化、推移與擦除 | 放映時驗證淡化或推移、點擊換頁和定時換頁 |
| 物件動畫 | `p:timing`、`p:seq`、`p:par`、`p:spTgt` 等 | 已接入舊版動畫、198 項一般物件原生預設（`effect: "preset"`），以及 10 項專用原生物件效果（3D 進入／轉台／擺動／跳躍旋轉／離開、墨跡重播／倒帶、音訊／影片播放／暫停／停止） | 在動畫窗格核對進入、強調、退出、移動路徑、依段落播放、3D／墨跡／媒體控制與觸發；3D／墨跡／媒體須實機放映確認視覺與聲音 |
| 點擊物件觸發動畫 | Timing 條件、目標物件 ID | 已接入 | 點指定物件才顯示提示、揭曉答案或啟動播放 |
| Morph 平滑轉場 | MS-PPTX Morph 擴充、前後頁可配對物件 | 已接入物件 Morph | 兩頁共用物件在放映時平滑移動、縮放或旋轉，驗證指定客戶端與降級轉場 |
| 超連結及動作按鈕 | `a:hlinkClick`、動作及相關關聯 | 已接入點擊式連結、動作按鈕與互動目錄 | 逐一操作目錄、返回按鈕、前後頁與外部超連結。插頁或換序後仍到預期目標 |
| Slide／Section／Summary Zoom | MS-PPTX Zoom 擴充、目標投影片或章節、縮圖資源 | 第二批 | 從目錄進入指定內容、放映後返回 Zoom，驗證低版本的連結行為 |
| 展示機與自動循環放映 | Presentation Properties part、`p:showPr` | 依需求 | 從頭到尾播放一輪，驗證自動換頁、循環和互動按鈕 |
| 內嵌或連結的音訊、影片 | Media parts、`p:pic`、`a:audioFile`／`a:videoFile`、`p14:media`、`p:audio`／`p:video`、`p:timing` | 已接入內嵌音訊／影片（直接素材與單物件 PPTX 匯入）及 Play／Pause／Stop 播放控制 | 在目標環境檢查封面圖、點擊與按鈕控制播放／暫停／停止及離線聲音與畫面輸出 |
| 影片字幕、錄製旁白及排練計時 | 媒體、計時及字幕相關 Office 擴充，依功能比對 PowerPoint 樣檔 | 依需求 | 確認字幕可切換、旁白和動畫同步，以及換頁時間符合錄製結果 |
| 內嵌檔案與 OLE 物件 | `p:oleObj`、Embedded Object／Package part、預覽圖 | 依需求 | 確認預覽圖與雙擊編輯行為符合目標 PowerPoint 環境 |
| 3D 模型與原生墨跡 | `am3d:model3d`（GLB + 備援圖）、`p14:contentPart`（InkML + 備援圖） | 已接入直接建立與單物件 PPTX 匯入，以及 5 項 3D 動畫與墨跡重播／倒帶 | 檢查 3D 轉台／擺動／跳躍旋轉與墨跡筆畫重播／倒帶在 Microsoft 365 實機放映效果，及低版本備援圖降級 |

行為參考 [投影片和轉場](https://learn.microsoft.com/en-us/office/open-xml/presentation/working-with-presentation-slides) · [動畫](https://learn.microsoft.com/en-us/office/open-xml/presentation/working-with-animation) · [Morph 擴充](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-pptx/68d26d78-f7f5-47ab-835d-4e6c82ff39f0) · [使用 Zoom](https://support.microsoft.com/en-us/powerpoint/use-zoom-for-powerpoint-to-bring-your-presentation-to-life) · [錄製簡報](https://support.microsoft.com/en-us/powerpoint/record-your-presentation) · [3D 模型擴充](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-odrawxml/beaffdcf-4929-45b9-9626-b4659e71af0b)

## 逐項接入 skill

1. **定義使用者可觀察的結果。** 例如「財務同事可用『編輯資料』更新圖表」，並記錄目標 PowerPoint 客戶端。先按成果安排對應功能，避免由 SVG 的矩形、文字或路徑猜測原生物件語意。
2. **做一份最小 PowerPoint 樣檔。** 用 PowerPoint 分別儲存加入功能之前和之後的檔案。比較新增或修改的 parts、`.rels`、`[Content_Types].xml`、命名空間、物件 ID 和相容標記，再對照標準。
3. **定義可重複編譯的輸入。** SVG 描述靜態畫面。只有在功能需要時才加明確的輸入，例如圖表資料、物件對應、講稿或播放順序。若需引用物件，先定義穩定的來源識別，再於編譯時解析為 PPTX 頁內 ID。保留既有 SVG 專案的正常編譯行為。
4. **沿用編譯入口。** 先查 PptxGenJS 既有 API 是否滿足需求，再評估 OOXML 後處理。新增零件時同步驗證關聯與內容類型。用現有健康檢查找出結構問題，再用樣檔確認相關 XML 與物件引用。
5. **在成品驗收。** 用 SVG 預覽與 PPTX 截圖比對版面，再依表格操作 PowerPoint 的編輯介面或放映模式。對需要相容性的功能，加測檔案儲存重開和指定客戶端的降級行為。
6. **紀錄實際支援方式。** 接入後在指南補上輸入範例、命令、適用客戶端與實際驗證結果。功能仍在規劃時，向使用者說明現有輸出可交付的編輯粒度及可用替代方案。

講者備忘稿、物件識別、原生直線、基本表格、柱狀圖及折線圖已可隨 SVG 編譯。互動導覽、章節、隱藏頁和自訂放映可透過 `show.json` 設定。
