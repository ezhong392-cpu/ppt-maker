# [03] 版面配置 (Slide Layout) - p:sldLayout

`p:sldLayout` 是特定類型的投影片模板（如：標題頁、雙欄比較頁），它繼承自母片，並定義了佔位符的空間佈局。

## 1. 根元素與命名空間 (Root Element)

*   **根元素**：`<p:sldLayout>`
*   **命名空間**：`xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`

---

## 2. 核心架構元件

### 佔位符定義 (Placeholder Definition - `<p:ph/>`)
這是 Layout 的關鍵。它指明了對應到母片中哪個 `type` 與 `idx`。
- **冷熱分離提示**：常見的版面名稱與其佔位符編號，建議儲存在 `template_coordinates_db.json` 以便快速讀取。

### 用戶介面提示 (User Interface Hints - `<p:userType/>`)
定義了版面在 PowerPoint 界面中的名稱（如 "標題與內容"）。

---

## 3. 繼承模型 (Inheritance)

- **顯式覆蓋**：若 Layout 中定義了標題位置為置中，這會覆蓋母片原本的靠左對齊。
- **物件共用**：Layout 不需要重新繪製 Logo，它會自動讀取母片的 `<p:cSld/>` 背景。

> [!CAUTION]
> **AI 安全守則**：
> 1. 版面配置必須與一個 `sldMaster` 建立顯式關聯 (`r:id`)。
> 2. 當 AI 需要新增投影片時，必須先確認目地版面 (Layout) 是否已在 `[Content_Types].xml` 註冊。
