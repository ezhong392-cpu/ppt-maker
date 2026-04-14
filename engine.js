const fs = require('fs');
const path = require('path');
const http = require('http');
const PptxGenJS = require('pptxgenjs');
const { chromium } = require('playwright');
const Capacitor = require('./core/OOXML_Capacitor');

/**
 * PPT-MASTER Engine V2.1.5 (Adaptive Aesthetic Edition)
 * 核心思維：自適應主題驅動，輸出路徑隔離。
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
    const StateLock = require('./core/StateLock');
    const lockManager = new StateLock(this.projectPath);

    const server = http.createServer((req, res) => {
        let urlPath = req.url.split('?')[0];

        // V2.1 API: Handle State Lock
        if (req.method === 'POST' && urlPath === '/api/lock') {
            let body = '';
            req.on('data', chunk => { body += chunk.toString(); });
            req.on('end', () => {
                try {
                    const { slideName, items } = JSON.parse(body);
                    lockManager.saveLock(slideName, items);
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ status: 'success' }));
                } catch (e) {
                    res.writeHead(400); res.end(JSON.stringify({ error: e.message }));
                }
            });
            return;
        }

        let filePath = path.join(this.projectPath, urlPath === '/' ? 'outputs/preview.html' : urlPath);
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
    console.log(`📡 [ENGINE] 啟動 V2.1.5 自適應主題收割模式...`);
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
            // Retina 級距渲染 (High-DPI)：確保截圖具備高像素密度
            const context = await browser.newContext({ 
                deviceScaleFactor: 2, 
                viewport: { width: 1920, height: 1080 } 
            });
            const page = await context.newPage();
            
            await page.goto(`http://127.0.0.1:${this.PORT}/?harvest=true`);
            await page.waitForLoadState('networkidle');
            // await page.evaluate(() => document.body.classList.add('is-purity-mode')); // 移除強制白底模式以支援透明收割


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
                        
                        const hasBackground = (style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent' && style.backgroundColor !== 'none') ||
                                              (style.backgroundImage !== 'none' && style.backgroundImage !== '');
                        const hasBorder = parseInt(style.borderWidth) > 0;
                        
                        // 終端文字節點判定：包含文字，且子元素中沒有人包含文字 (避免重複收割)
                        const rawText = el.innerText.trim();
                        const hasChildWithText = Array.from(el.children).some(c => c.innerText.trim().length > 0);
                        const isTextTerminal = rawText.length > 0 && !hasChildWithText;
                        
                        const isRenderable = (hasBackground || hasBorder || isTextTerminal || el.tagName === 'IMG') && rect.width >= 0.5 && rect.height >= 0.5;
                        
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
                            text: isTextTerminal ? rawText : null,
                            isImg: el.tagName === 'IMG',
                            // [V2.1.43] 跨瀏覽器捕捉強化：顯式獲取影響「大腦決策」的關鍵屬性
                            style: `${el.style.cssText}; background-image: ${style.backgroundImage}; filter: ${style.filter}; backdrop-filter: ${style.backdropFilter}; border-radius: ${style.borderRadius}; border-style: ${style.borderStyle};`, 
                            src: el.tagName === 'IMG' ? el.src : null,
                            isRenderable
                        });
                    }
                    return results;
                });

                const complexItems = items.filter(it => it.isRenderable && Capacitor.isTooComplex(it.style, 'rect'));
                if (complexItems.length > 0) {
                    const assetDir = path.join(this.projectPath, 'outputs', 'assets', 'harvested');
                    if (!fs.existsSync(assetDir)) fs.mkdirSync(assetDir, { recursive: true });

                    for (const it of complexItems) {
                        const fileName = `S${i}_L${it.zIndex || 0}_${it.id}_${it.tagName.toLowerCase()}.png`;
                        const filePath = path.join(assetDir, fileName);

                        await page.evaluate((targetId) => {
                            document.body.style.background = 'transparent';
                            const workspace = document.querySelector('#workspace');
                            if (workspace) workspace.style.background = 'transparent';
                            const main = document.querySelector('.main');
                            if (main) main.style.background = 'transparent';

                            const els = document.querySelectorAll('.layer-item');
                            els.forEach(el => {
                                el.style.display = (el.id === targetId) ? 'block' : 'none';
                                const hasExplicitBg = el.style.background && !el.style.background.includes('gradient');
                                if (!hasExplicitBg && (el.classList.contains('canvas-complex'))) {
                                    el.style.backgroundColor = 'transparent';
                                }
                            });

                            const canvas = document.querySelector('.slide-wrapper.active .slide-canvas');
                            if (canvas) {
                                canvas.style.background = 'transparent';
                                canvas.style.backgroundImage = 'none';
                            }
                        }, it.id);
                        
                        const blurRadius = Capacitor.getBlurRadius(it.style);
                        const padding = blurRadius * 1.5;
                        
                        const locator = page.locator(`[data-harvest-id="${it.id}"]`);
                        await locator.screenshot({ 
                            omitBackground: true, 
                            path: filePath,
                            clip: {
                                x: it.x - padding,
                                y: it.y - padding,
                                width: it.w + (padding * 2),
                                height: it.h + (padding * 2)
                            }
                        });
                        
                        it.harvestPadding = padding;
                        await page.evaluate(() => {
                            document.querySelectorAll('.layer-item').forEach(el => el.style.display = 'block');
                        });

                        it.src = filePath;
                        it.isImg = true;
                    }
                }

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
    const StateLock = require('./core/StateLock');
    const lockManager = new StateLock(this.projectPath);

    for (const slideData of slides) {
      const slide = this.pptx.addSlide();
      slide.background = { color: this.parseColor(slideData.theme.bg).hex };

      const lockedItems = lockManager.getLock(slideData.name);
      let itemsToRender = [];
      
      if (lockedItems) {
          itemsToRender = lockedItems.map(lockIt => {
              const harvestedIt = slideData.items.find(hIt => hIt.id === lockIt.id);
              return harvestedIt ? { ...lockIt, ...harvestedIt, x: lockIt.x, y: lockIt.y, w: lockIt.w, h: lockIt.h } : lockIt;
          });
      } else {
          itemsToRender = slideData.items;
      }
      
      const filteredItems = itemsToRender.filter(it => it.isRenderable);
      const sortedItems = filteredItems.sort((a, b) => {
          const la = (parseInt(a.zIndex || a.layer) || 0);
          const lb = (parseInt(b.zIndex || b.layer) || 0);
          if (la !== lb) return la - lb;
          if (a.type === 'text' && b.type !== 'text') return 1;
          if (a.type !== 'text' && b.type === 'text') return -1;
          return 0;
      });


      for (const item of sortedItems) {
        const s = (item.style || "").toLowerCase();
        const bgInfo = this.parseColor(item.backgroundColor);
        const textInfo = this.parseColor(item.color);
        const borderInfo = this.parseColor(item.borderColor);
        
        let rectRadius = 0;
        const radiusMatch = s.match(/border-radius:\s*(\d+)px/);
        if (radiusMatch) {
            const radiusPx = parseInt(radiusMatch[1]);
            rectRadius = Math.min(0.5, radiusPx / Math.max(item.w, item.h, 1));
        }

        let dashType = 'solid';
        if (s.includes('dashed')) dashType = 'dash';
        if (s.includes('dotted')) dashType = 'dot';

        const opts = {
          x: this.toInches(item.x), y: this.toInches(item.y), w: this.toInches(item.w), h: this.toInches(item.h),
        };

        if ((!bgInfo.isTransparent && !item.isImg) || item.borderWidth > 0) {
            const shapeOpts = {
                ...opts,
                fill: (bgInfo.isTransparent || item.isImg) ? null : { color: bgInfo.hex, transparency: Math.round((1 - (bgInfo.alpha * item.opacity)) * 100) },
                rectRadius: rectRadius
            };
            if (item.borderWidth > 0) {
                shapeOpts.line = { 
                    color: borderInfo.hex, 
                    width: item.borderWidth * this.UNIT_SCALE, 
                    transparency: Math.round((1 - (borderInfo.alpha * item.opacity)) * 100),
                    dashType: dashType
                };
            }
            slide.addShape(this.pptx.ShapeType.rect, shapeOpts);
        }

        if (item.isImg && item.src) {
            const p = item.harvestPadding || 0;
            const finalOpts = {
                path: item.src,
                x: this.toInches(item.x - p),
                y: this.toInches(item.y - p),
                w: this.toInches(item.w + (p * 2)),
                h: this.toInches(item.h + (p * 2))
            };
            slide.addImage(finalOpts);
        }

        if (item.text) {
            const isChinese = /[\u4e00-\u9fa5]/.test(item.text);
            const safeW = Math.min(10 - opts.x, opts.w);
            const safeH = Math.min(5.625 - opts.y, opts.h);

            const textOpts = {
                x: opts.x, 
                y: opts.y, 
                w: safeW, 
                h: safeH,
                fontSize: item.fontSize * this.UNIT_SCALE,
                color: textInfo.hex,
                fontFace: isChinese ? 'Microsoft JhengHei' : 'Calibri',
                align: item.textAlign,
                bold: parseInt(item.fontWeight) > 400 || item.fontWeight === 'bold',
                fill: null, 
                line: null,
                valign: 'middle',
                shrinkText: true,
                wrap: true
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
    const isPreview = process.argv.includes('--preview');
    const isCompile = process.argv.includes('--compile');
    const isSOP = isPreview || isCompile;

    const rootPath = path.resolve(__dirname, '../../..');
    
    // 取得路徑參數 (排除 flag)
    const pathArg = process.argv.find(arg => !arg.startsWith('--') && arg !== process.argv[0] && !arg.endsWith('engine.js'));
    let targetPath = pathArg ? path.resolve(pathArg) : null;
    
    if (!targetPath) {
        targetPath = fs.existsSync(path.join(rootPath, 'ppt-master')) ? path.join(rootPath, 'ppt-master') : rootPath;
    }

    console.log(`📂 [ENGINE] 正在掃描專案目錄: ${targetPath}`);
    const engine = new Engine(targetPath);
    const Renderer = require('./core/renderer');
    const slidesDir = path.join(targetPath, 'slides');
    if (!fs.existsSync(slidesDir)) fs.mkdirSync(slidesDir, { recursive: true });
    const slideFiles = fs.readdirSync(slidesDir).filter(f => f.endsWith('.js')).sort();
    
    if (slideFiles.length === 0) {
        console.warn(`\n⚠️  [PROCESS ALERT] 偵測到 slides/ 資料夾為空！`);
        console.warn(`👉 這代表您尚未將 [GATE 1] 的提案內容轉化為繪圖代碼。`);
        console.warn(`👉 請先讓 AI 產出實體 JS 檔案至 ${slidesDir} 後，再進行預覽。\n`);
    }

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

    if (isCompile) {
        // [GATE 3] 物理編譯：強制執行收割以確保資產完整
        console.log(`🚀 [ENGINE] 進入 GATE 3: 執行物理編譯 (含資產收割)...`);
        const truthSlides = await engine.harvest(rawDataList);
        await engine.compile(truthSlides);
        return;
    }


    if (isPreview) {
        // [GATE 2] 網頁預覽：啟動 Server 並保持運行
        console.log(`📡 [ENGINE] 進入 GATE 2: 啟動預覽服務...`);
        const outputsDir = path.join(targetPath, 'outputs');
        if (!fs.existsSync(outputsDir)) fs.mkdirSync(outputsDir, { recursive: true });

        const templatePath = path.join(__dirname, 'lib', 'canvas.template.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = html.replace('{{SLIDE_DATA}}', JSON.stringify(rawDataList));
        
        const previewPath = path.join(outputsDir, 'preview.html');
        fs.writeFileSync(previewPath, html);
        
        const server = await engine.startServer();
        const port = server.address().port;
        console.log(`\n✅ [PREVIEW READY] 請在瀏覽器開啟以下網址進行校閱：`);
        console.log(`👉 http://127.0.0.1:${port}/outputs/preview.html`);
        console.log(`👉 點擊網頁中的「LOCK SNAPSHOT」後再執行 --compile\n`);
        return; // Server 不會自動關閉
    }


    // 預設行為 (自動化全流)：僅供快速測試，不符合正式 SOP
    console.warn(`⚠️ [SOP WARNING] 偵測到傳統執行流，建議使用 --preview 與 --compile 分段執行。`);
    const truthSlides = await engine.harvest(rawDataList);
    await engine.compile(truthSlides);
}


if (require.main === module) run().catch(console.error);
module.exports = Engine;
