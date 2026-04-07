# [01] 內容類型 (Content Types) - [Content_Types].xml

`[Content_Types].xml` 位於套件根目錄，定義了所有內部部件 (Parts) 的 MIME 類型及結構。這是解決「找不到投影片」或「檔案類型不符」錯誤的首要檢查點。

## 1. 預設副檔名 (Defaults)
所有封裝組件通用的基礎類型：
- `.xml` ➔ `application/xml`
- `.rels` ➔ `application/vnd.openxmlformats-package.relationships+xml`

---

## 2. 簡報核心部件應有的 MIME 類型 (Overrides)

AI 在產生或驗證 `[Content_Types].xml` 時，必須使用以下精確字串：

| 部件 (Part) | 根元素 | MIME 類型 (Type) |
| :--- | :--- | :--- |
| **Presentation** | `<p:presentation>` | `application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml` |
| **Slide** | `<p:sld>` | `application/vnd.openxmlformats-officedocument.presentationml.slide+xml` |
| **Slide Master** | `<p:sldMaster>` | `application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml` |
| **Slide Layout** | `<p:sldLayout>` | `application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml` |
| **Theme** | `<a:theme>` | `application/vnd.openxmlformats-officedocument.theme+xml` |
| **Notes Slide** | `<p:notes>` | `application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml` |
| **Notes Master** | `<p:notesMaster>` | `application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml` |
| **Handout Master** | `<p:handoutMaster>` | `application/vnd.openxmlformats-officedocument.presentationml.handoutMaster+xml` |
| **Table Styles** | `<a:tblStyleLst>` | `application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml` |

---

## 3. 實戰建議 (Best Practices)

- **唯一性**：每一頁 Slide 都必須在 `[Content_Types].xml` 中有一個對應的 `<Override/>` 標籤。
- **路徑敏感**：`PartName` 屬性必須以斜線 `/` 開頭（例如：`PartName="/ppt/slides/slide1.xml"`）。
- **遺漏後果**：若遺漏了 Slide 的 Override，PowerPoint 會在開啟時報錯並嘗試「修復」，這通常會導致該張投影片消失。

> [!IMPORTANT]
> **AI 除錯提示**：
> 當你生成的 PPTX 檔案損毀時，請先檢查 `[Content_Types].xml`。如果 MIME 類型中含有 `vml` 文字，即代表使用了過時規範，請修正為上述 Modern XML 類型。
