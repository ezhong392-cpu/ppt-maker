/**
 * Slide 10: Conclusion (未來：與代理共生)
 */

const config = {
  type: 'CONTENT',
  index: 10,
  title: '未來：與代理共生'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' };

  slide.addText("未來：與代理共生", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.6,
    fontSize: 28, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true, align: "center"
  });

  slide.addText("Antigravity 縮短了想法與落地的距離，讓創意成為唯一的限制。", {
    x: 0.5, y: 2.2, w: 9.0, h: 0.8,
    fontSize: 24, fontFace: "Microsoft JhengHei",
    color: "#9AA0A6", align: "center"
  });

  slide.addShape(pres.shapes.RECTANGLE, {
    x: 2.5, y: 3.5, w: 5.0, h: 1.0,
    fill: { color: "#14181E" },
    line: { color: "#00FF41", width: 3 }
  });

  slide.addText("專注高品質創造\n瑣碎工作交給代理，人類負責戰略決策。", {
    x: 2.6, y: 3.6, w: 4.8, h: 0.8,
    fontSize: 18, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", align: "center"
  });

  return slide;
}

module.exports = { createSlide, config };
