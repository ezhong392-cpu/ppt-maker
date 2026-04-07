# [07] 協作與評論 (Collaboration & Comments) - p:cmLst / p:cmAuthorLst

這部分定義了多人在投影片上留下的標註與討論內容。

## 1. 評論作者列表 (Comment Authors - `<p:cmAuthorLst>`)

儲存在 `commentAuthors.xml` 中，是簡報中所有評論者的中央註冊處。
- **`<p:cmAuthor id="..." name="..." initials="..." colorIndex="...">`**：
  - `id`: 在整個簡報中唯一。
  - `name`: 作者全名。
  - `initials`: 作者姓名縮寫。

---

## 2. 評論內容 (Comments - `<p:cmLst>`)

投影片層級的 XML (`commentsN.xml`)，存儲具體的評論文本。
- **`<p:cm authorId="..." dt="..." idx="...">`**：
  - `authorId`: 指向 `commentAuthors.xml`。
  - `dt`: 評論時間戳。
- **`<p:pos x="..." y="..."/>`**：評論方塊在投影片上的 EMU 坐標點。
- **`<p:text>`**：評論的文本內容。

---

## 3. 回覆鏈 (Comment Threads)

在現代 Office 版本中，評論支援回覆功能。
- **`<p15:threadedComments>`** (擴充標籤)：
  - 用於管理評論之間的父子關係。

> [!CAUTION]
> **AI 安全守則**：
> 1. 當需要生成評論時，確保 `authorId` 在 `commentAuthors.xml` 中已註冊。
> 2. `PptxGenJS` 本身對評論的支援有限，手動生成評論通常用於高級導出任務或系統集成。
