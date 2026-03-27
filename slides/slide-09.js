/**
 * Slide 09: Overnight Worker (自動化極致：Overnight Worker)
 */

const config = {
  type: 'CONTENT',
  index: 9,
  title: '自動化極致：Overnight Worker'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' };

  slide.addText("自動化極致：Overnight Worker", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.6,
    fontSize: 28, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true
  });

  slide.addText("將漫長的開發重構與技術研究留給黑夜中的代理人。", {
    x: 0.5, y: 1.3, w: 9.0, h: 0.4,
    fontSize: 16, fontFace: "Microsoft JhengHei",
    color: "#9AA0A6"
  });

  const boxes = [
    { title: "非同步重構", desc: "指派任務後下班，隔日起床驗收已通過測試的完整 PR。", color: "#00FF41" },
    { title: "循環修復 (Self-Healing)", desc: "AI 自主嘗試替代方案，直到解決所有環境或代碼報錯。", color: "#4285F4" }
  ];

  boxes.forEach((b, idx) => {
    // 總共兩個方塊：起始 Y=2.0，間距 0.2，高度 1.2。最底下邊緣 2.0 + 1.4 + 1.2 = 4.6 吋 (安全 < 5.0)
    let y = 2.0 + (idx * 1.4);
    
    // 背景外框
    slide.addShape(pres.shapes.RECTANGLE, {
      x: 0.5, y: y, w: 9.0, h: 1.2,
      fill: { color: "#14181E" },
      line: { color: b.color, width: 2 }
    });
    
    // 標題 (水平內縮 0.35 -> x: 0.85, w: 8.3)
    slide.addText(b.title, {
      x: 0.85, y: y + 0.15, w: 8.3, h: 0.3,
      fontSize: 18, fontFace: "Microsoft JhengHei",
      color: b.color, bold: true, autoFit: true
    });
    
    // 敘述文字 (強制 valign top)
    slide.addText(b.desc, {
      x: 0.85, y: y + 0.5, w: 8.3, h: 0.5,
      fontSize: 14, fontFace: "Microsoft JhengHei",
      color: "#FFFFFF", valign: "top", autoFit: true
    });
  });

  return slide;
}

module.exports = { createSlide, config };
