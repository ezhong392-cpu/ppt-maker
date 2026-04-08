const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

/**
 * PPT-MASTER Core Harvester (Circulatory System)
 * 職責：啟動無頭瀏覽器，從物理網頁中提取 1:1 的座標、字體、以及局部渲染圖片。
 */
class Harvester {
    constructor(options = {}) {
        this.options = options;
        this.browser = null;
        this.page = null;
    }

    async init() {
        this.browser = await chromium.launch({ headless: true });
        const context = await this.browser.newContext({
            viewport: { width: 1920, height: 1080 },
            deviceScaleFactor: 2 
        });
        this.page = await context.newPage();
    }

    /**
     * 從物理網頁擷取數據
     * @param {string} htmlPath 網頁絕對路徑
     * @param {string} outputDir 輸出目錄
     */
    async harvest(htmlPath, outputDir) {
        if (!this.page) await this.init();

        const snapshotsDir = path.join(outputDir, 'assets', 'snapshots');
        if (!fs.existsSync(snapshotsDir)) fs.mkdirSync(snapshotsDir, { recursive: true });

        const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}?harvest=true`;
        console.log(`[Harvester] Opening ${fileUrl}...`);

        try {
            await this.page.goto(fileUrl, { waitUntil: 'networkidle' });
            // V12.6 強化：等待字體與動態 JS 渲染完成
            await this.page.evaluate(() => document.fonts.ready);
            await this.page.waitForTimeout(1500); 

            // 注入 dom-to-image-more
            const scriptPath = path.join(__dirname, '../node_modules/dom-to-image-more/dist/dom-to-image-more.min.js');
            if (fs.existsSync(scriptPath)) {
                await this.page.addScriptTag({ path: scriptPath });
            } else {
                await this.page.addScriptTag({ url: 'https://cdnjs.cloudflare.com/ajax/libs/dom-to-image-more/3.1.6/dom-to-image-more.min.js' });
            }

            const blueprint = [];
            const slides = await this.page.$$('.slide-canvas');
            
            for (let sIdx = 0; sIdx < slides.length; sIdx++) {
                const canvas = slides[sIdx];
                
                // V12.8 關鍵修復：將投影片滾動到視口，否則 getBoundingClientRect 會回傳 0 (解決擠在左上角問題)
                await canvas.evaluate(el => {
                    el.scrollIntoView();
                    el.style.visibility = 'visible';
                    el.style.display = 'block';
                });
                await this.page.waitForTimeout(500); // 給予佈局重排時間

                const items = [];
                const nodes = await canvas.$$('.layer-item');
                
                console.log(`[Harvester] Processing Slide ${sIdx + 1} (${nodes.length} elements)...`);

                for (let nIdx = 0; nIdx < nodes.length; nIdx++) {
                    const node = nodes[nIdx];
                    
                    // 採集座標與樣式 (在瀏覽器中執行)
                    const payload = await node.evaluate(async (el) => {
                        const style = window.getComputedStyle(el);
                        const complexAttr = el.getAttribute('data-complex') === 'true';
                        const exportType = complexAttr ? 'image' : (el.getAttribute('data-export') || 'vector');
                        const id = el.id;

                        // 解析 RGBA 色碼 (提取 Hex 與 Alpha)
                        // 解析色彩並分離 Alpha (對齊 OOXML 規範)
                        function parseColor(col) {
                            if (!col || col === 'rgba(0, 0, 0, 0)' || col === 'transparent') 
                                return { hex: null, alpha: 0 };
                            
                            const rgba = col.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
                            if (rgba) {
                                const hex = [rgba[1], rgba[2], rgba[3]]
                                    .map(x => parseInt(x).toString(16).padStart(2, '0'))
                                    .join('')
                                    .toUpperCase(); // OOXML 期望大寫且無 #
                                const alpha = rgba[4] ? parseFloat(rgba[4]) : 1;
                                return { hex, alpha };
                            }
                            
                            // 處理 Hex 格式
                            let hex = col.replace('#', '');
                            if (hex.length === 3) hex = hex.split('').map(x => x+x).join('');
                            return { hex: hex.toUpperCase(), alpha: 1 };
                        }

                        const bgData = parseColor(style.backgroundColor);
                        const textColorData = parseColor(style.color);

                        // 提取旋轉角度
                        let rotation = 0;
                        const transform = style.transform;
                        if (transform && transform !== 'none') {
                            const values = transform.split('(')[1].split(')')[0].split(',');
                            const a = values[0] || '1';
                            const b = values[1] || '0';
                            rotation = Math.round(Math.atan2(b, a) * (180 / Math.PI));
                        }
                        // 如果有顯式屬性則優先 (Data-driven)
                        const attrRotation = el.getAttribute('data-rotation');
                        if (attrRotation) rotation = parseFloat(attrRotation);

                        // 使用 getBoundingClientRect 獲取相對於視窗的座標，並扣除畫布偏移 (精確對位修復)
                        const rect = el.getBoundingClientRect();
                        const canvasRect = el.closest('.slide-canvas').getBoundingClientRect();
                        
                        const w = rect.width;
                        const h = rect.height;
                        const x = rect.left - canvasRect.left;
                        const y = rect.top - canvasRect.top;

                        const data = {
                            id,
                            type: el.getAttribute('data-type') || (el.tagName.toLowerCase() === 'img' ? 'image' : (el.innerText ? 'text' : 'shape')),
                            valColor: el.getAttribute('data-val-color'),
                            x: x,
                            y: y,
                            w: w,
                            h: h,
                            relX: (x / 1920) * 100,
                            relY: (y / 1080) * 100,
                            layer: parseInt(el.getAttribute('data-layer') || style.zIndex || '1'),
                            export: exportType,
                            backgroundColor: bgData.hex,
                            alpha: Math.min(bgData.alpha, parseFloat(style.opacity || '1')), // 整合透明度
                            rotation: rotation,
                            animation: el.classList.contains('animated') ? {
                                type: Array.from(el.classList).find(c => c.startsWith('ani-'))?.replace('ani-', ''),
                                delay: parseInt(el.style.animationDelay || '0')
                            } : null
                        };

                        if (data.type === 'text') {
                            data.content = el.innerText;
                            data.fontSizePx = parseFloat(style.fontSize);
                            data.fontSize = (parseFloat(style.fontSize) / 192) * 72; 
                            data.color = textColorData.hex;
                            data.textAlpha = textColorData.alpha;
                            data.fontFace = style.fontFamily.split(',')[0].replace(/['"]/g, '');
                            data.align = style.textAlign;
                            data.bold = style.fontWeight === 'bold' || parseInt(style.fontWeight) >= 700;
                        }

                        // 如果需要點陣化，使用精確寬高
                        if (exportType === 'image') {
                            try {
                                data.imageData = await domtoimage.toPng(el, {
                                    width: w * 2, height: h * 2,
                                    style: { transform: 'none', margin: '0' }
                                });
                            } catch (e) { data.error = e.message; }
                        }
                        return data;
                    });

                    // 在 Node.js 端處理實體檔案儲存
                    if (payload.export === 'image' && payload.imageData) {
                        const snapPath = path.join(snapshotsDir, `${payload.id}.png`);
                        const base64Data = payload.imageData.replace(/^data:image\/png;base64,/, "");
                        fs.writeFileSync(snapPath, base64Data, 'base64');
                        payload.path = snapPath;
                        delete payload.imageData; // 移除大數據以縮減 Blueprint 體積
                    }

                    items.push(payload);
                }
                blueprint.push({ name: `Slide ${sIdx + 1}`, items });
            }

            return blueprint;
        } catch (err) {
            console.error('[Harvester] Fatal Error:', err);
            throw err;
        } finally {
            await this.close();
        }
    }

    async close() {
        if (this.browser) {
            await this.browser.close();
            this.browser = null;
        }
    }
}

module.exports = Harvester;
