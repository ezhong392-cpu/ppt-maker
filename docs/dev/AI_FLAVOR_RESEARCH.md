# AI 簡報「AI 味」研究整理

這份是 `docs/ANTI_AI_FLAVOR.md` 背後的研究筆記：讀了哪些文章、各自指出什麼問題、怎麼轉成規則。製作簡報的 AI 只需要讀 `ANTI_AI_FLAVOR.md`；這份給維護規則的人，日後要增修規則時回來對照。

> **整理方式**：2026-12 透過網路搜尋整理。當時的執行環境擋掉直接抓取網頁，所以內容來自搜尋結果的摘要與節錄，沒有逐篇讀完全文。引用的數字（例如 Pangram 的倍數）以原文為準，修改規則前建議點開原文再確認一次。

## 一、共通結論

各來源描述的症狀不同，但原因都是同一個：**模型在使用者沒交代的地方，會填上訓練資料裡最常見的答案**。uxdesign.cc 稱之為「流暢的中位數預設值」（fluent median defaults）：每個選擇單獨看都合理，疊在一起就是一眼認得出的 AI 臉。因此規則的寫法是「沒人指定時，不要預設成 X，改做 Y」，並且讓使用者的明確要求優先。

症狀可以歸成五類：

| 類別 | 典型症狀 | 規則位置 |
|---|---|---|
| 內容 | 標題只寫主題、條列沒有論點、編造或改動數字、空泛句子 | 二 |
| 文字 | 流行語、「不是 A 而是 B」、三點排比、破折號、emoji、對岸用語 | 三 |
| 版面 | 每頁同一版型、置中大標 + 三張等寬卡片、KPI 儀表板、過度對稱 | 四 |
| 色彩裝飾 | 藍紫漸層、毛玻璃、深底霓虹、米白配暗紅、無意義的裝飾 | 五 |
| 圖像圖表 | 通用隱喻圖示、千篇一律的細線圖示、3D 圖表、假人名假公司 | 六 |

## 二、來源與重點

### 英文：簡報工具與設計

- **Plus AI**〈How to make AI slides that don't look like AI slop〉<https://plusai.com/blog/how-to-make-ai-slides-that-dont-look-like-ai-slop>
  範本感、空泛填充文字、只列主題沒有論點、每頁版型一樣、做成 app 或儀表板畫面（一排大數字方塊、捏造的整數）。建議標題改寫成結論句（takeaway headline），例如把「Market Overview」改成該頁要讓人記住的那句話。
- **DEV Community**〈How to make AI presentations that don't look AI-generated〉<https://dev.to/superdots/how-to-make-ai-presentations-that-dont-look-ai-generated-bhk>
  指出常見的預設配色（米白底配暗紅強調）與章節頁的詮釋性副標，都是一眼認出 AI 的線索。
- **Gamma**〈Can AI make presentations that don't look generic?〉<https://gamma.app/explore/content/guides/can-ai-make-presentations-that-dont-look-generic>
  泛用感來自泛用的輸入；先提供觀眾、目的、真實素材與品牌，產出才會有差別。
- **2Slides**〈Can AI make slides that don't look AI-generated?〉<https://2slides.com/blog/can-ai-make-slides-that-dont-look-ai-generated>、〈Common mistakes in AI-generated presentations〉<https://2slides.com/blog/common-mistakes-ai-generated-presentations>
  條列間距與長度一致、圖庫式圖示、每頁都是「標題 + 條列」、字體節奏一成不變、版面乾淨到沒有層次。建議整份至少用 3 種版型。
- **presentations.ai**〈7 common AI presentation mistakes〉<https://www.presentations.ai/blog/7-common-ai-presentation-mistakes-and-how-to-fix-them>
  模糊的提示詞、未查證的統計數字、文字過多、故事線薄弱、與品牌不符。
- **rar.design**〈Gamma 5 AI presentation rebuild guide〉<https://rar.design/posts/gamma-5-ai-presentation-rebuild-guide>
  置中大標 + 三欄卡片 + 生成照片，讓不同人做的簡報長得一樣；Gamma 5 的改版宣傳本身就以「去除 AI 味」為賣點。
- **Gamma 社群**〈Improving AI-generated decks with accurate data〉<https://community.gamma.app/x/ideas-and-requests/r177zyjk0l9z/improving-ai-generated-decks-with-accurate-data-an>
  使用者回報生成過程會改動原本提供的統計數字。規則「不編數字、每個數字附來源」的直接依據。

### 英文：從網頁設計延伸的 AI 預設

- **DEV Community**〈Why every AI-built website looks the same: blame Tailwind's indigo-500〉<https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p>
  靛藍／紫色主色與 `#667eea → #764ba2` 漸層的來源。
- **uxdesign.cc**〈AI design isn't ugly, it's fluent, and that's the problem〉<https://uxdesign.cc/ai-design-isnt-ugly-it-s-fluent-and-that-s-the-problem-131b2f4eb78c>
  「流暢的中位數預設值」概念：問題不在醜，在於每個選擇都是最安全的平均值。
- **ux-skill wiki：Anti-AI-slop ban list** <https://github.com/Laith0003/ux-skill/wiki/Anti-AI-slop-ban-list>
  一份給 AI 的禁用清單：毛玻璃、Inter 字體、深底青色、置中 hero + 三張等寬卡片、相同結構的「圖示 + 小標 + 文字」卡片。本專案的寫法參考了它「禁止 + 替代」的格式。

### 英文：AI 寫作的痕跡

- **TechCrunch** 介紹 Wikipedia〈Signs of AI writing〉<https://techcrunch.com/2025/11/20/the-best-guide-to-spotting-ai-writing-comes-from-wikipedia/>
  三點排比（rule of three）、「not only … but also」、「it's not X, it's Y」、空洞的重要性宣稱、結尾總結句。
- **Pangram**〈Signs of AI writing〉<https://www.pangram.com/signs-of-ai-writing>
  以語料統計 AI 文字相對人類文字的出現倍數：AI 慣用詞與 Markdown 格式約 12 倍、破折號約 10 倍、條列約 9 倍、三點排比約 4 倍、「not just X but Y」約 3 倍。也提到破折號這個訊號正在減弱（模型被調整過）。規則只限制「一頁最多一次」，沒有全面禁止。

### 中文

- **104 職場力**〈避免 AI 簡報常見錯誤〉<https://blog.104.com.tw/avoid-ai-presentation-mistakes/>
  AI 傾向把一頁塞滿，應該拆頁；每個數字都要查證；檢查重複與遺漏。
- **104 職場力**〈用 AI 做簡報故事線〉<https://blog.104.com.tw/ai-work-07-presentation-storyline/>
  標題寫結論，串起來就是故事線。規則「把所有標題串起來讀」的來源。
- **經理人**〈AI 簡報〉<https://www.managertoday.com.tw/articles/view/72669>
  限制字數、列出禁用詞、一頁一個重點；裝飾性的漸層與分隔線會降低專業感。
- **數位時代**〈AI 寫作風格特徵與避免方法〉<https://www.bnext.com.tw/article/89827/ai-writing-style-unique-features-avoiding-tips>
  假真誠的開場、諮商師口吻、「這不是 X，這是 Y」句型。
- **NOWnews**（轉述《經濟學人》分析）<https://www.nownews.com/news/6863328>
  對比句與三點排比偏多；中文 AI 文字在中英文、數字之間加半形空格的比例偏高。後者因為台灣有些團隊本來就這樣寫，規則只要求「整份一致」，沒有禁止。
- **新頭殼**〈AI 中文的對岸用語〉<https://newtalk.tw/citizen/view/71102>
  品質／資訊／軟體／影片等詞被寫成對岸用法；「落地」「對接」這類業務用語；「在這個議題上」這類填充句；作為／做為混用。台灣用語對照表的主要來源。

### 結尾頁與圖表

- **Manner of Speaking**〈Two slides you can lose〉<https://mannerofspeaking.org/2010/08/30/two-slides-you-can-lose/>
- **PolicyViz**〈Ending the "thank you" ending slide〉<https://policyviz.com/2023/11/10/ending-the-thank-you-ending-slide/>
- **Poll Everywhere**〈Questions slide〉<https://blog.polleverywhere.com/questions-slide-ppt>
  三篇都主張「謝謝」「Questions?」頁浪費了觀眾注意力最集中的最後一刻，應該留下結論與下一步。`layouts/G_closing.svg` 因此改成「結論 + 下一步 + 聯絡方式」，linter 也會對只有致謝的結尾頁發出警告。
- **Google Developers**〈Visualization traps〉<https://developers.google.com/machine-learning/guides/data-traps/visualization-traps>
  不用 3D、圓餅圖的比較問題、圖表垃圾（chartjunk）；標示單位與來源。

## 三、哪些項目做成自動檢查

只有「看文字就能判斷」且誤判成本低的項目才做成 `--preview` 警告（`utils/lint/design_linter.js`），版面與色彩的品味判斷留給 AI 自我檢查與停頓點 2 的使用者確認：

| 檢查 | 判斷方式 | 為什麼只是警告 |
|---|---|---|
| 流行語 | 文字含清單中的詞 | 引用、專有名詞可能合理 |
| AI 句型 | 「不是…而是」「不僅…更」等出現的次數 | 偶爾一次是正常寫法 |
| 對岸用語 | 對照表中的詞 | 觀眾可能就在中國大陸 |
| 中文旁的半形標點 | 中文字後緊接 `, : ; ? !` | 程式碼、網址等例外 |
| emoji | Unicode 表情符號範圍 | 使用者可能刻意要求 |
| 只有致謝的結尾頁 | 最後一頁的文字只有謝謝／Q&A 類詞語 | 使用者可能指定 |

## 四、刻意沒有採用的建議

- **全面禁止破折號、條列**：Pangram 的倍數很高，但簡報本來就以條列為主，全面禁止會讓版面更難用。改成限制數量與要求長短變化。
- **禁止 Inter 等特定字體**：本專案預設是微軟正黑體與 Arial，與網頁設計的情境不同，沒有列入。
- **「中英文之間不要加空格」**：只是觀察到的傾向，台灣不少團隊的寫作規範本來就加空格。改為「整份一致」。
