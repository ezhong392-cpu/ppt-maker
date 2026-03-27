/**
 * Slide 08: Team Workflow (多代理協作：定義您的戰隊)
 */

const config = {
  type: 'CONTENT',
  index: 8,
  title: '多代理協作：定義您的戰隊'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' };

  slide.addText("多代理協作：定義您的戰隊", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.6,
    fontSize: 28, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true
  });

  slide.addText("透過 agents.md 賦予每個代理人不同的靈魂與職能在背景同時運作。", {
    x: 0.5, y: 1.3, w: 9.0, h: 0.4,
    fontSize: 16, fontFace: "Microsoft JhengHei",
    color: "#9AA0A6"
  });

  const points = [
    { title: "平行研發", desc: "指派 Engineer 實作 API，QA 同步生成 E2E 測試腳本。", color: "#00FF41" },
    { title: "1,300+ 專家庫", desc: "快速調用社群 Skills，從 SQL 優化到 UIUX 審美。", color: "#4285F4" }
  ];

  points.forEach((p, idx) => {
    let x = (idx === 0) ? 0.5 : 5.2; // 左欄 0.5, 右欄 5.2
    let w = 4.3; // 雙欄佈局標準寬度
    
    // Y=1.9, H=1.9, Bottom=3.8 < 5.0 (安全)
    slide.addShape(pres.shapes.RECTANGLE, {
      x: x, y: 2.0, w: w, h: 1.9,
      fill: { color: "#14181E" },
      line: { color: p.color, width: 2 }
    });
    // 標題 (Padding 左右各 0.3)
    slide.addText(p.title, {
      x: x + 0.3, y: 2.2, w: w - 0.6, h: 0.4,
      fontSize: 18, fontFace: "Microsoft JhengHei",
      color: p.color, bold: true, autoFit: true
    });
    // 內文 (垂直 valign: top 以免被置中推下去)
    slide.addText(p.desc, {
      x: x + 0.3, y: 2.6, w: w - 0.6, h: 1.0,
      fontSize: 14, fontFace: "Microsoft JhengHei",
      color: "#FFFFFF", valign: "top", autoFit: true
    });
  });

  return slide;
}

module.exports = { createSlide, config };
