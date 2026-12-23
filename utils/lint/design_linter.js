/**
 * Design Linter
 * 職責：用瀏覽器實際渲染 slide SVG，找出排版錯誤，並比對 wireframe_0 的規格。
 *
 * - 錯誤（必須修）：文字超出投影片、文字互相重疊、文字超出所在卡片、字級小於 24px
 * - 警告：沒有標明標題；同一頁太多包著文字的方塊（方塊病）；使用 wireframe_0 色票以外的顏色、字級不在字體階層內；
 *   文字的 AI 味（流行語、對岸用語、半形標點、只有致謝的結尾頁…，見 wording_linter.js）
 * - 元素或其祖先加上 data-lint-ignore 屬性時略過檢查
 */

const path = require('path');
const { pathToFileURL } = require('url');
const { lintWording } = require('./wording_linter');
const { applyDefaultFont } = require('../svg/default_font');
const { settleAnimations } = require('../svg/settle_animations');

const MIN_FONT_SIZE = 24;
const TOLERANCE = 2;            // 邊界容差 (px)
const OVERLAP_RATIO = 0.15;     // 兩段文字重疊面積超過較小者的 15% 視為重疊
const FULL_PAGE_RATIO = 0.9;    // 面積超過畫布 90% 的矩形視為背景，不當作卡片
const MAX_CARDS = 2;            // 同一頁包著文字的方塊超過這個數量就警告（方塊病）

/**
 * 在瀏覽器中收集 SVG 的文字、矩形與顏色（座標換算為 viewBox 單位）
 */
async function collect(page, svgPath) {
    await page.goto(pathToFileURL(svgPath).href, { waitUntil: 'load' });
    await applyDefaultFont(page);
    await settleAnimations(page); // 淡入動畫第 0 秒的透明、位移不算
    return page.evaluate(() => {
        const svg = document.documentElement;
        const vb = svg.viewBox && svg.viewBox.baseVal;
        const W = vb && vb.width ? vb.width : 1920;
        const H = vb && vb.height ? vb.height : 1080;
        const sr = svg.getBoundingClientRect();
        const sx = W / sr.width, sy = H / sr.height;

        const box = el => {
            const r = el.getBoundingClientRect();
            return { x: (r.left - sr.left) * sx, y: (r.top - sr.top) * sy, w: r.width * sx, h: r.height * sy };
        };
        const ignored = el => !!el.closest('[data-lint-ignore]') || !!el.closest('defs');
        const hex = v => {
            if (!v || v === 'none' || v.startsWith('url')) return null;
            const m = v.match(/rgba?\(([^)]+)\)/);
            if (!m) return null;
            const [r, g, b, a] = m[1].split(',').map(s => parseFloat(s));
            if (a === 0) return null;
            return '#' + [r, g, b].map(n => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase();
        };
        // 文字內容：有 x / y，或 dy 超過半個字高的 tspan 視為換行（與編譯器相同），
        // 上下標這類小幅 dy 和其餘 tspan 接在同一行
        const lineText = el => Array.from(el.childNodes).map(n => {
            if (n.nodeType === 3) return n.textContent;
            if (n.nodeType !== 1) return '';
            // 有 x／y 的 tspan 一律當新的一行（多欄排列也分開檢查）；只用 dy 時跟轉換引擎一樣，
            // 位移超過整行字級一半才算換行，上下標留在同一行
            const dy = Math.abs(parseFloat(n.getAttribute('dy')) || 0);
            const size = el => parseFloat(getComputedStyle(el).fontSize) || 16;
            const half = Math.max(size(n), size(n.closest('text') || n)) * 0.5;
            const newLine = n.hasAttribute('x') || n.hasAttribute('y') || dy > half;
            return (newLine ? '\n' : '') + lineText(n);
        }).join('');
        const transformScale = el => {
            let s = 1;
            for (let n = el; n && n !== svg; n = n.parentElement) {
                const t = n.transform && n.transform.baseVal && n.transform.baseVal.consolidate();
                if (t) s *= Math.sqrt(Math.abs(t.matrix.a * t.matrix.d - t.matrix.b * t.matrix.c));
            }
            return s;
        };

        const all = Array.from(svg.querySelectorAll('*'));
        const texts = [], rects = [], colors = [], stopColors = [];
        all.forEach((el, order) => {
            const tag = el.tagName.toLowerCase();
            if (tag === 'stop') {
                const c = hex(getComputedStyle(el).stopColor);
                if (c) stopColors.push(c);
                return;
            }
            if (ignored(el) || tag === 'tspan') return;
            const cs = getComputedStyle(el);
            if (tag === 'text') {
                const content = el.textContent.trim();
                if (!content) return;
                const color = hex(cs.fill);
                if (color) colors.push(color);
                const lines = lineText(el).split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
                texts.push({
                    order, content, text: lines.join('\n'), box: box(el),
                    fontSize: Math.round(parseFloat(cs.fontSize) * transformScale(el) * 10) / 10
                });
                return;
            }
            if (['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline', 'line'].includes(tag)) {
                const fill = hex(cs.fill), stroke = hex(cs.stroke);
                if (fill && tag !== 'line') colors.push(fill); // <line> 沒有填色，預設的黑色 fill 不會畫出來
                if (stroke && parseFloat(cs.strokeWidth) > 0) colors.push(stroke);
                const hasPaint = cs.fill !== 'none' || (cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0);
                if (tag === 'rect' && hasPaint) {
                    rects.push({ order, box: box(el), tableCellPreview: !!el.closest('g[data-pptx-native="table"]') });
                }
            }
        });
        const hasTitle = !!svg.querySelector('[data-pptx-title="true"], [data-pptx-placeholder="title"]');
        return { W, H, texts, rects, colors, stopColors, hasTitle };
    });
}

const label = t => `「${t.content.length > 20 ? t.content.slice(0, 20) + '…' : t.content}」`;
const px = v => `${Math.round(v)}px`;
const area = b => Math.max(0, b.w) * Math.max(0, b.h);
const intersect = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
};
const contains = (outer, x, y) => x >= outer.x && x <= outer.x + outer.w && y >= outer.y && y <= outer.y + outer.h;

/**
 * 計算某個方框超出另一個方框四邊的距離，回傳「右側 40px、下方 12px」這類描述
 */
function overflowSides(inner, outer, sides = ['左側', '右側', '上方', '下方']) {
    const over = [
        outer.x - inner.x,
        (inner.x + inner.w) - (outer.x + outer.w),
        outer.y - inner.y,
        (inner.y + inner.h) - (outer.y + outer.h)
    ];
    return over.map((v, i) => (v > TOLERANCE ? `${sides[i]} ${px(v)}` : null)).filter(Boolean);
}

function lintSlide(data, spec) {
    const errors = [], warnings = [];
    const canvas = { x: 0, y: 0, w: data.W, h: data.H };
    const cards = new Set();

    data.texts.forEach(t => {
        const out = overflowSides(t.box, canvas, ['左邊界', '右邊界', '上邊界', '下邊界']);
        if (out.length) errors.push(`文字${label(t)}超出投影片${out.join('、')}`);
        if (t.fontSize < MIN_FONT_SIZE) errors.push(`文字${label(t)}字級 ${t.fontSize}px 小於最小字級 ${MIN_FONT_SIZE}px`);

        // 所在卡片：畫在文字之前、包含文字起點的最小矩形（排除全版背景）
        const anchorX = t.box.x + Math.min(10, t.box.w / 2), anchorY = t.box.y + t.box.h / 2;
        const card = data.rects
            .filter(r => r.order < t.order && area(r.box) < area(canvas) * FULL_PAGE_RATIO && contains(r.box, anchorX, anchorY))
            .sort((a, b) => area(a.box) - area(b.box))[0];
        if (card) {
            if (!card.tableCellPreview) cards.add(card);
            const cardOut = overflowSides(t.box, card.box);
            if (cardOut.length) errors.push(`文字${label(t)}超出所在的卡片：${cardOut.join('、')}`);
        }
    });

    for (let i = 0; i < data.texts.length; i++) {
        for (let j = i + 1; j < data.texts.length; j++) {
            const a = data.texts[i], b = data.texts[j];
            if (intersect(a.box, b.box) > Math.min(area(a.box), area(b.box)) * OVERLAP_RATIO) {
                errors.push(`文字${label(a)}與${label(b)}互相重疊`);
            }
        }
    }

    if (data.texts.length && !data.hasTitle) {
        warnings.push('沒有標明標題：在標題的 <text> 加上 data-pptx-title="true"，PowerPoint 的大綱與跳頁清單才看得到頁名');
    }
    if (cards.size > MAX_CARDS) {
        warnings.push(`這頁有 ${cards.size} 個包著文字的方塊（方塊病）：改用留白、對齊、序號或分隔線分組，見 DESIGN_GUIDE「不要方塊病」；使用者指定要卡片風格時可忽略`);
    }

    if (spec) {
        const offPalette = [...new Set(data.colors)].filter(c => !spec.palette.has(c));
        if (offPalette.length) warnings.push(`使用了 wireframe_0 色票以外的顏色：${offPalette.join('、')}`);
        const offSizes = [...new Set(data.texts.map(t => t.fontSize))].filter(s => !spec.fontSizes.has(s));
        if (offSizes.length) {
            warnings.push(`字級 ${offSizes.map(s => `${s}px`).join('、')} 不在 wireframe_0 的字體階層內（${[...spec.fontSizes].sort((a, b) => b - a).map(s => `${s}px`).join('、')}）`);
        }
    }
    return { errors, warnings };
}

/**
 * 檢查多頁 slide SVG
 * @param {object} page - Playwright page（由呼叫端建立，方便與預覽共用瀏覽器）
 * @param {string[]} slideSvgs - slide_n.svg 路徑
 * @param {string|null} wireframe0 - wireframe_0.svg 路徑，不存在時略過規格比對
 * @returns {Promise<{file: string, errors: string[], warnings: string[]}[]>}
 */
async function lintSlides(page, slideSvgs, wireframe0 = null) {
    let spec = null;
    if (wireframe0) {
        const ref = await collect(page, wireframe0);
        spec = {
            palette: new Set([...ref.colors, ...ref.stopColors]),
            fontSizes: new Set(ref.texts.map(t => t.fontSize))
        };
    }
    const results = [], collected = [];
    for (const svgPath of slideSvgs) {
        const data = await collect(page, svgPath);
        collected.push(data);
        results.push({ file: path.basename(svgPath), ...lintSlide(data, spec) });
    }
    lintWording(collected).forEach((warnings, i) => results[i].warnings.push(...warnings));
    return results;
}

/**
 * 印出檢查結果，回傳錯誤總數
 */
function printLintReport(results) {
    let errorCount = 0, warningCount = 0;
    results.forEach(r => {
        r.errors.forEach(e => console.log(`❌ ${r.file}: ${e}`));
        r.warnings.forEach(w => console.log(`⚠️ ${r.file}: ${w}`));
        errorCount += r.errors.length;
        warningCount += r.warnings.length;
    });
    console.log(`📋 [Lint] 檢查 ${results.length} 頁：${errorCount} 個錯誤、${warningCount} 個警告`);
    return errorCount;
}

module.exports = { lintSlides, printLintReport };
