/**
 * SVG to PPTX Conversion Engine for Single Element (PROGRAMMATIC_VECTOR)
 * 職責：將一個特定的 SVG 元素檔案，解析並精確對位轉換為 PPTX 簡報當中的多個 PowerPoint 原生幾何（custGeom）與文字。
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { imageSize } = require('image-size');
const { uprightCopy } = require('../media/image_orientation');
const { addNativeDataObject } = require('./native_data_objects');
const { SPECIAL_NATIVE_TYPES, parseSpecialNativeObject } = require('../pptx/special_objects');

// SVG 文字未宣告 font-family 時使用的預設字型（量文字寬度時也用同一套字型）
const { DEFAULT_FONT, DEFAULT_FONT_STACK } = require('./default_font');
const { installSettleAnimations } = require('./settle_animations');

// 編譯時產生的暫存圖片（base64 解碼）放在系統暫存資料夾，
// pptxgenjs 在 writeFile 時才讀取圖片，所以由呼叫端在寫完 PPTX 後呼叫 cleanupTempImages()
let tempImageDir = null;
function getTempImageDir() {
    if (!tempImageDir) tempImageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-maker-'));
    return tempImageDir;
}
function cleanupTempImages() {
    if (tempImageDir) {
        fs.rmSync(tempImageDir, { recursive: true, force: true });
        tempImageDir = null;
    }
}

/**
 * 依 SVG 的 preserveAspectRatio 計算圖片在投影片上的位置（單位與 box 相同）
 * - none：拉伸填滿 box
 * - meet（預設）：等比縮小到放得進 box，依對齊方式擺放，外框就是圖片實際範圍
 * - slice：等比放大到蓋滿 box，外框等於 box，超出的部分用 crop 裁掉
 * 讀不到圖片尺寸時退回拉伸
 * @returns {{x, y, w, h, crop?: {x, y, w, h}}} crop 是以縮放後的圖片為座標的保留範圍
 */
function fitImageToBox(imgPath, box, preserveAspectRatio) {
    const [align = 'xMidYMid', mode = 'meet'] = (preserveAspectRatio || '').trim().split(/\s+/).filter(Boolean);
    if (align === 'none' || !(box.w > 0) || !(box.h > 0)) return { ...box };
    let iw, ih;
    try {
        // 用原始像素尺寸：PowerPoint 不理 EXIF 方向，照片已在編譯前轉正（轉正失敗時照原始像素擺，至少不變形）
        ({ width: iw, height: ih } = imageSize(imgPath));
    } catch (e) {
        return { ...box };
    }
    if (!(iw > 0) || !(ih > 0)) return { ...box };

    const m = /^x(Min|Mid|Max)Y(Min|Mid|Max)$/.exec(align);
    const factor = { Min: 0, Mid: 0.5, Max: 1 };
    const ax = m ? factor[m[1]] : 0.5, ay = m ? factor[m[2]] : 0.5;
    const slice = mode === 'slice';
    const scale = slice ? Math.max(box.w / iw, box.h / ih) : Math.min(box.w / iw, box.h / ih);
    const dw = iw * scale, dh = ih * scale;
    if (!slice) return { x: box.x + (box.w - dw) * ax, y: box.y + (box.h - dh) * ay, w: dw, h: dh };
    return { x: box.x, y: box.y, w: dw, h: dh, crop: { x: (dw - box.w) * ax, y: (dh - box.h) * ay, w: box.w, h: box.h } };
}

/**
 * 找出 <image> 的圖片檔：base64 寫成暫存檔，相對路徑依序找 SVG 旁、專案的 user_images、專案根目錄
 * @returns {string} 找不到時回傳空字串
 */
function resolveImagePath(href, svgPath, index) {
    if (href.startsWith('data:image/')) {
        try {
            const match = href.replace(/\s+/g, '').match(/^data:image\/([\w.+-]+);base64,(.+)$/);
            if (!match) return '';
            const ext = match[1] === 'svg+xml' ? 'svg' : match[1];
            const tempFile = path.join(getTempImageDir(), `svg_embedded_${Date.now()}_${index}.${ext}`);
            fs.writeFileSync(tempFile, Buffer.from(match[2], 'base64'));
            return tempFile;
        } catch (e) {
            console.error(`  [SVG Engine] ❌ Base64 解碼失敗:`, e);
            return '';
        }
    }
    const candidates = [
        path.resolve(path.dirname(svgPath), href),
        path.resolve(svgPath, '..', '..', 'user_images', path.basename(href)),
        path.resolve(svgPath, '..', '..', href)
    ];
    return candidates.find(p => fs.existsSync(p)) || '';
}

/**
 * 將單一 SVG 檔案轉換並掛入投影片
 * @param {object} slide - pptxgenjs slide 物件
 * @param {object} pres  - pptxgenjs pres 物件（用於 ShapeType）
 * @param {string} svgPath  - SVG 檔案的完整路徑
 * @param {object} layout   - 元素在投影片上的版面配置 { x_px, y_px, w_px, h_px }
 * @param {object} slideLayout - 全局版面尺寸 { W_PX, H_PX, W_IN, H_IN }
 * @param {object} browser - 可選，共用的 Playwright 瀏覽器實例
 * @param {string} elementId - 元素 ID（用於命名與 Z-Index 排序）
 * @param {number} startPathCount - 累計的 pathCount 起點，避免 placeholder 命名衝突
 * @returns {object} { replacements, shapeCount, nextPathCount }
 */
async function convertSvgToSlide(slide, pres, svgPath, layout, slideLayout, browser, elementId = 'EL', startPathCount = 0, options = {}) {
    if (!fs.existsSync(svgPath)) {
        throw new Error(`SVG file not found: ${svgPath}`);
    }

    const svgContent = fs.readFileSync(svgPath, 'utf8');

    // 1. 管理 Playwright 瀏覽器生命週期
    let localBrowser = null;
    let playwrightBrowser = browser;
    if (!playwrightBrowser) {
        const { chromium } = require('playwright');
        localBrowser = await chromium.launch({ headless: true });
        playwrightBrowser = localBrowser;
    }

    const page = await playwrightBrowser.newPage({
        viewport: { width: 1920, height: 1080 }
    });

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { width: 1920px; height: 1080px; overflow: hidden; background: transparent; }
                /* 預設字型放在 @layer：SVG 自己 <style> 的 :root、svg 規則一律優先 */
                @layer ppt-maker-default { html { font-family: ${DEFAULT_FONT_STACK}; } }
                svg { display: block; position: absolute; top: 0; left: 0; }
            </style>
        </head>
        <body>
            ${svgContent}
        </body>
        </html>
    `;
    await page.setContent(htmlContent);
    await installSettleAnimations(page);

    // 2. 在瀏覽器內部執行高精度 DOM 遍歷與坐標映射
    const parsedData = await page.evaluate((layoutOpts) => {
        const svg = document.querySelector('svg');
        if (!svg) return null;

        // CSS 動畫（@keyframes 淡入、長條長出來）：跳到播完的樣子再量，不然量到的是第 0 秒（透明、長度 0）；
        // 無限循環的（脈動、旋轉）取消。搬動、複製或取消隱藏元素會讓動畫重播，所以每個這類步驟之後再做一次
        // （函式本體在 utils/svg/settle_animations.js，與預覽、設計檢查共用）
        const settleAnimations = typeof window.__pptMakerSettleAnimations === 'function' ? window.__pptMakerSettleAnimations : () => 0;
        settleAnimations();

        // <use> 展開成實際的圖形：重複使用的圖示（<symbol> 或任何有 id 的元素）複製一份放進 <g>，
        // 之後就跟手寫的圖形一樣轉換。<use> 上的 x/y、transform、填色等樣式放在外層 <g> 讓裡面繼承
        const SVG_NS = 'http://www.w3.org/2000/svg';

        // 線寬一律用算好的樣式：<style> 的規則會蓋過 stroke-width 屬性，em、vw 也已換成 px；
        // 百分比依畫布對角線 ÷ √2 換算（SVG 規定的基準）
        function strokeWidthPx(style, fallback) {
            const raw = String((style && style.strokeWidth) || '').trim();
            const v = parseFloat(raw);
            if (!Number.isFinite(v) || v < 0) return fallback;
            if (!raw.endsWith('%')) return v;
            const vb = svg.viewBox && svg.viewBox.baseVal;
            let w = vb && vb.width, h = vb && vb.height;
            if (!(w > 0 && h > 0)) {
                try { w = svg.width.baseVal.value; h = svg.height.baseVal.value; } catch (e) {}
            }
            return w > 0 && h > 0 ? v / 100 * Math.sqrt((w * w + h * h) / 2) : fallback;
        }

        // 換掉元素（<a>、巢狀 <svg> → <g>）時，<style> 裡用標籤寫的規則（a text {...}、svg svg path {...}）會對不上；
        // 先記下整棵子樹算好的樣式，換完之後有變的再寫回 inline style
        const KEPT_PROPS = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'stroke-dasharray',
            'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'font-family', 'font-size', 'font-weight', 'font-style',
            'text-decoration-line', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'text-transform', 'visibility',
            'display', 'filter', 'color', 'paint-order', 'marker-start', 'marker-end', 'marker-mid', 'clip-path'];
        function replaceKeepingStyle(oldEl, newEl) {
            const nodes = [oldEl, ...oldEl.querySelectorAll('*')];
            const before = nodes.map(n => {
                const cs = window.getComputedStyle(n);
                return KEPT_PROPS.map(prop => cs.getPropertyValue(prop));
            });
            while (oldEl.firstChild) newEl.appendChild(oldEl.firstChild);
            oldEl.replaceWith(newEl);
            if (forcedShown.has(oldEl)) { forcedShown.delete(oldEl); forcedShown.add(newEl); }
            nodes.forEach((n, i) => {
                const target = i === 0 ? newEl : n;
                const cs = window.getComputedStyle(target);
                KEPT_PROPS.forEach((prop, k) => {
                    if (before[i][k] && cs.getPropertyValue(prop) !== before[i][k]) target.style.setProperty(prop, before[i][k]);
                });
            });
        }

        // 隱藏的元素（display:none、visibility:hidden）；visibility 可以被子元素改回 visible，所以群組只看 display
        const isHidden = (el) => {
            const cs = window.getComputedStyle(el);
            return cs.display === 'none' || (el.localName !== 'g' && (cs.visibility === 'hidden' || cs.visibility === 'collapse'));
        };
        // show.json 指名、但在 SVG 裡設成隱藏的物件：進場動畫的對象照常轉換（放映時會先藏起來），
        // 其他（連結的點擊範圍、觸發物件、離場或強調動畫）轉成完全透明，保留物件但看不到
        const revealIds = new Set(layoutOpts.revealIds || []);
        const ghostIds = new Set(layoutOpts.ghostIds || []);
        // 動畫指名的 <g>：裡面的圖形、文字與照片要包成同一個 PowerPoint 群組，才能當成一個物件來動
        const motionIds = new Set(layoutOpts.motionIds || []);
        const motionConflicts = [];
        const keptMarkerModes = new Map();
        const keepModeOf = el => {
            if (keptMarkerModes.has(el)) return keptMarkerModes.get(el);
            const id = el && el.getAttribute && el.getAttribute('id');
            return !id ? null : revealIds.has(id) ? 'reveal' : ghostIds.has(id) ? 'ghost' : null;
        };
        const isGhost = el => {
            for (let n = el; n && n !== svg && n.nodeType === 1; n = n.parentElement) {
                const mode = keepModeOf(n);
                if (mode) return mode === 'ghost' && keptHidden.has(n);
            }
            return false;
        };
        const keptHidden = new Set();   // 本來是隱藏、因為 show.json 指名才轉換的物件
        const forcedShown = new Set();  // 為了量尺寸暫時取消 display:none 的祖先

        const USE_OWN_ATTRS = new Set(['href', 'xlink:href', 'x', 'y', 'width', 'height', 'transform']);
        for (let round = 0; round < 10; round++) {
            const uses = Array.from(svg.querySelectorAll('use'));
            if (!uses.length) break;
            for (const use of uses) {
                const ref = (use.getAttribute('href') || use.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '').trim();
                const target = ref.startsWith('#') ? document.getElementById(ref.slice(1)) : null;
                if (!target || target === use || target.contains(use)) { use.remove(); continue; }
                const g = document.createElementNS(SVG_NS, 'g');
                for (const attr of Array.from(use.attributes)) {
                    if (!USE_OWN_ATTRS.has(attr.name)) g.setAttribute(attr.name, attr.value);
                }
                const x = parseFloat(use.getAttribute('x')) || 0, y = parseFloat(use.getAttribute('y')) || 0;
                g.setAttribute('transform', `${use.getAttribute('transform') || ''} translate(${x} ${y})`.trim());
                let holder = g;
                if (target.localName === 'symbol') {
                    // <symbol viewBox> 依 <use> 的寬高縮放（preserveAspectRatio 預設 xMidYMid meet）
                    const vbox = target.viewBox && target.viewBox.baseVal;
                    if (vbox && vbox.width > 0 && vbox.height > 0) {
                        // 沒寫寬高時跟瀏覽器一樣是 100%（整個畫布），百分比以畫布尺寸換算
                        const rootBox = svg.viewBox.baseVal;
                        const full = {
                            width: (rootBox && rootBox.width) || parseFloat(svg.getAttribute('width')) || layoutOpts.w_px,
                            height: (rootBox && rootBox.height) || parseFloat(svg.getAttribute('height')) || layoutOpts.h_px
                        };
                        const size = name => {
                            const raw = (use.getAttribute(name) || target.getAttribute(name) || '100%').trim();
                            const v = parseFloat(raw);
                            if (!Number.isFinite(v) || v <= 0) return full[name];
                            return raw.endsWith('%') ? full[name] * v / 100 : v;
                        };
                        const w = size('width'), h = size('height');
                        const [align = 'xMidYMid', mode = 'meet'] = (target.getAttribute('preserveAspectRatio') || '').trim().split(/\s+/).filter(Boolean);
                        let sx = w / vbox.width, sy = h / vbox.height, tx = 0, ty = 0;
                        if (align !== 'none') {
                            const k = mode === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
                            const m = /^x(Min|Mid|Max)Y(Min|Mid|Max)$/.exec(align);
                            const f = { Min: 0, Mid: 0.5, Max: 1 };
                            tx = (w - vbox.width * k) * (m ? f[m[1]] : 0.5);
                            ty = (h - vbox.height * k) * (m ? f[m[2]] : 0.5);
                            sx = sy = k;
                        }
                        holder = document.createElementNS(SVG_NS, 'g');
                        holder.setAttribute('transform', `translate(${tx} ${ty}) scale(${sx} ${sy}) translate(${-vbox.x} ${-vbox.y})`);
                        g.appendChild(holder);
                    }
                    for (const child of Array.from(target.childNodes)) holder.appendChild(child.cloneNode(true));
                } else {
                    holder.appendChild(target.cloneNode(true));
                }
                // 複製出來的元素不能留 id（會跟原件重複）；<use> 自己的 id 留在外層 <g>
                holder.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
                use.replaceWith(g);
            }
        }

        settleAnimations(); // <use> 複製出來的元素
        // show.json 指名的物件在 display:none 的群組裡時，先暫時取消祖先的 display:none：
        // 必須在巢狀 <svg> 與 marker-mid 展開前做，否則 getScreenCTM() 回傳 null、marker-mid 會被當隱藏略過
        const revealKeptElements = () => {
            const list = [
                ...[...revealIds, ...ghostIds].map(id => document.getElementById(id)),
                ...keptMarkerModes.keys()
            ].filter(el => el && svg.contains(el) && !el.closest('defs, symbol, marker, clipPath, pattern, mask'));
            for (const el of list) {
                for (let n = el; n && n !== svg; n = n.parentElement) {
                    if (window.getComputedStyle(n).display === 'none') { n.style.display = 'inline'; forcedShown.add(n); }
                }
            }
            return list;
        };
        let keptElements = revealKeptElements();
        // 巢狀 <svg>（直接貼進來的圖示）：換成 <g transform>，保留位置、viewBox 縮放與 preserveAspectRatio。
        // 變換由瀏覽器算（內容座標 → 外層座標）；由內而外處理，外層的百分比尺寸才不會跟著變。
        // 巢狀 svg 預設會裁掉 viewBox 以外的部分，這裡不裁（圖示通常不會超出）
        const NESTED_OWN_ATTRS = new Set(['x', 'y', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'overflow', 'transform', 'version', 'baseProfile']);
        for (const nested of Array.from(svg.querySelectorAll('svg')).reverse()) {
            if (nested.closest('defs, symbol, marker, clipPath, pattern, mask')) continue;
            const parent = nested.parentNode;
            let m = null;
            try {
                const probe = document.createElementNS(SVG_NS, 'g');
                nested.appendChild(probe);
                const inner = probe.getScreenCTM();
                probe.remove();
                const outer = parent.getScreenCTM && parent.getScreenCTM();
                if (inner && outer) m = outer.inverse().multiply(inner);
            } catch (e) {}
            if (!m || ![m.a, m.b, m.c, m.d, m.e, m.f].every(Number.isFinite)) continue;
            // 裡面的百分比（width="100%" 的圖示底板）是以這個 svg 的 viewBox 算的，換成 <g> 之前先換算成數值
            for (const el of nested.querySelectorAll('*')) {
                for (const name of ['x', 'y', 'dx', 'dy', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2']) {
                    const raw = el.getAttribute(name);
                    const base = raw && raw.includes('%') && el[name] && el[name].baseVal;
                    if (!base) continue;
                    if (typeof base.value === 'number' && Number.isFinite(base.value)) {
                        el.setAttribute(name, String(base.value));
                    } else if (typeof base.numberOfItems === 'number') {
                        // <text>／<tspan> 的 x、y、dx、dy 是長度清單
                        const values = [];
                        for (let i = 0; i < base.numberOfItems; i++) values.push(base.getItem(i).value);
                        if (values.every(Number.isFinite)) el.setAttribute(name, values.join(' '));
                    }
                }
            }
            // 百分比線寬也是以這個 svg 的視窗（viewBox，沒有就用寬高）的對角線 ÷ √2 算
            let vw = 0, vh = 0;
            try {
                const vb = nested.viewBox && nested.viewBox.baseVal;
                if (vb && vb.width > 0 && vb.height > 0) { vw = vb.width; vh = vb.height; }
                else { vw = nested.width.baseVal.value; vh = nested.height.baseVal.value; }
            } catch (e) {}
            if (vw > 0 && vh > 0) {
                for (const el of nested.querySelectorAll('*')) {
                    const sw = String(window.getComputedStyle(el).strokeWidth || '').trim();
                    if (sw.endsWith('%') && Number.isFinite(parseFloat(sw))) {
                        el.style.strokeWidth = `${parseFloat(sw) / 100 * Math.sqrt((vw * vw + vh * vh) / 2)}px`;
                    }
                }
            }
            const g = document.createElementNS(SVG_NS, 'g');
            for (const attr of Array.from(nested.attributes)) {
                if (NESTED_OWN_ATTRS.has(attr.name) || attr.name === 'xmlns' || attr.name.startsWith('xmlns:')) continue;
                g.setAttribute(attr.name, attr.value);
            }
            g.setAttribute('transform', `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`);
            replaceKeepingStyle(nested, g);
            // 頁面樣式的 svg { display: block } 不適用 <g>
            if (g.style.display === 'block') g.style.removeProperty('display');
        }

        settleAnimations(); // 巢狀 svg 搬進 <g> 的元素
        // marker-mid（折線圖每個資料點上的圓點）：PowerPoint 只有線段兩端的線頭，
        // 在中間每個頂點複製一份 marker 的圖形（放在線條後面一個兄弟 <g>），之後跟手畫的圖形一樣轉換。
        // 含圓弧的路徑略過（圓弧會被切成多段曲線，頂點對不上），編譯時提醒
        const skippedMidMarkers = [];
        const isHiddenForMid = (el) => {
            if (!isHidden(el)) return false;
            const keptRoot = keptElements.find(k => k === el || k.contains(el));
            if (!keptRoot) return true;
            for (let n = el; n && n !== keptRoot; n = n.parentElement) {
                const cs = window.getComputedStyle(n);
                if (cs.display === 'none' || forcedShown.has(n)) return true;
                if (n.localName !== 'g' && (cs.visibility === 'hidden' || cs.visibility === 'collapse')) {
                    const pVis = !n.parentElement || window.getComputedStyle(n.parentElement).visibility === 'visible';
                    if (pVis) return true;
                }
            }
            return false;
        };
        for (const el of Array.from(svg.querySelectorAll('polyline, polygon, path'))) {
            if (el.closest('defs, symbol, marker, clipPath, pattern, mask') || isHiddenForMid(el)) continue;
            const ref = el.getAttribute('marker-mid') || window.getComputedStyle(el).markerMid || '';
            const id = (/url\(\s*["']?#([^"')]+)["']?\s*\)/.exec(ref) || [])[1];
            const marker = id && document.getElementById(id);
            if (!marker || marker.localName !== 'marker') continue;
            // 頂點與進出方向
            const verts = [];
            const add = (x, y, inDir) => verts.push({ x, y, inDir, outDir: null });
            const setOut = (dir) => { if (verts.length) verts[verts.length - 1].outDir = dir; };
            if (el.localName === 'path') {
                const d = el.getAttribute('d') || '';
                if (/[Aa]/.test(d)) { skippedMidMarkers.push(el.id ? `#${el.id}` : '<path>'); continue; }
                let cur = null, start = null;
                for (const c of parseSvgPath(d)) {
                    const dir = (ax, ay, bx, by) => [bx - ax, by - ay];
                    const nonZero = (...ds) => ds.find(v => v && (v[0] || v[1])) || null;
                    if (c.code === 'M') { cur = [c.x, c.y]; start = cur; add(c.x, c.y, null); }
                    else if (c.code === 'L' && cur) { const v = dir(cur[0], cur[1], c.x, c.y); setOut(v); add(c.x, c.y, v); cur = [c.x, c.y]; }
                    else if (c.code === 'C' && cur) {
                        setOut(nonZero(dir(cur[0], cur[1], c.x1, c.y1), dir(cur[0], cur[1], c.x2, c.y2), dir(cur[0], cur[1], c.x, c.y)));
                        add(c.x, c.y, nonZero(dir(c.x2, c.y2, c.x, c.y), dir(c.x1, c.y1, c.x, c.y), dir(cur[0], cur[1], c.x, c.y)));
                        cur = [c.x, c.y];
                    } else if (c.code === 'Q' && cur) {
                        setOut(nonZero(dir(cur[0], cur[1], c.x1, c.y1), dir(cur[0], cur[1], c.x, c.y)));
                        add(c.x, c.y, nonZero(dir(c.x1, c.y1, c.x, c.y), dir(cur[0], cur[1], c.x, c.y)));
                        cur = [c.x, c.y];
                    } else if (c.code === 'Z' && cur && start && (cur[0] !== start[0] || cur[1] !== start[1])) {
                        const v = dir(cur[0], cur[1], start[0], start[1]); setOut(v); add(start[0], start[1], v); cur = start;
                    }
                }
            } else {
                const nums = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(parseFloat).filter(Number.isFinite);
                for (let i = 0; i + 1 < nums.length; i += 2) {
                    const prev = verts[verts.length - 1];
                    const v = prev ? [nums[i] - prev.x, nums[i + 1] - prev.y] : null;
                    setOut(v); add(nums[i], nums[i + 1], v);
                }
                if (el.localName === 'polygon' && verts.length > 2) {
                    const first = verts[0], last = verts[verts.length - 1];
                    const v = [first.x - last.x, first.y - last.y];
                    setOut(v); add(first.x, first.y, v);
                }
            }
            const mids = verts.slice(1, -1);
            if (!mids.length) continue;
            // marker 座標 → 線條座標：viewBox 對應到 markerWidth×markerHeight，再依線寬（markerUnits）縮放，refX/refY 對齊頂點
            const num = (name, def) => { const v = parseFloat(marker.getAttribute(name)); return Number.isFinite(v) ? v : def; };
            const mw = num('markerWidth', 3), mh = num('markerHeight', 3);
            const vbm = marker.viewBox && marker.viewBox.baseVal;
            let kx = 1, ky = 1, tx = 0, ty = 0;
            if (vbm && vbm.width > 0 && vbm.height > 0) {
                if ((marker.getAttribute('preserveAspectRatio') || '').trim() === 'none') {
                    kx = mw / vbm.width; ky = mh / vbm.height;
                } else {
                    kx = ky = Math.min(mw / vbm.width, mh / vbm.height);
                }
                tx = (mw - vbm.width * kx) / 2 - vbm.x * kx;
                ty = (mh - vbm.height * ky) / 2 - vbm.y * ky;
            }
            const refX = kx * num('refX', 0) + tx, refY = ky * num('refY', 0) + ty;
            const units = marker.getAttribute('markerUnits') === 'userSpaceOnUse' ? 1 : (strokeWidthPx(window.getComputedStyle(el), 1) || 1);
            const orient = (marker.getAttribute('orient') || '0').trim();
            const mStyle = window.getComputedStyle(marker);
            const lineKeepMode = keepModeOf(el);
            let anchor = el;
            for (const v of mids) {
                let angle = 0;
                if (/^auto/.test(orient)) {
                    const norm = d => { const l = d ? Math.hypot(d[0], d[1]) : 0; return l ? [d[0] / l, d[1] / l] : [0, 0]; };
                    const a = norm(v.inDir || v.outDir), b = norm(v.outDir || v.inDir);
                    const sx = a[0] + b[0], sy = a[1] + b[1];
                    angle = (Math.hypot(sx, sy) > 1e-9 ? Math.atan2(sy, sx) : Math.atan2(a[1], a[0])) * 180 / Math.PI;
                } else {
                    angle = parseFloat(orient) || 0;
                }
                const g = document.createElementNS(SVG_NS, 'g');
                const own = el.getAttribute('transform');
                g.setAttribute('transform', `${own ? own + ' ' : ''}translate(${v.x} ${v.y}) rotate(${angle}) scale(${units}) translate(${-refX} ${-refY}) matrix(${kx} 0 0 ${ky} ${tx} ${ty})`);
                // marker 裡的圖形繼承的是 marker 所在位置的樣式，不是線條的
                ['fill', 'stroke', 'stroke-width', 'fill-opacity', 'stroke-opacity'].forEach(prop => {
                    const val = mStyle.getPropertyValue(prop);
                    if (val) g.setAttribute(prop, val);
                });
                const lineOpacity = window.getComputedStyle(el).opacity;
                if (lineOpacity && lineOpacity !== '1') g.setAttribute('opacity', lineOpacity);
                Array.from(marker.childNodes).forEach(child => g.appendChild(child.cloneNode(true)));
                g.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
                if (lineKeepMode) keptMarkerModes.set(g, lineKeepMode);
                anchor.after(g);
                anchor = g;
            }
            el.removeAttribute('marker-mid');
            el.style.markerMid = 'none';
        }

        // 長度為 0 的線段配圓頭或方頭（時間軸節點常見的寫法）：SVG 畫成一個圓點或方點，
        // PowerPoint 不一定會畫長度 0 的線，換成同色的實心圓或正方形（方頭固定沿 x 軸，與 SVG 相同）。
        // 一條路徑畫好幾個點（M100 500 h0 M300 500 h0）就換成一條由圓點（方點）組成的填色路徑，
        // 維持一個物件（id、陰影、連接線、動畫對象都不變）；有 marker 或 non-scaling-stroke 的先不處理
        for (const el of Array.from(svg.querySelectorAll('line, polyline, path'))) {
            if (el.closest('defs, symbol, marker, clipPath, pattern, mask') || el.hasAttribute('data-pptx-from') || el.hasAttribute('data-pptx-to')) continue;
            const cs = window.getComputedStyle(el);
            const cap = cs.strokeLinecap;
            if (cap !== 'round' && cap !== 'square') continue;
            const width = strokeWidthPx(cs, 0);
            if (!(width > 0) || !cs.stroke || cs.stroke === 'none' || /url\(/.test(cs.stroke)) continue;
            if (cs.vectorEffect === 'non-scaling-stroke') continue;
            if ([cs.markerStart, cs.markerEnd, cs.markerMid].some(m => m && m !== 'none')) continue;
            // 子路徑：只有 M 的不會畫出東西；每個有畫的子路徑都必須長度 0
            const subpaths = [];
            try {
                if (el.localName === 'line') {
                    subpaths.push({ pts: [[el.x1.baseVal.value, el.y1.baseVal.value], [el.x2.baseVal.value, el.y2.baseVal.value]], drawn: true });
                } else if (el.localName === 'polyline') {
                    const pts = Array.from(el.points, p => [p.x, p.y]);
                    subpaths.push({ pts, drawn: pts.length >= 2 });
                } else {
                    for (const c of parseSvgPath(el.getAttribute('d') || '')) {
                        if (c.code === 'M' || !subpaths.length) subpaths.push({ pts: [], drawn: false });
                        const sub = subpaths[subpaths.length - 1];
                        if (c.code !== 'M') sub.drawn = true;
                        for (const [kx, ky] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) {
                            if (c[kx] !== undefined && c[ky] !== undefined) sub.pts.push([c[kx], c[ky]]);
                        }
                    }
                }
            } catch (e) { continue; }
            const drawnSubs = subpaths.filter(sp => sp.drawn && sp.pts.length);
            if (!drawnSubs.length || drawnSubs.length !== subpaths.filter(sp => sp.drawn).length) continue;
            if (drawnSubs.some(sp => sp.pts.some(p => Math.abs(p[0] - sp.pts[0][0]) > 1e-6 || Math.abs(p[1] - sp.pts[0][1]) > 1e-6))) continue;
            const r = width / 2;
            let replacement;
            if (drawnSubs.length === 1) {
                const [px, py] = drawnSubs[0].pts[0];
                replacement = document.createElementNS(SVG_NS, cap === 'round' ? 'circle' : 'rect');
                if (cap === 'round') {
                    replacement.setAttribute('cx', px); replacement.setAttribute('cy', py); replacement.setAttribute('r', r);
                } else {
                    replacement.setAttribute('x', px - r); replacement.setAttribute('y', py - r);
                    replacement.setAttribute('width', width); replacement.setAttribute('height', width);
                }
            } else {
                replacement = document.createElementNS(SVG_NS, 'path');
                replacement.setAttribute('d', drawnSubs.map(sp => {
                    const [px, py] = sp.pts[0];
                    return cap === 'round'
                        ? `M${px - r} ${py}a${r} ${r} 0 1 0 ${width} 0a${r} ${r} 0 1 0 ${-width} 0Z`
                        : `M${px - r} ${py - r}h${width}v${width}h${-width}Z`;
                }).join(''));
            }
            for (const attr of Array.from(el.attributes)) {
                if (['id', 'class', 'transform', 'opacity', 'filter', 'clip-path', 'visibility', 'display', 'style'].includes(attr.name)) {
                    replacement.setAttribute(attr.name, attr.value);
                }
            }
            // 換掉之前記下：CSS 用標籤選的 opacity、transform 換成 <circle>／<rect> 之後會對不上
            const fillColor = cs.stroke, fillAlpha = cs.strokeOpacity;
            const keep = { opacity: cs.opacity, transform: cs.transform, 'transform-origin': cs.transformOrigin, 'transform-box': cs.transformBox };
            replaceKeepingStyle(el, replacement);
            const now = window.getComputedStyle(replacement);
            Object.entries(keep).forEach(([prop, val]) => {
                if (val && now.getPropertyValue(prop) !== val) replacement.style.setProperty(prop, val);
            });
            // 點的顏色用 inline style：class 規則（例如 fill: none）蓋不掉
            replacement.style.fill = fillColor;
            replacement.style.fillOpacity = fillAlpha;
            replacement.style.fillRule = 'nonzero';
            replacement.style.stroke = 'none';
        }

        // <a href>（按鈕、參考連結）：瀏覽器把它當群組畫，換成 <g>（文字裡的換成 <tspan>）。
        // 網址（http、https、mailto）記下來，編譯後在裡面每個圖形與文字框加上 PowerPoint 的點擊連結；
        // 沒有 id 的圖形補一個 link1-1 這類的 id 當物件名稱。巢狀連結以最內層為準
        const anchorLinks = [];
        const invalidAnchors = [];
        const conflictingLinks = [];
        const linkedIds = new Map();
        const ANCHOR_ONLY_ATTRS = /^(href|xlink:href|target|download|rel|type|hreflang|ping|referrerpolicy)$/i;
        let anchorCount = 0;
        for (const a of Array.from(svg.querySelectorAll('a')).reverse()) {
            const href = (a.getAttribute('href') || a.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '').trim();
            const inText = a.parentElement && a.parentElement.closest('text');
            const g = document.createElementNS('http://www.w3.org/2000/svg', inText ? 'tspan' : 'g');
            for (const attr of Array.from(a.attributes)) {
                if (!ANCHOR_ONLY_ATTRS.test(attr.name)) g.setAttribute(attr.name, attr.value);
            }
            replaceKeepingStyle(a, g);
            if (!href || href.startsWith('#') || g.closest('defs, symbol, marker, clipPath')) continue;
            // 跟 show.json 的網址同樣的檢查：只收 http、https、mailto，不收帳號密碼，存正規化後的網址
            let url = null;
            try { url = new URL(href); } catch (e) {}
            if (!url || !['http:', 'https:', 'mailto:'].includes(url.protocol) || url.username || url.password
                || (url.protocol !== 'mailto:' && !url.hostname)) {
                invalidAnchors.push(href);
                continue;
            }
            anchorCount++;
            const targets = inText ? [inText]
                : Array.from(g.querySelectorAll('rect, circle, ellipse, line, polygon, polyline, path, image, text'));
            let k = 0;
            for (const el of targets) {
                if (!el.id) {
                    let id;
                    do { id = `link${anchorCount}-${++k}`; } while (document.getElementById(id));
                    el.id = id;
                }
                if (linkedIds.has(el.id)) {
                    const prior = linkedIds.get(el.id);
                    // 巢狀連結以內層為準（內層先處理）；同一個 <text> 裡並排的好幾個 <a> 才提醒
                    if (prior.url !== url.href && !g.contains(prior.anchor)) {
                        conflictingLinks.push(`#${el.id} 用 ${prior.url}，略過 ${url.href}`);
                    }
                    continue;
                }
                linkedIds.set(el.id, { url: url.href, anchor: g });
                anchorLinks.push({ id: el.id, url: url.href });
            }
        }

        const vb = svg.viewBox.baseVal;
        let svgX = 0, svgY = 0, svgW = 0, svgH = 0;
        if (vb && vb.width > 0 && vb.height > 0) {
            svgX = vb.x;
            svgY = vb.y;
            svgW = vb.width;
            svgH = vb.height;
        } else {
            const wAttr = parseFloat(svg.getAttribute('width'));
            const hAttr = parseFloat(svg.getAttribute('height'));
            const rect = svg.getBoundingClientRect();
            svgW = (wAttr > 0) ? wAttr : (rect.width > 0 ? rect.width : layoutOpts.w_px);
            svgH = (hAttr > 0) ? hAttr : (rect.height > 0 ? rect.height : layoutOpts.h_px);
        }

        // 最終防線：禁止 0、NaN 或負數
        if (!svgW || svgW <= 0) svgW = layoutOpts.w_px;
        if (!svgH || svgH <= 0) svgH = layoutOpts.h_px;

        // 計算坐報映射比例與偏移量
        let ratioX = layoutOpts.w_px / svgW;
        let ratioY = layoutOpts.h_px / svgH;

        if (!isFinite(ratioX) || !isFinite(ratioY)) {
            console.error('[SVG Engine] ratioX/ratioY 計算失敗，中止轉換');
            return null;
        }

        let alignX = 0;
        let alignY = 0;
        const par = svg.getAttribute('preserveAspectRatio') || 'xMidYMid meet';
        if (par.trim() !== 'none') {
            const isSlice = par.includes('slice');
            const uniformRatio = isSlice
                ? Math.max(ratioX, ratioY)   // cover
                : Math.min(ratioX, ratioY);  // contain
            
            alignX = par.includes('xMin') ? 0
                : par.includes('xMax') ? (layoutOpts.w_px - svgW * uniformRatio)
                : (layoutOpts.w_px - svgW * uniformRatio) / 2;
            
            alignY = par.includes('YMin') ? 0
                : par.includes('YMax') ? (layoutOpts.h_px - svgH * uniformRatio)
                : (layoutOpts.h_px - svgH * uniformRatio) / 2;
            
            ratioX = ratioY = uniformRatio;
        }
        
        const mapX = (x) => layoutOpts.x_px + alignX + (x - svgX) * ratioX;
        const mapY = (y) => layoutOpts.y_px + alignY + (y - svgY) * ratioY;
        const mapW = (w) => w * ratioX;
        const mapH = (h) => h * ratioY;

        const svgRect = svg.getBoundingClientRect();
        const mapXFromViewport = (vpX) => mapX((vpX - svgRect.left) / svgRect.width * svgW + svgX);
        const mapYFromViewport = (vpY) => mapY((vpY - svgRect.top) / svgRect.height * svgH + svgY);

        // 計算文字與邊線粗細縮放比例
        const strokeScale = Math.sqrt(ratioX * ratioY);
        const fontScale = ratioY;


        // --- 1. SVG 圓弧指令 (A/a) 轉三次貝茲曲線 (C) 演算法 ---
        function arcToCubicCurves(x1, y1, rx, ry, angle, largeArcFlag, sweepFlag, x2, y2) {
            // 起點與終點相同時，SVG 規格會略過這段圓弧
            if (x1 === x2 && y1 === y2) return [];
            if (rx === 0 || ry === 0) {
                return [{ code: 'L', x: x2, y: y2 }];
            }
            
            const rad = (angle * Math.PI) / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            
            const dx2 = (x1 - x2) / 2;
            const dy2 = (y1 - y2) / 2;
            const x1p = cos * dx2 + sin * dy2;
            const y1p = -sin * dx2 + cos * dy2;
            
            let rxSq = rx * rx;
            let rySq = ry * ry;
            const x1pSq = x1p * x1p;
            const y1pSq = y1p * y1p;
            
            const radiiCheck = x1pSq / rxSq + y1pSq / rySq;
            if (radiiCheck > 1) {
                rx *= Math.sqrt(radiiCheck);
                ry *= Math.sqrt(radiiCheck);
                rxSq = rx * rx;
                rySq = ry * ry;
            }
            
            const sign = largeArcFlag === sweepFlag ? -1 : 1;
            const sq = ((rxSq * rySq) - (rxSq * y1pSq) - (rySq * x1pSq)) / ((rxSq * y1pSq) + (rySq * x1pSq));
            const coef = sign * Math.sqrt(Math.max(0, sq));
            const cxp = coef * ((rx * y1p) / ry);
            const cyp = coef * -((ry * x1p) / rx);
            
            const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
            const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
            
            const ux = (x1p - cxp) / rx;
            const uy = (y1p - cyp) / ry;
            const vx = (-x1p - cxp) / rx;
            const vy = (-y1p - cyp) / ry;
            
            const angleBetween = (uX, uY, vX, vY) => {
                const dot = uX * vX + uY * vY;
                const len = Math.sqrt(uX * uX + uY * uY) * Math.sqrt(vX * vX + vY * vY);
                let ang = Math.acos(Math.max(-1, Math.min(1, dot / len)));
                if (uX * vY - uY * vX < 0) ang = -ang;
                return ang;
            };
            
            const theta1 = angleBetween(1, 0, ux, uy);
            let dTheta = angleBetween(ux, uy, vx, vy);
            
            if (sweepFlag === 0 && dTheta > 0) dTheta -= 2 * Math.PI;
            if (sweepFlag === 1 && dTheta < 0) dTheta += 2 * Math.PI;
            
            const segments = Math.ceil(Math.abs(dTheta) / (Math.PI / 2));
            const curves = [];
            
            for (let s = 0; s < segments; s++) {
                const startTheta = theta1 + (s * dTheta) / segments;
                const endTheta = theta1 + ((s + 1) * dTheta) / segments;
                
                const alpha = Math.sin(endTheta - startTheta) * 
                              (Math.sqrt(4 + 3 * Math.tan((endTheta - startTheta) / 2) * Math.tan((endTheta - startTheta) / 2)) - 1) / 3;
                
                const cosStart = Math.cos(startTheta);
                const sinStart = Math.sin(startTheta);
                const cosEnd = Math.cos(endTheta);
                const sinEnd = Math.sin(endTheta);
                
                const p1x = rx * cosStart;
                const p1y = ry * sinStart;
                const p2x = rx * cosEnd;
                const p2y = ry * sinEnd;
                
                const q1x = p1x - alpha * rx * sinStart;
                const q1y = p1y + alpha * ry * cosStart;
                const q2x = p2x + alpha * rx * sinEnd;
                const q2y = p2y - alpha * ry * cosEnd;
                
                const rotateAndTranslate = (px, py) => ({
                    x: cos * px - sin * py + cx,
                    y: sin * px + cos * py + cy
                });
                
                const cp1 = rotateAndTranslate(q1x, q1y);
                const cp2 = rotateAndTranslate(q2x, q2y);
                const ep = rotateAndTranslate(p2x, p2y);
                
                curves.push({
                    code: 'C',
                    x1: cp1.x,
                    y1: cp1.y,
                    x2: cp2.x,
                    y2: cp2.y,
                    x: ep.x,
                    y: ep.y
                });
            }
            return curves;
        }

        // --- 2. SVG Path 解析器 ---
        // 逐字元掃描：圓弧旗標可以不加分隔（圖示庫常見的 a10 10 0 0110 10），
        // 遇到語法錯誤就停在錯誤前（與瀏覽器渲染一致），不會卡在無窮迴圈
        function parseSvgPath(dStr) {
            const commands = [];
            if (!dStr) return commands;
            const s = String(dStr);
            const len = s.length;
            let pos = 0;
            const numRe = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
            const skipSeparators = () => {
                while (pos < len && /[\s,]/.test(s[pos])) pos++;
            };
            const readNumber = () => {
                skipSeparators();
                numRe.lastIndex = pos;
                const m = numRe.exec(s);
                if (!m) return null;
                pos = numRe.lastIndex;
                return parseFloat(m[0]);
            };
            const readFlag = () => {
                skipSeparators();
                const c = s[pos];
                if (c !== '0' && c !== '1') return null;
                pos++;
                return c === '1' ? 1 : 0;
            };
            const readNumbers = (count) => {
                const out = [];
                for (let k = 0; k < count; k++) {
                    const v = readNumber();
                    if (v === null) return null;
                    out.push(v);
                }
                return out;
            };

            let cmd = null;
            let cx = 0, cy = 0, startX = 0, startY = 0;
            let lastCubicX = 0, lastCubicY = 0, lastQuadX = 0, lastQuadY = 0;
            let prevType = '';   // 'C'（C/S）、'Q'（Q/T）或其他，決定 S/T 的對稱控制點

            while (true) {
                skipSeparators();
                if (pos >= len) break;
                const ch = s[pos];
                if (/[MmLlHhVvCcSsQqTtAaZz]/.test(ch)) {
                    cmd = ch;
                    pos++;
                    if (cmd === 'Z' || cmd === 'z') {
                        commands.push({ code: 'Z' });
                        cx = startX; cy = startY;
                        prevType = '';
                        continue;
                    }
                } else if (cmd === null || cmd === 'Z' || cmd === 'z') {
                    break; // 沒有指令就出現數字：語法錯誤
                }

                const upper = cmd.toUpperCase();
                const rel = cmd !== upper;
                let ok = true;
                if (upper === 'M' || upper === 'L' || upper === 'T') {
                    const v = readNumbers(2);
                    if (!v) { ok = false; }
                    else {
                        let [x, y] = v;
                        if (rel) { x += cx; y += cy; }
                        if (upper === 'M') {
                            commands.push({ code: 'M', x, y });
                            startX = x; startY = y;
                            prevType = '';
                            cmd = rel ? 'l' : 'L'; // M 後面的座標視為 L
                        } else if (upper === 'L') {
                            commands.push({ code: 'L', x, y });
                            prevType = '';
                        } else {
                            const x1 = prevType === 'Q' ? 2 * cx - lastQuadX : cx;
                            const y1 = prevType === 'Q' ? 2 * cy - lastQuadY : cy;
                            commands.push({ code: 'Q', x1, y1, x, y });
                            lastQuadX = x1; lastQuadY = y1;
                            prevType = 'Q';
                        }
                        cx = x; cy = y;
                    }
                } else if (upper === 'H' || upper === 'V') {
                    const v = readNumber();
                    if (v === null) { ok = false; }
                    else {
                        if (upper === 'H') cx = rel ? cx + v : v;
                        else cy = rel ? cy + v : v;
                        commands.push({ code: 'L', x: cx, y: cy });
                        prevType = '';
                    }
                } else if (upper === 'C' || upper === 'S') {
                    const v = readNumbers(upper === 'C' ? 6 : 4);
                    if (!v) { ok = false; }
                    else {
                        if (rel) for (let k = 0; k < v.length; k++) v[k] += (k % 2 === 0 ? cx : cy);
                        let x1, y1, x2, y2, x, y;
                        if (upper === 'C') {
                            [x1, y1, x2, y2, x, y] = v;
                        } else {
                            [x2, y2, x, y] = v;
                            x1 = prevType === 'C' ? 2 * cx - lastCubicX : cx;
                            y1 = prevType === 'C' ? 2 * cy - lastCubicY : cy;
                        }
                        commands.push({ code: 'C', x1, y1, x2, y2, x, y });
                        lastCubicX = x2; lastCubicY = y2;
                        prevType = 'C';
                        cx = x; cy = y;
                    }
                } else if (upper === 'Q') {
                    const v = readNumbers(4);
                    if (!v) { ok = false; }
                    else {
                        if (rel) for (let k = 0; k < v.length; k++) v[k] += (k % 2 === 0 ? cx : cy);
                        const [x1, y1, x, y] = v;
                        commands.push({ code: 'Q', x1, y1, x, y });
                        lastQuadX = x1; lastQuadY = y1;
                        prevType = 'Q';
                        cx = x; cy = y;
                    }
                } else if (upper === 'A') {
                    const radii = readNumbers(3);
                    const largeArcFlag = radii ? readFlag() : null;
                    const sweepFlag = largeArcFlag !== null ? readFlag() : null;
                    const end = sweepFlag !== null ? readNumbers(2) : null;
                    if (!end) { ok = false; }
                    else {
                        let [x, y] = end;
                        if (rel) { x += cx; y += cy; }
                        const [rx, ry, xAxisRotation] = radii;
                        arcToCubicCurves(cx, cy, Math.abs(rx), Math.abs(ry), xAxisRotation, largeArcFlag, sweepFlag, x, y)
                            .forEach(seg => commands.push(seg));
                        prevType = '';
                        cx = x; cy = y;
                    }
                } else {
                    ok = false;
                }
                if (!ok) break;
            }
            return commands;
        }

        // --- 3. OOXML Path 產生器 ---
        function commandsToOoxmlPath(commands) {
            let xml = '';
            const toInt = (val) => Math.round(val);
            commands.forEach(cmd => {
                switch (cmd.code) {
                    case 'M':
                        xml += `<a:moveTo><a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/></a:moveTo>`;
                        break;
                    case 'L':
                        xml += `<a:lnTo><a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/></a:lnTo>`;
                        break;
                    case 'C':
                        xml += `<a:cubicBezTo>` +
                                `<a:pt x="${toInt(cmd.x1)}" y="${toInt(cmd.y1)}"/>` +
                                `<a:pt x="${toInt(cmd.x2)}" y="${toInt(cmd.y2)}"/>` +
                                `<a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/>` +
                                `</a:cubicBezTo>`;
                        break;
                    case 'Q':
                        xml += `<a:quadBezTo>` +
                                `<a:pt x="${toInt(cmd.x1)}" y="${toInt(cmd.y1)}"/>` +
                                `<a:pt x="${toInt(cmd.x)}" y="${toInt(cmd.y)}"/>` +
                                `</a:quadBezTo>`;
                        break;
                    case 'Z':
                        xml += `<a:close/>`;
                        break;
                }
            });
            return xml;
        }

        // --- 4. 基本幾何轉 Path 函數 ---
        // 圓與橢圓照 SVG 規格從 3 點鐘方向起筆、順時針經過下方：虛線的起點（甜甜圈圖、進度環）才會對上
        function circleToPath(cx, cy, r) {
            return ellipseToPath(cx, cy, r, r);
        }

        function ellipseToPath(cx, cy, rx, ry) {
            const kx = 0.552284749831 * rx;
            const ky = 0.552284749831 * ry;
            return `M ${cx + rx} ${cy} ` +
                   `C ${cx + rx} ${cy + ky} ${cx + kx} ${cy + ry} ${cx} ${cy + ry} ` +
                   `C ${cx - kx} ${cy + ry} ${cx - rx} ${cy + ky} ${cx - rx} ${cy} ` +
                   `C ${cx - rx} ${cy - ky} ${cx - kx} ${cy - ry} ${cx} ${cy - ry} ` +
                   `C ${cx + kx} ${cy - ry} ${cx + rx} ${cy - ky} ${cx + rx} ${cy} Z`;
        }

        // rx、ry 依 SVG 規格：只寫一個時兩者相同，再各自限制在寬、高的一半以內；
        // 圓角用三次貝茲（與 circleToPath 相同的 kappa），大圓角才會是正圓弧
        function rectToPath(x, y, w, h, rx, ry) {
            if (rx === null && ry === null) { rx = 0; ry = 0; }
            else if (rx === null) rx = ry;
            else if (ry === null) ry = rx;
            rx = Math.max(0, Math.min(rx, w / 2));
            ry = Math.max(0, Math.min(ry, h / 2));
            if (rx === 0 || ry === 0) {
                return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
            }
            const kx = 0.552284749831 * rx;
            const ky = 0.552284749831 * ry;
            return `M ${x + rx} ${y} ` +
                   `L ${x + w - rx} ${y} ` +
                   `C ${x + w - rx + kx} ${y} ${x + w} ${y + ry - ky} ${x + w} ${y + ry} ` +
                   `L ${x + w} ${y + h - ry} ` +
                   `C ${x + w} ${y + h - ry + ky} ${x + w - rx + kx} ${y + h} ${x + w - rx} ${y + h} ` +
                   `L ${x + rx} ${y + h} ` +
                   `C ${x + rx - kx} ${y + h} ${x} ${y + h - ry + ky} ${x} ${y + h - ry} ` +
                   `L ${x} ${y + ry} ` +
                   `C ${x} ${y + ry - ky} ${x + rx - kx} ${y} ${x + rx} ${y} Z`;
        }

        function pointsToPath(pointsStr, isClosed = true) {
            if (!pointsStr) return '';
            const numbers = pointsStr.trim().split(/[\s,]+/).map(Number).filter(n => !isNaN(n));
            if (numbers.length < 4) return ''; // 至少需要 2 個點 (4 個座標數值)
            let pathD = `M ${numbers[0]} ${numbers[1]}`;
            for (let i = 2; i < numbers.length; i += 2) {
                if (i + 1 < numbers.length) {
                    pathD += ` L ${numbers[i]} ${numbers[i + 1]}`;
                }
            }
            if (isClosed) {
                pathD += ' Z';
            }
            return pathD;
        }

        // 讀幾何屬性（x、width、r、rx…），換成使用者座標：先看屬性，沒寫再看 CSS（SVG2 的幾何屬性也能寫在 <style> 或 style 裡）
        // 百分比（width="100%" 的背景）與 em、pt 等單位交給 SVG DOM 換算；CSS 寫的百分比以畫布寬高換算
        const H_LENGTHS = ['x', 'width', 'cx', 'rx', 'x1', 'x2'], V_LENGTHS = ['y', 'height', 'cy', 'ry', 'y1', 'y2'];
        function svgLength(el, name, computed = null) {
            const attr = el.getAttribute(name);
            if (attr !== null) {
                const raw = attr.trim();
                if (raw === 'auto') return NaN;
                if (/[a-z%]$/i.test(raw) && !/px$/i.test(raw)) {
                    const animated = el[name];
                    try {
                        if (animated && animated.baseVal && typeof animated.baseVal.value === 'number') return animated.baseVal.value;
                    } catch (e) {}
                }
                return parseFloat(raw);
            }
            const css = String((computed || window.getComputedStyle(el))[name] || '').trim();
            const v = parseFloat(css);
            if (!css.endsWith('%') || !Number.isFinite(v)) return v;
            const base = H_LENGTHS.includes(name) ? svgW : V_LENGTHS.includes(name) ? svgH : Math.hypot(svgW, svgH) / Math.SQRT2;
            return v / 100 * base;
        }

        // 基本圖形 → SVG 路徑字串（rect 圓角、circle、ellipse、line、polygon、polyline、path）；其他元素回傳 null
        function shapePathData(el) {
            const tag = el.localName;
            let computed = null;
            const num = (name) => {
                if (el.getAttribute(name) === null) computed = computed || window.getComputedStyle(el);
                return svgLength(el, name, computed);
            };
            const len = (name) => { const v = num(name); return Number.isFinite(v) ? v : 0; };
            if (tag === 'path') {
                return el.getAttribute('d') || '';
            } else if (tag === 'line') {
                const x1 = len('x1');
                const y1 = len('y1');
                const x2 = len('x2');
                const y2 = len('y2');
                return `M ${x1} ${y1} L ${x2} ${y2}`;
            } else if (tag === 'circle') {
                const cx = len('cx');
                const cy = len('cy');
                const r = len('r');
                return circleToPath(cx, cy, r);
            } else if (tag === 'ellipse') {
                const cx = len('cx');
                const cy = len('cy');
                // 只寫一個半徑時（另一個是 auto）兩個半徑相同，與瀏覽器一致
                const rxRaw = num('rx'), ryRaw = num('ry');
                const rx = Number.isFinite(rxRaw) ? rxRaw : (Number.isFinite(ryRaw) ? ryRaw : 0);
                const ry = Number.isFinite(ryRaw) ? ryRaw : rx;
                return ellipseToPath(cx, cy, rx, ry);
            } else if (tag === 'rect') {
                const x = len('x');
                const y = len('y');
                const w = len('width');
                const h = len('height');
                // 未設定、auto 或負值都視為「沿用另一個半徑」
                const radius = (name) => {
                    const v = num(name);
                    return Number.isFinite(v) && v >= 0 ? v : null;
                };
                const rx = radius('rx');
                const ry = radius('ry');
                return rectToPath(x, y, w, h, rx, ry);
            } else if (tag === 'polygon') {
                const pts = el.getAttribute('points') || '';
                return pointsToPath(pts, true);
            } else if (tag === 'polyline') {
                const pts = el.getAttribute('points') || '';
                return pointsToPath(pts, false);
            }
            return null;
        }

        // 把每段三次／二次貝茲曲線切成 n 段三次貝茲（de Casteljau），形狀不變
        function subdivideCurves(cmds, n) {
            const out = [];
            const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
            let cur = null, start = null;
            for (const cmd of cmds) {
                const end = cmd.x !== undefined ? { x: cmd.x, y: cmd.y } : null;
                if ((cmd.code === 'C' || cmd.code === 'Q') && cur) {
                    let a = cur, b, c, d = end;
                    if (cmd.code === 'C') { b = { x: cmd.x1, y: cmd.y1 }; c = { x: cmd.x2, y: cmd.y2 }; }
                    else { const q = { x: cmd.x1, y: cmd.y1 }; b = lerp(a, q, 2 / 3); c = lerp(d, q, 2 / 3); }
                    for (let k = 0; k < n - 1; k++) {
                        const t = 1 / (n - k);
                        const ab = lerp(a, b, t), bc = lerp(b, c, t), cd = lerp(c, d, t);
                        const abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t), m = lerp(abc, bcd, t);
                        out.push({ code: 'C', x1: ab.x, y1: ab.y, x2: abc.x, y2: abc.y, x: m.x, y: m.y });
                        a = m; b = bcd; c = cd;
                    }
                    out.push({ code: 'C', x1: b.x, y1: b.y, x2: c.x, y2: c.y, x: d.x, y: d.y });
                } else {
                    out.push(cmd);
                }
                if (cmd.code === 'M') { cur = end; start = end; }
                else if (cmd.code === 'Z') cur = start;
                else if (end) cur = end;
            }
            return out;
        }

        // 填色規則 nonzero（SVG 預設）：DrawingML 同一個 <a:path> 裡的子路徑一律奇偶填色，重疊處會鏤空。
        // 把子路徑分成幾個 <a:path>（各自填色、互相疊加），讓結果與 nonzero 相同；與奇偶填色沒差別時回傳 null。
        // - 子路徑一層包一層：同一塊實心區域（外框 + 裡面同方向的子路徑）與它的洞放在同一個 <a:path>
        // - 子路徑部分重疊且方向都相同：nonzero 就是聯集，每個子路徑各自一個 <a:path>
        // - 其他情況（方向相反又部分重疊）維持原樣
        // 回傳 { groups: [[子路徑編號…]…], strokeOnly: [只描邊不填色的子路徑編號…] }
        function nonzeroPathGroups(cmds) {
            const subs = [];
            for (const cmd of cmds) {
                if (cmd.code === 'M' || !subs.length) subs.push([]);
                subs[subs.length - 1].push(cmd);
            }
            if (subs.length < 2 || subs.length > 60) return null;
            // 每個子路徑攤平成多邊形（曲線取 8 個點）
            const polys = subs.map(sub => {
                const pts = [];
                let cur = null;
                for (const c of sub) {
                    if (c.code === 'C' && cur) {
                        for (let i = 1; i <= 8; i++) {
                            const t = i / 8, u = 1 - t;
                            pts.push([u * u * u * cur[0] + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
                                u * u * u * cur[1] + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y]);
                        }
                    } else if (c.code === 'Q' && cur) {
                        for (let i = 1; i <= 8; i++) {
                            const t = i / 8, u = 1 - t;
                            pts.push([u * u * cur[0] + 2 * u * t * c.x1 + t * t * c.x, u * u * cur[1] + 2 * u * t * c.y1 + t * t * c.y]);
                        }
                    } else if (c.x !== undefined) {
                        pts.push([c.x, c.y]);
                    }
                    if (c.x !== undefined) cur = [c.x, c.y];
                }
                return pts;
            });
            const area = pts => {
                let a = 0;
                for (let i = 0; i < pts.length; i++) {
                    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
                    a += x1 * y2 - x2 * y1;
                }
                return a / 2;
            };
            const inside = (pt, poly) => {
                let hit = false;
                for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
                    const [xi, yi] = poly[i], [xj, yj] = poly[j];
                    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) hit = !hit;
                }
                return hit;
            };
            const areas = polys.map(area);
            if (areas.some(a => Math.abs(a) < 1e-6)) return null;
            if (polys.reduce((sum, p) => sum + p.length, 0) > 4000) return null;
            const sign = areas.map(a => Math.sign(a));
            // 兩個子路徑的邊有交叉或碰到（含共線重疊）就是部分重疊
            const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
            const onSeg = (a, b, c) => Math.min(a[0], b[0]) - 1e-9 <= c[0] && c[0] <= Math.max(a[0], b[0]) + 1e-9 &&
                Math.min(a[1], b[1]) - 1e-9 <= c[1] && c[1] <= Math.max(a[1], b[1]) + 1e-9;
            const segHit = (p1, p2, p3, p4) => {
                const d1 = orient(p3, p4, p1), d2 = orient(p3, p4, p2), d3 = orient(p1, p2, p3), d4 = orient(p1, p2, p4);
                if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
                return (d1 === 0 && onSeg(p3, p4, p1)) || (d2 === 0 && onSeg(p3, p4, p2)) ||
                    (d3 === 0 && onSeg(p1, p2, p3)) || (d4 === 0 && onSeg(p1, p2, p4));
            };
            const boxes = polys.map(pts => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)],
                [Infinity, Infinity, -Infinity, -Infinity]));
            const crosses = (a, b) => {
                const A = polys[a], B = polys[b], ba = boxes[a], bb = boxes[b];
                if (ba[2] < bb[0] || bb[2] < ba[0] || ba[3] < bb[1] || bb[3] < ba[1]) return false;
                for (let i = 0; i < A.length; i++) {
                    const p1 = A[i], p2 = A[(i + 1) % A.length];
                    for (let j = 0; j < B.length; j++) if (segHit(p1, p2, B[j], B[(j + 1) % B.length])) return true;
                }
                return false;
            };
            // 邊沒有交叉時，j 不是整個在 i 裡面，就是整個在外面：看一個點就知道
            const n = subs.length;
            const contains = [...Array(n)].map(() => Array(n).fill(false));
            let partial = false;
            for (let i = 0; i < n && !partial; i++) {
                for (let j = i + 1; j < n; j++) {
                    if (crosses(i, j)) { partial = true; break; }
                    contains[i][j] = inside(polys[j][0], polys[i]);
                    contains[j][i] = inside(polys[i][0], polys[j]);
                    if (contains[i][j] && contains[j][i]) return null;
                }
            }
            if (partial) {
                return sign.every(v => v === sign[0]) ? { groups: subs.map((_, i) => [i]), strokeOnly: [] } : null;
            }
            // 直接外層：包住自己的子路徑中面積最小的那個
            const parent = [...Array(n)].map((_, j) => {
                let best = -1;
                for (let i = 0; i < n; i++) {
                    if (contains[i][j] && (best < 0 || Math.abs(areas[i]) < Math.abs(areas[best]))) best = i;
                }
                return best;
            });
            const winding = Array(n).fill(null), depth = Array(n).fill(null);
            const visiting = new Set();
            let cyclic = false;
            const resolve = j => {
                if (winding[j] !== null) return;
                if (parent[j] < 0) { winding[j] = sign[j]; depth[j] = 0; return; }
                if (visiting.has(j)) { cyclic = true; winding[j] = 0; depth[j] = 0; return; }
                visiting.add(j);
                resolve(parent[j]);
                winding[j] = winding[parent[j]] + sign[j];
                depth[j] = depth[parent[j]] + 1;
            };
            for (let j = 0; j < n; j++) resolve(j);
            if (cyclic) return null;
            const filled = winding.map(w => w !== 0);
            if (filled.every((f, j) => f === (depth[j] % 2 === 0))) return null;
            const children = [...Array(n)].map(() => []);
            parent.forEach((p, j) => { if (p >= 0) children[p].push(j); });
            const groups = [], strokeOnly = [];
            for (let i = 0; i < n; i++) {
                if (!filled[i] || (parent[i] >= 0 && filled[parent[i]])) continue;
                const group = [i];
                const walk = k => children[k].forEach(c => {
                    if (filled[c]) { strokeOnly.push(c); walk(c); }   // 同一塊實心區域：不當邊界，只保留描邊
                    else group.push(c);                               // 洞：放進來當邊界（裡面的實心區域另成一組）
                });
                walk(i);
                groups.push(group.sort((a, b) => a - b));
            }
            return { groups, strokeOnly: strokeOnly.sort((a, b) => a - b), subs };
        }

        // 路徑指令經 matrix（元素 → 視窗）轉到投影片座標，算出外框並輸出以外框為原點的 <a:custGeom>
        // bounds：外框再與這個範圍取交集（超出的座標壓到邊上），完全沒有交集時回傳 null
        // nonzero：填色規則是 nonzero 且有填色時為 true，子路徑會分組成幾個 <a:path>（見 nonzeroPathGroups）
        function slideGeometry(rawCmds, matrix, bounds = null, nonzero = false) {
            // DOMPoint 同時接受 SVGMatrix（getCTM）與 DOMMatrix（裁切外形的合成矩陣）
            const toSlide = (x, y) => {
                const p = new DOMPoint(x, y).matrixTransform(matrix);
                return [mapXFromViewport(p.x), mapYFromViewport(p.y)];
            };
            const transformedCmds = rawCmds.map(cmd => {
                const newCmd = { ...cmd };
                if (newCmd.x !== undefined && newCmd.y !== undefined) {
                    [newCmd.x, newCmd.y] = toSlide(newCmd.x, newCmd.y);
                }
                if (newCmd.x1 !== undefined && newCmd.y1 !== undefined) {
                    [newCmd.x1, newCmd.y1] = toSlide(newCmd.x1, newCmd.y1);
                }
                if (newCmd.x2 !== undefined && newCmd.y2 !== undefined) {
                    [newCmd.x2, newCmd.y2] = toSlide(newCmd.x2, newCmd.y2);
                }
                return newCmd;
            });

            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            transformedCmds.forEach(cmd => {
                ['x', 'x1', 'x2'].forEach(k => {
                    if (cmd[k] !== undefined) {
                        if (cmd[k] < minX) minX = cmd[k];
                        if (cmd[k] > maxX) maxX = cmd[k];
                    }
                });
                ['y', 'y1', 'y2'].forEach(k => {
                    if (cmd[k] !== undefined) {
                        if (cmd[k] < minY) minY = cmd[k];
                        if (cmd[k] > maxY) maxY = cmd[k];
                    }
                });
            });

            if (minX === Infinity || maxX === -Infinity) return null;
            if (bounds) {
                const trimmed = minX < bounds.x || minY < bounds.y || maxX > bounds.x + bounds.w || maxY > bounds.y + bounds.h;
                minX = Math.max(minX, bounds.x); maxX = Math.min(maxX, bounds.x + bounds.w);
                minY = Math.max(minY, bounds.y); maxY = Math.min(maxY, bounds.y + bounds.h);
                if (!(maxX > minX) || !(maxY > minY)) return null;
                // 超出的座標會被壓到邊上：曲線先細分，交界處才不會因為控制點被壓扁而變成圓角
                if (trimmed) transformedCmds.splice(0, transformedCmds.length, ...subdivideCurves(transformedCmds, 16));
            }

            const rootX = minX;
            const rootY = minY;
            const rootW = Math.max(1, maxX - minX);
            const rootH = Math.max(1, maxY - minY);

            const OOXML_MAX_COORD = 27273042;
            const maxDimPx = Math.max(rootW, rootH);
            // 動態縮小 scale，確保 maxDimPx * scale <= OOXML_MAX_COORD
            const COORD_SCALE = maxDimPx > 0
                ? Math.min(1000, Math.floor(OOXML_MAX_COORD / maxDimPx))
                : 1000;

            const wInt = Math.min(OOXML_MAX_COORD, Math.max(10, Math.round(rootW * COORD_SCALE)));
            const hInt = Math.min(OOXML_MAX_COORD, Math.max(10, Math.round(rootH * COORD_SCALE)));

            const localCmds = transformedCmds.map(cmd => {
                const newCmd = { ...cmd };
                ['x', 'y', 'x1', 'y1', 'x2', 'y2'].forEach(k => {
                    if (newCmd[k] !== undefined) {
                        const isX = k.startsWith('x');
                        const origin = isX ? rootX : rootY;
                        const limit = isX ? wInt : hInt;
                        let val = Math.round((cmd[k] - origin) * COORD_SCALE);
                        // 確保座標為非負數且在 wInt/hInt 邊界範圍內，防止 PPT 毀損
                        newCmd[k] = Math.max(0, Math.min(limit, val));
                    }
                });
                return newCmd;
            });
            const ooxmlCmdsXml = commandsToOoxmlPath(localCmds);

            let custGeomXml = '';
            if (ooxmlCmdsXml) {
                let pathsXml = `<a:path w="${wInt}" h="${hInt}" fill="norm">${ooxmlCmdsXml}</a:path>`;
                // 座標用轉換後、還沒取整的投影片座標判斷方向與包含關係
                const split = nonzero ? nonzeroPathGroups(transformedCmds) : null;
                if (split) {
                    const subsLocal = [];
                    for (const cmd of localCmds) {
                        if (cmd.code === 'M' || !subsLocal.length) subsLocal.push([]);
                        subsLocal[subsLocal.length - 1].push(cmd);
                    }
                    const xmlOf = ids => commandsToOoxmlPath(ids.flatMap(i => subsLocal[i]));
                    pathsXml = split.groups.map(ids => `<a:path w="${wInt}" h="${hInt}" fill="norm">${xmlOf(ids)}</a:path>`).join('') +
                        (split.strokeOnly.length ? `<a:path w="${wInt}" h="${hInt}" fill="none">${xmlOf(split.strokeOnly)}</a:path>` : '');
                }
                custGeomXml = `<a:custGeom>` +
                    `<a:avLst/>` +
                    `<a:gdLst/>` +
                    `<a:ahLst/>` +
                    `<a:cxnLst/>` +
                    `<a:rect l="0" t="0" r="${wInt}" b="${hInt}"/>` +
                    `<a:pathLst>` +
                    pathsXml +
                    `</a:pathLst>` +
                    `</a:custGeom>`;
            }
            return { minX, minY, maxX, maxY, rootX, rootY, rootW, rootH, custGeomXml };
        }

        // CSS 的 filter: drop-shadow(...)（網頁卡片常用）：瀏覽器算出的值固定是「顏色 x y 模糊」，
        // 模糊長度就是高斯模糊的標準差，跟 feDropShadow 的 stdDeviation 相同；串了好幾個時只取第一個
        function cssDropShadow(value, owner) {
            const start = value.indexOf('drop-shadow(');
            if (start < 0) return null;
            let depth = 0, end = -1;
            for (let i = start + 'drop-shadow'.length; i < value.length; i++) {
                if (value[i] === '(') depth++;
                else if (value[i] === ')' && --depth === 0) { end = i; break; }
            }
            if (end < 0) return null;
            // 依最外層的空白切開：長度一律帶 px（或 0），其他的就是顏色（oklch()、color() 這類函式也算）
            const inner = value.slice(start + 'drop-shadow('.length, end);
            const tokens = [];
            let level = 0, token = '';
            for (const ch of inner) {
                if (ch === '(') level++;
                else if (ch === ')') level--;
                if (/\s/.test(ch) && level === 0) { if (token) tokens.push(token); token = ''; } else token += ch;
            }
            if (token) tokens.push(token);
            const lengths = [], colorParts = [];
            for (const t of tokens) {
                if (/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?(px)?$/i.test(t)) lengths.push(parseFloat(t));
                else colorParts.push(t);
            }
            const colorText = colorParts.join(' ');
            if (lengths.length < 2) return null;
            return {
                dx: lengths[0], dy: lengths[1], sd: Math.max(0, lengths[2] || 0),
                color: resolveColor(colorText || window.getComputedStyle(owner).color, null), opacity: 1
            };
        }

        // <filter> 裡的 <feDropShadow>、CSS 的 drop-shadow() → PowerPoint 原生外陰影 <a:effectLst><a:outerShdw>
        // 濾鏡套在群組上時（整組一起投影），只給群組裡第一個圖形（通常是卡片底），文字與其他內容不加
        const SHADOW_TARGETS = 'rect, circle, ellipse, line, polygon, polyline, path, image';
        const urlId = ref => (/url\(\s*["']?[^"')]*#([^"')]+)["']?\s*\)/.exec(ref) || [])[1];
        const computedFilterOf = el => {
            const csFilter = window.getComputedStyle(el).filter;
            return (csFilter && csFilter !== 'none') ? csFilter : (csFilter === 'none' ? '' : (el.getAttribute('filter') || ''));
        };
        function dropShadowXml(node) {
            let owner = null, ref = '';
            for (let n = node; n && n !== svg; n = n.parentElement) {
                const v = computedFilterOf(n);
                if (/url\(|drop-shadow\(/.test(v)) { owner = n; ref = v; break; }
            }
            if (!owner) return '';
            if (owner !== node) {
                const first = Array.from(owner.querySelectorAll(SHADOW_TARGETS))
                    .find(el => !el.closest('defs, clipPath, marker, symbol, filter'));
                if (first !== node) return '';
            }
            let dx, dy, sd, color, opacityRaw;
            const css = /url\(/.test(ref) ? null : cssDropShadow(ref, owner);
            if (css) {
                ({ dx, dy, sd, color } = css);
                opacityRaw = css.opacity;
            } else {
                const id = urlId(ref);
                const filterEl = id && document.getElementById(id);
                const shadow = filterEl && filterEl.localName === 'filter' && filterEl.querySelector('feDropShadow');
                if (!shadow) return '';
                const num = (name, def) => { const v = parseFloat(shadow.getAttribute(name)); return Number.isFinite(v) ? v : def; };
                dx = num('dx', 2); dy = num('dy', 2);
                const sds = (shadow.getAttribute('stdDeviation') || '2').trim().split(/[\s,]+/).map(parseFloat).filter(Number.isFinite);
                sd = sds.length ? sds.reduce((a, b) => a + b, 0) / sds.length : 2;
                const st = window.getComputedStyle(shadow);
                color = resolveColor(st.floodColor, shadow.getAttribute('flood-color'));
                opacityRaw = parseFloat(shadow.getAttribute('flood-opacity') ?? st.floodOpacity);
            }
            // flood-color="transparent" 或透明度 0：瀏覽器不畫陰影
            if (!color.hex || color.hex === 'none') return '';
            const alpha = Math.max(0, Math.min(1, (Number.isFinite(opacityRaw) ? opacityRaw : 1) * (color.alpha ?? 1)));
            if (alpha <= 0) return '';
            // 位移與模糊是濾鏡元素自己的座標，換到投影片 px（1px ≈ 6350 EMU）
            const m = slideMatrix(owner);
            const ox = m.a * dx + m.c * dy, oy = m.b * dx + m.d * dy;
            const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
            const EMU = 6350;
            let dir = Math.round(Math.atan2(oy, ox) * 180 / Math.PI * 60000);
            if (dir < 0) dir += 21600000;
            // 高斯模糊的 stdDeviation 約是 PowerPoint 模糊半徑的一半
            const blur = Math.round(sd * 2 * scale * EMU);
            const hex = color.hex;
            const alphaXml = alpha < 1 ? `<a:alpha val="${Math.round(alpha * 100000)}"/>` : '';
            return `<a:effectLst><a:outerShdw blurRad="${blur}" dist="${Math.round(Math.hypot(ox, oy) * EMU)}" dir="${dir}" algn="ctr" rotWithShape="0">` +
                `<a:srgbClr val="${hex}">${alphaXml}</a:srgbClr></a:outerShdw></a:effectLst>`;
        }

        // 元素自己或祖先套用的 clip-path（只取最近一層）
        function clipOwner(node) {
            for (let n = node; n && n !== svg; n = n.parentElement) {
                // 算好的樣式優先：CSS 的 clip-path: none 可蓋過屬性；計算後的值是 url("#id") 或 none
                const csClip = window.getComputedStyle(n).clipPath;
                const ref = (csClip && csClip !== 'none') ? csClip : (csClip === 'none' ? '' : (n.getAttribute('clip-path') || ''));
                if (/url\(/.test(ref)) return { owner: n, ref };
            }
            return null;
        }

        // 照片的裁切外形（圓形頭像、圓角相片、六角形…）：<clipPath> 裡的圖形換到投影片座標，輸出成圖片的自訂幾何
        // userSpaceOnUse（預設）用引用元素的座標；objectBoundingBox 用引用元素外框的比例座標
        // 外形只保留與照片框（box）重疊的部分，避免圖片 crop 出現負值（LibreOffice 會把圖片拉伸填滿）
        // 回傳 null：沒有裁切；{ hidden: true }：照片整個被裁掉
        // <clipPath> 裡的圖形：每個子圖形套上自己的 transform 後的路徑指令，以及換到根座標的矩陣
        function clipSource(node) {
            const found = clipOwner(node);
            if (!found) return null;
            const id = urlId(found.ref);
            const clipEl = id && document.getElementById(id);
            if (!clipEl || clipEl.localName !== 'clipPath') return null;
            let base = DOMMatrix.fromMatrix(getAbsoluteCTM(found.owner));
            if (clipEl.getAttribute('clipPathUnits') === 'objectBoundingBox') {
                let b = null;
                try { b = found.owner.getBBox(); } catch (e) {}
                if (!b || !(b.width > 0) || !(b.height > 0)) return null;
                base = base.multiply(new DOMMatrix([b.width, 0, 0, b.height, b.x, b.y]));
            }
            const ownTransform = el => {
                const t = el.transform && el.transform.baseVal && el.transform.baseVal.consolidate();
                return t ? DOMMatrix.fromMatrix(t.matrix) : new DOMMatrix();
            };
            base = base.multiply(ownTransform(clipEl));
            // 每個子圖形先套自己的 transform，合成一條多段路徑（互不重疊的聯集；重疊處 PowerPoint 會鏤空）
            const cmds = [];
            let shapeCount = 0;
            // <g>（含 <use> 展開後的群組）往下找，沿路合併 transform；圖形以外的東西（文字等）提醒會被忽略
            const collect = (parent, parentMatrix) => {
                for (const child of parent.children) {
                    const m = parentMatrix.multiply(ownTransform(child));
                    if (child.localName === 'g') { collect(child, m); continue; }
                    const d = shapePathData(child);
                    if (d === null) {
                        if (!['title', 'desc', 'metadata'].includes(child.localName)) unsupportedClips.push(`<clipPath> 裡的 <${child.localName}>`);
                        continue;
                    }
                    shapeCount++;
                    for (const cmd of parseSvgPath(d)) {
                        const out = { ...cmd };
                        for (const [kx, ky] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) {
                            if (out[kx] === undefined || out[ky] === undefined) continue;
                            const p = new DOMPoint(out[kx], out[ky]).matrixTransform(m);
                            out[kx] = p.x; out[ky] = p.y;
                        }
                        cmds.push(out);
                    }
                }
            };
            collect(clipEl, new DOMMatrix());
            if (!cmds.length) {
                unsupportedClips.push(`<clipPath id="${id}">（沒有可用的圖形）`);
                return null;
            }
            return { id, cmds, base, shapeCount };
        }
        function imageClipGeometry(node, box) {
            const source = clipSource(node);
            if (!source) return null;
            const { cmds, base } = source;
            const matrix = [base.a, base.b, base.c, base.d, base.e, base.f];
            return { ...clipGeometryIn(cmds, matrix, box), source: { cmds, matrix } };
        }

        // 曲線攤平成多邊形（每段曲線取 steps 個點），每個子路徑一個多邊形
        function flattenSubpaths(cmds, steps) {
            const polys = [];
            let pts = null, cur = null, start = null;
            for (const c of cmds) {
                if (c.code === 'M' || !pts) { pts = []; polys.push(pts); }
                if ((c.code === 'C' || c.code === 'Q') && cur) {
                    for (let i = 1; i <= steps; i++) {
                        const t = i / steps, u = 1 - t;
                        pts.push(c.code === 'C'
                            ? [u * u * u * cur[0] + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
                                u * u * u * cur[1] + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y]
                            : [u * u * cur[0] + 2 * u * t * c.x1 + t * t * c.x, u * u * cur[1] + 2 * u * t * c.y1 + t * t * c.y]);
                    }
                } else if (c.x !== undefined) {
                    pts.push([c.x, c.y]);
                }
                if (c.code === 'M') { cur = [c.x, c.y]; start = cur; }
                else if (c.code === 'Z') cur = start;
                else if (c.x !== undefined) cur = [c.x, c.y];
            }
            return polys.map(poly => poly.filter((p, i) => i === 0 || Math.hypot(p[0] - poly[i - 1][0], p[1] - poly[i - 1][1]) > 1e-6))
                .filter(poly => poly.length >= 3);
        }
        const polygonArea = pts => {
            let a = 0;
            for (let i = 0; i < pts.length; i++) {
                const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
                a += x1 * y2 - x2 * y1;
            }
            return a / 2;
        };

        // 圖形的 clip-path（卡片裡超出邊界的裝飾圓、圓角軌道裡的進度條）：
        // 裁切外形是單一個凸形（矩形、圓角矩形、圓、橢圓、凸多邊形）時，回傳它在根座標的多邊形（面積為正的方向）
        function convexClipPolygon(node) {
            const source = clipSource(node);
            if (!source || source.shapeCount !== 1) return null;
            const pts = source.cmds.map(c => ({ ...c }));
            for (const c of pts) {
                for (const [kx, ky] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) {
                    if (c[kx] === undefined || c[ky] === undefined) continue;
                    const p = new DOMPoint(c[kx], c[ky]).matrixTransform(source.base);
                    c[kx] = p.x; c[ky] = p.y;
                }
            }
            const polys = flattenSubpaths(pts, 24);
            if (polys.length !== 1) return null;
            let poly = polys[0];
            if (Math.hypot(poly[0][0] - poly[poly.length - 1][0], poly[0][1] - poly[poly.length - 1][1]) < 1e-6) poly = poly.slice(0, -1);
            if (poly.length < 3) return null;
            const area = polygonArea(poly);
            if (Math.abs(area) < 1e-6) return null;
            if (area < 0) poly = poly.slice().reverse();
            // 凸形：每個轉角都往同一邊轉（容許攤平造成的微小誤差）
            for (let i = 0; i < poly.length; i++) {
                const a = poly[i], b = poly[(i + 1) % poly.length], c = poly[(i + 2) % poly.length];
                const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
                if (cross < -1e-6 * Math.max(1, Math.abs(area))) return null;
            }
            return poly;
        }
        // Sutherland–Hodgman：多邊形裁進凸多邊形（clip 的面積為正）
        function clipPolygonConvex(subject, clip) {
            let out = subject;
            for (let i = 0; i < clip.length && out.length; i++) {
                const a = clip[i], b = clip[(i + 1) % clip.length];
                const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
                const input = out;
                out = [];
                for (let j = 0; j < input.length; j++) {
                    const p = input[j], q = input[(j + 1) % input.length];
                    const sp = side(p), sq = side(q);
                    if (sp >= 0) out.push(p);
                    if ((sp >= 0) !== (sq >= 0)) {
                        const t = sp / (sp - sq);
                        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
                    }
                }
            }
            return out;
        }
        function clipGeometryIn(cmds, matrix, bounds) {
            const geometry = slideGeometry(cmds, new DOMMatrix(matrix), bounds);
            if (!geometry || !geometry.custGeomXml) return { hidden: true };
            return { x: geometry.rootX, y: geometry.rootY, w: geometry.rootW, h: geometry.rootH, custGeomXml: geometry.custGeomXml };
        }
        // meet 的照片在框裡留白，要等 Node 端讀到照片尺寸後，再用照片實際範圍重算一次外形
        window.__clipGeometryIn = clipGeometryIn;

        function resolveColor(computedVal, attrVal) {
            let colorStr = computedVal || attrVal || '';
            if (colorStr.trim().startsWith('var(')) {
                colorStr = attrVal || computedVal || '';
            }
            if (!colorStr || colorStr === 'none' || colorStr === 'transparent') {
                return { hex: 'none', alpha: 1 };
            }
            colorStr = colorStr.trim();
            if (colorStr.startsWith('#')) {
                let hex = colorStr.replace('#', '');
                if (hex.length === 3) {
                    hex = hex.split('').map(c => c + c).join('');
                    return { hex: hex.toUpperCase(), alpha: 1 };
                }
                if (hex.length === 4) {
                    const [r, g, b, a] = hex.split('').map(c => c + c);
                    return { hex: (r + g + b).toUpperCase(), alpha: Math.round(parseInt(a, 16) / 255 * 1000) / 1000 };
                }
                if (hex.length === 8) {
                    return { hex: hex.slice(0, 6).toUpperCase(), alpha: Math.round(parseInt(hex.slice(6), 16) / 255 * 1000) / 1000 };
                }
                return { hex: hex.toUpperCase(), alpha: 1 };
            }
            const rgbMatch = colorStr.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/i);
            if (rgbMatch) {
                const r = parseInt(rgbMatch[1]).toString(16).padStart(2, '0');
                const g = parseInt(rgbMatch[2]).toString(16).padStart(2, '0');
                const b = parseInt(rgbMatch[3]).toString(16).padStart(2, '0');
                const alpha = rgbMatch[4] !== undefined ? parseFloat(rgbMatch[4]) : 1;
                return { hex: (r + g + b).toUpperCase(), alpha };
            }
            const colors = {
                white: 'FFFFFF', black: '000000', red: 'FF0000', green: '00FF00', blue: '0000FF',
                yellow: 'FFFF00', gray: '808080', silver: 'C0C0C0', gold: 'FFD700', orange: 'FFA500'
            };
            if (colors[colorStr.toLowerCase()]) {
                return { hex: colors[colorStr.toLowerCase()], alpha: 1 };
            }
            // 其他瀏覽器看得懂的顏色（oklch()、lab()、color(display-p3 …)、其他色名）：畫一個像素讀回 sRGB
            if (window.CSS && CSS.supports('color', colorStr) && !/^(inherit|initial|unset|revert(-layer)?|currentcolor)$/i.test(colorStr)) {
                colorCanvas = colorCanvas || Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
                const ctx = colorCanvas.getContext('2d', { willReadFrequently: true });
                ctx.clearRect(0, 0, 1, 1);
                ctx.fillStyle = 'rgba(0, 0, 0, 0)';
                ctx.fillStyle = colorStr;
                ctx.fillRect(0, 0, 1, 1);
                const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
                if (a === 0) return { hex: 'none', alpha: 1 };
                return { hex: [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase(), alpha: Math.round(a / 255 * 1000) / 1000 };
            }
            return { hex: 'none', alpha: 1 };
        }
        let colorCanvas = null;

        // fill／stroke 的 url(#id) 參照，可以帶備用顏色：url(#g) #22C55E（找不到漸層時改用備用顏色）
        function paintRef(raw) {
            const m = /^url\(\s*["']?#?([^"')]*)["']?\s*\)\s*(.*)$/.exec((raw || '').trim());
            return m ? { id: m[1], fallback: m[2].trim() } : null;
        }

        function cumulativeOpacity(el) {
            if (isGhost(el)) return 0;
            let value = 1;
            for (let n = el; n && n !== svg && n.nodeType === 1; n = n.parentElement) {
                const v = parseFloat(window.getComputedStyle(n).opacity);
                if (Number.isFinite(v)) value *= Math.min(1, Math.max(0, v));
            }
            return value;
        }

        // stroke-dasharray → DrawingML <a:custDash>：長度換算成「線寬的百分比」(100000 = 1 倍線寬)，
        // 保留原生虛線（PowerPoint 可再改樣式，形狀的填色也不受影響）
        // 讀 stroke-dasharray／stroke-dashoffset（含 pathLength 換算）；沒有虛線回傳 null
        // values 一定是偶數個（奇數個時 SVG 會重複一次）；offset 是百分比時 offsetPercent 為 true
        function readDash(node, style) {
            // 算好的樣式優先：<style> 的規則會蓋過屬性
            const raw = (style.strokeDasharray || node.getAttribute('stroke-dasharray') || 'none').trim();
            if (!raw || raw === 'none') return null;
            let values = raw.split(/[\s,]+/).map(v => parseFloat(v));
            if (!values.length || values.some(v => !Number.isFinite(v) || v < 0)) return null;
            if (values.every(v => v === 0)) return null;
            if (values.length % 2 === 1) values = values.concat(values);
            const offsetRaw = (style.strokeDashoffset || node.getAttribute('stroke-dashoffset') || '0').trim();
            const offsetPercent = offsetRaw.endsWith('%');
            let offset = offsetPercent ? 0 : (parseFloat(offsetRaw) || 0);
            // pathLength="100" 這類寫法：虛線長度以 pathLength 為全長計算，換回實際長度
            const pathLength = parseFloat(node.getAttribute('pathLength'));
            if (pathLength > 0 && typeof node.getTotalLength === 'function') {
                let total = 0;
                try { total = node.getTotalLength(); } catch (e) {}
                if (total > 0) {
                    const k = total / pathLength;
                    values = values.map(v => v * k);
                    offset *= k;
                }
            }
            return { values, offset, offsetPercent };
        }

        function dashToXml(node, style) {
            const dash = readDash(node, style);
            if (!dash) return '';
            const width = strokeWidthPx(style, 1) || 1;
            // SVG 的圓頭／方頭會在每段虛線兩端各多畫半個線寬；DrawingML 的線頭畫在虛線長度之內
            // （系統「圓點」虛線就是 1:1 再加圓頭），所以有線頭時把一個線寬從間距挪到虛線長度
            const cap = (style.strokeLinecap || node.getAttribute('stroke-linecap') || 'butt').trim();
            const capExtra = cap === 'round' || cap === 'square' ? width : 0;
            let pattern = [];
            for (let k = 0; k < dash.values.length; k += 2) {
                pattern.push(dash.values[k] + capExtra, Math.max(0, dash.values[k + 1] - capExtra));
            }
            // stroke-dashoffset：DrawingML 沒有起點偏移，改成把虛線樣式轉到偏移後的位置
            if (dash.offset) pattern = shiftDashPattern(pattern, dash.offset);
            const pct = v => Math.max(1, Math.round(v / width * 100000));
            let xml = '<a:custDash>';
            for (let k = 0; k < pattern.length; k += 2) {
                xml += `<a:ds d="${pct(pattern[k])}" sp="${pct(pattern[k + 1])}"/>`;
            }
            return xml + '</a:custDash>';
        }

        // 虛線樣式 [虛線, 間距, …] 往後轉 offset：回傳從偏移位置開始、一樣以虛線開頭的樣式（每輪總長不變）
        // 被切開的那一段分在頭尾兩處，接到下一輪時再拼回一段；從間距中間開始時，開頭補一段長度 0 的虛線
        function shiftDashPattern(values, offset) {
            const period = values.reduce((a, b) => a + b, 0);
            if (!(period > 0)) return values;
            const phase = ((offset % period) + period) % period;
            if (phase < 1e-9 || period - phase < 1e-9) return values;
            let k = 0, acc = 0;
            while (k < values.length - 1 && acc + values[k] <= phase) { acc += values[k]; k++; }
            const used = phase - acc, rem = values[k] - used;
            const seq = [rem, ...values.slice(k + 1), ...values.slice(0, k), used];
            return k % 2 === 1 ? [0, ...seq] : [...seq, 0];
        }

        // 甜甜圈圖、進度環：沒填色的圓，虛線在一圈裡只畫出一兩段時，直接畫成圓弧
        // （LibreOffice 的虛線只有一種間距，會把這類樣式畫歪；圓弧在各家軟體都一樣，在 PowerPoint 也好拉）
        // 回傳圓弧的路徑字串；不適用時回傳 null，照常用原生虛線
        function dashedCircleArcs(node, style) {
            const dash = readDash(node, style);
            if (!dash || dash.offsetPercent) return null;
            const geom = name => {
                const v = svgLength(node, name, style);
                return Number.isFinite(v) ? v : 0;
            };
            const cx = geom('cx'), cy = geom('cy'), r = geom('r');
            if (!(r > 0)) return null;
            const { values } = dash;
            const L = 2 * Math.PI * r;
            const period = values.reduce((a, b) => a + b, 0);
            // 沿圓周走一圈（從 3 點鐘方向順時針），記下畫出來的區段 [起點, 終點]
            const spans = [];
            let pos = -(((dash.offset % period) + period) % period);
            while (pos < L) {
                for (let i = 0; i < values.length && pos < L; i++) {
                    const end = pos + values[i];
                    if (i % 2 === 0) {
                        // 0 長度的虛線（圓頭時是一個圓點）交給原生虛線
                        if (values[i] === 0 && pos >= 0) return null;
                        if (end - Math.max(0, pos) > 1e-6) spans.push([Math.max(0, pos), Math.min(L, end)]);
                        if (spans.length > 3) return null;
                    }
                    pos = end;
                }
            }
            // 跨過起點的那一段：頭尾接成一段
            if (spans.length >= 2 && spans[0][0] <= 1e-6 && spans[spans.length - 1][1] >= L - 1e-6) {
                const last = spans.pop();
                spans[0] = [last[0], L + spans[0][1]];
            }
            if (!spans.length || spans.length > 2 || spans.some(([a, b]) => b - a >= L - 1e-6)) return null;
            const arc = (s0, s1) => {
                const a0 = s0 / r, a1 = s1 / r;
                const n = Math.max(1, Math.ceil((a1 - a0) / (Math.PI / 2) - 1e-9));
                const step = (a1 - a0) / n, k = 4 / 3 * Math.tan(step / 4) * r;
                const pt = a => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
                let d = `M ${pt(a0).join(' ')}`;
                for (let j = 0; j < n; j++) {
                    const b0 = a0 + j * step, b1 = b0 + step;
                    const [x0, y0] = pt(b0), [x3, y3] = pt(b1);
                    d += ` C ${x0 - k * Math.sin(b0)} ${y0 + k * Math.cos(b0)} ${x3 + k * Math.sin(b1)} ${y3 - k * Math.cos(b1)} ${x3} ${y3}`;
                }
                return d;
            };
            return spans.map(([s0, s1]) => arc(s0, s1)).join(' ');
        }

        // marker-start / marker-end → DrawingML 原生箭頭 <a:headEnd>／<a:tailEnd>
        // 回傳 { start, end }：xml 是線端設定，ext 是箭頭（或圓點中心）超出路徑端點的距離（元素自己的座標單位）
        function markerEnds(node, style) {
            const result = {};
            const localWidth = strokeWidthPx(style, 1) || 1;
            const ctm = getAbsoluteCTM(node);
            const pxPerUnit = Math.sqrt(Math.abs(ctm.a * ctm.d - ctm.b * ctm.c)) || 1;
            for (const which of ['start', 'end']) {
                const ref = node.getAttribute(`marker-${which}`) || style[which === 'start' ? 'markerStart' : 'markerEnd'] || 'none';
                const id = (/url\(\s*["']?#([^"')]+)["']?\s*\)/.exec(ref) || [])[1];
                const marker = id && document.getElementById(id);
                if (!marker || marker.localName !== 'marker') continue;
                const shape = marker.querySelector('path, polygon, polyline, circle, ellipse, rect, line');
                if (!shape) continue;
                const tag = shape.localName;

                // marker 裡的圖形不會被畫出來，複製一份到畫布上量外框
                const probe = shape.cloneNode(false);
                probe.removeAttribute('transform');
                svg.appendChild(probe);
                let box = null;
                try { box = probe.getBBox(); } catch (e) { /* 量不到就略過 */ } finally { probe.remove(); }
                if (!box || (!(box.width > 0) && !(box.height > 0))) continue;

                // 形狀：圓 → oval、方 → diamond、只有描邊 → 開口 arrow、四個頂點 → diamond 或 stealth、其餘 → triangle
                let points = [];
                if (tag === 'polygon' || tag === 'polyline') {
                    const nums = (shape.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
                    for (let k = 0; k + 1 < nums.length; k += 2) points.push({ x: nums[k], y: nums[k + 1] });
                } else if (tag === 'path') {
                    points = parseSvgPath(shape.getAttribute('d') || '').filter(c => c.x !== undefined).map(c => ({ x: c.x, y: c.y }));
                }
                const vertices = points.filter((p, i) => {
                    const prev = points[i === 0 ? points.length - 1 : i - 1];
                    return Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-6;
                });
                const fill = window.getComputedStyle(shape).fill;
                let type = 'triangle';
                if (tag === 'circle' || tag === 'ellipse') type = 'oval';
                else if (tag === 'rect') type = 'diamond';
                else if (tag === 'line' || fill === 'none') type = 'arrow';
                else if (vertices.length === 4) {
                    const turns = vertices.map((p, i) => {
                        const a = vertices[(i + 1) % 4], b = vertices[(i + 2) % 4];
                        return Math.sign((a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x));
                    });
                    type = turns.every(t => t === turns[0]) ? 'diamond' : 'stealth';
                }

                // 大小：DrawingML 只有線寬的 2／3／5 倍（sm／med／lg），細線以 2pt（4px）為基準
                const vb = marker.viewBox && marker.viewBox.baseVal;
                const hasViewBox = marker.hasAttribute('viewBox') && vb && vb.width > 0 && vb.height > 0;
                const vbScale = hasViewBox
                    ? Math.min(marker.markerWidth.baseVal.value / vb.width, marker.markerHeight.baseVal.value / vb.height) : 1;
                const k = (marker.getAttribute('markerUnits') === 'userSpaceOnUse' ? 1 : localWidth) * vbScale;
                const size = v => {
                    const ratio = v * k * pxPerUnit / Math.max(localWidth * pxPerUnit, 4);
                    return ratio < 2.45 ? 'sm' : ratio < 3.87 ? 'med' : 'lg';
                };

                // PowerPoint 的箭頭尖端（圓點、菱形是中心）落在線的端點上；SVG 則是 refX 那一點落在端點上
                const anchor = type === 'oval' || type === 'diamond' ? box.x + box.width / 2 : box.x + box.width;
                const refX = marker.refX.baseVal.value;
                const outward = which === 'end' || marker.getAttribute('orient') === 'auto-start-reverse';
                const ext = outward ? (anchor - refX) * k : (refX - (type === 'oval' || type === 'diamond' ? anchor : box.x)) * k;
                result[which] = {
                    xml: `<a:${which === 'start' ? 'headEnd' : 'tailEnd'} type="${type}" w="${size(box.height)}" len="${size(box.width)}"/>`,
                    ext: Math.max(0, ext)
                };
            }
            return result;
        }

        // 把路徑的起點／終點沿切線往外延長 ext，讓 PowerPoint 的箭頭尖端落在 SVG 箭頭尖端的位置
        function extendForArrows(cmds, arrows) {
            const hasPoint = c => c && c.x !== undefined && c.y !== undefined;
            const unit = (from, to) => {
                const len = Math.hypot(to.x - from.x, to.y - from.y);
                return len > 1e-9 ? { x: (to.x - from.x) / len, y: (to.y - from.y) / len } : null;
            };
            const last = cmds[cmds.length - 1];
            if (arrows.end && arrows.end.ext > 0.01 && hasPoint(last) && last.code !== 'M') {
                const control = last.code === 'C' ? { x: last.x2, y: last.y2 } : last.code === 'Q' ? { x: last.x1, y: last.y1 } : null;
                const prev = cmds.slice(0, -1).reverse().find(hasPoint);
                const dir = (control && unit(control, last)) || (prev && unit(prev, last));
                if (dir) cmds.push({ code: 'L', x: last.x + dir.x * arrows.end.ext, y: last.y + dir.y * arrows.end.ext });
            }
            const first = cmds[0], next = cmds[1];
            if (arrows.start && arrows.start.ext > 0.01 && first && first.code === 'M' && hasPoint(next)) {
                const control = next.code === 'C' || next.code === 'Q' ? { x: next.x1, y: next.y1 } : null;
                const dir = (control && unit(first, control)) || unit(first, next);
                if (dir) {
                    cmds.splice(0, 1,
                        { code: 'M', x: first.x - dir.x * arrows.start.ext, y: first.y - dir.y * arrows.start.ext },
                        { code: 'L', x: first.x, y: first.y });
                }
            }
        }

        function getAbsoluteCTM(el) {
            try {
                return el.getCTM() || svg.createSVGMatrix();
            } catch(e) {
                return svg.createSVGMatrix();
            }
        }

        function getImmediateGroup(node) {
            let curr = node;
            let immediateG = null;
            while (curr && curr.parentElement && curr.parentElement.tagName.toLowerCase() !== 'svg') {
                if (curr.parentElement.tagName.toLowerCase() === 'g') {
                    immediateG = curr.parentElement;
                }
                curr = curr.parentElement;
            }
            return immediateG;
        }

        // 依 href / xlink:href 串起漸層鏈：屬性取鏈上最近有寫的，停駐點取第一個有 <stop> 的
        function gradientChain(gradEl) {
            const chain = [];
            let el = gradEl;
            while (el && !chain.includes(el) && chain.length < 10) {
                chain.push(el);
                const ref = el.getAttribute('href') ||
                    el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || el.getAttribute('xlink:href');
                el = ref && ref.trim().startsWith('#') ? document.getElementById(ref.trim().slice(1)) : null;
                if (el && !/gradient$/i.test(el.tagName)) el = null;
            }
            return chain;
        }

        const hexToRgb = hex => [0, 2, 4].map(k => parseInt(hex.slice(k, k + 2), 16) || 0);
        const rgbToHex = rgb => rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();

        // 依 spreadMethod="pad" 取漸層在位置 t 的顏色（停駐點需已排序）
        function gradientColorAt(stops, t) {
            if (t <= stops[0].offset) return { color: stops[0].color, opacity: stops[0].opacity };
            const last = stops[stops.length - 1];
            if (t >= last.offset) return { color: last.color, opacity: last.opacity };
            for (let k = 1; k < stops.length; k++) {
                const a = stops[k - 1], b = stops[k];
                if (t <= b.offset) {
                    const f = b.offset > a.offset ? (t - a.offset) / (b.offset - a.offset) : 1;
                    const ca = hexToRgb(a.color), cb = hexToRgb(b.color);
                    return {
                        color: rgbToHex(ca.map((v, i) => v + (cb[i] - v) * f)),
                        opacity: a.opacity + (b.opacity - a.opacity) * f
                    };
                }
            }
            return { color: last.color, opacity: last.opacity };
        }

        // 元素自身座標 → 投影片 px 的仿射矩陣（CTM 加上 viewBox 對位）
        function slideMatrix(node) {
            const ctm = getAbsoluteCTM(node);
            const map = (x, y) => {
                const p = new DOMPoint(x, y).matrixTransform(ctm);
                return [mapXFromViewport(p.x), mapYFromViewport(p.y)];
            };
            const [ox, oy] = map(0, 0), [xx, xy] = map(1, 0), [yx, yy] = map(0, 1);
            return new DOMMatrix([xx - ox, xy - oy, yx - ox, yy - oy, ox, oy]);
        }

        // 線性漸層 t(P) = gx·Px + gy·Py + g0 → PowerPoint 的角度與停駐點：
        // 外框四角的 t 範圍對應到 0~100%，停駐點跟著重新排位，外框外的漸層段落截掉
        function linearToOoxml({ gx, gy, g0, stops }, box) {
            const ts = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height],
                [box.x + box.width, box.y + box.height]].map(([px, py]) => gx * px + gy * py + g0);
            const tMin = Math.min(...ts), tMax = Math.max(...ts);
            // OOXML <a:lin ang> 與 SVG 同為 0°=左→右、順時針遞增
            let angle = Math.round(Math.atan2(gy, gx) * 180 / Math.PI);
            if (angle < 0) angle += 360;
            if (angle >= 360) angle -= 360;
            const span = tMax - tMin;
            if (!(span > 1e-9)) return { angle, stops: [{ offset: 0, ...gradientColorAt(stops, tMin) }] };
            const remapped = [{ offset: 0, ...gradientColorAt(stops, tMin) }];
            stops.forEach(st => {
                const pos = (st.offset - tMin) / span;
                if (pos > 1e-6 && pos < 1 - 1e-6) remapped.push({ offset: pos, color: st.color, opacity: st.opacity });
            });
            remapped.push({ offset: 1, ...gradientColorAt(stops, tMax) });
            return { angle, stops: remapped };
        }

        // 圖形攤平成投影片座標後，用實際外框重算投影片座標的線性漸層（見 parseGradient 的 slide 模式）
        function finishLinear(info, box) {
            if (!info || !info.linear) return info;
            const out = linearToOoxml(info.linear, box);
            const stops = out.stops.length >= 2 ? out.stops : [{ ...out.stops[0], offset: 0 }, { ...out.stops[0], offset: 1 }];
            return { ...info, angle: out.angle, stops };
        }

        // 解析 <linearGradient>/<radialGradient> 為停駐點、角度與放射中心（填色與描邊共用）
        // 停駐點少於 2 個時由呼叫端改用實色（1 個）或不填色（0 個），與 SVG 規格一致
        // flattened：元素會被攤平成投影片座標的自訂幾何（不帶旋轉），漸層要跟著換到投影片座標
        function parseGradient(gradEl, node, flattened = false, inSlide = false) {
            const chain = gradientChain(gradEl);
            const attr = name => {
                const host = chain.find(el => el.hasAttribute(name));
                return host ? host.getAttribute(name) : null;
            };
            const stopHost = chain.find(el => Array.from(el.children).some(c => c.localName === 'stop')) || gradEl;
            const stops = [];
            let maxOffset = 0;
            Array.from(stopHost.children).filter(c => c.localName === 'stop').forEach(stop => {
                const stopStyle = window.getComputedStyle(stop);
                const resolvedStop = resolveColor(stopStyle.stopColor, stop.getAttribute('stop-color'));
                const offsetRaw = (stop.getAttribute('offset') || '0').trim();
                let offsetNum = offsetRaw.endsWith('%') ? parseFloat(offsetRaw) / 100 : parseFloat(offsetRaw);
                if (!Number.isFinite(offsetNum)) offsetNum = 0;
                // SVG 規格：offset 限制在 0~1，且不能小於前一個停駐點
                offsetNum = Math.max(maxOffset, Math.min(1, Math.max(0, offsetNum)));
                maxOffset = offsetNum;
                const opacityRaw = parseFloat(stop.getAttribute('stop-opacity') ?? stopStyle.stopOpacity);
                stops.push({
                    offset: offsetNum,
                    color: resolvedStop.hex === 'none' ? '000000' : resolvedStop.hex,
                    opacity: (Number.isFinite(opacityRaw) ? opacityRaw : 1) * resolvedStop.alpha
                });
            });

            let angle = 90;
            let typeGradient = 'linear';
            let focus = null;
            let scaled = true;
            const userSpace = attr('gradientUnits') === 'userSpaceOnUse';
            let bbox = { x: 0, y: 0, width: 1, height: 1 };
            if (userSpace) { try { bbox = node.getBBox(); } catch (e) {} }
            const isRadial = gradEl.tagName.toLowerCase() === 'radialgradient';
            let gradMatrix = new DOMMatrix();
            const transformHost = chain.find(el => el.hasAttribute('gradientTransform'));
            if (transformHost) {
                try {
                    const t = transformHost.gradientTransform.baseVal.consolidate();
                    if (t) gradMatrix = DOMMatrix.fromMatrix(t.matrix);
                } catch (e) {}
            }
            if (isRadial && stops.length >= 2) {
                typeGradient = 'radial';
                // 把 cx/cy/r/fx/fy 換到元素外框的比例座標（0~1）：
                // 漸層座標 →（gradientTransform）→ 元素座標（objectBoundingBox 再乘上外框）→ 外框比例
                // Figma 匯出的 cx=0 cy=0 r=1 加 translate/rotate/scale 這類寫法靠的就是 gradientTransform
                let ownBox = bbox;
                if (!userSpace) { try { ownBox = node.getBBox(); } catch (e) {} }
                const bw = ownBox.width || 1, bh = ownBox.height || 1;
                const gv = (name, def, size) => {
                    const raw = attr(name);
                    const v = parseFloat(raw);
                    if (raw === null || !Number.isFinite(v)) return def;
                    if (raw.trim().endsWith('%')) return userSpace ? v / 100 * size : v / 100;
                    return v;
                };
                const half = userSpace ? null : 0.5;
                const gcx = gv('cx', half ?? svgW / 2, svgW), gcy = gv('cy', half ?? svgH / 2, svgH);
                const gr = gv('r', half ?? Math.hypot(svgW, svgH) / Math.SQRT2 / 2, Math.hypot(svgW, svgH) / Math.SQRT2);
                const gfx = gv('fx', gcx, svgW), gfy = gv('fy', gcy, svgH);
                const toUser = (userSpace ? new DOMMatrix() : new DOMMatrix([bw, 0, 0, bh, ownBox.x, ownBox.y])).multiply(gradMatrix);
                const toFrac = (px, py) => {
                    const p = new DOMPoint(px, py).matrixTransform(toUser);
                    return { x: (p.x - ownBox.x) / bw, y: (p.y - ownBox.y) / bh };
                };
                const clamp01 = v => Math.min(1, Math.max(0, v));
                const center = toFrac(gcx, gcy);
                const cx = center.x, cy = center.y;
                // 半徑：漸層圓經過變換成橢圓，取兩軸平均（σ1+σ2 = √(a²+b²+c²+d²+2|ad−bc|)），再除以外框平均邊長
                // PowerPoint 的 circle 漸層跟著外框比例拉伸，橢圓與外框同比例時（Figma 的常見寫法）完全對上
                const { a, b, c, d } = toUser;
                const meanAxis = Math.sqrt(a * a + b * b + c * c + d * d + 2 * Math.abs(a * d - b * c)) / 2;
                const r = gr * meanAxis / ((bw + bh) / 2);
                // PPT 只有一個中心點，以焦點（亮點位置）為準
                const f = toFrac(gfx, gfy);
                focus = { x: clamp01(f.x), y: clamp01(f.y) };

                // PPT 的 circle 漸層從中心延伸到最遠的外框角落，SVG 則在半徑 r 結束；
                // 縮放 offset 讓兩者在同一個距離收在同一個顏色。
                // 焦點偏離圓心時，SVG 在遠側要多走「焦點到圓心」的距離才到邊緣，以遠側為準
                const reach = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]]
                    .map(([px, py]) => Math.hypot(px - focus.x, py - focus.y)));
                const farEdge = r + Math.hypot(focus.x - cx, focus.y - cy);
                const scale = reach > 0 ? farEdge / reach : 1;
                stops.forEach(st => { st.offset = Math.min(1, st.offset * scale); });
                const last = stops[stops.length - 1];
                if (last && last.offset < 1) stops.push({ ...last, offset: 1 });
            } else if (!isRadial && stops.length >= 2) {
                // 線性漸層：在漸層座標系算出「沿漸層方向的位置 t」，
                // 再把外框四角的 t 範圍對應到 PowerPoint 的 0~100%，停駐點跟著重新排位。
                // 這樣 x1/x2 只占外框一部分、gradientTransform 旋轉與 userSpaceOnUse 都能對上
                const coord = (name, def, size) => {
                    const raw = attr(name);
                    if (raw === null) return def;
                    const v = parseFloat(raw);
                    if (!Number.isFinite(v)) return def;
                    if (raw.trim().endsWith('%')) return userSpace ? v / 100 * size : v / 100;
                    return v;
                };
                const x1 = coord('x1', 0, svgW), y1 = coord('y1', 0, svgH);
                const x2 = coord('x2', userSpace ? svgW : 1, svgW), y2 = coord('y2', 0, svgH);
                const vx = x2 - x1, vy = y2 - y1;
                const lenSq = vx * vx + vy * vy;
                if (lenSq === 0) {
                    // 起點與終點相同：SVG 以最後一個停駐點的顏色填滿
                    return { typeGradient, angle, focus, scaled, stops: [stops[stops.length - 1]] };
                }
                // t(P) = ((N·P − p1) · v) / |v|²，N 是「P 所在座標 → 漸層座標」，展開成 gx·Px + gy·Py + g0
                const linearIn = n => {
                    if (![n.a, n.b, n.c, n.d, n.e, n.f].every(Number.isFinite)) return null;
                    return {
                        gx: (n.a * vx + n.b * vy) / lenSq,
                        gy: (n.c * vx + n.d * vy) / lenSq,
                        g0: ((n.e - x1) * vx + (n.f - y1) * vy) / lenSq,
                        stops
                    };
                };

                // 攤平成投影片座標的圖形：旋轉、傾斜、翻轉，或 userSpaceOnUse，都直接在投影片座標算漸層（scaled="0"）
                // 投影片 P = S·B·G·Q（S：元素→投影片、B：外框單位正方形→元素、G：gradientTransform、Q：漸層座標）
                if (flattened) {
                    const toSlide = slideMatrix(node);
                    const axisAligned = Math.abs(toSlide.b) < 1e-9 && Math.abs(toSlide.c) < 1e-9 && toSlide.a > 0 && toSlide.d > 0;
                    let ownBox = null;
                    try { ownBox = node.getBBox(); } catch (e) {}
                    const boxOk = ownBox && ownBox.width > 0 && ownBox.height > 0;
                    // inSlide：圖形會被裁切（外框會變），漸層要固定在投影片座標，不能跟著外框拉伸
                    if ((userSpace || !axisAligned || inSlide) && (userSpace || boxOk)) {
                        const unitToUser = userSpace ? new DOMMatrix()
                            : new DOMMatrix([ownBox.width, 0, 0, ownBox.height, ownBox.x, ownBox.y]);
                        let linear = null;
                        try { linear = linearIn(toSlide.multiply(unitToUser).multiply(gradMatrix).inverse()); } catch (e) {}
                        if (linear) {
                            // 先用元素外框四角估計投影片外框，路徑算出實際外框後由 finishLinear 重算
                            const b = ownBox || { x: 0, y: 0, width: 0, height: 0 };
                            const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
                                .map(([px, py]) => new DOMPoint(px, py).matrixTransform(toSlide));
                            const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
                            const frame = { x: Math.min(...xs), y: Math.min(...ys),
                                width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
                            const out = linearToOoxml(linear, frame);
                            return { typeGradient, angle: out.angle, focus, scaled: false, stops: out.stops, linear };
                        }
                    }
                }

                // 其餘情況在元素座標算：objectBoundingBox 在單位正方形裡算角度，交給 scaled="1" 隨外框拉伸；
                // userSpaceOnUse（文字等不攤平的元素）用元素外框與實際角度
                let inv = null;
                try { inv = gradMatrix.inverse(); } catch (e) {}
                const linear = (inv && linearIn(inv)) || linearIn(new DOMMatrix());
                const out = linearToOoxml(linear, userSpace ? bbox : { x: 0, y: 0, width: 1, height: 1 });
                return { typeGradient, angle: out.angle, focus, scaled: !userSpace, stops: out.stops };
            }

            return { typeGradient, angle, focus, scaled, stops };
        }

        // 漸層 → DrawingML <a:gradFill>；opacity 為元素本身的 fill/stroke 透明度
        function gradientToXml(info, opacity = 1) {
            let xml = `<a:gradFill rotWithShape="1"><a:gsLst>`;
            info.stops.forEach(st => {
                let offsetVal = st.offset;
                if (isNaN(offsetVal) || offsetVal === undefined || offsetVal === null) offsetVal = 0;
                const pos = Math.round(offsetVal * 100000);
                const finalOpacity = (st.opacity !== undefined ? st.opacity : 1) * (opacity !== undefined ? opacity : 1);
                const alphaXml = finalOpacity < 1 ? `<a:alpha val="${Math.round(finalOpacity * 100000)}"/>` : '';
                xml += `<a:gs pos="${pos}"><a:srgbClr val="${st.color}">${alphaXml}</a:srgbClr></a:gs>`;
            });
            xml += `</a:gsLst>`;

            if (info.typeGradient === 'radial' && info.focus) {
                // fillToRect 的 l/t/r/b 為中心點距外框四邊的比例，四者相同即為正中央
                const { x: fx, y: fy } = info.focus;
                const pct = v => Math.round(v * 100000);
                xml += `<a:path path="circle"><a:fillToRect l="${pct(fx)}" t="${pct(fy)}" r="${pct(1 - fx)}" b="${pct(1 - fy)}"/></a:path></a:gradFill>`;
            } else {
                let angleVal = info.angle;
                if (isNaN(angleVal) || angleVal === undefined || angleVal === null) angleVal = 90;
                xml += `<a:lin ang="${Math.round(angleVal * 60000)}" scaled="${info.scaled === false ? 0 : 1}"/></a:gradFill>`;
            }
            return xml;
        }

        const svgChildrenArray = Array.from(svg.children);
        // 預設字型的計算值：文字的計算字型跟它不同，代表 SVG 的 CSS 有指定字型（含 :root、svg 這類寫在根元素的規則）
        const pageFontFamily = (() => {
            const probe = document.createElement('span');
            probe.style.fontFamily = layoutOpts.defaultFontStack;
            document.body.appendChild(probe);
            const v = window.getComputedStyle(probe).fontFamily || '';
            probe.remove();
            return v;
        })();
        const results = [];
        const unsupportedClips = [];
        const ignoredShadows = [];
        const placeholders = [];
        let masterPreview = false;

        function traverse(node, ctx = {}) {
            const start = results.length;
            collect(node, ctx);
            if (!motionIds.has(node.id) || node.localName !== 'g' || node.hasAttribute('data-pptx-native')) return;
            for (const item of results.slice(start)) {
                // PowerPoint 群組裡的物件不能再各自動畫
                const inner = item.motionGroup || (motionIds.has(item.sourceId) ? item.sourceId : '');
                if (inner) motionConflicts.push([node.id, inner]);
                item.motionGroup = node.id;
                item.groupId = null;
            }
        }

        function collect(node, ctx) {
            const tagName = node.tagName ? node.tagName.toLowerCase() : '';
            if (!tagName) return;
            // 隱藏的元素（設計工具留下的隱藏圖層、display:none、visibility:hidden）預覽看不到，PPTX 也不要出現。
            // show.json 指名的物件例外（見 keepModeOf）；隱藏群組裡只走到被指名的那幾個，其他照樣略過
            const ownMode = keepModeOf(node);
            const childCtx = { kept: ownMode || ctx.kept || null, hiddenAncestor: ownMode ? false : !!ctx.hiddenAncestor };
            if (tagName !== 'svg') {
                const cs = window.getComputedStyle(node);
                const displayNone = cs.display === 'none' || forcedShown.has(node);
                const visHidden = tagName !== 'g' && (cs.visibility === 'hidden' || cs.visibility === 'collapse');
                if (ownMode) {
                    if (displayNone || visHidden || ctx.hiddenAncestor) keptHidden.add(node);
                } else if (ctx.kept) {
                    // 被指名物件的子元素：繼承來的 visibility:hidden 不算，自己設的隱藏才略過
                    const parentVisible = !node.parentElement || window.getComputedStyle(node.parentElement).visibility === 'visible';
                    if (displayNone || (visHidden && parentVisible)) return;
                } else if (ctx.hiddenAncestor || displayNone || visHidden) {
                    if (tagName === 'g' && keptElements.some(el => node.contains(el))) {
                        for (const child of node.children) traverse(child, { kept: null, hiddenAncestor: true });
                    }
                    return;
                }
            }

            const grp = tagName === 'text' ? null : getImmediateGroup(node);
            const groupId = grp ? (grp.id || 'grp_' + svgChildrenArray.indexOf(grp)) : null;
            const sourceId = node.id;

            if (node.hasAttribute('data-pptx-master-preview')) {
                masterPreview = true;
                return;
            }
            if (node.hasAttribute('data-pptx-placeholder')) {
                const role = node.getAttribute('data-pptx-placeholder');
                const children = Array.from(node.children);
                const lines = children.length && role === 'body' && children.every(child =>
                    child.localName === 'tspan' && child.children.length === 0) &&
                    Array.from(node.childNodes).every(child => child.nodeType !== 3 || !child.textContent.trim());
                const paragraphs = children.length ? children.map(child => ({
                    text: child.textContent.trim(), level: Number(child.getAttribute('data-pptx-level') || '1')
                })) : [{ text: node.textContent.trim(), level: 1 }];
                placeholders.push({
                    role, paragraphs,
                    valid: tagName === 'text' && node.parentElement === svg && (!children.length || lines)
                });
                return;
            }

            if (node.hasAttribute('data-pptx-native')) {
                results.push({
                    tagName: 'native-data', sourceId,
                    nativeType: node.getAttribute('data-pptx-native'),
                    validGroup: tagName === 'g' && node.parentElement === svg &&
                        window.getComputedStyle(node).transform === 'none',
                    metadata: Array.from(node.children).filter(child => child.localName === 'metadata')
                        .map(child => child.textContent),
                    origin: { x: mapX(0), y: mapY(0) },
                    scale: { x: mapW(1), y: mapH(1) }
                });
                return;
            }

            // ─── 源頭阻絕 (Fail-Fast) ───
            const forbiddenTags = ['pattern', 'mask'];
            if (forbiddenTags.includes(tagName)) {
                throw new Error(`[SVG-to-PPTX] 嚴格阻絕: 不支援的標籤 <${tagName}>。請修改 SVG，僅使用實體幾何或多層次實色形狀，禁止使用濾鏡、網格或遮罩！`);
            }

            const ignoreTags = ['defs', 'lineargradient', 'radialgradient', 'stop', 'style', 'metadata', 'svg', 'use', 'symbol', 'marker', 'clippath', 'filter'];
            if (ignoreTags.includes(tagName)) return;

            if (tagName === 'g') {
                for (const child of node.children) {
                    traverse(child, childCtx);
                }
                return;
            }

            const style = window.getComputedStyle(node);
            // 圖形的裁切先記成「會被忽略」，路徑分支真的裁好了再撤掉這筆提醒
            let clipWarning = -1;
            if (tagName !== 'image' && tagName !== 'tspan' && clipOwner(node)) {
                clipWarning = unsupportedClips.length;
                unsupportedClips.push(`<${tagName}>${node.id ? ` #${node.id}` : ''}`);
            }
            const ownFilter = computedFilterOf(node);
            if (tagName === 'text' && /url\(|drop-shadow\(/.test(ownFilter)) ignoredShadows.push(`<text>${node.id ? ` #${node.id}` : ''}`);
            // 這些圖形會被攤平成投影片座標的自訂幾何（旋轉、傾斜都直接算進座標，不帶 rot）
            const flattened = ['rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'path'].includes(tagName);
            const rawFillSrc = style.fill || node.getAttribute('fill') || 'none';
            let fill = 'none';
            let isGradient = false;
            let gradientInfo = null;
            let fillExtraOpacity = 1;

            const fillRef = paintRef(rawFillSrc);
            if (fillRef) {
                const gradEl = fillRef.id ? document.getElementById(fillRef.id) : null;
                if (gradEl && gradEl.tagName.toLowerCase() === 'pattern') {
                    return; // 跳過使用 pattern 填滿的元素
                }
                if (gradEl && /gradient$/i.test(gradEl.tagName)) {
                    const info = parseGradient(gradEl, node, flattened, flattened && clipWarning >= 0);
                    if (info.stops.length >= 2) {
                        isGradient = true;
                        gradientInfo = info;
                        fill = info.stops[0].color;
                    } else if (info.stops.length === 1) {
                        // 只有一個停駐點（或漸層長度為 0）：SVG 以該顏色實色填滿
                        fill = info.stops[0].color;
                        fillExtraOpacity = info.stops[0].opacity;
                    }
                } else if (fillRef.fallback && (!gradEl || !/gradient$/i.test(gradEl.tagName))) {
                    const resolvedFallback = resolveColor(fillRef.fallback, null);
                    fill = resolvedFallback.hex;
                    fillExtraOpacity = resolvedFallback.alpha;
                }
            } else {
                const resolvedFill = resolveColor(style.fill, node.getAttribute('fill'));
                fill = resolvedFill.hex;
                fillExtraOpacity = resolvedFill.alpha;
            }

            const rawStrokeSrc = style.stroke || node.getAttribute('stroke') || 'none';
            let stroke = 'none';
            let strokeExtraOpacity = 1;
            let strokeGradient = null;
            const strokeRef = paintRef(rawStrokeSrc);
            if (strokeRef) {
                const gradEl = strokeRef.id ? document.getElementById(strokeRef.id) : null;
                if (gradEl && /gradient$/i.test(gradEl.tagName)) {
                    const info = parseGradient(gradEl, node, flattened);
                    if (info.stops.length >= 2) {
                        strokeGradient = info;
                        stroke = info.stops[0].color;
                    } else if (info.stops.length === 1) {
                        stroke = info.stops[0].color;
                        strokeExtraOpacity = info.stops[0].opacity;
                    }
                } else if (strokeRef.fallback && (!gradEl || !/gradient$/i.test(gradEl.tagName))) {
                    const resolvedFallback = resolveColor(strokeRef.fallback, null);
                    stroke = resolvedFallback.hex;
                    strokeExtraOpacity = resolvedFallback.alpha;
                }
            } else {
                const resolvedStroke = resolveColor(style.stroke, node.getAttribute('stroke'));
                stroke = resolvedStroke.hex;
                strokeExtraOpacity = resolvedStroke.alpha;
            }

            // 描邊寬度要乘上元素與祖先群組 transform 的縮放（scale(2) 的線條要變 2 倍粗）
            // vector-effect="non-scaling-stroke"：線寬不跟著 transform 縮放
            let transformScale = 1;
            const nonScaling = (node.getAttribute('vector-effect') || style.vectorEffect || '').includes('non-scaling-stroke');
            // 用計算後的 transform：transform 屬性與 CSS 的 transform: scale() 都算
            for (let n = node; n && n !== svg && !nonScaling; n = n.parentElement) {
                const ct = window.getComputedStyle(n).transform;
                let t = null;
                if (ct && ct !== 'none') {
                    try { t = new DOMMatrix(ct); } catch (e) { t = null; }
                }
                if (!t) {
                    const base = n.transform && n.transform.baseVal && n.transform.baseVal.consolidate();
                    t = base ? base.matrix : null;
                }
                if (t) transformScale *= Math.sqrt(Math.abs(t.a * t.d - t.b * t.c));
            }
            const strokeWidth = strokeWidthPx(style, 0) * strokeScale * transformScale;

            // 線頭與轉角：對應 DrawingML <a:ln cap> 與 <a:round/>/<a:bevel/>/<a:miter/>
            // （算好的樣式優先：<style> 的規則會蓋過屬性；50% 這類透明度也已換成 0.5）
            const capAttr = (style.strokeLinecap || node.getAttribute('stroke-linecap') || 'butt').trim();
            const lineCap = { round: 'rnd', square: 'sq' }[capAttr] || 'flat';
            const joinAttr = (style.strokeLinejoin || node.getAttribute('stroke-linejoin') || 'miter').trim();
            const miterLimit = parseFloat(style.strokeMiterlimit || node.getAttribute('stroke-miterlimit') || '4') || 4;
            const lineJoinXml = joinAttr === 'round' ? '<a:round/>'
                : joinAttr === 'bevel' ? '<a:bevel/>'
                : `<a:miter lim="${Math.round(miterLimit * 100000)}"/>`;
            
            // opacity 不會被子元素繼承，群組的 opacity 要沿祖先一路相乘（<g opacity="0.3"> 內的每個圖形都要變淡）
            const globalOpacity = cumulativeOpacity(node);
            const fillOpacityAttr = style.fillOpacity || node.getAttribute('fill-opacity');
            const fillOpacity = (fillOpacityAttr !== null && fillOpacityAttr !== undefined ? parseFloat(fillOpacityAttr) : 1) * globalOpacity * fillExtraOpacity;
            const strokeOpacityAttr = style.strokeOpacity || node.getAttribute('stroke-opacity');
            const strokeOpacity = (strokeOpacityAttr !== null && strokeOpacityAttr !== undefined ? parseFloat(strokeOpacityAttr) : 1) * globalOpacity * strokeExtraOpacity;

            // 描邊是漸層時不轉圓弧：漸層以整個圓的外框計算，換成圓弧的外框會跑掉
            const arcD = tagName === 'circle' && fill === 'none' && !isGradient && !strokeGradient && stroke !== 'none' && strokeWidth > 0
                ? dashedCircleArcs(node, style) : null;
            const dashXml = arcD ? '' : dashToXml(node, style);
            const isDashed = dashXml !== '';
            const arrows = ['line', 'path', 'polyline', 'polygon'].includes(tagName) && stroke !== 'none' && strokeWidth > 0
                ? markerEnds(node, style) : {};
            const lineEndsXml = (arrows.start ? arrows.start.xml : '') + (arrows.end ? arrows.end.xml : '');

            if (tagName === 'line' && (node.hasAttribute('data-pptx-from') || node.hasAttribute('data-pptx-to'))) {
                const matrix = getAbsoluteCTM(node);
                const point = (x, y) => {
                    const pt = new DOMPoint(x.baseVal.value, y.baseVal.value).matrixTransform(matrix);
                    return { x: mapXFromViewport(pt.x), y: mapYFromViewport(pt.y) };
                };
                const start = point(node.x1, node.y1);
                const end = point(node.x2, node.y2);
                results.push({
                    tagName: 'connector', sourceId, groupId,
                    from: node.getAttribute('data-pptx-from'), to: node.getAttribute('data-pptx-to'),
                    topLevel: node.parentElement === svg, start, end,
                    x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
                    w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y),
                    fill: 'none', stroke, strokeWidth, strokeOpacity, isDashed, dashXml, lineCap, lineEndsXml,
                    solidStroke: !strokeRef || (!strokeGradient && stroke !== 'none')
                });
                return;
            }

            const shapeD = arcD || shapePathData(node);
            let d = shapeD || '';
            const isPathType = shapeD !== null;

            if (!isPathType) {
                if (tagName === 'image') {
                    const href = node.getAttribute('href') || node.getAttribute('xlink:href') || '';
                    let x = parseFloat(node.getAttribute('x') || '0');
                    let y = parseFloat(node.getAttribute('y') || '0');
                    let w = parseFloat(node.getAttribute('width') || '0');
                    let h = parseFloat(node.getAttribute('height') || '0');

                    let bbox = { x, y, width: w, height: h };
                    try { bbox = node.getBBox(); } catch(e) {}

                    const matrix = getAbsoluteCTM(node);
                    const pt = svg.createSVGPoint();
                    const corners = [
                        { x: bbox.x,            y: bbox.y             },
                        { x: bbox.x + bbox.width, y: bbox.y             },
                        { x: bbox.x,            y: bbox.y + bbox.height },
                        { x: bbox.x + bbox.width, y: bbox.y + bbox.height },
                    ];
                    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                    corners.forEach(c => {
                        pt.x = c.x; pt.y = c.y;
                        const trans = pt.matrixTransform(matrix);
                        const mappedX = mapXFromViewport(trans.x);
                        const mappedY = mapYFromViewport(trans.y);
                        if (mappedX < minX) minX = mappedX;
                        if (mappedY < minY) minY = mappedY;
                        if (mappedX > maxX) maxX = mappedX;
                        if (mappedY > maxY) maxY = mappedY;
                    });

                    const opacity = cumulativeOpacity(node);

                    // 旋轉的圖片：記下未旋轉的框（中心、寬高）與角度，交給 PowerPoint 旋轉圖片
                    let rotation = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
                    if (Math.abs(rotation) < 0.5) rotation = 0;
                    let rotatedBox = null;
                    if (rotation) {
                        const at = (px, py) => {
                            pt.x = px; pt.y = py;
                            const p = pt.matrixTransform(matrix);
                            return { x: mapXFromViewport(p.x), y: mapYFromViewport(p.y) };
                        };
                        const midX = bbox.x + bbox.width / 2, midY = bbox.y + bbox.height / 2;
                        const c = at(midX, midY);
                        const l = at(bbox.x, midY), r = at(bbox.x + bbox.width, midY);
                        const t = at(midX, bbox.y), b = at(midX, bbox.y + bbox.height);
                        rotatedBox = {
                            cx: c.x, cy: c.y,
                            w: Math.hypot(r.x - l.x, r.y - l.y),
                            h: Math.hypot(b.x - t.x, b.y - t.y),
                            rotation: (rotation + 360) % 360
                        };
                    }

                    // 裁切外形：旋轉的照片不支援（照片框與外形的對應太複雜），照原樣放並提醒
                    const clip = imageClipGeometry(node, { x: minX, y: minY, w: maxX - minX, h: maxY - minY });
                    if (clip && rotatedBox) unsupportedClips.push(`旋轉的 <image>${node.id ? ` #${node.id}` : ''}`);

                    results.push({
                        tagName: 'image',
                        href,
                        rotatedBox,
                        clip: rotatedBox ? null : clip,
                        effectXml: dropShadowXml(node),
                        preserveAspectRatio: node.getAttribute('preserveAspectRatio') || '',
                        x: minX,
                        y: minY,
                        w: maxX - minX,
                        h: maxY - minY,
                        transparency: Math.round((1 - opacity) * 100),
                        groupId,
                        sourceId
                    });
                }
            }

            if (tagName === 'text') {
                let bbox = { x: 0, y: 0, width: 0, height: 0 };
                try { bbox = node.getBBox(); } catch(e) {}
                
                const matrix = getAbsoluteCTM(node);
                const toSlide = (px, py) => {
                    const p = new DOMPoint(px, py).matrixTransform(matrix);
                    return { x: mapXFromViewport(p.x), y: mapYFromViewport(p.y) };
                };
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                [[bbox.x, bbox.y], [bbox.x + bbox.width, bbox.y], [bbox.x, bbox.y + bbox.height],
                    [bbox.x + bbox.width, bbox.y + bbox.height]].forEach(([px, py]) => {
                    const p = toSlide(px, py);
                    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
                    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
                });

                // 旋轉的文字（例如 rotate(-90) 的軸標籤）：記下未旋轉的文字框大小、中心與角度，
                // 交給 PowerPoint 的文字框旋轉，而不是把直立的外框當成橫書文字框
                let rotation = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
                if (Math.abs(rotation) < 0.5) rotation = 0;
                let rotatedBox = null;
                if (rotation) {
                    const midX = bbox.x + bbox.width / 2, midY = bbox.y + bbox.height / 2;
                    const c = toSlide(midX, midY);
                    const l = toSlide(bbox.x, midY), r = toSlide(bbox.x + bbox.width, midY);
                    const t = toSlide(midX, bbox.y), b = toSlide(midX, bbox.y + bbox.height);
                    rotatedBox = {
                        cx: c.x, cy: c.y,
                        w: Math.hypot(r.x - l.x, r.y - l.y),
                        h: Math.hypot(b.x - t.x, b.y - t.y),
                        rotation: (rotation + 360) % 360
                    };
                }

                // 元素與祖先群組 transform 的縮放也要套到字級（SVG transform 屬性與 CSS transform: scale() 都算）
                let ownTransform = new DOMMatrix();
                for (let n = node; n && n !== svg; n = n.parentElement) {
                    const ct = window.getComputedStyle(n).transform;
                    let t = null;
                    if (ct && ct !== 'none') {
                        try { t = new DOMMatrix(ct); } catch (e) { t = null; }
                    }
                    if (!t) {
                        const base = n.transform && n.transform.baseVal && n.transform.baseVal.consolidate();
                        t = base ? DOMMatrix.fromMatrix(base.matrix) : null;
                    }
                    if (t) ownTransform = t.multiply(ownTransform);
                }
                const sizeScale = fontScale * (Math.hypot(ownTransform.c, ownTransform.d) || 1);

                const textAnchor = style.textAnchor || node.getAttribute('text-anchor') || 'start';
                // 直書：writing-mode="vertical-rl"（或舊寫法 tb、tb-rl）→ PowerPoint 的東亞直書（中文直立、英數轉 90°）
                const vertical = /^(vertical|tb)/.test(node.getAttribute('writing-mode') || style.writingMode || '');

                // 取 SVG 實際宣告的字型（含祖先繼承），未宣告或為通用字族時回傳空字串，交由預設字型處理
                const declaredFont = (el) => {
                    const generic = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui'];
                    const firstFamily = v => {
                        const first = v.split(',')[0].trim().replace(/^['"]|['"]$/g, '');
                        return generic.includes(first.toLowerCase()) ? '' : first;
                    };
                    // 計算後的字型跟網頁預設不同，就是 SVG 指定的（屬性、繼承、<style> 的 class 都算；
                    // class 規則會蓋過自己或祖先的 font-family 屬性）
                    const computedFamily = window.getComputedStyle(el).fontFamily || '';
                    if (computedFamily && computedFamily !== pageFontFamily) return firstFamily(computedFamily);
                    for (let n = el; n && n.getAttribute; n = n.parentElement) {
                        const v = n.getAttribute('font-family') || (n.style && n.style.fontFamily);
                        if (v) return firstFamily(v);
                    }
                    return '';
                };

                const resolveTextClr = (val, attrVal) => {
                    const resolved = resolveColor(val, attrVal);
                    if (resolved.hex === 'none') {
                        // Check if it's a gradient
                        const fillStr = (val || attrVal || '').trim();
                        const ref = paintRef(fillStr);
                        if (ref) {
                            const gradEl = ref.id ? document.getElementById(ref.id) : null;
                            if (ref.fallback && (!gradEl || !/gradient$/i.test(gradEl.tagName))) {
                                const fallback = resolveColor(ref.fallback, null).hex;
                                return fallback === 'none' ? null : fallback;
                            }
                            if (gradEl) {
                                const stopHost = gradientChain(gradEl).find(g => g.querySelector('stop'));
                                const firstStop = stopHost && stopHost.querySelector('stop');
                                if (firstStop) {
                                    const stopStyle = window.getComputedStyle(firstStop);
                                    return resolveColor(stopStyle.stopColor, firstStop.getAttribute('stop-color')).hex;
                                }
                            }
                        }
                        return null;
                    }
                    return resolved.hex;
                };

                // text-decoration 不會繼承到 tspan 的計算樣式，要往上找到 <text> 為止
                const decorationOf = (el) => {
                    let underline = false, strike = false;
                    for (let n = el; n; n = n.parentElement) {
                        const deco = `${n.getAttribute('text-decoration') || ''} ${window.getComputedStyle(n).textDecorationLine || ''}`;
                        if (/underline/.test(deco)) underline = true;
                        if (/line-through/.test(deco)) strike = true;
                        if (n === node) break;
                    }
                    return { underline, strike };
                };

                // <text textLength>：瀏覽器把多出（或不足）的寬度平均分到字與字之間，換成每個字的字距
                // lengthAdjust="spacingAndGlyphs" 要壓窄時是把字形壓扁，PowerPoint 做不到，改成縮小字級到相同寬度
                // （用負字距硬擠，字會疊在一起）；只處理單行
                let textLengthScale = 1;
                const textLengthDelta = (() => {
                    const tl = node.getAttribute('textLength') && node.textLength ? node.textLength.baseVal.value : NaN;
                    if (!(tl > 0) || node.querySelector('tspan[x], tspan[y]')) return 0;
                    const clone = node.cloneNode(true);
                    clone.removeAttribute('textLength');
                    clone.setAttribute('visibility', 'hidden');
                    node.parentNode.insertBefore(clone, node);
                    const natural = clone.getComputedTextLength();
                    const count = clone.getNumberOfChars();
                    clone.remove();
                    if (!(natural > 0) || count < 2) return 0;
                    if (tl < natural && node.getAttribute('lengthAdjust') === 'spacingAndGlyphs') {
                        textLengthScale = tl / natural;
                        return 0;
                    }
                    return (tl - natural) / (count - 1);
                })();

                const runStyle = (el) => {
                    const st = window.getComputedStyle(el);
                    const weight = /^bold(er)?$/.test(st.fontWeight) ? 700 : parseInt(st.fontWeight, 10);
                    const letterSpacing = parseFloat(st.letterSpacing);
                    let color = resolveTextClr(st.fill, el.getAttribute('fill'));
                    // 只有描邊的空心字：保留描邊顏色與寬度，填色改為全透明
                    // 有填色又有描邊的外框字：描邊變成文字外框
                    // （paint-order: stroke 的光暈字，描邊在填色底下，PowerPoint 的外框會蓋住字，所以不加）
                    let hollow = null, outline = null;
                    const strokeClr = resolveColor(st.stroke, el.getAttribute('stroke'));
                    const strokePx = strokeWidthPx(st, 0);
                    if (strokeClr.hex !== 'none' && strokePx > 0) {
                        if (color === null) {
                            color = strokeClr.hex;
                            hollow = { color: strokeClr.hex, width: strokePx * sizeScale };
                        } else if (!/^\s*stroke/.test(st.paintOrder || '')) {
                            outline = { color: strokeClr.hex, width: strokePx * sizeScale };
                        }
                    }
                    return {
                        color: color || '000000',
                        hollow,
                        outline,
                        bold: weight >= 600,
                        italic: st.fontStyle === 'italic' || st.fontStyle === 'oblique',
                        ...decorationOf(el),
                        fontSize: (parseFloat(st.fontSize) || 16) * sizeScale * textLengthScale,
                        fontFamily: declaredFont(el),
                        letterSpacing: ((Number.isFinite(letterSpacing) ? letterSpacing : 0) + textLengthDelta) * sizeScale
                    };
                };

                // 依各 tspan 第一個字的基線判斷換行：x＋dy 或新的 y 才算新的一行，
                // 小幅 dy 與 baseline-shift（上標、下標）仍留在同一行；直書時換行是換一欄，改看 x
                // （上下標不轉成 OOXML baseline：PowerPoint 會再自動縮小上下標字，縮多少無法驗證，維持原字級放在基線上）
                const rawRuns = [];
                const baselines = [];
                let line = 0;
                let lineY = null;
                const baseSize = parseFloat(window.getComputedStyle(node).fontSize) || 16;
                const firstBaseline = (el) => {
                    try { return el.getNumberOfChars() > 0 ? el.getStartPositionOfChar(0)[vertical ? 'x' : 'y'] : null; }
                    catch (e) { return null; }
                };
                const hasBaselineShift = (el) => {
                    const v = (window.getComputedStyle(el).baselineShift || el.getAttribute('baseline-shift') || '').trim();
                    return v !== '' && v !== 'baseline' && parseFloat(v) !== 0;
                };
                lineY = firstBaseline(node);
                if (lineY !== null) baselines.push(lineY);
                // CSS 的 text-transform（英文小標常用 uppercase）：瀏覽器顯示大寫，DOM 裡仍是原本的字，照顯示的大小寫輸出
                const casedText = (el, text) => {
                    const t = window.getComputedStyle(el).textTransform;
                    if (t === 'uppercase') return text.toUpperCase();
                    if (t === 'lowercase') return text.toLowerCase();
                    if (t === 'capitalize') return text.replace(/(^|[^\p{L}\p{N}'’])(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
                    return text;
                };
                const walk = (el) => {
                    for (const child of el.childNodes) {
                        if (child.nodeType === Node.TEXT_NODE) {
                            if (child.textContent) rawRuns.push({ text: casedText(el, child.textContent), line, ...runStyle(el) });
                        } else if (child.nodeType === Node.ELEMENT_NODE && child.localName === 'tspan') {
                            const y = firstBaseline(child);
                            if (y !== null) {
                                const size = parseFloat(window.getComputedStyle(child).fontSize) || 16;
                                // 有 x／y 的 tspan 是重新定位，依自身字級判斷；只有 dy 時文字接著往右排，小於整行字級一半都算同一行
                                const positioned = child.hasAttribute('x') || child.hasAttribute('y');
                                const limit = (positioned ? size : Math.max(size, baseSize)) * 0.5;
                                if (lineY === null) { lineY = y; baselines.push(y); }
                                else if ((positioned || !hasBaselineShift(child)) && Math.abs(y - lineY) > limit) { line++; lineY = y; baselines.push(y); }
                            }
                            walk(child);
                        }
                    }
                };
                walk(node);

                // 空白依 SVG 規則處理：換行與 tab 視為空白、連續空白合併、每行頭尾的空白去掉
                const preserve = node.getAttribute('xml:space') === 'preserve' ||
                    /^pre/.test(window.getComputedStyle(node).whiteSpace || '');
                const textRuns = [];
                const byLine = [];
                rawRuns.forEach(run => { (byLine[run.line] = byLine[run.line] || []).push(run); });
                byLine.filter(Boolean).forEach(lineRuns => {
                    let prevSpace = !preserve;
                    const kept = [];
                    lineRuns.forEach(run => {
                        let text = run.text.replace(/[\r\n\t]/g, ' ');
                        if (!preserve) {
                            text = text.replace(/ {2,}/g, ' ');
                            if (prevSpace) text = text.replace(/^ /, '');
                        }
                        if (!text) return;
                        prevSpace = text.endsWith(' ');
                        kept.push({ ...run, text });
                    });
                    while (kept.length && !preserve) {
                        const last = kept[kept.length - 1];
                        last.text = last.text.replace(/ $/, '');
                        if (last.text) break;
                        kept.pop();
                    }
                    if (kept.length) {
                        kept[kept.length - 1].lineEnd = true;
                        textRuns.push(...kept);
                    }
                });
                const lineCount = textRuns.filter(run => run.lineEnd).length;
                const lineGap = lineCount > 1 && baselines.length > 1
                    ? Math.abs(baselines[baselines.length - 1] - baselines[0]) / (baselines.length - 1) * sizeScale
                    : null;

                const baseStyle = runStyle(node);
                results.push({
                    tagName: 'text',
                    x: minX,
                    y: minY,
                    w: maxX - minX,
                    h: maxY - minY,
                    rotatedBox,
                    fill, stroke, strokeWidth, opacity: fillOpacity,
                    isGradient, gradientInfo,
                    textInfo: {
                        content: textRuns.map(run => run.text + (run.lineEnd ? '\n' : '')).join('').replace(/\n$/, ''),
                        paragraphs: node.hasAttribute('data-pptx-paragraphs')
                            ? Array.from(node.children, span => span.textContent.trim()) : null,
                        // 段落間距：取各 tspan 的 y 差平均，讓 PowerPoint 行距跟 SVG 預覽一致
                        paragraphGap: (() => {
                            if (!node.hasAttribute('data-pptx-paragraphs')) return null;
                            const ys = Array.from(node.children, span => parseFloat(span.getAttribute('y')));
                            if (ys.length < 2 || ys.some(Number.isNaN)) return null;
                            return (ys[ys.length - 1] - ys[0]) / (ys.length - 1) * sizeScale;
                        })(),
                        lineGap,
                        fontSize: baseStyle.fontSize,
                        fontFamily: baseStyle.fontFamily,
                        fontWeight: style.fontWeight || 'normal',
                        bold: baseStyle.bold,
                        color: fill,
                        textAnchor,
                        vertical
                    },
                    textRuns,
                    isTitle: node.getAttribute('data-pptx-title') === 'true',
                    groupId,
                    sourceId
                });
            } 
            else if (isPathType && d) {
                let rawCmds = parseSvgPath(d);
                if (lineEndsXml) extendForArrows(rawCmds, arrows);
                let matrix = getAbsoluteCTM(node);
                let clippedShape = false;
                // 整個落在裁切範圍外的圖形（不論描邊、外形是不是凸形）預覽看不到，直接略過
                if (clipWarning >= 0) {
                    const source = clipSource(node);
                    const clipPts = source ? flattenSubpaths(source.cmds.map(c => {
                        const out = { ...c };
                        for (const [kx, ky] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) {
                            if (out[kx] === undefined || out[ky] === undefined) continue;
                            const p = new DOMPoint(out[kx], out[ky]).matrixTransform(source.base);
                            out[kx] = p.x; out[ky] = p.y;
                        }
                        return out;
                    }), 8).flat() : [];
                    const shapePts = flattenSubpaths(rawCmds, 8).flat().map(([x, y]) => {
                        const p = new DOMPoint(x, y).matrixTransform(matrix);
                        return [p.x, p.y];
                    });
                    if (clipPts.length && shapePts.length) {
                        const box = pts => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)],
                            [Infinity, Infinity, -Infinity, -Infinity]);
                        const c = box(clipPts), sh = box(shapePts);
                        const margin = stroke !== 'none' && strokeWidth > 0 ? strokeWidth / strokeScale : 0;
                        if ((sh[0] - margin >= c[2] || sh[2] + margin <= c[0] || sh[1] - margin >= c[3] || sh[3] + margin <= c[1])
                            && !referencedIds.has(node.id)) {
                            unsupportedClips.splice(clipWarning, 1);
                            return;
                        }
                    }
                }
                // 實色或線性漸層填滿、沒有描邊的圖形，裁切外形是單一凸形時直接算出交集（描邊、放射漸層、虛線維持原樣並提醒）
                if (clipWarning >= 0 && fill !== 'none' && (!isGradient || (gradientInfo && gradientInfo.linear))
                    && (stroke === 'none' || !(strokeWidth > 0))
                    && !dashXml && !arcD && !lineEndsXml) {
                    const clipPoly = convexClipPolygon(node);
                    if (clipPoly) {
                        const inRoot = rawCmds.map(c => {
                            const out = { ...c };
                            for (const [kx, ky] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) {
                                if (out[kx] === undefined || out[ky] === undefined) continue;
                                const p = new DOMPoint(out[kx], out[ky]).matrixTransform(matrix);
                                out[kx] = p.x; out[ky] = p.y;
                            }
                            return out;
                        });
                        const subjects = flattenSubpaths(inRoot, 24);
                        // 凹的圖形被裁成好幾塊時，Sutherland–Hodgman 會用沿著邊界的細線把它們連在一起，這種情況不裁
                        const insideClip = p => clipPoly.every((a, i) => {
                            const b = clipPoly[(i + 1) % clipPoly.length];
                            return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0;
                        });
                        const crossings = poly => poly.reduce((n, p, i) => n + (insideClip(p) !== insideClip(poly[(i + 1) % poly.length]) ? 1 : 0), 0);
                        const pieces = subjects.every(poly => crossings(poly) <= 2)
                            ? subjects.map(poly => clipPolygonConvex(poly, clipPoly)).filter(poly => poly.length >= 3 && Math.abs(polygonArea(poly)) > 1e-3)
                            : null;
                        if (pieces && (pieces.length || !referencedIds.has(node.id))) {
                        unsupportedClips.splice(clipWarning, 1);
                        if (!pieces.length) return; // 整個被裁掉
                        rawCmds = pieces.flatMap(poly => [
                            { code: 'M', x: poly[0][0], y: poly[0][1] },
                            ...poly.slice(1).map(([x, y]) => ({ code: 'L', x, y })),
                            { code: 'Z' }
                        ]);
                        matrix = new DOMMatrix();
                        clippedShape = true;
                        }
                    }
                }

                // 檢查是否為無旋轉的完美圓形或橢圓，若是則直接使用 preset ellipse 渲染以維持平滑度
                const isRotated = (Math.abs(matrix.b) > 0.001 || Math.abs(matrix.c) > 0.001);
                // 有虛線時改用自訂幾何：PowerPoint 的橢圓從 9 點鐘方向起筆，SVG 從 3 點鐘方向，虛線位置會差半圈
                const isCirclePreset = !isRotated && (tagName === 'circle' || tagName === 'ellipse') && !dashXml && !arcD && !clippedShape;

                // 進行 CTM 變換並對位映射到 PPTX 投影片
                const nonzero = (fill !== 'none' || isGradient) && (style.fillRule || 'nonzero') !== 'evenodd';
                const geometry = slideGeometry(rawCmds, matrix, null, nonzero);
                if (!geometry) return;
                const { minX, minY, maxX, maxY, rootX, rootY, rootW, rootH, custGeomXml } = geometry;

                const frame = { x: rootX, y: rootY, width: rootW, height: rootH };
                gradientInfo = finishLinear(gradientInfo, frame);
                strokeGradient = finishLinear(strokeGradient, frame);
                const gradFillXml = isGradient && gradientInfo ? gradientToXml(gradientInfo, fillOpacity) : '';
                const strokeGradXml = strokeGradient ? gradientToXml(strokeGradient, strokeOpacity) : '';

                results.push({
                    tagName: 'path',
                    x: rootX,
                    y: rootY,
                    w: rootW,
                    h: rootH,
                    fill, stroke, strokeWidth, 
                    fillOpacity, strokeOpacity,
                    isDashed,
                    dashXml,
                    isGradient, gradientInfo,
                    custGeomXml,
                    gradFillXml,
                    strokeGradXml,
                    lineCap,
                    lineJoinXml,
                    lineEndsXml,
                    effectXml: dropShadowXml(node),
                    isCirclePreset,
                    groupId,
                    sourceId,
                    isConnectionTarget: node.parentElement === svg && !arcD && !clippedShape &&
                        (tagName === 'rect' || tagName === 'circle' || tagName === 'ellipse') &&
                        !isRotated &&
                        matrix.a > 0 && matrix.d > 0 && maxX > minX && maxY > minY
                });
            }

            if (tagName !== 'text') {
                for (const child of node.children) traverse(child, childCtx);
            }
        }

        // 巢狀 <svg>、<a> 換成 <g> 後重新對齊 keptElements 並確保解除 display:none
        keptElements = revealKeptElements();
        // 連接線或 show.json 指名的物件不能因為整個被裁掉就不見（動畫可能把它移進裁切範圍）
        const referencedIds = new Set([...revealIds, ...ghostIds]);
        svg.querySelectorAll('[data-pptx-from], [data-pptx-to]').forEach(el => {
            for (const attr of ['data-pptx-from', 'data-pptx-to']) {
                const v = el.getAttribute(attr);
                if (v) referencedIds.add(v.split(':')[0]);
            }
        });

        settleAnimations(); // <a> 換成 <g>、取消隱藏的元素
        for (const child of svg.children) traverse(child);

        return {
            viewBox: { width: svgW, height: svgH },
            elements: results,
            placeholders,
            masterPreview,
            unsupportedClips,
            ignoredShadows,
            motionConflicts,
            skippedMidMarkers,
            anchorLinks,
            invalidAnchors,
            conflictingLinks,
            hasTitleMark: !!svg.querySelector('[data-pptx-title="true"]'),
            invalidConnectorTag: svg.querySelector('[data-pptx-from]:not(line), [data-pptx-to]:not(line)')?.localName
        };
    }, { ...layout, defaultFontStack: DEFAULT_FONT_STACK, revealIds: options.revealIds || [], ghostIds: options.ghostIds || [],
        motionIds: options.motionIds || [] }); // 傳遞 layout 參數進瀏覽器環境

    // 圖片先找好檔案（base64 寫成暫存檔），手機照片的 EXIF 方向趁瀏覽器還開著先轉正
    if (parsedData && parsedData.elements) {
        for (const [index, elem] of parsedData.elements.entries()) {
            if (elem.tagName !== 'image' || !elem.href) continue;
            const found = resolveImagePath(elem.href, svgPath, index);
            elem.imgPath = found ? await uprightCopy(found, page, getTempImageDir()) : '';
            // 裁切外形：meet 的照片沒有填滿框，外形改用照片實際範圍重算，圖片 crop 才不會是負值
            if (elem.imgPath && elem.clip && elem.clip.source) {
                const box = { x: elem.x, y: elem.y, w: elem.w, h: elem.h };
                const fit = fitImageToBox(elem.imgPath, box, elem.preserveAspectRatio);
                if (!fit.crop && (Math.abs(fit.w - box.w) > 0.01 || Math.abs(fit.h - box.h) > 0.01)) {
                    const { cmds, matrix } = elem.clip.source;
                    elem.clip = await page.evaluate(([c, m, b]) => window.__clipGeometryIn(c, m, b),
                        [cmds, matrix, { x: fit.x, y: fit.y, w: fit.w, h: fit.h }]);
                }
            }
        }
    }

    await page.close();

    // 如果是內部啟動的瀏覽器則將其關閉
    if (localBrowser) {
        await localBrowser.close();
    }

    if (!parsedData || !parsedData.elements) {
        return { replacements: {}, objectNames: new Map(), connections: [], placeholders: new Map(),
            shapeCount: 0, nextPathCount: startPathCount };
    }
    if (parsedData.unsupportedClips && parsedData.unsupportedClips.length) {
        const list = [...new Set(parsedData.unsupportedClips)];
        console.warn(`  [SVG Engine] ⚠️ ${path.basename(svgPath)}: 這些裁切會被忽略：${list.slice(0, 5).join('、')}${list.length > 5 ? ` 等 ${list.length} 個` : ''}（clip-path 支援沒有旋轉的 <image>，以及實色或線性漸層填滿、沒有描邊、裁切外形是單一凸形——矩形、圓角矩形、圓、橢圓——的圖形；<clipPath> 裡只能放圖形）`);
    }
    if (parsedData.skippedMidMarkers && parsedData.skippedMidMarkers.length) {
        console.warn(`  [SVG Engine] ⚠️ ${path.basename(svgPath)}: 含圓弧（A 指令）的路徑不支援 marker-mid，中間的標記會被忽略（${[...new Set(parsedData.skippedMidMarkers)].join('、')}）；請改用 <polyline> 或直線路徑，或在頂點直接畫圓點`);
    }
    if (parsedData.invalidAnchors && parsedData.invalidAnchors.length) {
        console.warn(`  [SVG Engine] ⚠️ ${path.basename(svgPath)}: <a href> 的網址無效或不支援，不加連結（${[...new Set(parsedData.invalidAnchors)].join('、')}）；只支援 http、https、mailto`);
    }
    if (parsedData.conflictingLinks && parsedData.conflictingLinks.length) {
        console.warn(`  [SVG Engine] ⚠️ ${path.basename(svgPath)}: 一個物件只能有一個連結（${parsedData.conflictingLinks.join('；')}）；一個 <text> 裡有好幾個 <a> 時請拆成多個 <text>`);
    }
    if (parsedData.ignoredShadows && parsedData.ignoredShadows.length) {
        console.warn(`  [SVG Engine] ⚠️ ${path.basename(svgPath)}: 文字的陰影濾鏡會被忽略（${[...new Set(parsedData.ignoredShadows)].join('、')}）；陰影只支援圖形與照片`);
    }
    if (parsedData.motionConflicts && parsedData.motionConflicts.length) {
        const [outer, inner] = parsedData.motionConflicts[0];
        throw new Error(`${svgPath}: 群組 ${outer} 已經整組一起動，裡面的 ${inner} 不能再單獨當動畫對象或觸發物件。請只指名其中一個，或把 ${inner} 移出群組。`);
    }
    const title = parsedData.elements.find(elem => elem.isTitle);
    if (title?.motionGroup) {
        throw new Error(`${svgPath}: 標題不能放在整組一起動的群組 ${title.motionGroup} 裡（PowerPoint 的群組不能包含標題）。請把標題的 <text> 移到群組外、給它自己的 id，並在 show.json 讓它和群組同時開始。`);
    }
    if (parsedData.hasTitleMark && !title) {
        console.warn(`  [SVG Engine] ⚠️ ${path.basename(svgPath)}: 標了 data-pptx-title 的文字是空白、被隱藏，或在原生物件的預覽圖裡，這頁不會有標題`);
    }
    if (parsedData.invalidConnectorTag) {
        throw new Error(`${svgPath}: 連接線屬性只能用在 <line>，目前用在 <${parsedData.invalidConnectorTag}>。`);
    }
    const placeholders = new Map();
    for (const { role, paragraphs, valid } of parsedData.placeholders) {
        if (!valid || !['title', 'body'].includes(role) || placeholders.has(role)) {
            throw new Error(`${svgPath}: 母片預留位置須為頂層 <text>。title、body 各一個，分段時只可在 body 使用純文字 <tspan>。`);
        }
        if (paragraphs.some(({ level }) => !Number.isInteger(level) || level < 1 || level > 9)) {
            throw new Error(`${svgPath}: data-pptx-level 須為 1 至 9 的整數。`);
        }
        placeholders.set(role, paragraphs);
    }

    // 3. 一一對應並生成 PowerPoint 原生物件
    const W_IN = slideLayout.W_IN || 13.33;
    const H_IN = slideLayout.H_IN || 7.5;
    const W_PX = slideLayout.W_PX || 1920;
    const H_PX = slideLayout.H_PX || 1080;

    const toInX = (x) => x * W_IN / W_PX;
    const toInY = (y) => y * H_IN / H_PX;
    const toInW = (w) => Math.max(0.005, w * W_IN / W_PX);
    const toInH = (h) => Math.max(0.005, h * H_IN / H_PX);

    const replacements = {};
    const objectNames = new Map();
    const motionGroups = new Map(); // 動畫指名的 <g> id → 群組內各物件的名稱
    const objectKinds = new Map();
    const specialObjects = [];
    const targetNames = new Map();
    const connectors = [];
    let titleObject = null;
    let pathCount = startPathCount;
    let shapeCount = 0;
    const projectPath = path.dirname(path.dirname(svgPath));

    for (let index = 0; index < parsedData.elements.length; index++) {
        const elem = parsedData.elements[index];
        const { tagName, x, y, w, h, fill, stroke, strokeWidth, textInfo, textRuns, custGeomXml, isGradient, gradientInfo, fillOpacity, strokeOpacity, isDashed, groupId } = elem;
        const previousShapeCount = shapeCount;

        // 加強版命名：結合 elementId 確保全域唯一性，並保留 GRP_ 標記供群組化
        let finalObjectName = groupId ? `GRP_${elementId}_${groupId}_MEMBER_${index}` : `ITEM_${elementId}_${index}`;
        if (isGradient && gradientInfo && gradientInfo.typeGradient === 'radial') {
            finalObjectName += `_RADIALGRAD_`;
        }
        if (tagName === 'native-data') {
            if (!elem.validGroup) {
                throw new Error(`${svgPath} #${elem.sourceId}: data-pptx-native 須標記未套用 transform 的頂層 <g>。`);
            }
            if (SPECIAL_NATIVE_TYPES.has(elem.nativeType)) {
                const placeholderName = `SPECIAL_${elem.nativeType.toUpperCase()}_${pathCount++}`;
                const descriptor = parseSpecialNativeObject(
                    slide, pres, elem, { W_PX, H_PX, W_IN, H_IN },
                    placeholderName, svgPath, projectPath
                );
                specialObjects.push(descriptor);
                objectNames.set(placeholderName, elem.sourceId);
                objectKinds.set(elem.sourceId, elem.nativeType);
                shapeCount++;
                continue;
            }
            addNativeDataObject(slide, pres, elem, { W_PX, H_PX, W_IN, H_IN },
                finalObjectName, svgPath, DEFAULT_FONT);
            objectNames.set(finalObjectName, elem.sourceId);
            objectKinds.set(elem.sourceId, elem.nativeType);
            shapeCount++;
            continue;
        }

        const shapeOpts = {
            x: toInX(x),
            y: toInY(y),
            w: toInW(w),
            h: toInH(h),
            objectName: finalObjectName
        };

        // 投影片邊界守衛（最後防線）- 排除剛好滿版 1920x1080 的背景元素
        const maxAllowedW = W_IN * 2.0;
        const maxAllowedH = H_IN * 2.0;
        const isFullPageBg = Math.abs(w - W_PX) < 50 && Math.abs(h - H_PX) < 50;
        if (!isFullPageBg && (shapeOpts.w > maxAllowedW || shapeOpts.h > maxAllowedH)) {
            if (tagName === 'connector') {
                throw new Error(`${svgPath}: 連接線 ${elem.sourceId || index + 1} 超出轉換尺寸限制。`);
            }
            console.warn(`  [BOUNDARY GUARD] ${finalObjectName} 尺寸超出投影片 (${shapeOpts.w} x ${shapeOpts.h} IN)，已自動略過`);
            continue;
        }

        if (fill === 'none') {
            shapeOpts.fill = { type: 'none' };
        } else if (isGradient && gradientInfo) {
            shapeOpts.fill = {
                type: 'gradient',
                typeGradient: gradientInfo.typeGradient || 'linear',
                angle: gradientInfo.angle,
                stops: gradientInfo.stops.map(st => ({
                    offset: st.offset,
                    color: st.color,
                    transparency: st.opacity !== undefined ? Math.round((1 - st.opacity) * 100) : 0
                }))
            };
        } else {
            const transVal = fillOpacity !== undefined ? Math.round((1 - fillOpacity) * 100) : 0;
            shapeOpts.fill = { 
                color: fill,
                transparency: Math.min(100, Math.max(0, transVal))
            };
        }

        if (stroke !== 'none' && strokeWidth > 0) {
            const lineTransVal = strokeOpacity !== undefined ? Math.round((1 - strokeOpacity) * 100) : 0;
            shapeOpts.line = {
                color: stroke,
                width: Math.max(0.5, strokeWidth * 0.5), // 字體大小或邊線通常轉換後會稍大，乘 0.5 校準
                transparency: Math.min(100, Math.max(0, lineTransVal)),
                dashType: isDashed ? 'dash' : 'solid'
            };
        } else {
            // 強制消除幽靈邊框 (Ghost Border fix)
            shapeOpts.line = { type: 'none', width: 0 };
        }

        // 3.1 文字元素 (text)
        if (tagName === 'connector') {
            if (!elem.topLevel || stroke === 'none' || !(strokeWidth > 0) || !elem.solidStroke) {
                throw new Error(`${svgPath}: 連接線 ${elem.sourceId || index + 1} 必須是頂層 <line> 並設定實色描邊。`);
            }
            if (w === 0 && h === 0) {
                throw new Error(`${svgPath}: 連接線 ${elem.sourceId || index + 1} 的起點與終點重合。`);
            }
            slide.addShape(pres.ShapeType.line, {
                ...shapeOpts, w: toInX(w), h: toInY(h),
                flipH: elem.end.x < elem.start.x, flipV: elem.end.y < elem.start.y
            });
            connectors.push({ ...elem, objectName: shapeOpts.objectName });
            shapeCount++;
        } else if (tagName === 'text' && textInfo) {
            const fontSizePt = Math.max(8, textInfo.fontSize * 0.5); // 將 px 轉 pt，通常為 0.5 倍
            
            let alignVal = 'left';
            if (textInfo.textAnchor === 'middle') alignVal = 'center';
            else if (textInfo.textAnchor === 'end') alignVal = 'right';

            // 基於文字對齊與寬度係數的座標對齊
            const rotated = elem.rotatedBox;
            const rawW = rotated ? rotated.w : w;
            const rawH = rotated ? rotated.h : h;
            const textBox = { w: rawW * 1.4, h: rawH * 1.25 };

            let boxX = x;
            let boxY = y - (textInfo.fontSize * 0.08);
            if (textInfo.vertical && !rotated) {
                // 直書：欄寬方向留一點邊；長度方向的框和文字一樣長（不換行），
                // 這樣不論軟體怎麼解讀直書的段落對齊（LibreOffice 一律靠上），起訖位置都和 SVG 一樣
                const colW = rawW * 1.25, colH = rawH;
                boxX = x + rawW / 2 - colW / 2;
                boxY = textInfo.textAnchor === 'middle' ? y + rawH / 2 - colH / 2
                    : textInfo.textAnchor === 'end' ? y + rawH - colH : y;
                textBox.w = colW;
                textBox.h = colH;
            } else if (rotated) {
                // 旋轉文字以中心對位，PowerPoint 繞文字框中心旋轉，置中對齊才不會沿旋轉方向偏移
                boxX = rotated.cx - textBox.w / 2;
                boxY = rotated.cy - textBox.h / 2;
                alignVal = 'center';
            } else if (textInfo.textAnchor === 'middle') {
                const centerX = x + rawW / 2;
                boxX = centerX - (textBox.w / 2);
            } else if (textInfo.textAnchor === 'end') {
                const rightX = x + rawW;
                boxX = rightX - textBox.w;
            }
            const boxW = textBox.w, boxH = textBox.h;

            let textObjectName = finalObjectName;
            if (isGradient && gradientInfo) {
                const textGradPlaceholder = `TEXT_GRAD_${pathCount++}`;
                textObjectName = textGradPlaceholder;
                
                let gradFillXml = `<a:gradFill rotWithShape="1">` +
                    `<a:gsLst>`;
                gradientInfo.stops.forEach(st => {
                    let offsetVal = st.offset;
                    if (isNaN(offsetVal) || offsetVal === undefined || offsetVal === null) offsetVal = 0;
                    const pos = Math.round(offsetVal * 100000);
                    const finalOpacity = st.opacity !== undefined ? (st.opacity * (fillOpacity !== undefined ? fillOpacity : 1)) : (fillOpacity !== undefined ? fillOpacity : 1);
                    let alphaXml = '';
                    if (finalOpacity < 1) {
                        alphaXml = `<a:alpha val="${Math.round(finalOpacity * 100000)}"/>`;
                    }
                    gradFillXml += `<a:gs pos="${pos}"><a:srgbClr val="${st.color}">${alphaXml}</a:srgbClr></a:gs>`;
                });
                gradFillXml += `</a:gsLst>`;
                
                let angleVal = gradientInfo.angle;
                if (isNaN(angleVal) || angleVal === undefined || angleVal === null) angleVal = 90;
                const angVal = Math.round(angleVal * 60000);
                
                gradFillXml += `<a:lin ang="${angVal}" scaled="${gradientInfo.scaled === false ? 0 : 1}"/>` +
                    `</a:gradFill>`;
                
                replacements[textGradPlaceholder] = gradFillXml;
            }

            const textOpts = {
                x: toInX(boxX),
                y: toInY(boxY), 
                w: toInW(boxW), 
                h: toInH(boxH),
                fontSize: fontSizePt,
                fontFace: textInfo.fontFamily || DEFAULT_FONT,
                bold: textInfo.bold,
                align: alignVal,
                margin: 0,
                wrap: false,
                valign: 'middle',
                objectName: textObjectName,
                ...(rotated ? { rotate: Math.round(rotated.rotation * 100) / 100 } : {}),
                ...(textInfo.vertical ? { vert: 'eaVert' } : {})
            };
            // fill-opacity / opacity → 文字透明度（例如 opacity 4~8% 的背景錨點字）
            const textOpacity = elem.opacity !== undefined ? elem.opacity : 1;
            if (textOpacity < 1) textOpts.transparency = Math.min(100, Math.max(0, Math.round((1 - textOpacity) * 100)));

            if (textInfo.paragraphs) {
                if (!textInfo.paragraphs.length || textInfo.paragraphs.some(text => !text))
                    throw new Error(`${svgPath}: data-pptx-paragraphs 需要非空的 tspan 段落。`);
                textOpts.color = textInfo.color !== 'none' ? textInfo.color : '000000';
                if (textInfo.paragraphGap > 0) textOpts.lineSpacing = textInfo.paragraphGap * 0.5;
                slide.addText(textInfo.paragraphs.join('\n'), textOpts);
            } else if (textRuns && textRuns.length > 0) {
                // 每個 tspan 保留自己的字級、粗細、斜體、底線、字距與顏色；tspan 換行（x＋dy）變成段落
                const runs = textRuns.map((run, runIndex) => {
                    const options = {
                        color: run.color,
                        bold: run.bold,
                        fontFace: run.fontFamily || textInfo.fontFamily || DEFAULT_FONT,
                        fontSize: Math.max(8, run.fontSize * 0.5),
                        ...(textOpts.transparency ? { transparency: textOpts.transparency } : {})
                    };
                    if (run.italic) options.italic = true;
                    if (run.underline) options.underline = { style: 'sng' };
                    if (run.strike) options.strike = 'sngStrike';
                    // pptxgenjs 的 charSpacing 單位為 pt，負值（緊排）也照樣輸出
                    const spacingPt = Math.round(run.letterSpacing * 0.5 * 100) / 100;
                    if (spacingPt) options.charSpacing = spacingPt;
                    if (run.hollow) {
                        options.outline = { size: Math.max(0.25, run.hollow.width * 0.5), color: run.hollow.color };
                        options.transparency = 100;
                    } else if (run.outline) {
                        options.outline = { size: Math.max(0.25, run.outline.width * 0.5), color: run.outline.color };
                    }
                    if (run.lineEnd && runIndex < textRuns.length - 1) options.breakLine = true;
                    return { text: run.text, options };
                });
                if (textInfo.lineGap > 0) textOpts.lineSpacing = textInfo.lineGap * 0.5;
                // pptxgenjs 會把外層 bold 套到每個 run，run 設 false 也蓋不掉；字重只交給各個 run
                delete textOpts.bold;
                slide.addText(runs, textOpts);
            } else {
                textOpts.color = textInfo.color !== 'none' ? textInfo.color : '000000';
                slide.addText(textInfo.content, textOpts);
            }
            shapeOpts.objectName = textObjectName;
            if (elem === title) titleObject = textObjectName;
            shapeCount++;
        }
        
        // 3.2 向量幾何路徑元素 (path)
        else if (tagName === 'path') {
            if (elem.isCirclePreset) {
                // 直接使用 PPTX 原生 ellipse Preset Shape，避免 custGeom Bezier 曲線造成的鋸齒變形
                const hasStroke = stroke !== 'none' && strokeWidth > 0;
                if (elem.gradFillXml || elem.strokeGradXml || elem.effectXml || (hasStroke && (elem.dashXml || elem.lineCap !== 'flat'))) {
                    // pptxgenjs 不支援漸層與自訂虛線：先以首色實色佔位，後處理時再替換
                    const placeholderName = `${finalObjectName}_GRAD_ELLIPSE_${pathCount++}`;
                    shapeOpts.objectName = placeholderName;
                    if (elem.gradFillXml) shapeOpts.fill = { color: gradientInfo.stops[0].color };
                    replacements[placeholderName] = {
                        custGeomXml: '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>',
                        gradFillXml: elem.gradFillXml,
                        strokeGradXml: elem.strokeGradXml,
                        dashXml: hasStroke ? elem.dashXml : '',
                        lineCap: hasStroke ? elem.lineCap : '',
                        effectXml: elem.effectXml || ''
                    };
                }
                slide.addShape(pres.ShapeType.ellipse, shapeOpts);
                shapeCount++;
            } else {
                if (!custGeomXml) continue;

                const placeholderName = elem.isGradient ? `${finalObjectName}_GRAD_PATH_${pathCount++}` : `${finalObjectName}_PATH_${pathCount++}`;
                shapeOpts.objectName = placeholderName;

                slide.addShape(pres.ShapeType.rect, shapeOpts);
                replacements[placeholderName] = {
                    custGeomXml: elem.custGeomXml,
                    gradFillXml: elem.gradFillXml || '',
                    strokeGradXml: elem.strokeGradXml || '',
                    lineCap: stroke !== 'none' && strokeWidth > 0 ? elem.lineCap : '',
                    lineJoinXml: stroke !== 'none' && strokeWidth > 0 ? elem.lineJoinXml : '',
                    dashXml: stroke !== 'none' && strokeWidth > 0 ? elem.dashXml : '',
                    lineEndsXml: stroke !== 'none' && strokeWidth > 0 ? elem.lineEndsXml : '',
                    effectXml: elem.effectXml || ''
                };
                shapeCount++;
            }
        }
        
        // 3.3 圖片元素 (image)
        // （裁切外形跟照片完全沒有重疊時，SVG 裡看不到這張照片，直接略過）
        else if (tagName === 'image' && elem.href && !(elem.clip && elem.clip.hidden)) {
            const imgPath = elem.imgPath;
            if (imgPath && fs.existsSync(imgPath)) {
                // 依 preserveAspectRatio 擺放：meet 縮小外框、slice 裁切圖片、none 拉伸
                const rotated = elem.rotatedBox;
                const box = rotated
                    ? { x: rotated.cx - rotated.w / 2, y: rotated.cy - rotated.h / 2, w: rotated.w, h: rotated.h }
                    : { x, y, w, h };
                const fit = fitImageToBox(imgPath, box, elem.preserveAspectRatio);
                if (rotated) {
                    // PowerPoint 繞圖片自己的中心旋轉：未旋轉時圖片中心偏離框中心的量，也要跟著轉
                    // （slice 裁切後的圖片框是 crop 的大小，不是縮放後整張圖片的大小）
                    const rad = rotated.rotation * Math.PI / 180;
                    const frameW = fit.crop ? fit.crop.w : fit.w, frameH = fit.crop ? fit.crop.h : fit.h;
                    const dx = fit.x + frameW / 2 - rotated.cx, dy = fit.y + frameH / 2 - rotated.cy;
                    fit.x = rotated.cx + dx * Math.cos(rad) - dy * Math.sin(rad) - frameW / 2;
                    fit.y = rotated.cy + dx * Math.sin(rad) + dy * Math.cos(rad) - frameH / 2;
                }
                if (elem.clip) {
                    // 裁切外形（圓形頭像、圓角相片）：圖片框改成外形的外框，crop 以縮放後的整張圖片為座標，
                    // 外形超出圖片時 crop 是負值（那一塊透明）；外形本身在後處理換進圖片的幾何
                    const full = fit.crop
                        ? { x: fit.x - fit.crop.x, y: fit.y - fit.crop.y, w: fit.w, h: fit.h }
                        : { x: fit.x, y: fit.y, w: fit.w, h: fit.h };
                    const c = elem.clip;
                    // 浮點誤差造成的微小負值壓回 0（負的 crop 在 LibreOffice 會讓圖片被拉伸）
                    const offset = v => (v < 0 && v > -1 ? 0 : v);
                    Object.assign(fit, { x: c.x, y: c.y, w: full.w, h: full.h, crop: { x: offset(c.x - full.x), y: offset(c.y - full.y), w: c.w, h: c.h } });
                    replacements[shapeOpts.objectName] = { picGeomXml: c.custGeomXml };
                }
                if (elem.effectXml) {
                    replacements[shapeOpts.objectName] = { picEffectOnly: true, ...(replacements[shapeOpts.objectName] || {}), effectXml: elem.effectXml };
                }
                const imgOpts = {
                    path: imgPath,
                    x: toInX(fit.x),
                    y: toInY(fit.y),
                    w: toInW(fit.w),
                    h: toInH(fit.h),
                    ...(fit.crop && {
                        sizing: { type: 'crop', x: toInX(fit.crop.x), y: toInY(fit.crop.y), w: toInW(fit.crop.w), h: toInH(fit.crop.h) }
                    }),
                    objectName: shapeOpts.objectName,
                    ...(rotated && { rotate: Math.round(rotated.rotation * 100) / 100 }),
                    ...(elem.transparency !== undefined && { transparency: elem.transparency })
                };
                slide.addImage(imgOpts);
                shapeCount++;
            } else {
                console.warn(/^(https?:)?\/\//i.test(elem.href || '')
                    ? `  [SVG Engine] ⚠️ 網址圖片不會下載，跳過: ${elem.href}（請先存進 user_images/）`
                    : `  [SVG Engine] ⚠️ 圖片資源不存在，跳過: ${elem.href}（請確認檔案在 user_images/ 裡）`);
            }
        }

        if (elem.motionGroup && shapeCount > previousShapeCount) {
            motionGroups.set(elem.motionGroup, [...(motionGroups.get(elem.motionGroup) || []), shapeOpts.objectName]);
        }
        if (elem.sourceId && shapeCount > previousShapeCount) {
            objectNames.set(shapeOpts.objectName, elem.sourceId);
            const targets = targetNames.get(elem.sourceId) || [];
            targets.push({
                x, y, w, h, objectName: shapeOpts.objectName,
                isConnectionTarget: elem.isConnectionTarget,
                isCirclePreset: elem.isCirclePreset
            });
            targetNames.set(elem.sourceId, targets);
        }
    }

    const sites = {
        top: { x: 0.5, y: 0, custom: 0, ellipse: 0 },
        left: { x: 0, y: 0.5, custom: 1, ellipse: 2 },
        bottom: { x: 0.5, y: 1, custom: 2, ellipse: 4 },
        right: { x: 1, y: 0.5, custom: 3, ellipse: 6 }
    };
    const customSites = '<a:cxnLst>' +
        '<a:cxn ang="3cd4"><a:pos x="hc" y="t"/></a:cxn>' +
        '<a:cxn ang="cd2"><a:pos x="l" y="vc"/></a:cxn>' +
        '<a:cxn ang="cd4"><a:pos x="hc" y="b"/></a:cxn>' +
        '<a:cxn ang="0"><a:pos x="r" y="vc"/></a:cxn></a:cxnLst>';
    const connections = connectors.map(connector => {
        const label = connector.sourceId || connector.objectName;
        const resolve = (reference, point) => {
            const endpoint = /^(.*):(top|left|bottom|right)$/.exec(reference || '');
            if (!endpoint || !endpoint[1]) {
                throw new Error(`${svgPath}: 連接線 ${label} 的端點須使用「物件ID:top|left|bottom|right」。`);
            }
            const [, sourceId, side] = endpoint;
            const targets = targetNames.get(sourceId);
            const target = targets?.[0];
            if (targets?.length !== 1 || !target.isConnectionTarget) {
                throw new Error(`${svgPath}: 連接線 ${label} 的端點 ${reference} 須指向同頁唯一且可連接的頂層矩形、圓形或橢圓形。`);
            }
            const site = sites[side];
            const expectedX = target.x + target.w * site.x;
            const expectedY = target.y + target.h * site.y;
            if (Math.hypot(point.x - expectedX, point.y - expectedY) > 1) {
                throw new Error(`${svgPath}: 連接線 ${label} 的 SVG 線端未對齊 ${reference}。請將端點放在該邊中央。`);
            }
            if (!target.isCirclePreset) {
                const replacement = replacements[target.objectName];
                replacement.custGeomXml = replacement.custGeomXml.replace('<a:cxnLst/>', customSites);
            }
            return { objectName: target.objectName, index: target.isCirclePreset ? site.ellipse : site.custom };
        };
        return {
            objectName: connector.objectName,
            lineCap: connector.lineCap,
            dashXml: connector.dashXml,
            lineEndsXml: connector.lineEndsXml,
            start: resolve(connector.from, connector.start),
            end: resolve(connector.to, connector.end)
        };
    });

    // <a href> 的連結只留給真的編譯出物件的圖形（隱藏、空白的會被略過）
    const compiledIds = new Set(objectNames.values());
    const anchorLinks = (parsedData.anchorLinks || []).filter(link => compiledIds.has(link.id));
    return { replacements, objectNames, motionGroups, objectKinds, specialObjects, connections, placeholders, titleObject, masterPreview: parsedData.masterPreview,
        anchorLinks, shapeCount, nextPathCount: pathCount };
}

module.exports = {
    convertSvgToSlide,
    cleanupTempImages
};
