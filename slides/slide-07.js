/**
 * Slide 07: Environment Config (彈性配置：工作模式解析)
 */

const config = {
  type: 'CONTENT',
  index: 7,
  title: '彈性配置：工作模式解析'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: '#0B0E14' };

  slide.addText("彈性配置：工作模式解析", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.6,
    fontSize: 28, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true
  });

  const modes = [
    { title: "Review-driven", desc: "推理領先執行，AI 在下達 Shell 指令前必須獲得人類核准。", color: "#4285F4" },
    { title: "Agent-driven", desc: "全自動模式，AI 持續修正直到 Pass 偵錯與測試。", color: "#00FF41" },
    { title: "Safe Mode", desc: "禁用網路與第三方存取，適合金融或高機密開發環境。", color: "#BB86FC" }
  ];

  modes.forEach((m, idx) => {
    // 總共三個方框：高度 0.9，間距 0.2，起始 Y=1.5，遞進 1.1。最底端物件底邊：3.7 + 0.9 = 4.6 (遠小於安全區邊界 5.0)
    let y = 1.5 + (idx * 1.1);
    
    // 背景與外框
    slide.addShape(pres.shapes.RECTANGLE, {
      x: 0.5, y: y, w: 9.0, h: 0.9,
      fill: { color: "#14181E" },
      line: { color: m.color, width: 2 }
    });
    
    // 標題 (強制 Padding: x+0.35 -> 0.85, w-0.7 -> 8.3)
    slide.addText(m.title, {
      x: 0.85, y: y + 0.1, w: 8.3, h: 0.3,
      fontSize: 18, fontFace: "Microsoft JhengHei",
      color: m.color, bold: true, autoFit: true
    });
    
    // 敘述 (強制 Padding)
    slide.addText(m.desc, {
      x: 0.85, y: y + 0.45, w: 8.3, h: 0.35,
      fontSize: 14, fontFace: "Microsoft JhengHei",
      color: "#FFFFFF", valign: "top", autoFit: true
    });
  });

  return slide;
}

module.exports = { createSlide, config };
