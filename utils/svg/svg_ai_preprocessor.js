/**
 * SVG Safe Subset Validator
 * 職責：在進入 PPTX 轉換引擎前，檢查 SVG 是否符合 docs/SVG_SAFE_SUBSET.md 的安全子集。
 */

const path = require('path');

// 轉換器會處理的標籤（title/desc 為無害的說明標籤）
const ALLOWED_TAGS = new Set([
    'svg', 'g', 'defs', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'path',
    'text', 'tspan', 'lineargradient', 'radialgradient', 'stop', 'image', 'title', 'desc', 'metadata', 'marker', 'clippath', 'use', 'symbol', 'filter', 'fedropshadow', 'a'
]);

// 明確禁止的標籤與原因
const FORBIDDEN_TAGS = {
    mask: '遮罩，PPTX 不支援；淡出效果改用漸層的 stop-opacity，裁照片或圖形用 <clipPath>',
    pattern: '圖案網格填充；點陣或格線背景請直接畫出 <circle>／<line>，或改用淡色純色背景',
    foreignobject: 'HTML 嵌入；要換行的段落請改用 <text> 加多個 <tspan x="…" dy="1.5em">'
};
// SMIL 動畫標籤：不會變成 PowerPoint 動畫
const SMIL_HINT = 'SMIL 動畫不會變成 PowerPoint 動畫；請刪掉，把元素畫成最終樣子，淡入、飛入等動畫寫在 show.json（見 docs/MOTION_GUIDE.md）';
for (const tag of ['animate', 'animatetransform', 'animatemotion', 'animatecolor', 'set']) FORBIDDEN_TAGS[tag] = SMIL_HINT;

// 不會報錯、但轉換結果與 SVG 預覽不同的寫法（見 docs/SVG_SAFE_SUBSET.md「已知限制」）
const KNOWN_LIMITS = [
    { regex: /stroke-dashoffset\s*[=:]\s*["']?\s*-?[\d.]+%/i, message: '百分比的 stroke-dashoffset 會被忽略，虛線從線段起點開始（請改用長度數值）' },
    { regex: /filter\s*:[^;"'}]*\bblur\(/i, message: 'CSS 的 filter: blur() 模糊會被忽略，圖形在 PowerPoint 會是清楚的邊緣；光暈請改用 <radialGradient>（外圈 stop-opacity="0"），見 docs/ICON_GUIDE.md' },
    { regex: /filter\s*:[^;"'}]*drop-shadow\([^;"'}]*drop-shadow\(/i, message: 'CSS 的 filter 串了好幾個 drop-shadow()，只會保留第一個（PowerPoint 每個圖形只有一個外陰影）' },
    { regex: /backdrop-filter|mix-blend-mode/i, message: '毛玻璃（backdrop-filter）與混合模式（mix-blend-mode）會被忽略，請改用半透明填色' },
    { regex: /@keyframes|\banimation(-name)?\s*:/i, message: 'CSS 動畫（@keyframes）不會變成 PowerPoint 動畫：轉換時取播完的樣子（無限循環的取原本樣式）；要在放映時淡入、飛入，請把元素寫成最終樣子，動畫寫在 show.json（見 docs/MOTION_GUIDE.md）' },
    { regex: /<style[\s>]/i, message: '<style> 的 class 樣式（填色、描邊、字型、字級、圓角等）會照瀏覽器算出的結果轉換，但 :hover、@font-face 不會保留；重要樣式建議直接寫在元素屬性上' }
];

/**
 * 驗證 SVG 是否符合安全子集，違規時拋出錯誤
 * @returns {string[]} 不影響編譯但轉換結果會不同的警告訊息
 */
function validateSVG(svgContent, filePath = 'SVG') {
    const fileName = path.basename(filePath);
    const errors = [];
    const unknown = new Set();
    const forbidden = new Map(); // 原因 → 標籤（同一個原因的標籤合在一起，例如好幾種 SMIL 動畫）

    for (const match of svgContent.matchAll(/<([a-zA-Z][\w:.-]*)/g)) {
        const rawTag = match[1];
        const tag = rawTag.toLowerCase();
        if (tag.includes(':')) continue; // 編輯器專用的命名空間標籤（如 sodipodi:namedview），轉換時會被忽略
        if (FORBIDDEN_TAGS[tag]) {
            if (!forbidden.has(FORBIDDEN_TAGS[tag])) forbidden.set(FORBIDDEN_TAGS[tag], new Set());
            forbidden.get(FORBIDDEN_TAGS[tag]).add(`<${rawTag}>`);
        } else if (/^fe[a-z]/.test(tag) && tag !== 'fedropshadow') {
            errors.push(`<${rawTag}>（濾鏡只支援 <feDropShadow> 陰影，模糊、光暈等請用 docs/ICON_GUIDE.md 的畫法）`);
        } else if (tag !== 'style' && !ALLOWED_TAGS.has(tag)) {
            unknown.add(`<${rawTag}>`);
        }
    }
    // 依第一次出現的順序列在最前面
    errors.unshift(...[...forbidden].map(([reason, tags]) => `${[...tags].join('、')}（${reason}）`));
    if (unknown.size > 0) {
        errors.push(`${[...unknown].join('、')}（不支援的標籤，轉換時內容會消失）`);
    }

    if (errors.length > 0) {
        throw new Error(`[SVG Safe Subset Violation] 檔案 ${fileName} 包含禁止語法: ${[...new Set(errors)].join('；')}。請依循 docs/SVG_SAFE_SUBSET.md 規範重構為純幾何形狀。`);
    }

    const titleIssue = titleMarkIssue(svgContent);
    if (titleIssue) throw new Error(`${fileName}: ${titleIssue}`);

    const warnings = KNOWN_LIMITS.filter(item => item.regex.test(svgContent))
        .map(item => `${fileName}: ${item.message}`);
    if (/<text\b[^>]*\bfilter\s*[=:]/i.test(svgContent)) {
        warnings.push(`${fileName}: 文字的陰影濾鏡會被忽略，陰影只支援圖形與照片`);
    }
    const layered = [...svgContent.matchAll(/<filter\b[^>]*>([\s\S]*?)<\/filter>/gi)]
        .filter(m => (m[1].match(/<feDropShadow\b/gi) || []).length > 1);
    if (layered.length > 0) {
        warnings.push(`${fileName}: 一個 <filter> 只能放一個 <feDropShadow>，多的陰影會被忽略（PowerPoint 每個圖形只有一個外陰影）`);
    }
    const remote = [...svgContent.matchAll(/<image\b[^>]*?\b(?:xlink:)?href\s*=\s*["']((?:https?:)?\/\/[^"']+)["']/gi)].map(m => m[1]);
    if (remote.length > 0) {
        warnings.push(`${fileName}: 網址圖片不會下載，編譯時會跳過（${remote.map(u => u.length > 60 ? u.slice(0, 60) + '…' : u).join('、')}）；請先把圖片存進 user_images/，再用 ../user_images/檔名 引用`);
    }
    const clipped = clippedNonImages(svgContent);
    if (clipped.length > 0) {
        warnings.push(`${fileName}: 線條與文字的 clip-path 會被忽略（${clipped.join('、')}），請直接畫成需要的形狀`);
    }
    const inward = inwardStartMarkers(svgContent);
    if (inward.length > 0) {
        warnings.push(`${fileName}: marker-start 引用的 ${inward.map(id => `#${id}`).join('、')} 沒有 orient="auto-start-reverse"，`
            + '預覽裡起點箭頭會朝線內，PowerPoint 的線頭只能朝外；要雙向箭頭請改成 orient="auto-start-reverse"');
    }
    return warnings;
}

/** 標題標記 data-pptx-title="true" 的用法問題；PowerPoint 每頁只認一個標題 */
function titleMarkIssue(svgContent) {
    const marks = [...svgContent.replace(/<!--[\s\S]*?-->/g, '')
        .matchAll(/<([\w:.-]+)\b[^>]*?\sdata-pptx-(title|placeholder)\s*=\s*["']([^"']*)["']/gi)]
        .map(([, tag, kind, value]) => ({ tag, kind, value }));
    const titles = marks.filter(mark => mark.kind === 'title');
    const wrongTag = titles.find(mark => mark.tag !== 'text');
    if (wrongTag) return `data-pptx-title 只能標在 <text> 上，目前標在 <${wrongTag.tag}>。`;
    if (titles.some(mark => mark.value !== 'true')) return '標題標記須寫成 data-pptx-title="true"；頁名直接取自那段文字，不用另外填。';
    if (titles.length && marks.some(mark => mark.kind === 'placeholder' && mark.value === 'title')) {
        return '這頁已有 data-pptx-placeholder="title"，不能再標 data-pptx-title。';
    }
    if (titles.length > 1) {
        return `一頁只能有一個標題，目前標了 ${titles.length} 個。標題有好幾行時，合成一個 <text> 用 <tspan x y> 換行，或只標最能代表這頁的那一段。`;
    }
    return null;
}

/**
 * 找出套用 clip-path 的非照片元素：直接寫在圖形或文字上，或寫在 <g> 上、群組裡有照片以外的東西
 * （只是提醒，巢狀群組不精確也無妨，編譯時引擎會再檢查一次）
 */
function clippedNonImages(svgContent) {
    const found = new Set();
    // 實色填滿的圖形由編譯器判斷能不能裁（單一凸形的裁切外形可以），驗證時只提醒一定不行的線條與文字
    for (const m of svgContent.matchAll(/<(line|polyline|text)\b[^>]*\bclip-path\s*[=:][^>]*>/gi)) {
        if (!isDotLine(m[0])) found.add(`<${m[1]}>`);
    }
    // <g clip-path> 的內容：數 <g>／</g> 的層數找到對應的結尾，自我結束的 <g .../> 沒有內容
    for (const m of svgContent.matchAll(/<g\b[^>]*\bclip-path\s*[=:][^>]*>/gi)) {
        if (m[0].endsWith('/>')) continue;
        const tagRe = /<(\/?)g\b[^>]*?(\/?)>/gi;
        tagRe.lastIndex = m.index + m[0].length;
        let depth = 1, end = svgContent.length, t;
        while ((t = tagRe.exec(svgContent))) {
            if (t[2]) continue;
            depth += t[1] ? -1 : 1;
            if (depth === 0) { end = t.index; break; }
        }
        const inner = svgContent.slice(m.index + m[0].length, end);
        for (const tag of inner.matchAll(/<(line|polyline|text)\b[^>]*>/gi)) {
            if (!isDotLine(tag[0])) found.add(`群組裡的 <${tag[1]}>`);
        }
    }
    return [...found];
}

/**
 * 長度 0、圓頭或方頭的 <line>／<polyline>（時間軸節點）：編譯器換成實心圓點或方點，裁切照常套用，不用提醒。
 * 只認標籤上寫明的樣式（class 裡的看不到，寧可多提醒）；有 marker、non-scaling-stroke、漸層描邊的編譯器不換
 */
function isDotLine(tag) {
    const kind = (/^<(line|polyline)\b/i.exec(tag) || [])[1];
    if (!kind) return false;
    // style="…" 裡的宣告優先（瀏覽器也是 inline style 蓋過屬性），沒有才看屬性；
    // 名稱前面必須是空白、引號或分號，避免 data-stroke-linecap 這類誤判
    const styleText = (/\sstyle\s*=\s*(["'])([\s\S]*?)\1/i.exec(tag) || [])[2] || '';
    const prop = name => {
        const decl = new RegExp(`(?:^|[\\s;])${name}\\s*:\\s*([^;]*)`, 'i').exec(styleText);
        if (decl) return decl[1].trim();
        const attr = new RegExp(`\\s${name}\\s*=\\s*(["'])([^"']*)\\1`, 'i').exec(tag);
        return attr ? attr[2].trim() : null;
    };
    if (!/^(round|square)$/i.test(prop('stroke-linecap') || '')) return false;
    const stroke = prop('stroke');
    if (!stroke || /^none$/i.test(stroke) || /url\(/i.test(stroke)) return false;
    const width = prop('stroke-width');
    if (width !== null && !(parseFloat(width) > 0)) return false;
    if (/(?:^|[\s;"'-])marker(?:-start|-mid|-end)?\s*[=:]/i.test(tag) || /non-scaling-stroke/i.test(tag)) return false;
    // 數值與單位都要一樣（10% 與 10 不算同一點）
    const len = raw => {
        const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z%]*)$/i.exec((raw === null ? '0' : raw).trim());
        return m ? `${parseFloat(m[1])}${m[2].toLowerCase() || 'px'}` : null;
    };
    if (kind.toLowerCase() === 'line') {
        const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(n => len(prop(n)));
        return x1 !== null && y1 !== null && x1 === x2 && y1 === y2;
    }
    const nums = (prop('points') || '').split(/[\s,]+/).filter(Boolean).map(Number);
    if (nums.length < 4 || nums.length % 2 || nums.some(n => !Number.isFinite(n))) return false;
    return nums.every((n, i) => n === nums[i % 2]);
}

/**
 * 找出 marker-start 引用、但方向不是 auto-start-reverse 的非對稱 marker（圓點、方塊朝哪邊都一樣，不算）
 * SVG 的 orient="auto" 讓起點箭頭順著路徑方向（朝線內），DrawingML 的 headEnd 永遠朝外，兩邊畫出來會相反
 */
function inwardStartMarkers(svgContent) {
    const ids = new Set();
    for (const m of svgContent.matchAll(/marker-start\s*[=:]\s*["']?\s*url\(\s*["']?#([^"')\s]+)/gi)) ids.add(m[1]);
    const found = [];
    for (const id of ids) {
        const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const marker = new RegExp(`<marker\\b[^>]*\\bid\\s*=\\s*["']${escaped}["'][^>]*>([\\s\\S]*?)</marker>`, 'i').exec(svgContent);
        if (!marker) continue;
        const openTag = marker[0].slice(0, marker[0].indexOf('>') + 1);
        const orient = (/\borient\s*=\s*["']\s*([^"']*?)\s*["']/i.exec(openTag) || [])[1] || '0';
        if (orient === 'auto-start-reverse') continue;
        const shape = (/<(path|polygon|polyline|circle|ellipse|rect|line)\b/i.exec(marker[1]) || [])[1];
        if (!shape || /^(circle|ellipse|rect)$/i.test(shape)) continue;
        found.push(id);
    }
    return found;
}

module.exports = { validateSVG };
