# [L3] Inheritance Hierarchy - 母片與繼承體系

本層級定義了投影片各部件之間的層級依附與屬性繼承規則。

## 核心文檔
- [多套母片與原生範本匯入](master_package.md)
- **[01_slide_master.md](01_slide_master.md)**: 
  - `sldMaster` (根元素) 及其子標籤。
- **[02_slide_layout.md](02_slide_layout.md)**: 
  - `sldLayout` (根元素) 及其子標籤。
- **[03_slide_root.md](03_slide_root.md)**: 
  - `sld` (根元素) 及其子標籤。
- **[placeholder_mechanics.md](placeholder_mechanics.md)**: 
  - **`<p:ph>`** 的 `idx` 與 `type` 屬性映射規則。
- **[table_styles.md](table_styles.md)**: 
  - `tblStyleLst` 樣式管理規則。

> [!IMPORTANT]
> 任何投影片元素 (Shape/Text) 若不具備自己的屬性，則會向其 `sldLayout` 尋求繼承，最後回歸 `sldMaster`。
