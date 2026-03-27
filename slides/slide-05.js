/**
 * Slide 05: Competitive Matrix (代理權力戰：四方雲端會戰)
 */

const config = {
  type: 'CONTENT',
  index: 5,
  title: '代理權力戰：四方雲端會戰'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: theme.bg };

  slide.addText("代理權力戰：四方雲端會戰", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.8,
    fontSize: 32, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true, align: "left"
  });

  const matrixData = [
    [
      { text: "核心維度", options: { fill: { color: "#14181E" }, color: "#9AA0A6", bold: true } },
      { text: "GitHub Copilot", options: { fill: { color: "#14181E" } } }, 
      { text: "Cursor", options: { fill: { color: "#14181E" } } }, 
      { text: "Claude Code", options: { fill: { color: "#14181E" } } },
      { text: "Antigravity.", options: { fill: { color: "#0E2314" }, color: "#00FF41", bold: true } }
    ],
    ["AI 定位", "輔助插件", "協作 IDE", "技術顧問", { text: "代理工程師", options: { color: "#00FF41", bold: true, fill: { color: "#0C1811" } } }],
    ["Context 廣度", "有限檔案", "專案索引", "超大文本", { text: "全域意識", options: { color: "#00FF41", bold: true, fill: { color: "#0C1811" } } }],
    ["執行權限", "僅代碼建議", "代碼修改", "終端與補丁", { text: "自主 Shell/Node", options: { color: "#00FF41", bold: true, fill: { color: "#0C1811" } } }],
    ["核心必殺技", "企業級安全", "極低延遲 Tab", "極高推理精度", { text: "Browser / UI 驗證", options: { color: "#00FF41", bold: true, fill: { color: "#0C1811" } } }]
  ];

  // 【版面控制】限制高度與嚴格鎖定欄位寬度，防溢出 5.625 高度
  slide.addTable(matrixData, {
    x: 0.5, y: 1.5, w: 9.0, h: 3.2,
    colW: [1.6, 1.8, 1.8, 1.8, 2.0], // 確保總計 9.0
    fontSize: 12, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF",
    border: { type: 'solid', color: "#2A2E35", width: 1 },
    align: "center", valign: "middle",
    autoPage: false
  });

  return slide;
}

module.exports = { createSlide, config };
