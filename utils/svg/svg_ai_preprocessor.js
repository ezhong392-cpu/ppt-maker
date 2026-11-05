/**
 * SVG Safe Validator & Normalizer
 * 職責：在進入 PPTX 轉換引擎前，針對 SVG 進行安全子集驗證與基礎標準化。
 * 遵守 docs/SVG_SAFE_SUBSET.md 規範，100% 保持原始設計幾何節點，嚴禁私自改寫或降級內容。
 */

const fs = require('fs');
const path = require('path');

/**
 * 驗證 SVG 語法是否符合 PPT 安全子集 (docs/SVG_SAFE_SUBSET.md)
 * @param {string} svgContent - SVG 原始碼
 * @param {string} filePath - 來源路徑 (供錯誤提示使用)
 * @returns {boolean} 驗證通過回傳 true，否則拋出例外
 */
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
    { regex: /stroke\s*=\s*["']url\(/i, message: '描邊漸層只會取第一個顏色' },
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

/**
 * 標準化 SVG（補齊 viewBox 與標準尺寸，不改變幾何圖元）
 * @param {string} svgContent - SVG 原始碼
 * @returns {string} 標準化後的 SVG 原始碼
 */
function normalizeSVG(svgContent) {
    let result = svgContent;

    // 確保具有 width 與 height
    if (!result.match(/<svg[^>]*\swidth=/i)) {
        const vbMatch = result.match(/viewBox=["']([^"']+)["']/i);
        if (vbMatch) {
            const parts = vbMatch[1].trim().split(/[\s,]+/);
            const w = parts[2] || '1920';
            const h = parts[3] || '1080';
            result = result.replace(/<svg/i, `<svg width="${w}" height="${h}"`);
        } else {
            result = result.replace(/<svg/i, `<svg width="1920" height="1080" viewBox="0 0 1920 1080"`);
        }
    }

    return result;
}

/**
 * 預處理與驗證 SVG 檔案 (SSOT 檢驗管道)
 * @param {string} originalPath - 原始 SVG 路徑
 * @param {string} projectPath - 專案根目錄
 * @returns {string} 驗證通過的標準化 SVG 檔案路徑
 */
async function preprocessSVG(originalPath, projectPath) {
    if (!fs.existsSync(originalPath)) {
        throw new Error(`[Validator] 找不到 SVG 檔案: ${originalPath}`);
    }

    const svgContent = fs.readFileSync(originalPath, 'utf8');
    
    // 1. 安全子集驗證
    validateSVG(svgContent, originalPath);

    // 2. 幾何尺寸標準化
    const normalized = normalizeSVG(svgContent);

    // 若有需要輸出工作副本
    const baseName = path.basename(originalPath, path.extname(originalPath));
    const workingCopiesDir = path.join(projectPath, 'outputs', 'temp', 'working_copies');
    if (!fs.existsSync(workingCopiesDir)) {
        fs.mkdirSync(workingCopiesDir, { recursive: true });
    }
    const workPath = path.join(workingCopiesDir, `${baseName}_work.svg`);
    fs.writeFileSync(workPath, normalized, 'utf8');

    return workPath;
}

module.exports = {
    validateSVG,
    normalizeSVG,
    preprocessSVG
};
