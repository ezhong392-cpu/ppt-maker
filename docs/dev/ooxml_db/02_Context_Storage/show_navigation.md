# 放映導覽、章節、隱藏頁與自訂放映

這些功能涉及投影片的物件、投影片根元素與簡報根元素。使用方式見 [放映導覽與自訂放映](../../../PPTX_ADVANCED_FEATURES.md#放映導覽與自訂放映)，封裝由 [slide_show.js](../../../../utils/pptx/slide_show.js) 處理。

| 功能 | 寫入位置 | 參照方式 |
| --- | --- | --- |
| 外部網址 | 物件的 `p:cNvPr/a:hlinkClick` | 來源投影片的 `.rels`，類型為 `hyperlink`，`TargetMode="External"` |
| 跳到指定投影片 | `a:hlinkClick action="ppaction://hlinksldjump"` | 來源投影片的 `.rels`，類型為 `slide`，指向同一封裝內的目標投影片 |
| 下一頁、上一個看過的頁面、結束放映等動作 | `a:hlinkClick action="ppaction://hlinkshowjump?jump=…"` | 原生動作使用空的 `r:id=""`，無須新增關聯 |
| 連往自訂放映 | `a:hlinkClick action="ppaction://customshow?id=0&amp;return=true"` | `id` 對應 `p:custShow/@id`，使用空的 `r:id=""` |
| 自訂放映及播放順序 | `ppt/presentation.xml` 的 `p:custShowLst/p:custShow/p:sldLst/p:sld` | 每個 `p:sld/@r:id` 對應 **`presentation.xml.rels`**，依清單順序播放 |
| 章節 | `p:presentation/p:extLst/p:ext/p14:sectionLst` | 指定擴充 URI `{521415D9-36F7-43E2-AB2F-B90AF26B5E84}`。`p14:sldId/@id` 對應 **`p:sldId/@id`**；章節本身另有 GUID |
| 隱藏頁 | 該頁的 `p:sld/@show="0"` | 投影片仍留在簡報清單中，可由明確連結或自訂放映開啟 |

例如，來源頁的按鈕可包含 `<a:hlinkClick r:id="rId3" action="ppaction://hlinksldjump"/>`，而同一頁的 `.rels` 把 `rId3` 指向 `slide20.xml`。互動目錄可用多個這類物件組成。編譯時先依 `presentation.xml` 的投影片清單解析來源檔名，避免把檔案名稱、頁序、數字 ID 與關聯 ID 混用。

## PowerPoint 相容性與驗收

- 桌面 PowerPoint 實際放映已驗證第 21 頁順播到第 23 頁會略過第 22 頁，直接跳頁及「備用頁放映」都能顯示第 22 頁。兩頁自訂放映依第 21、20 頁播放，播完返回第 19 頁的目錄。
- 驗收順播略過隱藏頁時使用放映的下一頁操作。測試中，對「下一頁」動作呼叫 `Hyperlink.Follow()` 會落到實體下一頁，因此驗收簡報把「前往終點」做成直接跳頁。
- 外部網址從放映中觸發，已核對 PowerPoint 讀到的網址。「上一個檢視」和「結束放映」已核對原生動作設定。
- 相容性測試曾發現，插入章節與自訂放映時同時重排 PptxGenJS 生成的 `p:notesMasterIdLst`，驗收檔會被桌面 PowerPoint 拒絕開啟。現行後處理只插入放映所需的節點，保留原本的備忘稿母片位置。這是此編譯流程的實測結果。

規格參考 [ECMA-376](https://ecma-international.org/publications-and-standards/standards/ecma-376/) · [PowerPoint 點擊動作](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-oe376/7ff3db24-b7b9-4ffe-aa78-3ec47cab2489) · [章節擴充範例](https://learn.microsoft.com/en-us/openspecs/office_standards/ms-pptx/5bd8a237-8753-4d05-b757-c5e84e5d1ba6) · [自訂放映結構](https://learn.microsoft.com/en-us/office/open-xml/presentation/working-with-presentation-slides)。
