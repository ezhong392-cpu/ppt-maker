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
    this.PORT = 3192;
    
    this.LAYOUT_NAME = 'MASTER_DNA_192';
    this.pptx.defineLayout({ name: this.LAYOUT_NAME, width: 10, height: 5.625 });
    this.pptx.layout = this.LAYOUT_NAME;
    this.PX_TO_INCH = 10 / 1920; 
  }

  toInches(px) {
    return parseFloat(px || 0) * this.PX_TO_INCH;
  }

  /**
   * 精準色彩解析：支援 RGBA 並保留實體透明度
   */
  parseColor(colorStr) {
    if (!colorStr || colorStr === 'rgba(0, 0, 0, 0)' || colorStr === 'transparent' || colorStr === 'none') {
        return { hex: 'FFFFFF', transparency: 100, isTransparent: true };
    }
    
    // 處理 rgba(r, g, b, a)
    const rgbaMatch = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (rgbaMatch) {
        const r = parseInt(rgbaMatch[1]).toString(16).padStart(2, '0');
        const g = parseInt(rgbaMatch[2]).toString(16).padStart(2, '0');
        const b = parseInt(rgbaMatch[3]).toString(16).padStart(2, '0');
        const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
        return { 
            hex: (r + g + b).toUpperCase(), 
            transparency: Math.round((1 - a) * 100),
            isTransparent: a === 0
        };
    }

    // 處理 #hex
    let hex = colorStr.replace('#', '').toUpperCase();
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    return { hex: hex.length === 6 ? hex : 'FFFFFF', transparency: 0, isTransparent: false };
  }

  /**
   * 解析 Shadow 字串並轉化為 PPT Glow/Shadow
   */
  parseShadow(shadowStr) {
    if (!shadowStr || shadowStr === 'none') return null;
    // 範例: "rgba(127, 0, 255, 0.3) 0px 0px 10px 0px"
    const colorMatch = shadowStr.match(/rgba?\(.+?\)/);
    const nums = shadowStr.replace(/rgba?\(.+?\)/, '').trim().split(/\s+/).map(s => parseInt(s));
    
    if (colorMatch && nums.length >= 3) {
        const colorInfo = this.parseColor(colorMatch[0]);
        const blur = nums[2]; 
        return {
            size: Math.max(2, blur),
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

    return new Promise((resolve) => {
        server.listen(this.PORT, '127.0.0.1', () => resolve(server));
    });
  }

  async harvest(dataList) {
    console.log(`📡 [ENGINE V15.3] 啟動 Digital Twin 自動映射收割...`);
    
    const templatePath = path.join(__dirname, 'lib', 'canvas.template.html');
    let html = fs.readFileSync(templatePath, 'utf-8');
    html = html.replace('{{SLIDE_DATA}}', JSON.stringify(dataList));
    html = html.replace('{{TITLE}}', 'V15.3 Digital Twin');
    html = html.replace('{{CUSTOM_STYLES}}', '');
    
    const tempHtmlPath = path.join(this.projectPath, 'tmp_harvest.html');
    fs.writeFileSync(tempHtmlPath, html);

    const server = await this.startServer();
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

    await page.goto(`http://127.0.0.1:${this.PORT}/?harvest=true`);
    await page.waitForLoadState('networkidle');

    const harvestedSlides = [];

    for (let i = 0; i < dataList.slides.length; i++) {
        await page.evaluate((idx) => window.setSlide(idx), i);
        await page.waitForTimeout(1500); // 確保複雜濾鏡穩定

        const items = await page.evaluate(() => {
            return Array.from(document.querySelectorAll('.slide-wrapper.active .layer-item')).map(el => {
                const rect = el.getBoundingClientRect();
                const style = window.getComputedStyle(el);
                
                // 自動捕捉全量屬性
                return {
                    id: el.id,
                    type: el.getAttribute('data-type'),
                    content: el.innerText || '',
                    x: rect.left, y: rect.top, w: rect.width, h: rect.height,
                    color: style.color,
                    backgroundColor: style.backgroundColor,
                    fontSize: parseFloat(style.fontSize),
                    fontFace: style.fontFamily.split(',')[0].replace(/['"]/g, ''),
                    fontWeight: style.fontWeight,
                    textAlign: style.textAlign,
                    opacity: parseFloat(style.opacity || 1),
                    backdropFilter: style.backdropFilter || style.WebkitBackdropFilter || '',
                    filter: style.filter || '',
                    boxShadow: style.boxShadow || '',
                    borderColor: style.borderColor,
                    borderWidth: parseFloat(style.borderWidth),
                    borderRadius: style.borderRadius
                };
            });
        });

        // 審計：輸出關鍵 ID 的實體顏色
        items.forEach(it => {
            if (it.id.includes('rect-04commander') || it.id.includes('rect-01cover')) {
                console.log(`🔍 [AUDIT] ID: ${it.id} | BG: ${it.backgroundColor} | Shadow: ${it.boxShadow.substring(0, 30)}...`);
            }
        });

        harvestedSlides.push({ name: dataList.slides[i].name, theme: dataList.slides[i].theme, items });
    }

    await browser.close();
    server.close();
    if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath);
    return harvestedSlides;
  }

  async compile(slides) {
    console.log(`🚀 [PPT-MASTER V15.3] 開始 1:1 物理映射編譯...`);
    
    for (const slideData of slides) {
      const slide = this.pptx.addSlide();
      const bgInfo = this.parseColor(slideData.theme.bg);
      slide.background = { color: bgInfo.hex };

      // 物理網格 (與網頁背景對焦)
      for (let x = 0; x <= 1920; x += 32) {
          slide.addShape(this.pptx.ShapeType.line, { x: this.toInches(x), y: 0, w: 0, h: 5.625, line: { color: '1A0033', width: 0.1, transparency: 85 }});
      }
      for (let y = 0; y <= 1080; y += 32) {
          slide.addShape(this.pptx.ShapeType.line, { x: 0, y: this.toInches(y), w: 10, h: 0, line: { color: '1A0033', width: 0.1, transparency: 85 }});
      }

      for (const item of slideData.items) {
        const bgInfo = this.parseColor(item.backgroundColor);
        const textInfo = this.parseColor(item.color);
        const borderInfo = this.parseColor(item.borderColor);
        
        const opts = {
          x: this.toInches(item.x), y: this.toInches(item.y), w: this.toInches(item.w), h: this.toInches(item.h),
          fill: bgInfo.isTransparent ? null : { color: bgInfo.hex, transparency: Math.max(bgInfo.transparency, (1 - item.opacity) * 100) }
        };

        // 1. 自動模糊規約 (Filter & BackdropFilter Mapping)
        const blurMatch = (item.backdropFilter + item.filter).match(/blur\((\d+)px\)/);
        if (blurMatch) {
            opts.softEdge = parseInt(blurMatch[1]) * 1.2; 
        }

        // 2. 自動陰影規約 (Shadow to Glow)
        const glowData = this.parseShadow(item.boxShadow);
        if (glowData) {
            opts.glow = glowData;
        }

        // 3. 邊框與圓角
        if (item.borderWidth > 0) {
            opts.line = { color: borderInfo.hex, width: item.borderWidth * 0.5, transparency: borderInfo.transparency };
        }
        if (item.borderRadius && parseInt(item.borderRadius) > 0) {
            opts.rectRadius = parseInt(item.borderRadius) / 10;
        }

        if (item.type === 'text') {
            opts.fontSize = item.fontSize * 0.375;
            opts.color = textInfo.hex;
            opts.fontFace = item.fontFace;
            opts.align = item.textAlign;
            opts.bold = parseInt(item.fontWeight) > 400;
            slide.addText(item.content, opts);
        } else {
            slide.addShape(this.pptx.ShapeType.rect, opts);
        }
      }
    }

    const outputPath = path.join(this.projectPath, 'outputs', 'ppt-master_V15_3_TWIN.pptx');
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
    await engine.compile(truthSlides);
}

if (require.main === module) run().catch(console.error);
module.exports = Engine;
