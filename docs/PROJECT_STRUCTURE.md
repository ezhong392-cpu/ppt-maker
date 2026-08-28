# PPT-Maker Project Structure (V5)

本專案採用嚴格的「SVG-First Design + OOXML Native Compilation」架構。
所有資料夾與檔案路徑必須嚴格遵守以下定義，引擎 (`engine.js`) 僅認可此處定義之路徑。

> **ℹ️ 核心技能指南參考**
> - 流程控制請參閱 `docs/COMMANDER.md`
> - 語法限制請參閱 `docs/SVG_SAFE_SUBSET.md`
> - **設計品質限制與排版邏輯請參閱 `docs/DESIGN_MASTER_GUIDE.md`**

```text
{ProjectRoot}/                              ← 簡報專案根目錄
│
├── user_images/                            ← 使用者提供的圖片素材（AI 唯讀，用於插入簡報）
│
├── assets/                                 ← 🎨 視覺資產庫（階段三產出，全 SVG）
│   ├── elements/                           ← Step 1：出現在頁面上的每個語意單元（除了純文字以外），包含所有 Icon、裝飾品、幾何圖形等都必須在此分類存放與記錄。
│   │   ├── slide_1/                        ← 必須以 slide_n 作為資料夾分類！
│   │   │   ├── {elem_id}.svg                  
│   │   │   └── index.md                    ← 該頁零件清單索引與用途記錄
│   │   └── slide_2/
│   ├── preview_slides/                     ← Step 2：頁面級 SVG 組裝完成稿 (設計草稿)
│   │   └── slide_{n}.svg                  
│   └── provenance.md                       ← Step 3：設計來源追溯表（記錄每一個物件 SVG 畫法或素材來源的「原始網站網址」，絕對不可以只寫該物件現在被存在哪裡）。
│
├── scratch/                                ← 🧠 AI 工作區（草稿與中間文件）
│   ├── blueprints/                         ← 階段二：文字大綱與畫面設計企劃
│   │   ├── outline.md                      ← 逐頁文字稿
│   │   └── design_system_and_brief.md      ← 畫面設計系統（網格、字級、色彩）與逐頁佈局描述
│   ├── content/                            ← 設計規格與風格文件（僅限 Icon 引擎內部作業檔）
│   │   ├── icon_page_{n}_roster.md         ← (Icon Engine) 該頁圖示的語意錨點與一致性審查表
│   │   └── icon_design_plan.md             ← (Icon Engine) 單一圖示的幾何與光影規劃藍圖
│   └── audit/                              ← 階段四：轉譯審核報告
│       └── compile_report.md               ← SVG 轉 OOXML 的逐元素結果報告
│
├── render_manifest.json                    ← ⚙️ 引擎驅動主檔（紀錄轉譯指示）
│
└── outputs/                                ← 🚀 引擎產出區
    ├── temp/                               ← 引擎中間產物（隨時可清除）
    │   └── cache/                          ← 圖片處理暫存區
    ├── audits/                             ← PPTX 真實渲染截圖（AI 必須將此處產出的簡報真實截圖，與 assets/preview_slides/slide_{n}.svg 進行比對，確認狀態是否完全一致）。
    │   └── pptx_slide_{n}.png
    └── presentation.pptx                   ← 最終 PPTX 產出
```

## 🔒 資料夾讀寫規範

1. **`assets/` (資產庫)**
   - AI 在 **階段三 (Asset Generation)** 負責建立與寫入。
   - 所有的設計都必須是 `.svg` 格式，並且嚴格遵守 `docs/SVG_SAFE_SUBSET.md` 規範。
   - `engine.js` 在編譯時，僅從此處讀取設計稿進行轉譯。

2. **`scratch/` (草稿區)**
   - AI 專屬的思考與企劃存放區。所有中介規劃（文字稿、排版描述）必須寫入此區。

3. **`outputs/` (引擎產出)**
   - **禁止 AI 手動修改**此資料夾內的檔案。
   - 最終簡報檔 `presentation.pptx` 完全由 `engine.js` 根據 `assets/preview_slides/` 的 SVG 編譯生成。

## ⚠️ 嚴格禁止的舊路徑

為確保專案乾淨，嚴禁建立或使用以下舊版遺留路徑：
- `outputs/assets/` (已統一移至根目錄 `assets/`)
- `.sandbox/`
- `temp_harvest/`
- `outputs/assets/working_copies/` 
- `outputs/assets/screenshots/`
