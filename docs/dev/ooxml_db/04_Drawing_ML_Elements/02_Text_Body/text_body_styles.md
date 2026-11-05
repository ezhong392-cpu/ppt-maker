# [04] 文字與列表樣式 (Text Body Styles) - a:txBody / a:p / a:r

`txBody` 定義了跨多個段落、帶有格式化文本（Runs）以及九層清單層次 (List Levels) 的文本結構。

## 1. 段落屬性 (Paragraph Properties - `<a:pPr>`)

定義段落的全域行為。
- **對齊方式 (`algn`)**：`l` (左), `ctr` (中), `r` (右), `just` (對齊)。
- **行距 (`lnSpc`)**：使用 `<a:spcPct val="120000"/>` 代表 1.2 倍行高。
- **段前/段後間距 (`spcBef` / `spcAft`)**：同使用 `spcPct` 或固定 `spcPts` (點數)。

---

## 2. 文本片段屬性 (Run Properties - `<a:rPr>`)

這是控制字體外觀的最細粒度單位。
- **字體大小 (`sz`)**：以 1/100 點為單位。其值須乘以 100（例如：14pt ➔ `sz="1400"`）。
- **色彩 (`uFill`)**：通常包含 `<a:solidFill><a:srgbClr val="000000"/></a:solidFill>`。
- **布林值屬性**：`b` (粗體), `i` (斜體), `u` (底線), `strike` (刪除線)。
- **字體名稱 (`latin`, `ea`, `cs`)**：
  - `latin`: 西方字體 (e.g., Calibri)。
  - `ea` (East Asian): **CJK 字體 (e.g., Microsoft JhengHei)**。這是防止繁體中文亂碼的最重要屬性。

---

## 3. 列表層階 (List Levels - `<a:lvl>`)

OOXML 支援 9 層項目符號清單。
- **縮排 (`marL`)**：段落左邊緣的邊距。
- **懸掛縮排 (`indent`)**：項目符號相對於首行的距離。
- **符號定義 (`buChar` / `buAutoNum`)**：
  - `<a:buChar char="•"/>`: 指定特定符號。
  - `<a:buAutoNum type="arabicPeriod"/>`: 數字編號形式。

> [!CAUTION]
> **AI 安全守則**：
> 1. **CJK 的重要性**：當生成的文字包含中文字元時，必須確保 `<a:rPr>` 中包含 `<a:ea typeface="Microsoft JhengHei"/>`。
> 2. **段落結束**：每個 `<a:p>` 結尾應具備 `<a:endParaRPr>` 以確保下一個段落繼承正確的字體樣式。
