/**
 * Slide 11: Appendix Divider (APPENDIX)
 */

const config = {
  type: 'SECTION_DIVIDER',
  index: 11,
  title: 'APPENDIX'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' };

  slide.addText("APPENDIX", {
    x: 0.5, y: 2.0, w: 9.0, h: 1.0,
    fontSize: 72, fontFace: "Arial Black",
    color: "#BB86FC", bold: true, align: "center"
  });

  slide.addText("技術細節、介面圖解與參考文獻", {
    x: 0.5, y: 3.2, w: 9.0, h: 0.5,
    fontSize: 28, fontFace: "Microsoft JhengHei",
    color: "#9AA0A6", align: "center"
  });

  return slide;
}

module.exports = { createSlide, config };
