/**
 * Wireframe_0 Generator
 * 職責：把範本 DNA（主題色票與字型）畫成 wireframes/wireframe_0.svg 全域規格頁。
 * 產出的色票與字級就是 --lint 比對的規格，大綱區留給 AI 依簡報內容補上。
 */

const DEFAULT_FONT = 'Microsoft JhengHei';

// 主題色 → 規格頁上的角色名稱（依 60-30-10：背景 / 結構 / 強調）
const COLOR_ROLES = [
    ['lt1', '背景'], ['dk1', '文字'], ['dk2', '次要文字'], ['lt2', '卡片'],
    ['accent1', '強調色'], ['accent2', '輔助色 1'], ['accent3', '輔助色 2'],
    ['accent4', '輔助色 3'], ['accent5', '輔助色 4'], ['accent6', '輔助色 5']
];

// 字體階層（對應 docs/DESIGN_GUIDE.md 的字級表）
const TYPE_SCALE = [
    { role: '封面主標', size: 140, bold: true, major: true, sample: '封面 Aa' },
    { role: '頁面標題', size: 72, bold: true, major: true },
    { role: '小標', size: 48, bold: true, major: true },
    { role: '內文', size: 36, bold: false, major: false },
    { role: '註解', size: 24, bold: false, major: false }
];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * 東亞字型優先（簡報以中文為主），拉丁字型放第二順位供英數字使用
 */
function fontStack(eaFont, latinFont) {
    const fonts = [eaFont, latinFont].filter(Boolean);
    if (!eaFont) fonts.push(DEFAULT_FONT);
    return [...new Set(fonts)].join(', ');
}

/**
 * @param {{colors: object, fonts: object}} archetypes - analyze_template 產出的 archetypes
 * @param {string} sourceName - 範本檔名，標註在規格頁上
 * @returns {string} wireframe_0.svg 內容
 */
function buildWireframe0Svg(archetypes, sourceName = '') {
    const colors = archetypes.colors || {};
    const fonts = archetypes.fonts || {};
    const c = key => colors[key] || null;
    const bg = c('lt1') || '#FFFFFF';
    const text = c('dk1') || '#000000';
    const subtle = c('dk2') || text;
    const card = c('lt2') || '#F1F5F9';
    const accent = c('accent1') || subtle;
    const majorStack = fontStack(fonts.majorEa, fonts.major);
    const minorStack = fontStack(fonts.minorEa, fonts.minor);

    const parts = [];
    parts.push(`<rect width="1920" height="1080" fill="${bg}"/>`);
    parts.push(`<text x="160" y="140" font-family="${esc(majorStack)}" font-size="48" font-weight="bold" fill="${text}">全域規格（wireframe_0）</text>`);
    if (sourceName) {
        parts.push(`<text x="160" y="175" font-family="${esc(minorStack)}" font-size="24" fill="${subtle}">${esc(`由範本 ${sourceName} 產生`)}</text>`);
    }

    // 色票
    parts.push(`<text x="160" y="250" font-family="${esc(majorStack)}" font-size="36" font-weight="bold" fill="${text}">色票</text>`);
    COLOR_ROLES.filter(([key]) => c(key)).forEach(([key, role], i) => {
        const x = 160 + i * 160;
        parts.push(`<rect x="${x}" y="280" width="140" height="90" rx="12" fill="${c(key)}" stroke="${subtle}" stroke-width="2"/>`);
        parts.push(`<text x="${x}" y="405" font-family="${esc(minorStack)}" font-size="24" fill="${text}">${esc(role)}</text>`);
        parts.push(`<text x="${x}" y="437" font-family="${esc(minorStack)}" font-size="24" fill="${subtle}">${c(key)}</text>`);
    });

    // 字體階層
    parts.push(`<text x="160" y="515" font-family="${esc(majorStack)}" font-size="36" font-weight="bold" fill="${text}">字體階層</text>`);
    let y = 700;
    TYPE_SCALE.forEach(t => {
        const stack = t.major ? majorStack : minorStack;
        parts.push(`<text x="160" y="${y}" font-family="${esc(stack)}" font-size="${t.size}"${t.bold ? ' font-weight="bold"' : ''} fill="${text}">${esc(t.sample || `${t.role} Aa`)}</text>`);
        parts.push(`<text x="700" y="${y}" font-family="${esc(minorStack)}" font-size="24" fill="${subtle}">${esc(`[ ${t.role} // ${t.size}px${t.bold ? ' Bold' : ''} // ${stack.split(', ')[0]} ]`)}</text>`);
        y += Math.round(t.size * 0.5 + 45);
    });

    // 元件樣式與大綱
    parts.push(`<rect x="1300" y="540" width="460" height="180" rx="16" fill="${card}"/>`);
    parts.push(`<text x="1340" y="610" font-family="${esc(majorStack)}" font-size="36" font-weight="bold" fill="${text}">卡片</text>`);
    parts.push(`<text x="1340" y="670" font-family="${esc(minorStack)}" font-size="24" fill="${subtle}">[ 卡片 // 圓角 16 // ${card} ]</text>`);
    parts.push(`<rect x="1300" y="760" width="200" height="56" rx="28" fill="${accent}"/>`);
    parts.push(`<text x="1340" y="797" font-family="${esc(minorStack)}" font-size="24" font-weight="bold" fill="${bg}">徽章</text>`);
    parts.push(`<text x="1300" y="880" font-family="${esc(minorStack)}" font-size="24" fill="${subtle}">[ 大綱：由 AI 依簡報內容補上 ]</text>`);

    return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">\n  ${parts.join('\n  ')}\n</svg>\n`;
}

module.exports = { buildWireframe0Svg };
