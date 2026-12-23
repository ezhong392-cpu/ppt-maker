# SVG Safe Subset 語法沙盒規範

為確保 SVG 能 100% 被編譯器解構轉換為原生 PowerPoint (`<a:custGeom>` / `<a:txBody>`)，繪製時**嚴格限制只能使用以下白名單語法**。

---

## 🟢 標籤與屬性白名單 (Allowed Whitelist)

### 1. 允許的形狀與路徑標籤
- `<rect>`：矩形、圓角矩形 (`rx`, `ry`)。
- `<circle>`, `<ellipse>`：圓形、橢圓形。
- `<line>`：直線段。
- `<polygon>`, `<polyline>`：多邊形、折線（`points="x1,y1 x2,y2 ..."`）。
- `<path>`：任意貝茲曲線與不規則向量路徑（`d="..."`）。
- `<text>`, `<tspan>`：文字節點。
- `<linearGradient>`, `<radialGradient>`, `<stop>`：線性與放射漸層定義（支援多個停駐點與 `stop-opacity`）。
- `<g>`：群組容器（支援 `transform` 的 `translate()`、`scale()`、`rotate()`，可巢狀）。
- `<marker>`：線段兩端的箭頭，放在 `<defs>` 裡，用 `marker-end="url(#ID)"`、`marker-start="url(#ID)"` 掛在 `<line>`、`<polyline>`、`<path>` 上。編譯後是 PowerPoint 原生箭頭（線條的「起點／終點箭頭」），可以在 PowerPoint 改樣式，不要再用三角形 `<polygon>` 拼箭頭。marker 裡畫一個圖形，箭頭朝 +x 方向：
  ```svg
  <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
    <path d="M0,0 L10,5 L0,10 Z" fill="#0F172A"/>
  </marker>
  ```
  - 形狀對應：實心三角形 → 三角箭頭；只有描邊的 V 字 → 開口箭頭；凹進去的四邊形 → 燕尾箭頭；圓形 → 圓點；菱形或方形 → 菱形。
  - 大小只有小、中、大三級（約線寬的 2、3、5 倍，細於 2pt 的線以 2pt 計），marker 比這更大時會變小。要醒目的箭頭就把線加粗。
  - 顏色一律跟線條相同；`marker-start` 的箭頭一律朝外（等同 `orient="auto-start-reverse"`），寫成 `orient="auto"` 時預覽的起點箭頭會朝線內、跟 PowerPoint 相反，驗證時會提醒。
  - `marker-mid`（折線圖的資料點、路線上的站點）：掛在 `<polyline>`、`<polygon>`、`<path>` 上，每個中間頂點會各放一份 marker 裡的圖形，編譯後是一般形狀（不是箭頭），顏色照 marker 裡寫的。`orient="auto"` 會順著兩段線的角平分線轉。含圓弧（`A`）指令的路徑不支援，編譯時會提醒；要在弧上標點就直接畫 `<circle>`。
- `<symbol>`、`<use>`：重複使用的圖示。圖示畫在 `<defs>` 的 `<symbol id="..." viewBox="0 0 24 24">`（或任何有 `id` 的 `<g>`）裡，用 `<use href="#ID" x y width height/>` 放到頁面上；編譯時會展開成一般圖形，可以在 PowerPoint 個別編輯。`<use>` 上的 `fill`、`color`（配合圖示裡的 `currentColor`）會套到圖示上，同一個圖示可以用不同顏色重複放。
  - 巢狀 `<svg x y width height viewBox>`（直接貼進來的圖示）也會依 viewBox 縮放後展開；但不會裁掉超出 viewBox 的部分（瀏覽器預覽會裁掉），圖示內容請畫在 viewBox 範圍內。
- `<a href="https://…">`：可點擊的按鈕或參考連結。裡面的圖形與文字照常轉換，放映時點了會開網址（`http`、`https`、`mailto:`）；文字裡的 `<a>` 讓整個文字框可點擊（一個文字框只能有一個連結，有好幾個 `<a>` 時請拆成多個 `<text>`）。要跳到其他投影片，改用 `show.json` 的 `links`（見 [放映導覽與自訂放映](PPTX_ADVANCED_FEATURES.md#放映導覽與自訂放映)）。
- 隱藏的元素（`display="none"`、`visibility="hidden"`，含設計工具匯出的隱藏圖層）不會出現在 PPTX。例外：`show.json` 指名的物件照樣轉換——進場動畫的對象照常顯示（放映時會先藏起來），連結的點擊範圍、觸發物件與其他動畫的對象轉成完全透明（點得到、看不到）；同一個隱藏群組裡沒被指名的物件照樣略過。
- CSS 動畫（`@keyframes`、`animation`）不會變成 PowerPoint 動畫：轉換與預覽都取播完的樣子（淡入的卡片照常顯示、長出來的長條是滿的），無限循環的（脈動、旋轉）取原本的樣式。要放映時淡入、飛入，把元素畫成最終樣子，動畫寫在 `show.json`（見 MOTION_GUIDE.md）。
- `<image>`：使用者提供的照片或 SVG 標誌，`href="../user_images/檔名"`（也接受 base64；網址圖片不會下載，要先存進 `user_images/`）。`node engine.js --list-user-images` 會列出每張照片的像素寬高與長寬比，框的比例照著畫最準。`preserveAspectRatio` 的效果與瀏覽器預覽相同：
  - 預設 `xMidYMid meet`：整張照片放進框內，比例不同時兩側留白。
  - `xMidYMid slice`：等比放大蓋滿整個框，超出的部分裁掉（照片當滿版背景或固定大小的相框時用）。`xMin`／`xMax`、`YMin`／`YMax` 決定保留哪一側。
  - `none`：拉伸填滿，照片會變形，通常不要用。
  - 手機直拍的照片常帶 EXIF 方向標記（像素是橫的、標記說要轉正）：照片清單回報的是轉正後的寬高，編譯時也會自動轉正再放進簡報（這類照片會重新壓縮一次，EXIF 裡的拍攝資訊與 GPS 位置一併拿掉）。
- `<clipPath>`：**只用來把照片裁成圓形頭像、圓角相片或其他形狀**。`clip-path="url(#ID)"` 寫在 `<image>` 上，或寫在只包照片的 `<g>` 上；`<clipPath>` 裡放 `<circle>`、`<ellipse>`、`<rect rx>`、`<polygon>`、`<path>`，支援 `clipPathUnits="objectBoundingBox"`。編譯後是 PowerPoint 圖片的外形（可在 PowerPoint 換照片、調整裁剪），照片搭配 `preserveAspectRatio="xMidYMid slice"` 最穩：
  ```xml
  <defs><clipPath id="avatar"><circle cx="300" cy="300" r="120"/></clipPath></defs>
  <image href="../user_images/headshot.jpg" x="180" y="180" width="240" height="240" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatar)"/>
  ```
  - 也可以裁實色圖形：卡片裡超出邊界的裝飾圓、圓角軌道裡的進度條。條件是圖形**實色或線性漸層填滿、沒有描邊**，而且 `<clipPath>` 裡**只有一個凸形**（矩形、圓角矩形、圓、橢圓、凸多邊形）；編譯時直接算出裁好的外形（曲線會變成細密的折線）。整個落在裁切範圍外的圖形不會輸出。
  - 限制：文字、線條、有描邊或放射漸層的圖形、凹的裁切外形（星形等）、會被裁成好幾塊的凹圖形、旋轉的照片，裁切會被忽略（編譯時會提醒；線條與文字在驗證時就會提醒）；照片的 `<clipPath>` 有多個子圖形互相重疊時，重疊處會鏤空。
- `<filter>`：**只能放一個 `<feDropShadow>` 做陰影**，編譯後是 PowerPoint 原生的陰影（可在「格式 → 陰影」調整）。`filter="url(#ID)"` 寫在圖形、照片或 `<g>` 上：
  ```xml
  <defs><filter id="cardShadow" x="-20%" y="-20%" width="140%" height="140%">
    <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#0F172A" flood-opacity="0.15"/>
  </filter></defs>
  <rect x="120" y="200" width="520" height="320" rx="16" fill="#FFFFFF" filter="url(#cardShadow)"/>
  ```
  - `dx`/`dy` 是位移、`stdDeviation` 是模糊（PowerPoint 的模糊半徑約為它的 2 倍）、`flood-color`/`flood-opacity` 是顏色與透明度。`dx="0" dy="0"` 就是四周一圈的光暈。
  - 寫 `x="-20%" y="-20%" width="140%" height="140%"`：瀏覽器預設只畫外框外 10% 的範圍，模糊大一點的陰影在預覽會被切掉一截（PowerPoint 不會）。
  - CSS 的 `filter: drop-shadow(0 6px 10px rgba(15,23,42,.15))`（寫在 `style` 或 `<style>` 的 class）也會轉成同樣的原生陰影，第三個長度等於 `stdDeviation`。串好幾個 `drop-shadow()` 只保留第一個；`filter: blur()`、`backdrop-filter`、`mix-blend-mode` 會被忽略，驗證時會提醒。
  - 寫在 `<g>` 上時，陰影只加給群組裡的第一個圖形（通常是卡片底板）。PowerPoint 的陰影是一個圖形一個，全部都加會疊成好幾層；所以底板要放在群組最前面。
  - 限制：文字的陰影會被忽略（驗證與編譯時會提醒）；`<feGaussianBlur>`、`<feOffset>` 這類其他濾鏡一律禁止。

### 2. 允許的樣式屬性
- **填色與描邊**：`fill`, `stroke`, `stroke-width`, `opacity`, `fill-opacity`, `stroke-opacity`。
- **線條樣式**：`stroke-dasharray`、`stroke-dashoffset`、`pathLength`、`stroke-linecap`、`stroke-linejoin`、`stroke-miterlimit`、`marker-start`、`marker-end`（箭頭）、`marker-mid`（中間頂點的圖形），見上方 `<marker>`。
- **物件識別與原生連接線**：可編譯元素的 `id` 會成為 PowerPoint 物件名稱。在頂層 `<line>` 可加 `data-pptx-from` 和 `data-pptx-to` 固定兩端。支援範圍與範例見[物件識別與原生連接線](PPTX_ADVANCED_FEATURES.md#物件識別與原生連接線)。
- **放映連結**：用可編譯 SVG 物件的 `id` 在專案 `show.json` 設定點擊動作。範例見[放映導覽與自訂放映](PPTX_ADVANCED_FEATURES.md#放映導覽與自訂放映)。
- **原生表格與圖表**：以頂層 `<g data-pptx-native="table|column|line">` 標記資料物件，內含一個 `<metadata>` 資料節點及 SVG 預覽圖元。格式見[原生表格與可編輯資料的圖表](PPTX_ADVANCED_FEATURES.md#原生表格與可編輯資料的圖表)。
- **投影片標題**：每頁在標題的 `<text>` 加上 `data-pptx-title="true"`。編譯後畫面不變，但 PowerPoint 的大綱模式、放映時的跳頁清單、自訂放映的挑頁清單和螢幕報讀軟體都會讀到這頁的標題。
  - 一頁一個，只能標在 `<text>`。標題有好幾行時，合成一個 `<text>`，用 `<tspan x="…" y="…">` 換行；必須拆開畫的話，標最能代表這頁的那一段。
  - 標的是「這頁在講什麼」，不一定是最大的字：數字很大的頁面，標題仍是上面那句話。沒有另寫標題的頁面，標最主要的那句。
  - 標題可以有自己的動畫，但不能放進整組一起動的 `<g>`，PowerPoint 的群組不能包含標題。
  - 套用 `master.json` 版面的頁面改用下面的 `data-pptx-placeholder="title"`，兩者擇一。
- **母片版面**：在使用 `master.json` 版面的 SVG 上，頂層 `<text>` 可標記 `data-pptx-placeholder="title"` 或 `"body"`。內文可用純文字 `<tspan data-pptx-level="2">` 等標記分段及層級。Logo、頁尾及項目符號等母片預覽圖元可加 `data-pptx-master-preview`。格式見[投影片母片與具名版面](PPTX_ADVANCED_FEATURES.md#投影片母片與具名版面)與[中英主題字型與段落樣式](PPTX_ADVANCED_FEATURES.md#中英主題字型與段落樣式)。
- **描邊漸層**：`stroke="url(#漸層ID)"`，線性與放射漸層皆可。
- **文字樣式**：`font-family`, `font-size`, `font-weight="bold"` 或 `normal`, `letter-spacing`, `text-anchor`, 文字的 `stroke`（填色加描邊是 PowerPoint 的文字外框；`paint-order="stroke"` 的光暈描邊會被略過，因為 PowerPoint 的外框會蓋住字）, `textLength`（單行文字換成字距；`lengthAdjust="spacingAndGlyphs"` 壓窄時改成縮小字級）, `writing-mode="vertical-rl"`（直書，編譯後是 PowerPoint 的東亞直書文字框：中文直立、英數轉 90°；`<tspan x="…">` 換到左邊一欄）。

---

## 🔴 絕對禁令（違者編譯器直接阻斷中斷）

1. **嚴禁使用濾鏡與模糊**：禁止 `<feGaussianBlur>`、`<feOffset>`、`<feMorphology>` 等濾鏡。`<filter>` 只能放一個 `<feDropShadow>` 做陰影（見上方 `<filter>`）。
2. **嚴禁使用遮罩**：禁止 `<mask...>`, `<foreignObject>`。`<clipPath>` 用來裁照片，或把實色圖形裁進單一凸形（見上方 `<clipPath>`）；其他情況圖形要什麼形狀就直接畫成那個形狀。
3. **嚴禁使用圖案網格填充**：禁止 `<pattern>`。
4. **特殊視覺效果強制原則**：
   - 想要立體質感 $\rightarrow$ 使用多個 `<polygon>` 繪製不同明暗的面。
   - 想要光暈效果 $\rightarrow$ 圓形填 `<radialGradient>`，外圈 `stop-opacity="0"` 淡出。
   - 陰影用 `<feDropShadow>`；其他效果（霓虹、紋理）的安全畫法見 `docs/ICON_GUIDE.md` Step D。

---

## 🟡 已知限制（不會報錯，但轉換結果與 SVG 預覽不同）

1. **線性漸層**：支援 `x1/y1/x2/y2`（含只占外框一部分）、`gradientTransform`、`gradientUnits="userSpaceOnUse"` 與 `href` 繼承停駐點。元素本身或群組有旋轉、傾斜、翻轉時，漸層方向會跟著轉換後的圖形走（輸出成固定角度，之後在 PowerPoint 拉長圖形，漸層角度不會跟著變）。
2. **放射漸層**：支援 `cx/cy/r/fx/fy` 與 `userSpaceOnUse`。PowerPoint 只有一個中心點，有 `fx/fy` 時以焦點（亮點）為中心；靠近亮點那一側的邊緣顏色會比 SVG 預覽淺一些。`gradientTransform`（含 Figma 匯出的 `cx="0" cy="0" r="1"` 加 `translate/rotate/scale` 寫法）會換算成中心與半徑；PowerPoint 的放射漸層跟著圖形外框等比拉伸，所以漸層橢圓與外框不同比例、或斜著放時，形狀只是近似。
3. **文字漸層**：只支援線性漸層。
4. **非等比縮放的描邊**：`scale(2, 1)` 這類 X、Y 不同倍率的縮放，描邊寬度取兩者的平均，不會像 SVG 一樣橫粗直細。要線寬不受縮放影響，加 `vector-effect="non-scaling-stroke"`。
5. **填色規則**：PowerPoint 的自訂圖形沒有 `nonzero`，編譯時會把同一個 `<path>` 的子路徑分組，結果與 SVG 預設的 `nonzero` 相同（同方向的內框是實心、反方向的是洞）。例外：子路徑部分重疊時，同方向的會各自填色，半透明的填色在重疊處會比較深；方向相反又部分重疊的照奇偶規則鏤空。想要穩定的結果，重疊的形狀就拆成兩個 `<path>`。
6. **群組透明度**：`<g opacity>` 會乘到每個子元素上。群組內的圖形彼此重疊時，重疊處會比 SVG 預覽深一點。
7. **虛線**：`stroke-dasharray` 轉成 PowerPoint 原生自訂虛線，可在 PowerPoint 裡改樣式；`stroke-dashoffset` 會換算成虛線樣式的起點。沒有填色的 `<circle>` 用虛線只畫出一兩段時（甜甜圈圖、進度環的常見寫法，含 `pathLength="100"`），會直接轉成圓弧，不靠虛線。LibreOffice 的虛線只有一種間距長度，間距長短不一的樣式在審查截圖裡會走樣，以 PowerPoint 為準。
8. **多行文字**：`<tspan>` 帶新的 `x`／`y` 且位移超過半個字高，或只用 `dy` 但位移超過整行字級的一半，才換成新段落，行距取各行基線的平均間距。同一行內用 `x` 把文字排成多欄的寫法不會保留欄位位置，請改用多個 `<text>`。小幅 `dy` 或 `baseline-shift` 的上下標（「32%」的小 %、H₂O）會留在同一行、保留字級，但在 PowerPoint 裡會坐在基線上、不會升降。
