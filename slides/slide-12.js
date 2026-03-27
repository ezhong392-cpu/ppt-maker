/**
 * Slide 12: Technical Briefing (環境部署與資源矩陣)
 */

const config = {
  type: 'CONTENT',
  index: 12,
  title: '環境部署與資源矩陣'
};

function createSlide(pres, theme) {
  const slide = pres.addSlide();
  slide.background = { color: theme.bg };

  slide.addText("環境部署與資源矩陣", {
    x: 0.5, y: 0.5, w: 9.0, h: 0.6,
    fontSize: 28, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", bold: true
  });

  // 1. 安裝工作流
  // Box 寬 4.3, X: 0.5 -> 內部 text width: 4.3-0.7=3.6, X: 0.5+0.35=0.85
  slide.addShape(pres.shapes.RECTANGLE, {
    x: 0.5, y: 1.3, w: 4.3, h: 2.1,
    fill: { color: "#14181E" },
    line: { color: "#00FF41", width: 2 }
  });
  slide.addText("🛠️ 安裝工作流", {
    x: 0.85, y: 1.5, w: 3.6, h: 0.35,
    fontSize: 18, fontFace: "Microsoft JhengHei",
    color: "#00FF41", bold: true, autoFit: true
  });
  slide.addText("1. 基礎程式 SDK / 2. IDE 核心設定\n3. 代理自律權限 / 4. gy 指令掛載\n5. 跨雲 OAuth / 6. SafeBox 驗證", {
    x: 0.85, y: 1.9, w: 3.6, h: 1.2,
    fontSize: 14, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", valign: "top", autoFit: true
  });

  // 2. 系統分層參數
  // Box 寬 4.3, X: 5.2 -> 內部 text width: 4.3-0.7=3.6, X: 5.2+0.35=5.55
  slide.addShape(pres.shapes.RECTANGLE, {
    x: 5.2, y: 1.3, w: 4.3, h: 2.1,
    fill: { color: "#14181E" },
    line: { color: "#BB86FC", width: 2 }
  });
  slide.addText("⚙️ 系統分層參數", {
    x: 5.55, y: 1.5, w: 3.6, h: 0.35,
    fontSize: 18, fontFace: "Microsoft JhengHei",
    color: "#BB86FC", bold: true, autoFit: true
  });
  slide.addText("標籤系統: Appearance / Terminal / Browser / Auth\n安全層級: Strict (靜態) / Hybrid (混合) / Ultra (全權代理)\n性能優化: Token-Saver Algorithm v4.2", {
    x: 5.55, y: 1.9, w: 3.6, h: 1.2,
    fontSize: 14, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", valign: "top", autoFit: true
  });

  // 3. 資源索引庫
  // Box 寬 9.0, X: 0.5 -> 內部 text width: 9.0-0.7=8.3, X: 0.5+0.35=0.85
  // Top elements bottom is 1.3+2.1=3.4. Start Y = 3.6, h=1.4. Bottom is 5.0. (安全符合 SSOT <= 5.0)
  slide.addShape(pres.shapes.RECTANGLE, {
    x: 0.5, y: 3.6, w: 9.0, h: 1.4,
    fill: { color: "#14181E" },
    line: { color: "#4285F4", width: 2 }
  });
  slide.addText("📚 資源索引庫", {
    x: 0.85, y: 3.8, w: 8.3, h: 0.35,
    fontSize: 18, fontFace: "Microsoft JhengHei",
    color: "#4285F4", bold: true, autoFit: true
  });
  slide.addText("• Google Antigravity 官方首頁 / • 技術白皮書：全方位對比\n• 數位百寶袋：實戰應用室 / • PTT 專題：安全性與合規分析", {
    x: 0.85, y: 4.25, w: 8.3, h: 0.6,
    fontSize: 14, fontFace: "Microsoft JhengHei",
    color: "#FFFFFF", valign: "top", autoFit: true
  });

  return slide;
}

module.exports = { createSlide, config };
