# [L4] DrawingML Elements - 視覺細節

本層級定義了所有視覺組件與媒體框架。

## 01 Shape Tree / 幾何
- [geometry_and_props.md](01_Shape_Tree/geometry_and_props.md): 
  - `xfrm`: 2D Transform (空間座標與尺寸)。
  - `prstGeom`: 預設幾何圖形 (形狀定義)。
  - `spPr`: 填充 (`fill`) 與線條 (`ln`)。

## 02 Text Body / 文本
- [text_body_styles.md](02_Text_Body/text_body_styles.md): 
  - `p`: 段落屬性與對齊。
  - `rPr`: 文本字體樣式與 **CJK 渲染規則**。
  - `lvl`: 清單縮排層級。

## 03 Graphic Frames / 框架
- [pic_and_tbl.md](03_Graphic_Frames/pic_and_tbl.md): 
  - `pic`: 圖片 ID 關聯與裁剪。
  - `tbl`: 表格結構定義。

## Advanced Frames / 進階
- [advanced_frames.md](Advanced_Frames/advanced_frames.md): 
  - `chartSpace`: 圖表嵌入。
  - `dataModel`: SmartArt 定義。

> [!IMPORTANT]
> **繁体中文支持專告**：
> 當產出內容包含中文字元時，必須強制賦予 `ea` (East Asian) 字體屬性。
