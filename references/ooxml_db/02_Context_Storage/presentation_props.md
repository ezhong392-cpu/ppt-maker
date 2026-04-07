# [02] 簡報內容屬性 (Presentation Properties) - presProps.xml

`presProps.xml` 定義了簡報全域的執行與顯示偏好，這是從底層控制簡報行為（如自動循環播放、顏色快取）的核心檔案。

## 1. 根元素與命名空間 (Root Element)

*   **根元素**：`<p:presentationPr>`
*   **命名空間**：`xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`

---

## 2. 核心子元素與結構

AI 在產生此 XML 時必須包含以下關鍵結構：

### 播放設定 (Show Properties - `<p:showPr/>`)
定義簡報放映時的行為。
- `loop="1"`: 自動循環播放。
- `showScrollbar="0"`: 隱藏捲軸。

### 顏色快取 (Color MRU - `<p:clrMru/>`)
主辦公軟體記錄最近使用的顏色清單。雖然對檔案結構非必要，但能加快編輯器的開啟速度。

### 擴展列表 (Extension List - `<p:extLst/>`)
用於存放未來擴展屬性。若缺漏此節點，某些自定義編輯器可能會失效。

---

## 3. PptxGenJS 關聯

在 `PptxGenJS` 中，大部分 `presProps.xml` 的屬性由引擎自動封裝，但當你需要處理「非標準播放行為」或「鎖定檢視模式」時，必須透過腳本注入相關 XML 節點。

> [!WARNING]
> **AI 除錯提示**：
> 如果您手動生成的 `presProps.xml` 損毀，通常是因為遺漏了必須的 `p:` 命名空間前綴，或 `<p:presentationPr>` 內部的子標籤順序與 XSD 驗證不符。
