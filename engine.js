const fs = require('fs');
const path = require('path');
const http = require('http');
const PptxGenJS = require('pptxgenjs');
const { chromium } = require('playwright');

/**
 * PPT-MASTER Engine V15.3 (Digital Twin Edition)
 * 核心思維：100% 信任瀏覽器 Computed Style，自動映射 OOXML 屬性。
 */
class Engine {
  constructor(projectPath) {
    this.projectPath = projectPath;
    this.pptx = new PptxGenJS();
    this.PORT = 0; // Dynamic allocation
    
    this.LAYOUT_NAME = 'MASTER_DNA_192';
    this.pptx.defineLayout({ name: this.LAYOUT_NAME, width: 10, height: 5.625 });
    this.pptx.layout = this.LAYOUT_NAME;
    this.PX_TO_INCH = 10 / 1920; 
  }


  toInches(px) {
    return parseFloat(px || 0) * this.PX_TO_INCH;
  }


  /**
   * 精準色彩解析 (對位 V11.7)
   */
  parseColor(colorStr) {
    if (!colorStr || colorStr === 'rgba(0, 0, 0, 0)' || colorStr === 'transparent' || colorStr === 'none') {
        return { hex: 'FFFFFF', transparency: 100, isTransparent: true };
    }
    
    const rgbaMatch = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (rgbaMatch) {
        const hex = [rgbaMatch[1], rgbaMatch[2], rgbaMatch[3]]
            .map(x => parseInt(x).toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase();
        const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
        return { 
            hex: hex, 
            transparency: Math.round((1 - a) * 100),
            isTransparent: a === 0
        };
    }

    let hex = colorStr.replace('#', '').toUpperCase();
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    return { hex: hex.length === 6 ? hex : 'FFFFFF', transparency: 0, isTransparent: false };
  }

  /**
   * 解析 Shadow 字串並轉化為 PPT Glow
   * V16.7 強化：整合 Spread 擴散
   */
  parseShadow(shadowStr) {
    if (!shadowStr || shadowStr === 'none') return null;
    const colorMatch = shadowStr.match(/rgba?\(.+?\)/);
    const nums = shadowStr.replace(/rgba?\(.+?\)/, '').trim().split(/\s+/).map(s => parseInt(s));
    
    if (colorMatch && nums.length >= 3) {
        const colorInfo = this.parseColor(colorMatch[0]);
        const blur = nums[2]; 
        const spread = nums.length >= 4 ? nums[3] : 0;
        return {
            size: Math.max(2, (blur + spread) * 0.5), 
            color: colorInfo.hex,
            opacity: 1 - (colorInfo.transparency / 100)
        };
    }
    return null;
  }

  async startServer() {
    const server = http.createServer((req, res) => {
        let urlPath = req.url.split('?')[0];
        let filePath = path.join(this.projectPath, urlPath === '/' ? 'tmp_harvest.html' : urlPath);
        
        if (urlPath.includes('/lib/')) {
            filePath = path.join(__dirname, urlPath);
        }

        if (fs.existsSync(filePath) && fs.lstatSync(filePath).isFile()) {
            const ext = path.extname(filePath);
            const contentType = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[ext] || 'text/plain';
            res.writeHead(200, { 'Content-Type': contentType });
            fs.createReadStream(filePath).pipe(res);
        } else {
            res.writeHead(404); res.end();
        }
    });

    return new Promise((resolve, reject) => {
        server.listen(0, '127.0.0.1', () => resolve(server));
        server.on('error', reject);
    });
  }

  async harvest(dataList) {
    console.log(`📡 [ENGINE] 啟動 V11.7+V16.8 混合動力收割...`);
    
    const snapshotsDir = path.join(this.projectPath, 'outputs', 'assets', 'snapshots');
    if (!fs.existsSync(snapshotsDir)) fs.mkdirSync(snapshotsDir, { recursive: true });

    const templatePath = path.join(__dirname, 'lib', 'canvas.template.html');
    let html = fs.readFileSync(templatePath, 'utf-8');
    html = html.replace('{{SLIDE_DATA}}', JSON.stringify(dataList));
    html = html.replace('{{TITLE}}', 'V11.7 Hybrid Engine');
    html = html.replace('{{CUSTOM_STYLES}}', '');
    
    const tempHtmlPath = path.join(this.projectPath, 'tmp_harvest.html');
    fs.writeFileSync(tempHtmlPath, html);

    const server = await this.startServer();
    this.PORT = server.address().port;
    console.log(`🚀 [SERVER] 啟動於埠號: ${this.PORT}`);
    
    try {
        const browser = await chromium.launch({ headless: true });
        try {
            const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
            
            // 橋接瀏覽器 Log 到 Node 端
            page.on('console', msg => console.log(`🌍 [BROWSER] ${msg.text()}`));

            await page.goto(`http://127.0.0.1:${this.PORT}/?harvest=true`);
            await page.waitForLoadState('networkidle');

            // 注入 dom-to-image-more (點陣化核心)
            await page.addScriptTag({ url: 'https://cdnjs.cloudflare.com/ajax/libs/dom-to-image-more/3.1.6/dom-to-image-more.min.js' });

            // 啟動視覺隔離模式
            await page.evaluate(() => document.body.classList.add('is-purity-mode'));

            const harvestedSlides = [];

            for (let i = 0; i < dataList.slides.length; i++) {
                await page.evaluate((idx) => window.setSlide(idx), i);
                // 等待字體與動畫穩定
                await page.evaluate(() => document.fonts.ready);
                await page.waitForTimeout(1500); 

                const items = await page.evaluate(async ({ sIdx, snapDir }) => {
                    const results = [];
                    const elements = Array.from(document.querySelectorAll('.slide-wrapper.active .layer-item'));
                    
                    for (let elIdx = 0; elIdx < elements.length; elIdx++) {
                        const el = elements[elIdx];
                        console.log(`🔍 正在處理元素: ${el.id || elIdx} (Slide ${sIdx})`);
                        const rect = el.getBoundingClientRect();
                        const canvasRect = el.closest('.slide-canvas').getBoundingClientRect();
                        const style = window.getComputedStyle(el);
                        
                        const complex = el.getAttribute('data-complex') === 'true';
                        const hasBlur = (style.filter + style.backdropFilter).includes('blur');
                        const exportType = (complex || hasBlur) ? 'image' : (el.getAttribute('data-type') || 'shape');


                        
                        const data = {
                            id: el.id || `el-${sIdx}-${elIdx}`,
                            type: el.getAttribute('data-type') || (el.innerText ? 'text' : 'shape'),
                            export: exportType,
                            content: el.innerText || '',
                            x: rect.left - canvasRect.left, 
                            y: rect.top - canvasRect.top, 
                            w: rect.width, 
                            h: rect.height,
                            color: style.color,
                            backgroundColor: style.backgroundColor,
                            fontSize: parseFloat(style.fontSize),
                            fontFace: style.fontFamily.split(',')[0].replace(/['"]/g, ''),
                            fontWeight: style.fontWeight,
                            textAlign: style.textAlign,
                            opacity: parseFloat(style.opacity || 1),
                            filter: style.filter || '',
                            backdropFilter: style.backdropFilter || '',
                            boxShadow: style.boxShadow || '',
                            borderColor: style.borderColor,
                            borderWidth: parseFloat(style.borderWidth),
                            borderRadius: style.borderRadius
                        };

                        // 反推旋轉角度 (V11.7 經典邏輯)
                        const transform = style.transform;
                        if (transform && transform !== 'none') {
                            const values = transform.split('(')[1].split(')')[0].split(',');
                            const a = parseFloat(values[0]);
                            const b = parseFloat(values[1]);
                            data.rotation = Math.round(Math.atan2(b, a) * (180 / Math.PI));
                        }

                        if (exportType === 'image') {
                            try {
                                const dataUrl = await domtoimage.toPng(el, { 
                                    width: rect.width * 2, height: rect.height * 2,
                                    style: { transform: 'none', margin: '0' }
                                });
                                data.imageData = dataUrl;
                            } catch (e) { data.export = 'shape'; }
                        }

                        results.push(data);
                    }
                    return results;
                }, { sIdx: i, snapDir: snapshotsDir });

                // 在 Node 端處理圖片存檔
                for (const it of items) {
                    if (it.export === 'image' && it.imageData) {
                        const fileName = `${it.id}.png`;
                        const snapPath = path.join(snapshotsDir, fileName);
                        const base64Data = it.imageData.replace(/^data:image\/png;base64,/, "");
                        fs.writeFileSync(snapPath, base64Data, 'base64');
                        it.imagePath = snapPath;
                        delete it.imageData;
                    }
                }

                harvestedSlides.push({ name: dataList.slides[i].name, theme: dataList.slides[i].theme, items });
            }
            return harvestedSlides;
        } finally {
            await browser.close();
        }
    } finally {
        server.close();
        if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath);
    }
  }

  async compile(slides) {
    console.log(`🚀 [ENGINE] 啟動混合對位編譯 (精準樣式 + 點陣化)...`);
    
    for (const slideData of slides) {
      const slide = this.pptx.addSlide();
      const bgInfo = this.parseColor(slideData.theme.bg);
      slide.background = { color: bgInfo.hex };

      for (const item of slideData.items) {
        const bgInfo = this.parseColor(item.backgroundColor);
        const textInfo = this.parseColor(item.color);
        const borderInfo = this.parseColor(item.borderColor);
        
        const opts = {
          x: this.toInches(item.x), y: this.toInches(item.y), w: this.toInches(item.w), h: this.toInches(item.h),
          rotate: item.rotation || 0
        };

        // 背景填充與透明度疊加
        const finalAlpha = Math.max(bgInfo.transparency, (1 - item.opacity) * 100);
        opts.fill = bgInfo.isTransparent ? null : { color: bgInfo.hex, transparency: finalAlpha };

        if (item.export === 'image' && item.imagePath) {
            slide.addImage({ path: item.imagePath, ...opts });
            continue;
        }

        // 濾鏡映射
        const blurMatch = (item.backdropFilter + item.filter).match(/blur\((\d+)px\)/);
        if (blurMatch) opts.softEdge = parseInt(blurMatch[1]) * 1.2;

        const glowData = this.parseShadow(item.boxShadow);
        if (glowData) opts.glow = glowData;

        if (item.borderWidth > 0) {
            opts.line = { color: borderInfo.hex, width: item.borderWidth * 0.5, transparency: borderInfo.transparency };
        }
        if (item.borderRadius && parseInt(item.borderRadius) > 0) {
            opts.rectRadius = parseInt(item.borderRadius) / 20;
        }

        if (item.type === 'text') {
            opts.w += this.toInches(10); // V11.7 文字緩衝
            opts.fontSize = item.fontSize * 0.375;
            opts.color = textInfo.hex;


            opts.fontFace = item.fontFace;
            opts.align = item.textAlign;
            opts.valign = 'middle';
            opts.bold = parseInt(item.fontWeight) > 400;
            slide.addText(item.content, opts);
        } else {
            slide.addShape(this.pptx.ShapeType.rect, opts);
        }
      }
    }

    const outputPath = path.join(this.projectPath, 'outputs', 'ppt-master_V16_8_HYBRID_STRAY.pptx');

    if (!fs.existsSync(path.dirname(outputPath))) fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    await this.pptx.writeFile({ fileName: outputPath });
    console.log(`✅ [COMPLETE] V15.3 自動映射成功: ${outputPath}`);
    return outputPath;
  }
}

async function run() {
    const currentDir = __dirname;
    const projectRoot = path.resolve(currentDir, '../../..');
    const targetPath = fs.existsSync(path.join(projectRoot, 'ppt-master')) ? path.join(projectRoot, 'ppt-master') : currentDir;
    
    const engine = new Engine(targetPath);
    const Renderer = require('./core/renderer');
    const slidesDir = path.join(targetPath, 'slides');
    const slideFiles = fs.readdirSync(slidesDir).filter(f => f.endsWith('.js')).sort();
    
    const rawDataList = { slides: [] };
    for (const file of slideFiles) {
        const slideModule = require(path.join(slidesDir, file));
        const renderer = new Renderer({}, { name: file });
        if (slideModule.fillSlide) slideModule.fillSlide(renderer);
        rawDataList.slides.push({ name: file, theme: { bg: renderer.theme.bg }, buffer: renderer.getSortedBuffer() });
    }

    const truthSlides = await engine.harvest(rawDataList);
    fs.writeFileSync(path.join(targetPath, 'outputs', 'mapping_report.json'), JSON.stringify(truthSlides, null, 2));
    await engine.compile(truthSlides);

}

if (require.main === module) run().catch(err => {
    fs.writeFileSync(path.join(__dirname, 'CRASH.txt'), err.stack || err.toString());
    console.error(`❌ [ENGINE CRASH] Check CRASH.txt for details`);
    process.exit(1);
});
module.exports = Engine;
