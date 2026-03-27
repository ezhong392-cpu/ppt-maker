/**
 * Slide 02: TOC (簡報地圖)
 */

const config = {
  type: 'TOC',
  index: 2,
  title: '簡報地圖'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' };

  // Title Area
  slide.addText("CONTENT DIRECTORY", {
    x: 1.0, y: 0.5, w: 8.0, h: 0.3,
    fontSize: 12, fontFace: "Arial Black",
    color: "#9AA0A6", bold: true, align: "center",
    letterSpacing: 2
  });

  slide.addText("簡報地圖", {
    x: 1.0, y: 0.8, w: 8.0, h: 0.8,
    fontSize: 48, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true, align: "center"
  });

  // TOC Grid - Using 2x2 Layout
  const sections = [
    { number: "01", title: "核心願景", desc: "定義代理優先開發環境", target: 3 },
    { number: "02", title: "市場戰略", desc: "價格模型與競品對標矩陣", target: 4 },
    { number: "03", title: "開發實踐", desc: "環境配置、團隊協作與自動化", target: 6 },
    { number: "04", title: "技術附錄", desc: "詳細安裝指南、資源庫與參數", target: 11 }
  ];

  const startX = 1.0;
  const startY = 2.2;
  const itemW = 3.8;
  const itemH = 1.2;
  const gutter = 0.4;

  sections.forEach((sec, idx) => {
    let col = idx % 2;
    let row = Math.floor(idx / 2);
    let x = startX + (col * (itemW + gutter));
    let y = startY + (row * (itemH + gutter));

    // Card BG (Approximate with a light rectangle)
    slide.addShape(pres.shapes.RECTANGLE, {
      x: x, y: y, w: itemW, h: itemH,
      fill: { color: "#14181E" },
      line: { color: "#2A2E35", width: 1 }
    });

    // Number
    slide.addText(sec.number, {
      x: x + 0.1, y: y + 0.1, w: 0.8, h: 0.5,
      fontSize: 32, fontFace: "Arial Black",
      color: "#1A1D23", bold: true
    });

    // Title & Link
    slide.addText(sec.title, {
      x: x + 0.8, y: y + 0.2, w: 2.8, h: 0.4,
      fontSize: 20, fontFace: "Microsoft JhengHei",
      color: "#00FF41", bold: true,
      link: { type: 'slide', slide: sec.target }
    });

    // Description
    slide.addText(sec.desc, {
      x: x + 0.8, y: y + 0.6, w: 2.8, h: 0.4,
      fontSize: 14, fontFace: "Microsoft JhengHei",
      color: "#9AA0A6"
    });
  });

  return slide;
}

module.exports = { createSlide, config };
