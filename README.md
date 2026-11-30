# PPT-Maker

**繁體中文** | [English](README.en.md)

**把 SVG 預覽逐一編譯成 PowerPoint 原生元件，保留每頁的版面與視覺細節。**

PPT-Maker 讓 AI 先在 1920×1080 的 SVG 畫布上設計每一頁。確認預覽後，編譯器會把文字、形狀和向量路徑轉成各自的 PowerPoint 物件，並保留原有的配置、配色與漸層填色。打開 `.pptx` 就能單獨選取元件、修改文字、調整填色或移動位置。

<!-- TODO：放一張在 PowerPoint 裡點選物件的截圖，證明成品可以編輯 -->

## 範例

以下都是用 PowerPoint 打開成品後的實際畫面，不是設計稿。

### 台灣 Taiwan：中英雙語、插畫與地圖
![台灣 Taiwan 範例簡報](docs/images/example_taiwan.jpg)

### 零碳城市能源網路：複雜圖表
桑基圖、組合圖、旭日圖、雷達圖、六角熱區圖都是可以編輯的原生物件。
![零碳城市能源網路範例簡報](docs/images/example_diagrams.jpg)

### 手沖咖啡入門：簡潔的日常簡報
![手沖咖啡入門範例簡報](docs/images/example_coffee.jpg)

### 印刷風格插畫：孔版、水墨、木刻、普普、剪紙
![印刷風格插畫範例簡報](docs/images/example_print_styles.jpg)

## 特色

- **原生可編輯**：輸出的是 PowerPoint 的形狀、文字框和圖片，不是截圖貼上。
- **先確認再動手**：AI 會在兩個地方停下來等你確認：大綱與風格、每頁完稿。你點頭之前不會自己往下做。
- **自動設計檢查**：預覽時會抓出文字超框、互相重疊、字太小、顏色不在色票裡等問題，AI 修好才會給你看。
- **沿用公司範本**：丟一份 PPTX 範本進去，AI 會讀出它的配色和字型來用。
- **成品對照**：在 Windows 且有安裝 PowerPoint 時，編譯完會用 PowerPoint 實際渲染每一頁，和設計稿逐頁比對，找出轉換後才出現的走樣。

## 安裝

需要 [Node.js](https://nodejs.org/) 18 以上。

1. 把這個 repo 放到 AI 讀得到 skill 的地方。以 Claude Code 為例，放在個人 skill 資料夾：
   ```bash
   git clone https://github.com/ezhong392-cpu/ppt-maker.git ~/.claude/skills/ppt-maker
   ```
2. 進到資料夾安裝套件，以及預覽和編譯要用的 Chromium：
   ```bash
   cd ~/.claude/skills/ppt-maker
   npm install
   npx playwright install chromium
   ```
3. （選用）想要編譯後的成品對照截圖，需要 Windows 並安裝 PowerPoint。其他平台一樣能編譯，只是會跳過這一步。

## 怎麼用

直接跟 AI 說你要做什麼簡報，並告訴它專案要放在哪個資料夾，例如：

> 幫我做一份 8 頁的簡報，介紹我們團隊今年的三個專案成果，給主管看的。放在 `D:/slides/team_review/`。

接下來 AI 會照這個流程走：

1. **確認大綱與風格**：AI 先問你有沒有想要的風格、品牌色或參考範本，再用文字列出整份大綱和每頁版面。想先看每頁草圖的話，跟它說「我想先看線框稿」。
   > 🛑 停頓點 1：你確認或修改大綱。
2. **畫正式設計稿**：AI 在 `slides/` 畫出每一頁，跑過設計檢查後把預覽圖給你看。可以一直改（換色、移位置、改字），改到滿意為止。
   > 🛑 停頓點 2：你確認完稿。
3. **編譯成 PPTX**：產出 `outputs/presentation.pptx`。

有公司範本的話，把 `.pptx` 放進專案的 `templates/` 資料夾；有要放進簡報的照片，放進 `user_images/`。AI 只會讀取這兩個資料夾，不會改動裡面的檔案。

## 專案資料夾

```text
你的專案/
├── templates/      ← （選用）公司或品牌的 PPTX 範本
├── user_images/    ← （選用）要放進簡報的照片
├── wireframes/     ← 全域規格（色票、字型、大綱）與線框稿
├── slides/         ← 每一頁的正式設計稿 SVG
└── outputs/
    ├── previews/          ← 設計稿預覽圖
    ├── presentation.pptx  ← 成品
    └── audits/            ← PowerPoint 實際渲染截圖（Windows + PowerPoint）
```

## 指令

平常由 AI 執行，你也可以自己跑：

| 指令 | 做什麼 |
| --- | --- |
| `node engine.js --preview <專案路徑>` | 把線框稿和設計稿畫成預覽圖，並執行設計檢查 |
| `node engine.js --lint <專案路徑>` | 只執行設計檢查 |
| `node engine.js --compile <專案路徑>` | 編譯成 `outputs/presentation.pptx` |
| `node engine.js --analyze-template <專案路徑>` | 讀取 `templates/` 的範本，產生色票和字型規格 |
| `node engine.js --add-slide <專案路徑> <版面代號> [頁碼]` | 從內建的 7 種參考版面複製一頁骨架 |
| `node engine.js --list-user-images <專案路徑>` | 列出 `user_images/` 裡可用的照片 |

## 限制

- **不用 AI 生成圖片**：圖示和裝飾都由 AI 直接用 SVG 畫，照片要你自己提供。
- **部分 SVG 效果不支援**：濾鏡、遮罩、裁切路徑等沒辦法轉成可編輯的 PowerPoint 物件，所以不使用。完整清單見 [docs/SVG_SAFE_SUBSET.md](docs/SVG_SAFE_SUBSET.md)。
- **字型不會內嵌**：PPTX 只記錄字型名稱。在別台電腦打開時，對方沒有安裝同樣的字型就會被替換。
- **成品對照截圖只限 Windows + PowerPoint**：其他平台請自己打開 PPTX 檢查。

## 文件導覽

- [SKILL.md](SKILL.md)：給 AI 讀的入口
- [docs/](docs/)：AI 遵守的流程、設計規範、版面與圖示指南
- [docs/dev/](docs/dev/)：維護轉換器時參考的 OOXML 資料

## 授權

[AGPL-3.0](LICENSE)。白話說明：

- ✅ 任何人都可以免費使用，包括在工作上用它做簡報。
- ✅ 可以修改，但修改後的版本若要分享或拿去提供服務，必須用同樣的授權公開原始碼。
- ❌ 不能把它包進封閉的商業產品或付費服務裡，卻不公開原始碼。
- 用它做出來的簡報屬於你自己，不受這個授權限制。
