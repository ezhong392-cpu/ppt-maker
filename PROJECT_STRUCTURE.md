# Project Structure Specification (專案目錄結構規範 V4.1)

為了避免簡報專案產出物與 Skill 核心程式碼混淆，並防止不同層級的資產相互污染，所有簡報專案必須嚴格遵守以下目錄結構。

## 📁 目錄結構樹

```
{ProjectRoot}/                          ← 簡報專案根目錄（由使用者指定，非 Skill 目錄）
│
├── templates/                          ← [新增] 使用者簡報設計範本放置區 (*.pptx)
│
├── render_manifest.json                ← AI 在 GATE 1 後產出，GATE 3 前不可修改
│
├── scratch/                            ← [唯讀鎖] GATE 2 之後 AI 不得修改以下子目錄內容
│   ├── template_dna/                   ← [新增] AI 解析範本萃取之設計 DNA 隔離區
│   │   ├── ingested_log.json           ← 已導入範本檔案 Hash 紀錄 (防重複解析)
│   │   ├── layout_db.json              ← 投影片佈局特徵與座標資料庫
│   │   └── aesthetic_archetypes.json   ← 主題色彩與字型 Archetypes 資料庫
│   ├── blueprints/                     ← GATE 0/1 視覺藍圖
│   │   ├── slide_{n}_vision.txt        ← [STAGE V] 視覺意圖宣言
│   │   └── slide_{n}_sketch.txt        ← [GATE 0] 版面草圖
│   ├── content/                        ← 文案、大綱與素材來源記錄
│   │   ├── slide_outline.md            ← 🛑 [GATE 0.5] 投影片文字大綱與詳細內容（使用者確認後唯讀）
│   │   ├── design_style.md             ← 🛑 [GATE 0.5] 設計風格意圖卡（使用者確認後唯讀）
│   │   └── svg_sources.md              ← Icon 素材來源 URL
│   └── audit/                          ← [引擎自動寫入] 文字健康報告
│       ├── gate31_health_report.md     ← GATE 3.1：資產完整性檢查報告
│       ├── gate31_patch_log.md         ← GATE 3.1：自動修補記錄
│       └── gate35_report.md            ← GATE 3.5：最終審核文字報告
│
└── outputs/                            ← [引擎寫入區]
    ├── assets/
    │   ├── designs/                    ← 🔒 SVG 設計稿原件（AI 確認後不可變）
    │   │   └── slide_{n}_design.svg
    │   ├── icons/                      ← Icon Engine 產出的 SVG icon
    │   │   └── {elem_id}.svg
    │   ├── screenshots/                ← Playwright 截圖「單一網頁元素」作為投影片素材
    │   │   └── {elem_id}.png           ← 例：截圖某個圖表或網頁區塊，嵌入投影片
    │   ├── generated/                  ← AI generate_image 產出
    │   │   └── {elem_id}.png
    │   └── working_copies/             ← 引擎操作用臨時副本（可被覆蓋）
    │       └── {filename}_work.svg
    ├── audits/                         ← 📸 PPTX 渲染截圖（GATE 3.5 品質比對用）
    │   └── pptx_slide_{n}.png          ← LibreOffice 渲染 PPTX 後的截圖，AI 比對設計稿用
    ├── temp/                           ← 引擎中間產物（可被清除）
    │   ├── audit_slide_{n}.html        ← GATE 2.5：Playwright 沙盒 HTML（整頁合成用）
    │   └── audit_slide_{n}.png         ← GATE 2.5：整頁合成預覽截圖（AI 自我審查，非最終稿）
    └── presentation.pptx               ← 最終產出
```

## 📸 PNG 職責一覽表（避免混淆）

| 目錄位置 | 檔案名稱 | 圖像層級 | 產生與使用者 | 產生時機 | 用途說明 |
|---|---|---|---|---|---|
| `outputs/assets/screenshots/` | `{elem_id}.png` | 單一網頁元素 | 引擎擷取，簡報引用 | GATE 2 | 作為簡報投影片中引用的**輸入素材**（如特定網頁表格或圖形區塊）。 |
| `outputs/temp/` | `audit_slide_{n}.png` | 整頁模擬預覽 | 引擎模擬，AI 比對 | GATE 2.5 | 使用瀏覽器將 SVG 與素材合成之整頁外觀，供 AI 自我審核佈局是否正確，為**臨時中間產物**。 |
| `outputs/audits/` | `pptx_slide_{n}.png` | 整頁真實渲染 | 引擎/LibreOffice 轉換，AI 比對 | GATE 3.5 | 真實 PPTX 頁面轉換之截圖，供 AI 最終比對 PPTX 實際表現與 SVG 設計原意是否一致。 |

## 🔒 已確認設計稿不可變原則限制
1. 任何對 `outputs/assets/designs/` 下的設計稿進行原地修改、寫入或覆蓋的行為均屬違規。
2. 引擎需要預處理或讀取設計稿時，必須先複製至 `outputs/assets/working_copies/` 下，並僅在工作副本上進行修改或轉換。
