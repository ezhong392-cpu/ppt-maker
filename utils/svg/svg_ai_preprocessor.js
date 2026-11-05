/**
 * SVG Safe Subset Validator
 * 職責：在進入 PPTX 轉換引擎前，檢查 SVG 是否符合 docs/SVG_SAFE_SUBSET.md 的安全子集。
 */

const path = require('path');

// 轉換器會處理的標籤（title/desc 為無害的說明標籤）
const ALLOWED_TAGS = new Set([
    'svg', 'g', 'defs', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'path',
    'text', 'tspan', 'lineargradient', 'radialgradient', 'stop', 'image', 'title', 'desc', 'metadata'
]);

// 明確禁止的標籤與原因
const FORBIDDEN_TAGS = {
    filter: '濾鏡效果，PPTX 不支援',
    mask: '遮罩，PPTX 不支援',
    clippath: '裁切路徑，PPTX 轉譯易異常',
    pattern: '圖案網格填充',
    foreignobject: 'HTML 嵌入'
};

// 不會報錯、但轉換結果與 SVG 預覽不同的寫法（見 docs/SVG_SAFE_SUBSET.md「已知限制」）
const KNOWN_LIMITS = [
    { regex: /gradientTransform\s*=/i, message: 'gradientTransform 會被忽略，漸層不會旋轉或縮放' },
    { regex: /<linearGradient[^>]*gradientUnits\s*=\s*["']userSpaceOnUse["']/i, message: '線性漸層的 gradientUnits="userSpaceOnUse" 會被忽略，漸層停駐點位置可能跑掉' },
    { regex: /<style[\s>]/i, message: '<style> 與 class 樣式可能無法完整轉換，建議直接寫在元素屬性上' }
];

/**
 * 驗證 SVG 是否符合安全子集，違規時拋出錯誤
 * @returns {string[]} 不影響編譯但轉換結果會不同的警告訊息
 */
function validateSVG(svgContent, filePath = 'SVG') {
    const fileName = path.basename(filePath);
    const errors = [];
    const unknown = new Set();

    for (const match of svgContent.matchAll(/<([a-zA-Z][\w:.-]*)/g)) {
        const rawTag = match[1];
        const tag = rawTag.toLowerCase();
        if (tag.includes(':')) continue; // 編輯器專用的命名空間標籤（如 sodipodi:namedview），轉換時會被忽略
        if (FORBIDDEN_TAGS[tag]) {
            errors.push(`<${rawTag}>（${FORBIDDEN_TAGS[tag]}）`);
        } else if (/^fe[a-z]/.test(tag)) {
            errors.push(`<${rawTag}>（濾鏡子標籤）`);
        } else if (tag !== 'style' && !ALLOWED_TAGS.has(tag)) {
            unknown.add(`<${rawTag}>`);
        }
    }
    if (unknown.size > 0) {
        errors.push(`${[...unknown].join('、')}（不支援的標籤，轉換時內容會消失）`);
    }

    if (errors.length > 0) {
        throw new Error(`[SVG Safe Subset Violation] 檔案 ${fileName} 包含禁止語法: ${[...new Set(errors)].join('；')}。請依循 docs/SVG_SAFE_SUBSET.md 規範重構為純幾何形狀。`);
    }

    return KNOWN_LIMITS.filter(item => item.regex.test(svgContent))
        .map(item => `${fileName}: ${item.message}`);
}

module.exports = { validateSVG };
