/**
 * Slide 01: Cover (Antigravity)
 */

const config = {
  type: 'COVER',
  index: 1,
  title: 'ANTIGRAVITY.'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' }; // Deep Night

  // Logo/Badge
  slide.addText("Google 2025 全新 IDE", {
    x: 0.5, y: 0.5, w: 3.0, h: 0.4,
    fontSize: 14, fontFace: "Microsoft JhengHei",
    color: "#00FF41", bold: true, align: "left"
  });

  // Main Title
  slide.addText("ANTIGRAVITY.", {
    x: 0.5, y: 2.0, w: 9.0, h: 1.0,
    fontSize: 72, fontFace: "Arial Black",
    color: "#FFFFFF", bold: true, align: "left",
    letterSpacing: 2
  });

  // Subtitle
  slide.addText("全方位代理優先 (Agent-First) 開發環境\n從打字員轉化為團隊指揮官的技術手冊", {
    x: 0.5, y: 3.2, w: 9.0, h: 1.2,
    fontSize: 18, fontFace: "Microsoft JhengHei",
    color: "#9AA0A6", align: "left", valign: "top"
  });

  // Decorative Accent Block
  slide.addShape(pres.shapes.RECTANGLE, {
    x: 0.5, y: 4.8, w: 1.5, h: 0.1,
    fill: { color: "#00FF41" }
  });

  return slide;
}

module.exports = { createSlide, config };
