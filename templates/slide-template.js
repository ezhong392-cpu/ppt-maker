/**
 * PPT Master 投影片模塊範本
 * 命名規範: slide-01.js, slide-02.js ...
 */

const config = {
  type: 'CONTENT', // 頁面類型: COVER, TOC, SECTION_DIVIDER, CONTENT, SUMMARY
  index: 1,         // 排序序號
  title: '投影片標題文字'
};

/**
 * 核心渲染函數
 * @param {PptxGen} pres PptxGenJS 實例
 * @param {Object} theme 傳入的主題色物件 (primary, secondary, accent, light, bg)
 */
function createSlide(pres, theme) {
  const slide = pres.addSlide();
  
  // 1. 背景處理
  slide.background = { color: theme.bg };

  // 2. 標題區 (基於 d:/project/ppt/.agents/skills/ppt-master/references/slide-layouts.md)
  slide.addText(config.title, {
    x: 0.5, y: 0.5, w: 9.0, h: 0.7,
    fontSize: 32, fontFace: "Microsoft JhengHei",
    color: theme.primary, bold: true, align: "left"
  });

  // 3. 內容分隔線 (裝飾性)
  slide.addShape(pres.shapes.LINE, {
    x: 0.5, y: 1.2, w: 9.0, h: 0,
    line: { color: theme.accent, width: 2 }
  });

  // 4. 預覽內容文字
  slide.addText("在此輸入內容文字。您可以使用多欄佈局或圖表。", {
    x: 0.5, y: 1.5, w: 9.0, h: 3.5,
    fontSize: 18, fontFace: "Microsoft JhengHei",
    color: theme.secondary, align: "left", valign: "top"
  });

  return slide;
}

module.exports = { createSlide, config };
