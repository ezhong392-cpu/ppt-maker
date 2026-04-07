# [L7] Collaboration - 協作與註解

本層級定義了多使用者協作中產出的評論與作者數據。

## 核心文檔
- **[collaboration_comments.md](collaboration_comments.md)**: 
  - `commentAuthors.xml`: 作者註冊列表。
  - `commentsN.xml`: 評論文本與座標 (`p:pos`)。

> [!IMPORTANT]
> **作者 ID 一致性**：
> 在生成的每張投影片評論中，`authorId` 必須在全域 `commentAuthors.xml` 中已定義，否則將導致 XML 驗證錯誤。
