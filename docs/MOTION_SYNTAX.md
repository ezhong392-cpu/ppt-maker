# 動畫與轉場語法

使用者同意加動畫後，先照 [動畫與轉場規劃指南](MOTION_GUIDE.md) 規劃，寫 `show.json` 時再讀這份。3D 模型、墨跡、音訊與影片的動畫見[原生 3D 模型、墨跡、音訊與影片物件](PPTX_ADVANCED_FEATURES.md#原生-3d-模型墨跡音訊與影片物件data-pptx-native)，點擊跳頁與放映按鈕見[放映導覽與自訂放映](PPTX_ADVANCED_FEATURES.md#放映導覽與自訂放映)。

## 基本寫法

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

- 動畫依陣列順序播放。`target` 指向同頁具唯一 SVG ID 的可編譯物件。也可以指向 `<g id>`，把整張卡片或整個圖示當成一個物件（見[整組一起動](#整組一起動)）。`appear`、`disappear` 預設 1 毫秒，`fadeIn`、`fadeOut` 預設 500 毫秒。`durationMs` 可指定正整數毫秒。
- `start` 預設為 `click`。同時播放用 `withPrevious`，等前一組全部結束用 `afterPrevious`。若首項使用後兩者，進入頁面就啟動。
- `delayMs` 讓動畫晚幾毫秒開始，搭配 `withPrevious` 就能讓物件重疊出場。`target` 可寫成陣列套用同一效果，再用 `staggerMs` 讓陣列裡的物件依序錯開。詳見[節奏：延遲、錯開與緩動](#節奏延遲錯開與緩動)。
- 轉場設在**即將進入的頁面**。推移與擦除支援 `l/r/u/d` 四個方向，預設向左。`speed` 可設 `slow/med/fast`，預設中速。
- `advanceMs` 決定**這一頁**多久後換出。放映時啟用「使用排練計時」。預設也可點擊換頁，設 `onClick:false` 可只依計時換頁。
- 編譯後在 PowerPoint 的「動畫窗格」調整物件效果，在「轉場」調整頁面效果與時間。[OOXML 動畫與轉場映射](dev/ooxml_db/05_Data_Mapping_Nodes/mapping_logic_guide.md)

## 節奏：延遲、錯開與緩動

下例點一下就會播放整段：船開往下一站，航線同步畫出來，船快到時站點縮放出現，日期、站名和說明依序浮現。再點一下，船從停下的地方繼續開。

```json
{
  "animations": {
    "slide_3": [
      {"target":"ship", "effect":"motionPath", "points":[[0.1875,0]], "durationMs":1100},
      {"target":"leg-1", "effect":"wipeIn", "direction":"left", "durationMs":1100, "start":"withPrevious"},
      {"target":"port-1", "effect":"preset", "preset":"entr.53", "durationMs":350, "start":"withPrevious", "delayMs":880},
      {"target":["day-1","name-1","note-1"], "effect":"floatIn", "start":"withPrevious", "delayMs":980, "staggerMs":120},
      {"target":"ship", "effect":"motionPath", "from":"previous", "points":[[0.3646,0]], "durationMs":1100}
    ]
  }
}
```

- **`delayMs`** 為 0 以上的整數毫秒，所有效果都能用。`afterPrevious` 會等前一組最晚結束的物件，延遲也算在內。
- **`target` 陣列**：第一個物件沿用 `start`，其餘自動改成 `withPrevious`。`staggerMs` 是相鄰物件的間隔，省略時同時播放。陣列不可搭配 `byParagraph`。
- **擦去 `wipeIn`／`wipeOut`** 的 `direction` 是開始的那一邊：`left`（預設）、`right`、`top`、`bottom`。`preset` 的 `entr.22` 固定由下往上，需要方向時用 `wipeIn`。
- **浮現 `floatIn`** 淡入並移動一小段距離，預設從下方浮上來，`direction: "top"` 改成從上方落下，時間為 600 毫秒。
- **`easing`** 可設 `linear`（等速）、`in`（慢慢起步）、`out`（慢慢停下）、`inOut`（兩端都緩）。可用於飛入飛出、擦去、浮現、路徑、放大縮小與旋轉。預設飛入和浮現為 `out`，飛出為 `in`，擦去、路徑和放大縮小為 `inOut`，旋轉為 `linear`。
- **`from`** 指定 `motionPath` 的起點。`"previous"` 從同一物件上一段路徑的終點接著走，不可搭配 `trigger`。`[x, y]` 從指定位置出發，搭配終點 `[0, 0]` 可讓物件從畫面外走到設計稿上的位置，這時先用同樣 `delayMs` 的 `appear` 讓它在出發前隱藏。
- `wipeIn` 與 `floatIn` 可搭配 `byParagraph`。

## 整組一起動

`target` 與 `trigger` 可以指向 `<g>` 的 `id`。編譯時，群組裡的圖形、文字、照片與巢狀圖示會包成同一個 PowerPoint 群組，名稱就是 SVG 的 `id`，在「動畫窗格」顯示為一個項目。

```xml
<g id="card-1">
  <rect x="160" y="380" width="780" height="270" rx="24" fill="#3A2A20"/>
  <g transform="translate(216 467) scale(1.5)">…圖示…</g>
  <text x="360" y="498" font-size="56" fill="#F5EBDD">豆子</text>
</g>
```

```json
{"animations":{"slide_2":[{"target":"card-1","effect":"preset","preset":"entr.53","durationMs":450}]}}
```

- 沒有被動畫指名的 `<g>` 維持原本做法：圖形合成群組，文字留在群組外。
- 群組整組動之後，裡面的物件不能再單獨當 `target` 或 `trigger`，編譯器會指出是哪兩個衝突。
- 標了 `data-pptx-title="true"` 的標題不能放在整組動的 `<g>` 裡。把標題移到群組外並給它自己的 `id`，用 `withPrevious` 和群組同時開始。
- `byParagraph` 只能用在 `<text>`。連結仍須指定群組內的圖形，或加一個透明矩形當點擊範圍。

## 飛入、飛出、放大／縮小與曲線路徑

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
- **自訂路徑**可擇一填寫 `points` 或 `segments`。路徑預設從物件原位開始，可用 `from` 改起點。`["L",x,y]` 指定直線終點，`["C",x1,y1,x2,y2,x,y]` 依序指定兩個控制點和終點。所有座標都是相對同一原點的頁寬／頁高比例，正值向右或向下。

## 旋轉、路徑、段落與物件觸發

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

## 原生預設動畫目錄（`effect: "preset"`）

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
  - `effect: "preset"` 與專用具名效果（`inkReplay`、`inkRewind`、`mediaPlay`、`mediaPause`、`mediaStop`）不可混用具名效果的參數（`direction`、`degrees`、`scalePercent`、`points`、`segments`、`byParagraph`、`easing`、`from`）。
  - 5 項 3D 專用預設（`entr.60`、`emph.37`、`emph.38`、`emph.39`、`exit.60`）僅可套用於 `data-pptx-native="model3d"`；墨跡重播／倒帶（`entr.63`／`exit.63`、`inkReplay`／`inkRewind`）僅可套用於 `data-pptx-native="ink"`；媒體控制（`mediacall.1`–`3`、`mediaPlay`／`mediaPause`／`mediaStop`）僅可套用於 `data-pptx-native="audio"` 或 `"video"`。套用於一般 SVG 物件時編譯器會明確拒絕。
  - 8 項文字專用效果（`emph.2`、`emph.3`、`emph.4`、`emph.5`、`emph.10`、`emph.15`、`emph.18`、`emph.31`）須指向含文字的 `<text>` 物件才有視覺變化；`emph.1` 作用於填滿、`emph.7` 作用於描邊。
  - 動畫庫的脈衝（Pulse）使用 `emph.26`，VBA 對應名稱為 `msoAnimEffectFlashBulb`。
