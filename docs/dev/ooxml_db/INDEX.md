# [INDEX] OOXML PresentationML 層級式數據庫 (V2.0)

本資料庫記錄 `ppt-maker` 的 OOXML 部件、封裝關聯與 PowerPoint 相容性。格式以 ECMA-376 和 Microsoft Office 擴充規格為參考。SVG 與 JSON 的使用方式見 [PPTX 進階功能指南](../../PPTX_ADVANCED_FEATURES.md)，動畫語法見 [動畫與轉場語法](../../MOTION_SYNTAX.md)。

## 🚀 最小可行性簡報 Checklist (Minimum Presentation Checklist)
在生成任何 `.pptx` 檔案前，必須確保以下部件完整且關聯正確：
- [ ] `presentation.xml` (Presentation part) - 根結構
- [ ] `presProps.xml` (Presentation Properties part) - 隱式關聯
- [ ] `slideMaster.xml` (Slide Master part) - 顯式關聯
- [ ] `slideLayout.xml` (Slide Layout part) - 顯式關聯
- [ ] `theme.xml` (Theme part) - 樣式基礎
- [ ] *至少備有一頁* `slide.xml` (Slide part) - 顯式關聯

---

## 📂 數據庫樹狀目錄

- [01_Package_Layer/](01_Package_Layer/) (OPC 封裝與關聯體系)
    - `content_types.md`: [Content_Types].xml - MIME 類型映射。
    - `rels_definitions.md`: 關係定義：**隱式 (Implicit) vs 顯式 (Explicit)** 關聯與 **TargetMode** 對照表。
- [02_Context_Storage/](02_Context_Storage/) (全域 Context 與根元素)
    - `theme_master.md`: 根元素 `<a:theme/>`。
    - `presentation_props.md`: 根元素 `<p:presentationPr/>`。
    - [放映導覽、章節與自訂放映](02_Context_Storage/show_navigation.md)
    - `slide_size_config.md`: 座標換算規則 (EMUs/Inches)。
    - `view_props.md`: `<p:viewPr>`。
    - `core_app_props.md`: 中繼資料規範。
- [03_Inheritance_Hierarchy/](03_Inheritance_Hierarchy/) (母片與繼承核心)
    - `01_slide_master.md`: `<p:sldMaster/>`。
    - [多套母片與原生範本匯入](03_Inheritance_Hierarchy/master_package.md)
    - `02_slide_layout.md`: `<p:sldLayout/>`。
    - `03_slide_root.md`: `<p:sld/>`。
    - `placeholder_mechanics.md`: **`<p:ph>`：idx 與 type 繼承核心規則**。
    - `table_styles.md`: `<a:tblStyleLst>` 樣式庫。
- [04_Drawing_ML_Elements/](04_Drawing_ML_Elements/) (視覺元素細節)
    - `01_Shape_Tree/geometry_and_props.md`: 空間變換 (`xfrm`) 與幾何預設。
    - `02_Text_Body/text_body_styles.md`: 段落 (`p`)、字體 (`rPr`) 與 **繁體中文 (CJK)** 支持。
    - `03_Graphic_Frames/pic_and_tbl.md`: 圖片嵌入 (`pic`) 與表格結構 (`tbl`)。
    - `Advanced_Frames/advanced_frames.md`: 圖表 (`chartSpace`) 與 SmartArt (`dataModel`)。
- [05_Data_Mapping_Nodes/](05_Data_Mapping_Nodes/) (冷熱分離)
    - `static_mapping.json`: **冷資料** - API 屬性對照表。
    - `dynamic_mapping.json`: **熱資料** - XML Timing 與動畫序列。
    - `mapping_logic_guide.md`: 計算模式與分層導引。
- [06_Supplemental_Views/](06_Supplemental_Views/) (輔助視圖)
    - `notes_and_handouts.md`: 備忘錄 (`notes`) 與講義 (`handout`) 結構。
- [07_Collaboration/](07_Collaboration/) (協作與註解)
    - `collaboration_comments.md`: 作者註冊 (`cmAuthorLst`) 與評論清單 (`cmLst`)。

---
> [!TIP]
> 當遇到不確定的 XML 標籤時，AI 應優先檢索此資料庫以確保結構合法。
