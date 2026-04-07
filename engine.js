const PptxGenJS = require("pptxgenjs");
const fs = require('fs');
const path = require('path');
const CONST = require('./core/constants');
const Renderer = require('./core/renderer');
const Harvester = require('./core/harvester');

/**
 * PPT-MASTER V11.7: 物理對位與透明度修復引擎 (V11.7 Transparency & Physical Alignment)
 */

const projectPath = process.argv[2];
const isApprove = process.argv.includes('--approve') || process.argv.includes('-a');

if (!projectPath) {
    console.error("❌ [FATAL] 未指定專案目錄！用法: node engine.js <PROJECT_PATH> [--approve]");
    process.exit(1);
}

const normProjectPath = path.resolve(projectPath);
const projectName = path.basename(normProjectPath);
const outputDir = path.join(normProjectPath, 'outputs');
const assetsDir = path.join(normProjectPath, 'assets');
const slidesDir = path.join(normProjectPath, 'slides');
const themeJson = path.join(normProjectPath, 'THEME.json');

// 確保目錄
[outputDir, assetsDir, slidesDir].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// 載入主題
let theme = { 
    bg: CONST.DEFAULTS.BG_COLOR, 
    primary: CONST.DEFAULTS.COLOR, 
    accent: 'FF4081' 
};

if (fs.existsSync(themeJson)) {
    try { theme = { ...theme, ...JSON.parse(fs.readFileSync(themeJson, 'utf8')) }; } catch (e) {}
}

async function run() {
    console.log(`\n🚀 [PPT-MASTER V11.7] 啟動透明度與物理對位管線 (${projectName})...`);
    
    if (!fs.existsSync(slidesDir)) {
        console.error(`❌ [FATAL] 找不到投影片目錄: ${slidesDir}`);
        process.exit(1);
    }

    const slideFiles = fs.readdirSync(slidesDir).filter(f => f.endsWith('.js')).sort();
    console.log(`>>> 掃描到 ${slideFiles.length} 頁投影片器官...`);

    const slidesData = [];
    let combinedStyles = "";

    for (let i = 0; i < slideFiles.length; i++) {
        const file = slideFiles[i];
        const slidePath = path.resolve(slidesDir, file);
        delete require.cache[require.resolve(slidePath)];
        
        try {
            const slideModule = require(slidePath);
            const renderer = new Renderer(theme, { 
                name: file.replace('.js', ''),
                index: i
            });
            
            if (slideModule.elements && Array.isArray(slideModule.elements)) {
                renderer.renderElements(slideModule.elements);
            } else if (typeof slideModule.fillSlide === 'function') {
                await slideModule.fillSlide(renderer);
            } else {
                throw new Error("找不到有效的 elements 或 fillSlide 函數");
            }

            const sortedBuffer = renderer.getSortedBuffer();
            slidesData.push({
                name: file.replace('.js', ''),
                theme: theme,
                buffer: sortedBuffer
            });
            
            if (renderer.styles && renderer.styles.length > 0) {
                combinedStyles += renderer.styles.join('\n') + "\n";
            }
            console.log(`[OK] 器官 ${i + 1} 加載成功: ${file}`);
        } catch (err) {
            console.error(`\n❌ [FATAL] 器官 ${i + 1} (${file}) 加載失敗！`);
            console.error(`原因: ${err.stack || err.message}`);
            process.exit(1); // 拒絕隱形缺失，強行中斷
        }
    }

    const templatePath = path.join(__dirname, 'lib', 'canvas.template.html');
    let template = fs.readFileSync(templatePath, 'utf8');
    const finalHtml = template
        .replace('{{TITLE}}', projectName)
        .replace('{{CUSTOM_STYLES}}', combinedStyles)
        .replace('{{SLIDE_DATA}}', JSON.stringify({ title: projectName, slides: slidesData }));

    const previewPath = path.join(outputDir, `${projectName}_Preview.html`);
    fs.writeFileSync(previewPath, finalHtml, 'utf8');
    console.log(`\n✅ [STAGE 1] 物理預覽生成完成: ${previewPath}`);

    if (isApprove) {
        console.log(`\n💎 [STAGE 2] 批准執行，啟動收割機與物理座標對位...`);
        const harvester = new Harvester();
        try {
            const blueprint = await harvester.harvest(previewPath, outputDir);
            
            // 產出客觀映射報告
            const reportPath = path.join(outputDir, 'mapping_report.json');
            fs.writeFileSync(reportPath, JSON.stringify(blueprint, null, 2), 'utf8');
            console.log(`📊 [REPORT] 映射報告已產出: ${reportPath}`);

            await compilePPTX(blueprint);
        } catch (err) {
            console.error(`[FATAL] 物理化過程出錯:`, err);
        }
    } else {
        console.log(`\n💡 [INFO] 提示：請檢查預覽檔案。確認無誤後，使用 --approve 執行。`);
    }
}

async function compilePPTX(blueprint) {
    const pres = new PptxGenJS();
    pres.layout = 'LAYOUT_16x9'; 
    const DPI = 192; // 客觀常量

    function toHex(col) {
        if (!col) return "000000";
        let hex = col.toString().replace('#', '');
        // 修正：如果已經是 Hex 則直接 return
        if (hex.length === 6 || hex.length === 3) {
             if (hex.length === 3) hex = hex.split('').map(x => x+x).join('');
             return hex.toUpperCase();
        }
        // 回退處理 RGB
        if (hex.startsWith('rgb')) {
            const parts = hex.match(/\d+/g);
            if (parts && parts.length >= 3) {
                return parts.slice(0,3).map(x => parseInt(x).toString(16).padStart(2, '0')).join('').toUpperCase();
            }
        }
        return hex.toUpperCase();
    }

    blueprint.forEach((slideData, idx) => {
        const slide = pres.addSlide();
        slide.background = { color: toHex(theme.bg) };
        
        console.log(`\n--- Slide ${idx + 1} 物理換算日誌 ---`);
        
        slideData.items.forEach(item => {
            const x = item.x / DPI;
            const y = item.y / DPI;
            const w = item.w / DPI;
            const h = item.h / DPI;

            // 計算透明度 (PptxGenJS 使用 transparency: 0-100, 100 為全透明)
            const transparency = item.alpha !== undefined ? Math.round((1 - item.alpha) * 100) : 0;

            if (item.export === 'image' || item.type === 'image') {
                if (item.path && fs.existsSync(item.path)) {
                    slide.addImage({ 
                        path: item.path, x, y, w, h,
                        rotate: item.rotation || 0
                    });
                }
            } else if (item.type === 'text') {
                // V11.7: 為文字方塊提供物理緩衝 (+10px 寬度, +5px 高度)
                const bufferedW = (item.w + 10) / DPI;
                const bufferedH = (item.h + 5) / DPI;

                slide.addText(item.content, {
                    x, y, w: bufferedW, h: bufferedH,
                    fontSize: item.fontSize || 12,
                    color: toHex(item.color),
                    fontFace: item.fontFace || 'Microsoft JhengHei',
                    align: item.align || 'left',
                    bold: item.bold || false,
                    valign: 'top', 
                    margin: 0,
                    wrap: true,
                    rotate: item.rotation || 0,
                    transparency: item.alpha !== undefined ? Math.round((1 - item.alpha) * 100) : 0
                });
            } else if (item.type === 'shape') {
                const fillColor = toHex(item.backgroundColor || theme.primary);
                slide.addShape(pres.ShapeType.rect, {
                    x, y, w, h,
                    fill: { color: fillColor, transparency },
                    rotate: item.rotation || 0
                });
            }
        });
    });

    const finalPath = path.join(outputDir, `${projectName}_V11_7_Physical.pptx`);
    await pres.writeFile({ fileName: finalPath });
    console.log(`\n🎉 [SUCCESS] V11.7 物理對位簡報生成完畢: ${finalPath}`);
}

run();
