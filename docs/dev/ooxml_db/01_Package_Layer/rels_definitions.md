# [01] 關係定義 (Relationships) - OPC 核心架構

在 Open XML 中，關係 (Relationship) 定義了來源部件 (Source Part) 與目標資源 (Target Resource) 之間的連接邏輯。

## 1. 顯式與隱式關聯 (Explicit vs. Implicit)

AI 在編寫 XML 時，必須根據下表決定是否需要在標籤中使用 `r:id`：

### 顯式關聯 (Explicit Relationships)
*   **特性**：在來源 XML 標籤內明確宣告 `Id`（例如：`<p:sldId r:id="rId2"/>`）。此 ID 直接對應到 `.rels` 檔案中 Relationship 項目的 ID。
*   **關鍵範例**：
    *   **Presentation ➔ Slide Master**：簡報根節點必須顯式參照母片。
    *   **Presentation ➔ Slide**：簡報根節點必須顯式參照每一頁投影片。
    *   **Slide Master ➔ Slide Layout**：母片必須顯式參照其擁有的版面配置。
    *   **Hyperlinks**：網址與指定頁跳轉有明確關聯。相對跳頁與自訂放映可用 PowerPoint 動作字串，見 [放映導覽](../02_Context_Storage/show_navigation.md)。

### 隱式關聯 (Implicit Relationships)
*   **特性**：在來源 XML 標籤內通常不需要寫 `r:id`，關係是透過節點標籤本身隱含定義的。
*   **關鍵範例**：
    *   **Presentation ➔ Presentation Properties**：如 `presProps.xml`，由結構隱含定義。
    *   **Slide ➔ Slide Layout**：投影片參照其版面配置時，底層關聯是隱式的。
    *   **Presentation/Master/Notes ➔ Theme**：對主題 (`theme.xml`) 的參照多為隱式。

---

## 2. 目標模式 (TargetMode: Internal vs. External)

這是決定 OPC 封裝完整性的關鍵屬性。

| 目標模式 | 說明 | 適用對照 |
| :--- | :--- | :--- |
| **Internal** | 目標位於同一個 ZIP 套件（.pptx）內部。 | Slides, Masters, Layouts, Themes, Fonts (Embedded)。 |
| **External** | 目標位於套件外部（網路或外部路徑）。 | Web 連結、外部工作表 (Excel)、外部媒體檔案。 |

> [!CAUTION]
> **AI 安全守則**：
> 1. 當產生投影片與母片索引時，請務必手動遞增 `rId` 並確保與 `.rels` 中的 ID 絕對匹配。
> 2. 內部關聯可省略 `TargetMode`，預設為 `Internal`。相對路徑以來源部件所在目錄為基準。

---

## 3. 實戰對照表 (AI Checklist)

| 來源 ➔ 目標 | 關聯類型 | TargetMode | 根元素標籤範例 |
| :--- | :--- | :--- | :--- |
| Presentation ➔ Slide | Explicit | Internal | `<p:sldId r:id="..."/>` |
| Slide Master ➔ Slide Layout | Explicit | Internal | `<p:sldLayoutId r:id="..."/>` |
| Presentation ➔ Theme | Implicit | Internal | 由 `presentation.xml.rels` 定義 |
| Text ➔ Web Link | Explicit | External | `<a:hlinkClick r:id="..."/>` |
| Slide ➔ Notes | Implicit | Internal | 由 `slide1.xml.rels` 定義 |
