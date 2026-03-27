/**
 * Slide 04: Pricing Table (算力定價與市場基準)
 */

const config = {
  type: 'CONTENT',
  index: 4,
  title: '算力定價與市場基準'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: theme.bg };

  slide.addText("投資回報：算力定價與市場基準", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.8,
    fontSize: 32, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true, align: "left"
  });

  const tableData = [
    [
      { text: "平台", options: { fill: { color: "#14181E" }, color: "#00FF41", bold: true } },
      { text: "月費方案", options: { fill: { color: "#14181E" }, color: "#00FF41", bold: true } },
      { text: "重置 / 限制", options: { fill: { color: "#14181E" }, color: "#00FF41", bold: true } },
      { text: "適用對象", options: { fill: { color: "#14181E" }, color: "#00FF41", bold: true } }
    ],
    ["GitHub Copilot", "$10 - $19", "無硬性上限 (慢速)", "一般開發者"],
    ["Cursor / Claude Pro", "$20", "每日高級請求限制", "進階使用者"],
    [
      { text: "Antigravity. Pro", options: { fill: { color: "#0E2314" }, color: "#00FF41", bold: true } },
      { text: "NT$660 (~$20)", options: { fill: { color: "#0E2314" } } },
      { text: "每 5 小時循環", options: { fill: { color: "#0E2314" } } },
      { text: "專業代理開發", options: { fill: { color: "#0E2314" } } }
    ],
    [
      { text: "Antigravity. Ultra", options: { fill: { color: "#10192A" }, color: "#4285F4", bold: true } },
      { text: "NT$8,150", options: { fill: { color: "#10192A" } } },
      { text: "最高優先權", options: { fill: { color: "#10192A" } } },
      { text: "企業級 / 數位工廠", options: { fill: { color: "#10192A" } } }
    ]
  ];

  // 【版面控制】嚴格定義寬高、欄寬、與 Y 座標
  slide.addTable(tableData, {
    x: 0.5, y: 1.5, w: 9.0, h: 2.2, // 限制總高度不超過 2.2 吋
    colW: [2.0, 2.0, 2.5, 2.5],     // 總數為 9.0 吋
    fontSize: 13, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF",
    border: { type: 'solid', color: "#2A2E35", width: 1 },
    align: "center", valign: "middle",
    autoPage: false // 禁止自動分頁導致版面錯位
  });

  slide.addText("獨家策略：Flexible Credits\n支援精確積分扣點與 BYOK，確保每一塊錢都轉化為實際的代碼產出。", {
    x: 0.5, y: 4.0, w: 9.0, h: 0.8,
    fontSize: 14, fontFace: "Microsoft JhengHei",
    color: "#00FF41", align: "left", italic: true,
    autoFit: true // 確保文字過多時自動縮小
  });

  return slide;
}

module.exports = { createSlide, config };
