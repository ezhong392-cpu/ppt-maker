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
function validateSVG(svgContent, filePath = 'SVG') {
    const forbiddenTags = [
        { regex: /<filter[\s>]/i, name: '<filter> (濾鏡效果，PPTX 不支援)' },
        { regex: /<fe[A-Z][a-zA-Z0-9]*[\s>]/i, name: '<fe*> 濾鏡子標籤' },
        { regex: /<mask[\s>]/i, name: '<mask> (遮罩，PPTX 不支援)' },
        { regex: /<clipPath[\s>]/i, name: '<clipPath> (裁切路徑，PPTX 轉譯易異常)' },
        { regex: /<pattern[\s>]/i, name: '<pattern> (圖案網格填充)' },
        { regex: /<foreignObject[\s>]/i, name: '<foreignObject> (HTML 嵌入)' }
    ];

    for (const item of forbiddenTags) {
        if (item.regex.test(svgContent)) {
            throw new Error(`[SVG Safe Subset Violation] 檔案 ${path.basename(filePath)} 包含禁止語法: ${item.name}。請依循 docs/SVG_SAFE_SUBSET.md 規範重構為純幾何形狀。`);
        }
    }

    return true;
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
