# 多套母片與原生範本匯入

## 封裝關聯

`ppt/presentation.xml` 的 `p:sldMasterIdLst/p:sldMasterId/@r:id` 透過簡報的 `.rels` 登錄每一套母片。母片的 `p:sldLayoutIdLst/p:sldLayoutId/@r:id` 透過母片的 `.rels` 登錄該母片的版面。各版面的 `.rels` 再指回母片，投影片則由自己的 `.rels` 指向選用的版面。母片透過自己的 `.rels` 的 `theme` 關聯取得色票、字型與效果。

維護 [母片編譯](../../../../utils/pptx/slide_master.js) 與 [範本匯入](../../../../utils/pptx/import_master.js) 時，同步核對下列項目。

- 每套生成的母片只列出自己擁有的版面，並使用自己的主題。PptxGenJS 的 `defineSlideMaster()` 在這個流程中先建立可供指派的版面，獨立的 `slideMasterN.xml` 由編譯器在後處理時建立。
- 匯入 16:9 PPTX／POTX 時，以來源 `p:sldMasterIdLst` 的次序選出一套母片。複製整套版面及其引用的內部部件，把內部 `Target` 重寫成相對於目的部件的路徑。來源投影片不會作為輸出頁；目前遇到母片資源內直接連到來源投影片的情況會回報錯誤。
- 各部件保有自己的 `rId` 範圍。匯入後要重新配置母片和版面的數字 ID，並檢查每個實際新增部件的 `[Content_Types].xml` 宣告。

## PowerPoint 相容性與驗收

曾因匯入版面數字 ID 與輸出撞號，或因 PptxGenJS 已留下不存在的母片型別宣告、後處理又重複寫入同一條 `Override`，導致 PowerPoint 拒絕開啟。現行編譯器會重新配置 ID 並先移除這些空殼宣告。驗收簡報已在 PowerPoint 實際換色、移動匯入的 Logo 並儲存重開，示範 POTX 的 11 個版面完整保留。另有 96 頁、6 套母片、36 個版面的逐頁渲染驗證。

實際使用方式見 [進階母片設定](../../../PPTX_ADVANCED_FEATURES.md#進階母片設定)。結構參考 [Slide Master](https://learn.microsoft.com/en-us/office/open-xml/presentation/working-with-slide-masters)。
