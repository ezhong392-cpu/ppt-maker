const PptxGenJS = require("pptxgenjs");
const fs = require('fs');
const path = require('path');

// ==========================================
// 1. 取得輸出路徑 (由外部帶入)
// ==========================================
const outputPath = process.argv[2];

if (!outputPath) {
  console.error("❌ 錯誤：請提供絕對輸出路徑！");
  console.error("用法範例：node templates/engine.js d:/project/ppt/antigravity/presentation.pptx");
  process.exit(1);
}

// 建立實例並鎖定實體畫布 16:9 (10" x 5.625")
let pres = new PptxGenJS();
pres.layout = 'LAYOUT_16x9'; 

// 主題配置 (Deep Night)
const theme = {
  bg: '#0B0E14',
  primary: '#FFFFFF',
  secondary: '#9AA0A6',
  accent: '#00FF41',
  blue: '#4285F4',
  purple: '#BB86FC'
};

// ==========================================
// 2. 掃描載入投影片模組
// ==========================================
const slidesDir = path.join(__dirname, '../slides');
const slideFiles = fs.readdirSync(slidesDir).filter(f => f.endsWith('.js'));

if (slideFiles.length === 0) {
  console.error("❌ 錯誤：slides 資料夾中沒有可用的 .js 投影片模組！");
  process.exit(1);
}

console.log(">>> PPT Master 引擎啟動...");
console.log(`>>> 目標輸出位置: ${outputPath}`);
console.log(`>>> 偵測到 ${slideFiles.length} 張投影片，開始編譯...`);

slideFiles.sort();

slideFiles.forEach((file, index) => {
  try {
    const slideModule = require(path.join(slidesDir, file));
    const slide = slideModule.createSlide(pres, theme);
    
    // 全域視覺裝飾: 底部安全區 (y: 5.2 ~ 5.6)
    if (slideModule.config && slideModule.config.type !== 'COVER' && slideModule.config.type !== 'SECTION_DIVIDER') {
        const slideNumStr = `SLIDE ${index + 1} / ${slideFiles.length}`;
        // 右下角頁碼
        slide.addText(slideNumStr, {
            x: 8.0, y: 5.25, w: 1.5, h: 0.3,
            fontSize: 10, fontFace: "Arial",
            color: theme.secondary, align: "right"
        });
        // 底部綠色科技線條
        slide.addShape(pres.shapes.LINE, {
            x: 0.5, y: 5.3, w: 9.0, h: 0,
            line: { color: theme.accent, width: 1 }
        });
    }
    console.log(`[OK] Slide ${index + 1}: ${file} 載入成功`);
  } catch (error) {
    console.error(`[ERROR] 載入 Slide ${index + 1} 失敗:`, error);
  }
});

// ==========================================
// 3. 輸出簡報
// ==========================================
pres.writeFile({ fileName: outputPath }).then(fileName => {
    console.log(`\n🎉 編譯完成！檔案已安全匯出至:\n${fileName}`);
}).catch(err => {
    console.error("❌ 匯出失敗:", err);
});
