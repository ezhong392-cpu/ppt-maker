# [L1] Package Layer - OPC & Relationships

本層級定義了 Open Packaging Conventions (OPC) 的核心封裝邏輯與部件關聯。

## 核心文檔
- **[rels_definitions.md](rels_definitions.md)**: 
  - 顯式 (Explicit) vs 隱式 (Implicit) 關聯。
  - **rId** 分配與 XML 標籤內的參照。
  - **TargetMode** (Internal / External) 規範。
- **[content_types.md](content_types.md)**: 
  - `[Content_Types].xml` 中的 MIME 類型定義。
  - 確保所有自定義部件具備正確的 `ContentType` 與 `Extension`。

> [!IMPORTANT]
> 指揮官在最後驗收階段必須確保每一頁 `slide.xml` 在 `_rels/slideN.xml.rels` 中有正確的佈局關聯。
