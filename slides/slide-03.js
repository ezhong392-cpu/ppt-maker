/**
 * Slide 03: Core Advantage (核心優勢：什麼是代理優先？)
 */

const config = {
  type: 'CONTENT',
  index: 3,
  title: '核心優勢：什麼是代理優先？'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' };

  // Title Area
  slide.addText("核心優勢：什麼是代理優先？", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.6,
    fontSize: 28, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true, align: "left"
  });

  // Content
  slide.addText("傳統 AI 是側邊欄的顧問，而 Antigravity 的代理人是「具備行動力的隊友」。", {
    x: 0.5, y: 1.3, w: 9.0, h: 0.4,
    fontSize: 14, fontFace: "Microsoft JhengHei",
    color: "#9AA0A6", align: "left"
  });

  // 1. 自主規劃與執行
  slide.addShape(pres.shapes.RECTANGLE, {
    x: 1.0, y: 2.8, w: 4.0, h: 1.8,
    fill: { color: "#14181E" },
    line: { color: "#00FF41", width: 2 }
  });
  slide.addText("自主規劃與執行", {
    x: 1.2, y: 3.0, w: 3.6, h: 0.5,
    fontSize: 18, fontFace: "Microsoft JhengHei",
    color: "#00FF41", bold: true
  });
  slide.addText("AI 不再等待每一步指示，而是根據意圖自主修改代碼、執行 Shell 指令。", {
    x: 1.2, y: 3.5, w: 3.6, h: 1.0,
    fontSize: 16, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", valign: "top"
  });

  // 2. Context 深度注入
  slide.addShape(pres.shapes.RECTANGLE, {
    x: 5.4, y: 2.8, w: 4.0, h: 1.8,
    fill: { color: "#14181E" },
    line: { color: "#4285F4", width: 2 }
  });
  slide.addText("Context 深度注入", {
    x: 5.6, y: 3.0, w: 3.6, h: 0.5,
    fontSize: 18, fontFace: "Microsoft JhengHei",
    color: "#4285F4", bold: true
  });
  slide.addText("深度優化 Gemini 模型效能，支援跨檔案甚至跨專案的上下文感知。", {
    x: 5.6, y: 3.5, w: 3.6, h: 1.0,
    fontSize: 16, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", valign: "top"
  });

  return slide;
}

module.exports = { createSlide, config };
