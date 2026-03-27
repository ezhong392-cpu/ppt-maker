/**
 * Slide 06: Cost & ROI
 */

const config = {
  type: 'CONTENT',
  index: 6,
  title: '成本革命：Flexible Credit'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' };

  slide.addText("成本革命：Flexible Credit", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.6,
    fontSize: 28, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true
  });

  slide.addText("不再受限於死板的月費，透過 BYOK 與精確積分管理極大化 ROI。", {
    x: 0.5, y: 1.1, w: 9.0, h: 0.4,
    fontSize: 14, fontFace: "Microsoft JhengHei",
    color: "#9AA0A6"
  });

  // Feature boxes
  const features = [
    { title: "5 小時重置機制", desc: "確保高頻開發時算力不虞匱乏，自動調配冷卻時間。", color: "#00FF41" },
    { title: "漸進式揭露", desc: "AI 僅載入必要檔案上下文，節省 60-80% 的 Token 支出。", color: "#4285F4" }
  ];

  features.forEach((f, idx) => {
    let y = 1.7 + (idx * 1.7);
    slide.addShape(pres.shapes.RECTANGLE, {
      x: 0.5, y: y, w: 9.0, h: 1.5,
      fill: { color: "#14181E" },
      line: { color: f.color, width: 2 }
    });
    slide.addText(f.title, {
      x: 0.7, y: y + 0.15, w: 8.6, h: 0.4,
      fontSize: 18, fontFace: "Microsoft JhengHei",
      color: f.color, bold: true
    });
    slide.addText(f.desc, {
      x: 0.7, y: y + 0.6, w: 8.6, h: 0.7,
      fontSize: 14, fontFace: "Microsoft JhengHei",
      color: "#FFFFFF", valign: "top", autoFit: true
    });
  });

  return slide;
}

module.exports = { createSlide, config };
