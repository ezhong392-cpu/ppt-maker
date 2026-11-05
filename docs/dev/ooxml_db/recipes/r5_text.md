# 配方 R5：文字 / 標題 / Emoji (Text)

## 辨識條件
- `item.type === 'text'`
- **無論任何情況，文字永遠是 OOXML 原生**
- 包含：標題、副標、內文、標籤、emoji、數字、marker

---

## 鐵律：文字不截圖

```
type === 'text'
    → 永遠 OOXML_TEXT
    → 永遠 addText()
    → 不需要查黑名單
    → 不需要查其他配方
```

> [!IMPORTANT]
> **Emoji 也是文字！** Unicode emoji 直接放進 `addText()` 的 content 欄位。
> pptxgenjs 會正確將 emoji 寫入 OOXML，PowerPoint 能正常顯示。

---

## 標準寫法

```javascript
const lines = String(content).split('\n');
const textBlocks = lines.map((line, idx) => ({
    text: line,
    options: { breakLine: idx < lines.length - 1 }
}));

slide.addText(textBlocks, {
    x: toInX(x_px),
    y: toInY(y_px),
    w: toInX(w_px),
    h: toInY(effectiveH_px),     // 應比實際內容稍高，防截斷
    fontSize: toPt(fontSize_px), // toPt = px * 7.5 * 72 / 1080
    color: 'HEX6',               // 不含 #
    fontFace: 'Microsoft JhengHei',  // 中英文通用
    align: 'left',               // 'left' | 'center' | 'right'
    bold: false,
    valign: 'top',
    wrap: true,
    margin: 0,
    lineSpacingMultiple: 1.2,
    paraSpaceAfter: 0,
    paraSpaceBefore: 0,
});
```

---

## manifest 模板

### 一般文字
```json
{
  "id": "txt-hero-title",
  "renderAs": "OOXML_TEXT",
  "evidence": "recipes/r5_text.md → type=text → always native addText()",
  "ooxml": {
    "x_px": 160, "y_px": 120,
    "w_px": 1200, "h_px": 250,
    "content": "產品發表會",
    "fontSize_px": 180,
    "color": "FFFFFF",
    "fontFace": "Microsoft JhengHei",
    "bold": true,
    "align": "left",
    "lineHeight": 1.1
  }
}
```

### 含 emoji 的文字
```json
{
  "id": "txt-emoji-label",
  "renderAs": "OOXML_TEXT",
  "evidence": "recipes/r5_text.md → emoji is plain text → addText() handles unicode",
  "ooxml": {
    "x_px": 160, "y_px": 400,
    "w_px": 600, "h_px": 80,
    "content": "🚀 啟動計畫",
    "fontSize_px": 48,
    "color": "00FFD1",
    "fontFace": "Microsoft JhengHei",
    "bold": false,
    "align": "left"
  }
}
```

### 多行文字（用 \n 分行）
```json
{
  "id": "txt-body-list",
  "renderAs": "OOXML_TEXT",
  "evidence": "recipes/r5_text.md → multiline via \\n split",
  "ooxml": {
    "x_px": 200, "y_px": 500,
    "w_px": 800, "h_px": 300,
    "content": "第一點說明\n第二點說明\n第三點說明",
    "fontSize_px": 48,
    "color": "E6EDF3",
    "fontFace": "Microsoft JhengHei",
    "align": "left",
    "lineHeight": 1.4
  }
}
```

---

## 字體規範

| 字體名稱 | 適用 | 說明 |
|---|---|---|
| `Microsoft JhengHei` | **預設（強制）** | 繁體中文 + 英數，Windows 內建 |
| `Microsoft JhengHei Light` | 細體標題 | 同上，更輕盈 |
| `Courier New` | 程式碼片段 | 等寬字體 |

> [!CAUTION]
> 禁止使用 `Outfit`、`Inter`、`Calibri` 等非系統字體，
> 在 PowerPoint 中無法正確渲染中文。

---

## CSS → OOXML 換算

| CSS | pptxgenjs | 換算 |
|---|---|---|
| `font-size: Xpx` | `fontSize: toPt(X)` | toPt = X × 7.5 × 72 / 1080 |
| `color: #HEX` | `color: 'HEX'` | 去掉 `#` |
| `color: rgba(R,G,B,A)` | `color: hex(R,G,B)` | A 轉 `transparency` |
| `font-weight: bold` | `bold: true` | |
| `text-align: center` | `align: 'center'` | left/center/right |
| `line-height: 1.4` | `lineSpacingMultiple: 1.4` | |
| `opacity: 0.X` | `transparency: (1-0.X)*100` | 文字透明度 |

---

## 文字高度計算（防截斷）

```javascript
const numLines = (content.match(/\n/g) || []).length + 1;
const lineHeight = opt.lineHeight || 1.2;
const estimatedH = fontSize_px * numLines * lineHeight * 1.4;
const effectiveH = Math.max(opt.h_px || 100, estimatedH);
```

---

## 證據路徑
- `04_Drawing_ML_Elements/02_Text_Body/` → `a:txBody`, `a:p`, `a:r`, `a:rPr`
- `static_mapping.json` → `text.sz`, `text.bold`, `text.align`
- `pptxgenjs/types/index.d.ts: TextPropsOptions` → 完整文字屬性
