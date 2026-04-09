const fs = require('fs');
const path = require('path');
const http = require('http');
const PptxGenJS = require('pptxgenjs');
const { chromium } = require('playwright');

/**
 * PPT-MASTER Engine V17.6 (Universal Harvest Edition)
 * 核心思維：全景數據收割，畫布物件 1:1 物理追蹤。
 */
class Engine {
  constructor(projectPath) {
    this.projectPath = projectPath;
    this.pptx = new PptxGenJS();
    this.PORT = 0;
    
    this.LAYOUT_NAME = 'MASTER_DNA_192';
    this.pptx.defineLayout({ name: this.LAYOUT_NAME, width: 10, height: 5.625 });
    this.pptx.layout = this.LAYOUT_NAME;
    this.PX_TO_INCH = 10 / 1920; 
    this.UNIT_SCALE = 405 / 1080; 
  }

  toInches(px) { return parseFloat(px || 0) * this.PX_TO_INCH; }

  /**
   * 萬能色彩解析器 (V17.5)
   */
  parseColor(colorStr) {
    if (!colorStr || colorStr === 'rgba(0, 0, 0, 0)' || colorStr === 'transparent' || colorStr === 'none') {
        return { hex: 'FFFFFF', alpha: 0, isTransparent: true };
    }
    const rgbaMatch = colorStr.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s\/]+([\d.]+))?\)/);
    if (rgbaMatch) {
        const hex = [rgbaMatch[1], rgbaMatch[2], rgbaMatch[3]]
            .map(x => parseInt(x).toString(16).padStart(2, '0'))
            .join('').toUpperCase();
        const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
        return { hex, alpha: a, isTransparent: a === 0 };
    }
    let hex = colorStr.replace('#', '').toUpperCase();
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length === 8) hex = hex.substring(0, 6);
    const isValidHex = /^[0-9A-F]{6}$/.test(hex);
    return { hex: isValidHex ? hex : 'FFFFFF', alpha: 1, isTransparent: !isValidHex };
  }

  async startServer() {
    const server = http.createServer((req, res) => {
        let urlPath = req.url.split('?')[0];
        let filePath = path.join(this.projectPath, urlPath === '/' ? 'tmp_harvest.html' : urlPath);
        if (urlPath.includes('/lib/')) filePath = path.join(__dirname, urlPath);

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
    console.log(`📡 [ENGINE] 啟動 V17.6 全景中宮收割模式...`);
    const snapshotsDir = path.join(this.projectPath, 'outputs', 'assets', 'snapshots');
    if (fs.existsSync(snapshotsDir)) fs.rmSync(snapshotsDir, { recursive: true, force: true });
    fs.mkdirSync(snapshotsDir, { recursive: true });

    const templatePath = path.join(__dirname, 'lib', 'canvas.template.html');
    let html = fs.readFileSync(templatePath, 'utf-8');
    html = html.replace('{{SLIDE_DATA}}', JSON.stringify(dataList));
    fs.writeFileSync(path.join(this.projectPath, 'tmp_harvest.html'), html);

    const server = await this.startServer();
    this.PORT = server.address().port;
    
    try {
        const browser = await chromium.launch({ headless: true });
        try {
            const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
            await page.goto(`http://127.0.0.1:${this.PORT}/?harvest=true`);
            await page.waitForLoadState('networkidle');
            await page.evaluate(() => document.body.classList.add('is-purity-mode'));

            const harvestedSlides = [];
            for (let i = 0; i < dataList.slides.length; i++) {
                await page.evaluate((idx) => window.setSlide(idx), i);
                await page.evaluate(() => document.fonts.ready);
                await page.waitForTimeout(1500); 

                const items = await page.evaluate(async () => {
                    const canvas = document.querySelector('.slide-wrapper.active .slide-canvas');
                    if (!canvas) return [];
                    const results = [];
                    const elements = Array.from(canvas.getElementsByTagName('*'));
                    
                    for (let elIdx = 0; elIdx < elements.length; elIdx++) {
                        const el = elements[elIdx];
                        // 強制分配 ID，若無則生成
                        if (!el.id) el.id = `canvas-obj-${elIdx}`;
                        el.setAttribute('data-harvest-id', el.id);

                        const rect = el.getBoundingClientRect();
                        const canvasRect = canvas.getBoundingClientRect();
                        const style = window.getComputedStyle(el);
                        
                        const hasBackground = style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent' && style.backgroundColor !== 'none';
                        const hasBorder = parseInt(style.borderWidth) > 0;
                        // 改進文字判定：只要節點包含直接文本且不為空
                        const hasDirectText = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim().length > 0);
                        
                        results.push({
                            id: el.id,
                            tagName: el.tagName,
                            x: rect.left - canvasRect.left,
                            y: rect.top - canvasRect.top,
                            w: rect.width,
                            h: rect.height,
                            color: style.color,
                            backgroundColor: style.backgroundColor,
                            opacity: parseFloat(style.opacity || 1),
                            fontSize: parseFloat(style.fontSize),
                            fontWeight: style.fontWeight,
                            fontFamily: style.fontFamily,
                            textAlign: style.textAlign,
                            borderWidth: parseFloat(style.borderWidth),
                            borderColor: style.borderColor,
                            boxShadow: style.boxShadow,
                            zIndex: style.zIndex,
                            text: hasDirectText ? el.innerText.trim() : null,
                            isImg: el.tagName === 'IMG',
                            src: el.tagName === 'IMG' ? el.src : null,
                            isRenderable: (hasBackground || hasBorder || hasDirectText || el.tagName === 'IMG') && rect.width >= 1 && rect.height >= 1
                        });
                    }
                    return results;
                });

                // 導出 debug 檔案 (為了讓用戶能追蹤中間畫布所有物件)
                const debugPath = path.join(this.projectPath, 'outputs', 'assets', `harvest_debug_slide_${i}.json`);
                if (!fs.existsSync(path.dirname(debugPath))) fs.mkdirSync(path.dirname(debugPath), { recursive: true });
                fs.writeFileSync(debugPath, JSON.stringify(items, null, 2));

                harvestedSlides.push({ name: dataList.slides[i].name, theme: dataList.slides[i].theme, items });
            }
            return harvestedSlides;
        } finally { await browser.close(); }
    } finally {
        server.close();
        if (fs.existsSync(path.join(this.projectPath, 'tmp_harvest.html'))) fs.unlinkSync(path.join(this.projectPath, 'tmp_harvest.html'));
    }
  }

  async compile(slides) {
    console.log(`🚀 [ENGINE] 啟動 V17.6 全量對位編譯...`);
    for (const slideData of slides) {
      const slide = this.pptx.addSlide();
      slide.background = { color: this.parseColor(slideData.theme.bg).hex };

      // 按照 zIndex 排序，確保圖層正確
      const sortedItems = slideData.items.filter(it => it.isRenderable).sort((a, b) => (parseInt(a.zIndex) || 0) - (parseInt(b.zIndex) || 0));

      for (const item of sortedItems) {
        const bgInfo = this.parseColor(item.backgroundColor);
        const textInfo = this.parseColor(item.color);
        const borderInfo = this.parseColor(item.borderColor);
        
        const opts = {
          x: this.toInches(item.x), y: this.toInches(item.y), w: this.toInches(item.w), h: this.toInches(item.h),
        };

        // 1. 繪製背景與邊框 (不再與文字互斥)
        if (!bgInfo.isTransparent || item.borderWidth > 0) {
            const shapeOpts = {
                ...opts,
                fill: bgInfo.isTransparent ? null : { color: bgInfo.hex, transparency: Math.round((1 - (bgInfo.alpha * item.opacity)) * 100) }
            };
            if (item.borderWidth > 0) {
                shapeOpts.line = { color: borderInfo.hex, width: item.borderWidth * this.UNIT_SCALE, transparency: Math.round((1 - (borderInfo.alpha * item.opacity)) * 100) };
            }
            slide.addShape(this.pptx.ShapeType.rect, shapeOpts);
        }

        // 2. 繪製圖片
        if (item.isImg && item.src) {
            slide.addImage({ 
                path: item.src, 
                ...opts,
                // 防止圖片被預設邊框影響
                sizing: { type: 'cover', w: opts.w, h: opts.h }
            });
        }

        // 3. 繪製文字 (疊加在背景之上)
        if (item.text) {
            const textOpts = {
                ...opts,
                fontSize: item.fontSize * this.UNIT_SCALE,
                color: textInfo.hex,
                fontFace: /[\u4e00-\u9fa5]/.test(item.text) ? 'Microsoft JhengHei' : 'Calibri',
                align: item.textAlign,
                bold: parseInt(item.fontWeight) > 400 || item.fontWeight === 'bold',
                fill: null, // 文字方塊背景透明，以免覆蓋剛才畫的 shape
                line: null,
                valign: 'middle'
            };
            slide.addText(item.text, textOpts);
        }
      }
    }
    const outputPath = path.join(this.projectPath, 'outputs', 'ppt-master_V17_6_UNIVERSAL.pptx');
    await this.pptx.writeFile({ fileName: outputPath });
    console.log(`✅ [COMPLETE] V17.6 產出成功: ${outputPath}`);
    return outputPath;
  }
}

async function run() {
    const rootPath = path.resolve(__dirname, '../../..');
    const targetPath = fs.existsSync(path.join(rootPath, 'ppt-master')) ? path.join(rootPath, 'ppt-master') : rootPath;
    
    console.log(`📂 [ENGINE] 正在掃描專案目錄: ${targetPath}`);
    const engine = new Engine(targetPath);
    const Renderer = require('./core/renderer');
    const slideFiles = fs.readdirSync(path.join(targetPath, 'slides')).filter(f => f.endsWith('.js')).sort();
    
    const rawDataList = { slides: [] };
    for (const file of slideFiles) {
        const filePath = path.join(targetPath, 'slides', file);
        delete require.cache[require.resolve(filePath)];
        const slideModule = require(filePath);
        const renderer = new Renderer({}, { name: file });
        if (slideModule.fillSlide) slideModule.fillSlide(renderer);
        rawDataList.slides.push({ 
            name: file, 
            theme: { bg: renderer.theme.bg }, 
            buffer: renderer.getSortedBuffer() 
        });
    }

    const truthSlides = await engine.harvest(rawDataList);
    await engine.compile(truthSlides);
}

if (require.main === module) run().catch(console.error);
module.exports = Engine;
